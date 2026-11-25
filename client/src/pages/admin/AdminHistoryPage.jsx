import React, { useEffect } from 'react';
import { VisitHistory } from '../../components/history/VisitHistory';

export const AdminHistoryPage = () => {
  useEffect(() => {
    document.title = 'Society Visit History — SmartSociety';
  }, []);

  return (
    <VisitHistory
      title="Society Visit History"
      description="Comprehensive society-wide audit log of all pre-approved and walk-in entries, exits, and gate decisions."
    />
  );
};

export default AdminHistoryPage;
