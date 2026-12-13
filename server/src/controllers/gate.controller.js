import { pool, query } from '../db/index.js';
import { getIO } from '../socket.js';
import { sendToFlat, sendToUsers } from '../services/push.js';
import {
  DELIVERY_COMPANIES,
  AUTO_APPROVE_RULE_COMPANIES,
} from '../../../shared/deliveryConstants.mjs';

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

    // Trigger 2 (fire and forget): Notify resident who created the pass that their guest has arrived
    const arrivalTimeIST = formatISTTime(visit.entry_time);
    sendToUsers([pass.resident_id], {
      title: 'Your guest has arrived',
      body: `${pass.visitor_name} entered at ${arrivalTimeIST}`,
      tag: `arrival-${visit.id}`,
      url: '/resident/history',
      kind: 'arrival',
    }).catch((err) => {
      console.error('[Gate Controller] Error dispatching arrival push notification:', err.message);
    });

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
              v.company, v.auto_approved,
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

// GET /api/gate/flats (List flats for guard dropdown)
export const getGateFlats = async (req, res) => {
  try {
    const result = await query(
      `SELECT id, block, number FROM flats ORDER BY block ASC, number ASC`
    );
    res.status(200).json({ flats: result.rows });
  } catch (err) {
    console.error('[Gate Controller] getGateFlats error:', err.message);
    res.status(500).json({ message: 'Failed to fetch flats list.' });
  }
};

// POST /api/gate/walkin (Register walk-in, check auto-approval delivery rules, and emit real-time events)
export const createWalkin = async (req, res) => {
  const { visitor_name, visitor_phone, purpose, flat_id, company } = req.body;

  // 1. Validation
  if (!visitor_name || typeof visitor_name !== 'string' || !visitor_name.trim()) {
    return res.status(400).json({ message: 'Visitor name is required.' });
  }

  const cleanName = visitor_name.trim();

  let cleanPhone = null;
  if (visitor_phone && typeof visitor_phone === 'string' && visitor_phone.trim()) {
    const phone = visitor_phone.trim();
    if (!/^[6-9]\d{9}$/.test(phone)) {
      return res.status(400).json({
        message: 'Invalid phone number. Must be a 10-digit Indian mobile number starting with 6-9.',
      });
    }
    cleanPhone = phone;
  }

  const validPurposes = ['Guest', 'Family', 'Delivery', 'Cab', 'Service', 'Other'];
  const cleanPurpose = purpose && validPurposes.includes(purpose) ? purpose : 'Guest';

  // Validate delivery company when purpose is "Delivery"; ignore otherwise
  let cleanCompany = null;
  if (cleanPurpose === 'Delivery') {
    if (!company || typeof company !== 'string' || !DELIVERY_COMPANIES.includes(company.trim())) {
      return res.status(400).json({
        message: `Delivery company is required and must be one of: ${DELIVERY_COMPANIES.join(', ')}.`,
      });
    }
    cleanCompany = company.trim();
  }

  if (!flat_id) {
    return res.status(400).json({ message: 'Target flat is required.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 2. Verify flat exists
    const flatRes = await client.query('SELECT id, block, number FROM flats WHERE id = $1', [flat_id]);
    if (flatRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Selected flat does not exist.' });
    }
    const targetFlat = flatRes.rows[0];

    // 3. Check for an active, unexpired delivery auto-approval rule (in SQL against NOW())
    let matchedRule = null;
    if (
      cleanPurpose === 'Delivery' &&
      cleanCompany &&
      AUTO_APPROVE_RULE_COMPANIES.includes(cleanCompany)
    ) {
      const ruleRes = await client.query(
        `SELECT id, company, expires_at
         FROM delivery_rules
         WHERE flat_id = $1
           AND company = $2
           AND is_active = TRUE
           AND expires_at > NOW()
         ORDER BY expires_at DESC
         LIMIT 1
         FOR SHARE`,
        [targetFlat.id, cleanCompany]
      );
      if (ruleRes.rows.length > 0) {
        matchedRule = ruleRes.rows[0];
      }
    }

    const isAutoApproved = Boolean(matchedRule);
    const initialStatus = isAutoApproved ? 'approved' : 'pending';

    // 4. Create visit record
    const insertRes = await client.query(
      `INSERT INTO visits (
         flat_id, visitor_name, visitor_phone, purpose, company, auto_approved,
         type, status, logged_by, decided_by, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, 'walk_in', $7, $8, NULL, CURRENT_TIMESTAMP)
       RETURNING id, flat_id, pass_id, visitor_name, visitor_phone, purpose, company, auto_approved, type, status, logged_by, decided_by, created_at`,
      [
        targetFlat.id,
        cleanName,
        cleanPhone,
        cleanPurpose,
        cleanCompany,
        isAutoApproved,
        initialStatus,
        req.user.id,
      ]
    );

    await client.query('COMMIT');

    const visit = insertRes.rows[0];

    const payload = {
      id: visit.id,
      visitor_name: visit.visitor_name,
      visitor_phone: visit.visitor_phone,
      purpose: visit.purpose,
      company: visit.company,
      auto_approved: visit.auto_approved,
      type: visit.type,
      status: visit.status,
      created_at: visit.created_at,
      flat: {
        id: targetFlat.id,
        block: targetFlat.block,
        number: targetFlat.number,
      },
      seconds_remaining: isAutoApproved ? 0 : 60,
    };

    if (isAutoApproved) {
      // 5A. Emit real-time events for auto-approved delivery
      try {
        const io = getIO();
        io.to('guards').emit('walkin:decided', {
          id: visit.id,
          status: 'approved',
          decision: 'approved',
          auto_approved: true,
          company: visit.company,
          purpose: visit.purpose,
          visitor_name: visit.visitor_name,
          flat_id: targetFlat.id,
          flat: payload.flat,
          decided_by: null,
        });

        io.to(`flat:${targetFlat.id}`).emit('delivery:auto_approved', {
          id: visit.id,
          visitor_name: visit.visitor_name,
          company: visit.company,
          purpose: visit.purpose,
          flat_id: targetFlat.id,
          flat: payload.flat,
          auto_approved: true,
          created_at: visit.created_at,
        });
      } catch (socketErr) {
        console.error('[Gate Controller] Socket emit error on auto-approved delivery:', socketErr.message);
      }

      // Fire-and-forget push notification to flat residents
      sendToFlat(targetFlat.id, {
        title: 'Delivery auto-approved',
        body: `${cleanCompany} delivery was let in automatically`,
        tag: `delivery-${visit.id}`,
        url: '/resident/deliveries',
        kind: 'delivery_auto_approved',
      }).catch((err) => {
        console.error('[Gate Controller] Error dispatching auto-approved delivery push:', err.message);
      });

      return res.status(201).json({
        success: true,
        auto_approved: true,
        message: `Auto-approved: ${cleanCompany} delivery for ${targetFlat.block} - ${targetFlat.number}.`,
        visit: payload,
      });
    }

    // 5B. Emit normal live approval request to the resident room
    try {
      const io = getIO();
      io.to(`flat:${targetFlat.id}`).emit('walkin:request', payload);
    } catch (socketErr) {
      console.error('[Gate Controller] Socket emit error on walkin request:', socketErr.message);
    }

    // Trigger 1 (fire and forget): Notify all active residents of that flat
    const pushPurposeLabel = cleanCompany ? `${cleanCompany} delivery` : cleanPurpose;
    sendToFlat(
      targetFlat.id,
      {
        title: 'Visitor at the gate',
        body: `${cleanName} (${pushPurposeLabel}) is waiting for your approval`,
        tag: `walkin-${visit.id}`,
        url: '/resident',
        requireInteraction: true,
        kind: 'walkin',
      },
      {
        TTL: 60,
        urgency: 'high',
      }
    ).catch((err) => {
      console.error('[Gate Controller] Error dispatching walkin push notification:', err.message);
    });

    return res.status(201).json({
      success: true,
      auto_approved: false,
      message: `Walk-in request sent to ${targetFlat.block}-${targetFlat.number}.`,
      visit: payload,
    });
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    console.error('[Gate Controller] createWalkin error:', err.message);
    return res.status(500).json({ message: 'Failed to register walk-in visitor.' });
  } finally {
    client.release();
  }
};

// POST /api/gate/walkin/:id/entry (Allow entry for approved walk-in)
export const logWalkinEntry = async (req, res) => {
  const { id } = req.params;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Lock visit row
    const checkRes = await client.query(
      `SELECT v.id, v.flat_id, v.visitor_name, v.visitor_phone, v.purpose,
              v.type, v.status,
              f.block, f.number AS flat_number
       FROM visits v
       JOIN flats f ON v.flat_id = f.id
       WHERE v.id = $1
       FOR UPDATE OF v`,
      [id]
    );

    if (checkRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Walk-in record not found.' });
    }

    const visit = checkRes.rows[0];

    if (visit.type !== 'walk_in') {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'Record is not a walk-in visit.' });
    }

    if (visit.status !== 'approved') {
      await client.query('ROLLBACK');
      let msg = `Cannot allow entry: visitor request is ${visit.status}.`;
      if (visit.status === 'pending') {
        msg = 'Cannot allow entry: visitor is still pending resident approval.';
      } else if (visit.status === 'denied') {
        msg = 'Cannot allow entry: resident denied this request.';
      } else if (visit.status === 'expired') {
        msg = 'Cannot allow entry: approval request has expired.';
      } else if (visit.status === 'inside') {
        msg = 'Visitor is already marked inside.';
      }
      return res.status(400).json({ message: msg, status: visit.status });
    }

    // Update status to inside and entry_time
    const updateRes = await client.query(
      `UPDATE visits
       SET status = 'inside', entry_time = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING id, flat_id, visitor_name, visitor_phone, purpose, company, auto_approved, type, status, entry_time, created_at`,
      [id]
    );

    await client.query('COMMIT');

    res.status(200).json({
      success: true,
      message: `Entry allowed for ${visit.visitor_name} to Flat ${visit.block}-${visit.flat_number}!`,
      visit: {
        ...updateRes.rows[0],
        block: visit.block,
        flat_number: visit.flat_number,
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[Gate Controller] logWalkinEntry error:', err.message);
    res.status(500).json({ message: 'Failed to record walk-in entry.' });
  } finally {
    client.release();
  }
};

// GET /api/gate/walkins/active (Walk-in requests from last 15 min with status pending or approved)
export const getActiveWalkins = async (req, res) => {
  try {
    const result = await query(
      `SELECT v.id, v.flat_id, v.visitor_name, v.visitor_phone, v.purpose,
              v.company, v.auto_approved,
              v.type, v.status, v.logged_by, v.decided_by, v.created_at,
              f.block, f.number AS flat_number,
              u.name AS decided_by_name,
              ROUND(EXTRACT(EPOCH FROM (v.created_at + INTERVAL '60 seconds' - NOW()))) AS seconds_remaining
       FROM visits v
       JOIN flats f ON v.flat_id = f.id
       LEFT JOIN users u ON v.decided_by = u.id
       WHERE v.type = 'walk_in'
         AND v.status IN ('pending', 'approved', 'denied', 'expired')
         AND v.created_at >= NOW() - INTERVAL '15 minutes'
       ORDER BY v.created_at DESC`
    );

    const walkins = result.rows.map((row) => ({
      id: row.id,
      flat_id: row.flat_id,
      visitor_name: row.visitor_name,
      visitor_phone: row.visitor_phone,
      purpose: row.purpose,
      company: row.company,
      auto_approved: row.auto_approved,
      type: row.type,
      status: row.status,
      created_at: row.created_at,
      flat: {
        id: row.flat_id,
        block: row.block,
        number: row.flat_number,
      },
      decided_by_name: row.decided_by_name,
      seconds_remaining: Math.max(0, Math.min(60, parseInt(row.seconds_remaining, 10) || 0)),
    }));

    res.status(200).json({ walkins });
  } catch (err) {
    console.error('[Gate Controller] getActiveWalkins error:', err.message);
    res.status(500).json({ message: 'Failed to fetch active walk-in requests.' });
  }
};
