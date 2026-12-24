export const ALERT_SEVERITY_SUFFIX = {
  down: 'Down',
  critical: 'Critical',
  major: 'Major',
  warning: 'Warning',
  info: 'Cleared',
};

export const getAlertSeverityClassSuffix = (severity) =>
  ALERT_SEVERITY_SUFFIX[severity] || 'Warning';

/** Severities of open alerts. id null: all of them. */
export const ALERT_SEVERITY_TABS = [
  { id: null, label: 'All' },
  { id: 'down', label: 'Down' },
  { id: 'critical', label: 'Critical' },
  { id: 'major', label: 'Major' },
  { id: 'warning', label: 'Warning' },
];

export const ALERT_STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'cleared', label: 'Cleared' },
  { value: 'all', label: 'Active and cleared' },
];
