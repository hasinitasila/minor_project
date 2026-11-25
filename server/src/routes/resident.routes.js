import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getPendingWalkins, decideWalkin } from '../controllers/resident.controller.js';

const router = Router();

// Protect all resident routes
router.use(requireAuth, requireRole('resident'));

router.get('/walkins/pending', getPendingWalkins);
router.post('/walkins/:id/decision', decideWalkin);

export default router;
