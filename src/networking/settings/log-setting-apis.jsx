import { authApi } from '@/services/axios';

const LOG = 'log-settings/';

/** id: empty for a new one */
const saveItem = (path, id, data) =>
  id ? authApi.put(`${LOG}${path}/${id}`, data) : authApi.post(`${LOG}${path}`, data);

export const getLogGeneralApi = async () => authApi.get(`${LOG}general`);

export const updateLogGeneralApi = async (data) =>
  authApi.put(`${LOG}general`, data);

export const getLogParsersApi = async () => authApi.get(`${LOG}parsers`);

/** What the pattern makes of the newest messages; nothing is saved */
export const previewLogParserApi = async (pattern) =>
  authApi.post(`${LOG}parsers/preview`, { pattern });

export const saveLogParserApi = async (id, data) =>
  saveItem('parsers', id, data);

export const deleteLogParserApi = async (id) =>
  authApi.delete(`${LOG}parsers/${id}`);

/** The senders of the stored messages, and the switches and servers that never sent one */
export const getLogSourcesApi = async () => authApi.get(`${LOG}sources`);

export const getLogProfilesApi = async () => authApi.get(`${LOG}profiles`);

export const saveLogProfileApi = async (id, data) =>
  saveItem('profiles', id, data);

export const deleteLogProfileApi = async (id) =>
  authApi.delete(`${LOG}profiles/${id}`);

export const getLogForwardersApi = async () => authApi.get(`${LOG}forwarders`);

export const saveLogForwarderApi = async (id, data) =>
  saveItem('forwarders', id, data);

export const testLogForwarderApi = async (id) =>
  authApi.post(`${LOG}forwarders/${id}/test`);

export const deleteLogForwarderApi = async (id) =>
  authApi.delete(`${LOG}forwarders/${id}`);
