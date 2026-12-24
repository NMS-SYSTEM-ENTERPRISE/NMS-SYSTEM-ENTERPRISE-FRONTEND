'use client';

import { useMemo } from 'react';
import { LogManagementChart } from '@/components/features/log-management/log-management-chart';
import { LogManagementSection } from '@/components/features/log-management/log-management-section';
import sharedStyles from '@/components/features/log-management/shared/styles.module.css';
import { useLogManagement } from '@/hooks/log-management';
import { buildTimelineOption } from '@/hooks/log-management/log-management-chart-options';

export const LogManagementTrends = () => {
  const { summary } = useLogManagement();
  const option = useMemo(() => buildTimelineOption(summary.timeline), [summary]);

  return (
    <LogManagementSection
      id="trends"
      title="Logs Over Time"
      icon="mdi:trending-up"
      headerClass={sharedStyles.headerNodeViolet}
    >
      <div className={sharedStyles.trendChart}>
        <LogManagementChart option={option} />
      </div>
    </LogManagementSection>
  );
};
