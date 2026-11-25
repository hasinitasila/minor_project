import { query } from '../db/index.js';

let sweeperInterval = null;

export const sweepExpiredWalkins = async (io) => {
  try {
    const result = await query(
      `UPDATE visits
       SET status = 'expired'
       WHERE type = 'walk_in'
         AND status = 'pending'
         AND created_at < NOW() - INTERVAL '60 seconds'
       RETURNING id, flat_id, visitor_name, created_at`
    );

    if (result.rows.length > 0 && io) {
      for (const row of result.rows) {
        const payload = {
          id: row.id,
          visitor_name: row.visitor_name,
          flat_id: row.flat_id,
          reason: 'expired',
        };
        // Emit to guards room
        io.to('guards').emit('walkin:expired', payload);
        // Emit to flat's resident room
        io.to(`flat:${row.flat_id}`).emit('walkin:expired', payload);
      }
    }
  } catch (err) {
    console.error('[Expiry Sweeper] Error sweeping expired walk-ins:', err.message);
  }
};

export const startExpirySweeper = (io, intervalMs = 10000) => {
  if (sweeperInterval) {
    clearInterval(sweeperInterval);
  }

  // Initial sweep immediately
  sweepExpiredWalkins(io);

  // Run every 10 seconds
  sweeperInterval = setInterval(() => {
    sweepExpiredWalkins(io);
  }, intervalMs);

  return sweeperInterval;
};

export const stopExpirySweeper = () => {
  if (sweeperInterval) {
    clearInterval(sweeperInterval);
    sweeperInterval = null;
  }
};
