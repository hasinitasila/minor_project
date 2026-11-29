import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  getActiveNotices,
  markNoticeRead,
  getUnreadCount,
} from '../controllers/notice.controller.js';

const router = Router();

// Protect all notice routes with requireAuth
router.use(requireAuth);

router.get('/', getActiveNotices);
router.get('/unread-count', getUnreadCount);
router.post('/:id/read', markNoticeRead);

export default router;
