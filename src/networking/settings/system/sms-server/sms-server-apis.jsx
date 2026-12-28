import { authApi } from '@/services/axios';

const SMS_SERVER = 'system-settings/sms-server/';

export const getSmsServerApi = async () => authApi.get(SMS_SERVER);

export const saveSmsServerApi = async (data) => authApi.put(SMS_SERVER, data);

export const resetSmsServerApi = async () => authApi.post(`${SMS_SERVER}reset`);

export const testSmsServerApi = async (data) => authApi.post(`${SMS_SERVER}test`, data);
