import sharedStyles from '@/components/features/ticketing/shared/styles.module.css';
import { TICKET_STATUSES } from '@/utils/constants/ticketing';

const PRIORITY_CLASS = {
  Critical: 'priorityCritical',
  High: 'priorityHigh',
  Medium: 'priorityMedium',
  Low: 'priorityLow',
};

export const getStatusClass = (status) => 
  sharedStyles[TICKET_STATUSES.find(({ label }) => label === status)?.badgeClass];
export const getPriorityClass = (priority) => sharedStyles[PRIORITY_CLASS[priority]];
