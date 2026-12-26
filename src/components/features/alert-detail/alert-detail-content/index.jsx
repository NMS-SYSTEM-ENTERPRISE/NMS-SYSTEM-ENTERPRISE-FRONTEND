'use client';

import { Icon } from '@iconify/react';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { AlertDetailAccordion } from '@/components/features/alert-detail/alert-detail-accordion';
import { AlertDetailHeader } from '@/components/features/alert-detail/alert-detail-header';
import sharedStyles from '@/components/features/alert-detail/shared/styles.module.css';
import { AlertChart } from '@/components/features/alerts/alert-chart';
import { buildBarOption, isHourly } from '@/components/features/alerts/alert-chart/options';
import { NoDataFound } from '@/components/ui/no-data-found';
import { AlertDetailSkeleton } from '@/components/ui/skeleton-loaders/alerts-skeleton';
import { useDateRange } from '@/contexts/date-range';
import { useAlertDetail } from '@/hooks/alert-detail';
import { getAlertById, getAlertHistory } from '@/networking/network-monitoring/network-monitoring-apis';
import { ALERT_DETAIL_SECTIONS } from '@/utils/constants/alert-detail';
import { DEFAULT_DEVICE_STYLE, DEVICE_CATEGORY_STYLES } from '@/utils/constants/alerts';
import { formatDayTime } from '@/utils/time';

const REFRESH_INTERVAL = 30000;

const Section = ({ id, children }) => {
  const { openSections, toggleSection } = useAlertDetail();
  return (
    <AlertDetailAccordion {...ALERT_DETAIL_SECTIONS[id]} isOpen={openSections[id]} onToggle={() => toggleSection(id)}>
      {children}
    </AlertDetailAccordion>
  );
};

const Tile = ({ label, color, children }) => (
  <div className={sharedStyles.metricTile}>
    <span className={sharedStyles.metricLabel}>{label}</span>
    <span className={`${sharedStyles.metricValue} ${sharedStyles[`metricValue_${color}`] || ''}`}>{children}</span>
  </div>
);

const Meta = ({ label, children }) => (
  <div className={sharedStyles.metaItem}>
    <span className={sharedStyles.metaLabel}>{label}</span>
    <span className={sharedStyles.metaValue}>{children}</span>
  </div>
);

const Charts = ({ history }) => {
  const step = isHourly(history.perDay.map((item) => item.day)) ? 'HOUR' : 'DAY';
  const [count, minutes] = useMemo(() => {
    const steps = history.perDay.map((item) => item.day);
    return [
      buildBarOption(steps, history.perDay.map((item) => item.count), { name: 'Times happened', color: '#06b6d4' }),
      buildBarOption(steps, history.perDay.map((item) => item.minutes), { name: 'Minutes open', color: '#f97316', unit: 'min' }),
    ];
  }, [history]);
  return (
    <div className={sharedStyles.analyticsRow}>
      <div className={sharedStyles.chartContainer}>
        <span className={sharedStyles.chartName}>TIMES HAPPENED PER {step}</span>
        <AlertChart option={count} />
      </div>
      <div className={sharedStyles.chartContainer}>
        <span className={sharedStyles.chartName}>MINUTES OPEN PER {step}</span>
        <AlertChart option={minutes} />
      </div>
    </div>
  );
};

export const AlertDetailContent = () => {
  const { alertId } = useParams();
  const router = useRouter();
  const { hasDateRange, timeParams } = useDateRange(); // for the history; the alert itself is as it is now
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isOpen = true;
    const requestKey = JSON.stringify([alertId, timeParams]);
    const load = async () => {
      try {
        const [alert, history] = await Promise.all([getAlertById(alertId), getAlertHistory(alertId, timeParams)]);
        if (isOpen) setData({ alert, history, hasDateRange, requestKey });
      } catch (err) {
        console.error('Failed to load the alert:', err);
        if (!isOpen) return;
        setError(err);
        // A failed refresh keeps what is on the screen, but not the data of another alert or period
        setData((prev) => (prev?.requestKey === requestKey ? prev : null));
      }
    };
    load();
    const timer = setInterval(load, REFRESH_INTERVAL);
    return () => {
      isOpen = false;
      clearInterval(timer);
    };
  }, [alertId, hasDateRange, timeParams]);

  if (!data && !error) return <AlertDetailSkeleton />;

  if (!data) {
    const isMissing = error.detail === 'Alert not found';
    return (
      <div style={{ height: '100%', width: '100%', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <NoDataFound
          title={isMissing ? 'Alert Not Found' : 'Alert Not Loaded'}
          description={isMissing ? 'There is no alert with this number.' : 'The server did not answer. The screen tries again by itself.'}
          icon="mdi:database-off-outline"
        />
      </div>
    );
  }

  const { alert, history } = data;
  const period = data.hasDateRange ? 'the selected period' : `the last ${history.days} days`;
  const device = DEVICE_CATEGORY_STYLES[alert.category] || DEFAULT_DEVICE_STYLE;

  return (
    <div className={sharedStyles.alertDetail}>
      <AlertDetailHeader alertData={alert} />

      <div className={sharedStyles.contentArea}>
        <div className={sharedStyles.accordionContainer}>
          <Section id="summary">
            <div className={sharedStyles.statsRow}>
              <Tile label="ID">{alert.id}</Tile>
              <Tile label="STATUS" color={alert.isActive ? 'danger' : 'success'}>{alert.isActive ? 'ACTIVE' : 'CLEARED'}</Tile>
              <Tile label={`OCCURRENCES · ${data.hasDateRange ? 'SELECTED PERIOD' : `LAST ${history.days} DAYS`}`}>{history.occurrences}</Tile>
              <Tile label="DURATION">{alert.duration}</Tile>
            </div>
          </Section>

          <Section id="intelligence">
            <div className={sharedStyles.intelGrid}>
              <div className={sharedStyles.intelSection}>
                <span className={sharedStyles.intelTitle}>DEVICE AND CHECK</span>
                <div className={sharedStyles.metaGrid}>
                  <div className={sharedStyles.metaItem}>
                    <span className={sharedStyles.metaLabel}>Device</span>
                    <div className={sharedStyles.identityPill}>
                      <div className={sharedStyles.identityIconWrapper} style={{ color: device.color }}>
                        <Icon icon={device.icon} width={16} />
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span className={sharedStyles.identityName}>{alert.deviceName || alert.deviceIp}</span>
                        {alert.deviceName && alert.deviceName !== alert.deviceIp && (
                          <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>{alert.deviceIp}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <Meta label="Device category">{alert.category}</Meta>
                  <Meta label="Checked by">{alert.metric}</Meta>
                  <Meta label="Limit">{alert.threshold}</Meta>
                  {alert.instance && <Meta label="Port or part">{alert.instance}</Meta>}
                </div>
              </div>
              <div className={sharedStyles.intelSection}>
                <span className={sharedStyles.intelTitle}>THIS ALERT</span>
                <div className={sharedStyles.metaGrid}>
                  <Meta label="First seen">{formatDayTime(alert.firstSeen, { seconds: true })}</Meta>
                  <Meta label={alert.isActive ? 'Last seen' : 'Cleared'}>{formatDayTime(alert.lastSeen, { seconds: true })}</Meta>
                  <Meta label="Value">{alert.value}</Meta>
                  <Meta label="Ticket">{alert.incidentDetails || 'No ticket'}</Meta>
                  <Meta label="Acknowledged">{alert.acknowledged ? 'Yes' : 'No'}</Meta>
                </div>
              </div>
            </div>
          </Section>

          <Section id="analytics">
            <Charts history={history} />
          </Section>

          <Section id="history">
            {history.latest.length === 0 ? (
              <NoDataFound title="No Recent History" description={`This alert did not open in ${period}.`}
                icon="mdi:history" />
            ) : (
              <div className={sharedStyles.historyTimeline}>
                {history.latest.map((item) => (
                  <div key={item.id} className={sharedStyles.historyNode} onClick={() => router.push(`/alerts/${item.id}`)}
                    style={{ cursor: 'pointer' }}>
                    <div className={sharedStyles.timeTrack}>
                      <div className={sharedStyles.timelineMarker}>
                        <div className={sharedStyles.nodeDot} />
                        <div className={sharedStyles.timelinePulse} />
                      </div>
                      <span className={sharedStyles.nodeTime}>{formatDayTime(item.firstSeen, { seconds: true })}</span>
                    </div>
                    <div className={sharedStyles.eventCard}>
                      <div className={sharedStyles.eventHeader}>
                        <span className={sharedStyles.eventType}>{item.isActive ? 'OPEN' : 'CLEARED'}</span>
                      </div>
                      <div className={sharedStyles.nodeMsg}>
                        {item.isActive ? `Open for ${item.duration}` : `Open for ${item.duration}, cleared ${formatDayTime(item.lastSeen, { seconds: true })}`}
                      </div>
                      <div className={sharedStyles.eventMeta}>
                        <span className={sharedStyles.metaBadge}>{item.value}</span>
                        {item.incidentDetails && <span className={sharedStyles.metaBadge}>{item.incidentDetails}</span>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
};
