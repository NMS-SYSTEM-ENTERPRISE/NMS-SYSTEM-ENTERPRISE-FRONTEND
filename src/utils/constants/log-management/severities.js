// The severities of the server, the worst first. One colour each, in the table and in the charts
export const LOG_SEVERITIES = [
  { value: 'emergency', label: 'Emergency', color: '#f43f5e', icon: 'mdi:alert-decagram' },
  { value: 'alert', label: 'Alert', color: '#f43f5e', icon: 'mdi:alert-decagram' },
  { value: 'critical', label: 'Critical', color: '#f43f5e', icon: 'mdi:alert-decagram' },
  { value: 'error', label: 'Error', color: '#f97316', icon: 'mdi:alert-circle' },
  { value: 'warning', label: 'Warning', color: '#eab308', icon: 'mdi:alert-outline' },
  { value: 'notice', label: 'Notice', color: '#10b981', icon: 'mdi:information-outline' },
  { value: 'info', label: 'Informational', color: '#3b82f6', icon: 'mdi:information-outline' },
  { value: 'debug', label: 'Debug', color: '#6b7280', icon: 'mdi:information-outline' },
];

const SEVERITY_COLORS = Object.fromEntries(LOG_SEVERITIES.map(({ value, color }) => [value, color]));

export const getSeverityColor = (severity) => SEVERITY_COLORS[severity] || SEVERITY_COLORS.debug;

/** CSS variable for the severity badge. */
export const getSeverityStyle = (severity) => ({ '--severity-color': getSeverityColor(severity) });

export const ALL_LOGS_COLOR = '#06b6d4';
export const SOURCES_COLOR = '#c084fc';

const SEVERITY_ICONS = Object.fromEntries(LOG_SEVERITIES.map(({ value, icon }) => [value, icon]));

export const getSeverityIcon = (severity) => SEVERITY_ICONS[severity] || SEVERITY_ICONS.debug;

export const SEVERITY_OPTIONS = LOG_SEVERITIES.map(({ value, label }) => ({ value, label }));
