'use client';

import { LoadError, RefreshError } from '@/components/features/settings/shared/load-error';
import { SwitchOffModal } from '@/components/features/settings/shared/switch-off';
import { ActionCell } from '@/components/ui/action-cell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { Pagination } from '@/components/ui/pagination';
import { Table } from '@/components/ui/table';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  deleteTrapForwarderApi,
  getTrapForwardersApi,
  getTrapProfilesApi,
  saveTrapForwarderApi,
} from '@/networking/settings/snmp-trap-apis';
import { formatDayTime } from '@/utils/time';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from '../styles.module.css';
import { FORWARDER_OFF_EFFECT, ForwarderForm } from './forwarder-form';

const REFRESH_MS = 60000;
const SHOWN_TRAPS = 3;
const COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'traps', label: 'Traps' },
  { key: 'destination', label: 'Destination', width: '20%' },
  { key: 'status', label: 'Status', width: '18%' },
  { key: 'forwarded_count', label: 'Sent', width: '190px' },
  { key: 'actions', label: 'Actions', align: 'right', width: '140px' },
];

const SNMPTrapForwarder = () => {
  const [forwarders, setForwarders] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [openForm, setOpenForm] = useState(null); // { forwarder }, null for a new one
  const [forwarderToSwitchOff, setForwarderToSwitchOff] = useState(null);
  const [forwarderToDelete, setForwarderToDelete] = useState(null);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const loadForwarders = useCallback(
    () =>
      getTrapForwardersApi()
        .then(({ data }) => {
          setForwarders(data.items);
          setLoadError('');
        })
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    []
  );
  useEffect(() => {
    // The names of the traps: without them the OIDs are shown
    getTrapProfilesApi()
      .then(({ data }) => setProfiles(data.items))
      .catch(() => {});
    loadForwarders();
    const timer = setInterval(loadForwarders, REFRESH_MS);
    return () => clearInterval(timer);
  }, [loadForwarders]);

  if (!forwarders) return <LoadError text={loadError} />;

  const names = new Map(profiles.map(({ trap_oid, name }) => [trap_oid, name]));
  const describeTraps = ({ trap_oids }) => {
    if (!trap_oids.length) return 'All traps';
    const shown = trap_oids
      .slice(0, SHOWN_TRAPS)
      .map((oid) => names.get(oid) || oid)
      .join(', ');
    const rest = trap_oids.length - SHOWN_TRAPS;
    return rest > 0 ? `${shown} and ${rest} more` : shown;
  };

  const wanted = search.trim().toLowerCase();
  const foundForwarders = forwarders.filter((forwarder) =>
    [forwarder.name, `${forwarder.host}:${forwarder.port}`, describeTraps(forwarder)].some(
      (value) => value.toLowerCase().includes(wanted)
    )
  );
  const lastPage = Math.max(1, Math.ceil(foundForwarders.length / pageSize));
  const shownPage = Math.min(page, lastPage);

  const handleSaved = () => {
    setOpenForm(null);
    loadForwarders();
  };

  const handleSwitch = async (forwarder, isEnabled) => {
    setForwarderToSwitchOff(null);
    const { name, host, port, trap_oids } = forwarder;
    const answer = await run('switch', () =>
      saveTrapForwarderApi(forwarder.id, {
        name,
        host,
        port,
        trap_oids,
        is_enabled: isEnabled,
      })
    );
    if (answer) showSuccess(answer.message);
    loadForwarders();
  };

  const handleDelete = async (forwarder) => {
    setForwarderToDelete(null);
    const answer = await run('delete', () =>
      deleteTrapForwarderApi(forwarder.id)
    );
    if (answer) showSuccess(answer.message);
    loadForwarders();
  };

  const renderStatus = ({ is_enabled, last_error }) => {
    if (!is_enabled) return <Badge variant="neutral">Switched off</Badge>;
    if (!last_error) return <Badge variant="success">On</Badge>;
    return (
      <>
        <Badge variant="danger">Not sending</Badge>
        <p className={styles.pageDescription}>{last_error}</p>
      </>
    );
  };

  const renderCell = (forwarder, { key }) => {
    switch (key) {
      case 'name':
        return <span className={styles.table_name}>{forwarder.name}</span>;
      case 'traps':
        return <span className={localStyles.oid}>{describeTraps(forwarder)}</span>;
      case 'destination':
        return (
          <span className={localStyles.oid}>
            {forwarder.host}:{forwarder.port}
          </span>
        );
      case 'status':
        return renderStatus(forwarder);
      case 'forwarded_count':
        return (
          <>
            {forwarder.forwarded_count.toLocaleString()}
            {forwarder.last_forwarded_at && (
              <p className={styles.pageDescription}>
                Last: {formatDayTime(forwarder.last_forwarded_at)}
              </p>
            )}
          </>
        );
      case 'actions':
        return (
          <ActionCell
            actions={[
              {
                icon: forwarder.is_enabled ? 'mdi:pause' : 'mdi:play',
                title: forwarder.is_enabled ? 'Switch off' : 'Switch on',
                onClick: () =>
                  forwarder.is_enabled
                    ? setForwarderToSwitchOff(forwarder)
                    : handleSwitch(forwarder, true),
                disabled: !!busy,
              },
              {
                icon: 'mdi:pencil',
                title: 'Edit',
                variant: 'primary',
                onClick: () => setOpenForm({ forwarder }),
                disabled: !!busy,
              },
              {
                icon: 'mdi:trash-can-outline',
                title: 'Delete',
                variant: 'danger',
                onClick: () => setForwarderToDelete(forwarder),
                disabled: !!busy,
              },
            ]}
          />
        );
      default:
        return forwarder[key];
    }
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>SNMP Trap Forwarder</h2>
            <p className={styles.pageDescription}>
              Sends the traps this NMS receives on to another server, such as a
              second monitoring system. They are stored here too.
            </p>
          </div>
          <div className={styles.headerActions}>
            <Button
              variant="cyan"
              className={localStyles.createButton}
              onClick={() => setOpenForm({ forwarder: null })}
            >
              Create Forwarder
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
                placeholder="Search name, trap or destination"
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
            data={foundForwarders.slice(
              (shownPage - 1) * pageSize,
              shownPage * pageSize
            )}
            keyExtractor={(forwarder) => forwarder.id}
            renderCell={renderCell}
            emptyTitle={forwarders.length ? 'No forwarder found' : 'No forwarders yet'}
            emptyMessage={
              forwarders.length
                ? 'Try another search.'
                : 'Create one to send traps on to another server.'
            }
            emptyIcon="mdi:magnify"
          />
          <Pagination
            currentPage={shownPage}
            totalItems={foundForwarders.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
          <p className={`${styles.pageDescription} ${localStyles.note}`}>
            Traps are sent by UDP, which gives no answer: &quot;Sent&quot; does
            not prove that the other server received them. The traps keep their
            community.
          </p>
        </div>
      </div>

      {openForm && (
        <ForwarderForm
          forwarder={openForm.forwarder}
          profiles={profiles}
          onSaved={handleSaved}
          onClose={() => setOpenForm(null)}
        />
      )}

      {forwarderToSwitchOff && (
        <SwitchOffModal
          itemName={forwarderToSwitchOff.name}
          effect={FORWARDER_OFF_EFFECT}
          onConfirm={() => handleSwitch(forwarderToSwitchOff, false)}
          onClose={() => setForwarderToSwitchOff(null)}
        />
      )}

      {forwarderToDelete && (
        <DeleteConfirmationModal
          isOpen
          onClose={() => setForwarderToDelete(null)}
          onConfirm={() => handleDelete(forwarderToDelete)}
          itemName={forwarderToDelete.name}
          itemType="SNMP Trap Forwarder"
          warningText="Its destination gets no more traps. The forwarder can be restored from the Recycle Bin."
        />
      )}
    </div>
  );
};

export default SNMPTrapForwarder;
