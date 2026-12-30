import { authApi } from '@/services/axios';

const TOPOLOGY_SCANNER = 'monitor-settings/topology-scanner/';

export const getTopologyScannerApi = async () => authApi.get(TOPOLOGY_SCANNER);

export const updateTopologyScannerApi = async (data) =>
  authApi.put(TOPOLOGY_SCANNER, data);

export const runTopologyScanApi = async () =>
  authApi.post(`${TOPOLOGY_SCANNER}run`);

/** What LLDP and the MAC tables found */
export const getTopologySourcesApi = async () =>
  authApi.get(`${TOPOLOGY_SCANNER}sources`);
