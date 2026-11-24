import React, { useState, useEffect } from 'react';
import {
  Activity,
  Server,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  Layers,
  Inbox,
  Eye,
  Database,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';

export const HealthPage = () => {
  const toast = useToast();

  // API State
  const [healthData, setHealthData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Component Playground State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [buttonLoading, setButtonLoading] = useState(false);
  const [sampleInput, setSampleInput] = useState('');
  const [sampleInputError, setSampleInputError] = useState('');
  const [activeTab, setActiveTab] = useState('health'); // 'health' | 'empty-state-demo'

  const fetchHealth = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/health');
      if (!response.ok) {
        throw new Error(`Server returned HTTP ${response.status} (${response.statusText})`);
      }
      const data = await response.json();
      setHealthData(data);
      toast.success('Backend health check updated successfully', 'Connected');
    } catch (err) {
      setError(err.message || 'Unable to connect to the backend server.');
      toast.error(err.message || 'Health check failed', 'API Error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHealth();
  }, []);

  const triggerButtonLoading = () => {
    setButtonLoading(true);
    setTimeout(() => {
      setButtonLoading(false);
      toast.info('Button action completed.');
    }, 1200);
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-teal-deep tracking-tight">
            System Dashboard
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Step 1: Monorepo scaffolding, design system components, and API health check verification.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setActiveTab(activeTab === 'health' ? 'empty-state-demo' : 'health')}
          >
            {activeTab === 'health' ? 'View Empty State Demo' : 'View System Health'}
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
            onClick={fetchHealth}
            disabled={loading}
          >
            Refresh Status
          </Button>
        </div>
      </div>

      {/* Screen States Handling: Loading, Error, Empty, and Success */}
      {activeTab === 'empty-state-demo' ? (
        /* Empty State Screen Representation */
        <Card className="text-center py-12 px-6">
          <div className="w-12 h-12 rounded-xl bg-slate-100 border border-border text-slate-400 mx-auto flex items-center justify-center mb-3">
            <Inbox className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-teal-deep">No Records Found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-5">
            This is an example of an empty state screen. Screens across Smart Society feature structured empty, loading, and error states.
          </p>
          <Button variant="outline" size="sm" onClick={() => setActiveTab('health')}>
            Return to Health Monitor
          </Button>
        </Card>
      ) : loading ? (
        /* Loading State */
        <Card className="p-8 text-center flex flex-col items-center justify-center">
          <div className="w-10 h-10 border-2 border-accent border-t-transparent rounded-full animate-spin mb-4" />
          <p className="text-sm font-medium text-teal-deep">Pinging Express API (/api/health)...</p>
          <p className="text-xs text-slate-400 mt-1">Checking server connectivity and runtime stats</p>
        </Card>
      ) : error ? (
        /* Error State */
        <Card className="border-rose-200 bg-rose-50/30 p-6">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-rose-100 text-rose-700 shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-rose-900">Health Check Connection Failed</h3>
              <p className="text-xs text-rose-700 mt-1">{error}</p>
              <div className="mt-4 flex gap-2">
                <Button variant="danger" size="sm" onClick={fetchHealth}>
                  Retry Connection
                </Button>
              </div>
            </div>
          </div>
        </Card>
      ) : (
        /* Success State */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                API Status
              </span>
              <Badge variant={healthData?.status === 'healthy' ? 'approved' : 'pending'} dot>
                {healthData?.status || 'Online'}
              </Badge>
            </div>
            <div className="mt-4">
              <div className="text-xl font-bold text-teal-deep flex items-center gap-2">
                <Server className="w-5 h-5 text-emerald-600" />
                <span>Express 4.x</span>
              </div>
              <p className="text-xs text-slate-500 mt-1 truncate">
                {healthData?.system || 'Smart Society Management API'}
              </p>
            </div>
          </Card>

          <Card className="p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Database (Neon)
              </span>
              <Badge
                variant={healthData?.database?.connected ? 'approved' : 'denied'}
                dot
              >
                {healthData?.database?.connected ? 'Connected' : 'Offline'}
              </Badge>
            </div>
            <div className="mt-4">
              <div className="text-xl font-bold text-teal-deep flex items-center gap-2">
                <Database className="w-5 h-5 text-accent" />
                <span>PostgreSQL</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {healthData?.database?.connected
                  ? `Ping: ${healthData.database.latencyMs}ms (SSL active)`
                  : healthData?.database?.error || 'Connection failed'}
              </p>
            </div>
          </Card>

          <Card className="p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Server Uptime
              </span>
              <Badge variant="teal">Uptime</Badge>
            </div>
            <div className="mt-4">
              <div className="text-xl font-bold text-teal-deep flex items-center gap-2">
                <Clock className="w-5 h-5 text-accent" />
                <span>{healthData?.uptimeSeconds ?? 0}s</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Env: <span className="font-medium text-teal-deep">{healthData?.environment}</span>
              </p>
            </div>
          </Card>

          <Card className="p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Heartbeat
              </span>
              <Badge variant="default">Verified</Badge>
            </div>
            <div className="mt-4">
              <div className="text-xl font-bold text-teal-deep flex items-center gap-2">
                <Activity className="w-5 h-5 text-teal-deep" />
                <span className="text-sm">
                  {healthData?.timestamp
                    ? new Date(healthData.timestamp).toLocaleTimeString()
                    : 'Just now'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 truncate font-mono">
                {healthData?.timestamp}
              </p>
            </div>
          </Card>
        </div>
      )}

      {/* Reusable UI Components Gallery */}
      <div className="space-y-4 pt-4 border-t border-border">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-accent" />
          <h2 className="text-lg font-bold text-teal-deep">Design System & Component Showcase</h2>
        </div>
        <p className="text-xs text-slate-500">
          Interactive preview of the required reusable primitives: Button, Input, Card, Badge, Modal, and Toast.
        </p>

        {/* 1. Badges & Status Colors */}
        <Card>
          <CardHeader>
            <CardTitle>Status Badges</CardTitle>
            <CardDescription>
              Role & visitor statuses matching the design spec (Green approved, Amber pending, Red denied, Slate exited).
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2.5">
            <Badge variant="approved" dot>Approved</Badge>
            <Badge variant="pending" dot>Pending Approval</Badge>
            <Badge variant="denied" dot>Denied Entry</Badge>
            <Badge variant="exited" dot>Exited Society</Badge>
            <Badge variant="accent">Warm Accent</Badge>
            <Badge variant="teal">Deep Teal</Badge>
            <Badge variant="default">Default</Badge>
          </CardContent>
        </Card>

        {/* 2. Buttons */}
        <Card>
          <CardHeader>
            <CardTitle>Button Primitives</CardTitle>
            <CardDescription>Interactive buttons supporting primary, secondary, outline, ghost, danger, and loading states.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary">Primary Action</Button>
              <Button variant="secondary">Secondary Teal</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Danger</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button
                variant="primary"
                isLoading={buttonLoading}
                onClick={triggerButtonLoading}
              >
                Click to Test Spinner
              </Button>
              <Button variant="outline" size="sm">Small Size</Button>
              <Button variant="secondary" size="lg">Large Size</Button>
              <Button variant="outline" disabled>Disabled State</Button>
            </div>
          </CardContent>
        </Card>

        {/* 3. Inputs */}
        <Card>
          <CardHeader>
            <CardTitle>Input Component</CardTitle>
            <CardDescription>Inputs with labels, icons, error states, and helper texts.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Flat / Unit Number"
              placeholder="e.g. A-402"
              value={sampleInput}
              onChange={(e) => setSampleInput(e.target.value)}
              helperText="Enter your apartment block and flat code"
            />
            <Input
              label="Visitor Phone Number"
              placeholder="+91 98765 43210"
              error={sampleInputError}
              value={sampleInputError ? 'Invalid' : ''}
              onChange={(e) => {
                if (e.target.value.length < 5) {
                  setSampleInputError('Please enter a valid 10-digit number');
                } else {
                  setSampleInputError('');
                }
              }}
              helperText="Trigger an error state by typing or clicking below"
            />
          </CardContent>
          <CardFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setSampleInputError(
                  sampleInputError ? '' : 'Demonstration error: Phone format invalid'
                )
              }
            >
              Toggle Input Error State
            </Button>
          </CardFooter>
        </Card>

        {/* 4. Modal & Toast Interactive Demonstrations */}
        <Card>
          <CardHeader>
            <CardTitle>Modal & Toast Notifications</CardTitle>
            <CardDescription>Dynamic user-interaction components.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setIsModalOpen(true)}>
              Open Modal Dialog
            </Button>
            <Button
              variant="outline"
              onClick={() => toast.success('Pass #4092 approved for visitor Rahul Sharma', 'Visitor Approved')}
            >
              Trigger Success Toast
            </Button>
            <Button
              variant="outline"
              onClick={() => toast.error('QR Pass has expired or is invalid', 'Scan Rejected')}
            >
              Trigger Error Toast
            </Button>
            <Button
              variant="outline"
              onClick={() => toast.warning('Resident not reachable at Flat C-104', 'Walk-in Pending')}
            >
              Trigger Warning Toast
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Test Modal Component */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Visitor Pass Verification"
        description="Verify and review visitor entry permissions."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setIsModalOpen(false);
                toast.success('Visitor entry confirmed');
              }}
            >
              Approve Entry
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-slate-600">
            This modal demonstrates the standard dialog container with backdrop blur, 12px rounded borders, clean header, content, and footer slots.
          </p>
          <div className="p-3 bg-canvas rounded-xl border border-border flex items-center justify-between">
            <span className="text-xs font-medium text-teal-deep">Pass Type: Delivery</span>
            <Badge variant="pending">Pending Guard Scan</Badge>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default HealthPage;
