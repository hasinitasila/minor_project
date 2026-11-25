import jwt from 'jsonwebtoken';
import { query } from '../db/index.js';

export const requireAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Authorization token required' });
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      return res.status(401).json({ message: 'Authorization token required' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ message: 'Invalid or expired token' });
    }

    // Verify user in database and ensure account is active
    const result = await query(
      `SELECT u.id, u.name, u.email, u.phone, u.role, u.flat_id, u.is_active,
              f.block, f.number AS flat_number
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       WHERE u.id = $1`,
      [decoded.id]
    );

    const user = result.rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ message: 'User account not found or deactivated' });
    }

    req.user = user;
    next();
  } catch (err) {
    console.error('[Auth Middleware] Error in requireAuth:', err.message);
    return res.status(500).json({ message: 'Authentication verification failed' });
  }
};

export const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Forbidden: Access requires one of the following roles: ${roles.join(', ')}`,
      });
    }

    next();
  };
};
