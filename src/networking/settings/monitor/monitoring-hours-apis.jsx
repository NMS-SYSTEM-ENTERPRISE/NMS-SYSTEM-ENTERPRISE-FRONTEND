import { authApi } from '@/services/axios';

const MONITORING_HOURS = 'monitor-settings/monitoring-hours/';

export const getMonitoringHoursApi = async () => authApi.get(MONITORING_HOURS);

/** The devices to choose from, each with the id of its hours */
export const getMonitoringHoursDevicesApi = async () =>
  authApi.get(`${MONITORING_HOURS}devices`);

export const createMonitoringHoursApi = async (data) =>
  authApi.post(MONITORING_HOURS, data);

export const updateMonitoringHoursApi = async (id, data) =>
  authApi.put(`${MONITORING_HOURS}${id}`, data);

export const deleteMonitoringHoursApi = async (id) =>
  authApi.delete(`${MONITORING_HOURS}${id}`);
