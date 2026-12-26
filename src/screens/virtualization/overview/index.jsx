'use client';

import { getVCenterAlarms, getVirtualizationOverview } from '@/networking/network-monitoring/virtualization-apis';
import { useLoader, usePolling } from '@/screens/ncm/shared/hooks';
import { formatClock, formatDateTime } from '@/screens/ncm/shared/ncm-utils';
import { Icon } from '@iconify/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getVmPath } from '../shared/columns';
import { formatBytes, formatCount, formatMhz, formatYesNo, HEALTH, REFRESH_MS } from '../shared/format';
import { Page } from '../shared/frame';
import { Badge, DateRangeNote, List, Meter, Panel, TextLink } from '../shared/parts';
import { UsageCharts } from '../shared/usage-chart';
import { useVCenters } from '../shared/vcenters';
import styles from '../shared/virtualization.module.css';

const CapacityPanel = ({ title, icon, used, total, format }) => (
  <Panel title={title} icon={icon}>
    <div className={styles.capacityMain}>
      {format(used)} <span>used of {format(total)}</span>
    </div>
    <Meter wide used={used} total={total} format={format} />
    <div className={styles.capacityFoot}>
      <span>Free: {format(total - used)}</span>
    </div>
  </Panel>
);

const CountTile = ({ href, icon, label, value, sub }) => (
  <Link href={href} className={styles.count}>
    <span className={styles.countLabel}>
      <Icon icon={icon} width={15} />
      {label}
    </span>
    <span className={styles.countValue}>{value}</span>
    <span className={styles.countSub}>{sub}</span>
  </Link>
);

const CLUSTER_COLUMNS = [
  { key: 'name', label: 'Cluster', sortBy: (c) => c.name },
  { key: 'status', label: 'Status', render: (c) => <Badge states={HEALTH} value={c.status} /> },
  { key: 'hosts', label: 'Hosts', render: (c) => `${c.hosts_available ?? '—'} of ${c.host_count} available` },
  { key: 'vms', label: 'VMs', render: (c) => `${c.vm_count} (${c.vms_powered_on} on)` },
  { key: 'cpu', label: 'CPU',
    render: (c) => <Meter used={c.cpu_used_mhz} total={c.cpu_total_mhz} format={formatMhz} /> },
  { key: 'memory', label: 'Memory',
    render: (c) => <Meter used={c.memory_used_bytes} total={c.memory_total_bytes} format={formatBytes} /> },
  { key: 'drs_enabled', label: 'DRS', render: (c) => formatYesNo(c.drs_enabled) },
  { key: 'ha_enabled', label: 'HA', render: (c) => formatYesNo(c.ha_enabled) },
  { key: 'vsan_enabled', label: 'vSAN', render: (c) => formatYesNo(c.vsan_enabled) },
];

const buildTopColumns = (label, used, total, format) => [
  { key: 'name', label: 'Virtual machine', render: (vm) => <span className={styles.name}>{vm.name}</span> },
  { key: 'used', label, render: (vm) => <Meter used={vm[used]} total={vm[total]} format={format} /> },
  { key: 'amount', label: 'Used', render: (vm) => `${format(vm[used])} of ${format(vm[total])}` },
];
const TOP_CPU_COLUMNS = buildTopColumns('CPU', 'cpu_used_mhz', 'cpu_total_mhz', formatMhz);
const TOP_MEMORY_COLUMNS = buildTopColumns('Memory', 'memory_active_bytes', 'memory_total_bytes', formatBytes);

const ALARM_COLUMNS = [
  { key: 'severity', label: 'Severity', width: '120px', render: (a) => <Badge states={HEALTH} value={a.severity} /> },
  { key: 'name', label: 'Alarm' },
  { key: 'object_name', label: 'Object', render: (a) => `${a.object_type || ''} ${a.object_name || ''}`.trim() || '—' },
  { key: 'triggered_at', label: 'Since', width: '170px', render: (a) => formatDateTime(a.triggered_at) },
];

const formatAlarmCounts = ({ alarms_critical: critical, alarms_warning: warning }) =>
  [critical && `${critical} critical`, warning && formatCount(warning, 'warning')].filter(Boolean).join(', ') || 'None open';

const VirtualizationOverview = () => {
  const router = useRouter();
  const { params, vcenterId } = useVCenters();
  const loader = useLoader(
    () =>
      Promise.all([getVirtualizationOverview(params), getVCenterAlarms(params)]).then(([overview, alarms]) => ({
        ...overview,
        alarms,
      })),
    [vcenterId]
  );
  usePolling(() => loader.reload(true), REFRESH_MS, true);
  const { data } = loader;

  return (
    <Page
      title="Overview"
      icon="lucide:layout-grid"
      loader={loader}
      status={loader.updatedAt && <span>Updated {formatClock(loader.updatedAt)}</span>}
    >
      {data && (
        <>
          <DateRangeNote>The usage charts show the selected period.</DateRangeNote>
          <div className={styles.capacity}>
            <CapacityPanel title="CPU" icon="lucide:cpu" format={formatMhz}
              used={data.totals.cpu_used_mhz} total={data.totals.cpu_total_mhz} />
            <CapacityPanel title="Memory" icon="lucide:memory-stick" format={formatBytes}
              used={data.totals.memory_used_bytes} total={data.totals.memory_total_bytes} />
            <CapacityPanel title="Storage" icon="lucide:database" format={formatBytes}
              used={data.totals.storage_used_bytes} total={data.totals.storage_total_bytes} />
          </div>
          <div className={styles.counts}>
            <CountTile href="/virtualization/hosts" icon="lucide:server" label="Hosts" value={data.counts.hosts}
              sub={`${data.counts.hosts_connected} connected`} />
            <CountTile href="/virtualization/vms" icon="lucide:monitor" label="Virtual machines" value={data.counts.vms}
              sub={[
                `${data.counts.vms_powered_on} on`,
                `${data.counts.vms_powered_off} off`,
                data.counts.vms_suspended && `${data.counts.vms_suspended} suspended`,
              ].filter(Boolean).join(', ')} />
            <CountTile href="/virtualization/vms?snapshots=1" icon="lucide:camera" label="Snapshots"
              value={data.counts.snapshots} sub="Show the machines" />
            <CountTile href="/virtualization/datastores" icon="lucide:database" label="Datastores"
              value={data.counts.datastores} sub={formatCount(data.counts.clusters, 'cluster')} />
            <CountTile href="/virtualization/networks" icon="lucide:network" label="Networks"
              value={data.counts.networks} sub={formatCount(data.counts.datacenters, 'datacenter')} />
            <CountTile href="/virtualization/alarms" icon="lucide:bell" label="Alarms"
              value={data.counts.alarms_critical + data.counts.alarms_warning} sub={formatAlarmCounts(data.counts)} />
          </div>
          <UsageCharts kind={vcenterId ? 'vcenter' : 'all'} objectId={vcenterId || undefined} />
          <Panel title="Clusters" icon="lucide:boxes">
            <List columns={CLUSTER_COLUMNS} rows={data.clusters} emptyMessage="There is no cluster." />
          </Panel>
          <div className={styles.columns}>
            <Panel title="Highest CPU use" icon="lucide:cpu">
              <List columns={TOP_CPU_COLUMNS} rows={data.top_cpu} onRowClick={(vm) => router.push(getVmPath(vm))} />
            </Panel>
            <Panel title="Highest memory use" icon="lucide:memory-stick">
              <List columns={TOP_MEMORY_COLUMNS} rows={data.top_memory} onRowClick={(vm) => router.push(getVmPath(vm))} />
            </Panel>
          </div>
          <Panel title="Open alarms" icon="lucide:bell"
            actions={<TextLink href="/virtualization/alarms">Alarms & events</TextLink>}>
            <List columns={ALARM_COLUMNS} rows={data.alarms} emptyTitle="No open alarms"
              emptyMessage="The vCenter reports no problem." emptyIcon="lucide:circle-check" />
          </Panel>
        </>
      )}
    </Page>
  );
};

export default VirtualizationOverview;
