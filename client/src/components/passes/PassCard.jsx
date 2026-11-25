import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import {
  Share2,
  Copy,
  Check,
  Calendar,
  Clock,
  User,
  Home,
  ShieldCheck,
  Phone,
} from 'lucide-react';

export const PassCard = ({ pass, onCancel, showCancelAction = false }) => {
  const toast = useToast();
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  useEffect(() => {
    if (pass?.code) {
      // QR contains strictly the 6-digit pass code
      QRCode.toDataURL(pass.code, {
        width: 220,
        margin: 1,
        color: {
          dark: '#12292E',
          light: '#FFFFFF',
        },
      })
        .then((url) => setQrDataUrl(url))
        .catch((err) => console.error('Error generating QR code:', err));
    }
  }, [pass?.code]);

  if (!pass) return null;

  // Format valid window in readable IST
  const formatIST = (dateString) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };

  const startFormatted = formatIST(pass.valid_from);
  const endFormatted = formatIST(pass.valid_to);
  const windowFormatted = `${startFormatted} – ${endFormatted} IST`;

  const flatLabel = pass.block && (pass.flat_number || pass.number)
    ? `${pass.block} - ${pass.flat_number || pass.number}`
    : 'Resident Unit';

  // Badge variant mapping
  const badgeVariants = {
    active: 'approved',
    expired: 'exited',
    used: 'teal',
    cancelled: 'denied',
  };

  const statusLabel = {
    active: 'Active Pass',
    expired: 'Expired',
    used: 'Used / Entered',
    cancelled: 'Cancelled',
  }[pass.display_status || pass.status] || 'Active';

  // Copy 6-digit code only
  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(pass.code);
      setCopiedCode(true);
      toast.success(`Pass code ${pass.code} copied to clipboard!`, 'Code Copied');
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast.error('Unable to copy code to clipboard.');
    }
  };

  // Share pass details
  const handleShare = async () => {
    const shareText = `Smart Society Entry Pass\nVisitor: ${pass.visitor_name}\nPass Code: ${pass.code}\nFlat: ${flatLabel}\nValid: ${windowFormatted}\nShow this 6-digit code or scan the QR pass at the security gate.`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: `Gate Pass for ${pass.visitor_name}`,
          text: shareText,
        });
        toast.success('Pass shared successfully');
        return;
      } catch (err) {
        // User cancelled share or failed, fallback to clipboard
        if (err.name === 'AbortError') return;
      }
    }

    // Fallback: Copy full text to clipboard
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedShare(true);
      toast.success('Pass details copied to clipboard. Paste into WhatsApp or SMS.', 'Pass Copied');
      setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      toast.error('Unable to copy share details.');
    }
  };

  return (
    <div className="bg-white rounded-xl border border-border shadow-card overflow-hidden max-w-sm mx-auto text-teal-deep">
      {/* Top Pass Header */}
      <div className="bg-teal-900 text-white p-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-accent flex items-center justify-center text-white">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold tracking-tight">Smart Society Gate Pass</h4>
            <span className="text-[10px] text-slate-300 font-mono">{flatLabel}</span>
          </div>
        </div>
        <Badge variant={badgeVariants[pass.display_status || pass.status] || 'default'} size="sm" dot>
          {statusLabel}
        </Badge>
      </div>

      {/* Main Body */}
      <div className="p-6 flex flex-col items-center text-center space-y-5">
        {/* QR Code */}
        <div className="p-3 bg-white border border-border/80 rounded-xl shadow-subtle flex flex-col items-center">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`QR Pass for ${pass.code}`}
              className="w-44 h-44 object-contain"
            />
          ) : (
            <div className="w-44 h-44 flex items-center justify-center bg-slate-50 text-slate-400 text-xs">
              Generating QR...
            </div>
          )}
          <span className="text-[10px] text-slate-400 mt-1 uppercase tracking-wider font-semibold">
            Scan at Security Gate
          </span>
        </div>

        {/* 6-Digit Pass Code */}
        <div>
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-widest block mb-1">
            Entry Pass Code
          </span>
          <div className="font-mono text-3xl font-extrabold tracking-[0.25em] text-teal-deep bg-slate-50 border border-border/70 py-2 px-5 rounded-xl inline-block shadow-subtle select-all">
            {pass.code.split('').join(' ')}
          </div>
        </div>

        {/* Visitor & Pass Details */}
        <div className="w-full bg-canvas/60 rounded-xl p-3.5 border border-border/60 text-left space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-500 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-slate-400" /> Visitor
            </span>
            <span className="font-semibold text-teal-deep">{pass.visitor_name}</span>
          </div>

          {pass.visitor_phone && (
            <div className="flex items-center justify-between">
              <span className="text-slate-500 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-slate-400" /> Phone
              </span>
              <span className="font-mono text-slate-700">{pass.visitor_phone}</span>
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-400" /> Purpose
            </span>
            <span className="font-medium text-accent bg-orange-50 px-2 py-0.5 rounded-md border border-orange-200/50">
              {pass.purpose || 'Guest'}
            </span>
          </div>

          <div className="pt-2 border-t border-border/60">
            <span className="text-slate-500 flex items-center gap-1.5 mb-1 text-[11px]">
              <Clock className="w-3 h-3 text-slate-400" /> Validity Window (IST)
            </span>
            <span className="text-[11px] font-medium text-slate-700 block leading-relaxed">
              {windowFormatted}
            </span>
          </div>
        </div>

        {/* Primary Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5 w-full">
          <Button
            variant="primary"
            size="sm"
            leftIcon={copiedShare ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
            onClick={handleShare}
          >
            {copiedShare ? 'Copied Details' : 'Share Pass'}
          </Button>

          <Button
            variant="outline"
            size="sm"
            leftIcon={copiedCode ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            onClick={handleCopyCode}
          >
            {copiedCode ? 'Copied Code' : 'Copy Code'}
          </Button>
        </div>

        {/* Cancel Button if requested */}
        {showCancelAction && (pass.display_status === 'active' || pass.status === 'active') && onCancel && (
          <Button
            variant="ghost"
            size="sm"
            className="text-status-denied hover:bg-rose-50 text-xs w-full"
            onClick={onCancel}
          >
            Cancel This Pass
          </Button>
        )}
      </div>
    </div>
  );
};

export default PassCard;
