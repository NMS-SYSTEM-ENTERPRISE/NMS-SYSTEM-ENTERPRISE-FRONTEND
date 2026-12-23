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

// Device edit: current name, type, group and SNMP polling interval, plus the allowed choices
export const getDeviceSettings = async (deviceIp) => {
  const response = await authApi.get(`${BASE_URL}/devices/${deviceIp}/settings`, { headers: FRESH });
  return response.data;
};

// Only the fields given are changed: { display_name, device_type, device_group, polling_interval }
export const updateDeviceSettings = async (deviceIp, changes) => {
  const response = await authApi.patch(`${BASE_URL}/devices/${deviceIp}`, changes);
  return response.data;
};

export const getDeviceById = async (deviceIp) => {
  const response = await authApi.get(`${BASE_URL}/devices/${deviceIp}`);
  return response.data;
};

export const getDeviceHistory = async (deviceIp, hours = 24) => {
  const response = await authApi.get(`${BASE_URL}/devices/${deviceIp}/history`, {
    params: { hours }
  });
  return response.data;
};

export const getNetworkTopology = async () => {
  const response = await authApi.get(`${BASE_URL}/topology`);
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

export const getMetricExplorerSeries = async ({ deviceIp, metric, timeRange = '6h' }) => {
  const response = await authApi.get(`${BASE_URL}/metric-explorer/series`, {
    params: {
      device_ip: deviceIp,
      metric,
      time_range: timeRange,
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

export const shareMetricExplorerWidget = async (payload) => {
  const response = await authApi.post(`${BASE_URL}/metric-explorer/share`, payload);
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

export const getOverallFlowAnalysis = async (params = {}) => {
  const response = await authApi.get(`${BASE_URL}/flow/overall-analysis`, { params });
  return response.data;
};

// ==========================================
// ALERTS (FAULT MANAGEMENT) APIS
// ==========================================

export const getAlerts = async (params = {}) => {
  const response = await authApi.get(`${BASE_URL}/alerts`, { params });
  return response.data;
};

export const getAlertById = async (alertId) => {
  const response = await authApi.get(`${BASE_URL}/alerts/${alertId}`);
  return response.data;
};

export const acknowledgeAlert = async (alertId, { acknowledged, incidentRef = null, notes = null } = {}) => {
  const response = await authApi.put(`${BASE_URL}/alerts/${alertId}/acknowledge`, {
    acknowledged,
    incident_ref: incidentRef,
    notes,
  });
  return response.data;
};

export const ALERTS_WEBSOCKET_URL =
  typeof window !== 'undefined' ? `${BASE_URLS.WS_ROOT}/api/v1/network-monitoring/alerts/stream` : '';

// ==========================================
// TRAPS (SNMP) APIS
// ==========================================

export const getTraps = async ({ skip = 0, limit = 100, severity = null, source = null, search = null, trapOid = null, vendor = null, acknowledged = null, countMin = null, countMax = null } = {}) => {
  const params = { skip, limit };
  if (severity) params.severity = severity;
  if (source) params.source = source;
  if (search) params.search = search;
  if (trapOid) params.trapOid = trapOid;
  if (vendor) params.vendor = vendor;
  if (acknowledged !== null && acknowledged !== '') params.acknowledged = acknowledged;
  if (countMin) params.countMin = countMin;
  if (countMax) params.countMax = countMax;
  const response = await authApi.get(`${BASE_URL}/traps`, { params });
  return response.data;
};

export const getTrapDashboard = async () => {
  const response = await authApi.get(`${BASE_URL}/traps/dashboard`);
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

export const getFlowDashboard = async (params = {}) => {
  const response = await authApi.get(`${BASE_URL}/flow/dashboard`, { params });
  return response.data;
};

export const getFlowAnalytics = async (params = {}) => {
  const response = await authApi.get(`${BASE_URL}/flow/analytics`, { params });
  return response.data;
};

export const getFlowExplorer = async (params = {}) => {
  const response = await authApi.get(`${BASE_URL}/flow/explorer`, { params });
  return response.data;
};

export const getFlowFilters = async (params = {}) => {
  const response = await authApi.get(`${BASE_URL}/flow/filters`, { params });
  return response.data;
};

// ==========================================
// REPORTS APIS
// ==========================================

export const getReports = async (tab) => {
  const response = await authApi.get(`${BASE_URL}/reports/`, { params: { tab } });
  return response.data;
};

export const getReportCategories = async (tab) => {
  const response = await authApi.get(`${BASE_URL}/reports/categories`, { params: { tab } });
  return response.data;
};

export const getReportCreateOptions = async () => {
  const response = await authApi.get(`${BASE_URL}/reports/create-options`);
  return response.data;
};

export const createCustomReport = async (payload) => {
  const response = await authApi.post(`${BASE_URL}/reports/create`, payload);
  return response.data;
};

export const getReportDetail = async (reportId) => {
  const response = await authApi.get(`${BASE_URL}/reports/${reportId}`);
  return response.data;
};
