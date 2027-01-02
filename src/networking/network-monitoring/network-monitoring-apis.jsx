import { authApi } from '@/services/axios';
import { BASE_URLS } from '@/services/config/base-urls';

const BASE_URL = '/network-monitoring';

// The API caches GET responses for 60 s; this header asks for fresh data (and refreshes the cache),
// e.g. right after a device was edited.
const FRESH = { 'x-force-refresh': 'true' };

export const getAllDevices = async (params = {}, { fresh = false } = {}) => {
  const response = await authApi.get(`${BASE_URL}/devices`, { params, headers: fresh ? FRESH : undefined });
  return response.data;
};

// Device edit: current name, type, group, tags and SNMP polling interval, plus the allowed choices
export const getDeviceSettings = async (deviceIp) => {
  const response = await authApi.get(`${BASE_URL}/devices/${deviceIp}/settings`, { headers: FRESH });
  return response.data;
};

// Only the fields given are changed: { display_name, device_type, device_group, tags, polling_interval }
export const updateDeviceSettings = async (deviceIp, changes) => {
  const response = await authApi.patch(`${BASE_URL}/devices/${deviceIp}`, changes);
  return response.data;
};

export const getDeviceById = async (deviceIp, { fresh = false } = {}) => {
  const response = await authApi.get(`${BASE_URL}/devices/${deviceIp}`, { headers: fresh ? FRESH : undefined });
  return response.data;
};

// params: { hours } or { start_time, end_time }
export const getDeviceHistory = async (deviceIp, params) => {
  const response = await authApi.get(`${BASE_URL}/devices/${deviceIp}/history`, { params });
  return response.data;
};

export const getNetworkTopology = async ({ fresh = false } = {}) => {
  const response = await authApi.get(`${BASE_URL}/topology`, { headers: fresh ? FRESH : undefined });
  return response.data;
};

/** Ports, latest readings and latest events of one device. */
export const getTopologyDevice = async (ip) => {
  const response = await authApi.get(`${BASE_URL}/topology/devices/${encodeURIComponent(ip)}`);
  return response.data;
};

export const getMetricExplorerBootstrap = async () => {
  const response = await authApi.get(`${BASE_URL}/metric-explorer`);
  return response.data;
};

export const getSloPortfolio = async ({ fresh = false } = {}) => {
  const response = await authApi.get(`${BASE_URL}/slo`, { headers: fresh ? FRESH : undefined });
  return response.data;
};

export const getSloDetail = async (sloId) => {
  const response = await authApi.get(`${BASE_URL}/slo/${sloId}`);
  return response.data;
};

export const getSlaReport = async (params = {}, { fresh = false } = {}) => {
  const response = await authApi.get(`${BASE_URL}/sla/report`, { params, headers: fresh ? FRESH : undefined });
  return response.data;
};

/** The device types with their groups, and the devices, to choose from. */
export const getSlaOptions = async () => {
  const response = await authApi.get(`${BASE_URL}/sla/categories/options`);
  return response.data;
};

// Settings > Service Level (changes: administrators only)
export const getServiceTargets = async () => {
  const response = await authApi.get(`${BASE_URL}/slo/thresholds`, { headers: FRESH });
  return response.data;
};

export const saveServiceTargets = async (targets) => {
  const response = await authApi.put(`${BASE_URL}/slo/thresholds`, targets);
  return response.data;
};

export const getPolicies = async () => {
  const response = await authApi.get(`${BASE_URL}/sla/categories`, { headers: FRESH });
  return response.data.items;
};

/** A policy with an id is replaced, one without is new. */
export const savePolicy = async ({ id, ...policy }) => {
  const response = id
    ? await authApi.put(`${BASE_URL}/sla/categories/${id}`, policy)
    : await authApi.post(`${BASE_URL}/sla/categories`, policy);
  return response.data;
};

export const deletePolicy = async (id) => {
  await authApi.delete(`${BASE_URL}/sla/categories/${id}`);
};

export const getMetricExplorerSeries = async ({ deviceIp, metric, timeRange = '6h', timeParams = {} }) => {
  const response = await authApi.get(`${BASE_URL}/metric-explorer/series`, {
    params: {
      device_ip: deviceIp,
      metric,
      time_range: timeRange,
      ...timeParams,
    },
  });
  return response.data;
};

export const createMetricExplorerWorkspace = async (payload) => {
  const response = await authApi.post(`${BASE_URL}/metric-explorer/workspaces`, payload);
  return response.data;
};

export const updateMetricExplorerWorkspace = async (workspaceId, payload) => {
  const response = await authApi.put(`${BASE_URL}/metric-explorer/workspaces/${workspaceId}`, payload);
  return response.data;
};

export const deleteMetricExplorerWorkspace = async (workspaceId) => {
  const response = await authApi.delete(`${BASE_URL}/metric-explorer/workspaces/${workspaceId}`);
  return response.data;
};

export const getOverallNetFlow = async (params = {}) => {
  const response = await authApi.get(`${BASE_URL}/netpath/overall-flow`, { params });
  return response.data;
};

export const getNetPathDevices = async (params = {}) => {
  const response = await authApi.get(`${BASE_URL}/netpath/devices`, { params });
  return response.data;
};

// filters (list without a destination): device_type, device_group, reachable, search
export const analyzeNetPath = async (sourceIp, targetIp, filters = {}) => {
  const response = await authApi.get(`${BASE_URL}/netpath/analyze`, {
    params: { source_ip: sourceIp, target_ip: targetIp, ...filters },
  });
  return response.data;
};

export const getOverallFlowAnalysis = async (params = {}, { fresh = false } = {}) => {
  const response = await authApi.get(`${BASE_URL}/flow/overall-analysis`, { params, headers: fresh ? FRESH : undefined });
  return response.data;
};

// ==========================================
// ALERTS (FAULT MANAGEMENT) APIS
// ==========================================

/**
 * source: metric | log | flow | trap | netroute | virtualization (the tabs of the Alert Center)
 * timeParams: of useDateRange, for the alerts opened in a period
 */
export const getAlerts = async ({ page = 1, limit = 50, source, active, severity, search, timeParams } = {}) => {
  const params = {
    page, limit, source, active, severity: severity || undefined, search: search || undefined, ...timeParams,
  };
  const response = await authApi.get(`${BASE_URL}/alerts`, { params });
  return response.data;
};

export const getAlertsOverview = async (source, timeParams) => {
  const response = await authApi.get(`${BASE_URL}/alerts/overview`, { params: { source, ...timeParams } });
  return response.data;
};

export const getAlertFlaps = async ({ page = 1, limit = 50, search, timeParams } = {}) => {
  const params = { page, limit, search: search || undefined, ...timeParams };
  const response = await authApi.get(`${BASE_URL}/alerts/flaps`, { params });
  return response.data;
};

export const getAlertById = async (alertId) => {
  const response = await authApi.get(`${BASE_URL}/alerts/${alertId}`);
  return response.data;
};

export const getAlertHistory = async (alertId, timeParams) => {
  const response = await authApi.get(`${BASE_URL}/alerts/${alertId}/history`, { params: timeParams });
  return response.data;
};

export const acknowledgeAlert = async (alertId, acknowledged) => {
  const response = await authApi.put(`${BASE_URL}/alerts/${alertId}/acknowledge`, { acknowledged });
  return response.data;
};

// ==========================================
// TRAPS (SNMP) APIS
// ==========================================

/** Filters that are not set are not sent. */
export const getTraps = async ({ page = 1, limit = 50, severity, acknowledged, source, sourceIp, trapName, search, ...timeParams } = {}) => {
  const filters = { severity, acknowledged, source, source_ip: sourceIp, trap_name: trapName, search };
  const params = { page, limit, ...timeParams };
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') params[key] = value;
  });
  const response = await authApi.get(`${BASE_URL}/traps`, { params });
  return response.data;
};

/** timeParams: { start_time, end_time }, or {} for the last 24 hours */
export const getTrapDashboard = async (timeParams = {}) => {
  const response = await authApi.get(`${BASE_URL}/traps/dashboard`, { params: timeParams });
  return response.data;
};

export const acknowledgeTrap = async (trapId, acknowledged) => {
  const response = await authApi.put(`${BASE_URL}/traps/${trapId}/acknowledge`, { acknowledged });
  return response.data;
};

export const TRAPS_WEBSOCKET_URL =
  typeof window !== 'undefined' ? `${BASE_URLS.WS_ROOT}/api/v1/network-monitoring/traps/stream` : '';

// ==========================================
// FLOW (TRAFFIC ANALYSIS) APIS
// ==========================================

export const getFlowDashboard = async (params = {}, { fresh = false } = {}) => {
  const response = await authApi.get(`${BASE_URL}/flow/dashboard`, { params, headers: fresh ? FRESH : undefined });
  return response.data;
};

export const getFlowAnalytics = async (params = {}, { fresh = false } = {}) => {
  const response = await authApi.get(`${BASE_URL}/flow/analytics`, { params, headers: fresh ? FRESH : undefined });
  return response.data;
};

export const getFlowExplorer = async (params = {}, { fresh = false } = {}) => {
  const response = await authApi.get(`${BASE_URL}/flow/explorer`, { params, headers: fresh ? FRESH : undefined });
  return response.data;
};

export const getFlowFilters = async (params = {}, { fresh = false } = {}) => {
  const response = await authApi.get(`${BASE_URL}/flow/filters`, { params, headers: fresh ? FRESH : undefined });
  return response.data;
};

// ==========================================
// REPORTS APIS
// ==========================================

// params: { page, limit, search, category, reportType, favorite }
export const getReports = async (params) => {
  const response = await authApi.get(`${BASE_URL}/reports/`, { params });
  return response.data;
};

export const getReportCategories = async () => {
  const response = await authApi.get(`${BASE_URL}/reports/categories`);
  return response.data;
};

export const getReportCreateOptions = async () => {
  const response = await authApi.get(`${BASE_URL}/reports/create-options`);
  return response.data;
};

// payload: { type, config: { name, description, timeRange, devices, groups, metrics } }
export const createCustomReport = async (payload) => {
  const response = await authApi.post(`${BASE_URL}/reports/create`, payload);
  return response.data;
};

// params: { start_time, end_time } for another period than that of the report
export const getReportDetail = async (reportId, params) => {
  const response = await authApi.get(`${BASE_URL}/reports/${reportId}`, { params });
  return response.data;
};

export const setReportFavorite = (reportId, favorite) =>
  authApi.put(`${BASE_URL}/reports/${reportId}/favorite`, { favorite });

export const deleteReport = (reportId) => authApi.delete(`${BASE_URL}/reports/${reportId}`);

/** Saves the report as a CSV file on this computer. */
export const downloadReport = async (reportId, name, params) => {
  const response = await authApi.get(`${BASE_URL}/reports/${reportId}/export`, { params, responseType: 'blob' });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name.replace(/[\\/:*?"<>|]+/g, '-')}.csv`;
  link.click();
  URL.revokeObjectURL(url);
};
