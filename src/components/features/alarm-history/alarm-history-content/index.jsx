'use client';

import { AlarmHistoryHeader } from '@/components/features/alarm-history/alarm-history-header';
import { AlarmHistoryInfoPanel } from '@/components/features/alarm-history/alarm-history-info-panel';
import { AlarmHistoryPolicyTable } from '@/components/features/alarm-history/alarm-history-policy-table';
import { AlarmHistoryTopology } from '@/components/features/alarm-history/alarm-history-topology';
import sharedStyles from '@/components/features/alarm-history/shared/styles.module.css';
import { NoDataFound } from '@/components/ui/no-data-found';
import { useAlarmHistory } from '@/hooks/alarm-history';

export const AlarmHistoryContent = () => {
  const { activeTab, setActiveTab, alert, error } = useAlarmHistory();

  return (
    <div className={sharedStyles.alarmHistory}>
      <AlarmHistoryHeader />

      <div className={sharedStyles.tabs}>
        <button
          type="button"
          className={`${sharedStyles.tab} ${activeTab === 'overview' ? sharedStyles.tabActive : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          Overview
        </button>
      </div>

      {alert && (
        <div className={sharedStyles.content}>
          <AlarmHistoryInfoPanel />
          <AlarmHistoryTopology />
          <AlarmHistoryPolicyTable />
        </div>
      )}
      {error && (
        <NoDataFound
          title={error.detail === 'Alert not found' ? 'Alert Not Found' : 'Alert Not Loaded'}
          description={
            error.detail === 'Alert not found'
              ? 'There is no alert with this number.'
              : 'The alert could not be loaded. Refresh the page to try again.'
          }
          icon="mdi:database-off-outline"
        />
      )}
    </div>
  );
};
