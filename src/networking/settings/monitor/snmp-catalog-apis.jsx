import { authApi } from '@/services/axios';

const SNMP_CATALOG = 'monitor-settings/snmp-catalog/';

export const getSnmpCatalogApi = async () => authApi.get(SNMP_CATALOG);

export const createCatalogEntryApi = async (data) =>
  authApi.post(SNMP_CATALOG, data);

export const updateCatalogEntryApi = async (id, data) =>
  authApi.put(`${SNMP_CATALOG}${id}`, data);

export const deleteCatalogEntryApi = async (id) =>
  authApi.delete(`${SNMP_CATALOG}${id}`);
