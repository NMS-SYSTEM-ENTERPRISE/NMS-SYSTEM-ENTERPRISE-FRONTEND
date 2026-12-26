// Views of the list that are not a category of the server
export const FAVORITES = 'favorites';
export const ALL_REPORTS = 'all';

export const REPORT_VIEWS = [
  { id: ALL_REPORTS, label: 'All Reports' },
  { id: FAVORITES, label: 'Favorites' },
];

export const REPORT_KIND_OPTIONS = [
  { value: 'Default', label: 'Default Reports' },
  { value: 'Custom', label: 'Custom Reports' },
];

// By the id of a view, category or report type. The server decides which ones exist
const REPORT_ICONS = {
  [ALL_REPORTS]: 'mdi:file-document-multiple',
  [FAVORITES]: 'mdi:star',
  availability: 'mdi:check-circle',
  'availability-status': 'mdi:chart-bar',
  'availability-flap': 'mdi:chart-timeline',
  performance: 'mdi:speedometer',
  'capacity-planning': 'mdi:chart-box',
  'idle-devices': 'mdi:sleep',
  'underutilized-devices': 'mdi:chart-box',
  forecast: 'mdi:chart-line',
  'cpu-forecast': 'mdi:chart-line',
  alerts: 'mdi:bell-alert',
  'active-alerts': 'mdi:alert-circle',
  'metric-alerts': 'mdi:alert-octagon',
  logs: 'mdi:text-box-multiple',
  'log-events': 'mdi:text-box-multiple',
  inventory: 'mdi:database',
};

export const getReportIcon = (id) => REPORT_ICONS[id] || 'mdi:file-document';

export const EMPTY_REPORT = {
  name: '',
  description: '',
  timeRange: '',
  devices: [],
  groups: [],
  metrics: [],
};
