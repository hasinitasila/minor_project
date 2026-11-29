import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  getStats,
  getFlats,
  createFlat,
  updateFlat,
  deleteFlat,
  getUsers,
  createUser,
  updateUser,
  toggleUserStatus,
  resetUserPassword,
} from '../controllers/admin.controller.js';
import {
  getAdminNotices,
  createNotice,
  updateNotice,
  deleteNotice,
} from '../controllers/notice.controller.js';
import {
  getAdminComplaints,
  getAdminComplaintById,
  updateAdminComplaintStatus,
  addAdminComment,
} from '../controllers/complaint.controller.js';

const router = Router();

// Apply requireAuth and requireRole('admin') to all admin routes
router.use(requireAuth, requireRole('admin'));

// Stats
router.get('/stats', getStats);

// Flats
router.get('/flats', getFlats);
router.post('/flats', createFlat);
router.put('/flats/:id', updateFlat);
router.delete('/flats/:id', deleteFlat);

// Users
router.get('/users', getUsers);
router.post('/users', createUser);
router.put('/users/:id', updateUser);
router.patch('/users/:id/status', toggleUserStatus);
router.post('/users/:id/reset-password', resetUserPassword);

// Notices (Admin only)
router.get('/notices', getAdminNotices);
router.post('/notices', createNotice);
router.put('/notices/:id', updateNotice);
router.delete('/notices/:id', deleteNotice);

// Complaints (Admin only)
router.get('/complaints', getAdminComplaints);
router.get('/complaints/:id', getAdminComplaintById);
router.patch('/complaints/:id/status', updateAdminComplaintStatus);
router.post('/complaints/:id/comments', addAdminComment);

export default router;
