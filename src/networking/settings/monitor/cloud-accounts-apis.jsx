import { authApi } from '@/services/axios';

const CLOUD_ACCOUNTS = 'monitor-settings/cloud-accounts/';

/** The accounts, and the resources read from them */
export const getCloudAccountsApi = async () => authApi.get(CLOUD_ACCOUNTS);

export const getCloudRegionsApi = async () =>
  authApi.get(`${CLOUD_ACCOUNTS}regions`);

export const createCloudAccountApi = async (data) =>
  authApi.post(CLOUD_ACCOUNTS, data);

export const updateCloudAccountApi = async (id, data) =>
  authApi.put(`${CLOUD_ACCOUNTS}${id}`, data);

export const deleteCloudAccountApi = async (id) =>
  authApi.delete(`${CLOUD_ACCOUNTS}${id}`);

/** Reads the account with the values of the form; saves nothing */
export const testCloudAccountApi = async (data) =>
  authApi.post(`${CLOUD_ACCOUNTS}test`, data);

export const readCloudAccountApi = async (id) =>
  authApi.post(`${CLOUD_ACCOUNTS}${id}/read`);
