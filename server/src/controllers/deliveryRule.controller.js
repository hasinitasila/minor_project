import rateLimit from 'express-rate-limit';
import { pool, query } from '../db/index.js';
import {
  AUTO_APPROVE_RULE_COMPANIES,
  DELIVERY_RULE_DURATIONS,
  DEFAULT_DELIVERY_RULE_HOURS,
  MAX_ACTIVE_DELIVERY_RULES_PER_FLAT,
} from '../../../shared/deliveryConstants.mjs';

// Rate-limit rule creation to 30 per hour per user
export const createDeliveryRuleLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 30,
  keyGenerator: (req) => String(req.user?.id || req.ip),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Too many delivery rule creations. Limit is 30 per hour per user.',
  },
});

// GET /api/resident/delivery-rules
export const getDeliveryRules = async (req, res) => {
  const flatId = req.user.flat_id;
  if (!flatId) {
    return res.status(400).json({ message: 'User is not assigned to a flat.' });
  }

  try {
    const result = await query(
      `SELECT dr.id, dr.flat_id, dr.resident_id, dr.company, dr.expires_at,
              dr.is_active, dr.created_at,
              u.name AS created_by_name
       FROM delivery_rules dr
       LEFT JOIN users u ON dr.resident_id = u.id
       WHERE dr.flat_id = $1
         AND dr.is_active = TRUE
         AND dr.expires_at > NOW()
       ORDER BY dr.expires_at ASC`,
      [flatId]
    );

    res.status(200).json({ rules: result.rows });
  } catch (err) {
    console.error('[DeliveryRule Controller] getDeliveryRules error:', err.message);
    res.status(500).json({ message: 'Failed to load delivery rules.' });
  }
};

// POST /api/resident/delivery-rules
export const createDeliveryRule = async (req, res) => {
  const flatId = req.user.flat_id;
  if (!flatId) {
    return res.status(400).json({ message: 'User is not assigned to a flat.' });
  }

  const { company, hours } = req.body || {};

  // Validate company
  if (!company || typeof company !== 'string') {
    return res.status(400).json({ message: 'Delivery company is required.' });
  }

  const cleanCompany = company.trim();
  if (cleanCompany === 'Other') {
    return res.status(400).json({
      message: 'Auto-approval rules cannot be created for "Other".',
    });
  }

  if (!AUTO_APPROVE_RULE_COMPANIES.includes(cleanCompany)) {
    return res.status(400).json({
      message: `Invalid delivery company. Allowed companies: ${AUTO_APPROVE_RULE_COMPANIES.join(', ')}.`,
    });
  }

  // Validate hours (strictly one of 1, 3, 6, 12, 24; defaults to 3)
  let parsedHours = DEFAULT_DELIVERY_RULE_HOURS;
  if (hours !== undefined && hours !== null && hours !== '') {
    if (typeof hours === 'number') {
      parsedHours = hours;
    } else if (typeof hours === 'string' && /^\d+$/.test(hours.trim())) {
      parsedHours = parseInt(hours.trim(), 10);
    } else {
      parsedHours = NaN;
    }
  }

  if (!Number.isInteger(parsedHours) || !DELIVERY_RULE_DURATIONS.includes(parsedHours)) {
    return res.status(400).json({
      message: `Duration must be one of ${DELIVERY_RULE_DURATIONS.join(', ')} hours (maximum 24 hours).`,
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Serialize rule writes per flat to avoid duplicates or exceeding the 10-rule cap
    await client.query('SELECT pg_advisory_xact_lock($1)', [flatId]);

    // Check if an active, unexpired rule already exists for this company in this flat
    const existingRes = await client.query(
      `SELECT id
       FROM delivery_rules
       WHERE flat_id = $1
         AND company = $2
         AND is_active = TRUE
         AND expires_at > NOW()
       ORDER BY id ASC`,
      [flatId, cleanCompany]
    );

    if (existingRes.rows.length > 0) {
      const targetRuleId = existingRes.rows[0].id;

      const updatedRes = await client.query(
        `UPDATE delivery_rules
         SET resident_id = $1,
             expires_at = NOW() + make_interval(hours => $2),
             created_at = NOW()
         WHERE id = $3
         RETURNING id, flat_id, resident_id, company, expires_at, is_active, created_at`,
        [req.user.id, parsedHours, targetRuleId]
      );

      // Clean up any accidental duplicate rows if they existed
      if (existingRes.rows.length > 1) {
        await client.query(
          `UPDATE delivery_rules
           SET is_active = FALSE
           WHERE flat_id = $1 AND company = $2 AND id <> $3 AND is_active = TRUE`,
          [flatId, cleanCompany, targetRuleId]
        );
      }

      await client.query('COMMIT');

      const rule = {
        ...updatedRes.rows[0],
        created_by_name: req.user.name,
      };

      return res.status(200).json({
        success: true,
        replaced: true,
        message: `${cleanCompany} deliveries will be auto-approved for the next ${parsedHours} hour${parsedHours === 1 ? '' : 's'}.`,
        rule,
      });
    }

    // Check maximum 10 active rules per flat
    const countRes = await client.query(
      `SELECT COUNT(*)::int AS cnt
       FROM delivery_rules
       WHERE flat_id = $1
         AND is_active = TRUE
         AND expires_at > NOW()`,
      [flatId]
    );

    if ((countRes.rows[0]?.cnt || 0) >= MAX_ACTIVE_DELIVERY_RULES_PER_FLAT) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        message: `Maximum ${MAX_ACTIVE_DELIVERY_RULES_PER_FLAT} active delivery rules allowed per flat. Turn off an existing rule first.`,
      });
    }

    const insertRes = await client.query(
      `INSERT INTO delivery_rules (flat_id, resident_id, company, expires_at, is_active)
       VALUES ($1, $2, $3, NOW() + make_interval(hours => $4), TRUE)
       RETURNING id, flat_id, resident_id, company, expires_at, is_active, created_at`,
      [flatId, req.user.id, cleanCompany, parsedHours]
    );

    await client.query('COMMIT');

    const rule = {
      ...insertRes.rows[0],
      created_by_name: req.user.name,
    };

    return res.status(201).json({
      success: true,
      replaced: false,
      message: `${cleanCompany} deliveries will be auto-approved for the next ${parsedHours} hour${parsedHours === 1 ? '' : 's'}.`,
      rule,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[DeliveryRule Controller] createDeliveryRule error:', err.message);
    return res.status(500).json({ message: 'Failed to create delivery rule.' });
  } finally {
    client.release();
  }
};

// DELETE /api/resident/delivery-rules/:id
export const deleteDeliveryRule = async (req, res) => {
  const flatId = req.user.flat_id;
  if (!flatId) {
    return res.status(400).json({ message: 'User is not assigned to a flat.' });
  }

  const ruleId = parseInt(req.params.id, 10);
  if (isNaN(ruleId) || ruleId < 1 || !/^\d+$/.test(String(req.params.id))) {
    return res.status(400).json({ message: 'Invalid delivery rule ID.' });
  }

  try {
    const updateRes = await query(
      `UPDATE delivery_rules
       SET is_active = FALSE
       WHERE id = $1 AND flat_id = $2 AND is_active = TRUE
       RETURNING id, flat_id, company, is_active`,
      [ruleId, flatId]
    );

    if (updateRes.rows.length === 0) {
      // Check if rule exists for this flat but was already turned off
      const existsRes = await query(
        `SELECT id, company FROM delivery_rules WHERE id = $1 AND flat_id = $2`,
        [ruleId, flatId]
      );
      if (existsRes.rows.length === 0) {
        return res.status(404).json({ message: 'Delivery rule not found.' });
      }
      return res.status(200).json({
        success: true,
        message: `Auto-approval is already turned off for ${existsRes.rows[0].company}.`,
        rule: existsRes.rows[0],
      });
    }

    const rule = updateRes.rows[0];
    return res.status(200).json({
      success: true,
      message: `Auto-approval turned off for ${rule.company}.`,
      rule,
    });
  } catch (err) {
    console.error('[DeliveryRule Controller] deleteDeliveryRule error:', err.message);
    return res.status(500).json({ message: 'Failed to turn off delivery rule.' });
  }
};
