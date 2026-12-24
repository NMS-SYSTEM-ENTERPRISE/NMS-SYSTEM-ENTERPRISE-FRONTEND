import { authApi } from '@/services/axios';

/** VMware vCenter data. Units: bytes, MHz, bytes per second. Every function resolves to the response body. */
const BASE_URL = '/network-monitoring/virtualization';

const data = (request) => request.then((response) => response.data);
const get = (path, params) => data(authApi.get(`${BASE_URL}/${path}`, { params }));

// vCenters: everybody reads the list, only administrators do the rest
export const getVCenters = () => get('vcenters');
export const getVCenter = (id) => get(`vcenters/${id}`);
export const createVCenter = (body) => data(authApi.post(`${BASE_URL}/vcenters`, body));
export const updateVCenter = (id, body) => data(authApi.put(`${BASE_URL}/vcenters/${id}`, body));
export const deleteVCenter = (id) => data(authApi.delete(`${BASE_URL}/vcenters/${id}`));
export const syncVCenter = (id) => data(authApi.post(`${BASE_URL}/vcenters/${id}/sync`));
/** With vcenter_id and no password, the stored password is used. */
export const testVCenter = (body) => data(authApi.post(`${BASE_URL}/vcenters/test`, body));

// Virtual machines: only administrators
/** body: { action: start | stop | restart, force, name }. Resolves to the machine. */
export const changeVmPower = (id, body) => data(authApi.post(`${BASE_URL}/vms/${id}/power`, body));
/** The templates, clusters, hosts, datastores and networks to choose from. */
export const getVmOptions = () => get('vm-options');
/** Starts the creation, which takes minutes; getVmJobs tells how far it is. */
export const createVm = (body) => data(authApi.post(`${BASE_URL}/vms`, body));
export const getVmJobs = () => get('vm-jobs');

// The stored data. params: { vcenter_id } plus the filters of each list
export const getVirtualizationOverview = (params) => get('overview', params);
/** One vCenter with its datacenters, clusters, hosts, vms, datastores and networks. */
export const getVCenterTopology = (id) => get('topology', { vcenter_id: id });
export const getHosts = (params) => get('hosts', params);
export const getHost = (id) => get(`hosts/${id}`);
export const getVms = (params) => get('vms', params);
export const getVm = (id) => get(`vms/${id}`);
export const getDatastores = (params) => get('datastores', params);
export const getNetworks = (params) => get('networks', params);
export const getVCenterAlarms = (params) => get('alarms', params);
export const getVCenterEvents = (params) => get('events', params);
/** params: { kind: all | vcenter | cluster | host | vm | datastore, object_id, hours } */
export const getVirtualizationUsage = (params) => get('usage', params);
