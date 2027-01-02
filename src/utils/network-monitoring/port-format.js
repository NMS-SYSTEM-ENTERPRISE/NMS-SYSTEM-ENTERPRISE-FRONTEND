// IANAifType numbers the device reports for a port -> name shown
const PORT_TYPES = {
  1: 'Other',
  6: 'Ethernet',
  24: 'Loopback',
  53: 'Virtual',
  117: 'Gigabit Ethernet',
  131: 'Tunnel',
  136: 'VLAN',
  161: 'Link aggregate (LAG)',
};

export const getPortTypeName = (type) => {
  if (type == null || type === '') return null;
  return PORT_TYPES[Number(type)] || `Type ${type}`;
};

const PORT_DOWN_STATES = ['down', 'lowerlayerdown', 'notpresent'];

// Link state of a port: Up, Down, or Unknown for every other state (testing, dormant, ...) and for none
export const getPortStatus = (status) => {
  const state = String(status || '').toLowerCase();
  if (state === 'up') return 'Up';
  return PORT_DOWN_STATES.includes(state) ? 'Down' : 'Unknown';
};

export const PORT_STATUS_COLORS = { Up: '#22c55e', Down: '#ef4444', Unknown: '#6b7280' };

// Errors or discards of a port, received and sent; null when the device reports neither
export const addPortCounts = (countIn, countOut) =>
  countIn == null && countOut == null ? null : (countIn || 0) + (countOut || 0);

// Current rate and link utilisation, e.g. "445.72 Mbps (2.23%)"; '—' when the API has neither
export const formatPortLoad = (rate, percent) => {
  if (!rate && percent == null) return '—';
  return percent != null ? `${rate || '—'} (${percent}%)` : rate;
};

// The port's real link speed, exactly as the switch reports it (ifHighSpeed): an up port shows
// its negotiated rate, e.g. "10.00 Gbps"; a down port has no link, which the switch reports as 0,
// so it shows "0". (This table is only shown for switches, so every row is a real port.)
export const formatPortSpeed = (port) => {
  if (!port) return null;
  return port.speed || '0';
};
