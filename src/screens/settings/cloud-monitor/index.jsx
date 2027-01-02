'use client';

import { formatBps, formatPercent } from '@/components/features/netpath/helpers';
import { LoadError, RefreshError } from '@/components/features/settings/shared/load-error';
import { ActionCell } from '@/components/ui/action-cell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { Pagination } from '@/components/ui/pagination';
import { Table } from '@/components/ui/table';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  deleteCloudAccountApi,
  getCloudAccountsApi,
  readCloudAccountApi,
} from '@/networking/settings/monitor/cloud-accounts-apis';
import { formatBytes } from '@/screens/virtualization/shared/format';
import { formatDayTime } from '@/utils/time';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import { AccountForm } from './account-form';
import localStyles from './styles.module.css';

const REFRESH_MS = 30000; // as often as the worker looks for due accounts
const ACCOUNT_COLUMNS = [
  { key: 'name', label: 'Monitor' },
  { key: 'regions', label: 'Region' },
  { key: 'account_number', label: 'Account ID', width: '150px' },
  { key: 'provider', label: 'Type', width: '90px' },
  { key: 'resources', label: 'Resources', width: '110px' },
  { key: 'last_read_at', label: 'Last read', width: '150px' },
  { key: 'status', label: 'Status', width: '24%' },
  { key: 'actions', label: 'Actions', align: 'right', width: '140px' },
];
const RESOURCE_COLUMNS = [
  { key: 'name', label: 'Resource' },
  { key: 'kind', label: 'Type', width: '140px' },
  { key: 'account', label: 'Monitor' },
  { key: 'region', label: 'Region', width: '130px' },
  { key: 'model', label: 'Model' },
  { key: 'cpu_percent', label: 'CPU', width: '80px' },
  { key: 'network_in_bps', label: 'In', width: '100px' },
  { key: 'network_out_bps', label: 'Out', width: '100px' },
  { key: 'size_bytes', label: 'Size', width: '100px' },
  { key: 'state', label: 'State', width: '120px' },
];
const PROVIDERS = { aws: 'AWS' };
const KINDS = {
  ec2: 'EC2 machine',
  rds: 'RDS database',
  elb: 'Load balancer',
  s3: 'S3 bucket',
};
const STATUS_BADGES = {
  connected: { variant: 'success', label: 'Connected' },
  warning: { variant: 'warning', label: 'Partly read' },
  login_failed: { variant: 'danger', label: 'Login refused' },
  error: { variant: 'danger', label: 'Not reachable' },
};
// The words of AWS; every other one is a change in progress
const STATE_VARIANTS = {
  running: 'success',
  available: 'success',
  active: 'success',
  stopped: 'neutral',
  impaired: 'danger',
  active_impaired: 'danger',
  failed: 'danger',
};

const CloudMonitorSettings = () => {
  const [data, setData] = useState(null); // { accounts, resources }
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [openForm, setOpenForm] = useState(null); // { account }, null for a new one
  const [accountToDelete, setAccountToDelete] = useState(null);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const loadData = useCallback(
    () =>
      getCloudAccountsApi()
        .then((response) => {
          setData(response.data);
          setLoadError('');
        })
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    []
  );
  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, REFRESH_MS);
    return () => clearInterval(timer);
  }, [loadData]);

  if (!data) return <LoadError text={loadError} />;

  const { accounts, resources } = data;
  const accountNames = Object.fromEntries(
    accounts.map(({ id, name }) => [id, name])
  );
  const text = search.trim().toLowerCase();
  const foundResources = resources.filter((item) =>
    [
      item.name,
      item.resource_id,
      KINDS[item.kind],
      accountNames[item.cloud_account_id],
      item.region,
      item.model,
      item.state,
    ].some((value) => value?.toLowerCase().includes(text))
  );
  const lastPage = Math.max(1, Math.ceil(foundResources.length / pageSize));
  const shownPage = Math.min(page, lastPage);

  const handleSaved = () => {
    setOpenForm(null);
    loadData();
  };

  const handleRead = async ({ id }) => {
    const account = await run('read', () => readCloudAccountApi(id));
    if (account?.status === 'connected') showSuccess('Cloud account read.');
    loadData();
  };

  const handleDelete = async () => {
    const { id } = accountToDelete;
    setAccountToDelete(null);
    const answer = await run('delete', () => deleteCloudAccountApi(id));
    if (answer) showSuccess(answer.message);
    loadData();
  };

  const renderStatus = (account) => {
    if (!account.is_enabled) return <Badge>Off</Badge>;
    if (!account.status) return <Badge variant="info">Waiting</Badge>;
    const { variant, label } = STATUS_BADGES[account.status];
    return (
      <>
        <Badge variant={variant}>{label}</Badge>
        {account.message && (
          <p className={localStyles.message}>{account.message}</p>
        )}
      </>
    );
  };

  const renderAccountCell = (account, { key }) => {
    switch (key) {
      case 'name':
        return <span className={localStyles.name}>{account.name}</span>;
      case 'regions':
        return account.regions.join(', ');
      case 'provider':
        return <Badge variant="cyan">{PROVIDERS[account.provider]}</Badge>;
      case 'resources':
        return resources.filter((item) => item.cloud_account_id === account.id)
          .length;
      case 'last_read_at':
        return account.last_success_at
          ? formatDayTime(account.last_success_at)
          : 'None yet';
      case 'status':
        return renderStatus(account);
      case 'actions':
        return (
          <ActionCell
            actions={[
              {
                icon: 'mdi:refresh',
                title: 'Read now',
                onClick: () => handleRead(account),
                disabled: !!busy,
              },
              {
                icon: 'mdi:pencil',
                title: 'Edit',
                variant: 'primary',
                onClick: () => setOpenForm({ account }),
                disabled: !!busy,
              },
              {
                icon: 'mdi:trash-can-outline',
                title: 'Delete',
                variant: 'danger',
                onClick: () => setAccountToDelete(account),
                disabled: !!busy,
              },
            ]}
          />
        );
      default:
        return account[key] || '-';
    }
  };

  const renderResourceCell = (item, { key }) => {
    switch (key) {
      case 'name':
        return <span className={localStyles.name}>{item.name}</span>;
      case 'kind':
        return KINDS[item.kind];
      case 'account':
        return accountNames[item.cloud_account_id];
      case 'cpu_percent':
        return formatPercent(item.cpu_percent);
      case 'network_in_bps':
      case 'network_out_bps':
        return formatBps(item[key]);
      case 'size_bytes':
        return formatBytes(item.size_bytes);
      case 'state':
        return item.state ? (
          <Badge variant={STATE_VARIANTS[item.state] || 'info'}>
            {item.state.replaceAll('_', ' ')}
          </Badge>
        ) : (
          '—'
        );
      default:
        return item[key] || '—';
    }
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Cloud Monitor</h2>
            <p className={styles.pageDescription}>
              AWS accounts and their machines, databases, load balancers and
              buckets. The NMS only reads them.
            </p>
          </div>
          <div className={styles.headerActions}>
            <Button
              variant="cyan"
              onClick={() => setOpenForm({ account: null })}
            >
              Add Cloud Account
            </Button>
          </div>
        </div>
        <RefreshError text={loadError} />

        <div className={styles.settingsSection}>
          <Table
            className={clsx(styles.wideTable, localStyles.table)}
            columns={ACCOUNT_COLUMNS}
            data={accounts}
            keyExtractor={(account) => account.id}
            renderCell={renderAccountCell}
            emptyTitle="No cloud accounts yet"
            emptyMessage="Add an AWS account with a read-only access key. vCenter servers are in Virtualization."
            emptyIcon="mdi:cloud-off-outline"
          />
        </div>

        {accounts.length > 0 && (
          <div className={clsx(styles.settingsSection, localStyles.resources)}>
            <h3 className={styles.sectionTitle}>Resources</h3>
            <div className={styles.toolbar}>
              <div className={styles.searchBox}>
                <Icon icon="mdi:magnify" width={18} height={18} />
                <input
                  type="text"
                  placeholder="Search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>
            <Table
              className={clsx(localStyles.scroll, localStyles.table)}
              columns={RESOURCE_COLUMNS}
              data={foundResources.slice(
                (shownPage - 1) * pageSize,
                shownPage * pageSize
              )}
              keyExtractor={(item) => item.id}
              renderCell={renderResourceCell}
              emptyTitle={resources.length ? 'Nothing found' : 'No resources'}
              emptyMessage={
                resources.length
                  ? 'No resource matches the search.'
                  : 'Nothing was found in the chosen regions.'
              }
              emptyIcon="mdi:cloud-off-outline"
            />
            <Pagination
              currentPage={shownPage}
              totalItems={foundResources.length}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </div>
        )}
      </div>

      {openForm && (
        <AccountForm
          account={openForm.account}
          onSaved={handleSaved}
          onClose={() => setOpenForm(null)}
        />
      )}

      {accountToDelete && (
        <DeleteConfirmationModal
          isOpen
          onClose={() => setAccountToDelete(null)}
          onConfirm={handleDelete}
          itemName={accountToDelete.name}
          itemType="Cloud Account"
          warningText="Nothing changes in the cloud itself. The account can be restored from the Recycle Bin."
        />
      )}
    </div>
  );
};

export default CloudMonitorSettings;
