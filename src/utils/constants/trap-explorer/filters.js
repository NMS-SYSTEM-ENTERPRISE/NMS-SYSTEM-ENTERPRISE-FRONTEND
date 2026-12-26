import { TRAP_SEVERITY } from './severity';

export const DEFAULT_TRAP_FILTERS = { trapName: '', source: '', severity: '', acknowledged: '' };

export const TRAP_FILTER_LABELS = {
  trapName: 'Trap',
  source: 'Source',
  severity: 'Severity',
  acknowledged: 'Status',
};

export const SEVERITY_FILTER_OPTIONS = [
  { value: '', label: 'All' },
  ...Object.entries(TRAP_SEVERITY).map(([value, { label }]) => ({ value, label })),
];

export const ACKNOWLEDGED_FILTER_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'true', label: 'Acknowledged' },
  { value: 'false', label: 'Not acknowledged' },
];

/** The text of a chosen filter value, for the tags under the header. */
export const getFilterLabel = (key, value) =>
  ({ severity: SEVERITY_FILTER_OPTIONS, acknowledged: ACKNOWLEDGED_FILTER_OPTIONS })[key]
    ?.find((option) => option.value === value)?.label || value;
