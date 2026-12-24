import { TICKET_STATUSES } from './statuses';

const [open, acknowledged, closed] = TICKET_STATUSES;

export const TICKETING_SIDEBAR_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'mdi:view-dashboard-outline', color: '#22d3ee' },
  { id: 'all', label: 'All Tickets', icon: 'mdi:ticket-outline', color: '#f3f4f6' },
  { id: 'my-tickets', label: 'My Tickets', icon: 'mdi:account-outline', color: '#a78bfa' },
  { id: 'open', label: 'Open Tickets', icon: 'mdi:alert-circle-outline', color: open.color },
  { id: 'acknowledged', label: 'Acknowledged Tickets', icon: 'mdi:clock-outline', color: acknowledged.color },
  { id: 'closed', label: 'Closed Tickets', icon: 'mdi:check-circle-outline', color: closed.color },
];

export const DEFAULT_TICKETING_CATEGORY = 'dashboard';
