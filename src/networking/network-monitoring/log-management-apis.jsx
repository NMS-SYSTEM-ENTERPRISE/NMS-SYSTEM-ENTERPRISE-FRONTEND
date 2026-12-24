import { authApi } from '@/services/axios';

const SYSLOGS_URL = 'log-management/syslogs';

/** One page of the logs that match the filters, and the summary of all of them. */
export const fetchSyslogsApi = async (params = {}) =>
  (await authApi.get(SYSLOGS_URL, { params })).data;

/** The devices and servers with stored logs: [{ ip, name }]. */
export const fetchLogSourcesApi = async () =>
  (await authApi.get(`${SYSLOGS_URL}/sources`)).data;
