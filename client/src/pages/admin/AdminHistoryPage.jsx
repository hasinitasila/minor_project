import React, { useEffect } from 'react';
import { VisitHistory } from '../../components/history/VisitHistory';

export const AdminHistoryPage = () => {
  useEffect(() => {
    document.title = 'Society Visit History — SocietyHub';
  }, []);

  return (
    <VisitHistory
      title="Society Visit History"
      description="Complete log of all entries, exits, and gate approvals."
    />
  );
};

export default AdminHistoryPage;
