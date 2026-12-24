export const DEFAULT_AUDIT_FILTERS = {
  module: '',
  operationType: 'All',
  user: '',
  remoteIp: '',
  status: 'All',
  startDate: '',
  endDate: '',
};

export const AUDIT_FILTER_SIDEBAR_CONFIG = [
  { key: 'search', type: 'search' },
  {
    key: 'module',
    type: 'select',
    label: 'Module',
    options: [], // the modules found in the logs, filled in by AuditFilterSidebar
    placeholder: 'Select module',
  },
  {
    key: 'operationType',
    type: 'select',
    label: 'Operation Type',
    options: [
      { value: 'All', label: 'All' },
      { value: 'Create', label: 'Create' },
      { value: 'Update', label: 'Update' },
      { value: 'Modify', label: 'Modify' },
      { value: 'Delete', label: 'Delete' },
      { value: 'Login', label: 'Login' },
      { value: 'Logout', label: 'Logout' },
    ],
    placeholder: 'Select operation type',
  },
  {
    key: 'user',
    type: 'input',
    label: 'User',
    placeholder: 'Enter username',
  },
  {
    key: 'remoteIp',
    type: 'input',
    label: 'Remote IP',
    placeholder: 'Enter IP address',
  },
  {
    key: 'status',
    type: 'select',
    label: 'Status',
    options: [
      { value: 'All', label: 'All' },
      { value: 'Success', label: 'Success' },
      { value: 'Failed', label: 'Failed' },
    ],
    placeholder: 'Select status',
  },
  { key: 'startDate', type: 'input', inputType: 'date', label: 'From' },
  { key: 'endDate', type: 'input', inputType: 'date', label: 'To' },
];

const chosen = (value) => (value && value !== 'All' ? value : undefined);

/** The filters as the API expects them; a filter that is not used is left out. */
export const auditFilterParams = (filters, search) => ({
  search: search.trim() || undefined,
  module: chosen(filters.module),
  action: chosen(filters.operationType),
  user: filters.user.trim() || undefined,
  ip_address: filters.remoteIp.trim() || undefined,
  status: chosen(filters.status)?.toLowerCase(),
  start_date: filters.startDate || undefined,
  end_date: filters.endDate || undefined,
});
