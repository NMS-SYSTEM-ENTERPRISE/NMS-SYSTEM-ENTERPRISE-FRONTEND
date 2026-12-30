import { authApi } from '@/services/axios';

const SERVER_CHECKS = 'monitor-settings/server-checks/';

/** kinds: process, service, file, directory */
export const getServerChecksApi = async (kinds) =>
  authApi.get(
    `${SERVER_CHECKS}?${kinds.map((kind) => `kind=${kind}`).join('&')}`
  );

export const getCheckServersApi = async () =>
  authApi.get(`${SERVER_CHECKS}options`);

/** The processes or services of a server, to choose from */
export const getCheckTargetsApi = async (deviceId, kind) =>
  authApi.get(`${SERVER_CHECKS}options/${deviceId}/${kind}`);

export const createServerCheckApi = async (data) =>
  authApi.post(SERVER_CHECKS, data);

export const updateServerCheckApi = async (id, data) =>
  authApi.put(`${SERVER_CHECKS}${id}`, data);

export const deleteServerCheckApi = async (id) =>
  authApi.delete(`${SERVER_CHECKS}${id}`);

export const testServerCheckApi = async (data) =>
  authApi.post(`${SERVER_CHECKS}test`, data);
