import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

// Test route for Admin
router.get('/admin/ping', requireAuth, requireRole('admin'), (req, res) => {
  res.status(200).json({
    status: 'success',
    message: 'Admin access verified',
    user: {
      id: req.user.id,
      name: req.user.name,
      role: req.user.role,
    },
  });
});

// Test route for Resident
router.get('/resident/ping', requireAuth, requireRole('resident'), (req, res) => {
  res.status(200).json({
    status: 'success',
    message: 'Resident access verified',
    user: {
      id: req.user.id,
      name: req.user.name,
      role: req.user.role,
      flat: req.user.block && req.user.flat_number ? `${req.user.block} - ${req.user.flat_number}` : null,
    },
  });
});

// Test route for Guard
router.get('/guard/ping', requireAuth, requireRole('guard'), (req, res) => {
  res.status(200).json({
    status: 'success',
    message: 'Guard access verified',
    user: {
      id: req.user.id,
      name: req.user.name,
      role: req.user.role,
    },
  });
});

export default router;
