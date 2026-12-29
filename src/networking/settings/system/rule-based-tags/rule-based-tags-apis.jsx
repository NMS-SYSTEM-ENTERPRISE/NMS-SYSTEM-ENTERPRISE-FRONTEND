import { authApi } from '@/services/axios';

const TAG_RULES = 'system-settings/rule-based-tags/';

export const getTagRulesApi = async () => authApi.get(TAG_RULES);

/** The values the devices have now, per field */
export const getTagRuleOptionsApi = async () =>
  authApi.get(`${TAG_RULES}options`);

export const createTagRuleApi = async (data) => authApi.post(TAG_RULES, data);

export const updateTagRuleApi = async (id, data) =>
  authApi.put(`${TAG_RULES}${id}`, data);

export const deleteTagRuleApi = async (id) =>
  authApi.delete(`${TAG_RULES}${id}`);

export const runTagRuleApi = async (id) =>
  authApi.post(`${TAG_RULES}${id}/run`);

/** The devices that match the conditions; saves nothing */
export const previewTagRuleApi = async (data) =>
  authApi.post(`${TAG_RULES}preview`, data);
