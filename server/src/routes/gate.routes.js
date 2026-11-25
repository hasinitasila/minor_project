import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  verifyPass,
  logEntry,
  getInsideVisits,
  logExit,
  getGateFlats,
  createWalkin,
  logWalkinEntry,
  getActiveWalkins,
} from '../controllers/gate.controller.js';

const router = Router();

// Rate limit: 30 requests per minute per guard
const verifyLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  keyGenerator: (req) => (req.user ? req.user.id.toString() : req.ip),
  message: {
    valid: false,
    reason: 'rate_limited',
    message: 'Too many verification attempts. Please wait a minute before trying again.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Enforce guard role for all gate actions
router.use(requireAuth, requireRole('guard'));

router.post('/verify', verifyLimiter, verifyPass);
router.post('/entry', logEntry);
router.get('/inside', getInsideVisits);
router.patch('/exit/:visitId', logExit);

// Walk-in management
router.get('/flats', getGateFlats);
router.post('/walkin', createWalkin);
router.post('/walkin/:id/entry', logWalkinEntry);
router.get('/walkins/active', getActiveWalkins);

export default router;
