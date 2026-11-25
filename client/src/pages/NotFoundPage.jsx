import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { ShieldAlert, Home, ArrowLeft } from 'lucide-react';

export const NotFoundPage = () => {
  useEffect(() => {
    document.title = 'Page Not Found — SmartSociety';
  }, []);

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 text-accent border border-amber-200 flex items-center justify-center mx-auto shadow-subtle">
          <ShieldAlert className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <span className="text-xs font-bold text-accent tracking-widest uppercase">
            Error 404
          </span>
          <h1 className="text-2xl font-bold text-teal-deep">Page Not Found</h1>
          <p className="text-xs text-slate-500 max-w-xs mx-auto">
            The page you are looking for doesn't exist, has been relocated, or is outside your current access permissions.
          </p>
        </div>

        <div className="flex items-center justify-center gap-3">
          <Link to="/">
            <Button variant="primary" className="text-xs font-bold shadow-subtle">
              <Home className="w-4 h-4 mr-1.5" />
              Return to Home
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default NotFoundPage;
