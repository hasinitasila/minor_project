import http from 'http';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import adminRoutes from './routes/admin.routes.js';
import passRoutes from './routes/pass.routes.js';
import gateRoutes from './routes/gate.routes.js';
import residentRoutes from './routes/resident.routes.js';
import visitRoutes from './routes/visit.routes.js';
import noticeRoutes from './routes/notice.routes.js';
import complaintRoutes from './routes/complaint.routes.js';
import pushRoutes from './routes/push.routes.js';
import chatRoutes from './routes/chat.routes.js';
import testRolesRoutes from './routes/testRoles.routes.js';
import { errorHandler } from './middleware/errorHandler.js';
import { initSocket } from './socket.js';
import { startExpirySweeper, stopExpirySweeper } from './services/expirySweeper.js';
import { pool } from './db/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config();

const isProd = process.env.NODE_ENV === 'production';

// Validate required production configuration before starting server
if (isProd) {
  const missing = [];
  if (!process.env.DATABASE_URL) missing.push('DATABASE_URL');
  if (!process.env.JWT_SECRET) missing.push('JWT_SECRET');
  if (!process.env.CLIENT_URL) missing.push('CLIENT_URL');

  if (missing.length > 0) {
    console.error(`[Server] Missing required production environment variables: ${missing.join(', ')}`);
    process.exit(1);
  }

  if (process.env.JWT_SECRET.length < 32) {
    console.error('[Server] JWT_SECRET must be at least 32 characters long in production.');
    process.exit(1);
  }
}

const app = express();
app.set('trust proxy', 1);

const PORT = Number(process.env.PORT) || 5000;
const rawClientUrl = isProd
  ? process.env.CLIENT_URL
  : (process.env.CLIENT_URL || 'http://localhost:5173');
const CLIENT_URL = rawClientUrl.replace(/\/+$/, '');

app.use(cors({
  origin: CLIENT_URL,
  credentials: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API Routes
app.use('/api', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/passes', passRoutes);
app.use('/api/gate', gateRoutes);
app.use('/api/resident', residentRoutes);
app.use('/api/visits', visitRoutes);
app.use('/api/notices', noticeRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api', testRolesRoutes);

// Unknown /api routes must always return JSON 404 (never SPA index.html)
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'API endpoint not found',
  });
});

if (isProd) {
  const clientDistPath = path.resolve(__dirname, '../../client/dist');

  // Long-lived cache for content-hashed assets
  app.use(
    '/assets',
    express.static(path.join(clientDistPath, 'assets'), {
      maxAge: '1y',
      immutable: true,
    })
  );

  // Serve site-root static assets (sw.js, manifest.json, icons, favicon, etc.)
  app.use(
    express.static(clientDistPath, {
      setHeaders: (res, filePath) => {
        const base = path.basename(filePath);
        if (base === 'sw.js') {
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
        } else if (base === 'manifest.json') {
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
        } else if (base === 'index.html') {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );

  // SPA fallback for client routes (never intercept /api/* or /socket.io/*)
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      return next();
    }
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(path.join(clientDistPath, 'index.html'));
  });
} else {
  // Development root route
  app.get('/', (req, res) => {
    res.json({
      message: 'Welcome to SocietyHub API',
      healthCheck: '/api/health',
    });
  });
}

// Error handling middleware
app.use(errorHandler);

// HTTP and Socket.io Server Setup
const httpServer = http.createServer(app);
const io = initSocket(httpServer);

// Start 10s background expiry sweeper (runs an immediate sweep on boot)
startExpirySweeper(io, 10000);

httpServer.listen(PORT, '0.0.0.0', () => {
  if (isProd) {
    console.log(`[Server] SocietyHub running on port ${PORT} (0.0.0.0) in production mode`);
  } else {
    console.log(`[Server] SocietyHub API running on http://localhost:${PORT}`);
  }
});

// Graceful shutdown for SIGTERM / SIGINT (e.g. Render spin-down or restart)
let isShuttingDown = false;
const gracefulShutdown = (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`[Server] Received ${signal}, shutting down gracefully...`);

  stopExpirySweeper();

  const forceExitTimer = setTimeout(() => {
    console.error('[Server] Forced exit after shutdown timeout');
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  const closePoolAndExit = async () => {
    try {
      await pool.end();
      console.log('[Server] Database pool closed.');
    } catch (err) {
      console.error('[Server] Error closing database pool:', err.message);
    } finally {
      clearTimeout(forceExitTimer);
      process.exit(0);
    }
  };

  // Close Socket.IO and HTTP server
  io.close(() => {
    httpServer.close(() => {
      console.log('[Server] HTTP server closed.');
      closePoolAndExit();
    });
  });
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

export { app, httpServer, io };
export default app;
