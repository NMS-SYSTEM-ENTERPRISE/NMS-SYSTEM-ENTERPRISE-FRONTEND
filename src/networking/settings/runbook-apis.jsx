import { authApi } from '@/services/axios';

const RUNBOOKS = 'plugin-settings/runbooks';

export const getRunbooksApi = async () => authApi.get(RUNBOOKS);

/** The devices that are enrolled in NCM */
export const getRunbookDevicesApi = async () =>
  authApi.get(`${RUNBOOKS}/devices`);

/** id: empty for a new one */
export const saveRunbookApi = async (id, data) =>
  id ? authApi.put(`${RUNBOOKS}/${id}`, data) : authApi.post(RUNBOOKS, data);

export const deleteRunbookApi = async (id) =>
  authApi.delete(`${RUNBOOKS}/${id}`);

export const runRunbookApi = async (id) =>
  authApi.post(`${RUNBOOKS}/${id}/run`);

export const getRunbookRunsApi = async (id) =>
  authApi.get(`${RUNBOOKS}/${id}/runs`);

/** The devices of one run, without what they answered */
export const getRunbookResultsApi = async (runId) =>
  authApi.get(`${RUNBOOKS}/runs/${runId}`);

/** What one device answered */
export const getRunbookOutputApi = async (resultId) =>
  authApi.get(`${RUNBOOKS}/results/${resultId}`);
