/**
 * How the values of a discovery profile are read (Settings > Discovery > Discovery Profile)
 */

// Shown wherever a profile has no credential
export const PING_ONLY_TEXT =
  'No credential chosen: this profile only pings the addresses and lists the ones that answer.';

/** 'Core switches · SNMP v2c' */
export const getCredentialLabel = ({ name, type }) => `${name} · ${type}`;

/** The name of the uploaded file: the server puts 12 characters and '_' before it */
export const getCsvFileName = (path) =>
  path.split('/').pop().replace(/^[0-9a-f]{12}_/, '');

/** Due, but not picked up by the discovery engine yet (it looks every 30 seconds) */
export const isWaitingToStart = ({ status, next_run_at, end_date }) =>
  ['Scheduled', 'Idle'].includes(status) &&
  (!next_run_at || new Date(next_run_at) <= new Date()) &&
  (!end_date || new Date(end_date) > new Date());

/** The filter buttons of the Discovered Devices window; an empty value asks for every device */
export const DEVICE_STATUS_FILTERS = [
  {
    value: '',
    label: 'All',
    help: 'Commissioned: in monitoring. Not commissioned: found by discovery, not in monitoring yet.',
  },
  {
    value: 'Commissioned',
    label: 'Commissioned',
    help: 'These devices are in monitoring. Device Monitoring shows if they are up or down now.',
  },
  {
    value: 'Not commissioned',
    label: 'Not commissioned',
    help: 'These devices are not in monitoring yet. Select and commission them to start monitoring. A device without a tick box did not answer the last scan.',
  },
];
