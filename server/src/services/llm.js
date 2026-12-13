import { GoogleGenAI } from '@google/genai';

const LLM_TIMEOUT_MS = 20000;
const MAX_REPLY_CHARS = 1500;

export class LlmServiceError extends Error {
  constructor(message, { statusCode = 502, code = 'LLM_PROVIDER_ERROR' } = {}) {
    super(message);
    this.name = 'LlmServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export const getLlmConfig = () => {
  const provider = (process.env.LLM_PROVIDER || 'gemini').trim().toLowerCase();
  const apiKey = (process.env.LLM_API_KEY || '').trim();
  const model = (process.env.LLM_MODEL || '').trim();
  return { provider, apiKey, model };
};

export const isLlmConfigured = () => {
  const { provider, apiKey, model } = getLlmConfig();
  return provider === 'gemini' && Boolean(apiKey) && Boolean(model);
};

let customGenerateReplyFn = null;

/**
 * Allows automated tests to stub the provider call without real network requests.
 */
export const setGenerateReplyFn = (fn) => {
  customGenerateReplyFn = fn;
};

export const resetGenerateReplyFn = () => {
  customGenerateReplyFn = null;
};

/**
 * Provider-agnostic entry point for generating a plain-text assistant reply.
 * Enforces a 20-second timeout and never leaks provider errors or secrets.
 */
export async function generateReply({ system, messages }) {
  if (customGenerateReplyFn) {
    const stubbed = await customGenerateReplyFn({ system, messages });
    return typeof stubbed === 'string' ? stubbed.trim().slice(0, MAX_REPLY_CHARS) : '';
  }

  const { provider, apiKey, model } = getLlmConfig();

  if (!apiKey || !model) {
    throw new LlmServiceError('The assistant is not available right now.', {
      statusCode: 503,
      code: 'CHAT_NOT_CONFIGURED',
    });
  }

  if (provider !== 'gemini') {
    throw new LlmServiceError('The assistant is not available right now.', {
      statusCode: 503,
      code: 'CHAT_NOT_CONFIGURED',
    });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, LLM_TIMEOUT_MS);

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { timeout: LLM_TIMEOUT_MS },
    });

    const contents = messages.map((msg) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    }));

    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: system,
        temperature: 0.3,
        maxOutputTokens: 450,
        abortSignal: controller.signal,
      },
    });

    const text = typeof response?.text === 'string' ? response.text.trim() : '';
    if (!text) {
      throw new LlmServiceError(
        'The assistant could not generate an answer right now. Please try rephrasing.',
        { statusCode: 502, code: 'LLM_EMPTY_RESPONSE' }
      );
    }

    return text.slice(0, MAX_REPLY_CHARS);
  } catch (err) {
    if (err instanceof LlmServiceError) {
      throw err;
    }

    const isAbort =
      err?.name === 'AbortError' ||
      controller.signal.aborted ||
      (typeof err?.message === 'string' && /abort|timeout|timed out/i.test(err.message));

    if (isAbort) {
      console.error('[LLM Service] Request timed out after 20s');
      throw new LlmServiceError(
        'The assistant took too long to respond. Please try again.',
        { statusCode: 504, code: 'LLM_TIMEOUT' }
      );
    }

    const status = err?.status || err?.statusCode || err?.code;
    const isRateLimit =
      status === 429 ||
      (typeof err?.message === 'string' && /429|rate limit|quota|resource_exhausted/i.test(err.message));

    if (isRateLimit) {
      console.error('[LLM Service] Provider rate limit or quota reached');
      throw new LlmServiceError(
        'The assistant is temporarily busy. Please wait a moment and try again.',
        { statusCode: 429, code: 'LLM_RATE_LIMIT' }
      );
    }

    // Log only non-sensitive metadata (never log API key, raw message text, or raw SDK error objects)
    console.error(`[LLM Service] Provider call failed (status: ${status || 'unknown'})`);
    throw new LlmServiceError(
      'The assistant could not reach its AI service right now. Please try again later.',
      { statusCode: 502, code: 'LLM_PROVIDER_ERROR' }
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
