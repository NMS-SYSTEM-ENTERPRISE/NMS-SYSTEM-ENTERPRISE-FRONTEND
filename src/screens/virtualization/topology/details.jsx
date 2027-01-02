'use client';

import { formatClock } from '@/screens/ncm/shared/ncm-utils';
import ncm from '@/screens/ncm/shared/ncm.module.css';
import { IconButton } from '@/screens/ncm/shared/primitives';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { getHostPath, getVmPath } from '../shared/columns';
import {
  CONNECTION, formatBytes, formatCount, formatMhz, formatSpeed, formatYesNo, HEALTH, POWER, VCENTER_STATUS,
} from '../shared/format';
import { Badge, Facts, Meter, TextLink } from '../shared/parts';
import { StatusMark } from './board';
import { getItemAlarms, getItemStatus, KIND_ICONS, VIEWS } from './status';
import styles from './topology.module.css';

const formatNames = (items, ids) => items.filter((i) => ids.includes(i.id)).map((i) => i.name).join(', ');
const buildLoadFacts = (item, memory) => [
  ['CPU', <Meter key="cpu" used={item.cpu_used_mhz} total={item.cpu_total_mhz} format={formatMhz} />],
  ['Memory', <Meter key="memory" used={item[memory]} total={item.memory_total_bytes} format={formatBytes} />],
];
const buildTrafficFacts = (item) => [
  ['Network in', formatSpeed(item.network_in_bps)], ['Network out', formatSpeed(item.network_out_bps)],
  ['Disk traffic', item.disk_bps == null ? '—' : `${formatSpeed(item.disk_bps)} (${formatClock(item.disk_measured_at)})`],
];
const formatVmCount = (item) => `${item.vm_count} (${item.vms_powered_on} on)`;

/** What the panel shows: name of the kind, facts and the page with everything about the object */
const DETAILS_BY_KIND = {
  vcenter: (v) => ['vCenter', [
    ['Status', <Badge key="s" states={VCENTER_STATUS} value={v.status} />],
    ['Address', v.host], ['Version', v.version], ['Hosts', v.host_count], ['Virtual machines', v.vm_count],
  ], '/virtualization/vcenters'],
  datacenter: (d, data) => {
    const countInside = (list) => list.filter((i) => i.datacenter_id === d.id).length;
    return ['Datacenter', [
      ['Clusters', countInside(data.clusters)], ['Hosts', countInside(data.hosts)], ['Virtual machines', countInside(data.vms)],
    ]];
  },
  cluster: (c) => ['Cluster', [
    ['Status', <Badge key="s" states={HEALTH} value={c.status} />],
    ['Hosts', `${c.hosts_available ?? '—'} of ${c.host_count} available`], ['Virtual machines', formatVmCount(c)],
    ...buildLoadFacts(c, 'memory_used_bytes'),
    ['DRS', formatYesNo(c.drs_enabled)], ['HA', formatYesNo(c.ha_enabled)], ['vSAN', formatYesNo(c.vsan_enabled)],
  ], '/virtualization'],
  host: (h, data) => ['Host', [
    ['Connection', <Badge key="c" states={CONNECTION} value={h.connection_state} />],
    ['Status', <Badge key="s" states={HEALTH} value={h.status} />],
    ['Maintenance', formatYesNo(h.in_maintenance)],
    ['Model', [h.vendor, h.model].filter(Boolean).join(' ')], ['ESXi', h.esxi_version],
    ['Virtual machines', formatVmCount(h)], ...buildLoadFacts(h, 'memory_used_bytes'), ...buildTrafficFacts(h),
    ['Datastores', formatNames(data.datastores, h.datastore_ids)], ['Networks', formatNames(data.networks, h.network_ids)],
  ], getHostPath(h)],
  vm: (vm, data) => ['Virtual machine', [
    ['State', <Badge key="p" states={POWER} value={vm.power_state} />],
    ['Status', <Badge key="s" states={HEALTH} value={vm.status} />],
    ['Host', data.hosts.find((h) => h.id === vm.host_id)?.name],
    ['IP address', vm.ip_address], ['System', vm.guest_os], ['Processors', vm.cpu_count],
    ...buildLoadFacts(vm, 'memory_active_bytes'), ...buildTrafficFacts(vm), ['Storage', formatBytes(vm.storage_used_bytes)],
    ['Datastore', formatNames(data.datastores, vm.datastore_ids)], ['Network', formatNames(data.networks, vm.network_ids)],
  ], getVmPath(vm)],
  datastore: (d) => ['Datastore', [
    ['Status', <Badge key="s" states={HEALTH} value={d.status} />], ['Type', d.datastore_type === 'vsan' ? 'vSAN' : d.datastore_type],
    ['Used', <Meter key="u" used={d.capacity_bytes - d.free_bytes} total={d.capacity_bytes} format={formatBytes} />],
    ['Capacity', formatBytes(d.capacity_bytes)], ['Free', formatBytes(d.free_bytes)],
    ['Hosts', d.host_count], ['Virtual machines', d.vm_count],
  ], `/virtualization/vms?datastore=${d.id}`, 'Show its machines'],
  network: (n) => ['Network', [
    ['Type', n.kind === 'distributed' ? 'Distributed' : 'Standard'], ['Switch', n.switch_name], ['VLAN', n.vlan],
    ['Hosts', n.host_count], ['Virtual machines', n.vm_count],
  ], `/virtualization/vms?network=${n.id}`, 'Show its machines'],
};

const OpenAlarms = ({ node, alarms }) => {
  const openAlarms = getItemAlarms(node.kind, node.item, alarms);
  if (!openAlarms.length) return null;
  return (
    <div className={styles.alarms}>
      <strong>Open alarms</strong>
      {openAlarms.map((alarm) => (
        <div key={alarm.id}>
          <Badge states={HEALTH} value={alarm.severity} />
          <span>{alarm.name}{alarm.acknowledged && ' (acknowledged)'}</span>
        </div>
      ))}
      <TextLink href="/virtualization/alarms">Alarms &amp; Events</TextLink>
    </div>
  );
};

/** The machines on a datastore or network, host by host; only of one host when its link was clicked. */
const VmGroups = ({ node: { kind, item, data, host } }) => {
  const { ids } = VIEWS.find((v) => v.kind === kind);
  const connectedVms = data.vms.filter((vm) => vm[ids].includes(item.id));
  const groups = (host ? [host] : [...data.hosts, null])
    .map((h) => [h, connectedVms.filter((vm) => (h ? vm.host_id === h.id : !data.hosts.some((x) => x.id === vm.host_id)))])
    .filter(([, vms]) => vms.length > 0);
  return groups.map(([h, vms]) => (
    <div key={h?.id ?? 'none'} className={styles.group}>
      <h4>{h ? `${formatCount(vms.length, 'VM')} on ${h.name}` : 'On no host'}</h4>
      {vms.map((vm) => (
        <Link key={vm.id} href={getVmPath(vm)}>
          <StatusMark status={getItemStatus('vm', vm)} />
          {vm.name}
          <span className={styles.sub}>{vm.power_state === 'poweredOn' ? vm.ip_address || 'No IP address' : POWER[vm.power_state]?.label || 'State unknown'}</span>
        </Link>
      ))}
    </div>
  ));
};

export const Details = ({ node, onClose }) => {
  const [kind, facts, href, linkText = 'Open'] = DETAILS_BY_KIND[node.kind](node.item, node.data);
  return (
    <aside className={styles.details}>
      <div className={styles.detailsHead}>
        <Icon icon={KIND_ICONS[node.kind]} width={18} />
        <div>
          <strong>{node.item.name}</strong>
          <span>{kind}</span>
        </div>
        <IconButton small icon="lucide:x" title="Close" onClick={onClose} />
      </div>
      {!node.host && <Facts facts={facts} />}
      {VIEWS.some((v) => v.ids && v.kind === node.kind) && <VmGroups node={node} />}
      <OpenAlarms node={node} alarms={node.data.alarms} />
      {href && !node.host && <Link href={href} className={clsx(ncm.toolBtn, styles.open)}>{linkText}</Link>}
    </aside>
  );
};
