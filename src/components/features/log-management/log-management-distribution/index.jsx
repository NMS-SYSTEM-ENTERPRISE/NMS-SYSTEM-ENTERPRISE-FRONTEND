'use client';

import { useMemo } from 'react';
import { LogManagementChart } from '@/components/features/log-management/log-management-chart';
import { LogManagementSection } from '@/components/features/log-management/log-management-section';
import sharedStyles from '@/components/features/log-management/shared/styles.module.css';
import { useLogManagement } from '@/hooks/log-management';
import { buildSeverityOption, buildSourcesOption } from '@/hooks/log-management/log-management-chart-options';
import { getSourceOptions } from '@/utils/constants/log-management';

export const LogManagementDistribution = () => {
  const { summary, sources } = useLogManagement();
  const severityOption = useMemo(() => buildSeverityOption(summary), [summary]);
  const sourcesOption = useMemo(() => {
    const labels = Object.fromEntries(getSourceOptions(sources).map(({ value, label }) => [value, label]));
    return buildSourcesOption(summary.top_sources, (ip) => labels[ip] || ip);
  }, [summary, sources]);

  return (
    <LogManagementSection
      id="distribution"
      title="Severity & Sources"
      icon="mdi:chart-arc"
      headerClass={sharedStyles.headerNodeViolet}
    >
      <div className={sharedStyles.distributionGrid}>
        <div>
          <h4 className={sharedStyles.chartTitle}>By Severity</h4>
          <div className={sharedStyles.distributionChart}>
            <LogManagementChart option={severityOption} />
          </div>
        </div>
        <div>
          <h4 className={sharedStyles.chartTitle}>Top Sources</h4>
          <div className={sharedStyles.distributionChart}>
            <LogManagementChart option={sourcesOption} />
          </div>
        </div>
      </div>
    </LogManagementSection>
  );
};
