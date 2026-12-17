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

export const portTypeName = (type) => {
  if (type == null || type === '') return null;
  return PORT_TYPES[Number(type)] || `Type ${type}`;
};

// Current rate and link utilisation, e.g. "445.72 Mbps (2.23%)"; '—' when the API has neither
export const portLoad = (rate, percent) => {
  if (!rate && percent == null) return '—';
  return percent != null ? `${rate || '—'} (${percent}%)` : rate;
};

// Link speed with the port's rated maximum: "10.00 Gbps (max 25.00 Gbps)"; a port without
// link has no speed, so only its maximum is shown: "No link (max 25.00 Gbps)"
export const portSpeed = (port) => {
  const { speed, max_speed: max } = port || {};
  if (speed) return max && max !== speed ? `${speed} (max ${max})` : speed;
  return max ? `No link (max ${max})` : null;
};
