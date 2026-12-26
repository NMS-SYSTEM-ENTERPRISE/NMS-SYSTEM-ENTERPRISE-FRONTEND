// UPS value colours, shared by the device list and the UPS detail page.
// Battery charge is good when high; output load is bad when high.

export const getBatteryColor = (percent) => {
  if (percent == null) return '#64748b';
  if (percent >= 50) return '#22c55e';
  if (percent >= 20) return '#f59e0b';
  return '#ef4444';
};

export const getLoadColor = (percent) => {
  if (percent == null) return '#64748b';
  if (percent > 80) return '#ef4444';
  if (percent > 60) return '#f59e0b';
  return '#3b82f6';
};

// Minutes as "6 h" / "1 h 30 m" / "45 m"; null when the UPS does not report it
export const formatRuntime = (minutes) => {
  if (minutes == null) return null;
  const m = Math.round(minutes);
  if (m < 60) return `${m} m`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} m` : `${m / 60} h`;
};

// A number with its unit, or null when the UPS does not report it
export const formatWithUnit = (value, unit, digits = 1) =>
  value == null ? null : `${Number(value).toFixed(digits).replace(/\.0+$/, '')} ${unit}`;
