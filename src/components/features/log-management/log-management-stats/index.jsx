'use client';

import { useMemo } from 'react';
import { LogManagementChart } from '@/components/features/log-management/log-management-chart';
import { LogManagementSection } from '@/components/features/log-management/log-management-section';
import sharedStyles from '@/components/features/log-management/shared/styles.module.css';
import { useLogManagement } from '@/hooks/log-management';
import { LOG_METRICS, buildSparklineOption, countLogs } from '@/hooks/log-management/log-management-chart-options';

export const LogManagementStats = () => {
  const { summary } = useLogManagement();
  const metrics = useMemo(
    () => LOG_METRICS.map((metric) => ({
      ...metric,
      value: countLogs(summary, metric.severities),
      option: buildSparklineOption(summary.timeline, metric),
    })),
    [summary]
  );

  return (
    <LogManagementSection
      id="stats"
      title="Overview"
      icon="mdi:chart-timeline-variant"
      headerClass={sharedStyles.headerNodeCyan}
    >
      <div className={sharedStyles.realtimeGrid}>
        {metrics.map(({ field, label, color, value, option }) => (
          <div key={field} className={sharedStyles.metricWidget}>
            <div className={sharedStyles.metricMeta}>
              <span className={sharedStyles.metricLabel}>{label}</span>
              <span className={sharedStyles.metricValue} style={{ color }}>{value.toLocaleString('en-IN')}</span>
            </div>
            <div className={sharedStyles.sparklineWrap}>
              <LogManagementChart option={option} />
            </div>
          </div>
        ))}
      </div>
    </LogManagementSection>
  );
};
