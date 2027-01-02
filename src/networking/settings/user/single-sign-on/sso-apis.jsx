import { authApi } from '@/services/axios';
import { BASE_URLS } from '@/services/config/base-urls';
import { SSO_ENDPOINTS } from './sso-endpoints';

export const getSsoConfigApi = async () =>
  authApi.get(SSO_ENDPOINTS.GET_CONFIG);

export const updateSsoConfigApi = async (data) =>
  authApi.put(SSO_ENDPOINTS.UPDATE_CONFIG, data);

export const resetSsoConfigApi = async () =>
  authApi.post(SSO_ENDPOINTS.RESET);

export const readSsoMetadataApi = async (file) =>
  authApi.postForm(SSO_ENDPOINTS.READ_METADATA, { file });

// ── The sign-in page ──

export const getSsoStatusApi = async () =>
  authApi.get(SSO_ENDPOINTS.STATUS);

export const startSsoSessionApi = async (token) =>
  authApi.post(SSO_ENDPOINTS.SESSION, { token });

/** Pages of the server, not requests: they open the company login, which then comes back to this page */
const getPageUrl = (endpoint) =>
  `${BASE_URLS.AUTH_API}${endpoint}?return_to=${encodeURIComponent(window.location.origin)}`;

export const getSsoLoginUrl = () => getPageUrl(SSO_ENDPOINTS.LOGIN);

export const getSsoLogoutUrl = () => getPageUrl(SSO_ENDPOINTS.LOGOUT);
