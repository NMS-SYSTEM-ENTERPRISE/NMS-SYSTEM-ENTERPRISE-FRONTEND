import { ncmApi } from '@/services/axios';

/**
 * NCM (Network Configuration Management) API layer.
 * Base URL: <server>/api/v2/ncm/ (see services/config/base-urls.jsx).
 * Every function resolves to the response body.
 */

const data = (promise) => promise.then((res) => res.data);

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
const csvParams = (params = {}) =>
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
  data(ncmApi.get('credential-profiles/', { params: cleanParams(params) }));
export const getCredentialProfileApi = (id, includeDevices = false) =>
  data(
    ncmApi.get(`credential-profiles/${id}`, {
      params: { include_devices: includeDevices },
    })
  );
export const createCredentialProfileApi = (body) =>
  data(ncmApi.post('credential-profiles/', body));
export const updateCredentialProfileApi = (body) =>
  data(ncmApi.put('credential-profiles/', body));
export const deleteCredentialProfileApi = (id) =>
  data(ncmApi.delete(`credential-profiles/${id}`));

// ── Device enrollment ───────────────────────────────────────────────────────
/** Rows also carry last_backup_attempt_at and last_backup_error: { code, message, stage } | null
 *  (stage: CONNECT | AUTH | ENABLE | COMMAND | null). */
export const listNcmDevicesApi = (params) =>
  data(ncmApi.get('devices', { params: cleanParams(params) }));
/** Backup / baseline state of every NCM device: { totals: { devices, no_backup, no_baseline, drift, in_sync, recent_change }, devices: [...] }
 *  Each device also has last_backup_attempt_at and last_backup_error: { code, message, stage } | null. */
export const getBackupSummaryApi = (params = {}) =>
  data(
    ncmApi.get('backups/summary', { params: { preview_lines: 0, ...params } })
  );
/** Everything the Overview shows in one call: devices, credential_profiles, schedules, backups,
 *  compliance, recent_deployments, recent_rollbacks, device_names, errors */
export const getNcmOverviewApi = () => data(ncmApi.get('overview'));
export const getDeviceFilterOptionsApi = () =>
  data(ncmApi.get('devices/filter-options'));
export const getNcmDeviceApi = (deviceId) =>
  data(ncmApi.get(`devices/${deviceId}`));
export const testConnectionApi = (body) =>
  data(ncmApi.post('devices/test-connection', body));
export const enrollDevicesApi = (body) =>
  data(ncmApi.post('devices/enroll', body));
export const unenrollDeviceApi = (deviceId) =>
  data(ncmApi.post(`devices/${deviceId}/unenroll`));
export const autoEnrollAllApi = (body) =>
  data(ncmApi.post('devices/auto-enroll-all', body));
export const listAutoEnrollJobsApi = () =>
  data(ncmApi.get('devices/auto-enroll/jobs'));
export const getAutoEnrollJobApi = (jobId) =>
  data(ncmApi.get(`devices/auto-enroll/jobs/${jobId}`));

// ── Configuration backups & baselines ───────────────────────────────────────
export const triggerBackupApi = (deviceId) =>
  data(ncmApi.post('backups/trigger', { device_id: deviceId }));
export const listConfigVersionsApi = (deviceId, params = {}) =>
  data(
    ncmApi.get(`backups/${deviceId}/versions`, {
      params: cleanParams({ include_config: false, ...params }),
    })
  );
export const getConfigVersionApi = (deviceId, versionId) =>
  data(
    ncmApi.get(`backups/${deviceId}/versions`, {
      params: { version_id: versionId },
    })
  ).then((rows) => rows?.[0]);
export const downloadConfigVersionApi = (deviceId, versionId) =>
  ncmApi.get(`backups/${deviceId}/versions/${versionId}/download`, {
    responseType: 'blob',
  });
export const getConfigDiffApi = (deviceId, v1, v2) =>
  data(
    ncmApi.get(`backups/${deviceId}/diff`, {
      params: cleanParams({
        v1_config_version_id: v1,
        v2_config_version_id: v2,
      }),
    })
  );
export const setDeviceBaselineApi = (deviceId, versionId) =>
  data(
    ncmApi.post(`backups/${deviceId}/baseline`, null, {
      params: cleanParams({ version_id: versionId }),
    })
  );
/** Back up many devices now (background job). body: { device_ids } or { all_ncm_devices: true } */
export const triggerBulkBackupApi = (body) =>
  data(ncmApi.post('backups/trigger-bulk', body));
/** Recent bulk backup jobs of this API process (newest first, without per-device results) */
export const listBulkBackupJobsApi = () =>
  data(ncmApi.get('backups/bulk-jobs'));
export const getBulkBackupJobApi = (jobId) =>
  data(ncmApi.get(`backups/bulk-jobs/${jobId}`));
/** Change log, newest first. params: { since, until (ISO or '24h' / '7d'), device_ids (array or csv),
 *  group, vendor, origin: 'PLANNED' | 'UNPLANNED', limit (≤1000, default 100), offset }
 *  → { items: [{ device_id, hostname, ip, vendor, device_group, from_version_id, from_version_number,
 *  to_version_id, to_version_number, lines_added, lines_removed, change_summary, source, created_by,
 *  created_at, job_type: 'DEPLOYMENT' | 'RESTORE' | null, job_id, requested_by, run_id, run_label,
 *  change_reason, origin }], total, limit, offset, since, until, generated_at } */
export const listConfigChangesApi = (params = {}) =>
  data(ncmApi.get('backups/changes', { params: csvParams(params) }));
/** → { policy, label, options: [{ value, label }], storage_available, note?, updated_at, updated_by } */
export const getBaselinePolicyApi = () =>
  data(ncmApi.get('backups/baseline-policy'));
/** body: { policy: 'KEEP_FIRST' | 'LATEST', apply_to_existing } */
export const setBaselinePolicyApi = (body) =>
  data(ncmApi.put('backups/baseline-policy', body));
export const setBaselineAllApi = (params) =>
  data(
    ncmApi.post('backups/baseline/set-all', null, {
      params: cleanParams(params),
    })
  );

// ── Backup schedules ────────────────────────────────────────────────────────
export const listBackupSchedulesApi = (params) =>
  data(ncmApi.get('backup-schedules/', { params: cleanParams(params) }));
export const getBackupScheduleApi = (id) =>
  data(ncmApi.get(`backup-schedules/${id}`));
export const createBackupScheduleApi = (body) =>
  data(ncmApi.post('backup-schedules/', body));
export const updateBackupScheduleApi = (body) =>
  data(ncmApi.put('backup-schedules/', body));
export const deleteBackupScheduleApi = (id) =>
  data(ncmApi.delete(`backup-schedules/${id}`));
export const triggerBackupScheduleApi = (scheduleId) =>
  data(
    ncmApi.post('backup-schedules/trigger', null, {
      params: cleanParams({ schedule_id: scheduleId }),
    })
  );
/** Read-only: devices a schedule with these targets would cover. body: {schedule_scope, device_id, device_group, target_filters} */
export const previewScheduleTargetsApi = (body, params) =>
  data(
    ncmApi.post('backup-schedules/preview-targets', body, {
      params: cleanParams(params),
    })
  );

// ── Drift detection ─────────────────────────────────────────────────────────
export const runDriftApi = (deviceId) =>
  data(
    ncmApi.post('drift/run', null, {
      params: cleanParams({ device_id: deviceId }),
    })
  );
export const listDriftResultsApi = (params) =>
  data(ncmApi.get('drift', { params: cleanParams(params) }));

// ── Compliance ──────────────────────────────────────────────────────────────
export const listPoliciesApi = (params) =>
  data(ncmApi.get('policies', { params: cleanParams(params) }));
export const createPolicyApi = (body) => data(ncmApi.post('policies', body));
export const updatePolicyApi = (body) => data(ncmApi.put('policies', body));
export const disablePolicyApi = (policyId) =>
  data(ncmApi.delete('policies', { data: { policy_id: policyId } }));
export const disableRuleApi = (policyId, ruleId) =>
  data(
    ncmApi.delete('policies', {
      data: { policy_id: policyId, rule_id: ruleId },
    })
  );
export const listRulesApi = (policyId, params) =>
  data(
    ncmApi.get(`policies/${policyId}/rules`, { params: cleanParams(params) })
  );
export const createRuleApi = (policyId, body) =>
  data(ncmApi.post(`policies/${policyId}/rules`, body));
export const updateRuleApi = (body) => data(ncmApi.put('policies/rules', body));
export const runComplianceApi = (deviceId) =>
  data(
    ncmApi.post('compliance/run', null, {
      params: cleanParams({ device_id: deviceId }),
    })
  );
export const listComplianceResultsApi = (params) =>
  data(ncmApi.get('compliance/results', { params: cleanParams(params) }));

// ── Configuration templates ─────────────────────────────────────────────────
export const listTemplatesApi = (params) =>
  data(ncmApi.get('templates', { params: cleanParams(params) }));
/** One template by id (disabled ones too); 404 when it does not exist. */
export const getTemplateApi = (id) => data(ncmApi.get(`templates/${id}`));
export const createTemplateApi = (body) => data(ncmApi.post('templates', body));
export const updateTemplateApi = (body) => data(ncmApi.put('templates', body));
export const deleteTemplateApi = (id) => data(ncmApi.delete(`templates/${id}`));
export const listTemplateVersionsApi = (templateId, params) =>
  data(
    ncmApi.get(`templates/${templateId}/versions`, {
      params: cleanParams(params),
    })
  );
export const getTemplateVersionApi = (versionId) =>
  data(ncmApi.get(`templates/versions/${versionId}`));
export const createTemplateVersionApi = (body) =>
  data(ncmApi.post('templates/versions', body));
export const promoteTemplateVersionApi = (versionId) =>
  data(ncmApi.post(`templates/versions/${versionId}/promote`));
export const listTemplateVariablesApi = (templateId, params) =>
  data(
    ncmApi.get(`templates/${templateId}/variables`, {
      params: cleanParams(params),
    })
  );
export const createTemplateVariableApi = (body) =>
  data(ncmApi.post('templates/variables', body));
export const updateTemplateVariableApi = (body) =>
  data(ncmApi.put('templates/variables', body));
export const deleteTemplateVariableApi = (templateId, variableId) =>
  data(ncmApi.delete(`templates/${templateId}/variables/${variableId}`));
export const validateTemplateApi = (body) =>
  data(ncmApi.post('templates/validate', body));
export const previewTemplateApi = (body) =>
  data(ncmApi.post('templates/preview', body));

// ── Deployments ─────────────────────────────────────────────────────────────
/** params: { status (one, csv or array), since ('24h' / '7d' / ISO), run_id, device_id, template_id,
 *  requested_by, search, page, page_size }. Items carry run_id, run_label. */
export const listDeploymentsApi = (params) =>
  data(ncmApi.get('deployments', { params: csvParams(params) }));
export const getDeploymentApi = (jobId) =>
  data(ncmApi.get(`deployments/${jobId}`));
/** body: { device_id, template_id, template_version_id?, variables, description?, change_reason?,
 *  run_id? (UUID shared by one run), run_label? (e.g. 'DEP-12'), async_execution } */
export const createDeploymentApi = (body) =>
  data(ncmApi.post('deployments', body));
export const cancelDeploymentApi = (jobId) =>
  data(ncmApi.post(`deployments/${jobId}/cancel`));
export const deleteDeploymentApi = (jobId) =>
  data(ncmApi.delete(`deployments/${jobId}`));
export const rollbackDeploymentApi = (jobId) =>
  data(ncmApi.post(`deployments/${jobId}/rollback`));

// ── Rollback & recovery ─────────────────────────────────────────────────────
export const previewRollbackApi = (body) =>
  data(ncmApi.post('rollbacks/preview', body));
/** body: { device_id, source_type: 'VERSION' | 'DEPLOYMENT_PRE_BACKUP', target_config_version_id?,
 *  deployment_job_id?, change_reason (saved on the job), run_id? (UUID), run_label? (e.g. 'RST-4'),
 *  async_execution } */
export const createRollbackApi = (body) => data(ncmApi.post('rollbacks', body));
/** params: { status (one, csv or array), since ('24h' / '7d' / ISO), run_id, device_id, source_type,
 *  deployment_job_id, requested_by, search, page, page_size }. Items carry change_reason, run_id, run_label. */
export const listRollbacksApi = (params) =>
  data(ncmApi.get('rollbacks', { params: csvParams(params) }));
export const getRollbackApi = (jobId) => data(ncmApi.get(`rollbacks/${jobId}`));
export const cancelRollbackApi = (jobId) =>
  data(ncmApi.post(`rollbacks/${jobId}/cancel`));

// ── Routing: jump hosts, route policies, device routing ─────────────────────
export const listJumpHostsApi = (params) =>
  data(ncmApi.get('jump-hosts', { params: cleanParams(params) }));
export const getJumpHostApi = (id) => data(ncmApi.get(`jump-hosts/${id}`));
export const createJumpHostApi = (body) => data(ncmApi.post('jump-hosts', body));
export const updateJumpHostApi = (id, body) =>
  data(ncmApi.put(`jump-hosts/${id}`, body));
export const deleteJumpHostApi = (id) =>
  data(ncmApi.delete(`jump-hosts/${id}`, { params: { cascade: true } }));
export const testJumpHostApi = (id) =>
  data(ncmApi.post(`jump-hosts/${id}/test`));

export const listRoutePoliciesApi = (params) =>
  data(ncmApi.get('routing/policies', { params: cleanParams(params) }));
export const getRoutePolicyApi = (id) =>
  data(ncmApi.get(`routing/policies/${id}`));
export const createRoutePolicyApi = (body) =>
  data(ncmApi.post('routing/policies', body));
export const updateRoutePolicyApi = (id, body) =>
  data(ncmApi.put(`routing/policies/${id}`, body));
export const deleteRoutePolicyApi = (id) =>
  data(ncmApi.delete(`routing/policies/${id}`, { params: { cascade: true } }));
export const addPolicyJumpHostApi = (policyId, jumpHostId, orderNum = 0) =>
  data(
    ncmApi.post(`routing/policies/${policyId}/jump-hosts`, {
      jump_host_id: jumpHostId,
      order_num: orderNum,
    })
  );
export const removePolicyJumpHostApi = (policyId, jumpHostId) =>
  data(ncmApi.delete(`routing/policies/${policyId}/jump-hosts/${jumpHostId}`));

export const listDeviceRoutingApi = (params) =>
  data(ncmApi.get('routing/devices', { params: cleanParams(params) }));
export const updateDeviceRoutingApi = (body) =>
  data(ncmApi.put('routing/devices', body));
export const previewDeviceRouteApi = (deviceId) =>
  data(ncmApi.get(`routing/devices/${deviceId}/route`));

// ── sFlow (Aruba CX) ─────────────────────────────────────────────────────────
export const listSflowDevicesApi = () =>
  data(ncmApi.get('sflow/supported-devices'));
export const listSflowStatusApi = (params) =>
  data(ncmApi.get('sflow/status', { params: cleanParams(params) }));
export const getSflowStatusApi = (deviceId) =>
  data(ncmApi.get(`sflow/status/${deviceId}`));
export const discoverSflowApi = (deviceId) =>
  data(ncmApi.post(`sflow/discover/${deviceId}`));
/** One device; dry_run=true previews (no change), false applies + verifies + saves. */
export const configureSflowApi = (body) =>
  data(ncmApi.post('sflow/configure', body));
export const configureSflowBulkApi = (body) =>
  data(ncmApi.post('sflow/configure/bulk', body));
export const listSflowJobsApi = (params) =>
  data(ncmApi.get('sflow/jobs', { params: cleanParams(params) }));
export const getSflowJobApi = (id) => data(ncmApi.get(`sflow/job/${id}`));
