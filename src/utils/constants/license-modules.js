/**
 * UI routes → license module keys (backend catalog: app/core/licensing/rules/catalog.py).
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
  ['/dashboard-custom', 'network_monitoring'],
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
  // Settings pages that belong to a module
  ['/settings/discovery', 'discovery'],
  ['/settings/ncm', 'ncm'],
  ['/settings/service-level', 'sla'],
  ['/settings/log', 'log_management'],
  ['/settings/log-settings', 'log_management'],
  ['/settings/snmp-trap', 'alerts'],
  ['/settings/integration', 'alerts'],
  // Page by page: '/settings/monitor' itself is the menu group, which also holds netroute and topology-scanner
  ['/settings/monitor/cloud', 'network_monitoring'],
  ['/settings/monitor/agent', 'network_monitoring'],
  ['/settings/monitor/service-check', 'network_monitoring'],
  ['/settings/monitor/process', 'network_monitoring'],
  ['/settings/monitor/service', 'network_monitoring'],
  ['/settings/monitor/file-directory', 'network_monitoring'],
  ['/settings/monitor/snmp-catalog', 'network_monitoring'],
  ['/settings/monitor/monitoring-hour', 'network_monitoring'],
  ['/settings/monitor/custom-field', 'network_monitoring'],
  ['/settings/monitor/netroute', 'netpath'],
  ['/settings/monitor/topology-scanner', 'topology'],
  ['/settings/dependency', 'topology'],
  ['/settings/plugin/runbook', 'ncm'],
  ['/settings/plugin/topology', 'topology'],
].sort((a, b) => b[0].length - a[0].length);

export const MODULE_LABELS = {
  network_monitoring: 'Network Monitoring',
  discovery: 'Discovery',
  topology: 'Topology',
  alerts: 'Alerts & Traps',
  reports: 'Reports',
  ncm: 'Network Configuration Management',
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
