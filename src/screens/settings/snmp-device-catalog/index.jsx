'use client';

import { LoadError } from '@/components/features/settings/shared/load-error';
import { ActionCell } from '@/components/ui/action-cell';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { Input } from '@/components/ui/input';
import { Table } from '@/components/ui/table';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  deleteCatalogEntryApi,
  getSnmpCatalogApi,
} from '@/networking/settings/monitor/snmp-catalog-apis';
import { useCallback, useEffect, useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import { CatalogForm } from './catalog-form';
import localStyles from './styles.module.css';

const COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'vendor', label: 'Vendor' },
  { key: 'device_type', label: 'Type' },
  { key: 'device_count', label: 'Used count' },
  { key: 'system_oid', label: 'System OID', width: '240px' },
  { key: 'created_by', label: 'Created by' },
  { key: 'actions', label: 'Actions', align: 'right', width: '110px' },
];

const SNMPDeviceCatalog = () => {
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [openForm, setOpenForm] = useState(null); // { entry }, null for a new one
  const [entryToDelete, setEntryToDelete] = useState(null);
  const isAdmin = useIsAdmin();
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const loadCatalog = useCallback(
    () =>
      getSnmpCatalogApi()
        .then(({ data }) => setCatalog(data))
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    []
  );
  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  if (!catalog) return <LoadError text={loadError} />;

  const wanted = search.trim().toLowerCase();
  const shownEntries = catalog.items.filter(({ name, vendor, system_oid }) =>
    `${name} ${vendor} ${system_oid}`.toLowerCase().includes(wanted)
  );

  const handleSaved = () => {
    setOpenForm(null);
    loadCatalog();
  };

  const handleDelete = async (entry) => {
    setEntryToDelete(null);
    const answer = await run('delete', () => deleteCatalogEntryApi(entry.id));
    if (answer) showSuccess(answer.message);
    loadCatalog();
  };

  const renderCell = (entry, { key }) => {
    switch (key) {
      case 'name':
        return <span className={styles.table_name}>{entry.name}</span>;
      case 'device_type':
        return entry.device_type || 'From its description';
      case 'actions':
        if (!entry.id) return null; // built in
        return (
          <ActionCell
            actions={[
              {
                icon: 'mdi:pencil',
                title: 'Edit',
                variant: 'primary',
                onClick: () => setOpenForm({ entry }),
                disabled: !!busy || !isAdmin,
              },
              {
                icon: 'mdi:trash-can-outline',
                title: 'Delete',
                variant: 'danger',
                onClick: () => setEntryToDelete(entry),
                disabled: !!busy || !isAdmin,
              },
            ]}
          />
        );
      default:
        return entry[key];
    }
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>SNMP Device Catalog</h2>
            <p className={styles.pageDescription}>
              How discovery knows the vendor of a device from its system OID.
              Your own entries win over those of the system.
            </p>
          </div>
          <div className={styles.headerActions}>
            <Input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search"
            />
            <Button
              variant="cyan"
              className={localStyles.createButton}
              onClick={() => setOpenForm({ entry: null })}
              disabled={!isAdmin}
            >
              Create Entry
            </Button>
          </div>
        </div>

        <div className={styles.settingsSection}>
          <Table
            className={localStyles.table}
            columns={COLUMNS}
            data={shownEntries}
            keyExtractor={(entry) => entry.id ?? entry.system_oid}
            renderCell={renderCell}
            emptyTitle="No entry found"
            emptyMessage="Try another search."
            emptyIcon="mdi:magnify"
          />
        </div>
      </div>

      {openForm && (
        <CatalogForm
          entry={openForm.entry}
          deviceTypes={catalog.device_types}
          deviceOids={catalog.device_oids}
          onSaved={handleSaved}
          onClose={() => setOpenForm(null)}
        />
      )}

      {entryToDelete && (
        <DeleteConfirmationModal
          isOpen
          onClose={() => setEntryToDelete(null)}
          onConfirm={() => handleDelete(entryToDelete)}
          itemName={entryToDelete.name}
          itemType="Catalog Entry"
          warningText="Devices that are monitored already keep their vendor and type. The entry can be restored from the Recycle Bin."
        />
      )}
    </div>
  );
};

export default SNMPDeviceCatalog;
