/** What every kind of object looks like on the board, and when it is a problem. */

export const VIEWS = [
  { key: 'vms', kind: 'vm', label: 'Virtual machines' },
  { key: 'datastores', kind: 'datastore', label: 'Datastores', ids: 'datastore_ids' },
  { key: 'networks', kind: 'network', label: 'Networks', ids: 'network_ids' },
];

export const KIND_ICONS = {
  vcenter: 'lucide:cloud', datacenter: 'lucide:building', cluster: 'lucide:boxes', host: 'lucide:server',
  vm: 'lucide:monitor', datastore: 'lucide:database', network: 'lucide:network',
};

/** The words for the status marks */
export const STATUS_LABELS = {
  ok: 'Normal',
  warning: 'Warning or maintenance',
  critical: 'Critical or not connected',
  off: 'Switched off or unknown',
};
const getHealthStatus = (status) => (status in STATUS_LABELS ? status : 'off');
const STATUS_GETTERS = {
  vcenter: (v) => (!v.enabled || v.status === 'pending' ? 'off' : v.is_current ? 'ok' : 'critical'),
  datacenter: () => 'ok',
  cluster: (c) => getHealthStatus(c.status),
  host: (h) => {
    if (h.connection_state !== 'connected') return 'critical';
    return h.in_maintenance && h.status !== 'critical' ? 'warning' : getHealthStatus(h.status);
  },
  vm: (vm) => (vm.power_state === 'poweredOn' ? getHealthStatus(vm.status) : 'off'),
  datastore: (d) => (d.accessible === false ? 'critical' : getHealthStatus(d.status)),
  network: (n) => (n.accessible === false ? 'critical' : 'ok'),
};
export const getItemStatus = (kind, item) => STATUS_GETTERS[kind](item);

/** The link between a host and a datastore or network: the machines of the host that use it */
export const getLinkId = (kind, item, host) => `${kind}-${item.id}-host-${host.id}`;

export const getNodeId = (kind, item) => `${kind}-${item.id}`;

// The names the vCenter alarms use for the kinds
const ALARM_OBJECT_TYPES = { vm: 'VM', host: 'Host', cluster: 'Cluster', datastore: 'Datastore', network: 'Network', datacenter: 'Datacenter' };

/** The open alarms of one object: why it is yellow or red. */
export const getItemAlarms = (kind, item, alarms) =>
  alarms.filter((a) => a.object_type === ALARM_OBJECT_TYPES[kind] && a.object_name === item.name);
