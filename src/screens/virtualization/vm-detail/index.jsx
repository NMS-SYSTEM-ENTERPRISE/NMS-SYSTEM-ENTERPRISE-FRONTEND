'use client';

import { getVm } from '@/networking/network-monitoring/virtualization-apis';
import { PageTabs } from '@/screens/ncm/shared/frame';
import { useLoader, usePolling } from '@/screens/ncm/shared/hooks';
import { formatDateTime, timeAgo } from '@/screens/ncm/shared/ncm-utils';
import { NotAdmin } from '@/screens/ncm/shared/admin';
import ncm from '@/screens/ncm/shared/ncm.module.css';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { getHostPath } from '../shared/columns';
import { formatBytes, formatMhz, formatSpeed, formatToolsStatus, formatUptime, formatYesNo, HEALTH, POWER, REFRESH_MS } from '../shared/format';
import { Page } from '../shared/frame';
import { EventList } from '../shared/paged-lists';
import { Badge, DateRangeNote, Facts, List, Meter, Panel, TextLink } from '../shared/parts';
import { UsageCharts } from '../shared/usage-chart';
import styles from '../shared/virtualization.module.css';
import { PowerActions } from './power-actions';

const DISK_COLUMNS = [
  { key: 'name', label: 'Disk' },
  { key: 'capacity_bytes', label: 'Size', sortBy: (d) => d.capacity_bytes,
    render: (d) => formatBytes(d.capacity_bytes) },
  { key: 'thin', label: 'Provisioning', render: (d) => (d.thin == null ? '—' : d.thin ? 'Thin' : 'Thick') },
  { key: 'datastore', label: 'Datastore' },
  { key: 'file_path', label: 'File', render: (d) => <span className={styles.name}>{d.file_path || '—'}</span> },
];
const VOLUME_COLUMNS = [
  { key: 'path', label: 'Partition', sortBy: (v) => v.path },
  { key: 'capacity_bytes', label: 'Size', sortBy: (v) => v.capacity_bytes,
    render: (v) => formatBytes(v.capacity_bytes) },
  { key: 'free_bytes', label: 'Free', sortBy: (v) => v.free_bytes, render: (v) => formatBytes(v.free_bytes) },
  { key: 'used', label: 'Used', sortBy: (v) => (v.capacity_bytes - v.free_bytes) / v.capacity_bytes,
    render: (v) => <Meter used={v.capacity_bytes - v.free_bytes} total={v.capacity_bytes} format={formatBytes} /> },
];
const NIC_COLUMNS = [
  { key: 'name', label: 'Adapter' },
  { key: 'network', label: 'Network' },
  { key: 'connected', label: 'Connected', render: (n) => formatYesNo(n.connected) },
  { key: 'ip_addresses', label: 'IP addresses', render: (n) => <span className={styles.name}>{n.ip_addresses || '—'}</span> },
  { key: 'mac_address', label: 'MAC address' },
  { key: 'adapter_type', label: 'Type' },
];
const SNAPSHOT_COLUMNS = [
  { key: 'name', label: 'Snapshot', sortBy: (s) => s.name,
    render: (s) => (
      <>
        <span className={styles.name}>{s.name}</span>
        {s.is_current && <span className={styles.sub}>The machine runs on this one</span>}
      </>
    ) },
  { key: 'description', label: 'Description' },
  { key: 'parent', label: 'Made after' },
  { key: 'created_at', label: 'Created', sortBy: (s) => s.created_at,
    render: (s) => `${formatDateTime(s.created_at)} (${timeAgo(s.created_at)})` },
];

const Summary = ({ vm }) => (
  <>
    <DateRangeNote>The usage charts show the selected period.</DateRangeNote>
    <div className={styles.columns}>
      <Panel title="Resources" icon="lucide:cpu">
        <Facts
          facts={[
            ['Processors', vm.cpu_count && `${vm.cpu_count} (${vm.cpu_cores_per_socket ?? '—'} cores per socket)`],
            ['CPU use', <Meter key="cpu" used={vm.cpu_used_mhz} total={vm.cpu_total_mhz} format={formatMhz} />],
            ['CPU', `${formatMhz(vm.cpu_used_mhz)} of ${formatMhz(vm.cpu_total_mhz)}`],
            ['CPU reserved', formatMhz(vm.cpu_reserved_mhz)],
            ['Memory', formatBytes(vm.memory_total_bytes)],
            ['Memory use by the guest', <Meter key="memory" used={vm.memory_active_bytes} total={vm.memory_total_bytes} format={formatBytes} />],
            ['Memory taken on the host', formatBytes(vm.memory_used_bytes)],
            ['Memory reserved', formatBytes(vm.memory_reserved_bytes)],
            ['Network in, out', `${formatSpeed(vm.network_in_bps)}, ${formatSpeed(vm.network_out_bps)}`],
            ['Storage used', formatBytes(vm.storage_used_bytes)],
            ['Storage provisioned', formatBytes(vm.storage_provisioned_bytes)],
          ]}
        />
      </Panel>
      <Panel title="Virtual machine" icon="lucide:info">
        <Facts
          facts={[
            ['Guest system', vm.guest_os],
            ['Host name', vm.hostname],
            ['IP address', vm.ip_address],
            ['VMware Tools', formatToolsStatus(vm)],
            ['Runs on host', vm.host_id && <TextLink href={getHostPath({ id: vm.host_id })}>{vm.host}</TextLink>],
            ['Cluster', [vm.cluster, vm.datacenter].filter(Boolean).join(', ')],
            ['Folder', vm.folder],
            ['Started', vm.boot_time && `${formatDateTime(vm.boot_time)} (${formatUptime(vm.boot_time)})`],
            ['Created', formatDateTime(vm.created_at)],
            ['In Device Monitoring', formatYesNo(vm.monitored)],
            ['Notes', vm.notes],
          ]}
        />
      </Panel>
    </div>
    <UsageCharts kind="vm" objectId={vm.id} />
  </>
);

const VmDetail = () => {
  const id = Number(useParams().id);
  const [tab, setTab] = useState('summary');
  const loader = useLoader(() => getVm(id), [id]);
  usePolling(() => loader.reload(true), REFRESH_MS, true);
  const { data: vm } = loader;
  const eventFilters = useMemo(
    () => ({ object_type: 'VM', object_name: vm?.name, vcenter_id: vm?.vcenter_id }),
    [vm?.name, vm?.vcenter_id]
  );
  const snapshots = useMemo(() => {
    const names = Object.fromEntries((vm?.snapshots || []).map((s) => [s.moid, s.name]));
    return vm?.snapshots.map((s) => ({ ...s, parent: names[s.parent_moid] }));
  }, [vm]);

  return (
    <Page
      title={vm?.name || 'Virtual machine'}
      icon="lucide:monitor"
      back="/virtualization/vms"
      loader={loader}
      badges={vm && (
        <>
          <Badge states={POWER} value={vm.power_state} />
          <Badge states={HEALTH} value={vm.status} />
        </>
      )}
      actions={vm && <PowerActions vm={vm} reload={loader.reload} />}
      tabs={vm && (
        <PageTabs
          value={tab}
          onChange={setTab}
          tabs={[
            { key: 'summary', label: 'Summary' },
            { key: 'disks', label: 'Disks', count: vm.disks.length },
            { key: 'nics', label: 'Network adapters', count: vm.nics.length },
            { key: 'snapshots', label: 'Snapshots', count: vm.snapshots.length },
            { key: 'events', label: 'Events' },
          ]}
        />
      )}
    >
      <NotAdmin>
        <p className={ncm.adminNote}>Only administrators can start, stop or restart a virtual machine.</p>
      </NotAdmin>
      {vm && tab === 'summary' && <Summary vm={vm} />}
      {vm && tab === 'disks' && (
        <>
          <Panel title="Virtual disks" icon="lucide:hard-drive">
            <List columns={DISK_COLUMNS} rows={vm.disks} keyExtractor={(d) => d.name}
              emptyMessage="This machine has no disk." />
          </Panel>
          <Panel title="Partitions in the guest system" icon="lucide:folder">
            <List columns={VOLUME_COLUMNS} rows={vm.volumes} keyExtractor={(v) => v.path}
              defaultSort={{ key: 'path', dir: 'asc' }}
              emptyMessage="Only known while VMware Tools is running in the machine." />
          </Panel>
        </>
      )}
      {vm && tab === 'nics' && (
        <List columns={NIC_COLUMNS} rows={vm.nics} keyExtractor={(n) => n.name}
          emptyMessage="This machine has no network adapter." />
      )}
      {vm && tab === 'snapshots' && (
        <List columns={SNAPSHOT_COLUMNS} rows={snapshots} keyExtractor={(s) => s.moid}
          defaultSort={{ key: 'created_at', dir: 'asc' }} emptyTitle="No snapshots"
          emptyMessage="This machine has no snapshots." />
      )}
      {vm && tab === 'events' && <EventList filters={eventFilters} hide={['object_name']} />}
    </Page>
  );
};

export default VmDetail;
