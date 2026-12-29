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
