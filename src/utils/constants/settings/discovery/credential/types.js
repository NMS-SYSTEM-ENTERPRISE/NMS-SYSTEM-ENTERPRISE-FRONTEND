/**
 * Constants — what each credential type needs (Settings > Discovery > Credential Profile)
 */

// Port each type uses unless set; '' = none (Ping) or "try 443, then 80" (HTTP/HTTPS)
export const DEFAULT_PORTS = {
  Ping: '',
  'SNMP v1': '161',
  'SNMP v2c': '161',
  'SNMP v3': '161',
  SSH: '22',
  Telnet: '23',
  WMI: '135',
  VMware: '443',
  IPMI: '623',
  'HTTP/HTTPS': '',
};

export const CREDENTIAL_TYPES = Object.keys(DEFAULT_PORTS);
export const COMMUNITY_TYPES = ['SNMP v1', 'SNMP v2c'];
// Username and password required / optional (HTTP pages may need no login)
export const AUTH_TYPES = ['SNMP v3', 'SSH', 'Telnet', 'WMI', 'VMware', 'IPMI'];
export const OPTIONAL_AUTH_TYPES = ['HTTP/HTTPS'];

// SNMP v3 only
export const SECURITY_LEVELS = {
  noAuthNoPriv: 'No auth, no privacy',
  authNoPriv: 'Auth, no privacy',
  authPriv: 'Auth and privacy',
};

/** Rows saved before the level was stored: the passwords that are set tell it. */
export const getSecurityLevel = (credential) => {
  if (SECURITY_LEVELS[credential.security_level]) return credential.security_level;
  if (!credential.password) return 'noAuthNoPriv';
  return credential.privacy_password ? 'authPriv' : 'authNoPriv';
};
