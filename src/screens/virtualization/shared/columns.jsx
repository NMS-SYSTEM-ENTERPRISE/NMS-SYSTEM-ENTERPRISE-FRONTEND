/** Table columns that more than one Virtualization screen uses. */
import { formatDateTime } from '@/screens/ncm/shared/ncm-utils';
import { calculatePercent, formatBytes, formatMhz, formatUptime, HEALTH, POWER, SEVERITY } from './format';
import { Badge, Meter, TextLink } from './parts';
import styles from './virtualization.module.css';

export const getVmPath = (vm) => `/virtualization/vms/${vm.id}`;
export const getHostPath = (host) => `/virtualization/hosts/${host.id}`;

const VM_NAME = {
  key: 'name',
  label: 'Name',
  sortable: true,
  width: '15%',
  render: (vm) => (
    <>
      <span className={styles.name}>{vm.name}</span>
      {(vm.is_system || vm.is_template) && (
        <span className={styles.sub}>{vm.is_template ? 'Template' : 'Created by the vCenter'}</span>
      )}
    </>
  ),
};

/** Sorted by the API: every key with sortable is a sort value of GET /vms. */
export const VM_COLUMNS = [
  VM_NAME,
  {
    key: 'power_state', label: 'State', sortable: true, width: '132px',
    render: (vm) => <Badge states={POWER} value={vm.power_state} />,
  },
  { key: 'status', label: 'Status', width: '116px', render: (vm) => <Badge states={HEALTH} value={vm.status} /> },
  {
    key: 'host', label: 'Host', sortable: true,
    render: (vm) => (vm.host_id ? <TextLink href={getHostPath({ id: vm.host_id })}>{vm.host}</TextLink> : '—'),
  },
  { key: 'ip_address', label: 'IP address' },
  { key: 'guest_os', label: 'System', sortable: true },
  {
    key: 'cpu', label: 'CPU', sortable: true,
    render: (vm) => <Meter used={vm.cpu_used_mhz} total={vm.cpu_total_mhz} format={formatMhz} />,
  },
  {
    key: 'memory', label: 'Memory', sortable: true,
    render: (vm) => <Meter used={vm.memory_active_bytes} total={vm.memory_total_bytes} format={formatBytes} />,
  },
  { key: 'storage', label: 'Storage', sortable: true, render: (vm) => formatBytes(vm.storage_used_bytes) },
  { key: 'boot_time', label: 'Uptime', sortable: true, render: (vm) => formatUptime(vm.boot_time) },
  { key: 'snapshot_count', label: 'Snapshots', width: '116px' },
];

export const DATASTORE_COLUMNS = [
  { key: 'name', label: 'Name', sortBy: (d) => d.name, render: (d) => <span className={styles.name}>{d.name}</span> },
  { key: 'status', label: 'Status', render: (d) => <Badge states={HEALTH} value={d.status} /> },
  { key: 'datastore_type', label: 'Type', sortBy: (d) => d.datastore_type,
    render: (d) => (d.datastore_type === 'vsan' ? 'vSAN' : d.datastore_type) || '—' },
  { key: 'capacity_bytes', label: 'Capacity', sortBy: (d) => d.capacity_bytes,
    render: (d) => formatBytes(d.capacity_bytes) },
  { key: 'free_bytes', label: 'Free', sortBy: (d) => d.free_bytes, render: (d) => formatBytes(d.free_bytes) },
  { key: 'used', label: 'Used', sortBy: (d) => calculatePercent(d.capacity_bytes - d.free_bytes, d.capacity_bytes),
    render: (d) => <Meter used={d.capacity_bytes - d.free_bytes} total={d.capacity_bytes} format={formatBytes} /> },
  { key: 'provisioned_bytes', label: 'Provisioned', sortBy: (d) => d.provisioned_bytes,
    render: (d) => formatBytes(d.provisioned_bytes) },
  { key: 'host_count', label: 'Hosts', sortBy: (d) => d.host_count },
  { key: 'vm_count', label: 'VMs', sortBy: (d) => d.vm_count },
];

export const EVENT_COLUMNS = [
  { key: 'time', label: 'Time', width: '160px', render: (e) => formatDateTime(e.time) },
  { key: 'severity', label: 'Severity', width: '110px', render: (e) => <Badge states={SEVERITY} value={e.severity} /> },
  { key: 'message', label: 'Event', render: (e) => <span className={styles.name}>{e.message}</span> },
  { key: 'object_name', label: 'Object', width: '170px', render: (e) => e.object_name || '—' },
  { key: 'username', label: 'User', width: '230px' },
];
