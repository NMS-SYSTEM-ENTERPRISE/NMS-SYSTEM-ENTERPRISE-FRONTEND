import { groupLabel, groupsOf } from '@/utils/constants/service-level';

// What a policy applies to: one of these fields is filled
export const SCOPES = [
  { value: 'device_types', label: 'Device types' },
  { value: 'device_groups', label: 'Device groups' },
  { value: 'device_ips', label: 'Single devices' },
];

export const scopeOf = (policy) =>
  [...SCOPES].reverse().find(({ value }) => policy[value]?.length)?.value || SCOPES[0].value;

/** The choices of a scope. options: what the devices offer; used: kept even if its devices are gone. */
export const choicesOf = (scope, options, used) => {
  const choices = {
    device_types: options.types.map(({ name }) => ({ value: name, label: name })),
    device_groups: groupsOf(options.types).map((group) => ({ value: group, label: groupLabel(group) })),
    device_ips: options.devices.map(({ ip, name }) => ({ value: ip, label: `${name} (${ip})` })),
  }[scope];
  const known = new Set(choices.map(({ value }) => value));
  return [...choices, ...used.filter((value) => !known.has(value)).map((value) => ({ value, label: value }))];
};
