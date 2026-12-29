import { authApi } from '@/services/axios';

const STORAGE_PROFILES = 'system-settings/storage-profiles/';

export const getStorageProfilesApi = async () => authApi.get(STORAGE_PROFILES);

export const createStorageProfileApi = async (data) =>
  authApi.post(STORAGE_PROFILES, data);

export const updateStorageProfileApi = async (id, data) =>
  authApi.put(`${STORAGE_PROFILES}${id}`, data);

export const deleteStorageProfileApi = async (id) =>
  authApi.delete(`${STORAGE_PROFILES}${id}`);

export const testStorageProfileApi = async (data) =>
  authApi.post(`${STORAGE_PROFILES}test`, data);

export const startStorageCopyApi = async (id) =>
  authApi.post(`${STORAGE_PROFILES}${id}/run`);
