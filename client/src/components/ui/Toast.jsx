import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';

const ToastContext = createContext(null);

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const addToast = useCallback(({ message, type = 'info', duration = 4000, title }) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type, duration, title }]);

    if (duration > 0) {
      setTimeout(() => {
        removeToast(id);
      }, duration);
    }
  }, [removeToast]);

  const toast = {
    show: (options) => addToast(typeof options === 'string' ? { message: options } : options),
    success: (message, title) => addToast({ message, title, type: 'success' }),
    error: (message, title) => addToast({ message, title, type: 'error' }),
    warning: (message, title) => addToast({ message, title, type: 'warning' }),
    info: (message, title) => addToast({ message, title, type: 'info' }),
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {/* Toast container */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none p-2 sm:p-0">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={() => removeToast(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

const toastConfig = {
  success: {
    icon: CheckCircle2,
    iconColor: 'text-emerald-600',
    borderColor: 'border-emerald-200',
    bgColor: 'bg-white',
  },
  error: {
    icon: AlertCircle,
    iconColor: 'text-rose-600',
    borderColor: 'border-rose-200',
    bgColor: 'bg-white',
  },
  warning: {
    icon: AlertTriangle,
    iconColor: 'text-amber-600',
    borderColor: 'border-amber-200',
    bgColor: 'bg-white',
  },
  info: {
    icon: Info,
    iconColor: 'text-teal-deep',
    borderColor: 'border-border',
    bgColor: 'bg-white',
  },
};

export const ToastItem = ({ toast, onDismiss }) => {
  const config = toastConfig[toast.type] || toastConfig.info;
  const Icon = config.icon;

  return (
    <div
      className={`
        pointer-events-auto flex items-start gap-3 p-3.5
        ${config.bgColor} border ${config.borderColor}
        rounded-xl shadow-dropdown transition-all duration-200 animate-in slide-in-from-top-2
      `}
    >
      <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${config.iconColor}`} />
      <div className="flex-1 min-w-0">
        {toast.title && (
          <h4 className="text-xs font-semibold text-teal-deep leading-tight">
            {toast.title}
          </h4>
        )}
        <p className="text-xs text-slate-600 leading-snug mt-0.5 break-words">
          {toast.message}
        </p>
      </div>
      <button
        onClick={onDismiss}
        className="text-slate-400 hover:text-teal-deep p-0.5 rounded transition-colors"
        aria-label="Dismiss toast"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

export default ToastProvider;
