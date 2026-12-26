/** Units, words and colours of the Virtualization screens. */

export const REFRESH_MS = 60000; // the data is read from the vCenter every minute

const BYTES = { step: 1024, names: ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] }; // as in vSphere: 1 GB = 1024 MB
const MHZ = { step: 1000, names: ['MHz', 'GHz', 'THz'] };
export const UNITS = {
  bytes: BYTES,
  mhz: MHZ,
  speed: { ...BYTES, names: BYTES.names.map((name) => `${name}/s`) },
};

/** The unit for a chart axis: { size, name }, so the axis gets round numbers (200 GB, not 186.26 GB). */
export const getAxisUnit = (max, { step, names }) => {
  let i = 0;
  while (max >= step ** (i + 1) && i < names.length - 1) i += 1;
  return { size: step ** i, name: names[i] };
};

const formatScaled = (value, { step, names }, digits) => {
  let n = value;
  let unit = 0;
  while (Math.abs(n) >= step && unit < names.length - 1) {
    n /= step;
    unit += 1;
  }
  return `${unit ? Number(n.toFixed(digits ?? (n < 10 ? 1 : 0))) : Math.round(n)} ${names[unit]}`;
};

export const formatBytes = (bytes, digits = 2) =>
  bytes == null ? '—' : formatScaled(bytes, BYTES, digits);
export const formatSpeed = (bps) => (bps == null ? '—' : `${formatBytes(bps, 1)}/s`);
/** For narrow places: 1.4 MB/s, but 37 MB/s */
export const formatSpeedShort = (bps) => (bps == null ? '—' : formatScaled(bps, UNITS.speed));
export const formatMhz = (mhz) => (mhz == null ? '—' : formatScaled(mhz, MHZ, 2));

/** 0-100, or null when it cannot be calculated */
export const calculatePercent = (part, total) => (part == null || !total ? null : (part / total) * 100);
export const formatPercent = (percent) => (percent == null ? '—' : `${Math.round(percent)}%`);

export const formatCount = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const formatUptime = (bootTime) => {
  if (!bootTime) return '—';
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(bootTime).getTime()) / 60000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60) % 24;
  return days ? `${formatCount(days, 'day')} ${hours} h` : `${hours} h ${minutes % 60} min`;
};

export const formatYesNo = (value) => (value == null ? '—' : value ? 'Yes' : 'No');

/* Word and tone (see StatusBadge) of the values the vCenter sends */
export const HEALTH = {
  ok: { label: 'Normal', tone: 'ok' },
  warning: { label: 'Warning', tone: 'medium' },
  critical: { label: 'Critical', tone: 'critical' },
  unknown: { label: 'Unknown', tone: 'neutral' },
};
export const POWER = {
  poweredOn: { label: 'Powered on', tone: 'ok', icon: 'lucide:power' },
  poweredOff: { label: 'Powered off', tone: 'neutral', icon: 'lucide:power-off' },
  suspended: { label: 'Suspended', tone: 'medium', icon: 'lucide:pause' },
  standBy: { label: 'Stand-by', tone: 'neutral', icon: 'lucide:pause' },
};
export const CONNECTION = {
  connected: { label: 'Connected', tone: 'ok' },
  disconnected: { label: 'Disconnected', tone: 'critical' },
  notResponding: { label: 'Not responding', tone: 'critical' },
};
export const SEVERITY = {
  info: { label: 'Info', tone: 'info' },
  warning: { label: 'Warning', tone: 'medium' },
  error: { label: 'Error', tone: 'critical' },
};
export const VCENTER_STATUS = {
  connected: { label: 'Connected', tone: 'ok' },
  pending: { label: 'Not read yet', tone: 'neutral' },
  login_failed: { label: 'Login refused', tone: 'critical' },
  error: { label: 'Not reachable', tone: 'critical' },
};
export const JOB_STATE = {
  running: { label: 'Being created', tone: 'active' },
  done: { label: 'Created', tone: 'ok' },
  failed: { label: 'Failed', tone: 'critical' },
  unknown: { label: 'Not known', tone: 'neutral' },
};
export const TOOLS_VERSION = {
  current: 'current version',
  old: 'update available',
  unmanaged: 'managed by the guest system',
  not_installed: 'not installed',
};
export const formatToolsStatus = (vm) => {
  if (!vm.tools_status && !vm.tools_version) return '—';
  if (vm.tools_version === 'not_installed') return 'Not installed';
  const state = vm.tools_status === 'running' ? 'Running' : 'Not running';
  return TOOLS_VERSION[vm.tools_version] ? `${state}, ${TOOLS_VERSION[vm.tools_version]}` : state;
};
