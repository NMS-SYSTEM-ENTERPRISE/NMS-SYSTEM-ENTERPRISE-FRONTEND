const TEXT_OPERATORS = {
  is: 'is',
  is_not: 'is not',
  contains: 'contains',
  starts_with: 'starts with',
};
const IP_OPERATORS = { is: 'is', in_network: 'is in network' };

export const FIELD_LABELS = {
  type: 'Type',
  group: 'Group',
  vendor: 'Vendor',
  name: 'Name',
  hostname: 'Hostname',
  ip_address: 'IP address',
  model: 'Model',
  firmware: 'Firmware',
  description: 'Description (SNMP)',
};
/** The labels of the "match" values */
export const MATCH_LABELS = {
  all: 'All conditions',
  any: 'Any condition',
};

export const getOperators = (field) =>
  field === 'ip_address' ? IP_OPERATORS : TEXT_OPERATORS;

/** "Vendor is Aruba and Group contains core" */
export const describeRule = ({ match, conditions }) =>
  conditions
    .map(
      ({ field, operator, value }) =>
        `${FIELD_LABELS[field]} ${getOperators(field)[operator]} ${value}`
    )
    .join(match === 'all' ? ' and ' : ' or ');

const isIpAddress = (value) => {
  if (value.includes(':')) return /^[0-9a-f:.]+$/i.test(value);
  const parts = value.split('.');
  return (
    parts.length === 4 &&
    parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) < 256)
  );
};

const isNetwork = (value) => {
  const [address, length, ...rest] = value.split('/');
  return (
    !rest.length &&
    isIpAddress(address) &&
    /^\d{1,3}$/.test(length || '') &&
    Number(length) <= (address.includes(':') ? 128 : 32)
  );
};

/** The same rules as on the server; an empty text when the condition is fine */
export const findConditionError = ({ operator, field, value }) => {
  const text = value.trim();
  if (!text) return 'A value is required';
  if (operator === 'in_network')
    return isNetwork(text) ? '' : 'A network, such as 10.0.0.0/24';
  if (field === 'ip_address')
    return isIpAddress(text) ? '' : 'An IP address, such as 10.0.0.1';
  return '';
};
