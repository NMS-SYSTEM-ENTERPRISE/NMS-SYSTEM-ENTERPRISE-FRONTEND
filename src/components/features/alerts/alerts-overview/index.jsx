'use client';

import { useMemo } from 'react';
import { AlertChart } from '@/components/features/alerts/alert-chart';
import { buildClassificationOption, buildPerDayOption, isHourly } from '@/components/features/alerts/alert-chart/options';
import { AlertsAccordion } from '@/components/features/alerts/alerts-accordion';
import sharedStyles from '@/components/features/alerts/shared/styles.module.css';
import { NoDataFound } from '@/components/ui/no-data-found';
import { AlertsOverviewSkeleton } from '@/components/ui/skeleton-loaders/alerts-skeleton';
import { useAlerts } from '@/hooks/alerts';
import { ALERT_CATEGORIES, ALERT_OVERVIEW_SECTIONS, CLEARED_ALERTS_TAB } from '@/utils/constants/alerts';

const TILES = [
  { label: 'ACTIVE ALERTS', value: (o) => o.active },
  { label: 'DOWN NODES', color: 'danger', value: (o) => o.severities.down },
  { label: 'CRITICAL ISSUES', color: 'danger', value: (o) => o.severities.critical },
  { label: 'MAJOR ISSUES', color: 'major', value: (o) => o.severities.major },
  { label: 'ACK RATE', color: 'success', value: (o) => (o.acknowledgedPercent === null ? '–' : `${o.acknowledgedPercent}%`) },
];

// With a date range: the alerts opened in it, and what became of them until now
const DATE_RANGE_TILES = [
  { label: 'ALERTS OPENED', value: (o) => Object.values(o.severities).reduce((sum, count) => sum + count, 0) },
  { label: 'STILL OPEN', color: 'danger', value: (o) => o.active },
  { label: 'STILL DOWN', color: 'danger', value: (o) => o.severities.down },
  { label: 'CLEARED', color: 'success', value: (o) => o.severities.info ?? 0 },
  TILES.at(-1),
];

const SEVERITY_ROWS = [
  { id: 'down', label: 'Down', marker: 'danger' },
  { id: 'critical', label: 'Critical', marker: 'critical' },
  { id: 'major', label: 'Major', marker: 'major' },
  { id: 'warning', label: 'Warning', marker: 'warning' },
];

const DATE_RANGE_SEVERITY_ROWS = [
  ...SEVERITY_ROWS.map((row) => ({ ...row, label: `${row.label}, still open` })),
  { ...CLEARED_ALERTS_TAB, marker: 'success' },
];

const Section = ({ id, badge, children }) => {
  const { openSections, toggleSection } = useAlerts();
  const section = ALERT_OVERVIEW_SECTIONS[id];
  return (
    <AlertsAccordion {...section} badge={badge || section.badge} isOpen={openSections[id]} onToggle={() => toggleSection(id)}>
      {children}
    </AlertsAccordion>
  );
};

const Charts = ({ overview, hasDateRange }) => {
  const [classification, perDay] = useMemo(
    () => [buildClassificationOption(overview.classification), buildPerDayOption(overview.perDay, overview.classification)],
    [overview]
  );
  const step = isHourly(overview.perDay.map((item) => item.day)) ? 'HOUR' : 'DAY';
  return (
    <div className={sharedStyles.chartsGrid}>
      <div className={sharedStyles.chartGroup}>
        <span className={sharedStyles.chartSubHeader}>{hasDateRange ? 'ALERTS BY TYPE · SELECTED PERIOD' : 'OPEN ALERTS BY TYPE'}</span>
        <AlertChart option={classification} />
      </div>
      <div className={sharedStyles.chartGroup}>
        <span className={sharedStyles.chartSubHeader}>
          {hasDateRange
            ? `ALERTS OPENED PER ${step} · SELECTED PERIOD`
            : `OPEN ALERTS BY START DAY · LAST ${overview.days} DAYS`}
        </span>
        <AlertChart option={perDay} />
      </div>
    </div>
  );
};

export const AlertsOverview = () => {
  const { activeTab, overview, hasFailed, hasDateRange } = useAlerts();

  if (!overview) {
    if (!hasFailed) return <AlertsOverviewSkeleton />;
    return (
      <div className={sharedStyles.emptyState}>
        <NoDataFound title="Alerts Not Loaded" description="The server did not answer. The screen tries again by itself."
          icon="mdi:database-off-outline" />
      </div>
    );
  }

  const tiles = hasDateRange ? DATE_RANGE_TILES : TILES;
  const severityRows = hasDateRange ? DATE_RANGE_SEVERITY_ROWS : SEVERITY_ROWS;
  const hasAlerts = overview.classification.length > 0;

  return (
    <div className={sharedStyles.accordionContainer}>
      <Section id="summary" badge={hasDateRange && 'SELECTED PERIOD'}>
        <div className={sharedStyles.statsRow}>
          {tiles.map(({ label, color, value }) => (
            <div key={label} className={sharedStyles.metricTile}>
              <span className={`${sharedStyles.metricLabel} ${sharedStyles[`metricLabel_${color}`] || ''}`}>{label}</span>
              <span className={`${sharedStyles.metricValue} ${sharedStyles[`metricValue_${color}`] || ''}`}>
                {value(overview)}
              </span>
            </div>
          ))}
        </div>
        {!hasAlerts && (
          <p className={sharedStyles.allClear}>
            {hasDateRange
              ? 'No alert of this type opened in the selected period.'
              : ALERT_CATEGORIES.find((tab) => tab.id === activeTab).empty}
          </p>
        )}
      </Section>

      <Section id="analytics">
        {hasAlerts ? (
          <Charts overview={overview} hasDateRange={hasDateRange} />
        ) : (
          <NoDataFound title={hasDateRange ? 'No Alerts' : 'No Open Alerts'}
            description={hasDateRange ? 'No alert of this type opened in the selected period.' : 'No alert of this type is open now.'}
            icon="mdi:chart-arc" />
        )}
      </Section>

      <Section id="categories">
        <div className={sharedStyles.categoriesGrid}>
          {overview.categories.map((category) => (
            <div key={category.name} className={sharedStyles.categoryTile}>
              <div className={sharedStyles.catHeader}>
                <span className={sharedStyles.catName}>{category.name}</span>
                <span className={sharedStyles.catTotal}>{category.total}</span>
              </div>
              <div className={sharedStyles.envTimeline}>
                {severityRows.map(({ id, label, marker }) => (
                  <div key={id} className={sharedStyles.envNode}>
                    <div className={`${sharedStyles.nodeMarker} ${sharedStyles[`nodeMarker_${marker}`]}`} />
                    <span className={sharedStyles.label}>{label}</span>
                    <span className={sharedStyles.val}>{category.severities[id] ?? 0}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
};
