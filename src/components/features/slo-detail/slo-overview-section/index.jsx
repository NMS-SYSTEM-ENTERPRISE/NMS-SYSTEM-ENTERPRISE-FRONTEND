'use client';

import sharedStyles from '@/components/features/slo-detail/shared/styles.module.css';
import { formatPercent, groupLabel } from '@/utils/constants/service-level';
import { Icon } from '@iconify/react';

export const SloOverviewSection = ({ sloData, trendChartRef }) => {
  const summaryFields = [
    { label: 'Devices', value: `${groupLabel(sloData.group)} (${sloData.monitorCount})` },
    { label: 'Period', value: `${sloData.frequency}, ${sloData.remainingTime} left` },
    { label: 'Metric', value: sloData.sloMetric },
    { label: 'Target', value: formatPercent(sloData.target) },
    { label: 'Elapsed', value: sloData.elapsedTime },
    { label: 'Measured', value: `${sloData.measuredTime} per device` },
  ];

  return (
    <div className={sharedStyles.splitLayout}>
      <div className={sharedStyles.column}>
        <div className={sharedStyles.columnHeader}>
          <Icon icon="ph:list-bullets-bold" /> SLO Details
        </div>
        <div className={sharedStyles.summaryColumn}>
          {summaryFields.map((item) => (
            <div key={item.label} className={sharedStyles.summaryItem}>
              <span className={sharedStyles.summaryLabel}>{item.label}</span>
              <span className={sharedStyles.summaryValue}>{item.value}</span>
            </div>
          ))}
        </div>
      </div>
      <div className={sharedStyles.verticalDivider} aria-hidden />
      <div className={sharedStyles.column}>
        <div className={sharedStyles.columnHeader}>
          <Icon icon="ph:trend-up-bold" /> Daily value, last 30 days
        </div>
        <div ref={trendChartRef} className={sharedStyles.chartContainer} />
      </div>
    </div>
  );
};
