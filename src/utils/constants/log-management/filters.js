export const LOG_SEVERITY_FILTER_OPTIONS = [
  { value: '', label: 'All Levels' },
  { value: 'Critical', label: 'Critical' },
  { value: 'Error', label: 'Error' },
  { value: 'Warning', label: 'Warning' },
  { value: 'Info', label: 'Informational' },
];

export const LOG_TIME_RANGE_OPTIONS = [
  { value: 'today', label: 'Today' },
  { value: 'last_hour', label: 'Last Hour' },
  { value: 'last_24h', label: 'Last 24 Hours' },
  { value: 'last_7d', label: 'Last 7 Days' },
  { value: 'all', label: 'All Stored Logs' },
];

const HOUR = 60 * 60 * 1000;
const RANGE_LENGTH = { last_hour: HOUR, last_24h: 24 * HOUR, last_7d: 7 * 24 * HOUR };

/** Start of the chosen time range (ISO, UTC); undefined = no limit. */
export const getLogTimeStart = (range) => {
  if (range === 'today') return new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
  const length = RANGE_LENGTH[range];
  return length ? new Date(Date.now() - length).toISOString() : undefined;
};

/** Rows loaded at first and with each "Load more", and the most the API returns. */
export const LOG_PAGE_SIZE = 100;
export const LOG_MAX_ROWS = 1000;

export const DEFAULT_LOG_FILTERS = {
  counter: 'message',
  aggregation: 'Count',
  sourceFilter: 'Everywhere',
  source: '',
  resultBy: '',
  groupMatching: 'All',
  includeExclude: 'include',
  groupMatchingFilter: '',
  criteriaCounter: '',
  operator: '',
  value: '',
  timeRange: 'today',
  severity: '',
  eventType: '',
  eventCategory: '',
};

export const LOG_FILTER_SIDEBAR_CONFIG = [
  {
    key: 'severity',
    type: 'select',
    label: 'Severity',
    options: LOG_SEVERITY_FILTER_OPTIONS,
  },
  {
    key: 'timeRange',
    type: 'select',
    label: 'Time Range',
    options: LOG_TIME_RANGE_OPTIONS,
  },
];
