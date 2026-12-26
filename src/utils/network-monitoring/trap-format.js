export const formatTrapCount = (count) => (count === 1 ? 'Received once' : `Received ${count.toLocaleString()} times`);

/** The device name when it says more than the address, else the address. */
export const getTrapSourceName = (trap) => trap.deviceName || trap.source;
