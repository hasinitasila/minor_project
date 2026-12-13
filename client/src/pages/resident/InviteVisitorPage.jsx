import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../lib/api';
import { PassCard } from '../../components/passes/PassCard';
import {
  QrCode,
  User,
  Phone,
  Clock,
  Calendar,
  Sparkles,
  ArrowRight,
  PlusCircle,
  ListFilter,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

const PURPOSES = ['Guest', 'Family', 'Delivery', 'Cab', 'Service', 'Other'];

// Helper to format a Date into YYYY-MM-DDTHH:mm in IST
const toISTInputString = (date) => {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const utc = date.getTime() + (date.getTimezoneOffset() * 60 * 1000);
  const ist = new Date(utc + istOffsetMs);

  const pad = (n) => String(n).padStart(2, '0');
  const year = ist.getFullYear();
  const month = pad(ist.getMonth() + 1);
  const day = pad(ist.getDate());
  const hours = pad(ist.getHours());
  const minutes = pad(ist.getMinutes());

  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

// Helper to convert input YYYY-MM-DDTHH:mm to an ISO string with +05:30 offset
const toISTOffsetString = (inputVal) => {
  if (!inputVal) return '';
  return `${inputVal}:00+05:30`;
};

export const InviteVisitorPage = () => {
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    document.title = 'Invite Visitor — SocietyHub';
  }, []);

  // Form Fields
  const [visitorName, setVisitorName] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [purpose, setPurpose] = useState('Guest');
  const [startDateTime, setStartDateTime] = useState('');
  const [endDateTime, setEndDateTime] = useState('');

  // UI States
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [createdPass, setCreatedPass] = useState(null);

  // Default times on mount: Start = now, End = 3 hours later
  useEffect(() => {
    const now = new Date();
    const threeHoursLater = new Date(now.getTime() + 3 * 3600 * 1000);

    setStartDateTime(toISTInputString(now));
    setEndDateTime(toISTInputString(threeHoursLater));
  }, []);

  // Quick Time Button Presets
  const applyPreset = (preset) => {
    const now = new Date();

    if (preset === '2hours') {
      const start = new Date();
      const end = new Date(start.getTime() + 2 * 3600 * 1000);
      setStartDateTime(toISTInputString(start));
      setEndDateTime(toISTInputString(end));
    } else if (preset === 'midnight') {
      const start = new Date();
      // Set to today 23:59 in IST
      const istOffsetMs = 5.5 * 60 * 60 * 1000;
      const utc = now.getTime() + (now.getTimezoneOffset() * 60 * 1000);
      const ist = new Date(utc + istOffsetMs);
      ist.setHours(23, 59, 0, 0);

      // Convert back to regular date
      const endUtc = ist.getTime() - istOffsetMs;
      const end = new Date(endUtc);

      setStartDateTime(toISTInputString(start));
      setEndDateTime(toISTInputString(end));
    } else if (preset === 'tomorrow') {
      const tomorrow = new Date(now.getTime() + 24 * 3600 * 1000);
      const istOffsetMs = 5.5 * 60 * 60 * 1000;
      const utc = tomorrow.getTime() + (tomorrow.getTimezoneOffset() * 60 * 1000);
      const istStart = new Date(utc + istOffsetMs);
      istStart.setHours(9, 0, 0, 0);

      const istEnd = new Date(utc + istOffsetMs);
      istEnd.setHours(21, 0, 0, 0);

      const start = new Date(istStart.getTime() - istOffsetMs);
      const end = new Date(istEnd.getTime() - istOffsetMs);

      setStartDateTime(toISTInputString(start));
      setEndDateTime(toISTInputString(end));
    }
  };

  const handleResetForm = () => {
    setVisitorName('');
    setVisitorPhone('');
    setPurpose('Guest');
    setFormError('');
    setCreatedPass(null);

    const now = new Date();
    const threeHoursLater = new Date(now.getTime() + 3 * 3600 * 1000);
    setStartDateTime(toISTInputString(now));
    setEndDateTime(toISTInputString(threeHoursLater));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!visitorName.trim()) {
      setFormError('Visitor name is required.');
      return;
    }

    if (visitorPhone.trim()) {
      const digitsOnly = visitorPhone.replace(/\D/g, '');
      const cleaned = digitsOnly.length === 12 && digitsOnly.startsWith('91') ? digitsOnly.slice(2) : digitsOnly;
      if (!/^[6-9]\d{9}$/.test(cleaned)) {
        setFormError('Please enter a valid 10-digit Indian mobile number (e.g. 9876543210).');
        return;
      }
    }

    if (!startDateTime || !endDateTime) {
      setFormError('Please specify both start and end validity times.');
      return;
    }

    const startDate = new Date(toISTOffsetString(startDateTime));
    const endDate = new Date(toISTOffsetString(endDateTime));

    if (endDate <= startDate) {
      setFormError('End time must be after start time.');
      return;
    }

    if (endDate.getTime() < Date.now()) {
      setFormError('End time cannot be in the past.');
      return;
    }

    const maxWindowMs = 7 * 24 * 3600 * 1000;
    if (endDate.getTime() - startDate.getTime() > maxWindowMs) {
      setFormError('Validity window cannot exceed 7 days.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        visitor_name: visitorName.trim(),
        visitor_phone: visitorPhone.trim() || undefined,
        purpose,
        valid_from: toISTOffsetString(startDateTime),
        valid_to: toISTOffsetString(endDateTime),
      };

      const res = await api.post('/api/passes', payload);
      toast.success('Visitor pass generated successfully!', 'Pass Active');
      setCreatedPass(res.pass);
    } catch (err) {
      setFormError(err.message || 'Failed to create pass');
      toast.error(err.message || 'Pass generation failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-xl mx-auto">
      {/* Page Header */}
      <div>
        <div className="flex items-center gap-2 mb-1">
          <QrCode className="w-5 h-5 text-accent" />
          <h1 className="text-2xl font-bold text-teal-deep tracking-tight">Invite Visitor</h1>
        </div>
        {/* <p className="text-xs text-slate-500">
          Issue a seamless digital QR gate pass for your guests, food deliveries, cabs, or repair services.
        </p> */}
      </div>

      {/* If a pass was just created, display Pass Card directly */}
      {createdPass ? (
        <div className="space-y-6 animate-in fade-in duration-300">
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span className="font-semibold">QR Gate Pass is ready and active!</span>
            </div>
            <span className="font-mono text-emerald-800 text-[11px]">Pass #{createdPass.code}</span>
          </div>

          <PassCard pass={createdPass} />

          <div className="flex items-center justify-center gap-3 pt-2">
            <Button
              variant="outline"
              size="sm"
              leftIcon={<PlusCircle className="w-4 h-4" />}
              onClick={handleResetForm}
            >
              Create Another Invite
            </Button>

            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ListFilter className="w-4 h-4" />}
              onClick={() => navigate('/resident/passes')}
            >
              View All My Passes
            </Button>
          </div>
        </div>
      ) : (
        /* Invite Form */
        <Card>
          <CardHeader>
            <CardTitle>Visitor & Validity Details</CardTitle>
            <CardDescription>
              All entry times are processed in Indian Standard Time (IST, UTC+05:30).
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5">
              {formError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Visitor Name */}
              <Input
                label="Visitor Full Name"
                placeholder="e.g. Rahul Sharma"
                required
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                leftIcon={<User className="w-4 h-4" />}
              />

              {/* Visitor Phone */}
              <Input
                label="Mobile Number (Optional)"
                type="tel"
                placeholder="e.g. 98765 43210"
                helperText="Optional. Required only if you wish to send pass SMS."
                value={visitorPhone}
                onChange={(e) => setVisitorPhone(e.target.value)}
                leftIcon={<Phone className="w-4 h-4" />}
              />

              {/* Purpose Dropdown */}
              <div className="w-full flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-teal-deep tracking-wide flex items-center gap-1">
                  Purpose of Visit <span className="text-status-denied">*</span>
                </label>
                <select
                  required
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className="w-full bg-white text-teal-deep text-sm rounded-xl border border-border py-2.5 px-3.5 outline-none focus:border-teal-deep focus:ring-1 focus:ring-teal-deep"
                >
                  {PURPOSES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              {/* Quick Preset Buttons */}
              <div className="space-y-1.5 pt-1">
                <label className="text-xs font-semibold text-teal-deep tracking-wide block">
                  Quick Validity Duration
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => applyPreset('2hours')}
                    className="py-2 px-3 rounded-xl border border-border bg-slate-50 hover:bg-slate-100 hover:border-slate-300 text-teal-deep text-xs font-semibold transition-colors text-center"
                  >
                    2 Hours
                  </button>

                  <button
                    type="button"
                    onClick={() => applyPreset('midnight')}
                    className="py-2 px-3 rounded-xl border border-border bg-slate-50 hover:bg-slate-100 hover:border-slate-300 text-teal-deep text-xs font-semibold transition-colors text-center"
                  >
                    Until Midnight
                  </button>

                  <button
                    type="button"
                    onClick={() => applyPreset('tomorrow')}
                    className="py-2 px-3 rounded-xl border border-border bg-slate-50 hover:bg-slate-100 hover:border-slate-300 text-teal-deep text-xs font-semibold transition-colors text-center"
                  >
                    Tomorrow
                  </button>
                </div>
              </div>

              {/* Custom Date & Time Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-teal-deep tracking-wide">
                    Valid From (IST) <span className="text-status-denied">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={startDateTime}
                    onChange={(e) => setStartDateTime(e.target.value)}
                    className="w-full bg-white text-teal-deep text-xs sm:text-sm rounded-xl border border-border py-2.5 px-3 outline-none focus:border-teal-deep focus:ring-1 focus:ring-teal-deep"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-teal-deep tracking-wide">
                    Valid Until (IST) <span className="text-status-denied">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={endDateTime}
                    onChange={(e) => setEndDateTime(e.target.value)}
                    className="w-full bg-white text-teal-deep text-xs sm:text-sm rounded-xl border border-border py-2.5 px-3 outline-none focus:border-teal-deep focus:ring-1 focus:ring-teal-deep"
                  />
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  fullWidth
                  isLoading={loading}
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                >
                  Generate Pass & QR Code
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default InviteVisitorPage;
