import { query } from '../db/index.js';

const VALID_STATUSES = ['pending', 'approved', 'denied', 'inside', 'exited', 'expired'];
const VALID_TYPES = ['pre_approved', 'walk_in'];
const VALID_PURPOSES = ['Guest', 'Family', 'Delivery', 'Cab', 'Service', 'Other'];
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// GET /api/visits
export const getVisits = async (req, res) => {
  try {
    const { role, flat_id: userFlatId } = req.user;

    // 1. Validate Pagination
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

    // 2. Validate Filters
    const { from, to, flat_id, status, type, purpose, q } = req.query;

    if (from !== undefined) {
      if (!DATE_REGEX.test(from) || isNaN(Date.parse(from))) {
        return res.status(400).json({ message: 'Invalid "from" date format. Expected YYYY-MM-DD.' });
      }
    }

    if (to !== undefined) {
      if (!DATE_REGEX.test(to) || isNaN(Date.parse(to))) {
        return res.status(400).json({ message: 'Invalid "to" date format. Expected YYYY-MM-DD.' });
      }
    }

    if (from && to && from > to) {
      return res.status(400).json({ message: '"from" date cannot be after "to" date.' });
    }

    if (status !== undefined && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        message: `Invalid status. Allowed values: ${VALID_STATUSES.join(', ')}.`,
      });
    }

    if (type !== undefined && !VALID_TYPES.includes(type)) {
      return res.status(400).json({
        message: `Invalid type. Allowed values: ${VALID_TYPES.join(', ')}.`,
      });
    }

    if (purpose !== undefined && !VALID_PURPOSES.includes(purpose)) {
      return res.status(400).json({
        message: `Invalid purpose. Allowed values: ${VALID_PURPOSES.join(', ')}.`,
      });
    }

    let filterFlatId = null;
    if (flat_id !== undefined) {
      filterFlatId = parseInt(flat_id, 10);
      if (isNaN(filterFlatId) || filterFlatId < 1) {
        return res.status(400).json({ message: 'flat_id must be a positive integer.' });
      }
    }

    // 3. Build WHERE conditions with parameterized query
    const whereConditions = [];
    const params = [];

    // Role-based scoping:
    if (role === 'resident') {
      // Resident: only visits for their own flat (ignore any client flat_id)
      params.push(userFlatId);
      whereConditions.push(`v.flat_id = $${params.length}`);
    } else if (role === 'guard') {
      // Guard: only today's visits in Asia/Kolkata (ignore client from/to)
      whereConditions.push(
        `(v.created_at AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date`
      );
    } else if (role === 'admin') {
      // Admin: honors optional flat_id filter
      if (filterFlatId) {
        params.push(filterFlatId);
        whereConditions.push(`v.flat_id = $${params.length}`);
      }
    }

    // Date filters (only applied for Admin and Resident; Guard is locked to today)
    if (role !== 'guard') {
      if (from) {
        params.push(from);
        whereConditions.push(`(v.created_at AT TIME ZONE 'Asia/Kolkata')::date >= $${params.length}::date`);
      }
      if (to) {
        params.push(to);
        whereConditions.push(`(v.created_at AT TIME ZONE 'Asia/Kolkata')::date <= $${params.length}::date`);
      }
    }

    // Status filter
    if (status) {
      params.push(status);
      whereConditions.push(`v.status = $${params.length}`);
    }

    // Type filter
    if (type) {
      params.push(type);
      whereConditions.push(`v.type = $${params.length}`);
    }

    // Purpose filter
    if (purpose) {
      params.push(purpose);
      whereConditions.push(`v.purpose = $${params.length}`);
    }

    // Search filter: visitor name and phone
    if (q && q.trim()) {
      params.push(`%${q.trim()}%`);
      whereConditions.push(
        `(v.visitor_name ILIKE $${params.length} OR COALESCE(v.visitor_phone, '') ILIKE $${params.length})`
      );
    }

    const whereClause = whereConditions.length > 0
      ? `WHERE ${whereConditions.join(' AND ')}`
      : '';

    // 4. Query total count
    const countSql = `
      SELECT COUNT(*)::int AS total
      FROM visits v
      JOIN flats f ON v.flat_id = f.id
      ${whereClause}
    `;

    const countRes = await query(countSql, params);
    const total = countRes.rows[0]?.total || 0;
    const totalPages = Math.ceil(total / pageSize) || 1;

    // 5. Query paginated items
    const offset = (page - 1) * pageSize;
    const dataParams = [...params, pageSize, offset];

    const dataSql = `
      SELECT v.id, v.flat_id, v.visitor_name, v.visitor_phone, v.purpose,
             v.company, v.auto_approved,
             v.type, v.status, v.logged_by, v.decided_by, v.entry_time, v.exit_time,
             v.created_at,
             f.block, f.number AS flat_number,
             u_log.name AS guard_name,
             u_dec.name AS decided_by_name,
             CASE
               WHEN v.entry_time IS NOT NULL AND v.exit_time IS NOT NULL
               THEN ROUND(EXTRACT(EPOCH FROM (v.exit_time - v.entry_time)) / 60)
               ELSE NULL
             END AS duration_minutes
      FROM visits v
      JOIN flats f ON v.flat_id = f.id
      LEFT JOIN users u_log ON v.logged_by = u_log.id
      LEFT JOIN users u_dec ON v.decided_by = u_dec.id
      ${whereClause}
      ORDER BY v.created_at DESC
      LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}
    `;

    const dataRes = await query(dataSql, dataParams);

    const items = dataRes.rows.map((r) => ({
      id: r.id,
      visitor_name: r.visitor_name,
      visitor_phone: r.visitor_phone,
      purpose: r.purpose,
      company: r.company,
      auto_approved: r.auto_approved,
      type: r.type,
      status: r.status,
      flat: {
        id: r.flat_id,
        block: r.block,
        number: r.flat_number,
      },
      entry_time: r.entry_time,
      exit_time: r.exit_time,
      duration_minutes: r.duration_minutes !== null ? parseInt(r.duration_minutes, 10) : null,
      created_at: r.created_at,
      guard_name: r.guard_name || 'System / Auto',
      decided_by_name: r.decided_by_name,
    }));

    res.status(200).json({
      items,
      page,
      pageSize,
      total,
      totalPages,
    });
  } catch (err) {
    console.error('[Visits Controller] getVisits error:', err.message);
    res.status(500).json({ message: 'Failed to retrieve visit history.' });
  }
};
