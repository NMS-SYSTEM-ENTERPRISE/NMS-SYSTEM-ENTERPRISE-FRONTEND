import { authApi } from '@/services/axios';

const DEPENDENCY_MAPPER = 'dependency-mapper/';

export const getDependenciesApi = async () => authApi.get(DEPENDENCY_MAPPER);

/** One ticket for a main device that is down, none for the devices it cuts off */
export const updateAlertRuleApi = async (isEnabled) =>
  authApi.put(`${DEPENDENCY_MAPPER}alert-rule`, { is_enabled: isEnabled });

/** parentId: null for directly behind the NMS server */
export const updateDependencyApi = async (deviceId, parentId) =>
  authApi.put(`${DEPENDENCY_MAPPER}${deviceId}`, { parent_id: parentId });

/** Back to what the topology scan finds */
export const resetDependencyApi = async (deviceId) =>
  authApi.delete(`${DEPENDENCY_MAPPER}${deviceId}`);
