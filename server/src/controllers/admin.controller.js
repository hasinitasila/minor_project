import bcrypt from 'bcryptjs';
import { query } from '../db/index.js';

// ==========================================
// 1. STATS
// ==========================================
export const getStats = async (req, res) => {
  try {
    // Run stats queries in parallel
    const [
      flatsRes,
      residentsRes,
      guardsRes,
      visitorsTodayRes,
      currentlyInsideRes,
      openComplaintsRes,
    ] = await Promise.all([
      // Total Flats
      query('SELECT COUNT(*)::int AS count FROM flats'),
      // Total Residents
      query("SELECT COUNT(*)::int AS count FROM users WHERE role = 'resident'"),
      // Total Guards
      query("SELECT COUNT(*)::int AS count FROM users WHERE role = 'guard'"),
      // Visitors Today (Asia/Kolkata timezone)
      query(`
        SELECT COUNT(*)::int AS count
        FROM visits
        WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date
           OR (entry_time IS NOT NULL AND (entry_time AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date)
      `),
      // Currently Inside
      query("SELECT COUNT(*)::int AS count FROM visits WHERE status = 'inside'"),
      // Open Complaints
      query("SELECT COUNT(*)::int AS count FROM complaints WHERE status = 'open'"),
    ]);

    res.status(200).json({
      totalFlats: flatsRes.rows[0].count,
      totalResidents: residentsRes.rows[0].count,
      totalGuards: guardsRes.rows[0].count,
      visitorsToday: visitorsTodayRes.rows[0].count,
      currentlyInside: currentlyInsideRes.rows[0].count,
      openComplaints: openComplaintsRes.rows[0].count,
    });
  } catch (err) {
    console.error('[Admin Stats] Error:', err.message);
    res.status(500).json({ message: 'Failed to retrieve society statistics.' });
  }
};

// ==========================================
// 2. FLATS MANAGEMENT
// ==========================================

// GET /api/admin/flats
export const getFlats = async (req, res) => {
  const { search } = req.query;

  try {
    let sql = `
      SELECT f.id, f.block, f.number, f.created_at,
             COUNT(u.id)::int AS resident_count
      FROM flats f
      LEFT JOIN users u ON u.flat_id = f.id AND u.role = 'resident' AND u.is_active = true
    `;
    const params = [];

    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      sql += `
        WHERE f.block ILIKE $1
           OR f.number ILIKE $1
           OR (f.block || ' ' || f.number) ILIKE $1
           OR (f.block || '-' || f.number) ILIKE $1
      `;
    }

    sql += `
      GROUP BY f.id, f.block, f.number, f.created_at
      ORDER BY f.block ASC, f.number ASC
    `;

    const result = await query(sql, params);
    res.status(200).json({ flats: result.rows });
  } catch (err) {
    console.error('[Admin getFlats] Error:', err.message);
    res.status(500).json({ message: 'Failed to fetch flats list.' });
  }
};

// POST /api/admin/flats
export const createFlat = async (req, res) => {
  const { block, number } = req.body;

  if (!block || !block.trim() || !number || !number.trim()) {
    return res.status(400).json({ message: 'Block and flat number are required.' });
  }

  const cleanBlock = block.trim();
  const cleanNumber = number.trim();

  try {
    // Check duplicate
    const duplicateCheck = await query(
      'SELECT id FROM flats WHERE LOWER(TRIM(block)) = LOWER($1) AND LOWER(TRIM(number)) = LOWER($2)',
      [cleanBlock, cleanNumber]
    );

    if (duplicateCheck.rows.length > 0) {
      return res.status(409).json({
        message: `Flat "${cleanBlock} - ${cleanNumber}" already exists.`,
      });
    }

    const insertRes = await query(
      'INSERT INTO flats (block, number) VALUES ($1, $2) RETURNING id, block, number, created_at',
      [cleanBlock, cleanNumber]
    );

    res.status(201).json({
      message: 'Flat created successfully.',
      flat: {
        ...insertRes.rows[0],
        resident_count: 0,
      },
    });
  } catch (err) {
    console.error('[Admin createFlat] Error:', err.message);
    res.status(500).json({ message: 'Failed to create flat.' });
  }
};

// PUT /api/admin/flats/:id
export const updateFlat = async (req, res) => {
  const { id } = req.params;
  const { block, number } = req.body;

  if (!block || !block.trim() || !number || !number.trim()) {
    return res.status(400).json({ message: 'Block and flat number are required.' });
  }

  const cleanBlock = block.trim();
  const cleanNumber = number.trim();

  try {
    // Check flat exists
    const flatCheck = await query('SELECT id FROM flats WHERE id = $1', [id]);
    if (flatCheck.rows.length === 0) {
      return res.status(404).json({ message: 'Flat not found.' });
    }

    // Check duplicate with another flat
    const duplicateCheck = await query(
      'SELECT id FROM flats WHERE LOWER(TRIM(block)) = LOWER($1) AND LOWER(TRIM(number)) = LOWER($2) AND id != $3',
      [cleanBlock, cleanNumber, id]
    );

    if (duplicateCheck.rows.length > 0) {
      return res.status(409).json({
        message: `Another flat with "${cleanBlock} - ${cleanNumber}" already exists.`,
      });
    }

    const updateRes = await query(
      'UPDATE flats SET block = $1, number = $2 WHERE id = $3 RETURNING id, block, number, created_at',
      [cleanBlock, cleanNumber, id]
    );

    // Get current resident count
    const resCount = await query(
      "SELECT COUNT(*)::int AS count FROM users WHERE flat_id = $1 AND role = 'resident' AND is_active = true",
      [id]
    );

    res.status(200).json({
      message: 'Flat updated successfully.',
      flat: {
        ...updateRes.rows[0],
        resident_count: resCount.rows[0].count,
      },
    });
  } catch (err) {
    console.error('[Admin updateFlat] Error:', err.message);
    res.status(500).json({ message: 'Failed to update flat.' });
  }
};

// DELETE /api/admin/flats/:id
export const deleteFlat = async (req, res) => {
  const { id } = req.params;

  try {
    const flatCheck = await query('SELECT id, block, number FROM flats WHERE id = $1', [id]);
    if (flatCheck.rows.length === 0) {
      return res.status(404).json({ message: 'Flat not found.' });
    }

    // Block deleting a flat that has residents, passes, or visits, with a clear message
    const [residentsCheck, passesCheck, visitsCheck] = await Promise.all([
      query('SELECT COUNT(*)::int AS count FROM users WHERE flat_id = $1', [id]),
      query('SELECT COUNT(*)::int AS count FROM passes WHERE flat_id = $1', [id]),
      query('SELECT COUNT(*)::int AS count FROM visits WHERE flat_id = $1', [id]),
    ]);

    const residentCount = residentsCheck.rows[0].count;
    const passCount = passesCheck.rows[0].count;
    const visitCount = visitsCheck.rows[0].count;

    if (residentCount > 0 || passCount > 0 || visitCount > 0) {
      const reasons = [];
      if (residentCount > 0) reasons.push(`${residentCount} registered resident(s)`);
      if (passCount > 0) reasons.push(`${passCount} visitor pass(es)`);
      if (visitCount > 0) reasons.push(`${visitCount} visit record(s)`);

      return res.status(400).json({
        message: `Cannot delete flat: it still has associated ${reasons.join(', ')}. Please reassign or remove them before deleting this flat.`,
      });
    }

    await query('DELETE FROM flats WHERE id = $1', [id]);
    res.status(200).json({ message: 'Flat deleted successfully.' });
  } catch (err) {
    console.error('[Admin deleteFlat] Error:', err.message);
    res.status(500).json({ message: 'Failed to delete flat.' });
  }
};

// ==========================================
// 3. USERS MANAGEMENT
// ==========================================

// GET /api/admin/users
export const getUsers = async (req, res) => {
  const { role, search } = req.query;

  try {
    let sql = `
      SELECT u.id, u.name, u.email, u.phone, u.role, u.flat_id, u.is_active, u.created_at,
             f.block, f.number AS flat_number
      FROM users u
      LEFT JOIN flats f ON u.flat_id = f.id
      WHERE 1=1
    `;
    const params = [];
    let paramIndex = 1;

    if (role && ['resident', 'guard', 'admin'].includes(role)) {
      sql += ` AND u.role = $${paramIndex++}`;
      params.push(role);
    }

    if (search && search.trim()) {
      sql += ` AND (
        u.name ILIKE $${paramIndex}
        OR u.email ILIKE $${paramIndex}
        OR u.phone ILIKE $${paramIndex}
        OR f.block ILIKE $${paramIndex}
        OR f.number ILIKE $${paramIndex}
        OR (f.block || ' ' || f.number) ILIKE $${paramIndex}
        OR (f.block || '-' || f.number) ILIKE $${paramIndex}
      )`;
      params.push(`%${search.trim()}%`);
      paramIndex++;
    }

    sql += ' ORDER BY u.created_at DESC';

    const result = await query(sql, params);
    res.status(200).json({ users: result.rows });
  } catch (err) {
    console.error('[Admin getUsers] Error:', err.message);
    res.status(500).json({ message: 'Failed to fetch users.' });
  }
};

// POST /api/admin/users
export const createUser = async (req, res) => {
  const { name, email, phone, role, password, flat_id } = req.body;

  // 1. Validate required fields
  if (!name || !name.trim()) {
    return res.status(400).json({ message: 'Full name is required.' });
  }
  if (!email || !email.trim()) {
    return res.status(400).json({ message: 'Email address is required.' });
  }

  // 2. Validate email format
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email.trim())) {
    return res.status(400).json({ message: 'Please provide a valid email address.' });
  }

  // 3. Validate role (resident or guard only)
  if (!role || !['resident', 'guard'].includes(role)) {
    return res.status(400).json({
      message: 'Admins can only create Residents or Guards. Additional Admins cannot be created.',
    });
  }

  // 4. Validate temporary password (min 8 characters)
  if (!password || password.length < 8) {
    return res.status(400).json({
      message: 'Temporary password must be at least 8 characters long.',
    });
  }

  // 5. Validate flat_id according to role
  let assignedFlatId = null;
  if (role === 'resident') {
    if (!flat_id) {
      return res.status(400).json({
        message: 'A flat assignment is required for resident accounts.',
      });
    }
    const flatExists = await query('SELECT id FROM flats WHERE id = $1', [flat_id]);
    if (flatExists.rows.length === 0) {
      return res.status(400).json({ message: 'The selected flat does not exist.' });
    }
    assignedFlatId = Number(flat_id);
  } else if (role === 'guard') {
    // Must be empty for guards
    assignedFlatId = null;
  }

  const cleanEmail = email.trim().toLowerCase();

  try {
    // 6. Check unique email
    const duplicateEmail = await query(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1)',
      [cleanEmail]
    );

    if (duplicateEmail.rows.length > 0) {
      return res.status(409).json({
        message: 'A user with this email address already exists.',
      });
    }

    // 7. Hash password with bcryptjs
    const passwordHash = await bcrypt.hash(password, 10);

    // 8. Insert user
    const insertRes = await query(
      `INSERT INTO users (name, email, phone, password_hash, role, flat_id, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, true)
       RETURNING id, name, email, phone, role, flat_id, is_active, created_at`,
      [name.trim(), cleanEmail, phone ? phone.trim() : null, passwordHash, role, assignedFlatId]
    );

    const newUser = insertRes.rows[0];

    // If resident, fetch flat block/number for display
    let flatInfo = null;
    if (assignedFlatId) {
      const flatData = await query('SELECT block, number FROM flats WHERE id = $1', [assignedFlatId]);
      if (flatData.rows.length > 0) {
        flatInfo = flatData.rows[0];
      }
    }

    res.status(201).json({
      message: `${role === 'resident' ? 'Resident' : 'Guard'} account created successfully.`,
      user: {
        ...newUser,
        block: flatInfo ? flatInfo.block : null,
        flat_number: flatInfo ? flatInfo.number : null,
      },
    });
  } catch (err) {
    console.error('[Admin createUser] Error:', err.message);
    res.status(500).json({ message: 'Failed to create user.' });
  }
};

// PUT /api/admin/users/:id
export const updateUser = async (req, res) => {
  const { id } = req.params;
  const { name, email, phone, flat_id } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ message: 'Full name is required.' });
  }
  if (!email || !email.trim()) {
    return res.status(400).json({ message: 'Email address is required.' });
  }

  const cleanEmail = email.trim().toLowerCase();

  try {
    const existing = await query('SELECT id, role, flat_id FROM users WHERE id = $1', [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const user = existing.rows[0];

    // Check duplicate email on another user
    const duplicateEmail = await query(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND id != $2',
      [cleanEmail, id]
    );

    if (duplicateEmail.rows.length > 0) {
      return res.status(409).json({
        message: 'Another user with this email address already exists.',
      });
    }

    let assignedFlatId = user.flat_id;
    if (user.role === 'resident') {
      if (flat_id) {
        const flatExists = await query('SELECT id FROM flats WHERE id = $1', [flat_id]);
        if (flatExists.rows.length === 0) {
          return res.status(400).json({ message: 'The selected flat does not exist.' });
        }
        assignedFlatId = Number(flat_id);
      }
    } else {
      assignedFlatId = null;
    }

    const updateRes = await query(
      `UPDATE users
       SET name = $1, email = $2, phone = $3, flat_id = $4
       WHERE id = $5
       RETURNING id, name, email, phone, role, flat_id, is_active, created_at`,
      [name.trim(), cleanEmail, phone ? phone.trim() : null, assignedFlatId, id]
    );

    // Fetch flat info
    let flatInfo = null;
    if (assignedFlatId) {
      const flatData = await query('SELECT block, number FROM flats WHERE id = $1', [assignedFlatId]);
      if (flatData.rows.length > 0) flatInfo = flatData.rows[0];
    }

    res.status(200).json({
      message: 'User details updated successfully.',
      user: {
        ...updateRes.rows[0],
        block: flatInfo ? flatInfo.block : null,
        flat_number: flatInfo ? flatInfo.number : null,
      },
    });
  } catch (err) {
    console.error('[Admin updateUser] Error:', err.message);
    res.status(500).json({ message: 'Failed to update user.' });
  }
};

// PATCH /api/admin/users/:id/status
export const toggleUserStatus = async (req, res) => {
  const { id } = req.params;
  const { is_active } = req.body;

  if (typeof is_active !== 'boolean') {
    return res.status(400).json({ message: 'is_active must be a boolean value.' });
  }

  try {
    const existing = await query('SELECT id, name, email, role, is_active FROM users WHERE id = $1', [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const targetUser = existing.rows[0];

    // Rule: Admins cannot deactivate themselves or any admin account
    if (targetUser.role === 'admin') {
      return res.status(403).json({
        message: 'Administrator accounts cannot be deactivated.',
      });
    }

    if (Number(id) === req.user.id) {
      return res.status(403).json({
        message: 'You cannot deactivate your own account.',
      });
    }

    const updateRes = await query(
      `UPDATE users
       SET is_active = $1
       WHERE id = $2
       RETURNING id, name, email, role, is_active`,
      [is_active, id]
    );

    res.status(200).json({
      message: `Account has been ${is_active ? 'activated' : 'deactivated'} successfully.`,
      user: updateRes.rows[0],
    });
  } catch (err) {
    console.error('[Admin toggleUserStatus] Error:', err.message);
    res.status(500).json({ message: 'Failed to update account status.' });
  }
};

// POST /api/admin/users/:id/reset-password
export const resetUserPassword = async (req, res) => {
  const { id } = req.params;
  const { password } = req.body;

  if (!password || password.length < 8) {
    return res.status(400).json({
      message: 'New password must be at least 8 characters long.',
    });
  }

  try {
    const existing = await query('SELECT id, role, name, email FROM users WHERE id = $1', [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const target = existing.rows[0];
    if (target.role === 'admin' && Number(id) !== req.user.id) {
      return res.status(403).json({
        message: 'Cannot reset another administrator password through this endpoint.',
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, id]);

    res.status(200).json({
      message: `Password for ${target.name} has been reset successfully.`,
    });
  } catch (err) {
    console.error('[Admin resetUserPassword] Error:', err.message);
    res.status(500).json({ message: 'Failed to reset password.' });
  }
};
