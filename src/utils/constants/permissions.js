/**
 * What a role may open and change, for the Role form, the menus, the pages and the buttons.
 * The API has the same modules and checks every request: app/modules/settings/user_settings/role/role_permissions.py
 * levels: modules with only 'read' are changed by administrators only.
 */
/** These roles may do everything. */
export const ADMIN_ROLES = ['ADMIN', 'ADMINISTRATOR', 'SUPERADMIN'];

const READ = ['read'];
const READ_WRITE = ['read', 'write'];
const ALL_LEVELS = ['read', 'write', 'delete'];

export const PERMISSION_LEVELS = [
  { key: 'read', label: 'Read' },
  { key: 'write', label: 'Read & Write' },
  { key: 'delete', label: 'Delete' },
];

/** The rows of the Role form, in the order of the menu. */
export const PERMISSION_GROUPS = [
  {
    name: 'Overview',
    icon: 'mdi:view-dashboard',
    modules: [{ key: 'dashboard', label: 'Control Center', paths: ['/dashboard', '/dashboard-custom'], levels: READ }],
  },
  {
    name: 'Infrastructure',
    icon: 'mdi:folder-network',
    modules: [
      { key: 'devices', label: 'Device Monitoring', paths: ['/network-monitoring'], levels: READ_WRITE },
      { key: 'virtualization', label: 'Virtualization', paths: ['/virtualization'], levels: READ },
      { key: 'topology', label: 'Topology Map', paths: ['/network-topology'], levels: READ },
      { key: 'metrics', label: 'Metrics & KPIs', paths: ['/metric-explorer'], levels: ALL_LEVELS },
      { key: 'apm', label: 'Performance Insights', paths: ['/apm'], levels: READ },
    ],
  },
  {
    name: 'Analytics',
    icon: 'mdi:folder-eye',
    modules: [
      { key: 'netpath', label: 'Path Analysis', paths: ['/netpath'], levels: READ },
      { key: 'flow', label: 'Traffic Flow', paths: ['/flow'], levels: READ },
      {
        key: 'service_level',
        label: 'Service Objectives, SLA Reports',
        paths: ['/slo', '/sla', '/settings/service-level'],
        levels: READ,
      },
      { key: 'traps', label: 'Event Monitor', paths: ['/trap-explorer'], levels: READ_WRITE },
    ],
  },
  {
    name: 'Operations',
    icon: 'mdi:folder-wrench',
    modules: [
      { key: 'alerts', label: 'Alert Center', paths: ['/alerts', '/alarm-history'], levels: READ_WRITE },
      { key: 'tickets', label: 'Support Desk', paths: ['/ticketing'], levels: READ_WRITE },
      { key: 'logs', label: 'Log Explorer', paths: ['/log-management'], levels: READ },
      { key: 'reports', label: 'Report Builder', paths: ['/reports'], levels: ALL_LEVELS },
      { key: 'ncm', label: 'Network Config (NCM)', paths: ['/ncm', '/settings/ncm'], levels: READ_WRITE },
    ],
  },
  {
    name: 'Settings',
    icon: 'mdi:folder-cog',
    modules: [
      { key: 'user_settings', label: 'User Settings', paths: ['/settings/user'], levels: READ },
      {
        key: 'system_settings',
        label: 'System Settings',
        paths: [
          '/settings/system',
          '/settings/monitor',
          '/settings/snmp-trap',
          '/settings/log',
          '/settings/log-settings',
          '/settings/plugin',
          '/settings/dependency',
          '/settings/integration',
        ],
        levels: READ,
      },
      {
        key: 'discovery_settings',
        label: 'Discovery Settings',
        paths: ['/settings/discovery', '/discovery-profile', '/credential-profile'],
        levels: READ,
      },
    ],
  },
];

export const PERMISSION_MODULES = PERMISSION_GROUPS.flatMap((group) => group.modules);

/** The module of a screen. undefined: every user can open it, like My Account. */
export const getModuleForPath = (path = '') =>
  PERMISSION_MODULES.find(({ paths }) => paths.some((prefix) => path === prefix || path.startsWith(`${prefix}/`)));

/** Every permission there is: what a role without a list may do. */
export const ALL_PERMISSIONS = Object.fromEntries(PERMISSION_MODULES.map(({ key, levels }) => [key, levels]));

/** Whether every one of the modules that has this level also has it ticked. */
export const hasPermission = (permissions, modules, level) =>
  modules.every(({ key, levels }) => !levels.includes(level) || permissions[key]?.includes(level));

/** The permissions after ticking or clearing levels for some modules. Nobody can write or delete without reading. */
export const changePermissions = (permissions, modules, changedLevels, checked) => {
  const next = { ...permissions };
  modules.forEach(({ key, levels }) => {
    const changed = levels.filter((level) => changedLevels.includes(level));
    if (!changed.length) return;
    const old = next[key] || [];
    const kept = changed.includes('read') ? [] : old.filter((level) => !changed.includes(level));
    const wanted = checked ? ['read', ...changed, ...old] : kept;
    next[key] = levels.filter((level) => wanted.includes(level));
    if (!next[key].length) delete next[key];
  });
  return next;
};
