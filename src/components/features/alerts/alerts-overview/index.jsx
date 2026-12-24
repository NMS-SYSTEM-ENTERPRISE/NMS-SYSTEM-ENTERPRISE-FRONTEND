'use client';

import { useMemo } from 'react';
import { AlertChart } from '@/components/features/alerts/alert-chart';
import { classificationOption, perDayOption } from '@/components/features/alerts/alert-chart/options';
import { AlertsAccordion } from '@/components/features/alerts/alerts-accordion';
import sharedStyles from '@/components/features/alerts/shared/styles.module.css';
import { NoDataFound } from '@/components/ui/no-data-found';
import { AlertsOverviewSkeleton } from '@/components/ui/skeleton-loaders/alerts-skeleton';
import { useAlerts } from '@/hooks/alerts';
import { ALERT_CATEGORIES, ALERT_OVERVIEW_SECTIONS } from '@/utils/constants/alerts';

const TILES = [
  { label: 'ACTIVE ALERTS', value: (o) => o.active },
  { label: 'DOWN NODES', color: 'danger', value: (o) => o.severities.down },
  { label: 'CRITICAL ISSUES', color: 'danger', value: (o) => o.severities.critical },
  { label: 'MAJOR ISSUES', color: 'major', value: (o) => o.severities.major },
  { label: 'ACK RATE', color: 'success', value: (o) => (o.acknowledgedPercent === null ? '–' : `${o.acknowledgedPercent}%`) },
];

const SEVERITY_ROWS = [
  { id: 'down', label: 'Down', marker: 'danger' },
  { id: 'critical', label: 'Critical', marker: 'critical' },
  { id: 'major', label: 'Major', marker: 'major' },
  { id: 'warning', label: 'Warning', marker: 'warning' },
];

const Section = ({ id, children }) => {
  const { openSections, toggleSection } = useAlerts();
  return (
    <AlertsAccordion {...ALERT_OVERVIEW_SECTIONS[id]} isOpen={openSections[id]} onToggle={() => toggleSection(id)}>
      {children}
    </AlertsAccordion>
  );
};

const Charts = ({ overview }) => {
  const [classification, perDay] = useMemo(
    () => [classificationOption(overview.classification), perDayOption(overview.perDay, overview.classification)],
    [overview]
  );
  return (
    <div className={sharedStyles.chartsGrid}>
      <div className={sharedStyles.chartGroup}>
        <span className={sharedStyles.chartSubHeader}>ALERT CLASSIFICATION · LAST {overview.days} DAYS</span>
        <AlertChart option={classification} />
      </div>
      <div className={sharedStyles.chartGroup}>
        <span className={sharedStyles.chartSubHeader}>ALERTS PER DAY · LAST {overview.days} DAYS</span>
        <AlertChart option={perDay} />
      </div>
    </div>
  );
};

export const AlertsOverview = () => {
  const { activeTab, overview, hasFailed } = useAlerts();

  if (!overview) {
    if (!hasFailed) return <AlertsOverviewSkeleton />;
    return (
      <div className={sharedStyles.emptyState}>
        <NoDataFound title="Alerts Not Loaded" description="The server did not answer. The screen tries again by itself."
          icon="mdi:database-off-outline" />
      </div>
    );
  }

  return (
    <div className={sharedStyles.accordionContainer}>
      <Section id="summary">
        <div className={sharedStyles.statsRow}>
          {TILES.map(({ label, color, value }) => (
            <div key={label} className={sharedStyles.metricTile}>
              <span className={`${sharedStyles.metricLabel} ${sharedStyles[`metricLabel_${color}`] || ''}`}>{label}</span>
              <span className={`${sharedStyles.metricValue} ${sharedStyles[`metricValue_${color}`] || ''}`}>
                {value(overview)}
              </span>
            </div>
          ))}
        </div>
        {overview.active === 0 && (
          <p className={sharedStyles.allClear}>{ALERT_CATEGORIES.find((tab) => tab.id === activeTab).empty}</p>
        )}
      </Section>

      <Section id="analytics">
        {overview.classification.length > 0 ? (
          <Charts overview={overview} />
        ) : (
          <NoDataFound title="No Alerts" description={`No alert of this type in the last ${overview.days} days.`}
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
                {SEVERITY_ROWS.map(({ id, label, marker }) => (
                  <div key={id} className={sharedStyles.envNode}>
                    <div className={`${sharedStyles.nodeMarker} ${sharedStyles[`nodeMarker_${marker}`]}`} />
                    <span className={sharedStyles.label}>{label}</span>
                    <span className={sharedStyles.val}>{category.severities[id]}</span>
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
