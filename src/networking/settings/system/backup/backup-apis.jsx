import { authApi } from '@/services/axios';

const BACKUP = 'system-settings/backup/';

export const getBackupsApi = async () => authApi.get(BACKUP);

export const saveBackupPlanApi = async (data) => authApi.put(BACKUP, data);

export const resetBackupPlanApi = async () => authApi.post(`${BACKUP}reset`);

export const startBackupApi = async (withHistory) => authApi.post(`${BACKUP}run`, { with_history: withHistory });

export const downloadBackupApi = async (name) =>
  authApi.get(`${BACKUP}files/${name}`, { responseType: 'blob' }).catch(async (error) => {
    // The error arrives as a file too: read its text
    throw error instanceof Blob ? await error.text().then(JSON.parse).catch(() => ({})) : error;
  });

export const deleteBackupApi = async (name) => authApi.delete(`${BACKUP}files/${name}`);
