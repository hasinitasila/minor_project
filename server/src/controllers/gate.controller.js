import { pool, query } from '../db/index.js';

// Helper to format timestamps nicely in IST
const formatISTTime = (isoString) => {
  if (!isoString) return '';
  return new Date(isoString).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

// POST /api/gate/verify
export const verifyPass = async (req, res) => {
  const { code } = req.body;

  if (!code || typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
    return res.status(400).json({
      valid: false,
      reason: 'invalid_format',
      message: 'Code must be exactly 6 digits.',
      pass: null,
    });
  }

  const cleanCode = code.trim();

  try {
    const result = await query(
      `SELECT p.id, p.resident_id, p.flat_id, p.visitor_name, p.visitor_phone, p.purpose,
              p.code, p.valid_from, p.valid_to, p.status, p.created_at,
              f.block, f.number AS flat_number, u.name AS resident_name
       FROM passes p
       LEFT JOIN flats f ON p.flat_id = f.id
       LEFT JOIN users u ON p.resident_id = u.id
       WHERE p.code = $1`,
      [cleanCode]
    );

    // 1. Not found
    if (result.rows.length === 0) {
      return res.status(200).json({
        valid: false,
        reason: 'not_found',
        message: 'No pass found with this code.',
        pass: null,
      });
    }

    const pass = result.rows[0];
    const now = new Date();
    const startDate = new Date(pass.valid_from);
    const endDate = new Date(pass.valid_to);

    // 2. Cancelled
    if (pass.status === 'cancelled') {
      return res.status(200).json({
        valid: false,
        reason: 'cancelled',
        message: 'This pass has been cancelled by the resident.',
        pass: {
          visitor_name: pass.visitor_name,
          purpose: pass.purpose,
          flat: pass.block && pass.flat_number ? `${pass.block} - ${pass.flat_number}` : 'Unassigned',
        },
      });
    }

    // 3. Used
    if (pass.status === 'used') {
      return res.status(200).json({
        valid: false,
        reason: 'used',
        message: 'This pass has already been used.',
        pass: {
          visitor_name: pass.visitor_name,
          purpose: pass.purpose,
          flat: pass.block && pass.flat_number ? `${pass.block} - ${pass.flat_number}` : 'Unassigned',
        },
      });
    }

    // 4. Not yet valid
    if (now < startDate) {
      const startsFormatted = formatISTTime(pass.valid_from);
      return res.status(200).json({
        valid: false,
        reason: 'not_yet_valid',
        message: `This pass is not valid until ${startsFormatted}.`,
        valid_from: pass.valid_from,
        pass: {
          visitor_name: pass.visitor_name,
          purpose: pass.purpose,
          flat: pass.block && pass.flat_number ? `${pass.block} - ${pass.flat_number}` : 'Unassigned',
          valid_from: pass.valid_from,
          valid_to: pass.valid_to,
        },
      });
    }

    // 5. Expired
    if (now > endDate) {
      const expiredFormatted = formatISTTime(pass.valid_to);
      return res.status(200).json({
        valid: false,
        reason: 'expired',
        message: `This pass expired at ${expiredFormatted}.`,
        valid_to: pass.valid_to,
        pass: {
          visitor_name: pass.visitor_name,
          purpose: pass.purpose,
          flat: pass.block && pass.flat_number ? `${pass.block} - ${pass.flat_number}` : 'Unassigned',
          valid_from: pass.valid_from,
          valid_to: pass.valid_to,
        },
      });
    }

    // 6. Valid Pass
    return res.status(200).json({
      valid: true,
      reason: null,
      message: 'Pass verified successfully.',
      pass: {
        id: pass.id,
        code: pass.code,
        visitor_name: pass.visitor_name,
        visitor_phone: pass.visitor_phone,
        purpose: pass.purpose,
        flat: pass.block && pass.flat_number ? `${pass.block} - ${pass.flat_number}` : 'Unassigned Flat',
        block: pass.block,
        flat_number: pass.flat_number,
        resident_name: pass.resident_name || 'Resident',
        valid_from: pass.valid_from,
        valid_to: pass.valid_to,
      },
    });
  } catch (err) {
    console.error('[Gate Controller] verifyPass error:', err.message);
    res.status(500).json({ message: 'Failed to verify pass.' });
  }
};

// POST /api/gate/entry
export const logEntry = async (req, res) => {
  const { code } = req.body;

  if (!code || typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
    return res.status(400).json({ message: 'Code must be exactly 6 digits.' });
  }

  const cleanCode = code.trim();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Lock pass row with FOR UPDATE OF p
    const lockRes = await client.query(
      `SELECT p.id, p.resident_id, p.flat_id, p.visitor_name, p.visitor_phone, p.purpose,
              p.code, p.valid_from, p.valid_to, p.status, p.created_at,
              f.block, f.number AS flat_number, u.name AS resident_name
       FROM passes p
       LEFT JOIN flats f ON p.flat_id = f.id
       LEFT JOIN users u ON p.resident_id = u.id
       WHERE p.code = $1
       FOR UPDATE OF p`,
      [cleanCode]
    );

    if (lockRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        reason: 'not_found',
        message: 'No pass found with this code.',
      });
    }

    const pass = lockRes.rows[0];
    const now = new Date();
    const startDate = new Date(pass.valid_from);
    const endDate = new Date(pass.valid_to);

    // Re-check every rule
    if (pass.status === 'cancelled') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        reason: 'cancelled',
        message: 'This pass has been cancelled by the resident.',
      });
    }

    if (pass.status === 'used') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        reason: 'used',
        message: 'This pass has already been used.',
      });
    }

    if (now < startDate) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        reason: 'not_yet_valid',
        message: `This pass is not valid until ${formatISTTime(pass.valid_from)}.`,
      });
    }

    if (now > endDate) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        reason: 'expired',
        message: `This pass expired at ${formatISTTime(pass.valid_to)}.`,
      });
    }

    // 2. Create Visit record
    const insertVisitRes = await client.query(
      `INSERT INTO visits (
         flat_id, pass_id, visitor_name, visitor_phone, purpose,
         type, status, logged_by, entry_time
       ) VALUES ($1, $2, $3, $4, $5, 'pre_approved', 'inside', $6, CURRENT_TIMESTAMP)
       RETURNING id, flat_id, pass_id, visitor_name, visitor_phone, purpose, type, status, logged_by, entry_time, created_at`,
      [pass.flat_id, pass.id, pass.visitor_name, pass.visitor_phone, pass.purpose, req.user.id]
    );

    // 3. Mark Pass Used
    await client.query(
      "UPDATE passes SET status = 'used' WHERE id = $1",
      [pass.id]
    );

    await client.query('COMMIT');

    const visit = insertVisitRes.rows[0];

    return res.status(200).json({
      success: true,
      message: `Entry allowed for ${pass.visitor_name} to Flat ${pass.block} - ${pass.flat_number}.`,
      visit: {
        ...visit,
        block: pass.block,
        flat_number: pass.flat_number,
        resident_name: pass.resident_name,
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[Gate Controller] logEntry error:', err.message);
    res.status(500).json({ message: 'Failed to process visitor entry.' });
  } finally {
    client.release();
  }
};

// GET /api/gate/inside
export const getInsideVisits = async (req, res) => {
  try {
    const result = await query(
      `SELECT v.id, v.flat_id, v.pass_id, v.visitor_name, v.visitor_phone, v.purpose,
              v.type, v.status, v.entry_time, v.created_at,
              f.block, f.number AS flat_number,
              g.name AS guard_name
       FROM visits v
       LEFT JOIN flats f ON v.flat_id = f.id
       LEFT JOIN users g ON v.logged_by = g.id
       WHERE v.status = 'inside'
       ORDER BY v.entry_time ASC`
    );

    res.status(200).json({ visits: result.rows });
  } catch (err) {
    console.error('[Gate Controller] getInsideVisits error:', err.message);
    res.status(500).json({ message: 'Failed to fetch visitors currently inside.' });
  }
};

// PATCH /api/gate/exit/:visitId
export const logExit = async (req, res) => {
  const { visitId } = req.params;

  try {
    const checkRes = await query('SELECT id, status, visitor_name FROM visits WHERE id = $1', [visitId]);

    if (checkRes.rows.length === 0) {
      return res.status(404).json({ message: 'Visit record not found.' });
    }

    const visit = checkRes.rows[0];

    if (visit.status !== 'inside') {
      return res.status(400).json({
        message: `Cannot mark exit: visitor status is currently "${visit.status}".`,
      });
    }

    const updateRes = await query(
      `UPDATE visits
       SET status = 'exited', exit_time = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING id, flat_id, visitor_name, purpose, status, entry_time, exit_time`,
      [visitId]
    );

    res.status(200).json({
      message: `Exit recorded for ${visit.visitor_name}.`,
      visit: updateRes.rows[0],
    });
  } catch (err) {
    console.error('[Gate Controller] logExit error:', err.message);
    res.status(500).json({ message: 'Failed to log visitor exit.' });
  }
};
