// sessionStorage key: the device list URL (category, group) a device page was opened from
export const LIST_URL_KEY = 'nms-device-list-url';

export const CATEGORY_CONFIGS = {
  'Server & Apps': {
    icon: 'mdi:server',
    color: 'var(--color-chart-cyan)',
  },
  CCTV: {
    icon: 'mdi:cctv',
    color: 'var(--color-chart-yellow)',
  },
  Network: {
    icon: 'mdi:lan',
    color: 'var(--color-chart-blue)',
  },
  UPS: {
    icon: 'mdi:battery-charging',
    color: 'var(--color-chart-orange)',
  },
  // Devices whose type is not known yet (or Printer): set the type with the device's Edit button
  Other: {
    icon: 'mdi:devices',
    color: 'var(--color-text-secondary)',
  },
  /*
  SDN: {
    icon: 'mdi:network',
    color: 'var(--color-chart-violet)',
  },
  Cloud: {
    icon: 'mdi:cloud',
    color: 'var(--color-chart-green)',
    ...
  },
  'Service Check': { ... },
  Virtualization: { ... },
  HCI: { ... },
  Storage: { ... },
  'Container Orchestration': { ... },
  Service: { ... },
  Process: { ... },
  Container: { ... },
  Interface: { ... },
  'WAN Link': { ... },
  */
};

export const NETWORK_DETAIL_TABS = ['Overview', 'Interface'];
