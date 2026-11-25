import React from 'react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Sparkles, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const ComingSoonPage = ({ title = 'Feature In Progress', description = 'This module is scheduled for development in subsequent steps.' }) => {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-teal-deep tracking-tight">{title}</h1>
        <p className="text-xs text-slate-500 mt-1">{description}</p>
      </div>

      <Card className="p-12 text-center flex flex-col items-center justify-center">
        <div className="w-12 h-12 rounded-xl bg-orange-50 border border-orange-200 text-accent flex items-center justify-center mb-4">
          <Sparkles className="w-6 h-6" />
        </div>
        <h3 className="text-base font-semibold text-teal-deep">Coming Soon</h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-6 leading-relaxed">
          The foundation, database tables, and access control for this section are in place. Full interactive features will be activated in upcoming steps.
        </p>
        <Button variant="outline" size="sm" leftIcon={<ArrowLeft className="w-4 h-4" />} onClick={() => navigate(-1)}>
          Go Back
        </Button>
      </Card>
    </div>
  );
};

export default ComingSoonPage;
