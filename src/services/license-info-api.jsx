import { authApi } from './axios';

/**
 * License of THIS server (works on every deployment; enforced on client servers).
 *   GET  license/status            public: status (TRIAL, TRIAL_ENDED, ACTIVE, GRACE, READ_ONLY, SETUP),
 *                                  stage (agreement|setup|awaiting_key|active|invalid), trial, modules, request
 *   GET  license/info              signed in: limits with usage, modules, organization, agreement
 *   GET  license/agreement         public: license agreement {version, text}
 *   POST license/agreement/accept  accept the agreement (when the installer did not record it)
 *   GET  license/modules           public: modules that can be requested
 *   POST license/request           company/site/needs + modules -> request.req emailed to SNR
 *   POST license/request/send      send the request again
 *   GET  license/request/file      download request.req
 *   POST license/key               import license.lic from SNR (verified on this server)
 * Setup calls are open until a license is installed (first run, trial, trial ended); once licensed they need a
 * signed-in user. license/status leaves out contact details and the request when licensed and not signed in.
 */
export const licenseInfoApiService = {
  getStatus: async (refresh = false) =>
    (await authApi.get('license/status', { params: refresh ? { refresh: true } : {} })).data,
  getInfo: async (refresh = false) =>
    (await authApi.get('license/info', { params: refresh ? { refresh: true } : {} })).data,
  getAgreement: async () => (await authApi.get('license/agreement')).data,
  acceptAgreement: async (data) => (await authApi.post('license/agreement/accept', data)).data,
  getModules: async () => (await authApi.get('license/modules')).data,
  createRequest: async (data) => (await authApi.post('license/request', data, { timeout: 120000 })).data,
  createProjectRequest: async (data) => (await authApi.post('license/request/project', data, { timeout: 120000 })).data,
  importProject: async (projectFile) => (await authApi.post('license/project', { project_file: projectFile })).data,
  activateOnline: async () => (await authApi.post('license/activate-online', null, { timeout: 60000 })).data,
  resendRequest: async () => (await authApi.post('license/request/send', null, { timeout: 60000 })).data,
  downloadRequest: async () => (await authApi.get('license/request/file', { responseType: 'text' })).data,
  installKey: async (licenseText) => (await authApi.post('license/key', { license_key: licenseText })).data,
};

export default licenseInfoApiService;
