'use client';

import { createContext, useEffect, useMemo, useState } from 'react';
import { useDateRange } from '@/contexts/date-range';
import { getMainDashboard, mapDashboardResponse } from '@/networking/dashboard/dashboard-apis';

export const DashboardContext = createContext(null);

const REFRESH_MS = 60000;

export const DashboardProvider = ({ children }) => {
  const { hasDateRange, timeParams, endTime } = useDateRange();
  // null until the first response of the period; afterwards always the last good response
  const [dashboardData, setDashboardData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    setDashboardData(null);
    setIsLoading(true);
    setError(null);

    // Only the first load shows the skeleton. Later refreshes swap the data in place
    // when the new response arrives; a failed refresh keeps what is on screen.
    const fetchDashboard = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const response = await getMainDashboard(hasDateRange ? timeParams : undefined);
        if (!active) return;
        setDashboardData(mapDashboardResponse(response));
        setError(null);
      } catch (err) {
        if (!active) return;
        console.error('Failed to fetch dashboard data:', err);
        setError(err);
      } finally {
        inFlight = false;
        if (active) setIsLoading(false);
      }
    };

    fetchDashboard();
    // The figures of a finished period do not change any more
    const isFinished = hasDateRange && new Date(endTime) < new Date();
    const interval = isFinished ? null : setInterval(fetchDashboard, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [hasDateRange, timeParams, endTime]);

  const value = useMemo(
    () => ({
      ...(dashboardData || {}),
      isLoading,
      error,
      statusTime: hasDateRange && new Date(endTime) < new Date() ? endTime : null,
    }),
    [dashboardData, isLoading, error, hasDateRange, endTime]
  );

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
};
