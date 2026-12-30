import { formatTimeOfDay } from '@/utils/time';

export const DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const describeSchedule = ({
  schedule_type,
  schedule_interval,
  schedule_time,
  schedule_day,
}) => {
  switch (schedule_type) {
    case 'HOURLY':
      return schedule_interval === 1 ? 'Every hour' : `Every ${schedule_interval} hours`;
    case 'DAILY':
      return `Daily at ${formatTimeOfDay(schedule_time)}`;
    case 'WEEKLY':
      return `Every ${DAYS[schedule_day]} at ${formatTimeOfDay(schedule_time)}`;
    default:
      return 'Only by hand';
  }
};
