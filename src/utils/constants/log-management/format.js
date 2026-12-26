import { formatDayTime } from '@/utils/time';

export const formatLogTime = (timestamp) => formatDayTime(timestamp, { seconds: true });

// A cell that starts with one of these is run as a formula by Excel
const formatCsvCell = (value) => {
  const text = String(value ?? '');
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

export const logsToCsv = (logs, names) =>
  [
    ['Time', 'Severity', 'Device', 'IP Address', 'Category', 'Event ID', 'Message'],
    ...logs.map((log) => [formatLogTime(log.timestamp), log.severity, names[log.source], log.source, log.category, log.eventId, log.text]),
  ].map((row) => row.map(formatCsvCell).join(',')).join('\n');
