import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { MultiDateTimePicker } from '@/components/ui/multi-date-time-picker';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import styles from './styles.module.css';

import { useAppData } from '@/contexts/AppDataContext';
import { useDateRangeContext } from '@/contexts/date-range';
import { useAuthContext } from '@/hooks/useauth';
import { formatDay, formatShortDay, formatTimeOfDay } from '@/utils/time';

// Page mapping for current route to display name and icon
const pageMap = {
  '/dashboard': { label: 'Control Center', icon: 'lucide:layout-dashboard' },
  '/network-monitoring': { label: 'Device Monitoring', icon: 'lucide:network' },
  '/virtualization': { label: 'Virtualization', icon: 'lucide:boxes' },
  '/network-topology': { label: 'Topology Map', icon: 'lucide:git-branch' },
  '/metric-explorer': { label: 'Metrics & KPIs', icon: 'lucide:activity' },
  '/apm': { label: 'Performance Insights', icon: 'lucide:gauge' },
  '/netpath': { label: 'Path Analysis', icon: 'lucide:route' },
  '/flow': { label: 'Traffic Flow', icon: 'lucide:workflow' },
  '/slo': { label: 'Service Objectives', icon: 'lucide:target' },
  '/sla': { label: 'SLA Reports', icon: 'lucide:file-bar-chart' },
  '/trap-explorer': { label: 'Event Monitor', icon: 'lucide:layers' },
  '/alerts': { label: 'Alert Center', icon: 'lucide:bell' },
  '/ticketing': { label: 'Support Desk', icon: 'lucide:ticket' },
  '/audit': { label: 'Activity Logs', icon: 'lucide:file-text' },
  '/log-management': { label: 'Log Explorer', icon: 'lucide:file-stack' },
  '/log-management/live-trail': { label: 'Live Trail', icon: 'lucide:file-stack' },
  '/reports': { label: 'Report Builder', icon: 'lucide:bar-chart-3' },
  '/settings': { label: 'System Settings', icon: 'lucide:settings' },
  '/settings/service-level': { label: 'Service Level Settings', icon: 'lucide:target' },
  '/settings/my-account': { label: 'My Account', icon: 'mdi:account-circle' },
  '/ncm': { label: 'Network Config (NCM)', icon: 'lucide:file-cog' },
  '/ncm/devices': {
    label: 'Network Config (NCM) · Devices',
    icon: 'lucide:server',
  },
  '/ncm/backups': {
    label: 'Network Config (NCM) · Backups',
    icon: 'lucide:archive',
  },
  '/ncm/changes': {
    label: 'Network Config (NCM) · Changes',
    icon: 'lucide:git-compare',
  },
  '/ncm/compliance': {
    label: 'Network Config (NCM) · Compliance',
    icon: 'lucide:shield-check',
  },
  '/ncm/jobs': {
    label: 'Network Config (NCM) · Jobs',
    icon: 'lucide:list-checks',
  },
  '/ncm/templates': {
    label: 'Network Config (NCM) · Config Templates',
    icon: 'lucide:file-code',
  },
  '/ncm/schedules': {
    label: 'Network Config (NCM) · Backup Schedules',
    icon: 'lucide:calendar-clock',
  },
  '/ncm/credentials': {
    label: 'Network Config (NCM) · Credential Profiles',
    icon: 'lucide:key-round',
  },
  '/ncm/routing': {
    label: 'Network Config (NCM) · Routing',
    icon: 'lucide:route',
  },
  '/ncm/sflow': {
    label: 'Network Config (NCM) · sFlow',
    icon: 'lucide:activity',
  },
};

/** Its key is the date format of the user, so another format writes it again */
const DateRangeText = ({ range }) => {
  if (!range) return 'Select Date Range';
  const { from, to, startTime, endTime } = range;
  const isWholeDays = startTime === '00:00' && endTime === '23:59';
  if (from === to) {
    return isWholeDays ? formatDay(from) : `${formatDay(from)}, ${formatTimeOfDay(startTime)} - ${formatTimeOfDay(endTime)}`;
  }
  if (isWholeDays) return `${formatShortDay(from)} - ${formatShortDay(to)}`;
  // One period without a break, so each time stands next to its own day
  return `${formatShortDay(from)}, ${formatTimeOfDay(startTime)} - ${formatShortDay(to)}, ${formatTimeOfDay(endTime)}`;
};

export const Header = () => {
  const router = useRouter();
  const pathname = usePathname();
  const { signOut, userData: currentUser } = useAuthContext();
  const { showUserProfile, closeUserProfile, setShowUserProfile } =
    useAppData();
  const { dateRange, setDateRange, isDateRangeUsed } = useDateRangeContext();
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [currentPage, setCurrentPage] = useState({ label: '', icon: '' });

  useEffect(() => {
    const pageInfo = pageMap[pathname] ||
      (/^\/ncm\/devices\/[^/]+$/.test(pathname || '') &&
        pageMap['/ncm/devices/[id]']) ||
      (pathname?.startsWith('/ncm/') && pageMap['/ncm']) ||
      (pathname?.startsWith('/virtualization/') && pageMap['/virtualization']) ||
      (pathname?.startsWith('/alerts/') && pageMap['/alerts']) ||
      (pathname?.startsWith('/slo/') && pageMap['/slo']) ||
      (pathname?.startsWith('/reports/') && pageMap['/reports']) ||
      (pathname?.startsWith('/settings/') && pageMap['/settings']) || {
        label: 'Dashboard',
        icon: 'lucide:layout-dashboard',
      };
    setCurrentPage(pageInfo);
  }, [pathname]);

  useEffect(() => {
    if (!showUserProfile) return undefined;
    const closeOnEscape = (e) => e.key === 'Escape' && setShowUserProfile(false);
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [showUserProfile, setShowUserProfile]);

  const userData = {
    name: currentUser
      ? [currentUser.first_name, currentUser.last_name]
          .filter(Boolean)
          .join(' ') ||
        currentUser.username ||
        'User'
      : 'Guest User',
    email: currentUser?.email || '',
    role: currentUser?.role?.name || currentUser?.role,
    initials: currentUser
      ? (
          currentUser.first_name?.[0] ||
          currentUser.username?.[0] ||
          'U'
        ).toUpperCase()
      : 'G',
    status: 'online', // Keep online status for aesthetics
  };

  const handleSignOutClick = () => {
    setShowLogoutConfirm(true);
    setShowUserProfile(false);
  };

  const confirmSignOut = async () => {
    closeUserProfile();
    await signOut();
    localStorage.clear();
    router.push('/');
    setShowLogoutConfirm(false);
  };

  return (
    <>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <div className={styles.breadcrumb}>
            <Icon icon={currentPage.icon} width={16} height={16} />
            <span className={styles.breadcrumbSeparator}>/</span>
            <span className={styles.breadcrumbText}>{currentPage.label}</span>
          </div>
        </div>

        <div className={styles.headerRight}>
          {/* Only on the screens that can show old data */}
          {isDateRangeUsed && (
            <div className={styles.dateRange}>
              <Button
                variant="icon"
                className={clsx(styles.dateTimeButton, dateRange && styles.dateTimeButtonActive)}
                onClick={() => setShowDatePicker(true)}
              >
                <Icon icon="mdi:calendar-clock" width={18} height={18} />
                <span className={styles.dateTimeText}>
                  <DateRangeText key={currentUser?.date_format} range={dateRange} />
                </span>
                <Icon icon="mdi:chevron-down" width={14} height={14} />
              </Button>
              {dateRange && (
                <Button
                  variant="icon"
                  className={styles.dateRangeClear}
                  onClick={() => setDateRange(null)}
                  title="Back to the live data"
                  aria-label="Back to the live data"
                >
                  <Icon icon="mdi:close" width={16} height={16} />
                </Button>
              )}
            </div>
          )}

          <Button
            variant="icon"
            className={styles.userButton}
            onClick={() => setShowUserProfile(!showUserProfile)}
          >
            <div className={styles.userButtonContent}>
              <div className={styles.userAvatar}>
                <span className={styles.userAvatarInitials}>
                  {userData.initials}
                </span>
                <div
                  className={`${styles.userStatusDot} ${styles[`status-${userData.status}`]}`}
                />
              </div>
              <Icon icon="mdi:chevron-down" width={14} height={14} />
            </div>
          </Button>

          {showUserProfile && (
            <>
              <div className={styles.userMenuOverlay} onClick={() => setShowUserProfile(false)} />
              <div className={styles.userMenu}>
                <div className={styles.userMenuHead}>
                  <span className={styles.userName}>{userData.name}</span>
                  {userData.email && <span className={styles.userEmail}>{userData.email}</span>}
                  {userData.role && <span className={styles.userRole}>{userData.role}</span>}
                </div>
                <button
                  type="button"
                  className={styles.menuItem}
                  onClick={() => {
                    setShowUserProfile(false);
                    router.push('/settings/my-account');
                  }}
                >
                  <Icon icon="mdi:account-circle" width={18} height={18} />
                  My Profile
                </button>
                <button type="button" className={`${styles.menuItem} ${styles.menuItemDanger}`} onClick={handleSignOutClick}>
                  <Icon icon="mdi:logout" width={18} height={18} />
                  Sign Out
                </button>
              </div>
            </>
          )}
        </div>

        {/* Date Time Picker Sidebar */}
        {showDatePicker && (
          <div
            className={styles.datePickerOverlay}
            onClick={() => setShowDatePicker(false)}
          >
            <div
              className={styles.datePickerWrapper}
              onClick={(e) => e.stopPropagation()}
            >
              <MultiDateTimePicker
                onClose={() => setShowDatePicker(false)}
                value={dateRange}
                onApply={setDateRange}
              />
            </div>
          </div>
        )}

        {/* Logout Confirmation Modal */}
        <Modal
          isOpen={showLogoutConfirm}
          onClose={() => setShowLogoutConfirm(false)}
        >
          <div className={styles.logoutModalContent}>
            <div className={styles.geometricProjection}></div>
            <div className={styles.logoutModalHeader}>
              <div className={styles.logoutModalIconWrapper}>
                <Icon icon="mdi:logout-variant" width={28} />
              </div>
              <h3>Sign Out</h3>
              <p>Are you sure you want to sign out of the NetMonitor System?</p>
            </div>
            <div className={styles.logoutModalDivider}></div>
            <div className={styles.logoutModalActions}>
              <Button
                variant="secondary"
                onClick={() => setShowLogoutConfirm(false)}
              >
                Cancel
              </Button>
              <Button variant="danger" onClick={confirmSignOut}>
                Sign Out
              </Button>
            </div>
          </div>
        </Modal>
      </header>
    </>
  );
};
