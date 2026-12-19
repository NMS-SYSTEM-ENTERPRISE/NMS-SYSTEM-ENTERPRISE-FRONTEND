import { ROUTE_PATHS } from '@/utils/constants/route-paths';

// Generate cytoscape elements from topology data with connections

export const isNodeInViewMode = (device, viewMode) => {
  if (!viewMode || viewMode === 'all') return true;

  const typeStr = (device?.type || device?.category || '').toLowerCase();

  if (viewMode === 'network') {
    return ['router', 'switch', 'firewall', 'network', 'core'].some(kw => typeStr.includes(kw)) || typeStr === '';
  }

  if (viewMode === 'sdn') {
    return ['access-point', 'controller', 'manager', 'edge', 'sdn', 'ap'].some(kw => typeStr.includes(kw));
  }

  if (viewMode === 'cloud') {
    return ['region', 'cloud', 'server', 'database', 'topic', 'queue', 'vm', 'instance'].some(kw => typeStr.includes(kw));
  }

  // Dynamic category view modes from backend (e.g. 'switch', 'cctv', 'network_device')
  const normCategory = (device?.category || device?.type || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '_');
  if (!normCategory) return true;
  return normCategory === viewMode || normCategory.includes(viewMode);
};
export const generateElements = (data, viewMode) => {
  const nodes = [];
  const edges = [];
  const deviceMap = new Map();
  const addedEdges = new Set();

  const viewData = data?.views?.[viewMode] || data?.views?.all;

  // Build a lookup map of all detailed devices
  const detailedDevices = new Map();
  if (data?.devices && Array.isArray(data.devices)) {
    data.devices.forEach(device => {
      detailedDevices.set(device.id, device);
    });
  }

  // Try to parse from nested tree structure (New API format)
  const collectDevices = (node) => {
    if (!node) return;
    if (node.id && !node.id.startsWith('view-')) {
      const detailedDevice = detailedDevices.get(node.id) || {};

      // Filter by view mode dynamically if the API only gave us the 'all' view
      if (!isNodeInViewMode(detailedDevice, viewMode) && !isNodeInViewMode(node, viewMode)) {
        return;
      }

      if (!deviceMap.has(node.id)) {
        // Merge with detailed device info if available
        deviceMap.set(node.id, {
          ...detailedDevice,
          ...node, // node from view might have specific view-related data
          label: node.name || detailedDevice.name || detailedDevice.label,
        });
      }
    }
    (node.children || []).forEach(collectDevices);
  };

  collectDevices(viewData);

  if (deviceMap.size > 0) {
    deviceMap.forEach((device) => {
      nodes.push({ data: device });
    });

    // Use top-level connections array for edges if available
    if (data?.connections && Array.isArray(data.connections)) {
      data.connections.forEach((conn) => {
        if (deviceMap.has(conn.source) && deviceMap.has(conn.target)) {
          // Each backend connection is one physical link (reciprocals already
          // collapsed, parallel links kept distinct by port). Use its unique id so
          // every real link is drawn, including redundant/parallel ones.
          const edgeId = conn.id || `${conn.source}-${conn.target}-${conn.source_port}-${conn.target_port}`;
          if (!addedEdges.has(edgeId)) {
            addedEdges.add(edgeId);
            edges.push({
              data: {
                ...conn,
                id: edgeId,
                label: conn.bandwidth || conn.label,
                type: conn.link_type || conn.connection_type || conn.type,
              },
            });
          }
        }
      });
    } else {
      // Fallback to connection list on device nodes
      deviceMap.forEach((device) => {
        (device.connections || []).forEach((targetId) => {
          if (deviceMap.has(targetId)) {
            const edgeId = [device.id, targetId].sort().join('-');
            if (!addedEdges.has(edgeId)) {
              addedEdges.add(edgeId);
              edges.push({
                data: {
                  id: edgeId,
                  source: device.id,
                  target: targetId,
                },
              });
            }
          }
        });
      });
    }
  } else {
    // Fallback for flat array structure (Old API format)
    const viewDeviceIds = new Set();
    const collectViewDeviceIds = (node) => {
      if (!node) return;
      if (node.id) {
        viewDeviceIds.add(node.id);
      }
      (node.children || []).forEach(collectViewDeviceIds);
    };

    collectViewDeviceIds(viewData);

    (data?.devices || [])
      .filter((device) => viewDeviceIds.has(device.id))
      .forEach((device) => {
        nodes.push({
          data: {
            ...device,
            label: device.label || device.name,
          },
        });
        deviceMap.set(device.id, device);
      });

    (data?.connections || [])
      .filter((connection) => deviceMap.has(connection.source) && deviceMap.has(connection.target))
      .forEach((connection) => {
        const edgeId =
          connection.id ||
          `${connection.source}-${connection.target}-${connection.source_port}-${connection.target_port}`;
        if (!addedEdges.has(edgeId)) {
          addedEdges.add(edgeId);
          edges.push({
            data: {
              ...connection,
              id: edgeId,
              label: connection.bandwidth || connection.label,
              type: connection.link_type || connection.connection_type || connection.type,
            },
          });
        }
      });
  }

  return { nodes, edges };
};

// Single source of truth for matching any device type/category string to a canonical key
const DEVICE_TYPE_RULES = [
  ['group', (t) => t === 'group'],
  ['vendor', (t) => t === 'vendor'],
  ['cctv', (t) => t.includes('cctv') || t.includes('camera') || t.includes('ptz') || t.includes('anpr')],
  ['ups', (t) => t.includes('ups') || t.includes('battery')],
  ['switch', (t) => t.includes('switch')],
  ['router', (t) => t.includes('router')],
  ['firewall', (t) => t.includes('firewall')],
  ['gateway', (t) => t.includes('gateway')],
  ['server', (t) => t.includes('server') || t.includes('virtual machine') || t === 'vm' || t.includes('host')],
  ['access-point', (t) => t.includes('access') || t.includes('wifi') || t.includes('wireless') || t === 'ap'],
  ['printer', (t) => t.includes('printer')],
  ['cloud', (t) => t.includes('region') || t.includes('cloud')],
  ['database', (t) => t.includes('database') || t.includes('storage') || t.includes('nas') || t.includes('san') || t.includes('topic') || t.includes('queue')],
  ['controller', (t) => t.includes('controller') || t.includes('manager') || t.includes('edge')],
  ['network', (t) => t.includes('network')],
];

const resolveDeviceKind = (type) => {
  const t = String(type || '').trim().toLowerCase();
  if (!t) return 'default';
  const match = DEVICE_TYPE_RULES.find(([, pred]) => pred(t));
  return match ? match[0] : 'default';
};

const MDI_DEVICE_ICONS = {
  group: 'mdi:folder',
  vendor: 'mdi:domain',
  cctv: 'mdi:cctv',
  ups: 'mdi:battery-charging',
  switch: 'mdi:switch',
  router: 'mdi:router',
  firewall: 'mdi:security',
  gateway: 'mdi:gate',
  server: 'mdi:server',
  'access-point': 'mdi:access-point',
  printer: 'mdi:printer',
  cloud: 'mdi:cloud',
  database: 'mdi:database',
  controller: 'mdi:server-network',
  network: 'mdi:lan',
  default: 'mdi:devices',
};

export const getDeviceIconName = (type) => {
  const kind = resolveDeviceKind(type);
  return MDI_DEVICE_ICONS[kind] || MDI_DEVICE_ICONS.default;
};

const DASHBOARD_CATEGORY_BY_KIND = {
  cctv: 'CCTV',
  ups: 'UPS',
  cloud: 'Cloud',
  server: 'ServerApps',
  database: 'ServerApps',
  switch: 'Network',
  router: 'Network',
  firewall: 'Network',
  gateway: 'Network',
  'access-point': 'Network',
  controller: 'Network',
  network: 'Network',
  printer: 'Other',
};

export const getDeviceDashboardPath = (device) => {
  const rawIp = String(device?.ip || '').trim();
  const ip = rawIp.includes('/') ? rawIp.split('/')[0] : rawIp;
  if (!ip) return null;
  const kind = resolveDeviceKind(device?.type || device?.category);
  const routeCategory = DASHBOARD_CATEGORY_BY_KIND[kind] || 'Other';
  return ROUTE_PATHS.NET_WORK_MONITORING_DETAIL
    .replace(':category', encodeURIComponent(routeCategory))
    .replace(':deviceId', encodeURIComponent(ip));
};

// SVG Icons for devices (24x24 viewBox, colored dynamically by device status)
const DEVICE_ICONS = {
  router: (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${color}"><path d="M20.2 5.9l.8-.8C19.6 3.7 17.8 3 16 3s-3.6.7-5 2.1l.8.8C13 4.8 14.5 4.2 16 4.2s3 .6 4.2 1.7zm-.9.8c-.9-.9-2.1-1.4-3.3-1.4s-2.4.5-3.3 1.4l.8.8c.7-.7 1.6-1 2.5-1s1.8.3 2.5 1l.8-.8zM19 13h-2V9h-2v4H5c-1.1 0-2 .9-2 2v4c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2v-4c0-1.1-.9-2-2-2zM8 18H6v-2h2v2zm3.5 0h-2v-2h2v2zm3.5 0h-2v-2h2v2z"/></svg>`,
  switch: (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${color}"><path d="M8 11h8v2H8zm0-4h8v2H8zm0 8h8v2H8z"/><path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 14H4V6h16v12z"/></svg>`,
  firewall: (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${color}"><path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm6 9.09c0 4-2.55 7.7-6 8.83-3.45-1.13-6-4.82-6-8.83v-4.7l6-2.25 6 2.25v4.7z"/></svg>`,
  server: (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${color}"><path d="M4 6h16v2H4zm0 6h16v2H4zm0 6h16v2H4z"/><path d="M20 2H4c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 18H4V4h16v16z"/></svg>`,
  cctv: (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${color}"><path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/></svg>`,
  ups: (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${color}"><path d="M15.67 4H14V2h-4v2H8.33C7.6 4 7 4.6 7 5.33v15.33C7 21.4 7.6 22 8.33 22h7.33c.74 0 1.34-.6 1.34-1.33V5.33C17 4.6 16.4 4 15.67 4zM11 20v-5.5H9L13 7v5.5h2L11 20z"/></svg>`,
  'access-point': (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${color}"><path d="M1 9l2 2c4.97-4.97 13.03-4.97 18 0l2-2C16.93 2.93 7.08 2.93 1 9zm8 8l3 3 3-3c-1.65-1.66-4.34-1.66-6 0zm-4-4l2 2c2.76-2.76 7.24-2.76 10 0l2-2C15.14 9.14 8.87 9.14 5 13z"/></svg>`,
  printer: (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${color}"><path d="M19 8H5c-1.66 0-3 1.34-3 3v6h4v4h12v-4h4v-6c0-1.66-1.34-3-3-3zm-3 11H8v-5h8v5zm3-7c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-1-9H6v4h12V3z"/></svg>`,
  gateway: (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${color}"><path d="M6.99 11L3 15l3.99 4v-3H14v-2H6.99v-3zM21 9l-3.99-4v3H10v2h7.01v3L21 9z"/></svg>`,
  cloud: (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${color}"><path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z"/></svg>`,
  database: (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${color}"><path d="M12 2C6.48 2 2 4.02 2 6.5S6.48 11 12 11s10-2.02 10-4.5S17.52 2 12 2zm0 2c3.31 0 6 1.12 6 2.5S15.31 9 12 9 6 7.88 6 6.5 8.69 4 12 4zm0 16c-3.31 0-6-1.12-6-2.5V15c0 1.38 2.69 2.5 6 2.5s6-1.12 6-2.5v2.5c0 1.38-2.69 2.5-6 2.5zm0-5c-3.31 0-6-1.12-6-2.5V10c0 1.38 2.69 2.5 6 2.5s6-1.12 6-2.5v2.5c0 1.38-2.69 2.5-6 2.5z"/></svg>`,
  controller: (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${color}"><path d="M12 2L2 22h20L12 2zm0 3.5L18.5 20H5.5L12 5.5zM11 16h2v2h-2v-2zm0-6h2v4h-2v-4z"/></svg>`,
  network: (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${color}"><path d="M15 9H9v6h6V9zm-2 4h-2v-2h2v2zm8-2V9h-2V7c0-1.1-.9-2-2-2h-2V3h-2v2h-2V3H9v2H7c-1.1 0-2 .9-2 2v2H3v2h2v2H3v2h2v2c0 1.1.9 2 2 2h2v2h2v-2h2v2h2v-2h2c1.1 0 2-.9 2-2v-2h2v-2h-2v-2h2zm-4 6H7V7h10v10z"/></svg>`,
  default: (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${color}"><circle cx="12" cy="12" r="10"/></svg>`,
};

export const getIconDataUri = (type, status) => {
  let color = '#8e8e93'; // Default gray
  switch (status) {
    case 'online': color = '#4ade80'; break;
    case 'warning': color = '#fb923c'; break;
    case 'offline': color = '#f87171'; break;
    case 'group': color = '#60a5fa'; break;
  }

  const kind = resolveDeviceKind(type);
  const iconFunc = DEVICE_ICONS[kind] || DEVICE_ICONS.default;
  const svgString = iconFunc(color);
  const encoded = encodeURIComponent(svgString);
  return `data:image/svg+xml;utf8,${encoded}`;
};
