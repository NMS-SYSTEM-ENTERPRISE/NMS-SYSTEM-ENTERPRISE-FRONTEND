'use client';

import { LoadError, RefreshError } from '@/components/features/settings/shared/load-error';
import { SwitchOffModal } from '@/components/features/settings/shared/switch-off';
import { ActionCell } from '@/components/ui/action-cell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { Pagination } from '@/components/ui/pagination';
import { Table } from '@/components/ui/table';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  deleteNetRouteApi,
  getNetRoutesApi,
  runNetRouteApi,
  updateNetRouteApi,
} from '@/networking/settings/monitor/netroutes-apis';
import { formatDayTime } from '@/utils/time';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import { RouteForm } from './route-form';
import { RoutePath } from './route-path';
import { formatLatency, formatStatus, StatusBadge } from './route-status';
import localStyles from './styles.module.css';

const REFRESH_MS = 30000;
const REFRESH_WHILE_CHECKING_MS = 5000;

const COLUMNS = [
  { key: 'name', label: 'Route name' },
  { key: 'status', label: 'Status', width: '190px' },
  { key: 'target', label: 'Destination' },
  { key: 'path', label: 'Path', width: '150px' },
  { key: 'interval', label: 'Interval', width: '100px' },
  { key: 'last_run_at', label: 'Last check', width: '165px' },
  { key: 'is_enabled', label: 'Manage status', width: '145px' },
  { key: 'actions', label: 'Actions', align: 'right', width: '190px' },
];

const isChecking = (route) =>
  route.is_enabled && !!(route.requested_at || route.started_at);

// What needs attention comes first; the others stay in the order of their names
const STATUS_ORDER = { not_reached: 0, failed: 1 };
const getOrder = ({ is_enabled, last_status }) =>
  is_enabled ? (STATUS_ORDER[last_status] ?? 2) : 2;

const getStatusText = (route) => {
  if (!route.is_enabled) return 'Off';
  if (route.started_at) return 'Running';
  if (route.requested_at || !route.last_status) return 'Waiting';
  return formatStatus(route.last_status);
};

const renderStatus = (route) => {
  if (!route.is_enabled) return <Badge>{getStatusText(route)}</Badge>;
  if (isChecking(route) || !route.last_status)
    return <Badge variant="info">{getStatusText(route)}</Badge>;
  return (
    <>
      <StatusBadge status={route.last_status} />
      {route.last_status === 'not_reached' && route.failures > 1 && (
        <p className={localStyles.detail}>{route.failures} times in a row</p>
      )}
      {route.last_error && (
        <p className={localStyles.error}>{route.last_error}</p>
      )}
    </>
  );
};

const NetRouteSettings = () => {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [openForm, setOpenForm] = useState(null); // { route }, null for a new one
  const [openPath, setOpenPath] = useState(null); // the route
  const [routeToDelete, setRouteToDelete] = useState(null);
  const [routeToSwitchOff, setRouteToSwitchOff] = useState(null);
  const isAdmin = useIsAdmin();
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const loadRoutes = useCallback(
    () =>
      getNetRoutesApi()
        .then((response) => {
          setData(response.data);
          setLoadError('');
        })
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    []
  );
  const refreshMs = data?.items.some(isChecking)
    ? REFRESH_WHILE_CHECKING_MS
    : REFRESH_MS;

  useEffect(() => {
    loadRoutes();
  }, [loadRoutes]);
  useEffect(() => {
    const timer = setInterval(loadRoutes, refreshMs);
    return () => clearInterval(timer);
  }, [loadRoutes, refreshMs]);

  if (!data) return <LoadError text={loadError} />;

  const text = search.trim().toLowerCase();
  const routes = data.items
    .filter((route) =>
      [route.name, route.target, getStatusText(route)].some((value) =>
        value.toLowerCase().includes(text)
      )
    )
    .sort((a, b) => getOrder(a) - getOrder(b));
  const lastPage = Math.max(1, Math.ceil(routes.length / pageSize));
  const shownPage = Math.min(page, lastPage);
  const isLocked = !!busy || !isAdmin;

  const handleSaved = () => {
    setOpenForm(null);
    loadRoutes();
  };

  const handleSwitch = async (route, isEnabled) => {
    setRouteToSwitchOff(null);
    const saved = await run('switch', () =>
      updateNetRouteApi(route.id, {
        name: route.name,
        target: route.target,
        interval_minutes: route.interval_minutes,
        max_hops: route.max_hops,
        failures_for_alert: route.failures_for_alert,
        is_enabled: isEnabled,
      })
    );
    if (saved)
      showSuccess(`"${saved.name}" is switched ${isEnabled ? 'on' : 'off'}.`);
    loadRoutes();
  };

  const handleRun = async (route) => {
    const answer = await run('run', () => runNetRouteApi(route.id));
    if (answer) showSuccess(answer.message);
    loadRoutes();
  };

  const handleDelete = async () => {
    const { id } = routeToDelete;
    setRouteToDelete(null);
    const answer = await run('delete', () => deleteNetRouteApi(id));
    if (answer) showSuccess(answer.message);
    loadRoutes();
  };

  const renderCell = (route, { key }) => {
    switch (key) {
      case 'name':
        return <span className={styles.table_name}>{route.name}</span>;
      case 'target':
        return route.target;
      case 'interval':
        return `${route.interval_minutes} min`;
      case 'last_run_at':
        return route.last_run_at ? formatDayTime(route.last_run_at) : 'None yet';
      case 'path':
        return route.last_status === 'reached'
          ? `${route.last_hop_count} ${route.last_hop_count === 1 ? 'hop' : 'hops'}, ${formatLatency(route.last_latency_ms)}`
          : '-';
      case 'status':
        return renderStatus(route);
      case 'is_enabled':
        return (
          <ToggleSwitch
            checked={route.is_enabled}
            onChange={(value) =>
              value ? handleSwitch(route, true) : setRouteToSwitchOff(route)
            }
            disabled={isLocked}
            showInlineLabel
          />
        );
      case 'actions':
        return (
          <ActionCell
            actions={[
              {
                icon: 'mdi:routes',
                title: 'Show the path',
                onClick: () => setOpenPath(route),
              },
              {
                icon: 'mdi:play-circle',
                title: 'Check now',
                variant: 'primary',
                onClick: () => handleRun(route),
                disabled: isLocked || !route.is_enabled || isChecking(route),
              },
              {
                icon: 'mdi:pencil',
                title: 'Edit',
                variant: 'primary',
                onClick: () => setOpenForm({ route }),
                disabled: isLocked,
              },
              {
                icon: 'mdi:trash-can-outline',
                title: 'Delete',
                variant: 'danger',
                onClick: () => setRouteToDelete(route),
                disabled: isLocked,
              },
            ]}
          />
        );
      default:
        return route[key];
    }
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>NetRoute Settings</h2>
            <p className={styles.pageDescription}>
              Follows the network path from the NMS server to chosen
              destinations and opens an alert when one is not reached.
            </p>
          </div>
        </div>
        <RefreshError text={loadError} />

        <div className={styles.settingsSection}>
          <div className={styles.toolbar}>
            <div className={styles.searchBox}>
              <Icon icon="mdi:magnify" width={18} height={18} />
              <input
                type="text"
                placeholder="Search name, destination or status"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <Button
              variant="cyan"
              onClick={() => setOpenForm({ route: null })}
              disabled={isLocked}
            >
              Create NetRoute
            </Button>
          </div>
          <Table
            className={clsx(styles.wideTable, localStyles.table)}
            columns={COLUMNS}
            data={routes.slice(
              (shownPage - 1) * pageSize,
              shownPage * pageSize
            )}
            keyExtractor={(route) => route.id}
            renderCell={renderCell}
            emptyTitle={text ? 'No routes found' : 'No routes yet'}
            emptyMessage={
              text
                ? 'Nothing matches your search.'
                : 'Create a NetRoute to follow the path to a destination.'
            }
            emptyIcon="mdi:routes"
          />
          <Pagination
            currentPage={shownPage}
            totalItems={routes.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
          <p className={`${styles.pageDescription} ${localStyles.pageNote}`}>
            The path to every monitored device is checked every{' '}
            {data.device_interval_minutes} minutes already; add only other
            destinations, or devices to check more often. Some computers and
            firewalls never answer these checks: they are shown as not reached
            although they work.
          </p>
        </div>
      </div>

      {openForm && (
        <RouteForm
          route={openForm.route}
          onSaved={handleSaved}
          onClose={() => setOpenForm(null)}
        />
      )}

      {openPath && (
        <RoutePath route={openPath} onClose={() => setOpenPath(null)} />
      )}

      {routeToSwitchOff && (
        <SwitchOffModal
          itemName={routeToSwitchOff.name}
          onConfirm={() => handleSwitch(routeToSwitchOff, false)}
          onClose={() => setRouteToSwitchOff(null)}
        />
      )}

      {routeToDelete && (
        <DeleteConfirmationModal
          isOpen
          onClose={() => setRouteToDelete(null)}
          onConfirm={handleDelete}
          itemName={routeToDelete.name}
          itemType="NetRoute"
          warningText="Its checks stop and its open alert is closed. The route can be restored from the Recycle Bin, without its old checks."
        />
      )}
    </div>
  );
};

export default NetRouteSettings;
