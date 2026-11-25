import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getVisits } from '../controllers/visit.controller.js';

const router = Router();

// Protect all visit routes with requireAuth (accessible by admin, resident, and guard)
router.use(requireAuth);

router.get('/', getVisits);

export default router;
