import { authApi } from '@/services/axios';

const PROXY_SERVER = 'system-settings/proxy-server/';

export const getProxyServerApi = async () => authApi.get(PROXY_SERVER);

export const saveProxyServerApi = async (data) => authApi.put(PROXY_SERVER, data);

export const resetProxyServerApi = async () => authApi.post(`${PROXY_SERVER}reset`);

export const testProxyServerApi = async (data) => authApi.post(`${PROXY_SERVER}test`, data);
