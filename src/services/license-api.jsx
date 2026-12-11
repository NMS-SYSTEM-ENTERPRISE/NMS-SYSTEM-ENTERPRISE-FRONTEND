import { createAxiosInstance } from './axios';
import { BASE_URLS } from './config/base-urls';

// Base: <server>/api/v1/multi-tenant/  — license routes live under /licenses/licenses
const licenseApi = createAxiosInstance(BASE_URLS.MULTI_TENANT_API);
const LICENSES = '/licenses/licenses';

/**
 * License API (management server, Multi-Tenant - Licenses)
 * One license per organization (validity, modules, limits, servers). Servers get signed license files from the SNR License Generator.
 */
export const licenseApiService = {
  /** params: { page, page_size (≤100), status (ACTIVE|EXPIRED|REVOKED|SUSPENDED), organization_id, search }
   *  Rows include organization_code, company_name, installations_used, days_remaining. */
  listLicenses: async (params = {}) => {
    const response = await licenseApi.get(LICENSES, { params });
    return response.data;
  },

  /** Licensable modules: [{ key, label, default }] */
  getModules: async () => {
    const response = await licenseApi.get('/licenses/modules');
    return response.data;
  },

  getLicenseByOrganization: async (organizationId) => {
    const response = await licenseApi.get(`${LICENSES}/by-organization/${organizationId}`);
    return response.data;
  },

  /** data: { organization_id, max_devices, max_users, max_installations, max_concurrent_sessions, valid_days, modules } */
  createLicense: async (data) => {
    const response = await licenseApi.post(LICENSES, data);
    return response.data;
  },

  /** Partial update. valid_days extends validity; status: 'ACTIVE' (reactivate) | 'SUSPENDED'. */
  updateLicense: async (licenseId, data) => {
    const response = await licenseApi.patch(`${LICENSES}/${licenseId}`, data);
    return response.data;
  },

  revokeLicense: async (licenseId, reason) => {
    const response = await licenseApi.post(`${LICENSES}/${licenseId}/revoke`, { reason });
    return response.data;
  },

  /** Email the license key + installation steps (to the organization's email unless `to` is given). */
  sendLicenseEmail: async (licenseId, to = null) => {
    const response = await licenseApi.post(`${LICENSES}/${licenseId}/send-email`, to ? { to } : null);
    return response.data;
  },
};

export default licenseApiService;
