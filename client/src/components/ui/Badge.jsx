import React from 'react';

export const Badge = ({
  children,
  variant = 'default',
  size = 'md',
  dot = false,
  className = '',
  ...props
}) => {
  const sizeStyles = {
    sm: 'text-[11px] px-2 py-0.5 font-medium gap-1.5',
    md: 'text-xs px-2.5 py-1 font-medium gap-1.5',
  };

  const variantStyles = {
    default: 'bg-slate-100 text-teal-deep border border-border',
    approved: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
    pending: 'bg-amber-50 text-amber-800 border border-amber-200',
    denied: 'bg-rose-50 text-rose-800 border border-rose-200',
    exited: 'bg-slate-100 text-slate-700 border border-slate-300',
    accent: 'bg-orange-50 text-amber-900 border border-orange-200',
    teal: 'bg-[#12292E]/10 text-teal-deep border border-teal-900/20',
  };

  const dotColors = {
    default: 'bg-slate-400',
    approved: 'bg-emerald-500',
    pending: 'bg-amber-500',
    denied: 'bg-rose-500',
    exited: 'bg-slate-500',
    accent: 'bg-accent',
    teal: 'bg-teal-deep',
  };

  return (
    <span
      className={`
        inline-flex items-center rounded-full tracking-wide select-none
        ${sizeStyles[size] || sizeStyles.md}
        ${variantStyles[variant] || variantStyles.default}
        ${className}
      `}
      {...props}
    >
      {dot && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColors[variant] || 'bg-slate-400'}`}
        />
      )}
      {children}
    </span>
  );
};

export default Badge;
