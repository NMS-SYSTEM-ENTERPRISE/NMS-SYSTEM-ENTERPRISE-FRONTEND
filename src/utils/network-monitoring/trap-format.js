export const trapDate = (time) =>
  new Date(time).toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });

export const trapTime = (time) =>
  new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export const timesReceived = (count) => (count === 1 ? 'Received once' : `Received ${count.toLocaleString()} times`);

/** The device name when it says more than the address, else the address. */
export const trapSender = (trap) => trap.deviceName || trap.source;
