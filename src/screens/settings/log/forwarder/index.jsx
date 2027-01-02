'use client';

import { LoadError } from '@/components/features/settings/shared/load-error';
import { SwitchOffModal } from '@/components/features/settings/shared/switch-off';
import { ActionCell } from '@/components/ui/action-cell';
import { Badge } from '@/components/ui/badge';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import {
  deleteLogForwarderApi,
  getLogForwardersApi,
  saveLogForwarderApi,
  testLogForwarderApi,
} from '@/networking/settings/log-setting-apis';
import { formatDayTime } from '@/utils/time';
import { useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from '../../snmp-trap/styles.module.css';
import { LogListPage } from '../log-list-page';
import { getLevelLabel } from '../severity-levels';
import { useLogItems } from '../use-log-items';
import { FORWARDER_OFF_EFFECT, ForwarderForm } from './forwarder-form';

const REFRESH_MS = 60000;
const COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'destination', label: 'Destination', width: '20%' },
  { key: 'lowest_severity', label: 'Messages', width: '170px' },
  { key: 'status', label: 'Status', width: '18%' },
  { key: 'forwarded_count', label: 'Sent', width: '190px' },
  { key: 'actions', label: 'Actions', align: 'right', width: '170px' },
];
const LABELS = {
  button: 'Create Forwarder',
  search: 'Search name or destination',
  emptyTitle: 'No forwarders yet',
  emptyMessage: 'Create one to send log messages on to another server.',
};

const LogForwarder = () => {
  const { data, loadError, isBusy, load, change } = useLogItems(getLogForwardersApi, REFRESH_MS);
  const [openForm, setOpenForm] = useState(null); // { forwarder }, null for a new one
  const [forwarderToSwitchOff, setForwarderToSwitchOff] = useState(null);
  const [forwarderToDelete, setForwarderToDelete] = useState(null);

  if (!data) return <LoadError text={loadError} />;

  const handleSaved = () => {
    setOpenForm(null);
    load();
  };
  const handleSwitch = async (forwarder, isEnabled) => {
    setForwarderToSwitchOff(null);
    const { name, host, port, lowest_severity } = forwarder;
    await change(() =>
      saveLogForwarderApi(forwarder.id, { name, host, port, lowest_severity, is_enabled: isEnabled })
    );
  };
  const handleDelete = async () => {
    setForwarderToDelete(null);
    await change(() => deleteLogForwarderApi(forwarderToDelete.id));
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
      case 'destination':
        return (
          <span className={localStyles.oid}>
            {forwarder.host}:{forwarder.port}
          </span>
        );
      case 'lowest_severity':
        return getLevelLabel(forwarder.lowest_severity);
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
                icon: 'mdi:send',
                title: 'Send a test message',
                onClick: () => change(() => testLogForwarderApi(forwarder.id)),
                disabled: isBusy,
              },
              {
                icon: forwarder.is_enabled ? 'mdi:pause' : 'mdi:play',
                title: forwarder.is_enabled ? 'Switch off' : 'Switch on',
                onClick: () =>
                  forwarder.is_enabled
                    ? setForwarderToSwitchOff(forwarder)
                    : handleSwitch(forwarder, true),
                disabled: isBusy,
              },
              {
                icon: 'mdi:pencil',
                title: 'Edit',
                variant: 'primary',
                onClick: () => setOpenForm({ forwarder }),
                disabled: isBusy,
              },
              {
                icon: 'mdi:trash-can-outline',
                title: 'Delete',
                variant: 'danger',
                onClick: () => setForwarderToDelete(forwarder),
                disabled: isBusy,
              },
            ]}
          />
        );
      default:
        return forwarder[key];
    }
  };

  return (
    <LogListPage
      loadError={loadError}
      title="Log Forwarder"
      description="Sends the log messages of the devices on to another syslog server, such as a security system. They are stored here too."
      labels={LABELS}
      onCreate={() => setOpenForm({ forwarder: null })}
      items={data.items}
      columns={COLUMNS}
      getKey={(forwarder) => forwarder.id}
      renderCell={renderCell}
      getSearchTexts={({ name, host, port }) => [name, `${host}:${port}`]}
      note={
        'Messages are sent by UDP (RFC 5424), which gives no answer: "Sent" does not prove that the other server received them. The address of the device is inside the message. The log of this NMS server itself is not sent.'
      }
    >
      {openForm && (
        <ForwarderForm
          forwarder={openForm.forwarder}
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
          onConfirm={handleDelete}
          itemName={forwarderToDelete.name}
          itemType="Log Forwarder"
          warningText="Its destination gets no more log messages. The forwarder can be restored from the Recycle Bin."
        />
      )}
    </LogListPage>
  );
};

export default LogForwarder;
