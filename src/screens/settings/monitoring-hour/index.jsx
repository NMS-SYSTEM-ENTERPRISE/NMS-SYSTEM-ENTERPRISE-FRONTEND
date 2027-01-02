'use client';

import { LoadError, RefreshError } from '@/components/features/settings/shared/load-error';
import { ActionCell } from '@/components/ui/action-cell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { Pagination } from '@/components/ui/pagination';
import { Table } from '@/components/ui/table';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  deleteMonitoringHoursApi,
  getMonitoringHoursApi,
  getMonitoringHoursDevicesApi,
} from '@/networking/settings/monitor/monitoring-hours-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import { HoursForm } from './hours-form';
import localStyles from './styles.module.css';
import { formatSlot } from './time-slots';

const REFRESH_MS = 60000;
const COLUMNS = [
  { key: 'name', label: 'Monitoring hour' },
  { key: 'slots', label: 'Hours' },
  { key: 'device_count', label: 'Used count', width: '125px' },
  { key: 'is_open', label: 'New alerts now', width: '155px' },
  { key: 'actions', label: 'Actions', align: 'right', width: '110px' },
];
// Not in the database: it is what a device without monitoring hours has
const ALWAYS_ID = 'always';
const getStatusText = ({ is_open }) => (is_open ? 'On' : 'Paused');

const MonitoringHour = () => {
  const [hoursList, setHoursList] = useState(null); // { items, always_count }
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [openForm, setOpenForm] = useState(null); // { hours, devices }, hours: null for new ones
  const [hoursToDelete, setHoursToDelete] = useState(null);
  const isAdmin = useIsAdmin();
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const loadHours = useCallback(
    () =>
      getMonitoringHoursApi()
        .then(({ data }) => {
          setHoursList(data);
          setLoadError('');
        })
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    []
  );
  useEffect(() => {
    loadHours();
    const timer = setInterval(loadHours, REFRESH_MS);
    return () => clearInterval(timer);
  }, [loadHours]);

  if (!hoursList) return <LoadError text={loadError} />;

  const text = search.trim().toLowerCase();
  const rows = [
    {
      id: ALWAYS_ID,
      name: '24 x 7',
      description: 'Every device without a monitoring hour of its own.',
      device_count: hoursList.always_count,
      is_open: true,
    },
    ...hoursList.items,
  ].filter((row) =>
    [row.name, row.description, getStatusText(row)].some((value) =>
      value?.toLowerCase().includes(text)
    )
  );
  const lastPage = Math.max(1, Math.ceil(rows.length / pageSize));
  const shownPage = Math.min(page, lastPage);

  const handleOpenForm = async (hours) => {
    const data = await run('devices', getMonitoringHoursDevicesApi);
    if (data) setOpenForm({ hours, devices: data.items });
  };

  const handleSaved = () => {
    setOpenForm(null);
    loadHours();
  };

  const handleDelete = async () => {
    const { id } = hoursToDelete;
    setHoursToDelete(null);
    const answer = await run('delete', () => deleteMonitoringHoursApi(id));
    if (answer) showSuccess(answer.message);
    loadHours();
  };

  const getOtherNames = (hours) =>
    Object.fromEntries(
      hoursList.items
        .filter(({ id }) => id !== hours?.id)
        .map(({ id, name }) => [id, name])
    );

  const renderCell = (row, { key }) => {
    switch (key) {
      case 'name':
        return (
          <>
            <span className={styles.table_name}>{row.name}</span>
            {row.description && (
              <p className={styles.pageDescription}>{row.description}</p>
            )}
          </>
        );
      case 'slots':
        return row.id === ALWAYS_ID
          ? 'Always'
          : row.slots.map((slot, index) => (
              <div key={index}>{formatSlot(slot)}</div>
            ));
      case 'is_open':
        return (
          <Badge variant={row.is_open ? 'success' : undefined}>
            {getStatusText(row)}
          </Badge>
        );
      case 'actions': {
        const isBuiltIn = row.id === ALWAYS_ID;
        return (
          <ActionCell
            actions={[
              {
                icon: 'mdi:pencil',
                title: isBuiltIn ? 'Built in: cannot be changed' : 'Edit',
                variant: 'primary',
                onClick: () => handleOpenForm(row),
                disabled: !!busy || !isAdmin || isBuiltIn,
              },
              {
                icon: 'mdi:trash-can-outline',
                title: isBuiltIn ? 'Built in: cannot be deleted' : 'Delete',
                variant: 'danger',
                onClick: () => setHoursToDelete(row),
                disabled: !!busy || !isAdmin || isBuiltIn,
              },
            ]}
          />
        );
      }
      default:
        return row[key];
    }
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Monitoring Hour</h2>
            <p className={styles.pageDescription}>
              Outside its monitoring hours a device opens no new alert, and so
              no ticket. Everything else goes on 24 x 7: ping, readings, device
              status, SLA, and the closing of open alerts. A fault that is still
              there when the hours start opens its alert then.
            </p>
          </div>
        </div>
        <RefreshError text={loadError} />

        <div className={styles.toolbar}>
          <div className={styles.searchBox}>
            <Icon icon="mdi:magnify" width={18} height={18} />
            <input
              type="text"
              placeholder="Search name, description or status"
              aria-label="Search monitoring hours"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Button
            variant="cyan"
            onClick={() => handleOpenForm(null)}
            disabled={!!busy || !isAdmin}
          >
            Create Monitoring Hour
          </Button>
        </div>

        <div className={styles.settingsSection}>
          <Table
            className={clsx(styles.wideTable, localStyles.table)}
            columns={COLUMNS}
            data={rows.slice((shownPage - 1) * pageSize, shownPage * pageSize)}
            keyExtractor={(row) => row.id}
            renderCell={renderCell}
            emptyTitle="Nothing found"
            emptyMessage="No monitoring hour fits this search."
            emptyIcon="mdi:magnify"
          />
          <Pagination
            currentPage={shownPage}
            totalItems={rows.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
          <p className={`${styles.pageDescription} ${localStyles.note}`}>
            Alerts of vCenters and of the disks of the NMS server always open.
          </p>
        </div>
      </div>

      {openForm && (
        <HoursForm
          hours={openForm.hours}
          devices={openForm.devices}
          hoursNames={getOtherNames(openForm.hours)}
          onSaved={handleSaved}
          onClose={() => setOpenForm(null)}
        />
      )}

      {hoursToDelete && (
        <DeleteConfirmationModal
          isOpen
          onClose={() => setHoursToDelete(null)}
          onConfirm={handleDelete}
          itemName={hoursToDelete.name}
          itemType="Monitoring Hour"
          warningText={`Its devices (${hoursToDelete.device_count}) are then monitored 24 x 7. It can be restored from the Recycle Bin, with the devices that have no other monitoring hour by then.`}
        />
      )}
    </div>
  );
};

export default MonitoringHour;
