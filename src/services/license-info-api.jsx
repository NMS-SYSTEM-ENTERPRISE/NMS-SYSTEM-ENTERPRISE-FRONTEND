import { authApi } from './axios';

/**
 * License of THIS server (works on every deployment).
 *   GET /api/v1/license/status  public: deployment_mode, active, message, organization_code, valid_until, days_remaining
 *   GET /api/v1/license/info    signed in: limits with usage, modules, organization, masked key
 * On the management server (deployment_mode "central") the license is not enforced.
 */
export const licenseInfoApiService = {
  getStatus: async (refresh = false) => {
    const response = await authApi.get('license/status', { params: refresh ? { refresh: true } : {} });
    return response.data;
  },
  getInfo: async (refresh = false) => {
    const response = await authApi.get('license/info', { params: refresh ? { refresh: true } : {} });
    return response.data;
  },
};

export default licenseInfoApiService;
