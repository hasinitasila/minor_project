import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ToastProvider } from './components/ui/Toast';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AppShell } from './components/layout/AppShell';

// Pages
import LoginPage from './pages/LoginPage';
import AdminDashboard from './pages/dashboards/AdminDashboard';
import FlatsPage from './pages/admin/FlatsPage';
import PeoplePage from './pages/admin/PeoplePage';
import ResidentDashboard from './pages/dashboards/ResidentDashboard';
import GuardDashboard from './pages/dashboards/GuardDashboard';
import ComingSoonPage from './pages/ComingSoonPage';
import HealthPage from './pages/HealthPage';

export function App() {
  return (
    <Router>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            {/* Public Login Route */}
            <Route path="/login" element={<LoginPage />} />

            {/* Root Route: Redirects based on user's role */}
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Navigate to="/login" replace />
                </ProtectedRoute>
              }
            />

            {/* Admin Protected Routes */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AppShell>
                    <AdminDashboard />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/flats"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AppShell>
                    <FlatsPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/people"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AppShell>
                    <PeoplePage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/history"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AppShell>
                    <ComingSoonPage
                      title="Society Visit History"
                      description="Complete audit log of all pre-approved and walk-in visitor activities."
                    />
                  </AppShell>
                </ProtectedRoute>
              }
            />

            {/* Resident Protected Routes */}
            <Route
              path="/resident"
              element={
                <ProtectedRoute allowedRoles={['resident']}>
                  <AppShell>
                    <ResidentDashboard />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/resident/invite"
              element={
                <ProtectedRoute allowedRoles={['resident']}>
                  <AppShell>
                    <ComingSoonPage
                      title="Invite Visitor"
                      description="Generate single-use or duration-based QR passes for guests and delivery agents."
                    />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/resident/passes"
              element={
                <ProtectedRoute allowedRoles={['resident']}>
                  <AppShell>
                    <ComingSoonPage
                      title="My Passes"
                      description="Review active, used, and expired visitor passes issued for your flat."
                    />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/resident/history"
              element={
                <ProtectedRoute allowedRoles={['resident']}>
                  <AppShell>
                    <ComingSoonPage
                      title="Flat Entry History"
                      description="Past visitor records, entry times, and exit times for your flat."
                    />
                  </AppShell>
                </ProtectedRoute>
              }
            />

            {/* Guard Protected Routes */}
            <Route
              path="/guard"
              element={
                <ProtectedRoute allowedRoles={['guard']}>
                  <AppShell>
                    <GuardDashboard />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guard/inside"
              element={
                <ProtectedRoute allowedRoles={['guard']}>
                  <AppShell>
                    <ComingSoonPage
                      title="Visitors Inside Now"
                      description="Real-time roster of visitors currently on premises awaiting departure checkout."
                    />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guard/walk-in"
              element={
                <ProtectedRoute allowedRoles={['guard']}>
                  <AppShell>
                    <ComingSoonPage
                      title="Register Walk-in"
                      description="Log unannounced visitors and send real-time approval requests to residents."
                    />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guard/today"
              element={
                <ProtectedRoute allowedRoles={['guard']}>
                  <AppShell>
                    <ComingSoonPage
                      title="Today's Gate Log"
                      description="Daily chronological summary of entries, exits, and denied attempts."
                    />
                  </AppShell>
                </ProtectedRoute>
              }
            />

            {/* System Health Monitor */}
            <Route
              path="/health"
              element={
                <AppShell>
                  <HealthPage />
                </AppShell>
              }
            />

            {/* Catch-all fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
