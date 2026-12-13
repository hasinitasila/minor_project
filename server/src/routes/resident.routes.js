import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getPendingWalkins, decideWalkin } from '../controllers/resident.controller.js';
import {
  getDeliveryRules,
  createDeliveryRule,
  deleteDeliveryRule,
  createDeliveryRuleLimiter,
} from '../controllers/deliveryRule.controller.js';

const router = Router();

// Protect all resident routes
router.use(requireAuth, requireRole('resident'));

// Walk-ins
router.get('/walkins/pending', getPendingWalkins);
router.post('/walkins/:id/decision', decideWalkin);

// Delivery auto-approval rules
router.get('/delivery-rules', getDeliveryRules);
router.post('/delivery-rules', createDeliveryRuleLimiter, createDeliveryRule);
router.delete('/delivery-rules/:id', deleteDeliveryRule);

export default router;
