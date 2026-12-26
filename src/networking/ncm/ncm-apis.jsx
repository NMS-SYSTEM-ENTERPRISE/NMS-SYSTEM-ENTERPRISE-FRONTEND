import { ncmApi } from '@/services/axios';

/**
 * NCM (Network Configuration Management) API layer.
 * Base URL: <server>/api/v2/ncm/ (see services/config/base-urls.jsx).
 * Every function resolves to the response body.
 */

const getResponseData = (promise) => promise.then((res) => res.data);

// Drop empty filter values so they are not sent as "" / null query params
export const cleanParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(
      ([, v]) =>
        v !== undefined &&
        v !== null &&
        v !== '' &&
        !(Array.isArray(v) && v.length === 0)
    )
  );

// Arrays become comma separated lists (device_ids=1,2,3 / status=FAILED,TIMEOUT)
const joinArrayParams = (params = {}) =>
  cleanParams(
    Object.fromEntries(
      Object.entries(params).map(([k, v]) => [
        k,
        Array.isArray(v) ? (v.length ? v.join(',') : undefined) : v,
      ])
    )
  );

// ── Credential profiles ─────────────────────────────────────────────────────
export const listCredentialProfilesApi = (params) =>
  getResponseData(ncmApi.get('credential-profiles/', { params: cleanParams(params) }));
export const getCredentialProfileApi = (id, includeDevices = false) =>
  getResponseData(
    ncmApi.get(`credential-profiles/${id}`, {
      params: { include_devices: includeDevices },
    })
  );
export const createCredentialProfileApi = (body) =>
  getResponseData(ncmApi.post('credential-profiles/', body));
export const updateCredentialProfileApi = (body) =>
  getResponseData(ncmApi.put('credential-profiles/', body));
export const deleteCredentialProfileApi = (id) =>
  getResponseData(ncmApi.delete(`credential-profiles/${id}`));

// ── Device enrollment ───────────────────────────────────────────────────────
/** Rows also carry last_backup_attempt_at and last_backup_error: { code, message, stage } | null
 *  (stage: CONNECT | AUTH | ENABLE | COMMAND | null). */
export const listNcmDevicesApi = (params) =>
  getResponseData(ncmApi.get('devices', { params: cleanParams(params) }));
/** Backup / baseline state of every NCM device: { totals: { devices, no_backup, no_baseline, drift, in_sync, recent_change }, devices: [...] }
 *  Each device also has last_backup_attempt_at and last_backup_error: { code, message, stage } | null. */
export const getBackupSummaryApi = (params = {}) =>
  getResponseData(
    ncmApi.get('backups/summary', { params: { preview_lines: 0, ...params } })
  );
/** Everything the Overview shows in one call: devices, credential_profiles, schedules, backups,
 *  compliance, recent_deployments, recent_rollbacks, device_names, errors */
export const getNcmOverviewApi = () => getResponseData(ncmApi.get('overview'));
export const getDeviceFilterOptionsApi = () =>
  getResponseData(ncmApi.get('devices/filter-options'));
export const testConnectionApi = (body) =>
  getResponseData(ncmApi.post('devices/test-connection', body));
export const enrollDevicesApi = (body) =>
  getResponseData(ncmApi.post('devices/enroll', body));
export const unenrollDeviceApi = (deviceId) =>
  getResponseData(ncmApi.post(`devices/${deviceId}/unenroll`));
export const autoEnrollAllApi = (body) =>
  getResponseData(ncmApi.post('devices/auto-enroll-all', body));
export const listAutoEnrollJobsApi = () =>
  getResponseData(ncmApi.get('devices/auto-enroll/jobs'));
export const getAutoEnrollJobApi = (jobId) =>
  getResponseData(ncmApi.get(`devices/auto-enroll/jobs/${jobId}`));

// ── Configuration backups & baselines ───────────────────────────────────────
export const triggerBackupApi = (deviceId) =>
  getResponseData(ncmApi.post('backups/trigger', { device_id: deviceId }));
export const listConfigVersionsApi = (deviceId, params = {}) =>
  getResponseData(
    ncmApi.get(`backups/${deviceId}/versions`, {
      params: cleanParams({ include_config: false, ...params }),
    })
  );
export const getConfigVersionApi = (deviceId, versionId) =>
  getResponseData(
    ncmApi.get(`backups/${deviceId}/versions`, {
      params: { version_id: versionId },
    })
  ).then((rows) => rows?.[0]);
export const downloadConfigVersionApi = (deviceId, versionId) =>
  ncmApi.get(`backups/${deviceId}/versions/${versionId}/download`, {
    responseType: 'blob',
  });
export const getConfigDiffApi = (deviceId, v1, v2) =>
  getResponseData(
    ncmApi.get(`backups/${deviceId}/diff`, {
      params: cleanParams({
        v1_config_version_id: v1,
        v2_config_version_id: v2,
      }),
    })
  );
export const setDeviceBaselineApi = (deviceId, versionId) =>
  getResponseData(
    ncmApi.post(`backups/${deviceId}/baseline`, null, {
      params: cleanParams({ version_id: versionId }),
    })
  );
/** Back up many devices now (background job). body: { device_ids } or { all_ncm_devices: true } */
export const triggerBulkBackupApi = (body) =>
  getResponseData(ncmApi.post('backups/trigger-bulk', body));
/** Recent bulk backup jobs of this API process (newest first, without per-device results) */
export const listBulkBackupJobsApi = () =>
  getResponseData(ncmApi.get('backups/bulk-jobs'));
export const getBulkBackupJobApi = (jobId) =>
  getResponseData(ncmApi.get(`backups/bulk-jobs/${jobId}`));
/** → { policy, label, options: [{ value, label }], storage_available, note?, updated_at, updated_by } */
export const getBaselinePolicyApi = () =>
  getResponseData(ncmApi.get('backups/baseline-policy'));
/** body: { policy: 'KEEP_FIRST' | 'LATEST', apply_to_existing } */
export const setBaselinePolicyApi = (body) =>
  getResponseData(ncmApi.put('backups/baseline-policy', body));
export const setBaselineAllApi = (params) =>
  getResponseData(
    ncmApi.post('backups/baseline/set-all', null, {
      params: cleanParams(params),
    })
  );

// ── Backup schedules ────────────────────────────────────────────────────────
export const listBackupSchedulesApi = (params) =>
  getResponseData(ncmApi.get('backup-schedules/', { params: cleanParams(params) }));
export const createBackupScheduleApi = (body) =>
  getResponseData(ncmApi.post('backup-schedules/', body));
export const updateBackupScheduleApi = (body) =>
  getResponseData(ncmApi.put('backup-schedules/', body));
export const deleteBackupScheduleApi = (id) =>
  getResponseData(ncmApi.delete(`backup-schedules/${id}`));
export const triggerBackupScheduleApi = (scheduleId) =>
  getResponseData(
    ncmApi.post('backup-schedules/trigger', null, {
      params: cleanParams({ schedule_id: scheduleId }),
    })
  );
/** Read-only: devices a schedule with these targets would cover. body: {schedule_scope, device_id, device_group, target_filters} */
export const previewScheduleTargetsApi = (body, params) =>
  getResponseData(
    ncmApi.post('backup-schedules/preview-targets', body, {
      params: cleanParams(params),
    })
  );

// ── Drift detection ─────────────────────────────────────────────────────────
export const runDriftApi = (deviceId) =>
  getResponseData(
    ncmApi.post('drift/run', null, {
      params: cleanParams({ device_id: deviceId }),
    })
  );
export const listDriftResultsApi = (params) =>
  getResponseData(ncmApi.get('drift', { params: cleanParams(params) }));

// ── Compliance ──────────────────────────────────────────────────────────────
export const listPoliciesApi = (params) =>
  getResponseData(ncmApi.get('policies', { params: cleanParams(params) }));
export const createPolicyApi = (body) => getResponseData(ncmApi.post('policies', body));
export const updatePolicyApi = (body) => getResponseData(ncmApi.put('policies', body));
export const disablePolicyApi = (policyId) =>
  getResponseData(ncmApi.delete('policies', { data: { policy_id: policyId } }));
export const disableRuleApi = (policyId, ruleId) =>
  getResponseData(
    ncmApi.delete('policies', {
      data: { policy_id: policyId, rule_id: ruleId },
    })
  );
export const listRulesApi = (policyId, params) =>
  getResponseData(
    ncmApi.get(`policies/${policyId}/rules`, { params: cleanParams(params) })
  );
export const createRuleApi = (policyId, body) =>
  getResponseData(ncmApi.post(`policies/${policyId}/rules`, body));
export const updateRuleApi = (body) => getResponseData(ncmApi.put('policies/rules', body));
export const runComplianceApi = (deviceId) =>
  getResponseData(
    ncmApi.post('compliance/run', null, {
      params: cleanParams({ device_id: deviceId }),
    })
  );
export const listComplianceResultsApi = (params) =>
  getResponseData(ncmApi.get('compliance/results', { params: cleanParams(params) }));

// ── Configuration templates ─────────────────────────────────────────────────
export const listTemplatesApi = (params) =>
  getResponseData(ncmApi.get('templates', { params: cleanParams(params) }));
/** One template by id (disabled ones too); 404 when it does not exist. */
export const getTemplateApi = (id) => getResponseData(ncmApi.get(`templates/${id}`));
export const createTemplateApi = (body) => getResponseData(ncmApi.post('templates', body));
export const updateTemplateApi = (body) => getResponseData(ncmApi.put('templates', body));
export const deleteTemplateApi = (id) => getResponseData(ncmApi.delete(`templates/${id}`));
export const listTemplateVersionsApi = (templateId, params) =>
  getResponseData(
    ncmApi.get(`templates/${templateId}/versions`, {
      params: cleanParams(params),
    })
  );
export const getTemplateVersionApi = (versionId) =>
  getResponseData(ncmApi.get(`templates/versions/${versionId}`));
export const createTemplateVersionApi = (body) =>
  getResponseData(ncmApi.post('templates/versions', body));
export const promoteTemplateVersionApi = (versionId) =>
  getResponseData(ncmApi.post(`templates/versions/${versionId}/promote`));
export const listTemplateVariablesApi = (templateId, params) =>
  getResponseData(
    ncmApi.get(`templates/${templateId}/variables`, {
      params: cleanParams(params),
    })
  );
export const createTemplateVariableApi = (body) =>
  getResponseData(ncmApi.post('templates/variables', body));
export const updateTemplateVariableApi = (body) =>
  getResponseData(ncmApi.put('templates/variables', body));
export const deleteTemplateVariableApi = (templateId, variableId) =>
  getResponseData(ncmApi.delete(`templates/${templateId}/variables/${variableId}`));
export const validateTemplateApi = (body) =>
  getResponseData(ncmApi.post('templates/validate', body));
export const previewTemplateApi = (body) =>
  getResponseData(ncmApi.post('templates/preview', body));

// ── Deployments ─────────────────────────────────────────────────────────────
/** params: { status (one, csv or array), since ('24h' / '7d' / ISO), run_id, device_id, template_id,
 *  requested_by, search, page, page_size }. Items carry run_id, run_label. */
export const listDeploymentsApi = (params) =>
  getResponseData(ncmApi.get('deployments', { params: joinArrayParams(params) }));
export const getDeploymentApi = (jobId) =>
  getResponseData(ncmApi.get(`deployments/${jobId}`));
/** body: { device_id, template_id, template_version_id?, variables, description?, change_reason?,
 *  run_id? (UUID shared by one run), run_label? (e.g. 'DEP-12'), async_execution } */
export const createDeploymentApi = (body) =>
  getResponseData(ncmApi.post('deployments', body));
export const cancelDeploymentApi = (jobId) =>
  getResponseData(ncmApi.post(`deployments/${jobId}/cancel`));
export const deleteDeploymentApi = (jobId) =>
  getResponseData(ncmApi.delete(`deployments/${jobId}`));
// ── Rollback & recovery ─────────────────────────────────────────────────────
export const previewRollbackApi = (body) =>
  getResponseData(ncmApi.post('rollbacks/preview', body));
/** body: { device_id, source_type: 'VERSION' | 'DEPLOYMENT_PRE_BACKUP', target_config_version_id?,
 *  deployment_job_id?, change_reason (saved on the job), run_id? (UUID), run_label? (e.g. 'RST-4'),
 *  async_execution } */
export const createRollbackApi = (body) => getResponseData(ncmApi.post('rollbacks', body));
/** params: { status (one, csv or array), since ('24h' / '7d' / ISO), run_id, device_id, source_type,
 *  deployment_job_id, requested_by, search, page, page_size }. Items carry change_reason, run_id, run_label. */
export const listRollbacksApi = (params) =>
  getResponseData(ncmApi.get('rollbacks', { params: joinArrayParams(params) }));
export const getRollbackApi = (jobId) => getResponseData(ncmApi.get(`rollbacks/${jobId}`));
export const cancelRollbackApi = (jobId) =>
  getResponseData(ncmApi.post(`rollbacks/${jobId}/cancel`));

// ── Routing: jump hosts, route policies, device routing ─────────────────────
export const listJumpHostsApi = (params) =>
  getResponseData(ncmApi.get('jump-hosts', { params: cleanParams(params) }));
export const createJumpHostApi = (body) => getResponseData(ncmApi.post('jump-hosts', body));
export const updateJumpHostApi = (id, body) =>
  getResponseData(ncmApi.put(`jump-hosts/${id}`, body));
export const deleteJumpHostApi = (id) =>
  getResponseData(ncmApi.delete(`jump-hosts/${id}`, { params: { cascade: true } }));
export const testJumpHostApi = (id) =>
  getResponseData(ncmApi.post(`jump-hosts/${id}/test`));

export const listRoutePoliciesApi = (params) =>
  getResponseData(ncmApi.get('routing/policies', { params: cleanParams(params) }));
export const createRoutePolicyApi = (body) =>
  getResponseData(ncmApi.post('routing/policies', body));
export const updateRoutePolicyApi = (id, body) =>
  getResponseData(ncmApi.put(`routing/policies/${id}`, body));
export const deleteRoutePolicyApi = (id) =>
  getResponseData(ncmApi.delete(`routing/policies/${id}`, { params: { cascade: true } }));
export const addPolicyJumpHostApi = (policyId, jumpHostId, orderNum = 0) =>
  getResponseData(
    ncmApi.post(`routing/policies/${policyId}/jump-hosts`, {
      jump_host_id: jumpHostId,
      order_num: orderNum,
    })
  );
export const removePolicyJumpHostApi = (policyId, jumpHostId) =>
  getResponseData(ncmApi.delete(`routing/policies/${policyId}/jump-hosts/${jumpHostId}`));

export const listDeviceRoutingApi = (params) =>
  getResponseData(ncmApi.get('routing/devices', { params: cleanParams(params) }));
export const updateDeviceRoutingApi = (body) =>
  getResponseData(ncmApi.put('routing/devices', body));
export const previewDeviceRouteApi = (deviceId) =>
  getResponseData(ncmApi.get(`routing/devices/${deviceId}/route`));

// ── sFlow (Aruba CX) ─────────────────────────────────────────────────────────
export const listSflowDevicesApi = () =>
  getResponseData(ncmApi.get('sflow/supported-devices'));
export const discoverSflowApi = (deviceId) =>
  getResponseData(ncmApi.post(`sflow/discover/${deviceId}`));
/** One device; dry_run=true previews (no change), false applies + verifies + saves. */
export const configureSflowApi = (body) =>
  getResponseData(ncmApi.post('sflow/configure', body));
export const listSflowJobsApi = (params) =>
  getResponseData(ncmApi.get('sflow/jobs', { params: cleanParams(params) }));
