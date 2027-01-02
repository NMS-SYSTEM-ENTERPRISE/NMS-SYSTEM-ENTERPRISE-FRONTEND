'use client';

import { LoadError, RefreshError } from '@/components/features/settings/shared/load-error';
import { SwitchOffModal } from '@/components/features/settings/shared/switch-off';
import { ActionCell } from '@/components/ui/action-cell';
import { Badge } from '@/components/ui/badge';
import { Pagination } from '@/components/ui/pagination';
import { Table } from '@/components/ui/table';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  getDependenciesApi,
  updateAlertRuleApi,
} from '@/networking/settings/dependency-mapper-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import { getStatusBadge, NMS_SERVER } from './dependencies';
import { DevicesBehind } from './devices-behind';
import { ParentForm } from './parent-form';
import localStyles from './styles.module.css';

const REFRESH_MS = 60000;
const COLUMNS = [
  { key: 'name', label: 'Device' },
  { key: 'device_type', label: 'Type', width: '120px' },
  { key: 'status', label: 'Status', width: '110px' },
  { key: 'parent', label: 'Depends on' },
  { key: 'behind_count', label: 'Devices behind it', width: '170px' },
  { key: 'actions', label: 'Actions', align: 'right', width: '120px' },
];
const NO_PATH = 'No path found';

const DependencyMapper = () => {
  const [devices, setDevices] = useState(null);
  const [isAlertRuleOn, setIsAlertRuleOn] = useState(false);
  const [isSwitchingOff, setIsSwitchingOff] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [deviceToEdit, setDeviceToEdit] = useState(null);
  const [deviceToShow, setDeviceToShow] = useState(null); // with the devices behind it
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const loadDevices = useCallback(
    () =>
      getDependenciesApi()
        .then(({ data }) => {
          setLoadError('');
          setDevices(data.items);
          setIsAlertRuleOn(data.is_alert_rule_enabled);
        })
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    []
  );
  useEffect(() => {
    loadDevices();
    const timer = setInterval(loadDevices, REFRESH_MS);
    return () => clearInterval(timer);
  }, [loadDevices]);

  if (!devices) return <LoadError text={loadError} />;

  const names = new Map(devices.map(({ id, name }) => [id, name]));
  const getParentName = ({ parent_id, is_connected, is_manual }) => {
    if (parent_id !== null) return names.get(parent_id);
    return is_connected || is_manual ? NMS_SERVER : NO_PATH;
  };

  const text = search.trim().toLowerCase();
  // Devices without a path need attention, then those that most others depend on
  const foundDevices = devices
    .filter((device) =>
      [
        device.name,
        device.ip_address,
        device.device_type,
        getStatusBadge(device.status).label,
        getParentName(device),
        device.is_manual && 'Set by hand',
      ].some((value) => value && value.toLowerCase().includes(text))
    )
    .sort(
      (a, b) =>
        a.is_connected - b.is_connected || b.behind_count - a.behind_count
    );
  const lastPage = Math.max(1, Math.ceil(foundDevices.length / pageSize));
  const shownPage = Math.min(page, lastPage);
  const withoutPath = devices.filter(({ is_connected }) => !is_connected).length;

  const handleSaved = () => {
    setDeviceToEdit(null);
    loadDevices();
  };

  const handleAlertRule = async (isEnabled) => {
    setIsSwitchingOff(false);
    const answer = await run('alert-rule', () => updateAlertRuleApi(isEnabled));
    if (!answer) return;
    setIsAlertRuleOn(isEnabled);
    showSuccess(answer.message);
  };

  const renderCell = (device, { key }) => {
    switch (key) {
      case 'name':
        return (
          <>
            <span className={styles.table_name}>{device.name}</span>
            {device.name !== device.ip_address && (
              <p className={styles.pageDescription}>{device.ip_address}</p>
            )}
          </>
        );
      case 'status': {
        const { variant, label } = getStatusBadge(device.status);
        return <Badge variant={variant}>{label}</Badge>;
      }
      case 'parent': {
        const name = getParentName(device);
        return (
          <>
            {name === NO_PATH ? (
              <span className={localStyles.warning}>{name}</span>
            ) : (
              name
            )}
            {device.is_manual && (
              <p className={styles.pageDescription}>
                Set by hand
                {!device.is_connected && ', without a path to the NMS server'}
              </p>
            )}
          </>
        );
      }
      case 'actions':
        return (
          <ActionCell
            actions={[
              {
                icon: 'mdi:source-merge',
                title: 'Show the devices behind it',
                onClick: () => setDeviceToShow(device),
                disabled: !device.behind_count,
              },
              {
                icon: 'mdi:pencil',
                title: 'Set by hand what it depends on',
                variant: 'primary',
                onClick: () => setDeviceToEdit(device),
              },
            ]}
          />
        );
      default:
        return device[key] ?? '-';
    }
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Dependency Mapper</h2>
            <p className={styles.pageDescription}>
              Which devices the NMS cannot reach any more when another device is
              down. It is worked out from the links of the Topology Scanner.
            </p>
          </div>
        </div>
        <RefreshError text={loadError} />

        <div className={styles.settingsSection}>
          <div className={clsx(styles.toolbar, localStyles.toolbar)}>
            <div className={styles.searchBox}>
              <Icon icon="mdi:magnify" width={18} height={18} />
              <input
                type="text"
                placeholder="Search device, type, status or depends on"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <ToggleSwitch
              label="One ticket for the main device"
              labelPosition="left"
              checked={isAlertRuleOn}
              disabled={!!busy}
              onChange={(isEnabled) =>
                isEnabled ? handleAlertRule(true) : setIsSwitchingOff(true)
              }
              showInlineLabel
            />
          </div>
          <p className={`${styles.pageDescription} ${localStyles.rule}`}>
            {isAlertRuleOn
              ? 'When a main device is down, only it gets a ticket. The devices behind it get an alert that says "Cut off by" the main device.'
              : 'Switched off: every device that is down gets its own ticket, also when it is only cut off by a main device.'}
          </p>
          <Table
            className={clsx(styles.wideTable, localStyles.table)}
            columns={COLUMNS}
            data={foundDevices.slice(
              (shownPage - 1) * pageSize,
              shownPage * pageSize
            )}
            keyExtractor={(device) => device.id}
            renderCell={renderCell}
            emptyTitle={devices.length ? 'No device found' : 'No devices yet'}
            emptyMessage={
              devices.length
                ? 'No device fits this search.'
                : 'Monitored devices appear here.'
            }
            emptyIcon="mdi:source-merge"
          />
          <Pagination
            currentPage={shownPage}
            totalItems={foundDevices.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
          <p className={`${styles.pageDescription} ${localStyles.note}`}>
            Devices without a path from the NMS server: {withoutPath}. Set by hand
            what they depend on. A device with two separate paths depends on the
            device where both come together.
          </p>
        </div>
      </div>

      {isSwitchingOff && (
        <SwitchOffModal
          itemName="one ticket for the main device"
          effect="Every device that is down gets its own ticket again. Devices that are cut off now get theirs within a minute."
          onConfirm={() => handleAlertRule(false)}
          onClose={() => setIsSwitchingOff(false)}
        />
      )}

      {deviceToShow && (
        <DevicesBehind
          device={deviceToShow}
          devices={devices}
          getParentName={getParentName}
          onClose={() => setDeviceToShow(null)}
        />
      )}

      {deviceToEdit && (
        <ParentForm
          device={deviceToEdit}
          devices={devices}
          onSaved={handleSaved}
          onClose={() => setDeviceToEdit(null)}
        />
      )}
    </div>
  );
};

export default DependencyMapper;
