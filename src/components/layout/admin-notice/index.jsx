'use client';

import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { NOT_CONNECTED } from '@/utils/constants/settings/not-connected';
import styles from './styles.module.css';

// The API refuses non-admins here: these pages hold passwords, tokens or the change log
const ADMIN_PAGES = [
  '/audit',
  '/settings/dependency',
  '/settings/discovery/credential',
  '/settings/integration',
  '/settings/log',
  '/settings/log-settings',
  '/settings/monitor/cloud',
  '/settings/monitor/file-directory',
  '/settings/monitor/process',
  '/settings/monitor/service',
  '/settings/monitor/service-check',
  '/settings/plugin/runbook',
  '/settings/snmp-trap',
  '/settings/system/backup-profile',
  '/settings/system/dns-server',
  '/settings/system/proxy-server',
  '/settings/system/recycle-bin',
  '/settings/system/rule-based-tags',
  '/settings/system/sms-server',
  '/settings/system/storage-profile',
  '/settings/user/ldap-server',
  '/settings/user/personal-access-token',
];
// Every user can use these
const OPEN_PAGES = ['/settings/my-account', '/settings/license-info'];

const isUnder = (pathname, pages) => pages.some((page) => pathname === page || pathname.startsWith(`${page}/`));

export const isAdminArea = (pathname = '') =>
  isUnder(pathname, ['/settings', ...ADMIN_PAGES]) && !isUnder(pathname, OPEN_PAGES);

export const isAdminPage = (pathname = '') => isUnder(pathname, ADMIN_PAGES);

/** Non-admins: a line above settings they can only read, and no page where they cannot read either. */
export const AdminNotice = ({ pathname, children }) => {
  const isAdmin = useIsAdmin();
  const isAdminOnly = isAdminPage(pathname);

  if (isAdminOnly && isAdmin === null) return null;
  return (
    <>
      {isAdmin === false && (
        <p className={styles.notice}>
          {isAdminOnly ? 'Only administrators can open this page.' : 'Only administrators can change these settings.'}
        </p>
      )}
      {isAdmin !== null && !isAdminOnly && isUnder(pathname, NOT_CONNECTED) && (
        <p className={styles.notice}>Not connected yet: this page shows sample data and saves nothing.</p>
      )}
      {!(isAdminOnly && isAdmin === false) && children}
    </>
  );
};
