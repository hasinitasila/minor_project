import crypto from 'crypto';
import { query } from '../db/index.js';

// Helper to compute display_status
export const computeDisplayStatus = (pass, now = new Date()) => {
  if (pass.status === 'active') {
    return new Date(pass.valid_to) > now ? 'active' : 'expired';
  }
  return pass.status; // 'used' or 'cancelled'
};

// POST /api/passes
export const createPass = async (req, res) => {
  const { visitor_name, visitor_phone, purpose, valid_from, valid_to } = req.body;

  // 1. Validate Resident & Flat
  if (!req.user || !req.user.flat_id) {
    return res.status(400).json({
      message: 'You must have an assigned flat to issue visitor passes.',
    });
  }

  // 2. Validate visitor_name
  if (!visitor_name || !visitor_name.trim()) {
    return res.status(400).json({ message: 'Visitor name is required.' });
  }

  // 3. Validate visitor_phone (optional, but if given must be valid 10-digit Indian mobile number)
  let cleanPhone = null;
  if (visitor_phone && visitor_phone.trim()) {
    // Strip spaces, dashes, parentheses
    const raw = visitor_phone.trim().replace(/[\s\-()]/g, '');
    // Handle optional leading +91 or 0
    let digits = raw;
    if (digits.startsWith('+91')) {
      digits = digits.slice(3);
    } else if (digits.startsWith('91') && digits.length === 12) {
      digits = digits.slice(2);
    } else if (digits.startsWith('0') && digits.length === 11) {
      digits = digits.slice(1);
    }

    const indianMobileRegex = /^[6-9]\d{9}$/;
    if (!indianMobileRegex.test(digits)) {
      return res.status(400).json({
        message: 'Please provide a valid 10-digit Indian mobile number (e.g. 9876543210).',
      });
    }
    cleanPhone = `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }

  // 4. Validate purpose
  const validPurposes = ['Guest', 'Family', 'Delivery', 'Cab', 'Service', 'Other'];
  const passPurpose = purpose && validPurposes.includes(purpose) ? purpose : (purpose && purpose.trim() ? purpose.trim() : 'Guest');

  // 5. Validate dates
  if (!valid_from || !valid_to) {
    return res.status(400).json({ message: 'Start and end validity dates are required.' });
  }

  const startDate = new Date(valid_from);
  const endDate = new Date(valid_to);

  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
    return res.status(400).json({ message: 'Invalid validity date format.' });
  }

  // End must be strictly after start
  if (endDate <= startDate) {
    return res.status(400).json({ message: 'End time must be after start time.' });
  }

  // End time cannot be in the past
  const now = new Date();
  if (endDate.getTime() < now.getTime()) {
    return res.status(400).json({ message: 'End time cannot be in the past.' });
  }

  // Window no longer than 7 days
  const maxDurationMs = 7 * 24 * 60 * 60 * 1000;
  if (endDate.getTime() - startDate.getTime() > maxDurationMs) {
    return res.status(400).json({ message: 'Pass validity window cannot exceed 7 days.' });
  }

  try {
    // 6. Generate unique 6-digit code with crypto.randomInt (never Math.random)
    let code;
    let isUnique = false;
    let attempts = 0;
    const maxAttempts = 15;

    while (!isUnique && attempts < maxAttempts) {
      attempts++;
      code = crypto.randomInt(100000, 1000000).toString();
      const existing = await query('SELECT id FROM passes WHERE code = $1', [code]);
      if (existing.rows.length === 0) {
        isUnique = true;
      }
    }

    if (!isUnique) {
      return res.status(500).json({ message: 'Failed to generate unique pass code. Please try again.' });
    }

    // 7. Store pass
    const insertRes = await query(
      `INSERT INTO passes (resident_id, flat_id, visitor_name, visitor_phone, purpose, code, valid_from, valid_to, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')
       RETURNING id, resident_id, flat_id, visitor_name, visitor_phone, purpose, code, valid_from, valid_to, status, created_at`,
      [req.user.id, req.user.flat_id, visitor_name.trim(), cleanPhone, passPurpose, code, startDate.toISOString(), endDate.toISOString()]
    );

    const createdPass = insertRes.rows[0];

    // Fetch flat info for pass card presentation
    const flatInfo = await query('SELECT block, number FROM flats WHERE id = $1', [req.user.flat_id]);
    const flat = flatInfo.rows[0] || {};

    const passResponse = {
      ...createdPass,
      block: flat.block || null,
      flat_number: flat.number || null,
      resident_name: req.user.name,
      display_status: computeDisplayStatus(createdPass, now),
    };

    res.status(201).json({
      message: 'Visitor pass created successfully.',
      pass: passResponse,
    });
  } catch (err) {
    console.error('[Pass Controller] createPass error:', err.message);
    res.status(500).json({ message: 'Failed to create visitor pass.' });
  }
};

// GET /api/passes
export const getMyPasses = async (req, res) => {
  try {
    const result = await query(
      `SELECT p.id, p.resident_id, p.flat_id, p.visitor_name, p.visitor_phone, p.purpose,
              p.code, p.valid_from, p.valid_to, p.status, p.created_at,
              f.block, f.number AS flat_number, u.name AS resident_name
       FROM passes p
       LEFT JOIN flats f ON p.flat_id = f.id
       LEFT JOIN users u ON p.resident_id = u.id
       WHERE p.resident_id = $1
       ORDER BY p.created_at DESC`,
      [req.user.id]
    );

    const now = new Date();
    const passes = result.rows.map((p) => ({
      ...p,
      display_status: computeDisplayStatus(p, now),
    }));

    res.status(200).json({ passes });
  } catch (err) {
    console.error('[Pass Controller] getMyPasses error:', err.message);
    res.status(500).json({ message: 'Failed to retrieve visitor passes.' });
  }
};

// GET /api/passes/:id
export const getPassById = async (req, res) => {
  const { id } = req.params;

  try {
    const result = await query(
      `SELECT p.id, p.resident_id, p.flat_id, p.visitor_name, p.visitor_phone, p.purpose,
              p.code, p.valid_from, p.valid_to, p.status, p.created_at,
              f.block, f.number AS flat_number, u.name AS resident_name
       FROM passes p
       LEFT JOIN flats f ON p.flat_id = f.id
       LEFT JOIN users u ON p.resident_id = u.id
       WHERE p.id = $1 AND p.resident_id = $2`,
      [id, req.user.id]
    );

    if (result.rows.length === 0) {
      // Must return 404 and not reveal that the pass exists for another resident
      return res.status(404).json({ message: 'Pass not found.' });
    }

    const pass = result.rows[0];
    res.status(200).json({
      pass: {
        ...pass,
        display_status: computeDisplayStatus(pass),
      },
    });
  } catch (err) {
    console.error('[Pass Controller] getPassById error:', err.message);
    res.status(500).json({ message: 'Failed to retrieve pass.' });
  }
};

// PATCH /api/passes/:id/cancel
export const cancelPass = async (req, res) => {
  const { id } = req.params;

  try {
    const checkRes = await query(
      'SELECT id, resident_id, status, valid_to FROM passes WHERE id = $1 AND resident_id = $2',
      [id, req.user.id]
    );

    if (checkRes.rows.length === 0) {
      return res.status(404).json({ message: 'Pass not found.' });
    }

    const pass = checkRes.rows[0];

    // Check if already cancelled
    if (pass.status === 'cancelled') {
      return res.status(400).json({ message: 'Pass is already cancelled.' });
    }

    // Check if already used
    if (pass.status === 'used') {
      return res.status(400).json({ message: 'Cannot cancel a pass that has already been used.' });
    }

    if (pass.status !== 'active') {
      return res.status(400).json({ message: `Cannot cancel pass with status "${pass.status}".` });
    }

    // Check if visit record has used this pass
    const visitCheck = await query(
      "SELECT id FROM visits WHERE pass_id = $1 AND status IN ('inside', 'exited')",
      [id]
    );
    if (visitCheck.rows.length > 0) {
      return res.status(400).json({
        message: 'Cannot cancel a pass that has already been used for gate entry.',
      });
    }

    const updateRes = await query(
      `UPDATE passes
       SET status = 'cancelled'
       WHERE id = $1 AND resident_id = $2
       RETURNING id, resident_id, flat_id, visitor_name, visitor_phone, purpose, code, valid_from, valid_to, status, created_at`,
      [id, req.user.id]
    );

    const updatedPass = updateRes.rows[0];

    res.status(200).json({
      message: 'Pass has been cancelled successfully.',
      pass: {
        ...updatedPass,
        display_status: 'cancelled',
      },
    });
  } catch (err) {
    console.error('[Pass Controller] cancelPass error:', err.message);
    res.status(500).json({ message: 'Failed to cancel pass.' });
  }
};
