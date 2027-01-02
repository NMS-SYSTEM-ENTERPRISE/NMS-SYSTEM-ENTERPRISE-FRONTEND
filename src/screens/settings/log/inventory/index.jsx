'use client';

import { LoadError } from '@/components/features/settings/shared/load-error';
import { ActionCell } from '@/components/ui/action-cell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { getLogSourcesApi } from '@/networking/settings/log-setting-apis';
import { formatDayTime } from '@/utils/time';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from '../../snmp-trap/styles.module.css';
import { LogListPage } from '../log-list-page';
import { getLevelLabel } from '../severity-levels';
import { useLogItems } from '../use-log-items';

const REFRESH_MS = 60000;
const COLUMNS = [
  { key: 'name', label: 'Source' },
  { key: 'status', label: 'Status', width: '150px' },
  { key: 'last_received_at', label: 'Last message', width: '190px' },
  { key: 'count_24h', label: 'Logs (24h)', width: '110px' },
  { key: 'error_count_24h', label: 'Errors (24h)', width: '115px' },
  { key: 'profile_name', label: 'Collection Profile', width: '18%' },
  { key: 'actions', label: 'Actions', align: 'right', width: '110px' },
];
const STATUS = {
  receiving: { label: 'Receiving', variant: 'success' },
  silent: { label: 'Silent for 24 h', variant: 'warning' },
  not_stored: { label: 'Not stored', variant: 'neutral' },
  never: { label: 'Never sent', variant: 'neutral' },
};
const FILTERS = [
  { value: 'sending', label: 'Sources with logs', test: ({ last_received_at }) => !!last_received_at },
  { value: 'silent', label: 'Silent for 24 h', test: ({ status }) => status === 'silent' },
  { value: 'never', label: 'Never sent', test: ({ last_received_at }) => !last_received_at },
  { value: 'all', label: 'All', test: () => true },
];
const LABELS = {
  button: 'Add Log Source',
  search: 'Search name, IP, type or profile',
  emptyTitle: 'No log sources yet',
  emptyMessage: 'A device is listed here once it sends syslog to this server.',
};

const LogInventory = () => {
  const { data, loadError } = useLogItems(getLogSourcesApi, REFRESH_MS);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const router = useRouter();

  if (!data) return <LoadError text={loadError} />;

  // The busiest first, then by name
  const sources = [...data.items].sort(
    (a, b) => b.count_24h - a.count_24h || (a.name || a.ip).localeCompare(b.name || b.ip)
  );

  const renderCell = (source, { key }) => {
    switch (key) {
      case 'name':
        return (
          <>
            <span className={styles.table_name}>{source.name || source.ip}</span>
            <p className={styles.pageDescription}>
              {[source.name && source.ip, source.device_type || (source.ip === data.server_ip ? 'This NMS server' : 'Not a monitored device')]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </>
        );
      case 'status':
        return (
          <Badge variant={STATUS[source.status].variant}>
            {STATUS[source.status].label}
          </Badge>
        );
      case 'last_received_at':
        return source.last_received_at ? formatDayTime(source.last_received_at) : '-';
      case 'count_24h':
      case 'error_count_24h':
        return source[key].toLocaleString();
      case 'profile_name':
        return (
          <>
            {source.profile_name}
            <p className={styles.pageDescription}>
              Stores: {getLevelLabel(source.lowest_severity).toLowerCase()}
            </p>
          </>
        );
      case 'actions':
        return (
          <ActionCell
            actions={[
              {
                icon: 'mdi:eye-outline',
                title: source.last_received_at ? 'View logs' : 'No logs yet',
                variant: 'primary',
                onClick: () =>
                  router.push(`/log-management?source=${encodeURIComponent(source.ip)}`),
                disabled: !source.last_received_at,
              },
              {
                icon: 'mdi:cog',
                title: 'Collection profiles',
                onClick: () => router.push('/settings/log/collection-profile'),
              },
            ]}
          />
        );
      default:
        return source[key];
    }
  };

  return (
    <LogListPage
      loadError={loadError}
      title="Log Inventory"
      description="Every device and server that sends its log to this NMS, and the switches and servers that do not."
      labels={LABELS}
      onCreate={() => setIsHelpOpen(true)}
      items={sources}
      columns={COLUMNS}
      getKey={(source) => source.ip}
      renderCell={renderCell}
      getSearchTexts={({ name, ip, device_type, profile_name }) => [name, ip, device_type, profile_name]}
      filters={FILTERS}
      note="A quiet switch with nothing to report can be silent for a day without being broken."
    >
      <Modal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        title="Add Log Source"
        className={localStyles.form}
      >
        <p>
          A source is not added here: the device must send its log to this
          server. It is listed as soon as the first message arrives.
        </p>
        <ul className={localStyles.list}>
          <li>
            Syslog server: <strong>{data.server_ip || 'the address of this server'}</strong>
          </li>
          <li>
            Port: <strong>UDP 514</strong> (or 1514)
          </li>
          <li>
            Aruba CX switches: use the NCM template &quot;Aruba AOS-CX - send
            syslog to the NMS&quot;. Other devices: set the syslog server in
            their own settings.
          </li>
        </ul>
        <div className={localStyles.buttons}>
          <Button variant="secondary" onClick={() => setIsHelpOpen(false)}>
            Close
          </Button>
          <Button variant="cyan" onClick={() => router.push('/ncm/templates')}>
            Open NCM Templates
          </Button>
        </div>
      </Modal>
    </LogListPage>
  );
};

export default LogInventory;
