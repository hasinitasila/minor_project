import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  getPublicKey,
  getPushStatus,
  subscribePush,
  unsubscribePush,
  testPush,
  subscribeLimiter,
  testPushLimiter,
} from '../controllers/push.controller.js';

const router = express.Router();

// All push routes require authentication (any role: admin, resident, guard)
router.use(requireAuth);

// GET /api/push/public-key
router.get('/public-key', getPublicKey);

// GET /api/push/status
router.get('/status', getPushStatus);

// POST /api/push/subscribe (rate-limit 20/hr/user)
router.post('/subscribe', subscribeLimiter, subscribePush);

// POST /api/push/unsubscribe
router.post('/unsubscribe', unsubscribePush);

// POST /api/push/test (rate-limit 5/min/user)
router.post('/test', testPushLimiter, testPush);

export default router;
