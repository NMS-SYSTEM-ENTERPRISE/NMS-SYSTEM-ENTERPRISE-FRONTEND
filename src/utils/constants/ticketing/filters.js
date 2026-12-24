import { TICKET_STATUSES } from './statuses';

const options = (names) => names.map((name) => ({ value: name, label: name }));

export const TICKET_PRIORITY_OPTIONS = options(['Low', 'Medium', 'High', 'Critical']);

export const UNASSIGNED = 'Unassigned';

export const DEFAULT_TICKETING_FILTERS = {
  status: '',
  priority: '',
  source: '',
  assignee: '',
  deviceName: '',
  deviceIp: '',
  createdFrom: '',
  createdTo: '',
};

export const TICKETING_FILTER_SIDEBAR_CONFIG = [
  {
    key: 'status',
    type: 'select',
    label: 'Status',
    options: TICKET_STATUSES.map(({ id, label }) => ({ value: id, label })),
    placeholder: 'All',
  },
  { key: 'priority', type: 'select', label: 'Priority', options: TICKET_PRIORITY_OPTIONS, placeholder: 'All' },
  {
    key: 'source',
    type: 'select',
    label: 'Created By',
    options: [
      { value: 'Automatic', label: 'An alert' },
      { value: 'Manual', label: 'A user' },
    ],
    placeholder: 'All',
  },
  {
    key: 'assignee',
    type: 'select',
    label: 'Assignee',
    options: [], // the users, filled in by TicketingFilterSidebar
    placeholder: 'All',
  },
  { key: 'deviceName', type: 'input', label: 'Device Name', placeholder: 'Enter device name' },
  { key: 'deviceIp', type: 'input', label: 'IP Address', placeholder: 'Enter IP address' },
  { key: 'createdFrom', type: 'input', inputType: 'date', label: 'Created From' },
  { key: 'createdTo', type: 'input', inputType: 'date', label: 'Created To' },
];

/** The filters as the API expects them; a filter that is not used is left out. */
export const ticketFilterParams = (filters, search) => ({
  search: search.trim() || undefined,
  status: filters.status === 'closed' ? 'finished' : filters.status || undefined,
  priority: filters.priority || undefined,
  source: filters.source || undefined,
  assignee: filters.assignee || undefined,
  device_name: filters.deviceName.trim() || undefined,
  device_ip: filters.deviceIp.trim() || undefined,
  created_from: filters.createdFrom ? `${filters.createdFrom}T00:00:00` : undefined,
  created_to: filters.createdTo ? `${filters.createdTo}T23:59:59.999` : undefined,
});
