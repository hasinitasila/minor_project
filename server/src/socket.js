import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { query } from './db/index.js';

let io = null;

export const initSocket = (httpServer) => {
  const isProd = process.env.NODE_ENV === 'production';
  const rawClientUrl = isProd
    ? process.env.CLIENT_URL
    : (process.env.CLIENT_URL || 'http://localhost:5173');
  const CLIENT_URL = rawClientUrl ? rawClientUrl.replace(/\/+$/, '') : undefined;

  io = new Server(httpServer, {
    cors: {
      origin: CLIENT_URL,
      credentials: true,
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
    pingTimeout: 20000,
    pingInterval: 10000,
  });

  // Authentication Middleware for all Socket connections
  io.use(async (socket, next) => {
    try {
      let token = socket.handshake.auth?.token;
      if (!token && socket.handshake.headers?.authorization) {
        const parts = socket.handshake.headers.authorization.split(' ');
        if (parts.length === 2 && /^bearer$/i.test(parts[0])) {
          token = parts[1];
        }
      }

      if (!token) {
        return next(new Error('Authentication error: Token is required'));
      }

      let decoded;
      try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
      } catch (err) {
        return next(new Error('Authentication error: Invalid or expired token'));
      }

      // Check user in database
      const userRes = await query(
        `SELECT u.id, u.name, u.email, u.role, u.flat_id, u.is_active,
                f.block, f.number AS flat_number
         FROM users u
         LEFT JOIN flats f ON u.flat_id = f.id
         WHERE u.id = $1`,
        [decoded.id]
      );

      const user = userRes.rows[0];
      if (!user || !user.is_active) {
        return next(new Error('Authentication error: User inactive or not found'));
      }

      socket.user = user;
      next();
    } catch (err) {
      console.error('[Socket Auth] Handshake auth error:', err.message);
      next(new Error('Authentication error: Server validation failed'));
    }
  });

  io.on('connection', (socket) => {
    const { user } = socket;

    // Every authenticated socket joins their personal room
    socket.join(`user:${user.id}`);

    // Join specific rooms based on role
    if (user.role === 'resident') {
      socket.join('residents');
      if (user.flat_id) {
        socket.join(`flat:${user.flat_id}`);
      }
    } else if (user.role === 'guard') {
      socket.join('guards');
    } else if (user.role === 'admin') {
      socket.join('admins');
    }

    socket.on('disconnect', (reason) => {
      // Disconnected cleanly
    });
  });

  return io;
};

export const getIO = () => {
  if (!io) {
    throw new Error('Socket.io has not been initialized yet.');
  }
  return io;
};
