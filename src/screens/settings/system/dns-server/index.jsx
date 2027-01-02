'use client';

import { LoadError, RefreshError } from '@/components/features/settings/shared/load-error';
import { ActionCell } from '@/components/ui/action-cell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { Table } from '@/components/ui/table';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  deleteDnsServerApi,
  getDnsServersApi,
} from '@/networking/settings/system/dns-server/dns-server-apis';
import { formatDayTime } from '@/utils/time';
import { useCallback, useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import { ServerForm } from './server-form';
import localStyles from './styles.module.css';

const REFRESH_MS = 60000;
const COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'ip_address', label: 'IP Address' },
  { key: 'port', label: 'Port' },
  { key: 'timeout_seconds', label: 'Timeout' },
  { key: 'last_success_at', label: 'Last answer' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: 'Actions', align: 'right', width: '110px' },
];

const DnsServerProfile = () => {
  const [servers, setServers] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [openForm, setOpenForm] = useState(null); // { server }, null for a new one
  const [serverToDelete, setServerToDelete] = useState(null);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const loadServers = useCallback(
    () =>
      getDnsServersApi()
        .then(({ data }) => {
          setServers(data.items);
          setLoadError('');
        })
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    []
  );
  useEffect(() => {
    loadServers();
    const timer = setInterval(loadServers, REFRESH_MS);
    return () => clearInterval(timer);
  }, [loadServers]);

  if (!servers) return <LoadError text={loadError} />;

  const handleSaved = () => {
    setOpenForm(null);
    loadServers();
  };

  const handleDelete = async () => {
    const { id } = serverToDelete;
    setServerToDelete(null);
    const answer = await run('delete', () => deleteDnsServerApi(id));
    if (answer) showSuccess(answer.message);
    loadServers();
  };

  const renderStatus = (server) => {
    if (!server.is_enabled) return <Badge>Off</Badge>;
    if (server.last_error)
      return (
        <>
          <Badge variant="danger">Failed</Badge>
          <p className={localStyles.error}>
            {formatDayTime(server.last_error_at)}: {server.last_error}
          </p>
        </>
      );
    return server.last_success_at ? (
      <Badge variant="success">Working</Badge>
    ) : (
      <Badge variant="info">Waiting</Badge>
    );
  };

  const renderCell = (server, { key }) => {
    switch (key) {
      case 'name':
        return (
          <>
            <span className={styles.table_name}>{server.name}</span>
            {server.description && (
              <p className={styles.pageDescription}>{server.description}</p>
            )}
          </>
        );
      case 'timeout_seconds':
        return `${server.timeout_seconds} s`;
      case 'last_success_at':
        return server.last_success_at
          ? formatDayTime(server.last_success_at)
          : 'None yet';
      case 'status':
        return renderStatus(server);
      case 'actions':
        return (
          <ActionCell
            actions={[
              {
                icon: 'mdi:pencil',
                title: 'Edit',
                variant: 'primary',
                onClick: () => setOpenForm({ server }),
                disabled: !!busy,
              },
              {
                icon: 'mdi:trash-can-outline',
                title: 'Delete',
                variant: 'danger',
                onClick: () => setServerToDelete(server),
                disabled: !!busy,
              },
            ]}
          />
        );
      default:
        return server[key];
    }
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>DNS Server Profile</h2>
            <p className={styles.pageDescription}>
              DNS servers that give the names of the IP addresses in Traffic
              Flow. Devices of the NMS keep their own name.
            </p>
          </div>
          <div className={styles.headerActions}>
            <Button
              variant="cyan"
              onClick={() => setOpenForm({ server: null })}
            >
              Add DNS Server
            </Button>
          </div>
        </div>
        <RefreshError text={loadError} />

        <div className={styles.settingsSection}>
          <Table
            columns={COLUMNS}
            data={servers}
            keyExtractor={(server) => server.id}
            renderCell={renderCell}
            emptyTitle="No DNS servers yet"
            emptyMessage="Traffic Flow shows IP addresses. Add a DNS server to see names."
            emptyIcon="mdi:dns"
          />
          <p className={`${styles.pageDescription} ${localStyles.note}`}>
            Every 5 minutes the busiest addresses are looked up. The servers are
            asked in this order; the next one only when the one before gives no
            answer. Private addresses are never sent to a public DNS server,
            only to one with a private address itself.
          </p>
        </div>
      </div>

      {openForm && (
        <ServerForm
          server={openForm.server}
          onSaved={handleSaved}
          onClose={() => setOpenForm(null)}
        />
      )}

      {serverToDelete && (
        <DeleteConfirmationModal
          isOpen
          onClose={() => setServerToDelete(null)}
          onConfirm={handleDelete}
          itemName={serverToDelete.name}
          itemType="DNS Server"
          warningText="It is not asked any more. Without an enabled DNS server, Traffic Flow shows only IP addresses again. The server can be restored from the Recycle Bin."
        />
      )}
    </div>
  );
};

export default DnsServerProfile;
