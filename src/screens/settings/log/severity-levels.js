import { SEVERITY_OPTIONS } from '@/utils/constants/log-management';

/** The lowest severity of a profile or forwarder: this one and every worse one */
export const LEVEL_OPTIONS = SEVERITY_OPTIONS.map(({ value, label }) => ({
  value,
  label:
    { debug: 'Every message', emergency: 'Emergency only' }[value] ||
    `${label} or worse`,
}));

export const STORE_LEVEL_OPTIONS = [
  ...LEVEL_OPTIONS,
  { value: 'none', label: 'Nothing' },
];

export const getLevelLabel = (level) =>
  STORE_LEVEL_OPTIONS.find(({ value }) => value === level)?.label || level;
