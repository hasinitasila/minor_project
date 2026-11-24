import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ToastProvider } from './components/ui/Toast';
import { AppShell } from './components/layout/AppShell';
import { HealthPage } from './pages/HealthPage';

export function App() {
  return (
    <Router>
      <ToastProvider>
        <AppShell>
          <Routes>
            <Route path="/" element={<HealthPage />} />
            {/* Fallback route to home */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </ToastProvider>
    </Router>
  );
}

export default App;
