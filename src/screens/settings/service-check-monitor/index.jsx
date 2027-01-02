'use client';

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
  deleteServiceCheckApi,
  getServiceChecksApi,
} from '@/networking/settings/monitor/service-checks-apis';
import { formatDayTime, formatTimesInText } from '@/utils/time';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import { CheckForm } from './check-form';
import { CHECK_KINDS, formatTarget } from './check-kinds';
import localStyles from './styles.module.css';

const REFRESH_MS = 15000; // as often as the worker looks for due checks
const COLUMNS = [
  { key: 'name', label: 'Monitor', width: '17%' },
  { key: 'status', label: 'Status', width: '17%' },
  { key: 'kind', label: 'Type', width: '135px' },
  { key: 'target', label: 'Target' },
  { key: 'device_name', label: 'Host', width: '14%' },
  { key: 'response_ms', label: 'Response', width: '105px' },
  { key: 'last_checked_at', label: 'Last check', width: '110px' },
  { key: 'actions', label: 'Actions', align: 'right', width: '110px' },
];
const STATUS_BADGES = {
  working: { variant: 'success', label: 'Working' },
  warning: { variant: 'warning', label: 'Ends soon' },
  failed: { variant: 'danger', label: 'Failed' },
};

// What needs attention comes first; the others stay in the order of their names
const STATUS_ORDER = { failed: 0, warning: 1 };
const getOrder = ({ is_enabled, status }) =>
  is_enabled ? (STATUS_ORDER[status] ?? 2) : 2;

const formatResponse = (ms) => {
  if (ms === null) return '-';
  return ms === 0 ? '< 1 ms' : `${ms} ms`;
};

const ServiceCheckMonitorSettings = () => {
  const [checks, setChecks] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [openForm, setOpenForm] = useState(null); // { check }, null for a new one
  const [checkToDelete, setCheckToDelete] = useState(null);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const loadChecks = useCallback(
    () =>
      getServiceChecksApi()
        .then(({ data }) => {
          setChecks(data.items);
          setLoadError('');
        })
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    []
  );
  useEffect(() => {
    loadChecks();
    const timer = setInterval(loadChecks, REFRESH_MS);
    return () => clearInterval(timer);
  }, [loadChecks]);

  if (!checks) return <LoadError text={loadError} />;

  const text = search.trim().toLowerCase();
  const foundChecks = checks
    .filter((check) =>
      [
        check.name,
        check.is_enabled ? STATUS_BADGES[check.status]?.label : 'Off',
        check.device_name,
        CHECK_KINDS[check.kind].label,
        formatTarget(check),
      ].some((value) => value?.toLowerCase().includes(text))
    )
    .sort((a, b) => getOrder(a) - getOrder(b));
  const lastPage = Math.max(1, Math.ceil(foundChecks.length / pageSize));
  const shownPage = Math.min(page, lastPage);

  const handleSaved = () => {
    setOpenForm(null);
    loadChecks();
  };

  const handleDelete = async () => {
    const { id } = checkToDelete;
    setCheckToDelete(null);
    const answer = await run('delete', () => deleteServiceCheckApi(id));
    if (answer) showSuccess(answer.message);
    loadChecks();
  };

  const renderStatus = (check) => {
    if (!check.is_enabled) return <Badge>Off</Badge>;
    if (!check.status) return <Badge variant="info">Waiting</Badge>;
    const { variant, label } = STATUS_BADGES[check.status];
    return (
      <>
        <Badge variant={variant}>{label}</Badge>
        <p
          className={clsx(
            localStyles.message,
            localStyles[`message_${check.status}`]
          )}
        >
          {formatTimesInText(check.message)}
        </p>
      </>
    );
  };

  const renderCell = (check, { key }) => {
    switch (key) {
      case 'name':
        return <span className={localStyles.name}>{check.name}</span>;
      case 'kind':
        return <Badge variant="cyan">{CHECK_KINDS[check.kind].label}</Badge>;
      case 'target':
        return formatTarget(check);
      case 'last_checked_at':
        return check.last_checked_at
          ? formatDayTime(check.last_checked_at)
          : 'None yet';
      case 'response_ms':
        return formatResponse(check.response_ms);
      case 'status':
        return renderStatus(check);
      case 'actions':
        return (
          <ActionCell
            actions={[
              {
                icon: 'mdi:pencil',
                title: 'Edit',
                variant: 'primary',
                onClick: () => setOpenForm({ check }),
                disabled: !!busy,
              },
              {
                icon: 'mdi:trash-can-outline',
                title: 'Delete',
                variant: 'danger',
                onClick: () => setCheckToDelete(check),
                disabled: !!busy,
              },
            ]}
          />
        );
      default:
        return check[key] || '-';
    }
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Network Service Check</h2>
            <p className={styles.pageDescription}>
              The NMS server tests whether these services answer. A service that
              keeps failing opens an alert in the Alert Center.
            </p>
          </div>
          <div className={styles.headerActions}>
            <Button variant="cyan" onClick={() => setOpenForm({ check: null })}>
              Add Service Check
            </Button>
          </div>
        </div>
        <RefreshError text={loadError} />

        <div className={styles.settingsSection}>
          <div className={styles.toolbar}>
            <div className={styles.searchBox}>
              <Icon icon="mdi:magnify" width={18} height={18} />
              <input
                type="text"
                placeholder="Search name, status, type or host"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
          <Table
            className={clsx(styles.wideTable, localStyles.table)}
            columns={COLUMNS}
            data={foundChecks.slice(
              (shownPage - 1) * pageSize,
              shownPage * pageSize
            )}
            keyExtractor={(check) => check.id}
            renderCell={renderCell}
            emptyTitle={checks.length ? 'Nothing found' : 'No service checks yet'}
            emptyMessage={
              checks.length
                ? 'No service check matches the search.'
                : 'Add a check for a website, a port, a certificate or a DNS server.'
            }
            emptyIcon="mdi:monitor"
          />
          <Pagination
            currentPage={shownPage}
            totalItems={foundChecks.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      </div>

      {openForm && (
        <CheckForm
          check={openForm.check}
          onSaved={handleSaved}
          onClose={() => setOpenForm(null)}
        />
      )}

      {checkToDelete && (
        <DeleteConfirmationModal
          isOpen
          onClose={() => setCheckToDelete(null)}
          onConfirm={handleDelete}
          itemName={checkToDelete.name}
          itemType="Service Check"
          warningText="The service is not tested any more and its open alert is closed. The check can be restored from the Recycle Bin."
        />
      )}
    </div>
  );
};

export default ServiceCheckMonitorSettings;
