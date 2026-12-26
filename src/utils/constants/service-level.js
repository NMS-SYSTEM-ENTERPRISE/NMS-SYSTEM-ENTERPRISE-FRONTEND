// Shared by the SLO and SLA screens. The status is decided by the API:
// Ok = target met, Warning = met, but less than 25% of the error budget left, Breached = target missed

export const STATUS_VARIANT = { Ok: 'success', Warning: 'warning', Breached: 'danger' };

export const STATUS_LABEL = { Ok: 'Healthy', Warning: 'Warning', Breached: 'Breached', 'No Data': 'No data' };

export const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  ...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label })),
];

export const PAGE_SIZE_OPTIONS = [50, 100];

export const formatPercent = (value) => (value === null || value === undefined ? 'N/A' : `${value}%`);

/** 'poles_access_switch' -> 'poles access switch' */
export const groupLabel = (group) => (group || '').replace(/_/g, ' ');

/** The groups of a device type, or of all types. types: [{ name, groups: [{ name }] }] */
export const groupsOf = (types, type) => [
  ...new Set(types.filter(({ name }) => !type || name === type).flatMap(({ groups }) => groups.map(({ name }) => name))),
];

/** Choices of a filter, with 'all' first. */
export const buildOptions = (allLabel, values) => [
  { value: '', label: allLabel },
  ...values.map((value) => ({ value, label: groupLabel(value) })),
];

export const getGroupIcon = (group) => {
  const name = (group || '').toLowerCase();
  if (name.includes('ups')) return 'mdi:car-battery';
  if (name.includes('switch') || name === 'network') return 'mdi:switch';
  if (['cctv', 'anpr', 'ptz', 'fixed'].includes(name)) return 'mdi:cctv';
  if (name.includes('server')) return 'mdi:server';
  return 'mdi:server-network';
};
