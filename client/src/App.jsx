import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ToastProvider } from './components/ui/Toast';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { NoticeProvider } from './context/NoticeContext';
import { ComplaintProvider } from './context/ComplaintContext';
import { DeliveryProvider } from './context/DeliveryContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AppShell } from './components/layout/AppShell';

// Pages
import LoginPage from './pages/LoginPage';
import AdminDashboard from './pages/dashboards/AdminDashboard';
import FlatsPage from './pages/admin/FlatsPage';
import PeoplePage from './pages/admin/PeoplePage';
import AdminHistoryPage from './pages/admin/AdminHistoryPage';
import AdminNoticesPage from './pages/admin/AdminNoticesPage';
import AdminComplaintsPage from './pages/admin/AdminComplaintsPage';

import ResidentDashboard from './pages/dashboards/ResidentDashboard';
import InviteVisitorPage from './pages/resident/InviteVisitorPage';
import MyPassesPage from './pages/resident/MyPassesPage';
import DeliveriesPage from './pages/resident/DeliveriesPage';
import ResidentHistoryPage from './pages/resident/ResidentHistoryPage';
import ResidentComplaintsPage from './pages/resident/ResidentComplaintsPage';

import GuardDashboard from './pages/dashboards/GuardDashboard';
import InsideNowPage from './pages/guard/InsideNowPage';
import WalkInPage from './pages/guard/WalkInPage';
import TodayVisitsPage from './pages/guard/TodayVisitsPage';

import NoticeListPage from './pages/notices/NoticeListPage';
import NotFoundPage from './pages/NotFoundPage';
import ComingSoonPage from './pages/ComingSoonPage';
import HealthPage from './pages/HealthPage';

export function App() {
  return (
    <Router>
      <AuthProvider>
        <SocketProvider>
          <ToastProvider>
            <NoticeProvider>
              <ComplaintProvider>
                <DeliveryProvider>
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
                        <AdminHistoryPage />
                      </AppShell>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/notices"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AppShell>
                        <AdminNoticesPage />
                      </AppShell>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/complaints"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AppShell>
                        <AdminComplaintsPage />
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
                        <InviteVisitorPage />
                      </AppShell>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/resident/passes"
                  element={
                    <ProtectedRoute allowedRoles={['resident']}>
                      <AppShell>
                        <MyPassesPage />
                      </AppShell>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/resident/deliveries"
                  element={
                    <ProtectedRoute allowedRoles={['resident']}>
                      <AppShell>
                        <DeliveriesPage />
                      </AppShell>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/resident/history"
                  element={
                    <ProtectedRoute allowedRoles={['resident']}>
                      <AppShell>
                        <ResidentHistoryPage />
                      </AppShell>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/resident/notices"
                  element={
                    <ProtectedRoute allowedRoles={['resident']}>
                      <AppShell>
                        <NoticeListPage />
                      </AppShell>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/resident/complaints"
                  element={
                    <ProtectedRoute allowedRoles={['resident']}>
                      <AppShell>
                        <ResidentComplaintsPage />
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
                        <InsideNowPage />
                      </AppShell>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/guard/walk-in"
                  element={
                    <ProtectedRoute allowedRoles={['guard']}>
                      <AppShell>
                        <WalkInPage />
                      </AppShell>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/guard/today"
                  element={
                    <ProtectedRoute allowedRoles={['guard']}>
                      <AppShell>
                        <TodayVisitsPage />
                      </AppShell>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/guard/notices"
                  element={
                    <ProtectedRoute allowedRoles={['guard']}>
                      <AppShell>
                        <NoticeListPage />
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
                <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </DeliveryProvider>
              </ComplaintProvider>
            </NoticeProvider>
          </ToastProvider>
        </SocketProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
