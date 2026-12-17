// Ping latency from the API (whole ms; 0 = the reply came in under 1 ms). null: not measured.
export const formatLatency = (ms) => {
  if (ms == null) return '-';
  return ms < 1 ? '< 1 ms' : `${ms} ms`;
};
