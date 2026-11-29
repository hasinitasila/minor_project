import { query } from '../db/index.js';
import { getIO } from '../socket.js';
import { sendToRole } from '../services/push.js';

const VALID_CATEGORIES = ['general', 'maintenance', 'event', 'emergency'];

// Validation helper
const validateNoticeInput = (data, isUpdate = false) => {
  const { title, body, category, is_pinned, expires_at } = data;

  if (!isUpdate || title !== undefined) {
    if (!title || typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 120) {
      return 'Title must be between 3 and 120 characters.';
    }
  }

  if (!isUpdate || body !== undefined) {
    if (!body || typeof body !== 'string' || body.trim().length < 1 || body.trim().length > 2000) {
      return 'Body must be between 1 and 2000 characters.';
    }
  }

  if (!isUpdate || category !== undefined) {
    if (!category || !VALID_CATEGORIES.includes(category)) {
      return `Category must be one of: ${VALID_CATEGORIES.join(', ')}.`;
    }
  }

  if (expires_at !== undefined && expires_at !== null && expires_at !== '') {
    const expDate = new Date(expires_at);
    if (isNaN(expDate.getTime())) {
      return 'Invalid expires_at date format.';
    }
    if (expDate <= new Date()) {
      return 'Expiration date must be in the future.';
    }
  }

  return null;
};

// ==========================================
// ADMIN NOTICE CONTROLLER ACTIONS
// ==========================================

// GET /api/admin/notices (All notices including expired, with read count)
export const getAdminNotices = async (req, res) => {
  try {
    const result = await query(
      `SELECT n.id, n.title, n.body, n.category, n.is_pinned, n.created_by,
              n.created_at, n.updated_at, n.expires_at,
              u.name AS author_name,
              COUNT(nr.user_id)::int AS read_count
       FROM notices n
       LEFT JOIN users u ON n.created_by = u.id
       LEFT JOIN notice_reads nr ON n.id = nr.notice_id
       GROUP BY n.id, u.name
       ORDER BY n.is_pinned DESC, n.created_at DESC`
    );

    res.status(200).json({ notices: result.rows });
  } catch (err) {
    console.error('[Notice Controller] getAdminNotices error:', err.message);
    res.status(500).json({ message: 'Failed to retrieve notices.' });
  }
};

// POST /api/admin/notices (Create Notice)
export const createNotice = async (req, res) => {
  const error = validateNoticeInput(req.body, false);
  if (error) {
    return res.status(400).json({ message: error });
  }

  const { title, body, category, is_pinned, expires_at } = req.body;
  const cleanTitle = title.trim();
  const cleanBody = body.trim();
  const pinned = Boolean(is_pinned);
  const cleanExpiry = expires_at ? new Date(expires_at).toISOString() : null;

  try {
    const insertRes = await query(
      `INSERT INTO notices (title, body, category, is_pinned, created_by, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, title, body, category, is_pinned, created_by, created_at, updated_at, expires_at`,
      [cleanTitle, cleanBody, category, pinned, req.user.id, cleanExpiry]
    );

    const notice = insertRes.rows[0];

    // Emit realtime event to residents and guards
    try {
      const io = getIO();
      const payload = {
        id: notice.id,
        title: notice.title,
        body: notice.body,
        category: notice.category,
        is_pinned: notice.is_pinned,
        created_at: notice.created_at,
        expires_at: notice.expires_at,
      };
      io.to('residents').to('guards').emit('notice:new', payload);
    } catch (socketErr) {
      console.error('[Notice Controller] Realtime emit error:', socketErr.message);
    }

    // Trigger 3 (fire and forget): Emergency notice created -> notify active residents and guards
    if (notice.category === 'emergency') {
      sendToRole('resident', {
        title: `Emergency: ${notice.title}`,
        body: notice.body.slice(0, 200),
        requireInteraction: true,
        url: '/resident/notices',
        kind: 'emergency',
      }).catch((err) => {
        console.error('[Notice Controller] Resident push error:', err.message);
      });

      sendToRole('guard', {
        title: `Emergency: ${notice.title}`,
        body: notice.body.slice(0, 200),
        requireInteraction: true,
        url: '/guard/notices',
        kind: 'emergency',
      }).catch((err) => {
        console.error('[Notice Controller] Guard push error:', err.message);
      });
    }

    res.status(201).json({
      success: true,
      message: 'Notice published successfully.',
      notice: {
        ...notice,
        author_name: req.user.name,
        read_count: 0,
      },
    });
  } catch (err) {
    console.error('[Notice Controller] createNotice error:', err.message);
    res.status(500).json({ message: 'Failed to create notice.' });
  }
};

// PUT /api/admin/notices/:id (Update Notice)
export const updateNotice = async (req, res) => {
  const { id } = req.params;
  const error = validateNoticeInput(req.body, true);
  if (error) {
    return res.status(400).json({ message: error });
  }

  const { title, body, category, is_pinned, expires_at } = req.body;

  try {
    const checkRes = await query('SELECT * FROM notices WHERE id = $1', [id]);
    if (checkRes.rows.length === 0) {
      return res.status(404).json({ message: 'Notice not found.' });
    }

    const current = checkRes.rows[0];
    const newTitle = title !== undefined ? title.trim() : current.title;
    const newBody = body !== undefined ? body.trim() : current.body;
    const newCategory = category !== undefined ? category : current.category;
    const newPinned = is_pinned !== undefined ? Boolean(is_pinned) : current.is_pinned;
    const newExpiry = expires_at !== undefined
      ? (expires_at ? new Date(expires_at).toISOString() : null)
      : current.expires_at;

    const updateRes = await query(
      `UPDATE notices
       SET title = $1, body = $2, category = $3, is_pinned = $4, expires_at = $5, updated_at = CURRENT_TIMESTAMP
       WHERE id = $6
       RETURNING id, title, body, category, is_pinned, created_by, created_at, updated_at, expires_at`,
      [newTitle, newBody, newCategory, newPinned, newExpiry, id]
    );

    const updatedNotice = updateRes.rows[0];

    // Emit realtime update to residents and guards
    try {
      const io = getIO();
      const payload = {
        id: updatedNotice.id,
        title: updatedNotice.title,
        body: updatedNotice.body,
        category: updatedNotice.category,
        is_pinned: updatedNotice.is_pinned,
        created_at: updatedNotice.created_at,
        updated_at: updatedNotice.updated_at,
        expires_at: updatedNotice.expires_at,
      };
      io.to('residents').to('guards').emit('notice:updated', payload);
    } catch (socketErr) {
      console.error('[Notice Controller] Realtime emit error:', socketErr.message);
    }

    // Trigger 3 (fire and forget): Emergency notice edited into emergency category -> notify active residents and guards
    if (updatedNotice.category === 'emergency') {
      sendToRole('resident', {
        title: `Emergency: ${updatedNotice.title}`,
        body: updatedNotice.body.slice(0, 200),
        requireInteraction: true,
        url: '/resident/notices',
        kind: 'emergency',
      }).catch((err) => {
        console.error('[Notice Controller] Resident push error:', err.message);
      });

      sendToRole('guard', {
        title: `Emergency: ${updatedNotice.title}`,
        body: updatedNotice.body.slice(0, 200),
        requireInteraction: true,
        url: '/guard/notices',
        kind: 'emergency',
      }).catch((err) => {
        console.error('[Notice Controller] Guard push error:', err.message);
      });
    }

    res.status(200).json({
      success: true,
      message: 'Notice updated successfully.',
      notice: updatedNotice,
    });
  } catch (err) {
    console.error('[Notice Controller] updateNotice error:', err.message);
    res.status(500).json({ message: 'Failed to update notice.' });
  }
};

// DELETE /api/admin/notices/:id (Delete Notice)
export const deleteNotice = async (req, res) => {
  const { id } = req.params;

  try {
    const deleteRes = await query('DELETE FROM notices WHERE id = $1 RETURNING id', [id]);
    if (deleteRes.rows.length === 0) {
      return res.status(404).json({ message: 'Notice not found.' });
    }

    // Emit realtime deletion to residents and guards
    try {
      const io = getIO();
      io.to('residents').to('guards').emit('notice:deleted', { id: parseInt(id, 10) });
    } catch (socketErr) {
      console.error('[Notice Controller] Realtime emit error:', socketErr.message);
    }

    res.status(200).json({ success: true, message: 'Notice deleted successfully.' });
  } catch (err) {
    console.error('[Notice Controller] deleteNotice error:', err.message);
    res.status(500).json({ message: 'Failed to delete notice.' });
  }
};

// ==========================================
// RESIDENT / GUARD / ALL ROLES NOTICE ACTIONS
// ==========================================

// GET /api/notices (Unexpired notices, pinned first then newest, with is_read for user)
export const getActiveNotices = async (req, res) => {
  const userId = req.user.id;

  // Pagination parameters
  let page = 1;
  if (req.query.page !== undefined) {
    page = parseInt(req.query.page, 10);
    if (isNaN(page) || page < 1) {
      return res.status(400).json({ message: 'Page must be a positive integer.' });
    }
  }

  let pageSize = 20;
  if (req.query.pageSize !== undefined) {
    pageSize = parseInt(req.query.pageSize, 10);
    if (isNaN(pageSize) || pageSize < 1 || pageSize > 50) {
      return res.status(400).json({ message: 'PageSize must be an integer between 1 and 50.' });
    }
  }

  try {
    // Total count of unexpired notices
    const countRes = await query(
      `SELECT COUNT(*)::int AS total
       FROM notices
       WHERE expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP`
    );
    const total = countRes.rows[0]?.total || 0;
    const totalPages = Math.ceil(total / pageSize) || 1;

    // Paginated unexpired notices
    const offset = (page - 1) * pageSize;
    const dataRes = await query(
      `SELECT n.id, n.title, n.body, n.category, n.is_pinned, n.created_by,
              n.created_at, n.updated_at, n.expires_at,
              u.name AS author_name,
              CASE WHEN nr.user_id IS NOT NULL THEN true ELSE false END AS is_read
       FROM notices n
       LEFT JOIN users u ON n.created_by = u.id
       LEFT JOIN notice_reads nr ON n.id = nr.notice_id AND nr.user_id = $1
       WHERE n.expires_at IS NULL OR n.expires_at > CURRENT_TIMESTAMP
       ORDER BY n.is_pinned DESC, n.created_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, pageSize, offset]
    );

    res.status(200).json({
      items: dataRes.rows,
      page,
      pageSize,
      total,
      totalPages,
    });
  } catch (err) {
    console.error('[Notice Controller] getActiveNotices error:', err.message);
    res.status(500).json({ message: 'Failed to retrieve active notices.' });
  }
};

// POST /api/notices/:id/read (Mark notice as read by current user)
export const markNoticeRead = async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  try {
    const checkRes = await query('SELECT id FROM notices WHERE id = $1', [id]);
    if (checkRes.rows.length === 0) {
      return res.status(404).json({ message: 'Notice not found.' });
    }

    await query(
      `INSERT INTO notice_reads (notice_id, user_id, read_at)
       VALUES ($1, $2, CURRENT_TIMESTAMP)
       ON CONFLICT (notice_id, user_id) DO NOTHING`,
      [id, userId]
    );

    res.status(200).json({ success: true, message: 'Notice marked as read.' });
  } catch (err) {
    console.error('[Notice Controller] markNoticeRead error:', err.message);
    res.status(500).json({ message: 'Failed to mark notice as read.' });
  }
};

// GET /api/notices/unread-count (Count of unread unexpired notices for current user)
export const getUnreadCount = async (req, res) => {
  const userId = req.user.id;

  try {
    const result = await query(
      `SELECT COUNT(*)::int AS unread_count
       FROM notices n
       WHERE (n.expires_at IS NULL OR n.expires_at > CURRENT_TIMESTAMP)
         AND NOT EXISTS (
           SELECT 1 FROM notice_reads nr WHERE nr.notice_id = n.id AND nr.user_id = $1
         )`,
      [userId]
    );

    res.status(200).json({ unread_count: result.rows[0]?.unread_count || 0 });
  } catch (err) {
    console.error('[Notice Controller] getUnreadCount error:', err.message);
    res.status(500).json({ message: 'Failed to retrieve unread notice count.' });
  }
};
