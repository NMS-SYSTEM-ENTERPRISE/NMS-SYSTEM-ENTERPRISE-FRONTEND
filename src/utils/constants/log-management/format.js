export const formatLogTime = (timestamp) =>
  new Date(timestamp).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  });

// A cell that starts with one of these is run as a formula by Excel
const cell = (value) => {
  const text = String(value ?? '');
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

export const logsToCsv = (logs, names) =>
  [
    ['Time', 'Severity', 'Device', 'IP Address', 'Category', 'Event ID', 'Message'],
    ...logs.map((log) => [formatLogTime(log.timestamp), log.severity, names[log.source], log.source, log.category, log.eventId, log.text]),
  ].map((row) => row.map(cell).join(',')).join('\n');
