import { authApi } from '@/services/axios';

const MAIL_SERVER = 'system-settings/mail-server/';

export const getMailServerApi = async () => authApi.get(MAIL_SERVER);

export const saveMailServerApi = async (data) => authApi.put(MAIL_SERVER, data);

export const removeMailServerApi = async () => authApi.delete(MAIL_SERVER);

export const testMailServerApi = async (data) => authApi.post(`${MAIL_SERVER}test`, data);
