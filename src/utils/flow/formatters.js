// Units, colours and icons of the Traffic Flow screen
import { getDeviceIconUri, getSvgDataUri } from '@/utils/network-topology/utils';
import { formatShortDayTime, formatTime } from '@/utils/time';

const COLORS = ['#06b6d4', '#10b981', '#eab308', '#f97316', '#a855f7', '#3b82f6', '#f43f5e', '#14b8a6'];
const OTHER_COLOR = '#64748b';

export const SOURCE_COLOR = '#22d3ee';
export const SERVICE_COLOR = '#c084fc';
export const DESTINATION_COLOR = '#f43f5e';

export const addColors = (items) =>
  items.map((item, i) => ({ ...item, color: item.name === 'Other' ? OTHER_COLOR : COLORS[i % COLORS.length] }));

export const formatBytes = (bytes) => {
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let value = bytes || 0;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${unit && value < 100 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
};

/** Shares that round to 0 are small, not nothing. */
export const formatPercent = (percent) => (percent > 0 ? `${percent}%` : '< 0.1%');

const DAY_MINUTES = 24 * 60;

/** The time of a chart point; with the day when the chart is longer than one day. */
export const formatChartTime = (time, windowMinutes) =>
  (windowMinutes > DAY_MINUTES ? formatShortDayTime(time) : formatTime(time));

export const formatNumber = (value) => (value || 0).toLocaleString();

/** The name of a device or from the DNS, when it says more than the address. */
export const getDeviceName = (ip, name) => (name && name !== ip ? name : null);

/** For tooltips, where the name can be cut off. */
export const getFullName = (ip, name) => (getDeviceName(ip, name) ? `${name} (${ip})` : ip);

const MAX_MAP_NAME = 32;

/** For the map, which cannot cut off a long name itself: the name with the address below it, or only the address. */
export const getMapLabel = (ip, name) => {
  const text = getDeviceName(ip, name);
  if (!text) return ip;
  return `${text.length > MAX_MAP_NAME ? `${text.slice(0, MAX_MAP_NAME)}…` : text}\n${ip}`;
};

export const getNodeIcon = (type) => {
  const kind = (type || '').toLowerCase();
  if (!kind) return 'mdi:desktop-classic';
  if (kind.includes('switch') || kind.includes('network')) return 'mdi:switch';
  if (kind.includes('cctv') || kind.includes('camera')) return 'mdi:cctv';
  if (kind.includes('ups')) return 'mdi:battery-charging';
  return 'mdi:server-network';
};

// Icons for the map, which needs pictures. Part of the app: a server without internet shows them too
const createIconUri = (path, color) =>
  getSvgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${color}"><path d="${path}"/></svg>`);
const COMPUTER_PATH = 'M21 2H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h7v2H8v2h8v-2h-2v-2h7c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H3V4h18v12z';
const APPLICATION_PATH = 'M4 8h4V4H4v4zm6 12h4v-4h-4v4zm-6 0h4v-4H4v4zm0-6h4v-4H4v4zm6 0h4v-4h-4v4zm6-10v4h4V4h-4zm-6 4h4V4h-4v4zm6 6h4v-4h-4v4zm0 6h4v-4h-4v4z';

export const getNodePicture = (type, color) => (type ? getDeviceIconUri(type, color) : createIconUri(COMPUTER_PATH, color));
export const SERVICE_PICTURE = createIconUri(APPLICATION_PATH, SERVICE_COLOR);
