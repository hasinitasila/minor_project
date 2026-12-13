import { query } from '../db/index.js';
import { getIO } from '../socket.js';

// GET /api/resident/walkins/pending
export const getPendingWalkins = async (req, res) => {
  const flatId = req.user.flat_id;
  if (!flatId) {
    return res.status(400).json({ message: 'User is not assigned to a flat.' });
  }

  try {
    const result = await query(
      `SELECT v.id, v.flat_id, v.visitor_name, v.visitor_phone, v.purpose,
              v.company, v.auto_approved,
              v.type, v.status, v.logged_by, v.created_at,
              f.block, f.number AS flat_number,
              ROUND(EXTRACT(EPOCH FROM (v.created_at + INTERVAL '60 seconds' - NOW()))) AS seconds_remaining
       FROM visits v
       JOIN flats f ON v.flat_id = f.id
       WHERE v.flat_id = $1
         AND v.type = 'walk_in'
         AND v.status = 'pending'
         AND v.created_at >= NOW() - INTERVAL '60 seconds'
       ORDER BY v.created_at ASC`,
      [flatId]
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
      seconds_remaining: Math.max(0, Math.min(60, parseInt(row.seconds_remaining, 10) || 0)),
    }));

    res.status(200).json({ walkins });
  } catch (err) {
    console.error('[Resident Controller] getPendingWalkins error:', err.message);
    res.status(500).json({ message: 'Failed to fetch pending walk-ins.' });
  }
};

// POST /api/resident/walkins/:id/decision
export const decideWalkin = async (req, res) => {
  const { id } = req.params;
  const { decision } = req.body;
  const flatId = req.user.flat_id;

  if (!flatId) {
    return res.status(400).json({ message: 'User is not assigned to a flat.' });
  }

  if (!decision || !['approved', 'denied'].includes(decision)) {
    return res.status(400).json({ message: "Decision must be 'approved' or 'denied'." });
  }

  try {
    // 1. Check if the visit belongs to this resident's flat (do not reveal existence to other flats)
    const existsCheck = await query(
      `SELECT v.id, v.status, v.created_at, v.visitor_name,
              f.block, f.number AS flat_number
       FROM visits v
       JOIN flats f ON v.flat_id = f.id
       WHERE v.id = $1 AND v.flat_id = $2`,
      [id, flatId]
    );

    if (existsCheck.rows.length === 0) {
      return res.status(404).json({ message: 'Walk-in request not found.' });
    }

    const currentVisit = existsCheck.rows[0];

    // If status is not pending, or it was created > 60 seconds ago
    const ageSeconds = (Date.now() - new Date(currentVisit.created_at).getTime()) / 1000;
    if (currentVisit.status !== 'pending' || ageSeconds > 60) {
      return res.status(400).json({
        message: `This request has already been ${currentVisit.status === 'expired' || ageSeconds > 60 ? 'expired' : currentVisit.status}.`,
      });
    }

    // 2. Perform atomic update ensuring only the first decision wins
    const updateResult = await query(
      `UPDATE visits
       SET status = $1, decided_by = $2
       WHERE id = $3
         AND flat_id = $4
         AND status = 'pending'
         AND type = 'walk_in'
         AND created_at >= NOW() - INTERVAL '60 seconds'
       RETURNING id, flat_id, pass_id, visitor_name, visitor_phone, purpose, company, auto_approved, type, status, decided_by, created_at`,
      [decision, req.user.id, id, flatId]
    );

    if (updateResult.rows.length === 0) {
      return res.status(400).json({
        message: 'This request has already been decided or has expired.',
      });
    }

    const updatedVisit = updateResult.rows[0];

    // 3. Emit real-time events via Socket.io
    try {
      const io = getIO();
      const payload = {
        id: updatedVisit.id,
        status: updatedVisit.status,
        decision,
        visitor_name: updatedVisit.visitor_name,
        purpose: updatedVisit.purpose,
        company: updatedVisit.company,
        auto_approved: updatedVisit.auto_approved,
        flat_id: updatedVisit.flat_id,
        flat: {
          id: updatedVisit.flat_id,
          block: currentVisit.block,
          number: currentVisit.flat_number,
        },
        decided_by: req.user.name,
      };

      // Emit to guards room
      io.to('guards').emit('walkin:decided', payload);

      // Emit to flat room so any other open resident popups for this flat close
      io.to(`flat:${flatId}`).emit('walkin:resolved', payload);
    } catch (socketErr) {
      console.error('[Resident Controller] Socket emit error:', socketErr.message);
    }

    res.status(200).json({
      success: true,
      message: `Visitor entry ${decision}.`,
      visit: {
        ...updatedVisit,
        block: currentVisit.block,
        flat_number: currentVisit.flat_number,
      },
    });
  } catch (err) {
    console.error('[Resident Controller] decideWalkin error:', err.message);
    res.status(500).json({ message: 'Failed to record decision.' });
  }
};
