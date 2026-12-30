import { LoadError } from '@/components/features/settings/shared/load-error';
import { ActionCell } from '@/components/ui/action-cell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { Table } from '@/components/ui/table';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  deleteServerCheckApi,
  getServerChecksApi,
  updateServerCheckApi,
} from '@/networking/settings/monitor/server-checks-apis';
import { formatDayTime } from '@/utils/time';
import { Icon } from '@iconify/react';
import { useCallback, useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import { CheckForm } from './check-form';
import { CHECK_BADGES, KIND_LABELS, mapCheckToBody } from './check-values';
import localStyles from './styles.module.css';

const REFRESH_MS = 30000;

/** Processes, services or files that the NMS watches: the three pages differ only in their texts and kinds */
export const ServerChecks = ({
  kinds,
  title,
  description,
  note,
  itemType,
  targetLabel,
  searchPlaceholder,
}) => {
  const [checks, setChecks] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [searchText, setSearchText] = useState('');
  const [openForm, setOpenForm] = useState(null); // { check }, null for a new one
  const [checkToDelete, setCheckToDelete] = useState(null);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const kindList = kinds.join(',');
  const loadChecks = useCallback(
    () =>
      getServerChecksApi(kindList.split(','))
        .then(({ data }) => setChecks(data.items))
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    [kindList]
  );
  useEffect(() => {
    loadChecks();
    const timer = setInterval(loadChecks, REFRESH_MS);
    return () => clearInterval(timer);
  }, [loadChecks]);

  if (!checks) return <LoadError text={loadError} />;

  const columns = [
    { key: 'target', label: targetLabel },
    ...(kinds.length > 1 ? [{ key: 'kind', label: 'Type' }] : []),
    { key: 'device', label: 'Device' },
    { key: 'expected', label: 'Expected' },
    { key: 'last_checked_at', label: 'Last check' },
    { key: 'status', label: 'Status', width: '260px' },
    { key: 'actions', label: 'Actions', align: 'right', width: '140px' },
  ];
  const text = searchText.trim().toLowerCase();
  const shownChecks = checks.filter(
    ({ target, device_name, device_ip }) =>
      !text ||
      [target, device_name, device_ip].some((value) =>
        value.toLowerCase().includes(text)
      )
  );

  const handleSaved = () => {
    setOpenForm(null);
    loadChecks();
  };

  const handleSwitch = async (check) => {
    const isEnabled = !check.is_enabled;
    const answer = await run('switch', () =>
      updateServerCheckApi(check.id, {
        ...mapCheckToBody(check),
        is_enabled: isEnabled,
      })
    );
    if (answer) showSuccess(isEnabled ? 'Switched on.' : 'Switched off.');
    loadChecks();
  };

  const handleDelete = async (check) => {
    setCheckToDelete(null);
    const answer = await run('delete', () => deleteServerCheckApi(check.id));
    if (answer) showSuccess(answer.message);
    loadChecks();
  };

  const renderStatus = (check) => {
    if (!check.is_enabled) return <Badge>Off</Badge>;
    const { variant, label } = CHECK_BADGES[check.status || 'waiting'];
    return (
      <>
        <Badge variant={variant}>{label}</Badge>
        {check.message && (
          <p className={styles.pageDescription}>{check.message}</p>
        )}
      </>
    );
  };

  const renderCell = (check, { key }) => {
    switch (key) {
      case 'target':
        return (
          <span className={`${styles.table_name} ${localStyles.target}`}>
            {check.target}
          </span>
        );
      case 'kind':
        return KIND_LABELS[check.kind];
      case 'device':
        return (
          <>
            {check.device_name}
            {check.device_name !== check.device_ip && (
              <p className={styles.pageDescription}>{check.device_ip}</p>
            )}
          </>
        );
      case 'last_checked_at':
        return check.last_checked_at
          ? formatDayTime(check.last_checked_at)
          : 'None yet';
      case 'status':
        return renderStatus(check);
      case 'actions':
        return (
          <ActionCell
            actions={[
              {
                icon: check.is_enabled
                  ? 'mdi:check-circle'
                  : 'mdi:check-circle-outline',
                title: check.is_enabled ? 'Switch off' : 'Switch on',
                onClick: () => handleSwitch(check),
                disabled: !!busy,
              },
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
        return check[key];
    }
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>{title}</h2>
            <p className={styles.pageDescription}>{description}</p>
          </div>
          <div className={styles.headerActions}>
            <Button variant="cyan" onClick={() => setOpenForm({ check: null })}>
              Add {itemType}
            </Button>
          </div>
        </div>

        <div className={styles.settingsSection}>
          <div className={styles.toolbar}>
            <div className={styles.searchBox}>
              <Icon icon="mdi:magnify" width={18} height={18} />
              <input
                type="text"
                placeholder={searchPlaceholder}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
            </div>
          </div>
          <Table
            className={localStyles.table}
            columns={columns}
            data={shownChecks}
            keyExtractor={(check) => check.id}
            renderCell={renderCell}
            emptyTitle={checks.length ? 'Nothing found' : 'Nothing is watched yet'}
            emptyMessage={
              checks.length
                ? 'No entry fits this search.'
                : `Add a ${itemType} to be warned.`
            }
            emptyIcon="mdi:server"
          />
          <p className={`${styles.pageDescription} ${localStyles.note}`}>
            Checked every minute. An alert opens in the Alert Center after two
            failed checks in a row, and closes when all is fine again. {note}
          </p>
        </div>
      </div>

      {openForm && (
        <CheckForm
          check={openForm.check}
          kinds={kinds}
          itemType={itemType}
          targetLabel={targetLabel}
          note={note}
          onSaved={handleSaved}
          onClose={() => setOpenForm(null)}
        />
      )}

      {checkToDelete && (
        <DeleteConfirmationModal
          isOpen
          onClose={() => setCheckToDelete(null)}
          onConfirm={() => handleDelete(checkToDelete)}
          itemName={checkToDelete.target}
          itemType={itemType}
          warningText="It is not watched any more and its alert is closed. Nothing changes on the server itself. It can be restored from the Recycle Bin."
        />
      )}
    </div>
  );
};
