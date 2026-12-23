export const SLO_TYPE_ICON = { Availability: 'ph:globe-bold', Performance: 'ph:gauge-bold' };

export const SLO_TYPE_OPTIONS = [
  { value: '', label: 'All objectives' },
  { value: 'Availability', label: 'Availability' },
  { value: 'Performance', label: 'Performance' },
];

export const DEFAULT_SLO_FILTERS = { deviceType: '', deviceGroup: '', status: '', sloType: '' };

export const SLO_TABLE_COLUMNS = [
  { key: 'definition', label: 'Definition' },
  { key: 'status', label: 'Status' },
  { key: 'objective', label: 'Objective' },
  { key: 'actual', label: 'Actual' },
  { key: 'errorBudget', label: 'Error Budget' },
  { key: 'actions', label: '', align: 'right' },
];

export const SLO_DETAIL_SECTIONS = {
  overview: { title: 'SLO Details & Trend', icon: 'ph:info-bold' },
  metrics: { title: 'Achievement & Error Budget', icon: 'ph:gauge-bold' },
  monitors: { title: 'Devices', icon: 'ph:desktop-bold' },
  history: { title: 'Last Weeks', icon: 'ph:clock-counter-clockwise-bold' },
};
