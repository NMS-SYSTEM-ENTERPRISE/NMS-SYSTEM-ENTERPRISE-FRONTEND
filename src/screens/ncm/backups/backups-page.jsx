'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import BackupSchedules from '../schedules';
import { PageTabs } from '../shared/components';
import ConfigBackups from './index';

const TABS = [
  {
    key: 'versions',
    label: 'Backups & Versions',
    icon: 'lucide:archive',
    hint: 'Configuration versions per device, baseline and ⚠ changes',
  },
  {
    key: 'schedules',
    label: 'Schedules',
    icon: 'lucide:calendar-clock',
    hint: 'Automatic backups (hourly / daily / weekly / monthly)',
  },
];

/**
 * Configuration Backups page (/ncm/backups): backups & versions per device, and backup
 * schedules, as two tabs in the page subheader. The tab lives in the URL
 * (?tab=versions|schedules) so links work; ?device=<id> preselects a device on the
 * versions tab. Each tab renders the full page frame and puts `tabs` in its subheader.
 */
const ConfigBackupsPage = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab =
    searchParams.get('tab') === 'schedules' ? 'schedules' : 'versions';

  const select = (key) => {
    if (key === tab) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', key);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const tabs = <PageTabs tabs={TABS} value={tab} onChange={select} />;

  return tab === 'schedules' ? (
    <BackupSchedules tabs={tabs} />
  ) : (
    <ConfigBackups tabs={tabs} />
  );
};

export default ConfigBackupsPage;
