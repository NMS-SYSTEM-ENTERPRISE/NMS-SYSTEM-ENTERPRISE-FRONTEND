'use client';

import { ProgressTrack } from '@/components/features/slo-detail/progress-track';
import sharedStyles from '@/components/features/slo-detail/shared/styles.module.css';
import { formatPercent } from '@/utils/constants/service-level';
import { Icon } from '@iconify/react';
import clsx from 'clsx';

const BUDGET_TEXT = { Ok: 'Within budget', Warning: 'Almost used up', Breached: 'Overspent', 'No Data': 'Not measured' };

const STATUS_CLASS = { Ok: 'textSuccess', Warning: 'textWarning', Breached: 'textDanger' };

export const SloMetricsSection = ({ sloData, burndownChartRef, burnRateChartRef }) => {
  const statusClass = sharedStyles[STATUS_CLASS[sloData.status]];

  return (
    <div className={sharedStyles.splitLayout}>
      <div className={sharedStyles.column}>
        <div className={sharedStyles.columnHeader}>
          <Icon icon="ph:chart-bar-bold" /> Objective Achievement
        </div>
        <div className={sharedStyles.gaugeGrid}>
          <div className={sharedStyles.metricCard}>
            <div className={sharedStyles.metricCardHeader}>
              <span className={sharedStyles.metricCardLabel}>Current SLO Achieved</span>
              <span
                className={clsx(
                  sharedStyles.metricCardValue,
                  statusClass
                )}
              >
                {formatPercent(sloData.achieved)}
              </span>
            </div>
            <ProgressTrack
              percent={sloData.achieved || 0}
              targetPercent={sloData.target}
              showTarget
            />
            <div className={sharedStyles.metricCardFooter}>
              <div className={sharedStyles.infoItem}>
                <span className={sharedStyles.infoLabel}>Bad time per device</span>
                <span className={sharedStyles.infoValue}>{sloData.violatedTime}</span>
              </div>
              <div className={sharedStyles.infoItem}>
                <span className={sharedStyles.infoLabel}>Allowed</span>
                <span className={sharedStyles.infoValue}>
                  {sloData.acceptableViolationTime}
                </span>
              </div>
            </div>
          </div>

          <div className={sharedStyles.metricCard}>
            <div className={sharedStyles.metricCardHeader}>
              <span className={sharedStyles.metricCardLabel}>Error Budget Left</span>
              <span className={clsx(sharedStyles.metricCardValue, statusClass)}>
                {formatPercent(sloData.errorBudgetLeft)}
              </span>
            </div>
            <ProgressTrack
              percent={Math.max(0, sloData.errorBudgetLeft || 0)}
            />
            <div className={sharedStyles.metricCardFooter}>
              <div className={sharedStyles.infoItem}>
                <span className={sharedStyles.infoLabel}>Status</span>
                <span className={clsx(sharedStyles.infoValue, statusClass)}>
                  {BUDGET_TEXT[sloData.status]}
                </span>
              </div>
              <div className={sharedStyles.infoItem}>
                <span className={sharedStyles.infoLabel}>Burn Rate</span>
                <span className={sharedStyles.infoValue}>
                  {sloData.burnRate === null ? 'N/A' : `${sloData.burnRate}x`}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className={sharedStyles.verticalDivider} aria-hidden />

      <div className={sharedStyles.column}>
        <div className={sharedStyles.columnHeader}>
          <Icon icon="ph:activity-bold" /> Rate Analysis
        </div>
        <div className={sharedStyles.rateGrid}>
          <div className={sharedStyles.rateCard}>
            <div className={sharedStyles.rateCardHeader}>
              <Icon icon="ph:chart-line-down-bold" /> Budget left (%)
            </div>
            <div className={sharedStyles.rateChartContainer} ref={burndownChartRef} />
          </div>
          <div className={sharedStyles.rateCard}>
            <div className={sharedStyles.rateCardHeader}>
              <Icon icon="ph:fire-bold" /> Burn rate per day
            </div>
            <div className={sharedStyles.rateChartContainer} ref={burnRateChartRef} />
          </div>
        </div>
        <div className={sharedStyles.infoBox}>
          <div className={sharedStyles.infoBoxContent}>
            <Icon icon="ph:info-bold" width={18} className={sharedStyles.infoIcon} />
            <p className={sharedStyles.infoText}>
              The error budget is the bad time the target allows this month so far. Burn rate 1x uses exactly that; above 1x the target is missed.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
