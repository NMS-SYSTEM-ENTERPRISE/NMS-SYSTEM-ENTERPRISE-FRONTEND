import { authApi } from '@/services/axios';

const WEBHOOKS = 'integration-settings/webhooks';

export const getWebhooksApi = async () => authApi.get(WEBHOOKS);

/** id: empty for a new one. secret_url empty: the saved address stays */
export const saveWebhookApi = async (id, data) =>
  id
    ? authApi.put(`${WEBHOOKS}/${id}`, data)
    : authApi.post(WEBHOOKS, data);

export const testWebhookApi = async (id) =>
  authApi.post(`${WEBHOOKS}/${id}/test`);

export const deleteWebhookApi = async (id) =>
  authApi.delete(`${WEBHOOKS}/${id}`);
