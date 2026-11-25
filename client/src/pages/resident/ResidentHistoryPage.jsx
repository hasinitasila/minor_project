import React, { useEffect } from 'react';
import { VisitHistory } from '../../components/history/VisitHistory';

export const ResidentHistoryPage = () => {
  useEffect(() => {
    document.title = 'Flat Entry History — SmartSociety';
  }, []);

  return (
    <VisitHistory
      title="Flat Entry History"
      description="Historical log of all visitor entries, exits, and walk-in requests for your flat."
      hideDateFilter={false}
    />
  );
};

export default ResidentHistoryPage;
