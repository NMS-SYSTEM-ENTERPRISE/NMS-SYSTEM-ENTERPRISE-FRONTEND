import { authApi } from '@/services/axios';

const SERVICE_CHECKS = 'monitor-settings/service-checks/';

export const getServiceChecksApi = async () => authApi.get(SERVICE_CHECKS);

/** The devices to choose from */
export const getServiceCheckDevicesApi = async () =>
  authApi.get(`${SERVICE_CHECKS}devices`);

export const createServiceCheckApi = async (data) =>
  authApi.post(SERVICE_CHECKS, data);

export const updateServiceCheckApi = async (id, data) =>
  authApi.put(`${SERVICE_CHECKS}${id}`, data);

export const deleteServiceCheckApi = async (id) =>
  authApi.delete(`${SERVICE_CHECKS}${id}`);

/** Runs the check with the values of the form; saves nothing */
export const testServiceCheckApi = async (data) =>
  authApi.post(`${SERVICE_CHECKS}test`, data);
