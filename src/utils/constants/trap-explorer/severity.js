/** One colour per trap severity, the same on the whole screen (green is only for "acknowledged"). */
export const TRAP_SEVERITY = {
  critical: { label: 'Critical', icon: 'mdi:alert-circle', color: 'var(--color-danger)' },
  major: { label: 'Major', icon: 'mdi:alert', color: 'var(--color-chart-orange)' },
  warning: { label: 'Warning', icon: 'mdi:alert-octagon', color: 'var(--color-warning)' },
  info: { label: 'Info', icon: 'mdi:information', color: 'var(--color-accent-blue)' },
};

export const getTrapSeverity = (trap) => TRAP_SEVERITY[trap.severity] || TRAP_SEVERITY.info;
