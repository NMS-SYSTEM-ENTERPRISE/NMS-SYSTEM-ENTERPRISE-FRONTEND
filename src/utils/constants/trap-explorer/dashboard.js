export const TRAP_DASHBOARD_SECTIONS = {
  summary: { title: 'Operational Summary', icon: 'mdi:view-dashboard-variant-outline', badge: 'LAST 24 HOURS' },
  trends: { title: 'Trap Trends & Severity', icon: 'mdi:chart-timeline-variant', badge: 'LAST 24 HOURS' },
  sources: { title: 'Top Trap Sources', icon: 'mdi:ip-network', badge: 'LAST 24 HOURS' },
  activity: { title: 'Incident Stream', icon: 'mdi:history', badge: 'LATEST 5' },
};

export const DEFAULT_DASHBOARD_SECTIONS = { summary: true, trends: true, sources: true, activity: true };
