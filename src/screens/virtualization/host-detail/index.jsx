'use client';

import { getHost } from '@/networking/network-monitoring/virtualization-apis';
import { useLoader, usePolling } from '@/screens/ncm/shared/hooks';
import { formatDateTime } from '@/screens/ncm/shared/ncm-utils';
import { PageTabs } from '@/screens/ncm/shared/frame';
import { useParams, useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { DATASTORE_COLUMNS } from '../shared/columns';
import { CONNECTION, formatBytes, formatMhz, formatSpeed, formatUptime, formatYesNo, HEALTH, REFRESH_MS } from '../shared/format';
import { Page } from '../shared/frame';
import { EventList, VmList } from '../shared/paged-lists';
import { Badge, DateRangeNote, Facts, List, Meter, Panel } from '../shared/parts';
import { UsageCharts } from '../shared/usage-chart';
import styles from '../shared/virtualization.module.css';

const SENSOR_COLUMNS = [
  { key: 'name', label: 'Sensor', sortBy: (s) => s.name },
  { key: 'sensor_type', label: 'Type', sortBy: (s) => s.sensor_type,
    render: (s) => s.sensor_type?.replace('systemBoard', 'system board') || '—' },
  { key: 'status', label: 'Status', sortBy: (s) => s.status, render: (s) => <Badge states={HEALTH} value={s.status} /> },
  { key: 'reading', label: 'Value',
    render: (s) => (s.reading == null ? '—' : `${s.reading} ${(s.unit || '').replace('degrees C', '°C')}`) },
];

const NIC_COLUMNS = [
  { key: 'name', label: 'Adapter', sortBy: (n) => n.name },
  { key: 'kind', label: 'Kind', sortBy: (n) => n.kind,
    render: (n) => (n.kind === 'physical' ? 'Physical port' : 'VMkernel adapter') },
  { key: 'speed_mbps', label: 'Link',
    render: (n) => {
      if (n.kind !== 'physical') return '—';
      return n.speed_mbps ? `${n.speed_mbps / 1000} Gbit/s` : 'No link';
    } },
  { key: 'ip_address', label: 'IP address' },
  { key: 'mac_address', label: 'MAC address' },
  { key: 'mtu', label: 'MTU' },
  { key: 'driver', label: 'Driver' },
];

const Summary = ({ host }) => (
  <>
    <DateRangeNote>The usage charts show the selected period.</DateRangeNote>
    <div className={styles.columns}>
      <Panel title="Hardware" icon="lucide:server">
        <Facts
          facts={[
            ['Model', [host.vendor, host.model].filter(Boolean).join(' ')],
            ['Serial number', host.serial_number],
            ['Processor', host.cpu_model],
            ['Sockets, cores, threads', `${host.cpu_sockets ?? '—'}, ${host.cpu_cores ?? '—'}, ${host.cpu_threads ?? '—'}`],
            ['CPU use', <Meter key="cpu" used={host.cpu_used_mhz} total={host.cpu_total_mhz} format={formatMhz} />],
            ['CPU', `${formatMhz(host.cpu_used_mhz)} of ${formatMhz(host.cpu_total_mhz)}`],
            ['Memory use',
              <Meter key="memory" used={host.memory_used_bytes} total={host.memory_total_bytes} format={formatBytes} />],
            ['Memory', `${formatBytes(host.memory_used_bytes)} of ${formatBytes(host.memory_total_bytes)}`],
            ['Network in, out', `${formatSpeed(host.network_in_bps)}, ${formatSpeed(host.network_out_bps)}`],
          ]}
        />
      </Panel>
      <Panel title="Host" icon="lucide:info">
        <Facts
          facts={[
            ['vCenter', host.vcenter],
            ['Datacenter', host.datacenter],
            ['Cluster', host.cluster],
            ['IP address', host.ip_address],
            ['ESXi version', host.esxi_version && `${host.esxi_version}, build ${host.esxi_build}`],
            ['Started', formatDateTime(host.boot_time)],
            ['Uptime', formatUptime(host.boot_time)],
            ['In Device Monitoring', formatYesNo(host.monitored)],
          ]}
        />
      </Panel>
    </div>
    <UsageCharts kind="host" objectId={host.id} />
  </>
);

const HostDetail = () => {
  const router = useRouter();
  const id = Number(useParams().id);
  const [tab, setTab] = useState('summary');
  const loader = useLoader(() => getHost(id), [id]);
  usePolling(() => loader.reload(true), REFRESH_MS, true);
  const { data: host } = loader;
  const vmFilters = useMemo(() => ({ host_id: id }), [id]);
  const eventFilters = useMemo(
    () => ({ object_type: 'Host', object_name: host?.name, vcenter_id: host?.vcenter_id }),
    [host?.name, host?.vcenter_id]
  );

  return (
    <Page
      title={host?.name || 'Host'}
      icon="lucide:server"
      back="/virtualization/hosts"
      loader={loader}
      badges={host && (
        <>
          <Badge states={CONNECTION} value={host.connection_state} />
          <Badge states={HEALTH} value={host.status} />
          {host.in_maintenance && <Badge states={{ yes: { label: 'Maintenance', tone: 'medium' } }} value="yes" />}
        </>
      )}
      tabs={host && (
        <PageTabs
          value={tab}
          onChange={setTab}
          tabs={[
            { key: 'summary', label: 'Summary' },
            { key: 'vms', label: 'Virtual machines', count: host.vm_count },
            { key: 'sensors', label: 'Sensors', count: host.sensors.length },
            { key: 'nics', label: 'Network adapters', count: host.nics.length },
            { key: 'datastores', label: 'Datastores', count: host.datastores.length },
            { key: 'events', label: 'Events' },
          ]}
        />
      )}
    >
      {host && tab === 'summary' && <Summary host={host} />}
      {host && tab === 'vms' && <VmList filters={vmFilters} hide={['host']} />}
      {host && tab === 'sensors' && (
        <List columns={SENSOR_COLUMNS} rows={host.sensors} keyExtractor={(s) => s.name}
          defaultSort={{ key: 'sensor_type', dir: 'asc' }} emptyMessage="This host reports no sensors." />
      )}
      {host && tab === 'nics' && (
        <List columns={NIC_COLUMNS} rows={host.nics} keyExtractor={(n) => n.name}
          defaultSort={{ key: 'name', dir: 'asc' }} />
      )}
      {host && tab === 'datastores' && (
        <List columns={DATASTORE_COLUMNS} rows={host.datastores}
          onRowClick={(d) => router.push(`/virtualization/vms?datastore=${d.id}`)} />
      )}
      {host && tab === 'events' && <EventList filters={eventFilters} hide={['object_name']} />}
    </Page>
  );
};

export default HostDetail;
