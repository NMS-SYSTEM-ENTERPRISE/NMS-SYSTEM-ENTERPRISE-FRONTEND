import { authApi } from '@/services/axios';

const SNMP_TRAP = 'snmp-trap-settings/';

export const getTrapProfilesApi = async () =>
  authApi.get(`${SNMP_TRAP}profiles`);

/** The values of the newest received trap with this OID: the first one is $1 */
export const getTrapExampleApi = async (trapOid) =>
  authApi.get(`${SNMP_TRAP}profiles/example`, {
    params: { trap_oid: trapOid },
  });

/** id: empty for a new one */
export const saveTrapProfileApi = async (id, data) =>
  id
    ? authApi.put(`${SNMP_TRAP}profiles/${id}`, data)
    : authApi.post(`${SNMP_TRAP}profiles`, data);

export const deleteTrapProfileApi = async (id) =>
  authApi.delete(`${SNMP_TRAP}profiles/${id}`);

export const getTrapForwardersApi = async () =>
  authApi.get(`${SNMP_TRAP}forwarders`);

/** id: empty for a new one */
export const saveTrapForwarderApi = async (id, data) =>
  id
    ? authApi.put(`${SNMP_TRAP}forwarders/${id}`, data)
    : authApi.post(`${SNMP_TRAP}forwarders`, data);

export const deleteTrapForwarderApi = async (id) =>
  authApi.delete(`${SNMP_TRAP}forwarders/${id}`);

export const getTrapListenerApi = async () =>
  authApi.get(`${SNMP_TRAP}listener`);

export const updateTrapListenerApi = async (data) =>
  authApi.put(`${SNMP_TRAP}listener`, data);
