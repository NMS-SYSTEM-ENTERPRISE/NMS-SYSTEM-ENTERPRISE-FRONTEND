import { dayKey, dayStart, formatDayTime } from '@/utils/time';

export const DEFAULT_SLA_FILTERS = {
  device_group: '',
  device_type: '',
  status: '',
  quick_select: 'Last 24 Hours',
  start_date: '', // the custom dates are kept in the date range of the top bar
  end_date: '',
  start_time: '00:00',
  end_time: '23:59',
};

export const CUSTOM_PERIOD = 'custom';

export const PERIOD_OPTIONS = [
  ...['Last 24 Hours', 'Today', 'Yesterday', 'Last 7 Days', 'Last 30 Days', 'This Month', 'Last Month'].map((value) => ({
    value,
    label: value,
  })),
  { value: CUSTOM_PERIOD, label: 'Custom dates' },
];

/** '24/12/2026, 09:00 - 25/12/2026, 17:00'. A period to midnight ends at 23:59 of its last day. */
export const formatSlaPeriod = ({ window_start, window_end }) => {
  const end = new Date(window_end);
  const isMidnight = dayStart(dayKey(end)) === end.toISOString();
  return `${formatDayTime(window_start)} - ${formatDayTime(isMidnight ? end - 1 : end)}`;
};

export const SLA_TABLE_COLUMNS = [
  { key: 'device', label: 'Device', width: '20%' },
  { key: 'status', label: 'Status', width: '11%' },
  { key: 'availability', label: 'Availability', width: '23%' },
  { key: 'target', label: 'Target', width: '9%' },
  { key: 'online', label: 'Online', width: '10%' },
  { key: 'offline', label: 'Total Downtime', width: '12%' },
  { key: 'outage', label: 'Longest Single Outage', width: '15%' },
];
