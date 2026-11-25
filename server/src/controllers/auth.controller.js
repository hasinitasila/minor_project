import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../db/index.js';

export const login = async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }

  try {
    const result = await query(
      `SELECT u.id, u.name, u.email, u.phone, u.password_hash, u.role, u.flat_id, u.is_active,
              f.block, f.number AS flat_number
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       WHERE LOWER(u.email) = LOWER($1)`,
      [email.trim()]
    );

    const user = result.rows[0];

    // Generic error message for non-existent, inactive, or incorrect password
    if (!user || !user.is_active) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    // Sign JWT token
    const tokenPayload = {
      id: user.id,
      role: user.role,
      flat_id: user.flat_id,
    };

    const token = jwt.sign(tokenPayload, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || '8h',
    });

    // Clean user response object without password_hash
    const userResponse = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      flat_id: user.flat_id,
      ...(user.role === 'resident'
        ? { block: user.block, number: user.flat_number }
        : {}),
    };

    return res.status(200).json({
      token,
      user: userResponse,
    });
  } catch (err) {
    console.error('[Auth Controller] Login error:', err.message);
    return res.status(500).json({ message: 'An internal server error occurred' });
  }
};

export const getMe = async (req, res) => {
  try {
    const user = req.user;
    const userResponse = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      flat_id: user.flat_id,
      ...(user.role === 'resident'
        ? { block: user.block, number: user.flat_number }
        : {}),
    };

    return res.status(200).json({ user: userResponse });
  } catch (err) {
    console.error('[Auth Controller] getMe error:', err.message);
    return res.status(500).json({ message: 'Failed to retrieve profile' });
  }
};
