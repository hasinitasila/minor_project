import express from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  createComplaint,
  createComplaintLimiter,
  getResidentComplaints,
  getResidentComplaintById,
  addResidentComment,
  reopenResidentComplaint,
} from '../controllers/complaint.controller.js';

const router = express.Router();

// All routes require resident role (Guards & Admins get 403)
router.use(requireAuth, requireRole('resident'));

// POST /api/complaints (rate limited 10/hour)
router.post('/', createComplaintLimiter, createComplaint);

// GET /api/complaints (list resident's own complaints)
router.get('/', getResidentComplaints);

// GET /api/complaints/:id (get resident's complaint with timeline)
router.get('/:id', getResidentComplaintById);

// POST /api/complaints/:id/comments (resident comment)
router.post('/:id/comments', addResidentComment);

// POST /api/complaints/:id/reopen (resident reopen resolved complaint)
router.post('/:id/reopen', reopenResidentComplaint);

export default router;
