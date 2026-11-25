import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Loader2 } from 'lucide-react';

const roleHomeRoutes = {
  admin: '/admin',
  resident: '/resident',
  guard: '/guard',
};

export const getRoleHome = (role) => roleHomeRoutes[role] || '/login';

export const ProtectedRoute = ({ allowedRoles, children }) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-canvas text-teal-deep">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-accent" />
          <span className="text-sm font-medium text-slate-600">Loading session...</span>
        </div>
      </div>
    );
  }

  // Not authenticated -> redirect to /login
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // If visiting root '/', redirect directly to the user's role home
  if (location.pathname === '/') {
    return <Navigate to={getRoleHome(user.role)} replace />;
  }

  // If specific roles are required and current user is not in allowedRoles, redirect to their own home
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getRoleHome(user.role)} replace />;
  }

  return children;
};

export default ProtectedRoute;
