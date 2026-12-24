import { SEVERITY_OPTIONS } from './severities';

const HOUR = 60 * 60 * 1000;
const RANGE_LENGTH = { last_hour: HOUR, last_24h: 24 * HOUR, last_7d: 7 * 24 * HOUR };

const TIME_RANGE_OPTIONS = [
  { value: 'today', label: 'Today' },
  { value: 'last_hour', label: 'Last Hour' },
  { value: 'last_24h', label: 'Last 24 Hours' },
  { value: 'last_7d', label: 'Last 7 Days' },
  { value: 'all', label: 'All Stored Logs' },
  { value: 'dates', label: 'Choose Dates' },
];

export const LOG_PAGE_SIZES = [25, 50, 100];

/** The most logs the server sends at once. */
export const LOG_EXPORT_PAGE = 1000;

export const DEFAULT_LOG_FILTERS = {
  severity: '',
  source: '',
  timeRange: 'today',
  dateFrom: '',
  dateTo: '',
};

/** ip -> name, for the devices the NMS knows. */
export const sourceNames = (sources) =>
  Object.fromEntries(sources.filter(({ ip, name }) => name && name !== ip).map(({ ip, name }) => [ip, name]));

/** "name (ip)", or the IP alone when the NMS does not know the device. */
export const sourceOptions = (sources) =>
  sources.map(({ ip, name }) => ({ value: ip, label: name && name !== ip ? `${name} (${ip})` : ip }));

export const logFilterFields = (filters, sources) => [
  {
    key: 'severity',
    type: 'select',
    label: 'Severity',
    placeholder: 'All severities',
    options: SEVERITY_OPTIONS,
  },
  {
    key: 'source',
    type: 'select',
    label: 'Source',
    placeholder: 'All devices and servers',
    options: sourceOptions(sources),
  },
  { key: 'timeRange', type: 'select', label: 'Time Range', options: TIME_RANGE_OPTIONS, isClearable: false },
  ...(filters.timeRange === 'dates'
    ? [
      { key: 'dateFrom', type: 'input', inputType: 'date', label: 'From' },
      { key: 'dateTo', type: 'input', inputType: 'date', label: 'To' },
    ]
    : []),
];

const timeLimits = ({ timeRange, dateFrom, dateTo }) => {
  if (timeRange === 'today') return { timestamp_from: new Date(new Date().setHours(0, 0, 0, 0)).toISOString() };
  if (timeRange === 'dates') {
    return {
      timestamp_from: dateFrom ? new Date(`${dateFrom}T00:00:00`).toISOString() : undefined,
      timestamp_to: dateTo ? new Date(`${dateTo}T23:59:59.999`).toISOString() : undefined,
    };
  }
  const length = RANGE_LENGTH[timeRange];
  return length ? { timestamp_from: new Date(Date.now() - length).toISOString() } : {};
};

/** The filters of the screen as parameters of the API; an unused one is left out. */
export const logFilterParams = (filters, searchQuery, view) => ({
  search: searchQuery.trim() || undefined,
  severity: filters.severity || undefined,
  source_ip: filters.source || undefined,
  kind: view === 'all' ? undefined : view,
  ...timeLimits(filters),
});

/** The filters in use, for the bar above the logs: [{ key, label }]. */
export const activeLogFilters = (filters, searchQuery, sources) => {
  const active = logFilterFields(filters, sources)
    .filter(({ key }) => filters[key] !== DEFAULT_LOG_FILTERS[key])
    .map(({ key, label, options }) => ({
      key,
      label: `${label}: ${options?.find(({ value }) => value === filters[key])?.label || filters[key]}`,
    }));
  if (searchQuery.trim()) active.unshift({ key: 'search', label: `Search: ${searchQuery.trim()}` });
  return active;
};

export const hasLogFilters = (filters) =>
  Object.keys(DEFAULT_LOG_FILTERS).some((key) => filters[key] !== DEFAULT_LOG_FILTERS[key]);
