/** The three states of a ticket on the screen; each has one colour everywhere. The server's "Resolved" is shown as Closed. */
export const TICKET_STATUSES = [
  { id: 'open', label: 'Open', color: '#3b82f6', badgeClass: 'statusOpen' },
  { id: 'acknowledged', label: 'Acknowledged', color: '#eab308', badgeClass: 'statusProgress' },
  { id: 'closed', label: 'Closed', color: '#10b981', badgeClass: 'statusResolved' },
];
