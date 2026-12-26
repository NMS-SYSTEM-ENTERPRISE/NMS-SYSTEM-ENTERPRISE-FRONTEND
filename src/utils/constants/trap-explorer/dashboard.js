export const TRAP_DASHBOARD_SECTIONS = {
  summary: { title: 'Operational Summary', icon: 'mdi:view-dashboard-variant-outline' },
  trends: { title: 'Trap Trends & Severity', icon: 'mdi:chart-timeline-variant' },
  sources: { title: 'Top Trap Sources', icon: 'mdi:ip-network' },
  activity: { title: 'Incident Stream', icon: 'mdi:history', badge: 'LATEST 5' },
};

/** The heading of the volume chart, by the length of one step in minutes. */
export const TRAP_VOLUME_TITLES = { 5: 'TRAPS PER 5 MINUTES', 60: 'TRAPS PER HOUR', 1440: 'TRAPS PER DAY' };

export const DEFAULT_DASHBOARD_SECTIONS = { summary: true, trends: true, sources: true, activity: true };
