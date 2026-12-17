'use client';

import { createContext, useEffect, useMemo, useRef, useState } from 'react';
import { getMainDashboard, mapDashboardResponse } from '@/networking/dashboard/dashboard-apis';

export const DashboardContext = createContext(null);

const REFRESH_MS = 60000;

export const DashboardProvider = ({ children }) => {
  // null until the first response; afterwards always the last good response
  const [dashboardData, setDashboardData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const inFlight = useRef(false);

  useEffect(() => {
    let active = true;

    // Only the first load shows the skeleton. Later refreshes swap the data in place
    // when the new response arrives; a failed refresh keeps what is on screen.
    const fetchDashboard = async () => {
      if (inFlight.current) return;
      inFlight.current = true;
      try {
        const response = await getMainDashboard();
        if (!active) return;
        setDashboardData(mapDashboardResponse(response));
        setError(null);
      } catch (err) {
        if (!active) return;
        console.error('Failed to fetch dashboard data:', err);
        setError(err);
      } finally {
        inFlight.current = false;
        if (active) setIsLoading(false);
      }
    };

    fetchDashboard();
    const interval = setInterval(fetchDashboard, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const value = useMemo(
    () => ({
      ...(dashboardData || {}),
      isLoading,
      error,
    }),
    [dashboardData, isLoading, error]
  );

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
};
