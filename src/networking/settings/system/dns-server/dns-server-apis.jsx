import { authApi } from '@/services/axios';

const DNS_SERVERS = 'system-settings/dns-server/';

export const getDnsServersApi = async () => authApi.get(DNS_SERVERS);

export const createDnsServerApi = async (data) =>
  authApi.post(DNS_SERVERS, data);

export const updateDnsServerApi = async (id, data) =>
  authApi.put(`${DNS_SERVERS}${id}`, data);

export const deleteDnsServerApi = async (id) =>
  authApi.delete(`${DNS_SERVERS}${id}`);

export const testDnsServerApi = async (data) =>
  authApi.post(`${DNS_SERVERS}test`, data);
