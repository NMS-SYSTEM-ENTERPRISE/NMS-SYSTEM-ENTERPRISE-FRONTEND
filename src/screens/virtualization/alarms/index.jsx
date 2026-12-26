'use client';

import { useDateRange } from '@/contexts/date-range';
import { getVCenterAlarms } from '@/networking/network-monitoring/virtualization-apis';
import { PageTabs } from '@/screens/ncm/shared/frame';
import { useLoader, usePolling, useUrlParams } from '@/screens/ncm/shared/hooks';
import ncm from '@/screens/ncm/shared/ncm.module.css';
import { formatDateTime } from '@/screens/ncm/shared/ncm-utils';
import { FilterSelect, FooterStat, SearchBox } from '@/screens/ncm/shared/primitives';
import { useMemo, useState } from 'react';
import { HEALTH, REFRESH_MS, SEVERITY } from '../shared/format';
import { Page } from '../shared/frame';
import { EventList } from '../shared/paged-lists';
import { Badge, List } from '../shared/parts';
import { useVCenters } from '../shared/vcenters';
import styles from '../shared/virtualization.module.css';

const ALARM_COLUMNS = [
  { key: 'severity', label: 'Severity', width: '120px', sortBy: (a) => a.severity,
    render: (a) => <Badge states={HEALTH} value={a.severity} /> },
  { key: 'name', label: 'Alarm', sortBy: (a) => a.name,
    render: (a) => (
      <>
        <span className={styles.name}>{a.name}</span>
        {a.description && <span className={styles.sub}>{a.description}</span>}
      </>
    ) },
  { key: 'object_name', label: 'Object', width: '180px', sortBy: (a) => a.object_name,
    render: (a) => `${a.object_type || ''} ${a.object_name || ''}`.trim() || '—' },
  { key: 'triggered_at', label: 'Since', width: '170px', sortBy: (a) => a.triggered_at,
    render: (a) => formatDateTime(a.triggered_at) },
  { key: 'acknowledged', label: 'Acknowledged', width: '200px',
    render: (a) => (a.acknowledged ? a.acknowledged_by || 'Yes' : 'No') },
];
const SEVERITY_OPTIONS = Object.entries(SEVERITY).map(([value, { label }]) => ({ value, label }));

const AlarmsAndEvents = () => {
  const { params, vcenterId } = useVCenters();
  const { hasDateRange, timeParams } = useDateRange();
  const [url, setUrl] = useUrlParams();
  const [eventLoader, setEventLoader] = useState(null);
  const alarmLoader = useLoader(
    () => getVCenterAlarms({ ...params, ...timeParams }).then((rows) => ({ rows, vcenterId, timeParams })),
    [vcenterId, timeParams]
  );
  usePolling(() => alarmLoader.reload(true), REFRESH_MS, true);
  const isEventsTab = url.tab === 'events';
  const filters = useMemo(
    () => ({
      vcenter_id: vcenterId || undefined,
      search: url.search || undefined,
      severity: url.severity || undefined,
    }),
    [vcenterId, url.search, url.severity]
  );
  // Alarms of another period must not stay when the new ones could not be loaded
  const { data, error } = alarmLoader;
  const isOtherSelection = data?.vcenterId !== vcenterId || data?.timeParams !== timeParams;
  const alarms = error && isOtherSelection ? null : data?.rows;

  return (
    <Page
      title="Alarms & Events"
      icon="lucide:bell"
      loader={isEventsTab ? eventLoader : alarmLoader}
      tabs={
        <PageTabs
          value={isEventsTab ? 'events' : 'alarms'}
          onChange={(tab) => setUrl({ tab: tab === 'events' ? tab : null, search: null, severity: null })}
          tabs={[
            { key: 'alarms', label: 'Open alarms', count: alarms?.length },
            { key: 'events', label: 'Events' },
          ]}
        />
      }
      filters={isEventsTab && (
        <div className={styles.filters}>
          <SearchBox value={url.search} onChange={(search) => setUrl({ search })}
            placeholder="Search event, object or user" />
          <FilterSelect value={url.severity} onChange={(severity) => setUrl({ severity })}
            options={SEVERITY_OPTIONS} placeholder="All severities" />
        </div>
      )}
      status={isEventsTab
        ? eventLoader?.data && <FooterStat value={eventLoader.data.total} label="events" />
        : alarms && <FooterStat value={alarms.length} label="open alarms" />}
    >
      {isEventsTab ? (
        <EventList filters={filters} onLoader={setEventLoader} />
      ) : (
        <>
          {hasDateRange && (
            <p className={ncm.adminNote}>Alarms that were raised in the selected period and are still open.</p>
          )}
          {(!error || alarms) && (
            <List columns={ALARM_COLUMNS} rows={alarms} isLoading={alarmLoader.loading && !alarms}
              emptyTitle="No open alarms"
              emptyMessage={hasDateRange
                ? 'No alarm of the selected period is still open.'
                : 'The vCenter reports no problem.'}
              emptyIcon="lucide:circle-check" />
          )}
        </>
      )}
    </Page>
  );
};

export default AlarmsAndEvents;
