import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { Button } from '../ui/Button';
import {
  MessageCircle,
  X,
  Send,
  Trash2,
  RotateCcw,
  Sparkles,
  AlertCircle,
  Info,
} from 'lucide-react';

const SUGGESTED_QUESTIONS = {
  resident: [
    'How do I invite a visitor?',
    'What does expired mean for a request?',
    'Do I have any open complaints?',
  ],
  guard: [
    'How do I verify a 6-digit pass?',
    'How many visitors are inside right now?',
    'How does delivery auto-approval work?',
  ],
  admin: [
    'How do I add a resident to a flat?',
    'What are the live society stats?',
    'Are there any recent open complaints?',
  ],
};

const MAX_INPUT_CHARS = 500;
const MAX_HISTORY_SENT = 12;

export const HelpChatWidget = () => {
  const { user } = useAuth();

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]); // { id, role: 'user' | 'assistant', content }
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorState, setErrorState] = useState(null); // { message, retryMessages }
  const [isConfigured, setIsConfigured] = useState(true);

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  // Clear in-memory conversation whenever user changes or logs out
  useEffect(() => {
    setMessages([]);
    setInput('');
    setErrorState(null);
    setIsSending(false);
    setIsConfigured(true);
    setIsOpen(false);
  }, [user?.id]);

  // Check server chat availability when panel opens
  useEffect(() => {
    if (!isOpen || !user) return;
    let cancelled = false;
    api
      .get('/api/chat/status')
      .then((res) => {
        if (!cancelled && res && res.configured === false) {
          setIsConfigured(false);
        }
      })
      .catch(() => {
        // Ignore transient status check errors; POST /api/chat will still report 503 if unconfigured
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, user]);

  // Auto-scroll to latest message
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isSending, errorState, isOpen]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen && isConfigured) {
      setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [isOpen, isConfigured]);

  if (!user) return null;

  const suggestions = SUGGESTED_QUESTIONS[user.role] || SUGGESTED_QUESTIONS.resident;

  const dispatchMessages = async (conversationToSend) => {
    setIsSending(true);
    setErrorState(null);

    const payloadMessages = conversationToSend
      .slice(-MAX_HISTORY_SENT)
      .map(({ role, content }) => ({ role, content }));

    try {
      const data = await api.post('/api/chat', { messages: payloadMessages });
      const assistantMsg = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: String(data.reply || '').trim() || 'I could not generate a reply.',
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      if (err.status === 503 || err.data?.code === 'CHAT_NOT_CONFIGURED') {
        setIsConfigured(false);
        setErrorState(null);
      } else {
        setErrorState({
          message: err.message || 'Could not reach the assistant right now.',
          retryMessages: payloadMessages,
        });
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleSendText = async (rawText) => {
    if (isSending || !isConfigured) return;
    const trimmed = rawText.trim();
    if (!trimmed || trimmed.length > MAX_INPUT_CHARS) return;

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    await dispatchMessages(nextMessages);
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    handleSendText(input);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendText(input);
    }
  };

  const handleRetry = () => {
    if (!errorState?.retryMessages || isSending) return;
    dispatchMessages(errorState.retryMessages);
  };

  const handleClearChat = () => {
    setMessages([]);
    setErrorState(null);
    setInput('');
  };

  return (
    <>
      {/* Floating Chat Trigger Button (above mobile bottom nav) */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open Help assistant"
          className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 flex items-center gap-2 px-4 py-3 rounded-full bg-[#52366F] hover:bg-[#432b5c] text-white shadow-dropdown border border-white/15 transition-transform active:scale-95"
        >
          <MessageCircle className="w-5 h-5 text-accent" />
          <span className="text-xs font-bold tracking-tight hidden sm:inline">Help</span>
        </button>
      )}

      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="md:hidden fixed inset-0 bg-teal-deep/40 backdrop-blur-[1px] z-40"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Chat Panel: bottom sheet on mobile, 380px floating panel on desktop */}
      {isOpen && (
        <section
          aria-label="Help assistant"
          className="fixed inset-x-0 bottom-0 h-[82dvh] md:inset-x-auto md:bottom-6 md:right-6 md:w-[380px] md:h-[520px] md:max-h-[calc(100dvh-3rem)] z-50 bg-white border border-border rounded-t-2xl md:rounded-2xl shadow-dropdown flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="bg-[#52366F] text-white px-4 py-3.5 flex items-center justify-between shrink-0 border-b border-[#432b5c]">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-accent flex items-center justify-center text-white shadow-subtle">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold leading-tight">Help assistant</h2>
                <p className="text-[11px] text-slate-300 capitalize">{user.role} guide &amp; status</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  disabled={isSending}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50"
                  title="Clear chat"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear chat</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close help assistant"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Read-only disclaimer */}
          <div className="px-3.5 py-2 bg-canvas border-b border-border/80 flex items-center gap-2 text-[11px] text-slate-600 shrink-0">
            <Info className="w-3.5 h-3.5 text-accent shrink-0" />
            <span>AI assistant: it can make mistakes and cannot make changes.</span>
          </div>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-canvas/50">
            {messages.length === 0 ? (
              <div className="space-y-4 pt-2">
                <div className="p-3.5 rounded-xl bg-white border border-border text-xs text-slate-600 leading-relaxed shadow-subtle">
                  Hi <span className="font-semibold text-teal-deep">{user.name}</span>! Ask me how to use SocietyHub or about your own recent activity.
                </div>

                {isConfigured && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-1">
                      Suggested questions
                    </p>
                    <div className="flex flex-col gap-2">
                      {suggestions.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => handleSendText(q)}
                          disabled={isSending}
                          className="text-left px-3.5 py-2.5 rounded-xl bg-white border border-border hover:border-accent hover:bg-accent-light/40 text-xs font-medium text-teal-deep transition-colors shadow-subtle"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words ${
                      m.role === 'user'
                        ? 'bg-[#52366F] text-white rounded-br-sm shadow-subtle'
                        : 'bg-white border border-border text-teal-deep rounded-bl-sm shadow-subtle'
                    }`}
                  >
                    {m.content}
                  </div>
                </div>
              ))
            )}

            {/* Typing Indicator */}
            {isSending && (
              <div className="flex justify-start">
                <div className="bg-white border border-border rounded-2xl rounded-bl-sm px-3.5 py-2.5 shadow-subtle flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:0.15s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:0.3s]" />
                </div>
              </div>
            )}

            {/* Error Bubble with Retry */}
            {errorState && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{errorState.message}</span>
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleRetry}
                    disabled={isSending}
                    className="text-[11px] min-h-[28px] px-2.5 py-1 border-rose-300 text-rose-800 hover:bg-rose-100"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Retry
                  </Button>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Footer Input OR Not-Configured State */}
          <div className="p-3 bg-white border-t border-border shrink-0">
            {!isConfigured ? (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs text-center font-medium">
                The assistant is not available right now
              </div>
            ) : (
              <form onSubmit={handleFormSubmit} className="space-y-1.5">
                <div className="flex items-end gap-2">
                  <textarea
                    ref={inputRef}
                    rows={2}
                    maxLength={MAX_INPUT_CHARS}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    disabled={isSending}
                    placeholder="Ask about how to use SocietyHub..."
                    className="flex-1 resize-none px-3 py-2 text-xs rounded-xl border border-border bg-canvas text-teal-deep outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 disabled:opacity-60"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={isSending || !input.trim() || input.trim().length > MAX_INPUT_CHARS}
                    isLoading={isSending}
                    className="min-h-[40px] px-3 rounded-xl"
                    title="Send message"
                  >
                    <Send className="w-4 h-4" />
                  </Button>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
                  <span>Press Enter to send</span>
                  <span className={input.length >= MAX_INPUT_CHARS ? 'text-rose-600 font-semibold' : ''}>
                    {input.length}/{MAX_INPUT_CHARS}
                  </span>
                </div>
              </form>
            )}
          </div>
        </section>
      )}
    </>
  );
};

export default HelpChatWidget;
