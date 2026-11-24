import { query } from '../db/index.js';

export const getHealth = async (req, res) => {
  const startTime = Date.now();
  let dbStatus = {
    connected: false,
    status: 'disconnected',
    latencyMs: null,
  };

  try {
    const dbStart = Date.now();
    await query('SELECT 1 AS check');
    dbStatus = {
      connected: true,
      status: 'healthy',
      latencyMs: Date.now() - dbStart,
    };
  } catch (err) {
    dbStatus = {
      connected: false,
      status: 'unreachable',
      error: err.message,
    };
  }

  const isHealthy = dbStatus.connected;

  const healthData = {
    status: isHealthy ? 'healthy' : 'degraded',
    system: 'Smart Society Management System API',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    version: '1.0.0',
    database: dbStatus,
  };

  res.status(isHealthy ? 200 : 503).json(healthData);
};
