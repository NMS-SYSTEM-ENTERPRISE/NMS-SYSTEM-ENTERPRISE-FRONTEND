import { getIconDataUri } from '@/utils/network-topology/utils';

// Formatting shared by the Path Analysis views. A value that was not measured is shown as "—".

export const STATUS = {
  UP: { label: 'Up', color: 'var(--color-success)' },
  DOWN: { label: 'Down', color: 'var(--color-danger)' },
  UNKNOWN: { label: 'Unknown', color: 'var(--color-text-muted)' },
};
export const statusOf = (status) => STATUS[(status || '').toUpperCase()] || STATUS.UNKNOWN;

// Whole milliseconds are stored: 0 means the ping took less than 1 ms
export const formatLatency = (ms) => {
  if (ms == null) return '—';
  return ms < 1 ? '< 1 ms' : `${Math.round(ms)} ms`;
};

export const formatPercent = (value) =>
  value == null ? '—' : `${value > 0 && value < 0.1 ? '< 0.1' : +Number(value).toFixed(1)}%`;

export const formatBps = (bps) => {
  if (bps == null) return '—';
  const units = ['bps', 'Kbps', 'Mbps', 'Gbps', 'Tbps'];
  let value = bps;
  let i = 0;
  while (value >= 1000 && i < units.length - 1) {
    value /= 1000;
    i += 1;
  }
  return `${value >= 100 || i === 0 ? Math.round(value) : +value.toFixed(1)} ${units[i]}`;
};

export const formatTime = (value) =>
  value ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';

// Red / orange text for values that need attention
export const levelColor = (value, warning, critical) => {
  if (value == null || value < warning) return undefined;
  return value >= critical ? 'var(--color-danger)' : 'var(--color-chart-orange)';
};

export const uniqueSorted = (values) =>
  [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));

// Status in the words of the shared device icons, which are coloured by status
const ICON_STATUS = { UP: 'online', DOWN: 'offline' };

/** Picture of a device type (switch, camera, server, ...), coloured by its status. */
export const deviceIcon = (type, status) => getIconDataUri(type, ICON_STATUS[status]);
