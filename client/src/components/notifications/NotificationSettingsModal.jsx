import React, { useState, useEffect, useCallback } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import {
  checkPushSupport,
  getDeviceSubscription,
  subscribeDevice,
  unsubscribeDevice,
} from '../../lib/pushNotifications';
import { api } from '../../lib/api';
import {
  Bell,
  BellOff,
  BellRing,
  AlertTriangle,
  CheckCircle2,
  Send,
  HelpCircle,
  Share2,
  Shield,
  Smartphone,
} from 'lucide-react';

export const NotificationSettingsModal = ({ isOpen, onClose }) => {
  const toast = useToast();

  const [supportInfo, setSupportInfo] = useState({
    supported: true,
    isIos: false,
    permission: 'default',
  });
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [testLoading, setTestLoading] = useState(false);

  const checkStatus = useCallback(async () => {
    setLoading(true);
    try {
      const info = checkPushSupport();
      setSupportInfo(info);

      if (info.supported) {
        const sub = await getDeviceSubscription();
        setIsSubscribed(Boolean(sub));
      } else {
        setIsSubscribed(false);
      }
    } catch (err) {
      console.error('[NotificationSettingsModal] Check status error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      checkStatus();
    }
  }, [isOpen, checkStatus]);

  const handleEnable = async () => {
    setActionLoading(true);
    try {
      await subscribeDevice();
      toast.success('Push notifications are now enabled on this device.', 'Notifications Enabled');
      await checkStatus();
    } catch (err) {
      toast.error(err.message || 'Failed to enable notifications.');
      await checkStatus();
    } finally {
      setActionLoading(false);
    }
  };

  const handleDisable = async () => {
    setActionLoading(true);
    try {
      await unsubscribeDevice();
      toast.info('Notifications turned off for this device.', 'Notifications Disabled');
      await checkStatus();
    } catch (err) {
      toast.error(err.message || 'Failed to disable notifications.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSendTest = async () => {
    setTestLoading(true);
    try {
      await api.post('/api/push/test');
      toast.success('Test notification dispatched! Check your system tray.', 'Test Sent');
    } catch (err) {
      toast.error(err.message || 'Failed to send test notification.');
    } finally {
      setTestLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          <Bell className="w-5 h-5 text-accent" />
          <span>Device Notifications</span>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {loading ? (
          <div className="p-8 text-center text-slate-400 animate-pulse">
            Checking device push capabilities...
          </div>
        ) : !supportInfo.supported ? (
          /* STATE 1: NOT SUPPORTED */
          <div className="space-y-3">
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-2">
              <div className="flex items-center gap-2 font-bold text-sm text-amber-800">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Web Push Not Supported</span>
              </div>
              {supportInfo.isIos ? (
                <div className="space-y-1.5 leading-relaxed text-xs">
                  <p>
                    On iOS (iPhone & iPad), Safari requires adding this web app to your Home Screen to enable notifications:
                  </p>
                  <ol className="list-decimal pl-4 space-y-1 font-medium">
                    <li>Tap the <strong>Share</strong> button <Share2 className="w-3.5 h-3.5 inline mx-0.5 text-slate-700" /> in Safari.</li>
                    <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                    <li>Open SmartSociety from your Home Screen to enable push notifications.</li>
                  </ol>
                </div>
              ) : (
                <p className="leading-relaxed">
                  Your browser does not support the Web Push API or you are browsing in private/incognito mode where push messaging is disabled by default. Please use a standard Chrome, Edge, or Firefox window.
                </p>
              )}
            </div>
            <div className="flex justify-end">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        ) : supportInfo.permission === 'denied' ? (
          /* STATE 2: BLOCKED IN BROWSER SETTINGS */
          <div className="space-y-3">
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 space-y-2">
              <div className="flex items-center gap-2 font-bold text-sm text-rose-800">
                <BellOff className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Notifications Blocked</span>
              </div>
              <p className="leading-relaxed">
                Notifications for SmartSociety are currently blocked in your browser settings.
              </p>
              <div className="pt-1 text-slate-700 space-y-1">
                <p className="font-semibold text-rose-950">How to unblock:</p>
                <ol className="list-decimal pl-4 space-y-0.5">
                  <li>Click the lock or site settings icon in your browser address bar.</li>
                  <li>Find <strong>Notifications</strong> and change it to <strong>Allow</strong>.</li>
                  <li>Reload this page and return to this dialog to turn them on.</li>
                </ol>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={checkStatus}>
                Check Again
              </Button>
              <Button type="button" variant="primary" size="sm" onClick={onClose}>
                Got it
              </Button>
            </div>
          </div>
        ) : isSubscribed ? (
          /* STATE 4: ENABLED ON THIS DEVICE */
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-2">
              <div className="flex items-center gap-2 font-bold text-sm text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Notifications Enabled</span>
              </div>
              <p className="leading-relaxed text-slate-700">
                This device is registered to receive background push notifications. You will receive instant system alerts even when the browser tab is closed:
              </p>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-600">
                <li>Walk-in visitor approvals at the gate</li>
                <li>Guest arrival confirmations</li>
                <li>Emergency broadcast notices</li>
                <li>Ticket status updates and resolution notes</li>
              </ul>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={actionLoading}
                onClick={handleDisable}
                className="w-full sm:w-auto text-rose-700 border-rose-300 hover:bg-rose-50 font-medium"
              >
                Turn off on this device
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={testLoading}
                onClick={handleSendTest}
                className="w-full sm:w-auto font-bold shadow-subtle"
              >
                <Send className="w-3.5 h-3.5 mr-1.5" />
                Send test notification
              </Button>
            </div>
          </div>
        ) : (
          /* STATE 3: NOT ENABLED */
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-canvas border border-border text-slate-700 space-y-2">
              <div className="flex items-center gap-2 font-bold text-sm text-teal-deep">
                <BellRing className="w-4 h-4 text-accent shrink-0" />
                <span>Stay Informed on This Device</span>
              </div>
              <p className="leading-relaxed">
                Receive instant alerts even when the browser tab is closed. Ideal for timely walk-in approvals and urgent gate arrivals.
              </p>
              <div className="p-2.5 rounded-lg bg-white border border-border/70 text-[11px] text-slate-500">
                No app installation required. Standard browser Web Push notification.
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={actionLoading}>
                Not now
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={actionLoading}
                onClick={handleEnable}
                className="font-bold shadow-subtle"
              >
                <Bell className="w-3.5 h-3.5 mr-1.5" />
                Enable notifications on this device
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default NotificationSettingsModal;
