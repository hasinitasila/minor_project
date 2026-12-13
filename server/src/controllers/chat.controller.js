import rateLimit from 'express-rate-limit';
import { buildUserContext } from '../chatbot/contextBuilder.js';
import { buildSystemPrompt } from '../chatbot/systemPrompt.js';
import { generateReply, isLlmConfigured, LlmServiceError } from '../services/llm.js';

// Rate limit: 5 requests per minute per user
export const chatMinuteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  keyGenerator: (req) => String(req.user?.id || req.ip),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Too many chat messages. Please wait a minute before sending another question.',
  },
});

// Rate limit: 20 requests per hour per user
export const chatHourLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  keyGenerator: (req) => String(req.user?.id || req.ip),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Hourly chat limit reached (20 messages per hour). Please try again later.',
  },
});

/**
 * GET /api/chat/status
 * Lightweight check indicating whether server-side LLM chat is configured.
 */
export const getChatStatus = (req, res) => {
  return res.json({
    configured: isLlmConfigured(),
  });
};

/**
 * Middleware: validate chat payload before consuming LLM rate-limit quota.
 */
export const validateChatBody = (req, res, next) => {
  const { messages } = req.body || {};

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ message: 'Messages array is required and cannot be empty.' });
  }

  if (messages.length > 12) {
    return res.status(400).json({ message: 'At most 12 messages may be sent in one request.' });
  }

  const cleanedMessages = [];
  for (let i = 0; i < messages.length; i++) {
    const item = messages[i];
    if (!item || typeof item !== 'object') {
      return res.status(400).json({ message: 'Each message must be an object with role and content.' });
    }

    const { role, content } = item;
    if (role !== 'user' && role !== 'assistant') {
      return res.status(400).json({ message: "Each message role must be 'user' or 'assistant'." });
    }

    if (typeof content !== 'string') {
      return res.status(400).json({ message: 'Each message content must be a string.' });
    }

    const trimmed = content.trim();
    if (trimmed.length < 1 || trimmed.length > 500) {
      return res.status(400).json({
        message: 'Each message must be between 1 and 500 characters.',
      });
    }

    if (i > 0 && cleanedMessages[i - 1].role === role) {
      return res.status(400).json({
        message: 'Message roles must alternate between user and assistant.',
      });
    }

    cleanedMessages.push({ role, content: trimmed });
  }

  if (cleanedMessages[cleanedMessages.length - 1].role !== 'user') {
    return res.status(400).json({
      message: "The last message in the conversation must have role 'user'.",
    });
  }

  req.cleanedMessages = cleanedMessages;
  return next();
};

/**
 * POST /api/chat
 * Read-only in-app help assistant scoped strictly to the authenticated user's own data.
 */
export const postChat = async (req, res) => {
  const cleanedMessages = req.cleanedMessages;

  // 2. Ensure LLM is configured on the server
  if (!isLlmConfigured()) {
    return res.status(503).json({
      configured: false,
      code: 'CHAT_NOT_CONFIGURED',
      message: 'The assistant is not available right now.',
    });
  }

  // 3. Build read-only user context & system prompt (no DB writes, no message logging)
  try {
    const contextText = await buildUserContext(req.user);
    const systemPrompt = buildSystemPrompt({
      role: req.user.role,
      contextText,
    });

    const reply = await generateReply({
      system: systemPrompt,
      messages: cleanedMessages,
    });

    return res.status(200).json({
      reply: reply.slice(0, 1500),
    });
  } catch (err) {
    if (err instanceof LlmServiceError) {
      return res.status(err.statusCode).json({
        configured: err.code !== 'CHAT_NOT_CONFIGURED',
        code: err.code,
        message: err.message,
      });
    }

    console.error('[Chat Controller] Unexpected error:', err?.name || 'Error');
    return res.status(500).json({
      message: 'The assistant encountered an unexpected error. Please try again later.',
    });
  }
};
