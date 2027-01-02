'use client';

import { useEffect, useState } from 'react';
import { useDateRange } from '@/contexts/date-range';
import { getDeviceHistory } from '@/networking/network-monitoring/network-monitoring-apis';
import { HISTORY_HOURS } from '@/utils/network-monitoring/history-chart';

const NO_HISTORY = { deviceIp: null, history: [], range: null, error: '' };

/**
 * The history of a device in the date range of the top bar, or of the last HISTORY_HOURS without one.
 * It is loaded again whenever the device has a new poll.
 * range: { start, end } in ms of the loaded history, null for the last HISTORY_HOURS
 * periodText: the same for titles; error: why the history could not be loaded
 */
export const useDeviceHistory = (data) => {
  const { startTime, endTime, timeParams } = useDateRange();
  const [result, setResult] = useState(NO_HISTORY);
  const deviceIp = data?.device_ip;

  useEffect(() => {
    if (!deviceIp) return undefined;
    let isCurrent = true;
    const range = startTime ? { start: Date.parse(startTime), end: Math.min(Date.parse(endTime), Date.now()) } : null;
    getDeviceHistory(deviceIp, range ? timeParams : { hours: HISTORY_HOURS })
      .then((history) => isCurrent && setResult({ deviceIp, history: history || [], range, error: '' }))
      .catch((error) => {
        console.error(error);
        if (!isCurrent) return;
        const message = error?.detail;
        // Without a range the history of this device on the screen stays
        setResult((previous) =>
          !range && !previous.range && previous.deviceIp === deviceIp && previous.history.length
            ? previous
            : { deviceIp, history: [], range, error: typeof message === 'string' ? message : 'The history could not be loaded' }
        );
      });
    return () => {
      isCurrent = false;
    };
  }, [deviceIp, data?.last_polled_at, startTime, endTime, timeParams]);

  // The history of another device is not shown while this one loads
  const { history, range, error } = result.deviceIp === deviceIp ? result : NO_HISTORY;
  return { history, range, error, periodText: range ? 'selected period' : `last ${HISTORY_HOURS} h` };
};
