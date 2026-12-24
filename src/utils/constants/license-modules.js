/**
 * UI routes → license module keys (backend catalog: app/core/licensing/catalog.py).
 * On a client server, routes of a module the license does not include are hidden
 * from the menus and show a "not included in your license" page.
 * Routes not listed here (settings, audit, help, ...) are always available.
 * Longest prefix wins.
 */
const ROUTE_MODULES = [
  // Infrastructure
  ['/dashboard', 'network_monitoring'],
  ['/network-monitoring', 'network_monitoring'],
  ['/metric-explorer', 'network_monitoring'],
  ['/virtualization', 'network_monitoring'],
  ['/network-topology', 'topology'],
  ['/apm', 'apm'],
  // Analytics
  ['/netpath', 'netpath'],
  ['/flow', 'flow'],
  ['/slo', 'sla'],
  ['/sla', 'sla'],
  ['/trap-explorer', 'alerts'],
  // Operations
  ['/alerts', 'alerts'],
  ['/alarm-history', 'alerts'],
  ['/ticketing', 'ticketing'],
  ['/log-management', 'log_management'],
  ['/reports', 'reports'],
  ['/ncm', 'ncm'],
  ['/discovery-profile', 'discovery'],
  ['/credential-profile', 'discovery'],
  // Settings pages that belong to a module
  ['/settings/discovery', 'discovery'],
  ['/settings/rediscover-settings', 'discovery'],
  ['/settings/network-config', 'ncm'],
  ['/settings/service-level', 'sla'],
  ['/settings/log', 'log_management'],
  ['/settings/log-settings', 'log_management'],
  ['/settings/log-overview', 'log_management'],
  ['/settings/snmp-trap', 'alerts'],
  ['/settings/monitor/rediscover', 'discovery'],
  ['/settings/monitor/netroute', 'netpath'],
  ['/settings/monitor/topology-scanner', 'topology'],
  ['/settings/plugin/topology', 'topology'],
  ['/settings/plugin/log-parser', 'log_management'],
].sort((a, b) => b[0].length - a[0].length);

export const MODULE_LABELS = {
  network_monitoring: 'Network Monitoring',
  discovery: 'Discovery',
  topology: 'Topology',
  alerts: 'Alerts & Traps',
  reports: 'Reports',
  ncm: 'Network Configuration Management',
  automation: 'Device Automation',
  log_management: 'Log Management',
  ticketing: 'Ticketing',
  flow: 'Flow Analysis',
  apm: 'Application Performance Monitoring',
  netpath: 'NetPath',
  sla: 'SLA & SLO',
};

/** Module key that owns a UI path, or null when the path is not licensed per module. */
export const moduleForPath = (path) => {
  if (!path) return null;
  const hit = ROUTE_MODULES.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`));
  return hit ? hit[1] : null;
};
