import { formatCsvCell } from '@/utils/csv';
import { formatDayTime } from '@/utils/time';

export const formatLogTime = (timestamp) => formatDayTime(timestamp, { seconds: true });

export const logsToCsv = (logs, names) =>
  [
    ['Time', 'Severity', 'Device', 'IP Address', 'Category', 'Event ID', 'Message'],
    ...logs.map((log) => [formatLogTime(log.timestamp), log.severity, names[log.source], log.source, log.category, log.eventId, log.text]),
  ].map((row) => row.map(formatCsvCell).join(',')).join('\n');
