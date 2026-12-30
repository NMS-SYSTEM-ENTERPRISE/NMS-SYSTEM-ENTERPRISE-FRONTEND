export const NMS_SERVER = 'NMS server';

const STATUS_BADGES = {
  UP: { variant: 'success', label: 'Up' },
  DOWN: { variant: 'danger', label: 'Down' },
};
export const getStatusBadge = (status) =>
  STATUS_BADGES[status] || { label: 'Unknown' };

/** Name and IP address in one line, for lists and search */
export const formatDevice = ({ name, ip_address }) =>
  name === ip_address ? name : `${name} (${ip_address})`;

/** Map: value of getKey -> its devices */
const groupDevices = (devices, getKey) => {
  const groups = new Map();
  devices.forEach((device) => {
    const key = getKey(device);
    if (groups.has(key)) groups.get(key).push(device);
    else groups.set(key, [device]);
  });
  return groups;
};

/** All devices that depend on this one, also through others */
export const findDevicesBehind = (devices, deviceId) => {
  const children = groupDevices(
    devices.filter(({ is_connected }) => is_connected),
    ({ parent_id }) => parent_id
  );
  const behind = [];
  const waiting = [deviceId];
  while (waiting.length) {
    const found = children.get(waiting.pop()) || [];
    behind.push(...found);
    waiting.push(...found.map(({ id }) => id));
  }
  return behind;
};

/** 'Switch: 19, CCTV: 13' */
export const formatTypes = (devices) =>
  [...groupDevices(devices, ({ device_type }) => device_type || 'No type')]
    .sort(([, a], [, b]) => b.length - a.length)
    .map(([type, { length }]) => `${type}: ${length}`)
    .join(', ');
