'use client';

import { Button } from '@/components/ui/button';
import { ROUTE_PATHS } from '@/utils/constants/route-paths';
import { Icon } from '@iconify/react';
import { useRouter } from 'next/navigation';
import sharedStyles from '@/components/features/log-management/live-trail/shared/styles.module.css';

export const LiveTrailHeader = () => {
  const router = useRouter();

  return (
    <header className={sharedStyles.header}>
      <Button
        variant="ghost"
        size="icon"
        className={sharedStyles.backBtn}
        onClick={() => router.push(ROUTE_PATHS.LOG_MANAGEMENT)}
        title="Back to Log Explorer"
      >
        <Icon icon="mdi:chevron-left" width={20} height={20} />
      </Button>
      <h1 className={sharedStyles.title}>Live Trail</h1>
    </header>
  );
};
