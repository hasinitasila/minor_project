import React, { useEffect } from 'react';
import { VisitHistory } from '../../components/history/VisitHistory';

export const TodayVisitsPage = () => {
  useEffect(() => {
    document.title = "Today's Gate Log — SmartSociety";
  }, []);

  return (
    <VisitHistory
      title="Today's Gate Log"
      description="Chronological log of today's gate entries, exits, active visitors, and walk-in requests."
      hideDateFilter={true}
    />
  );
};

export default TodayVisitsPage;
