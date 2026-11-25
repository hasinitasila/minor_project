import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  createPass,
  getMyPasses,
  getPassById,
  cancelPass,
} from '../controllers/pass.controller.js';

const router = Router();

// Protect all pass routes for residents only
router.use(requireAuth, requireRole('resident'));

router.post('/', createPass);
router.get('/', getMyPasses);
router.get('/:id', getPassById);
router.patch('/:id/cancel', cancelPass);

export default router;
