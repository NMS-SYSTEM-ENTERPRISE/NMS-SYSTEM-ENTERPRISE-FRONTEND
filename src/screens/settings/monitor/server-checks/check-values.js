export const KIND_LABELS = {
  process: 'Process',
  service: 'Service',
  file: 'File',
  directory: 'Directory',
};

export const CHECK_BADGES = {
  waiting: { variant: 'info', label: 'Waiting' },
  ok: { variant: 'success', label: 'OK' },
  failed: { variant: 'danger', label: 'Failed' },
  unreadable: { variant: 'warning', label: 'Not readable' },
};

/** The limits of each kind, with the same borders as on the server */
export const LIMIT_FIELDS = {
  process: [
    { key: 'min_count', label: 'At least running', max: 1000, isRequired: true },
  ],
  service: [],
  file: [
    { key: 'max_size_mb', label: 'Largest size in MB', max: 10000000 },
    { key: 'max_age_minutes', label: 'Must change every … minutes', min: 2, max: 525600 },
  ],
  directory: [
    { key: 'max_entries', label: 'Most files and directories in it', max: 10000 },
    { key: 'max_age_minutes', label: 'Must change every … minutes', min: 2, max: 525600 },
  ],
};

/** check: a row of the list, or the values of the form. Only what its kind can have is sent */
export const mapCheckToBody = (check) => ({
  device_id: check.device_id,
  kind: check.kind,
  target: check.target.trim(),
  ...Object.fromEntries(
    LIMIT_FIELDS[check.kind].map(({ key }) => [key, Number(check[key]) || null])
  ),
  alert_on_change: check.kind !== 'process' && check.alert_on_change,
  is_enabled: check.is_enabled,
});
