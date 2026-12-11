import { createAxiosInstance } from './axios';
import { BASE_URLS } from './config/base-urls';

// Base: <server>/api/v1/multi-tenant/  — organization routes live under /organizations
const organizationApi = createAxiosInstance(BASE_URLS.MULTI_TENANT_API);
const ADMIN = '/organizations/admin/organizations';

/**
 * Organization API (management server, Multi-Tenant - Organizations)
 *
 * Onboarding flow: 1. createOrganization  →  2. license (license-api)  →  client installs with the license key.
 */
export const organizationApiService = {
  /** List organizations, newest first, with license status + installation count per row.
   *  params: { page, page_size (≤100), status, search } */
  listOrganizations: async (params = {}) => {
    const response = await organizationApi.get(ADMIN, { params });
    return response.data;
  },

  /** Counts by status: total / pending / approved / rejected / suspended */
  getOrganizationStats: async () => {
    const response = await organizationApi.get(`${ADMIN}/stats`);
    return response.data;
  },

  /** Admin create. data: { company_name, email, contact_person, phone?, address?, organization_code?, auto_approve? } */
  createOrganization: async (data) => {
    const response = await organizationApi.post(ADMIN, data);
    return response.data;
  },

  /** Edit details (the organization code cannot change). */
  updateOrganization: async (organizationId, data) => {
    const response = await organizationApi.patch(`${ADMIN}/${organizationId}`, data);
    return response.data;
  },

  /** Organization + license (limits, modules, usage) + tenant database + client installations. */
  getOrganizationOverview: async (organizationId) => {
    const response = await organizationApi.get(`${ADMIN}/${organizationId}/overview`);
    return response.data;
  },

  /** Remove a client installation: frees its license slot; that server stops being licensed. */
  removeInstallation: async (organizationId, installationPk, reason) => {
    const response = await organizationApi.delete(`${ADMIN}/${organizationId}/installations/${installationPk}`, {
      params: reason ? { reason } : {},
    });
    return response.data;
  },

  /** data: { action: 'approve' | 'reject', rejected_reason? } */
  approveOrRejectOrganization: async (organizationId, data) => {
    const response = await organizationApi.post(`${ADMIN}/${organizationId}/approve`, data);
    return response.data;
  },

  /** data: { status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' } */
  updateOrganizationStatus: async (organizationId, data) => {
    const response = await organizationApi.patch(`${ADMIN}/${organizationId}/status`, data);
    return response.data;
  },
};

export default organizationApiService;
