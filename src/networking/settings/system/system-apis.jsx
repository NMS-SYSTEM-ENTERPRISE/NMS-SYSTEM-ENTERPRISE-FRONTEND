import { authApi } from '@/services/axios';

const SYSTEM = 'system-settings/';

export const getTwoFactorApi = async () => authApi.get(`${SYSTEM}tfa/`);
export const saveTwoFactorApi = async (data) => authApi.put(`${SYSTEM}tfa/`, data);
export const resetTwoFactorApi = async () => authApi.post(`${SYSTEM}tfa/reset`);

export const getDataRetentionApi = async () => authApi.get(`${SYSTEM}data-retention/`);
export const saveDataRetentionApi = async (data) => authApi.put(`${SYSTEM}data-retention/`, data);
export const resetDataRetentionApi = async () => authApi.post(`${SYSTEM}data-retention/reset`);
export const getArchiveApi = async () => authApi.get(`${SYSTEM}data-retention/archive`);
export const restoreArchiveFileApi = async (name) => authApi.post(`${SYSTEM}data-retention/archive/${name}/restore`);

// place: 'login' (login page) or 'menu' (side menu)
export const getLogosApi = async () => authApi.get(`${SYSTEM}rebranding/`);
export const uploadLogoApi = async (place, file) => {
  const form = new FormData();
  form.append('file', file);
  return authApi.put(`${SYSTEM}rebranding/${place}`, form);
};
export const removeLogoApi = async (place) => authApi.delete(`${SYSTEM}rebranding/${place}`);

export const getDeploymentApi = async () => authApi.get(`${SYSTEM}deployment/`);

export const getMacAddressesApi = async ({ search, deviceType, page, limit }) => {
  const params = new URLSearchParams({ page, limit });
  search.forEach((word) => params.append('search', word));
  if (deviceType) params.append('device_type', deviceType);
  return authApi.get(`${SYSTEM}mac-address/?${params}`);
};
