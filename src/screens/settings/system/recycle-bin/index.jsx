'use client';

import { ConfirmModal } from '@/components/features/settings/shared/confirm-modal';
import { LoadError, RefreshError } from '@/components/features/settings/shared/load-error';
import { ActionCell } from '@/components/ui/action-cell';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Table } from '@/components/ui/table';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  deleteItemApi,
  getRecycleBinApi,
  restoreItemApi,
  saveKeepDaysApi,
} from '@/networking/settings/system/recycle-bin/recycle-bin-apis';
import { formatDayTime } from '@/utils/time';
import { useCallback, useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from './styles.module.css';

const COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'kind', label: 'Type' },
  { key: 'deleted_by', label: 'Deleted by' },
  { key: 'deleted_at', label: 'Deleted' },
  { key: 'removed_at', label: 'Kept until' },
  { key: 'actions', label: 'Actions', align: 'right', width: '120px' },
];
const MAX_DAYS = 365; // the same limit as on the server
const isValidDays = (value) =>
  /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= MAX_DAYS;

const RecycleBin = () => {
  const [bin, setBin] = useState(null);
  const [typedDays, setTypedDays] = useState(null); // null: nothing typed
  const [loadError, setLoadError] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [itemToRestore, setItemToRestore] = useState(null);
  const [itemToDelete, setItemToDelete] = useState(null);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const loadBin = useCallback(
    () =>
      getRecycleBinApi()
        .then(({ data }) => {
          setBin(data);
          setLoadError('');
        })
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    []
  );
  useEffect(() => {
    loadBin();
  }, [loadBin]);

  if (!bin) return <LoadError text={loadError} />;

  const days = typedDays ?? String(bin.keep_days);
  const hasChanges = days !== String(bin.keep_days);
  const lastPage = Math.max(1, Math.ceil(bin.items.length / pageSize));
  const shownPage = Math.min(page, lastPage);

  const handleSave = async () => {
    const saved = await run('save', () => saveKeepDaysApi(Number(days)));
    if (!saved) return;
    setBin(saved);
    setTypedDays(null);
    showSuccess('Recycle bin saved.');
  };

  const handleRestore = async () => {
    const { id } = itemToRestore;
    setItemToRestore(null);
    const answer = await run('restore', () => restoreItemApi(id));
    if (answer) showSuccess(answer.message);
    loadBin();
  };

  const handleDelete = async () => {
    const { id } = itemToDelete;
    setItemToDelete(null);
    const answer = await run('delete', () => deleteItemApi(id));
    if (answer) showSuccess(answer.message);
    loadBin();
  };

  const renderCell = (item, { key }) => {
    switch (key) {
      case 'name':
        return <span className={styles.table_name}>{item.name}</span>;
      case 'deleted_at':
      case 'removed_at':
        return formatDayTime(item[key]);
      case 'actions':
        return (
          <ActionCell
            actions={[
              {
                icon: 'mdi:backup-restore',
                title: 'Restore',
                variant: 'primary',
                onClick: () => setItemToRestore(item),
                disabled: !!busy,
              },
              {
                icon: 'mdi:trash-can-outline',
                title: 'Delete permanently',
                variant: 'danger',
                onClick: () => setItemToDelete(item),
                disabled: !!busy,
              },
            ]}
          />
        );
      default:
        return item[key] || '—';
    }
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Recycle Bin</h2>
            <p className={styles.pageDescription}>
              What was deleted with a Delete button. Restore it here, or delete
              it permanently.
            </p>
          </div>
        </div>
        <RefreshError text={loadError} />

        <div className={localStyles.stack}>
          <div className={styles.settingsSection}>
            <div className={localStyles.days}>
              <FormField
                label="Days to keep deleted items"
                helpText="After that they are deleted permanently."
              >
                <Input
                  type="number"
                  min={1}
                  max={MAX_DAYS}
                  value={days}
                  onChange={(event) => setTypedDays(event.target.value)}
                  error={
                    isValidDays(days) ? null : `A number from 1 to ${MAX_DAYS}`
                  }
                />
              </FormField>
            </div>
          </div>

          <div className={styles.settingsSection}>
            <Table
              columns={COLUMNS}
              data={bin.items.slice(
                (shownPage - 1) * pageSize,
                shownPage * pageSize
              )}
              keyExtractor={(item) => item.id}
              renderCell={renderCell}
              emptyTitle="The recycle bin is empty"
              emptyMessage="Deleted items appear here."
              emptyIcon="mdi:trash-can-outline"
            />
            <Pagination
              currentPage={shownPage}
              totalItems={bin.items.length}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </div>
        </div>

        <div className={styles.actionButtons}>
          <Button
            variant="secondary"
            onClick={() => setTypedDays(null)}
            disabled={!!busy || !hasChanges}
          >
            Undo changes
          </Button>
          <Button
            variant="cyan"
            onClick={handleSave}
            disabled={!!busy || !hasChanges || !isValidDays(days)}
          >
            {busy === 'save' ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </div>

      {itemToRestore && (
        <ConfirmModal
          isOpen
          title={`Restore "${itemToRestore.name}"?`}
          confirmText="Restore"
          onConfirm={handleRestore}
          onClose={() => setItemToRestore(null)}
        >
          <p>It comes back as it was when it was deleted.</p>
          {itemToRestore.note && <p>{itemToRestore.note}</p>}
        </ConfirmModal>
      )}

      {itemToDelete && (
        <DeleteConfirmationModal
          isOpen
          onClose={() => setItemToDelete(null)}
          onConfirm={handleDelete}
          itemName={itemToDelete.name}
          itemType={itemToDelete.kind}
          warningText="It is deleted permanently. This cannot be undone."
        />
      )}
    </div>
  );
};

export default RecycleBin;
