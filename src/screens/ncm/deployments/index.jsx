'use client';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import {
  cancelDeploymentApi,
  deleteDeploymentApi,
  getDeploymentApi,
  listDeploymentsApi,
  listTemplatesApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AdminOnly,
  DataTable,
  DeviceLabel,
  DevicePicker,
  FilterSelect,
  IconButton,
  NcmPage,
  PageTabs,
  SearchBox,
  useConfirm,
  useDeviceNames,
  useLoader,
  usePolling,
} from '@/screens/ncm/shared/components';
import { JOB_TABS } from '@/screens/ncm/shared/nav';
import {
  JOB_TERMINAL,
  errorMessage,
  formatStatus,
} from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import jobStyles from '@/screens/ncm/shared/jobs.module.css';
import {
  CANCELLABLE,
  ChangeCell,
  DurationCell,
  JobStatusCell,
  RequestedCell,
  STEP_LABEL,
  StatusChips,
  buildJobFooter,
  getDeviceLabel,
  useConfigVersionMap,
  useJobHistory,
} from '@/screens/ncm/shared/job-parts';
import { DeploymentDetail, formatTemplateVersion } from './deployment-detail';
import { DeploymentWizard, NotStartedDevices } from './deployment-wizard';

const Deployments = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const getUrlNumber = (k) =>
    searchParams.get(k) && !Number.isNaN(Number(searchParams.get(k)))
      ? Number(searchParams.get(k))
      : null;
  const presetTemplate = getUrlNumber('template');
  const presetJob = getUrlNumber('job');

  const [filters, setFilters] = useState({
    search: '',
    device_id: getUrlNumber('device'),
    template_id: '',
  });
  const [chip, setChipState] = useState('');
  const [wizard, setWizard] = useState(
    presetTemplate
      ? { template_id: presetTemplate }
      : searchParams.get('new')
        ? {}
        : null
  );
  // ?new=1 also works when this screen is already open (command palette)
  const isNewRequested = Boolean(searchParams.get('new'));
  useEffect(() => {
    if (isNewRequested) setWizard((w) => w || {});
  }, [isNewRequested]);
  const [notStarted, setNotStarted] = useState([]);
  const [detail, setDetail] = useState(null);
  const [ask, confirmDialog] = useConfirm();

  const deviceNames = useDeviceNames();
  const { data: templatesData, error: templatesError } = useLoader(
    () => listTemplatesApi({ page_size: 500 }),
    []
  );
  const templates = useMemo(() => templatesData?.items || [], [templatesData]);
  const templateName = (id) =>
    templates.find((t) => t.id === id)?.name || `Template #${id}`;

  const history = useJobHistory(listDeploymentsApi, filters, chip);
  const { jobs } = history;
  const [configVersions, reloadVersions] = useConfigVersionMap(
    detail ? [detail.device_id] : []
  );

  const setFilter = (k, v) => {
    setFilters((f) => ({ ...f, [k]: v }));
    history.setPage(1);
  };
  const setChip = (c) => {
    setChipState(c);
    history.setPage(1);
  };

  // ?job=ID (links from Rollbacks / Overview) opens that job
  useEffect(() => {
    if (!presetJob) return;
    getDeploymentApi(presetJob)
      .then(setDetail)
      .catch((e) => toast.error(errorMessage(e, 'Deployment not found')));
  }, [presetJob]);

  usePolling(
    async () => {
      try {
        const updatedJob = await getDeploymentApi(detail.job_id);
        // Another job may have been opened, or the window closed, in the meantime
        setDetail((cur) => (cur?.job_id === updatedJob.job_id ? updatedJob : cur));
        if (JOB_TERMINAL.includes(updatedJob.status)) {
          reloadVersions(updatedJob.device_id); // new pre/post backups exist now
          history.refresh(true);
        }
      } catch {
        /* keep last state */
      }
    },
    3000,
    Boolean(detail) && !JOB_TERMINAL.includes(detail?.status)
  );

  const closeDetail = () => {
    setDetail(null);
    if (presetJob) router.replace('/ncm/jobs');
  };

  const confirmCancel = (job) =>
    ask({
      title: `Cancel deployment #${job.job_id}`,
      message: `Stop the deployment of ${templateName(job.template_id)} to ${getDeviceLabel(job.device_id, deviceNames)}.`,
      changes: [
        `The job is marked CANCELLED before any configuration is applied (now: ${STEP_LABEL[job.status] || job.status})`,
        'The device configuration is not changed',
        'Jobs that already reached Apply / Read back cannot be cancelled — the server refuses',
      ],
      danger: true,
      warning: 'Cancelling stops a configuration change in progress.',
      confirmLabel: 'Cancel job',
      onConfirm: async () => {
        try {
          const res = await cancelDeploymentApi(job.job_id);
          if (res.status === 'CANCELLED')
            toast.success(`Deployment #${job.job_id} cancelled`);
          else
            toast.warning(
              `Deployment #${job.job_id} was not cancelled: ${res.error_message || formatStatus(res.status)}`
            );
          setDetail((cur) => (cur?.job_id === job.job_id ? res : cur));
          history.refresh(true);
        } catch (e) {
          toast.error(errorMessage(e));
        }
      },
    });

  const confirmDelete = (job) =>
    ask({
      title: `Delete deployment record #${job.job_id}`,
      message: 'Remove this job from the deployment history.',
      changes: [
        'Only the job record is deleted',
        'The device configuration is NOT changed or rolled back',
        'Its pre- and post-deployment backups stay in Backups',
      ],
      danger: true,
      confirmLabel: 'Delete record',
      onConfirm: async () => {
        try {
          await deleteDeploymentApi(job.job_id);
          toast.success(`Deployment #${job.job_id} record deleted`);
          if (detail?.job_id === job.job_id) closeDetail();
          history.refresh(true);
        } catch (e) {
          toast.error(errorMessage(e));
        }
      },
    });

  // Roll back = guided flow on Rollbacks (diff vs current + confirmation there)
  const rollbackHref = (job) =>
    `/ncm/jobs?tab=restores&device=${job.device_id}&version=${job.pre_backup_config_version_id}&deployment=${job.job_id}`;
  const canRollback = (job) =>
    Boolean(job.pre_backup_config_version_id) &&
    JOB_TERMINAL.includes(job.status);

  const columns = [
    { key: 'job_id', label: 'Job', width: 90 },
    { key: 'device_id', label: 'Device' },
    { key: 'template', label: 'Template' },
    { key: 'status', label: 'Status' },
    { key: 'change', label: 'Change' },
    { key: 'requested', label: 'Requested' },
    { key: 'duration', label: 'Duration' },
    { key: 'actions', label: '', align: 'right' },
  ];

  const renderCell = (j, col) => {
    switch (col.key) {
      case 'job_id':
        return (
          <div title={j.description || j.change_reason || undefined}>
            <strong>#{j.job_id}</strong>
            {(j.description || j.change_reason) && (
              <div
                className={clsx(styles.cellSub, styles.ellipsis)}
                style={{ maxWidth: 160 }}
              >
                {j.description || j.change_reason}
              </div>
            )}
          </div>
        );
      case 'device_id':
        return <DeviceLabel id={j.device_id} names={deviceNames} />;
      case 'template':
        return (
          <div>
            <div
              className={clsx(styles.cellMain, styles.ellipsis)}
              style={{ maxWidth: 220 }}
              title={templateName(j.template_id)}
            >
              {templateName(j.template_id)}
            </div>
            <div className={styles.cellSub}>{formatTemplateVersion(j)}</div>
          </div>
        );
      case 'status':
        return <JobStatusCell job={j} />;
      case 'change':
        return <ChangeCell job={j} />;
      case 'requested':
        return <RequestedCell job={j} inPeriod={history.inPeriod} />;
      case 'duration':
        return <DurationCell job={j} />;
      case 'actions':
        return (
          <div className={styles.rowActions}>
            {CANCELLABLE.includes(j.status) && (
              <AdminOnly>
                <IconButton
                  icon="lucide:square"
                  title="Cancel job (before it applies)"
                  danger
                  onClick={() => confirmCancel(j)}
                />
              </AdminOnly>
            )}
            {canRollback(j) && (
              <AdminOnly>
                <IconButton
                  icon="lucide:undo-2"
                  title="Roll back to the pre-deployment backup (review the diff first)"
                  onClick={() => router.push(rollbackHref(j))}
                />
              </AdminOnly>
            )}
            <IconButton
              icon="lucide:chevron-right"
              title="Details"
              onClick={() => setDetail(j)}
            />
          </div>
        );
      default:
        return j[col.key];
    }
  };

  const hasFilters =
    chip || filters.search || filters.device_id || filters.template_id;

  return (
    <NcmPage
      title="Jobs"
      adminNote="Only administrators can start, cancel or delete deployments."
      icon="lucide:list-checks"
      tabs={<PageTabs tabs={JOB_TABS} value="deployments" />}
      description="Send a template to devices. Every job backs up the device first, applies and saves the change, then reads the configuration back and stores it."
      actions={
        <AdminOnly>
          <Button variant="primary" onClick={() => setWizard({})}>
            <Icon icon="lucide:plus" width={16} /> New deployment
          </Button>
        </AdminOnly>
      }
      subheader={
        <>
          <StatusChips
            value={chip}
            onChange={setChip}
            counts={history.counts}
          />
          <div className={styles.subheaderEnd}>
            <SearchBox
              value={filters.search}
              onChange={(v) => setFilter('search', v)}
              placeholder="Search description / reason…"
            />
            <div className={jobStyles.subFilter}>
              <FilterSelect
                value={filters.template_id}
                onChange={(v) => setFilter('template_id', v)}
                options={templates.map((t) => ({
                  value: t.id,
                  label: t.active ? t.name : `${t.name} (disabled)`,
                }))}
                placeholder="Any template"
              />
            </div>
            <div className={jobStyles.subFilter}>
              <DevicePicker
                value={filters.device_id}
                onChange={(v) => setFilter('device_id', v)}
                placeholder="Any device"
              />
            </div>
          </div>
        </>
      }
      footer={buildJobFooter({ history, chip, setChip, noun: 'deployments' })}
    >
      {notStarted.length > 0 && (
        <NotStartedDevices devices={notStarted} onClose={() => setNotStarted([])} />
      )}
      <div className={clsx(styles.panel, styles.fillPanel, jobStyles.tableArea)}>
        <DataTable
          className={styles.fillTable}
          columns={columns}
          data={jobs}
          keyExtractor={(j) => j.job_id}
          renderCell={renderCell}
          isLoading={history.loading && !jobs.length}
          onRowClick={(j) => setDetail(j)}
          emptyTitle={
            history.error
              ? 'Could not load deployments'
              : hasFilters
                ? 'No matching deployments'
                : history.inPeriod
                  ? 'No deployments in the selected period'
                  : 'No deployments yet'
          }
          emptyMessage={
            history.error
              ? errorMessage(history.error)
              : hasFilters
                ? 'Clear the status chip or filters to see all jobs.'
                : 'A deployment pushes a template to one or more devices.'
          }
        />
        <div className={jobStyles.tableFoot}>
          <Pagination
            currentPage={history.page}
            totalItems={history.total}
            pageSize={history.pageSize}
            onPageChange={history.setPage}
            onPageSizeChange={(s) => {
              history.setPageSize(s);
              history.setPage(1);
            }}
          />
        </div>
      </div>

      {wizard && (
        <AdminOnly>
          <DeploymentWizard
            initial={wizard}
            templates={templates}
            templatesError={templatesError}
            deviceNames={deviceNames}
            onClose={() => {
              setWizard(null);
              if (searchParams.toString()) router.replace('/ncm/jobs');
            }}
            onDone={(created, failed) => {
              setWizard(null);
              if (searchParams.toString()) router.replace('/ncm/jobs');
              history.refresh(true);
              setNotStarted(failed);
              if (created.length === 1) setDetail(created[0]);
              // All statuses: a job that fails at once must stay in sight
              else setChip('');
            }}
          />
        </AdminOnly>
      )}

      <Modal
        isOpen={Boolean(detail)}
        onClose={closeDetail}
        title={detail ? `Deployment #${detail.job_id}` : ''}
        className={styles.wideModal}
      >
        {detail && (
          <DeploymentDetail
            job={detail}
            templateName={templateName}
            configVersions={configVersions}
            deviceNames={deviceNames}
            onCancel={() => confirmCancel(detail)}
            onDelete={() => confirmDelete(detail)}
            rollbackHref={canRollback(detail) ? rollbackHref(detail) : null}
            onRetry={() => {
              const values = Object.fromEntries(
                Object.entries(detail.variables || {}).filter(
                  ([, v]) => !String(v).includes('REDACTED')
                )
              );
              const secrets = Object.keys(detail.variables || {}).filter(
                (name) => !(name in values)
              );
              setDetail(null);
              setWizard({
                template_id: detail.template_id,
                device_ids: [detail.device_id],
                values,
                secrets,
                description: detail.description || '',
                change_reason: detail.change_reason || '',
              });
            }}
          />
        )}
      </Modal>

      {confirmDialog}
    </NcmPage>
  );
};

export default Deployments;
