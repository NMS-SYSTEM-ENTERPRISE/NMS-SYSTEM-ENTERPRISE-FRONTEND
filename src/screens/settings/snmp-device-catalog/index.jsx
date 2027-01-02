'use client';

import { LoadError, RefreshError } from '@/components/features/settings/shared/load-error';
import { ActionCell } from '@/components/ui/action-cell';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { Pagination } from '@/components/ui/pagination';
import { Table } from '@/components/ui/table';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  deleteCatalogEntryApi,
  getSnmpCatalogApi,
} from '@/networking/settings/monitor/snmp-catalog-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import { CatalogForm } from './catalog-form';
import localStyles from './styles.module.css';

const COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'vendor', label: 'Vendor' },
  { key: 'device_type', label: 'Type', width: '11%' },
  { key: 'device_count', label: 'Used count', width: '17%' },
  { key: 'system_oid', label: 'System OID', width: '20%' },
  { key: 'created_by', label: 'Created by', width: '15%' },
  { key: 'actions', label: 'Actions', align: 'right', width: '110px' },
];

/** The vendors its devices have, when they are not all of the vendor of the entry */
const getOtherVendors = ({ vendor, device_vendors }) => {
  const vendors = Object.entries(device_vendors);
  return vendors.every(([name]) => name === vendor)
    ? ''
    : vendors
        .sort(([, a], [, b]) => b - a)
        .map(([name, count]) => `${name || 'No vendor'}: ${count}`)
        .join(', ');
};

const SNMPDeviceCatalog = () => {
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [openForm, setOpenForm] = useState(null); // { entry }, null for a new one
  const [entryToDelete, setEntryToDelete] = useState(null);
  const isAdmin = useIsAdmin();
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const loadCatalog = useCallback(
    () =>
      getSnmpCatalogApi()
        .then(({ data }) => {
          setCatalog(data);
          setLoadError('');
        })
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
  const foundEntries = catalog.items.filter((entry) =>
    [entry.name, entry.vendor, entry.system_oid, getOtherVendors(entry)].some(
      (value) => value.toLowerCase().includes(wanted)
    )
  );
  const lastPage = Math.max(1, Math.ceil(foundEntries.length / pageSize));
  const shownPage = Math.min(page, lastPage);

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
        return entry.device_type || 'No device yet';
      case 'device_count': {
        const otherVendors = getOtherVendors(entry);
        return (
          <>
            {entry.device_count}
            {otherVendors && (
              <p className={styles.pageDescription}>{otherVendors}</p>
            )}
          </>
        );
      }
      case 'actions':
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
                title: entry.id ? 'Delete' : 'Built in: cannot be deleted',
                variant: 'danger',
                onClick: () => setEntryToDelete(entry),
                disabled: !!busy || !isAdmin || !entry.id,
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
              How discovery knows the vendor of a device from its system OID. Edit a built-in
              entry to make it your own: yours is used first.
            </p>
          </div>
          <div className={styles.headerActions}>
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
        <RefreshError text={loadError} />

        <div className={styles.settingsSection}>
          <div className={styles.toolbar}>
            <div className={styles.searchBox}>
              <Icon icon="mdi:magnify" width={18} height={18} />
              <input
                type="text"
                placeholder="Search name, vendor or system OID"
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
            data={foundEntries.slice(
              (shownPage - 1) * pageSize,
              shownPage * pageSize
            )}
            keyExtractor={(entry) => entry.id ?? entry.system_oid}
            renderCell={renderCell}
            emptyTitle="No entry found"
            emptyMessage="Try another search."
            emptyIcon="mdi:magnify"
          />
          <Pagination
            currentPage={shownPage}
            totalItems={foundEntries.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
          <p className={`${styles.pageDescription} ${localStyles.note}`}>
            Below the used count: the vendors these devices have now, where they
            differ from the entry. Monitored devices that no entry applies to:{' '}
            {catalog.other_device_count}. They have no system OID, or one that
            does not tell the maker.
          </p>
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
