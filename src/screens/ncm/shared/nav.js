/**
 * NCM side navigation (spec §3.1) — pure data, shared by NcmPage and the command palette.
 */

/* ── Navigation (§3.1: 10 items, 2 groups) ─────────────────────────────────── */

/**
 * [{ group?, items: [{ path, label, icon, exact?, aliases? }] }]
 * `aliases`: old routes that still highlight the item until they redirect.
 */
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
        aliases: ['/ncm/backups'],
      },
      {
        path: '/ncm/changes',
        label: 'Changes',
        icon: 'lucide:git-compare',
        aliases: ['/ncm/drift'],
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
        aliases: ['/ncm/deployments', '/ncm/rollback'],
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
        path: '/ncm/schedules',
        label: 'Backup Schedules',
        icon: 'lucide:calendar-clock',
      },
      {
        path: '/ncm/credentials',
        label: 'Credential Profiles',
        icon: 'lucide:key-round',
      },
      {
        path: '/ncm/routing',
        label: 'Routing',
        icon: 'lucide:route',
      },
      {
        path: '/ncm/sflow',
        label: 'sFlow',
        icon: 'lucide:activity',
      },
    ],
  },
];
export const NCM_TABS = NCM_NAV.flatMap((g) => g.items);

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

/** Nav item active for a pathname: the longest matching path (or alias) wins. */
export const activeNavPath = (pathname) => {
  if (!pathname) return null;
  let best = null;
  let bestLen = -1;
  NCM_TABS.forEach((it) => {
    [it.path, ...(it.aliases || [])].forEach((p) => {
      const hit = it.exact
        ? pathname === p
        : pathname === p || pathname.startsWith(`${p}/`);
      if (hit && p.length > bestLen) {
        best = it.path;
        bestLen = p.length;
      }
    });
  });
  return best;
};
