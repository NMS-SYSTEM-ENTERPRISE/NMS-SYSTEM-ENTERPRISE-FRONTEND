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
  deleteCustomFieldApi,
  getCustomFieldsApi,
} from '@/networking/settings/monitor/custom-fields-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import { FieldForm } from './field-form';
import localStyles from './styles.module.css';

const COLUMNS = [
  { key: 'name', label: 'Field Name' },
  { key: 'description', label: 'Description' },
  { key: 'device_count', label: 'Devices with a value', width: '200px' },
  { key: 'actions', label: 'Actions', align: 'right', width: '110px' },
];

const CustomMonitoringField = () => {
  const [fields, setFields] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [openForm, setOpenForm] = useState(null); // { field }, null for a new one
  const [fieldToDelete, setFieldToDelete] = useState(null);
  const isAdmin = useIsAdmin();
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const loadFields = useCallback(
    () =>
      getCustomFieldsApi()
        .then(({ data }) => {
          setFields(data.items);
          setLoadError('');
        })
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    []
  );
  useEffect(() => {
    loadFields();
  }, [loadFields]);

  if (!fields) return <LoadError text={loadError} />;

  const wanted = search.trim().toLowerCase();
  const foundFields = fields.filter(({ name, description }) =>
    `${name} ${description || ''}`.toLowerCase().includes(wanted)
  );
  const lastPage = Math.max(1, Math.ceil(foundFields.length / pageSize));
  const shownPage = Math.min(page, lastPage);

  const handleSaved = () => {
    setOpenForm(null);
    loadFields();
  };

  const handleDelete = async (field) => {
    setFieldToDelete(null);
    const answer = await run('delete', () => deleteCustomFieldApi(field.id));
    if (answer) showSuccess(answer.message);
    loadFields();
  };

  const renderCell = (field, { key }) => {
    switch (key) {
      case 'name':
        return <span className={styles.table_name}>{field.name}</span>;
      case 'actions':
        return (
          <ActionCell
            actions={[
              {
                icon: 'mdi:pencil',
                title: 'Edit',
                variant: 'primary',
                onClick: () => setOpenForm({ field }),
                disabled: !!busy || !isAdmin,
              },
              {
                icon: 'mdi:trash-can-outline',
                title: 'Delete',
                variant: 'danger',
                onClick: () => setFieldToDelete(field),
                disabled: !!busy || !isAdmin,
              },
            ]}
          />
        );
      default:
        return field[key] ?? '-';
    }
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Custom Monitoring Field</h2>
            <p className={styles.pageDescription}>
              Own fields for the devices. The values are set with Edit in Device
              Monitoring and appear on the device page, in its download and in
              the inventory report.
            </p>
          </div>
          <div className={styles.headerActions}>
            <Button
              variant="cyan"
              className={localStyles.createButton}
              onClick={() => setOpenForm({ field: null })}
              disabled={!isAdmin}
            >
              Create Field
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
                placeholder="Search name or description"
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
            data={foundFields.slice(
              (shownPage - 1) * pageSize,
              shownPage * pageSize
            )}
            keyExtractor={(field) => field.id}
            renderCell={renderCell}
            emptyTitle={wanted ? 'No field found' : 'No custom fields yet'}
            emptyMessage={
              wanted
                ? 'Try another search.'
                : 'Create a field, such as Floor or Location.'
            }
            emptyIcon="mdi:form-textbox"
          />
          <Pagination
            currentPage={shownPage}
            totalItems={foundFields.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      </div>

      {openForm && (
        <FieldForm
          field={openForm.field}
          onSaved={handleSaved}
          onClose={() => setOpenForm(null)}
        />
      )}

      {fieldToDelete && (
        <DeleteConfirmationModal
          isOpen
          onClose={() => setFieldToDelete(null)}
          onConfirm={() => handleDelete(fieldToDelete)}
          itemName={fieldToDelete.name}
          itemType="Custom Field"
          warningText={`Its values on ${fieldToDelete.device_count} devices are removed too. The field can be restored with them from the Recycle Bin.`}
        />
      )}
    </div>
  );
};

export default CustomMonitoringField;
