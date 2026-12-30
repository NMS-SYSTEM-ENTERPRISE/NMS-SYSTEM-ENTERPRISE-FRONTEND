import { authApi } from '@/services/axios';

const CUSTOM_FIELDS = 'monitor-settings/custom-fields/';

export const getCustomFieldsApi = async () => authApi.get(CUSTOM_FIELDS);

export const createCustomFieldApi = async (data) =>
  authApi.post(CUSTOM_FIELDS, data);

export const updateCustomFieldApi = async (id, data) =>
  authApi.put(`${CUSTOM_FIELDS}${id}`, data);

export const deleteCustomFieldApi = async (id) =>
  authApi.delete(`${CUSTOM_FIELDS}${id}`);
