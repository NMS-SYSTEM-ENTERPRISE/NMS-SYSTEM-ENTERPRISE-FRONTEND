import { authApi } from '@/services/axios';

const NETROUTES = 'monitor-settings/netroutes/';

export const getNetRoutesApi = async () => authApi.get(NETROUTES);

export const createNetRouteApi = async (data) => authApi.post(NETROUTES, data);

export const updateNetRouteApi = async (id, data) =>
  authApi.put(`${NETROUTES}${id}`, data);

export const deleteNetRouteApi = async (id) =>
  authApi.delete(`${NETROUTES}${id}`);

export const runNetRouteApi = async (id) =>
  authApi.post(`${NETROUTES}${id}/run`);

export const getNetRouteResultsApi = async (id) =>
  authApi.get(`${NETROUTES}${id}/results`);
