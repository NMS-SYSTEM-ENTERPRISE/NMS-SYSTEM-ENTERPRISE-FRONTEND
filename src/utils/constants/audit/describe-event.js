const FAILURE_REASONS = {
  400: 'not accepted',
  401: 'not signed in',
  403: 'not allowed',
  404: 'not found',
  409: 'conflicts with existing data',
  422: 'wrong or missing data',
};

/** "Ncm" is stored for the Network Config module. */
export const formatModuleName = (name) => (name === 'Ncm' ? 'NCM' : name);

const ACRONYMS = /\b(sla|slo|snmp|ncm|mac|sms|ldap|ip)\b/gi;

const formatPathPart = (part) => {
  const text = part.replace(/[-_]+/g, ' ');
  return (text.charAt(0).toUpperCase() + text.slice(1)).replace(ACRONYMS, (word) => word.toUpperCase());
};

function decodePart(part) {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** What was changed, from the address: /api/v1/network-monitoring/alerts/16058/acknowledge -> "Alerts › 16058 › Acknowledge" */
export const describeEvent = ({ url, action, module, status_code: code }) => {
  const isLogin = action === 'Login';
  const path = (url || '').replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  const parts = path.split('/').filter(Boolean).slice(3).map(decodePart); // after /api/v1/<module>
  const subject = isLogin || action === 'Logout' ? action : parts.map(formatPathPart).join(' › ') || formatModuleName(module);
  if (!(code >= 400)) return subject;
  const reason = isLogin && [400, 401].includes(code) ? 'refused, check the username and password' : FAILURE_REASONS[code];
  return `${subject}: ${reason || (code >= 500 ? 'server error' : 'refused')} (${code})`;
};
