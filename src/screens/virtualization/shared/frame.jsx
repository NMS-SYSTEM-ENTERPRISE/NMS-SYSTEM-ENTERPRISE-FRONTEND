'use client';

import { AdminOnly, NotAdmin } from '@/screens/ncm/shared/admin';
import { timeAgo } from '@/screens/ncm/shared/ncm-utils';
import ncm from '@/screens/ncm/shared/ncm.module.css';
import { FilterSelect, RefreshButton } from '@/screens/ncm/shared/primitives';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { VCENTER_STATUS } from './format';
import { LoadError } from './parts';
import { useVCenters } from './vcenters';
import styles from './virtualization.module.css';

const ROOT = '/virtualization';
const NAV = [
  { path: ROOT, label: 'Overview', icon: 'lucide:layout-grid' },
  { path: `${ROOT}/topology`, label: 'Topology', icon: 'lucide:workflow' },
  { path: `${ROOT}/hosts`, label: 'Hosts', icon: 'lucide:server' },
  { path: `${ROOT}/vms`, label: 'Virtual Machines', icon: 'lucide:monitor' },
  { path: `${ROOT}/datastores`, label: 'Datastores', icon: 'lucide:database' },
  { path: `${ROOT}/networks`, label: 'Networks', icon: 'lucide:network' },
  { path: `${ROOT}/alarms`, label: 'Alarms & Events', icon: 'lucide:bell' },
  { path: `${ROOT}/vcenters`, label: 'vCenters', icon: 'lucide:plug' },
];

/** The data stays on the screen when a vCenter cannot be read; this says that it is old and why. */
const OldDataNotice = ({ vcenters }) =>
  vcenters
    .filter((v) => !v.is_current)
    .map((v) => (
      <div key={v.id} className={ncm.notice} role="status">
        <strong>{v.name}</strong>:{' '}
        {!v.enabled
          ? 'switched off'
          : v.status === 'connected'
            ? 'no new data is arriving. Check that the background service of the NMS is running'
            : v.last_error || VCENTER_STATUS[v.status].label}
        . {v.last_sync_at ? `The data shown is from ${timeAgo(v.last_sync_at)}.` : 'There is no data yet.'}
      </div>
    ));

const NoVCenter = () => (
  <div className={ncm.empty}>
    <Icon icon="lucide:server-off" width={32} />
    <div className={ncm.emptyTitle}>No vCenter added yet</div>
    <AdminOnly>
      <div className={ncm.emptyText}>Add your VMware vCenter to see its hosts and virtual machines here.</div>
      <Link href={`${ROOT}/vcenters?add=1`} className={clsx(ncm.toolBtn, ncm.toolBtnPrimary)}>
        <Icon icon="lucide:plus" width={14} /> Add vCenter
      </Link>
    </AdminOnly>
    <NotAdmin>
      <div className={ncm.emptyText}>An administrator can add one.</div>
    </NotAdmin>
  </div>
);

/**
 * The frame of every Virtualization screen: side menu, header, tabs, filters, body and footer.
 *   back: shows a back button; it goes to this path when the page was opened directly
 *   loader: the result of useLoader, for the error line and the Refresh button
 *   needsVCenter={false}: also show the page when no vCenter is added
 */
export const Page = ({ title, icon, badges, actions, back, tabs, filters, status, loader, needsVCenter = true,
  children }) => {
  const pathname = usePathname();
  const router = useRouter();
  const { vcenters, vcenterId, setVcenterId, loading, error, reload } = useVCenters();
  const active = [...NAV].reverse().find((n) => pathname === n.path || pathname.startsWith(`${n.path}/`));
  const selectedVCenters = vcenters.filter((v) => !vcenterId || v.id === vcenterId);
  const showVCenterFilter = needsVCenter && !back && vcenters.length > 1;
  const hasNoVCenter = needsVCenter && !loading && !error && vcenters.length === 0;

  const refresh = () => {
    reload(true);
    loader?.reload(true);
  };

  return (
    <div className={ncm.shell} data-density="compact">
      <nav className={ncm.sideNav} aria-label="Virtualization">
        <div className={ncm.sideNavTitle}>
          <Icon icon="lucide:boxes" width={16} />
          <span>Virtualization</span>
        </div>
        <div className={ncm.sideNavGroup}>
          {NAV.map((item) => (
            <Link
              key={item.path}
              href={item.path}
              title={item.label}
              aria-current={active === item ? 'page' : undefined}
              className={clsx(ncm.sideNavItem, active === item && ncm.sideNavItemActive)}
            >
              <Icon icon={item.icon} width={16} />
              <span>{item.label}</span>
            </Link>
          ))}
        </div>
      </nav>
      <div className={ncm.page}>
        <header className={ncm.pageHeader}>
          <div className={ncm.pageHeading} style={{ alignItems: 'center' }}>
            {back && (
              <button
                type="button"
                className={clsx(ncm.toolBtn, ncm.toolBtnIcon)}
                title="Back"
                aria-label="Back"
                onClick={() => (window.history.length > 1 ? router.back() : router.push(back))}
              >
                <Icon icon="lucide:arrow-left" width={15} />
              </button>
            )}
            <h2 className={ncm.pageTitle}>
              {icon && <Icon icon={icon} width={20} />}
              <span className={ncm.pageTitleText}>{title}</span>
            </h2>
            {badges && <span className={styles.badges}>{badges}</span>}
          </div>
          {actions && (
            <div className={ncm.headerRight}>
              <div className={ncm.headerActions}>{actions}</div>
            </div>
          )}
        </header>
        {tabs && <div className={ncm.tabsRow}>{tabs}</div>}
        {!hasNoVCenter && (filters || showVCenterFilter) && (
          <div className={ncm.pageSubheader}>
            {showVCenterFilter && (
              <FilterSelect
                value={vcenterId}
                onChange={setVcenterId}
                placeholder="All vCenters"
                options={vcenters.map((v) => ({ value: v.id, label: v.name }))}
              />
            )}
            {filters}
          </div>
        )}
        <div className={ncm.pageBody}>
          {error && !vcenters.length && <LoadError message="The vCenters could not be loaded. Press Refresh." />}
          {loader?.error && <LoadError message="The data could not be loaded. Press Refresh." />}
          {needsVCenter && <OldDataNotice vcenters={selectedVCenters} />}
          {hasNoVCenter ? <NoVCenter /> : children}
        </div>
        <footer className={ncm.pageFooter}>
          <div className={ncm.pageFooterStatus}>{!hasNoVCenter && status}</div>
          <div className={ncm.pageFooterActions}>
            <RefreshButton loading={loader?.loading || loader?.refreshing} onClick={refresh} />
          </div>
        </footer>
      </div>
    </div>
  );
};
