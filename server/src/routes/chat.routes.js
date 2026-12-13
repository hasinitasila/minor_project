import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  getChatStatus,
  validateChatBody,
  postChat,
  chatMinuteLimiter,
  chatHourLimiter,
} from '../controllers/chat.controller.js';

const router = Router();

// All chat routes require authentication (all roles: admin, resident, guard)
router.use(requireAuth);

router.get('/status', getChatStatus);
router.post('/', validateChatBody, chatMinuteLimiter, chatHourLimiter, postChat);

export default router;
