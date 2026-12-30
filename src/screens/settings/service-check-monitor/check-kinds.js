/** The types of service checks. fields: what the type needs besides its target, as on the server */
export const CHECK_KINDS = {
  ping: { label: 'Ping', fields: [] },
  port: { label: 'TCP Port', fields: ['port'] },
  http: { label: 'HTTP', fields: ['port', 'path', 'expected_status'], defaultPort: '80' },
  https: {
    label: 'HTTPS',
    fields: ['port', 'path', 'expected_status', 'verify_certificate'],
    defaultPort: '443',
  },
  ssl: {
    label: 'SSL Certificate',
    fields: ['port', 'warn_days', 'verify_certificate'],
    defaultPort: '443',
  },
  dns: { label: 'DNS', fields: ['port', 'dns_server'], defaultPort: '53' },
};

/** 'https://portal.example.com/login', '10.0.0.5:22' */
export const formatTarget = ({ kind, target, port, path, dns_server }) => {
  if (kind === 'ping') return target;
  if (kind === 'dns') return `${target} (asked at ${dns_server})`;
  const host = target.includes(':') ? `[${target}]` : target;
  const isUsualPort = String(port) === CHECK_KINDS[kind].defaultPort;
  if (kind === 'http' || kind === 'https')
    return `${kind}://${host}${isUsualPort ? '' : `:${port}`}${path}`;
  return `${host}:${port}`;
};
