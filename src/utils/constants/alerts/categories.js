/** The tabs of the Alert Center. The id is the `source` of the alerts API; Flap View has its own list. */
export const ALERT_CATEGORIES = [
  {
    id: 'metric', name: 'Metric', icon: 'mdi:chart-line', title: 'Metric Alerts',
    empty: 'All devices answer the ping, and CPU, memory and the disks of the NMS server are below their limits.',
  },
  {
    id: 'log', name: 'Log', icon: 'mdi:text-box', title: 'Log Alerts',
    empty: 'No device sent a syslog message with severity error or worse in the last hour.',
  },
  {
    id: 'flow', name: 'Flow', icon: 'mdi:chart-timeline-variant', title: 'Flow Alerts',
    empty: 'Every switch that sends flow data is still sending it.',
  },
  {
    id: 'trap', name: 'Trap', icon: 'mdi:alert-octagon', title: 'Trap Alerts',
    empty: 'No critical or major SNMP trap is open.',
  },
  {
    id: 'netroute', name: 'NetRoute', icon: 'mdi:routes', title: 'NetRoute Alerts',
    empty: 'The traceroutes reach the devices and the destinations of Settings > NetRoute.',
  },
  {
    id: 'virtualization', name: 'Virtualization', icon: 'lucide:boxes', title: 'Virtualization Alerts',
    empty: 'Every vCenter is read, its hosts are connected, its datastores have space and no critical alarm waits for someone.',
  },
  {
    id: 'server', name: 'Server', icon: 'mdi:server', title: 'Server Alerts',
    empty: 'Every watched process and service runs, and every watched file and directory is as expected.',
  },
  {
    id: 'service', name: 'Service', icon: 'mdi:check-circle', title: 'Service Alerts',
    empty: 'Every service check answers, and no checked certificate ends soon.',
  },
  {
    id: 'flap', name: 'Flap View', icon: 'mdi:swap-vertical', title: 'Flapping Alerts',
    empty: 'No alert keeps opening and closing.',
  },
];

export const FLAP_TAB = 'flap';

/** Device category (from the API) -> icon and colour of the device badge */
export const DEVICE_CATEGORY_STYLES = {
  Network: { icon: 'mdi:lan', color: '#60a5fa' },
  CCTV: { icon: 'mdi:cctv', color: '#2dd4bf' },
  UPS: { icon: 'mdi:lightning-bolt', color: '#fb923c' },
  'Server & Apps': { icon: 'mdi:server', color: '#c084fc' },
};
export const DEFAULT_DEVICE_STYLE = { icon: 'mdi:sitemap-outline', color: '#94a3b8' };
