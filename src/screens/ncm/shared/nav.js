/** NCM side menu, shared by NcmPage and the search palette (Ctrl+K). */
export const NCM_NAV = [
  {
    items: [
      {
        path: '/ncm',
        label: 'Overview',
        icon: 'lucide:layout-grid',
        exact: true,
      },
    ],
  },
  {
    group: 'Operate',
    items: [
      {
        path: '/ncm/devices',
        label: 'Devices',
        icon: 'lucide:server',
      },
      {
        path: '/ncm/backups',
        label: 'Backups',
        icon: 'lucide:archive',
      },
      {
        path: '/ncm/changes',
        label: 'Changes',
        icon: 'lucide:git-compare',
      },
      {
        path: '/ncm/compliance',
        label: 'Compliance',
        icon: 'lucide:shield-check',
      },
      {
        path: '/ncm/jobs',
        label: 'Jobs',
        icon: 'lucide:list-checks',
      },
    ],
  },
  {
    group: 'Configure',
    items: [
      {
        path: '/ncm/templates',
        label: 'Config Templates',
        icon: 'lucide:file-code',
      },
      {
        path: '/ncm/sflow',
        label: 'sFlow',
        icon: 'lucide:activity',
      },
      {
        path: '/settings/ncm',
        label: 'NCM Settings',
        icon: 'lucide:settings',
      },
    ],
  },
];
export const NCM_TABS = NCM_NAV.flatMap((g) => g.items);

/** The pages of Settings > NCM Settings: the settings menu and the search palette. */
export const NCM_SETTINGS = [
  { path: '/settings/ncm/device-logins', label: 'Device Login Profiles', icon: 'lucide:key-round' },
  { path: '/settings/ncm/backup-schedules', label: 'Backup Schedules', icon: 'lucide:calendar-clock' },
  { path: '/settings/ncm/baseline-policy', label: 'Baseline Policy', icon: 'lucide:flag' },
  { path: '/settings/ncm/compliance-policies', label: 'Compliance Policies', icon: 'lucide:scroll-text' },
  { path: '/settings/ncm/routing', label: 'Routing', icon: 'lucide:route' },
];

/** Tabs of the Jobs page (/ncm/jobs): each tab is its own URL. */
export const JOB_TABS = [
  {
    key: 'deployments',
    label: 'Deployments',
    icon: 'lucide:rocket',
    href: '/ncm/jobs?tab=deployments',
    hint: 'Template pushes to devices',
  },
  {
    key: 'restores',
    label: 'Rollbacks',
    icon: 'lucide:history',
    href: '/ncm/jobs?tab=restores',
    hint: 'Restores of a backup or of the state before a deployment',
  },
];

/** The side menu item of a pathname. */
export const getActiveNavPath = (pathname = '') =>
  NCM_TABS.find((t) =>
    t.exact
      ? pathname === t.path
      : pathname === t.path || pathname.startsWith(`${t.path}/`)
  )?.path;
