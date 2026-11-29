import rateLimit from 'express-rate-limit';
import { query } from '../db/index.js';
import { getIO } from '../socket.js';
import { sendToUsers, sendToRole } from '../services/push.js';

const VALID_CATEGORIES = [
  'plumbing',
  'electrical',
  'lift',
  'security',
  'cleaning',
  'parking',
  'noise',
  'other',
];

const VALID_PRIORITIES = ['low', 'medium', 'high'];

const VALID_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];

// Allowed status transitions for Admin
const ALLOWED_ADMIN_TRANSITIONS = {
  open: ['in_progress', 'resolved'],
  in_progress: ['resolved', 'open'],
  resolved: ['closed', 'open'],
  closed: [], // Cannot transition out of closed
};

// Rate limiter for resident complaint creation: 10 per hour per user
export const createComplaintLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10,
  keyGenerator: (req) => String(req.user?.id || req.ip),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Too many complaints created. Limit is 10 per hour per user. Please try again later.',
  },
});

/**
 * -------------------------------------------------------------
 * RESIDENT CONTROLLERS
 * -------------------------------------------------------------
 */

/**
 * POST /api/complaints
 * Resident creates a new complaint.
 * flat_id and raised_by come from logged-in user, never from request body.
 */
export const createComplaint = async (req, res, next) => {
  try {
    const { title, description, category, priority } = req.body;

    if (!title || typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 120) {
      return res.status(400).json({
        message: 'Title must be between 3 and 120 characters.',
      });
    }

    if (!description || typeof description !== 'string' || description.trim().length < 10 || description.trim().length > 2000) {
      return res.status(400).json({
        message: 'Description must be between 10 and 2000 characters.',
      });
    }

    if (!category || !VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({
        message: `Category must be one of: ${VALID_CATEGORIES.join(', ')}.`,
      });
    }

    if (!priority || !VALID_PRIORITIES.includes(priority)) {
      return res.status(400).json({
        message: `Priority must be one of: ${VALID_PRIORITIES.join(', ')}.`,
      });
    }

    const flat_id = req.user.flat_id;
    if (!flat_id) {
      return res.status(400).json({
        message: 'Resident must be assigned to an active flat to raise a complaint.',
      });
    }

    const raised_by = req.user.id;
    const cleanTitle = title.trim();
    const cleanDescription = description.trim();

    const insertRes = await query(
      `INSERT INTO complaints (flat_id, raised_by, title, description, category, priority, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'open')
       RETURNING id, flat_id, raised_by, title, description, category, priority, status, created_at, updated_at`,
      [flat_id, raised_by, cleanTitle, cleanDescription, category, priority]
    );

    const complaint = insertRes.rows[0];

    // Get flat details for socket notification and response
    const flatRes = await query(`SELECT block, number FROM flats WHERE id = $1`, [flat_id]);
    const flat = flatRes.rows[0] || { block: req.user.block, number: req.user.flat_number };

    complaint.flat = flat;
    complaint.raised_by_name = req.user.name;

    // Realtime notification: emit "complaint:new" to "admins" room
    try {
      const io = getIO();
      io.to('admins').emit('complaint:new', {
        id: complaint.id,
        title: complaint.title,
        category: complaint.category,
        priority: complaint.priority,
        flat: {
          id: flat_id,
          block: flat.block,
          number: flat.number,
        },
        raised_by: raised_by,
        raised_by_name: req.user.name,
        created_at: complaint.created_at,
      });
    } catch (err) {
      console.error('[Socket] Failed to emit complaint:new:', err.message);
    }

    // Trigger 5 (fire and forget): New complaint -> notify all admins
    sendToRole('admin', {
      title: 'New complaint',
      body: `${cleanTitle} (Flat ${flat.block}-${flat.number}) - ${priority.toUpperCase()} priority`,
      tag: `complaint-${complaint.id}`,
      url: '/admin/complaints',
      kind: 'complaint',
    }).catch((err) => {
      console.error('[Complaint Controller] Error dispatching admin push notification:', err.message);
    });

    return res.status(201).json({
      success: true,
      message: 'Complaint raised successfully.',
      complaint,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/complaints
 * Lists resident's own complaints with optional status filter & pagination.
 * Also returns counts per status (all, open, in_progress, resolved, closed).
 */
export const getResidentComplaints = async (req, res, next) => {
  try {
    const residentId = req.user.id;
    const { status, page = 1, pageSize = 20 } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(pageSize, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    // Status counts for tabs
    const countsRes = await query(
      `SELECT
         COUNT(*)::int AS all,
         COUNT(CASE WHEN status = 'open' THEN 1 END)::int AS open,
         COUNT(CASE WHEN status = 'in_progress' THEN 1 END)::int AS in_progress,
         COUNT(CASE WHEN status = 'resolved' THEN 1 END)::int AS resolved,
         COUNT(CASE WHEN status = 'closed' THEN 1 END)::int AS closed
       FROM complaints
       WHERE raised_by = $1`,
      [residentId]
    );

    const counts = countsRes.rows[0] || {
      all: 0,
      open: 0,
      in_progress: 0,
      resolved: 0,
      closed: 0,
    };

    // Filtered query
    const params = [residentId];
    let whereClause = 'WHERE c.raised_by = $1';

    if (status && VALID_STATUSES.includes(status)) {
      params.push(status);
      whereClause += ` AND c.status = $${params.length}`;
    }

    const countQuery = await query(
      `SELECT COUNT(*)::int AS total FROM complaints c ${whereClause}`,
      params
    );
    const total = countQuery.rows[0]?.total || 0;

    const dataParams = [...params, limitNum, offset];
    const dataQuery = await query(
      `SELECT c.id, c.flat_id, c.raised_by, c.title, c.description, c.category,
              c.priority, c.status, c.created_at, c.updated_at, c.resolved_at,
              f.block, f.number AS flat_number
       FROM complaints c
       JOIN flats f ON c.flat_id = f.id
       ${whereClause}
       ORDER BY c.created_at DESC
       LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
      dataParams
    );

    return res.json({
      items: dataQuery.rows,
      total,
      page: pageNum,
      pageSize: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      counts,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/complaints/:id
 * Returns a resident's complaint with its full update timeline.
 * If not found or belongs to another user: 404 (do not reveal it exists).
 */
export const getResidentComplaintById = async (req, res, next) => {
  try {
    const complaintId = parseInt(req.params.id, 10);
    if (isNaN(complaintId)) {
      return res.status(404).json({ message: 'Complaint not found.' });
    }

    const cRes = await query(
      `SELECT c.id, c.flat_id, c.raised_by, c.title, c.description, c.category,
              c.priority, c.status, c.created_at, c.updated_at, c.resolved_at,
              f.block, f.number AS flat_number,
              u.name AS raised_by_name
       FROM complaints c
       JOIN flats f ON c.flat_id = f.id
       JOIN users u ON c.raised_by = u.id
       WHERE c.id = $1 AND c.raised_by = $2`,
      [complaintId, req.user.id]
    );

    if (cRes.rows.length === 0) {
      return res.status(404).json({ message: 'Complaint not found.' });
    }

    const complaint = cRes.rows[0];

    // Fetch full timeline updates
    const updatesRes = await query(
      `SELECT cu.id, cu.kind, cu.old_status, cu.new_status, cu.message, cu.created_at,
              u.id AS author_id, u.name AS author_name, u.role AS author_role
       FROM complaint_updates cu
       JOIN users u ON cu.author_id = u.id
       WHERE cu.complaint_id = $1
       ORDER BY cu.created_at ASC`,
      [complaintId]
    );

    return res.json({
      complaint,
      timeline: updatesRes.rows,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/complaints/:id/comments
 * Resident adds a comment to their complaint.
 * Not allowed on closed complaints.
 */
export const addResidentComment = async (req, res, next) => {
  try {
    const complaintId = parseInt(req.params.id, 10);
    if (isNaN(complaintId)) {
      return res.status(404).json({ message: 'Complaint not found.' });
    }

    const cRes = await query(
      `SELECT id, raised_by, status, title FROM complaints WHERE id = $1 AND raised_by = $2`,
      [complaintId, req.user.id]
    );

    if (cRes.rows.length === 0) {
      return res.status(404).json({ message: 'Complaint not found.' });
    }

    const complaint = cRes.rows[0];

    if (complaint.status === 'closed') {
      return res.status(400).json({
        message: 'Cannot add comment to a closed complaint.',
      });
    }

    const { message } = req.body;
    if (!message || typeof message !== 'string' || message.trim().length === 0 || message.trim().length > 1000) {
      return res.status(400).json({
        message: 'Comment message must be between 1 and 1000 characters.',
      });
    }

    const cleanMessage = message.trim();

    const insertUpdate = await query(
      `INSERT INTO complaint_updates (complaint_id, author_id, kind, message)
       VALUES ($1, $2, 'comment', $3)
       RETURNING id, complaint_id, author_id, kind, message, created_at`,
      [complaintId, req.user.id, cleanMessage]
    );

    const updateRow = insertUpdate.rows[0];
    updateRow.author_name = req.user.name;
    updateRow.author_role = req.user.role;

    // Touch complaints.updated_at
    await query(`UPDATE complaints SET updated_at = NOW() WHERE id = $1`, [complaintId]);

    // Realtime: emit "complaint:updated" to "admins" room
    try {
      const io = getIO();
      io.to('admins').emit('complaint:updated', {
        id: complaintId,
        new_status: complaint.status,
        kind: 'comment',
        author_name: req.user.name,
      });
    } catch (err) {
      console.error('[Socket] Failed to emit complaint:updated:', err.message);
    }

    return res.status(201).json({
      success: true,
      message: 'Comment added successfully.',
      comment: updateRow,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/complaints/:id/reopen
 * Resident reopens a resolved complaint (changes resolved -> open).
 * Only allowed when status is 'resolved'.
 */
export const reopenResidentComplaint = async (req, res, next) => {
  try {
    const complaintId = parseInt(req.params.id, 10);
    if (isNaN(complaintId)) {
      return res.status(404).json({ message: 'Complaint not found.' });
    }

    const cRes = await query(
      `SELECT id, raised_by, status, title FROM complaints WHERE id = $1 AND raised_by = $2`,
      [complaintId, req.user.id]
    );

    if (cRes.rows.length === 0) {
      return res.status(404).json({ message: 'Complaint not found.' });
    }

    const complaint = cRes.rows[0];

    if (complaint.status !== 'resolved') {
      return res.status(400).json({
        message: 'Only resolved complaints can be reopened.',
      });
    }

    const { message } = req.body || {};
    const note = (typeof message === 'string' && message.trim()) ? message.trim() : 'Complaint reopened by resident.';

    // Update status to open, clear resolved_at, touch updated_at
    const updateRes = await query(
      `UPDATE complaints
       SET status = 'open', resolved_at = NULL, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [complaintId]
    );

    // Record status_change in timeline
    await query(
      `INSERT INTO complaint_updates (complaint_id, author_id, kind, old_status, new_status, message)
       VALUES ($1, $2, 'status_change', 'resolved', 'open', $3)`,
      [complaintId, req.user.id, note]
    );

    // Realtime: emit "complaint:updated" to "admins" room
    try {
      const io = getIO();
      io.to('admins').emit('complaint:updated', {
        id: complaintId,
        new_status: 'open',
        kind: 'status_change',
        author_name: req.user.name,
      });
    } catch (err) {
      console.error('[Socket] Failed to emit complaint:updated:', err.message);
    }

    return res.json({
      success: true,
      message: 'Complaint reopened successfully.',
      complaint: updateRes.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

/**
 * -------------------------------------------------------------
 * ADMIN CONTROLLERS
 * -------------------------------------------------------------
 */

/**
 * GET /api/admin/complaints
 * Admin lists all complaints with filters, search, pagination, and status card counts.
 */
export const getAdminComplaints = async (req, res, next) => {
  try {
    const { status, category, priority, flat_id, q, page = 1, pageSize = 20 } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(pageSize, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    // Society-wide status counts for admin stat cards
    const countsRes = await query(
      `SELECT
         COUNT(*)::int AS all,
         COUNT(CASE WHEN status = 'open' THEN 1 END)::int AS open,
         COUNT(CASE WHEN status = 'in_progress' THEN 1 END)::int AS in_progress,
         COUNT(CASE WHEN status = 'resolved' THEN 1 END)::int AS resolved,
         COUNT(CASE WHEN status = 'closed' THEN 1 END)::int AS closed
       FROM complaints`
    );

    const counts = countsRes.rows[0] || {
      all: 0,
      open: 0,
      in_progress: 0,
      resolved: 0,
      closed: 0,
    };

    // Filter clauses
    const conditions = [];
    const params = [];

    if (status && VALID_STATUSES.includes(status)) {
      params.push(status);
      conditions.push(`c.status = $${params.length}`);
    }

    if (category && VALID_CATEGORIES.includes(category)) {
      params.push(category);
      conditions.push(`c.category = $${params.length}`);
    }

    if (priority && VALID_PRIORITIES.includes(priority)) {
      params.push(priority);
      conditions.push(`c.priority = $${params.length}`);
    }

    if (flat_id && !isNaN(parseInt(flat_id, 10))) {
      params.push(parseInt(flat_id, 10));
      conditions.push(`c.flat_id = $${params.length}`);
    }

    if (q && typeof q === 'string' && q.trim()) {
      params.push(`%${q.trim()}%`);
      conditions.push(`(c.title ILIKE $${params.length} OR c.description ILIKE $${params.length})`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countQuery = await query(
      `SELECT COUNT(*)::int AS total FROM complaints c ${whereClause}`,
      params
    );
    const total = countQuery.rows[0]?.total || 0;

    const dataParams = [...params, limitNum, offset];
    const dataQuery = await query(
      `SELECT c.id, c.flat_id, c.raised_by, c.title, c.description, c.category,
              c.priority, c.status, c.created_at, c.updated_at, c.resolved_at,
              f.block, f.number AS flat_number,
              u.name AS resident_name, u.phone AS resident_phone, u.email AS resident_email
       FROM complaints c
       JOIN flats f ON c.flat_id = f.id
       JOIN users u ON c.raised_by = u.id
       ${whereClause}
       ORDER BY c.created_at DESC
       LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
      dataParams
    );

    return res.json({
      items: dataQuery.rows,
      total,
      page: pageNum,
      pageSize: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      counts,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/admin/complaints/:id
 * Admin gets full details and timeline of any complaint.
 */
export const getAdminComplaintById = async (req, res, next) => {
  try {
    const complaintId = parseInt(req.params.id, 10);
    if (isNaN(complaintId)) {
      return res.status(404).json({ message: 'Complaint not found.' });
    }

    const cRes = await query(
      `SELECT c.id, c.flat_id, c.raised_by, c.title, c.description, c.category,
              c.priority, c.status, c.created_at, c.updated_at, c.resolved_at,
              f.block, f.number AS flat_number,
              u.name AS resident_name, u.phone AS resident_phone, u.email AS resident_email
       FROM complaints c
       JOIN flats f ON c.flat_id = f.id
       JOIN users u ON c.raised_by = u.id
       WHERE c.id = $1`,
      [complaintId]
    );

    if (cRes.rows.length === 0) {
      return res.status(404).json({ message: 'Complaint not found.' });
    }

    const complaint = cRes.rows[0];

    const updatesRes = await query(
      `SELECT cu.id, cu.kind, cu.old_status, cu.new_status, cu.message, cu.created_at,
              u.id AS author_id, u.name AS author_name, u.role AS author_role
       FROM complaint_updates cu
       JOIN users u ON cu.author_id = u.id
       WHERE cu.complaint_id = $1
       ORDER BY cu.created_at ASC`,
      [complaintId]
    );

    return res.json({
      complaint,
      timeline: updatesRes.rows,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /api/admin/complaints/:id/status
 * Admin transitions the complaint status.
 * Takes { status, message? }.
 * Valid transitions:
 *  - open -> in_progress, resolved
 *  - in_progress -> resolved, open
 *  - resolved -> closed, open
 * Sets resolved_at when moving to resolved, clears it if reopened.
 */
export const updateAdminComplaintStatus = async (req, res, next) => {
  try {
    const complaintId = parseInt(req.params.id, 10);
    if (isNaN(complaintId)) {
      return res.status(404).json({ message: 'Complaint not found.' });
    }

    const { status, message } = req.body;
    if (!status || !VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        message: `Status must be one of: ${VALID_STATUSES.join(', ')}.`,
      });
    }

    const cRes = await query(
      `SELECT id, raised_by, status, title FROM complaints WHERE id = $1`,
      [complaintId]
    );

    if (cRes.rows.length === 0) {
      return res.status(404).json({ message: 'Complaint not found.' });
    }

    const complaint = cRes.rows[0];
    const currentStatus = complaint.status;

    if (currentStatus === status) {
      return res.status(400).json({
        message: `Complaint is already in '${status}' status.`,
      });
    }

    const allowedNext = ALLOWED_ADMIN_TRANSITIONS[currentStatus] || [];
    if (!allowedNext.includes(status)) {
      return res.status(400).json({
        message: `Invalid status transition from '${currentStatus}' to '${status}'.`,
      });
    }

    const cleanMessage = (typeof message === 'string' && message.trim()) ? message.trim() : null;

    let updateSql = `UPDATE complaints SET status = $1, updated_at = NOW()`;
    const params = [status];

    if (status === 'resolved') {
      updateSql += `, resolved_at = NOW()`;
    } else if (currentStatus === 'resolved' && (status === 'open' || status === 'in_progress')) {
      updateSql += `, resolved_at = NULL`;
    }

    updateSql += ` WHERE id = $2 RETURNING *`;
    params.push(complaintId);

    const updateRes = await query(updateSql, params);

    // Record status_change in timeline
    await query(
      `INSERT INTO complaint_updates (complaint_id, author_id, kind, old_status, new_status, message)
       VALUES ($1, $2, 'status_change', $3, $4, $5)`,
      [complaintId, req.user.id, currentStatus, status, cleanMessage]
    );

    // Realtime: emit "complaint:updated" to room "user:{raised_by}"
    try {
      const io = getIO();
      io.to(`user:${complaint.raised_by}`).emit('complaint:updated', {
        id: complaintId,
        new_status: status,
        kind: 'status_change',
        message: cleanMessage,
        author_name: req.user.name,
      });
    } catch (err) {
      console.error('[Socket] Failed to emit complaint:updated:', err.message);
    }

    // Trigger 4 (fire and forget): Complaint status change -> notify resident who raised it
    sendToUsers([complaint.raised_by], {
      title: 'Complaint update',
      body: `${complaint.title}: Status changed to ${status}`,
      tag: `complaint-${complaintId}`,
      url: '/resident/complaints',
      kind: 'complaint',
    }).catch((err) => {
      console.error('[Complaint Controller] Error dispatching resident status push:', err.message);
    });

    return res.json({
      success: true,
      message: `Complaint status updated to '${status}'.`,
      complaint: updateRes.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/admin/complaints/:id/comments
 * Admin adds a comment to any complaint.
 * Not allowed on closed complaints.
 */
export const addAdminComment = async (req, res, next) => {
  try {
    const complaintId = parseInt(req.params.id, 10);
    if (isNaN(complaintId)) {
      return res.status(404).json({ message: 'Complaint not found.' });
    }

    const cRes = await query(
      `SELECT id, raised_by, status, title FROM complaints WHERE id = $1`,
      [complaintId]
    );

    if (cRes.rows.length === 0) {
      return res.status(404).json({ message: 'Complaint not found.' });
    }

    const complaint = cRes.rows[0];

    if (complaint.status === 'closed') {
      return res.status(400).json({
        message: 'Cannot add comment to a closed complaint.',
      });
    }

    const { message } = req.body;
    if (!message || typeof message !== 'string' || message.trim().length === 0 || message.trim().length > 1000) {
      return res.status(400).json({
        message: 'Comment message must be between 1 and 1000 characters.',
      });
    }

    const cleanMessage = message.trim();

    const insertUpdate = await query(
      `INSERT INTO complaint_updates (complaint_id, author_id, kind, message)
       VALUES ($1, $2, 'comment', $3)
       RETURNING id, complaint_id, author_id, kind, message, created_at`,
      [complaintId, req.user.id, cleanMessage]
    );

    const updateRow = insertUpdate.rows[0];
    updateRow.author_name = req.user.name;
    updateRow.author_role = req.user.role;

    // Touch complaints.updated_at
    await query(`UPDATE complaints SET updated_at = NOW() WHERE id = $1`, [complaintId]);

    // Realtime: emit "complaint:updated" to room "user:{raised_by}"
    try {
      const io = getIO();
      io.to(`user:${complaint.raised_by}`).emit('complaint:updated', {
        id: complaintId,
        new_status: complaint.status,
        kind: 'comment',
        message: cleanMessage,
        author_name: req.user.name,
      });
    } catch (err) {
      console.error('[Socket] Failed to emit complaint:updated:', err.message);
    }

    // Trigger 4 (fire and forget): Admin comment -> notify resident who raised it
    sendToUsers([complaint.raised_by], {
      title: 'Complaint update',
      body: `${complaint.title}: New comment`,
      tag: `complaint-${complaintId}`,
      url: '/resident/complaints',
      kind: 'complaint',
    }).catch((err) => {
      console.error('[Complaint Controller] Error dispatching resident comment push:', err.message);
    });

    return res.status(201).json({
      success: true,
      message: 'Comment added successfully.',
      comment: updateRow,
    });
  } catch (err) {
    next(err);
  }
};
