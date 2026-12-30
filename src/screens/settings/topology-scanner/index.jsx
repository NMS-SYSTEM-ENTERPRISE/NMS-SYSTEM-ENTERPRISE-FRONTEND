'use client';

import { LoadError } from '@/components/features/settings/shared/load-error';
import { ActionCell } from '@/components/ui/action-cell';
import { Badge } from '@/components/ui/badge';
import { Table } from '@/components/ui/table';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  getTopologyScannerApi,
  runTopologyScanApi,
  updateTopologyScannerApi,
} from '@/networking/settings/monitor/topology-scanner-apis';
import { formatDayTime } from '@/utils/time';
import { useCallback, useEffect, useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import { formatInterval, ScheduleForm } from './schedule-form';
import localStyles from './styles.module.css';

const REFRESH_MS = 30000;
const REFRESH_WHILE_SCANNING_MS = 5000;

const SCHEDULE_COLUMNS = [
  { key: 'entry', label: 'Entry points' },
  { key: 'interval', label: 'Scheduler type' },
  { key: 'last', label: 'Last scan' },
  { key: 'next', label: 'Next scan' },
  { key: 'runtime', label: 'Total runtime' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: 'Actions', align: 'right', width: '140px' },
];
const SCAN_COLUMNS = [
  { key: 'started_at', label: 'Started' },
  { key: 'requested_by', label: 'Started by' },
  { key: 'runtime', label: 'Total runtime' },
  { key: 'switches', label: 'Switches' },
  { key: 'lldp_links', label: 'Links reported' },
  { key: 'mac_links', label: 'Found by MAC' },
  { key: 'links_removed', label: 'Links removed' },
  { key: 'status', label: 'Status', width: '220px' },
];

const formatRuntime = (scan) => {
  if (!scan?.started_at || !scan.finished_at) return '-';
  const seconds = Math.round(
    (new Date(scan.finished_at) - new Date(scan.started_at)) / 1000
  );
  return seconds < 60
    ? `${seconds} s`
    : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
};

const SCAN_BADGES = {
  waiting: { variant: 'info', label: 'Waiting' },
  running: { variant: 'info', label: 'Running' },
  done: { variant: 'success', label: 'Completed' },
  failed: { variant: 'danger', label: 'Failed' },
};

const TopologyScanner = () => {
  const [scanner, setScanner] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const isAdmin = useIsAdmin();
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const loadScanner = useCallback(
    () =>
      getTopologyScannerApi()
        .then(({ data }) => setScanner(data))
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    []
  );
  const openScan = scanner?.scans.find(({ finished_at }) => !finished_at);
  const refreshMs = openScan ? REFRESH_WHILE_SCANNING_MS : REFRESH_MS;

  useEffect(() => {
    loadScanner();
  }, [loadScanner]);
  useEffect(() => {
    const timer = setInterval(loadScanner, refreshMs);
    return () => clearInterval(timer);
  }, [loadScanner, refreshMs]);

  if (!scanner) return <LoadError text={loadError} />;

  const lastScan = scanner.scans.find(({ finished_at }) => finished_at);

  const handleSave = async (isEnabled, intervalHours) => {
    const saved = await run('save', () =>
      updateTopologyScannerApi({
        is_enabled: isEnabled,
        interval_hours: intervalHours,
      })
    );
    if (!saved) return;
    setScanner(saved);
    setIsFormOpen(false);
    showSuccess('Topology scan saved.');
  };

  const handleRun = async () => {
    const answer = await run('run', runTopologyScanApi);
    if (answer) showSuccess(answer.message);
    loadScanner();
  };

  const renderScanStatus = (scan) => {
    const { variant, label } = SCAN_BADGES[scan.status];
    return (
      <>
        <Badge variant={variant}>{label}</Badge>
        {scan.error && <p className={localStyles.error}>{scan.error}</p>}
      </>
    );
  };

  const renderScheduleCell = (_, { key }) => {
    switch (key) {
      case 'entry':
        return (
          <span className={styles.table_name}>
            All monitored switches ({scanner.switches})
          </span>
        );
      case 'interval':
        return formatInterval(scanner.interval_hours);
      case 'last':
        return lastScan ? formatDayTime(lastScan.started_at) : 'None yet';
      case 'next':
        if (!scanner.is_enabled) return '-';
        return scanner.next_scan_at
          ? formatDayTime(scanner.next_scan_at)
          : 'Now';
      case 'runtime':
        return formatRuntime(lastScan);
      case 'status':
        if (openScan) return renderScanStatus(openScan);
        return scanner.is_enabled ? (
          <Badge variant="success">Scheduled</Badge>
        ) : (
          <Badge>Off</Badge>
        );
      default:
        return (
          <ActionCell
            actions={[
              {
                icon: scanner.is_enabled
                  ? 'mdi:check-circle'
                  : 'mdi:check-circle-outline',
                title: scanner.is_enabled ? 'Switch off' : 'Switch on',
                onClick: () =>
                  handleSave(!scanner.is_enabled, scanner.interval_hours),
                disabled: !!busy || !isAdmin,
              },
              {
                icon: 'mdi:play-circle',
                title: 'Scan now',
                variant: 'primary',
                onClick: handleRun,
                disabled: !!busy || !isAdmin || !!openScan,
              },
              {
                icon: 'mdi:cog',
                title: 'Change the schedule',
                onClick: () => setIsFormOpen(true),
                disabled: !!busy || !isAdmin,
              },
            ]}
          />
        );
    }
  };

  const renderScanCell = (scan, { key }) => {
    switch (key) {
      case 'started_at':
        return formatDayTime(scan.started_at || scan.requested_at);
      case 'requested_by':
        return scan.requested_by || 'Schedule';
      case 'runtime':
        return formatRuntime(scan);
      case 'switches':
        return scan.switches === null
          ? '-'
          : `${scan.switches_answered} of ${scan.switches}`;
      case 'status':
        return renderScanStatus(scan);
      default:
        return scan[key] ?? '-';
    }
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Topology Scanner</h2>
            <p className={styles.pageDescription}>
              Finds the cables between the devices for the Topology Map and Path
              Analysis.
            </p>
          </div>
        </div>

        <div className={styles.settingsSection}>
          <Table
            className={localStyles.table}
            columns={SCHEDULE_COLUMNS}
            data={[scanner]}
            keyExtractor={() => 'schedule'}
            renderCell={renderScheduleCell}
          />
          {!scanner.is_enabled && (
            <p className={localStyles.warning}>
              The scan is off: new, moved and removed cables are not noticed.
            </p>
          )}
        </div>

        <div className={styles.settingsSection}>
          <h3 className={localStyles.sectionTitle}>Last scans</h3>
          <Table
            className={localStyles.table}
            columns={SCAN_COLUMNS}
            data={scanner.scans}
            keyExtractor={(scan) => scan.id}
            renderCell={renderScanCell}
            emptyTitle="No scans yet"
            emptyMessage="The first scan starts by itself when the NMS worker runs."
            emptyIcon="mdi:lan"
          />
        </div>
      </div>

      {isFormOpen && (
        <ScheduleForm
          intervalHours={scanner.interval_hours}
          isSaving={!!busy}
          onSave={(hours) => handleSave(scanner.is_enabled, hours)}
          onClose={() => setIsFormOpen(false)}
        />
      )}
    </div>
  );
};

export default TopologyScanner;
