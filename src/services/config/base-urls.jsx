/**
 * API base URL, resolved at runtime so the same build works on every server:
 *
 *  - NEXT_PUBLIC_API_URL (build time), e.g. http://192.168.10.38:8005/api/v1/
 *      use when the UI runs on another machine than the API (local development)
 *  - otherwise: the host the browser opened, on the API port
 *      (NEXT_PUBLIC_API_PORT, default 8005)
 *      management UI  http://192.168.10.38   ->  http://192.168.10.38:8005/api/v1/
 *      client UI      http://<client-ip>     ->  http://<client-ip>:8005/api/v1/
 */
const FALLBACK_HOST = '192.168.10.38'; // only used while rendering on the server (no window)
const API_PORT = process.env.NEXT_PUBLIC_API_PORT || '8005';

const resolveApiRoot = () => {
  const fixed = process.env.NEXT_PUBLIC_API_URL;
  if (fixed) return fixed.replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '');
  if (typeof window !== 'undefined' && window.location?.hostname) {
    const { protocol, hostname } = window.location;
    const host = hostname.includes(':') ? `[${hostname}]` : hostname; // IPv6 literal
    return `${protocol === 'https:' ? 'https:' : 'http:'}//${host}:${API_PORT}`;
  }
  return `http://${FALLBACK_HOST}:${API_PORT}`;
};

const API_ROOT = resolveApiRoot();
const AUTH_API = `${API_ROOT}/api/v1/`;

const BASE_URLS = {
  API_ROOT,
  AUTH_API,
  // NCM (Network Configuration Management) lives on the V2 portal of the same server
  NCM_API: `${API_ROOT}/api/v2/ncm/`,
  // Multi-Tenant Management (Organizations, Licenses) — management server only
  MULTI_TENANT_API: `${API_ROOT}/api/v1/multi-tenant/`,
};

export { BASE_URLS };
