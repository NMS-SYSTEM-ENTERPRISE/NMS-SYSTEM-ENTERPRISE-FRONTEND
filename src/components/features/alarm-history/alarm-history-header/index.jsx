'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@iconify/react';
import { useRouter } from 'next/navigation';
import sharedStyles from '@/components/features/alarm-history/shared/styles.module.css';
import { useAlarmHistory } from '@/hooks/alarm-history';
import { usePermissions } from '@/hooks/usePermissions';

export const AlarmHistoryHeader = () => {
  const router = useRouter();
  const { alert, isSaving, handleAcknowledge } = useAlarmHistory();
  const { can } = usePermissions();

  return (
    <header className={sharedStyles.header}>
      <Button
        variant="ghost"
        size="icon"
        className={sharedStyles.backBtn}
        onClick={() => router.push('/alerts')}
        aria-label="Back to alerts"
      >
        <Icon icon="mdi:arrow-left" width={20} height={20} />
      </Button>
      <h1 className={sharedStyles.title}>Alarm History</h1>
      <div className={sharedStyles.headerActions}>
        {can('alerts', 'write') && (
          <Button
            variant="ghost"
            className={sharedStyles.actionBtn}
            onClick={handleAcknowledge}
            disabled={!alert || alert.acknowledged || isSaving}
          >
            {alert?.acknowledged ? 'Acknowledged' : 'Acknowledge Alert'}
          </Button>
        )}
        <Button variant="ghost" className={sharedStyles.actionBtn} disabled title="Not available yet">
          Suppress Alert
        </Button>
      </div>
    </header>
  );
};
