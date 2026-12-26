'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { dayEnd, dayKey, dayStart } from '@/utils/time';

const DateRangeContext = createContext(null);

const WHOLE_DAYS = { startTime: '00:00', endTime: '23:59' };

/**
 * The date range chosen in the top bar. It stays while the user moves between the screens;
 * without one, every screen shows its normal live data.
 * dateRange: { from, to, startTime, endTime } as '2026-12-24' and '14:30', or null
 */
export const DateRangeProvider = ({ children }) => {
  const [dateRange, setDateRange] = useState(null);
  const [screenCount, setScreenCount] = useState(0); // the mounted parts that follow the range

  const value = useMemo(
    () => ({ dateRange, setDateRange, setScreenCount, isDateRangeUsed: screenCount > 0 }),
    [dateRange, screenCount]
  );

  return <DateRangeContext.Provider value={value}>{children}</DateRangeContext.Provider>;
};

export const useDateRangeContext = () => {
  const context = useContext(DateRangeContext);
  if (!context) throw new Error('useDateRange must be used within DateRangeProvider');
  return context;
};

/**
 * For a screen that follows the top bar. The top bar shows its date button while such a screen is open.
 * startTime, endTime: the range for the API (ISO), undefined without a range
 * timeParams: the same as { start_time, end_time }, or {} without a range; the object only changes with the range
 * setDays(from, to): for the From and To boxes of a screen, so that they always agree with the top bar.
 *   The chosen times stay when they still give a period that has started; otherwise whole days
 */
export const useDateRange = ({ enabled = true } = {}) => {
  const { dateRange, setDateRange, setScreenCount } = useDateRangeContext();

  useEffect(() => {
    if (!enabled) return undefined;
    setScreenCount((count) => count + 1);
    return () => setScreenCount((count) => count - 1);
  }, [enabled, setScreenCount]);

  return useMemo(() => {
    const active = enabled ? dateRange : null;
    const startTime = active ? dayStart(active.from, active.startTime) : undefined;
    const endTime = active ? dayEnd(active.to, active.endTime) : undefined;
    return {
      hasDateRange: Boolean(active),
      from: active?.from || '',
      to: active?.to || '',
      startTime,
      endTime,
      timeParams: active ? { start_time: startTime, end_time: endTime } : {},
      clearDateRange: () => setDateRange(null),
      setDays: (from, to) => {
        if (!from && !to) return setDateRange(null);
        const today = dayKey(Date.now());
        const first = from || to;
        const last = to || (first > today ? first : today);
        const [start, end] = first <= last ? [first, last] : [last, first];
        const { startTime: fromTime, endTime: toTime } = dateRange || WHOLE_DAYS;
        const periodStart = dayStart(start, fromTime);
        const isValid = periodStart < dayEnd(end, toTime) && periodStart < new Date().toISOString();
        const times = isValid ? { startTime: fromTime, endTime: toTime } : WHOLE_DAYS;
        return setDateRange({ from: start, to: end, ...times });
      },
    };
  }, [enabled, dateRange, setDateRange]);
};
