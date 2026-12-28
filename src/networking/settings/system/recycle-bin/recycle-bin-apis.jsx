import { authApi } from '@/services/axios';

const RECYCLE_BIN = 'system-settings/recycle-bin/';

export const getRecycleBinApi = async () => authApi.get(RECYCLE_BIN);

export const saveKeepDaysApi = async (days) => authApi.put(RECYCLE_BIN, { keep_days: days });

export const restoreItemApi = async (id) => authApi.post(`${RECYCLE_BIN}${id}/restore`);

export const deleteItemApi = async (id) => authApi.delete(`${RECYCLE_BIN}${id}`);
