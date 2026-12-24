/** What every kind of object looks like on the board, and when it is a problem. */

export const VIEWS = [
  { key: 'vms', kind: 'vm', label: 'Virtual machines' },
  { key: 'datastores', kind: 'datastore', label: 'Datastores', ids: 'datastore_ids' },
  { key: 'networks', kind: 'network', label: 'Networks', ids: 'network_ids' },
];

export const KIND_ICON = {
  vcenter: 'lucide:cloud', datacenter: 'lucide:building', cluster: 'lucide:boxes', host: 'lucide:server',
  vm: 'lucide:monitor', datastore: 'lucide:database', network: 'lucide:network',
};

/** The words for the status marks */
export const LOOKS = {
  ok: 'Normal',
  warning: 'Warning or maintenance',
  critical: 'Critical or not connected',
  off: 'Switched off or unknown',
};
const health = (status) => (status in LOOKS ? status : 'off');
const LOOK = {
  vcenter: (v) => (!v.enabled || v.status === 'pending' ? 'off' : v.is_current ? 'ok' : 'critical'),
  datacenter: () => 'ok',
  cluster: (c) => health(c.status),
  host: (h) => {
    if (h.connection_state !== 'connected') return 'critical';
    return h.in_maintenance && h.status !== 'critical' ? 'warning' : health(h.status);
  },
  vm: (vm) => (vm.power_state === 'poweredOn' ? health(vm.status) : 'off'),
  datastore: (d) => (d.accessible === false ? 'critical' : health(d.status)),
  network: (n) => (n.accessible === false ? 'critical' : 'ok'),
};
export const lookOf = (kind, item) => LOOK[kind](item);

/** The crossing of a host with a datastore or network: the machines of the host that use it */
export const crossingId = (kind, item, host) => `${kind}-${item.id}-host-${host.id}`;

export const idOf = (kind, item) => `${kind}-${item.id}`;

// The names the vCenter alarms use for the kinds
const ALARM_OBJECT = { vm: 'VM', host: 'Host', cluster: 'Cluster', datastore: 'Datastore', network: 'Network', datacenter: 'Datacenter' };

/** The open alarms of one object: why it is yellow or red. */
export const alarmsOf = (kind, item, alarms) =>
  alarms.filter((a) => a.object_type === ALARM_OBJECT[kind] && a.object_name === item.name);
