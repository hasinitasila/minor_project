import { query } from '../db/index.js';

const MAX_FIELD_LEN = 60;
const MAX_CONTEXT_CHARS = 1500;

/**
 * Formats an ISO date/timestamp cleanly in Asia/Kolkata (IST).
 */
export function formatContextIST(dateValue) {
  if (!dateValue) return 'N/A';
  const d = new Date(dateValue);
  if (isNaN(d.getTime())) return 'N/A';
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

/**
 * Sanitizes and truncates untrusted free-text fields:
 * - Normalizes whitespace/newlines
 * - Strips accidental phone numbers (10+ digits / Indian mobiles) and email addresses
 * - Truncates to 60 characters max
 */
export function sanitizeField(value, maxLen = MAX_FIELD_LEN) {
  if (value === null || value === undefined) return '';
  let text = String(value).replace(/[\r\n\t]+/g, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  // Strip email-like strings
  text = text.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]');
  // Strip 10+ digit sequences or +91 formatted phone numbers
  text = text.replace(/(?:\+?\d[\d\s-]{8,}\d|\b\d{10,}\b)/g, '[redacted-num]');
  if (text.length > maxLen) {
    return `${text.slice(0, maxLen - 3)}...`;
  }
  return text;
}

async function tableExists(tableName) {
  const res = await query(`SELECT to_regclass($1) AS tbl`, [`public.${tableName}`]);
  return Boolean(res.rows[0]?.tbl);
}

/**
 * Builds a read-only plain-text summary (<= 1500 chars) from ONLY the authenticated user's own data.
 * Never includes phone numbers, emails, password hashes, or tokens.
 */
export async function buildUserContext(user) {
  if (!user || !user.id) {
    return 'Role: Unknown';
  }

  const lines = [];
  const safeName = sanitizeField(user.name || 'User');
  const currentIST = formatContextIST(new Date());

  lines.push(`User: ${safeName}`);
  lines.push(`Role: ${user.role}`);
  lines.push(`Current Time (IST): ${currentIST}`);

  try {
    if (user.role === 'resident') {
      const flatLabel =
        user.block && user.flat_number
          ? `${sanitizeField(user.block, 20)} - ${sanitizeField(user.flat_number, 20)}`
          : user.block && user.number
          ? `${sanitizeField(user.block, 20)} - ${sanitizeField(user.number, 20)}`
          : 'Unassigned';
      lines.push(`Flat: ${flatLabel}`);

      if (user.flat_id) {
        // 1. Active passes count & next 3
        const [passCountRes, nextPassesRes, complaintsRes, visitsRes, unreadRes, hasDeliveryRules] =
          await Promise.all([
            query(
              `SELECT COUNT(*)::int AS cnt
               FROM passes
               WHERE flat_id = $1 AND status = 'active' AND valid_to > NOW()`,
              [user.flat_id]
            ),
            query(
              `SELECT visitor_name, valid_from, valid_to
               FROM passes
               WHERE flat_id = $1 AND status = 'active' AND valid_to > NOW()
               ORDER BY valid_from ASC
               LIMIT 3`,
              [user.flat_id]
            ),
            query(
              `SELECT title, status
               FROM complaints
               WHERE raised_by = $1 AND status IN ('open', 'in_progress')
               ORDER BY created_at DESC
               LIMIT 5`,
              [user.id]
            ),
            query(
              `SELECT visitor_name, purpose, company, auto_approved, status,
                      COALESCE(entry_time, created_at) AS event_time
               FROM visits
               WHERE flat_id = $1
               ORDER BY created_at DESC
               LIMIT 5`,
              [user.flat_id]
            ),
            query(
              `SELECT COUNT(*)::int AS cnt
               FROM notices n
               LEFT JOIN notice_reads nr ON nr.notice_id = n.id AND nr.user_id = $1
               WHERE (n.expires_at IS NULL OR n.expires_at > NOW())
                 AND nr.user_id IS NULL`,
              [user.id]
            ),
            tableExists('delivery_rules'),
          ]);

        const activePassCount = passCountRes.rows[0]?.cnt || 0;
        lines.push(`Active passes: ${activePassCount}`);
        if (nextPassesRes.rows.length > 0) {
          const passItems = nextPassesRes.rows.map(
            (p) =>
              `${sanitizeField(p.visitor_name)} (${formatContextIST(p.valid_from)} to ${formatContextIST(p.valid_to)})`
          );
          lines.push(`Next passes: ${passItems.join('; ')}`);
        }

        // 2. Open complaints (title, status)
        if (complaintsRes.rows.length === 0) {
          lines.push('Open complaints: None');
        } else {
          const compItems = complaintsRes.rows.map(
            (c) => `"${sanitizeField(c.title)}" [${c.status}]`
          );
          lines.push(`Open complaints (${complaintsRes.rows.length}): ${compItems.join('; ')}`);
        }

        // 3. Active delivery rules (if table exists)
        if (hasDeliveryRules) {
          const rulesRes = await query(
            `SELECT company, expires_at
             FROM delivery_rules
             WHERE flat_id = $1 AND is_active = TRUE AND expires_at > NOW()
             ORDER BY expires_at ASC
             LIMIT 10`,
            [user.flat_id]
          );
          if (rulesRes.rows.length === 0) {
            lines.push('Active delivery rules: None');
          } else {
            const ruleItems = rulesRes.rows.map(
              (r) => `${sanitizeField(r.company, 30)} until ${formatContextIST(r.expires_at)}`
            );
            lines.push(`Active delivery rules (${rulesRes.rows.length}): ${ruleItems.join('; ')}`);
          }
        }

        // 4. Last 5 visits to flat
        if (visitsRes.rows.length === 0) {
          lines.push('Recent visits: None');
        } else {
          const visitItems = visitsRes.rows.map((v) => {
            const pLabel =
              v.purpose === 'Delivery' && v.company
                ? `Delivery/${sanitizeField(v.company, 25)}`
                : sanitizeField(v.purpose || 'Visit', 25);
            return `${sanitizeField(v.visitor_name)} (${pLabel}${v.auto_approved ? ', auto' : ''}, ${v.status}, ${formatContextIST(v.event_time)})`;
          });
          lines.push(`Last 5 visits: ${visitItems.join('; ')}`);
        }

        // 5. Unread notices count
        lines.push(`Unread notices: ${unreadRes.rows[0]?.cnt || 0}`);
      }
    } else if (user.role === 'guard') {
      const [insideRes, pendingWalkinsRes, todayVisitsRes, unreadRes] = await Promise.all([
        query(`SELECT COUNT(*)::int AS cnt FROM visits WHERE status = 'inside'`),
        query(
          `SELECT COUNT(*)::int AS cnt
           FROM visits
           WHERE type = 'walk_in'
             AND status = 'pending'
             AND created_at >= NOW() - INTERVAL '60 seconds'`
        ),
        query(
          `SELECT COUNT(*)::int AS cnt
           FROM visits
           WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date`
        ),
        query(
          `SELECT COUNT(*)::int AS cnt
           FROM notices n
           LEFT JOIN notice_reads nr ON nr.notice_id = n.id AND nr.user_id = $1
           WHERE (n.expires_at IS NULL OR n.expires_at > NOW())
             AND nr.user_id IS NULL`,
          [user.id]
        ),
      ]);

      lines.push(`Visitors inside now: ${insideRes.rows[0]?.cnt || 0}`);
      lines.push(`Pending walk-in requests: ${pendingWalkinsRes.rows[0]?.cnt || 0}`);
      lines.push(`Today's visit count (IST): ${todayVisitsRes.rows[0]?.cnt || 0}`);
      lines.push(`Unread notices: ${unreadRes.rows[0]?.cnt || 0}`);
    } else if (user.role === 'admin') {
      const [
        flatsRes,
        residentsRes,
        guardsRes,
        todayVisitsRes,
        insideRes,
        openComplaintsCountRes,
        recentComplaintsRes,
      ] = await Promise.all([
        query(`SELECT COUNT(*)::int AS cnt FROM flats`),
        query(`SELECT COUNT(*)::int AS cnt FROM users WHERE role = 'resident'`),
        query(`SELECT COUNT(*)::int AS cnt FROM users WHERE role = 'guard'`),
        query(
          `SELECT COUNT(*)::int AS cnt
           FROM visits
           WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date
              OR (entry_time IS NOT NULL AND (entry_time AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date)`
        ),
        query(`SELECT COUNT(*)::int AS cnt FROM visits WHERE status = 'inside'`),
        query(`SELECT COUNT(*)::int AS cnt FROM complaints WHERE status = 'open'`),
        query(
          `SELECT title, status
           FROM complaints
           ORDER BY created_at DESC
           LIMIT 3`
        ),
      ]);

      lines.push(
        `Society Stats: ${flatsRes.rows[0]?.cnt || 0} flats, ${residentsRes.rows[0]?.cnt || 0} residents, ${guardsRes.rows[0]?.cnt || 0} guards, ${todayVisitsRes.rows[0]?.cnt || 0} visitors today (IST), ${insideRes.rows[0]?.cnt || 0} currently inside, ${openComplaintsCountRes.rows[0]?.cnt || 0} open complaints`
      );

      if (recentComplaintsRes.rows.length === 0) {
        lines.push('Recent complaints: None');
      } else {
        const compItems = recentComplaintsRes.rows.map(
          (c) => `"${sanitizeField(c.title)}" [${c.status}]`
        );
        lines.push(`Latest 3 complaints: ${compItems.join('; ')}`);
      }
    }
  } catch (err) {
    console.error('[Chat Context Builder] Error reading context:', err.message);
  }

  const combined = lines.join('\n');
  if (combined.length > MAX_CONTEXT_CHARS) {
    return `${combined.slice(0, MAX_CONTEXT_CHARS - 3)}...`;
  }
  return combined;
}
