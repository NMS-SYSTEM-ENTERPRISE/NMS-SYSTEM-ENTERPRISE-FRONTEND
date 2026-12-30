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
  deleteCustomFieldApi,
  getCustomFieldsApi,
} from '@/networking/settings/monitor/custom-fields-apis';
import { useCallback, useEffect, useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import { FieldForm } from './field-form';
import localStyles from './styles.module.css';

const COLUMNS = [
  { key: 'name', label: 'Field Name' },
  { key: 'description', label: 'Description' },
  { key: 'device_count', label: 'Devices with a value' },
  { key: 'actions', label: 'Actions', align: 'right', width: '110px' },
];

const CustomMonitoringField = () => {
  const [fields, setFields] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [openForm, setOpenForm] = useState(null); // { field }, null for a new one
  const [fieldToDelete, setFieldToDelete] = useState(null);
  const isAdmin = useIsAdmin();
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const loadFields = useCallback(
    () =>
      getCustomFieldsApi()
        .then(({ data }) => setFields(data.items))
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
  const shownFields = fields.filter(({ name, description }) =>
    `${name} ${description || ''}`.toLowerCase().includes(wanted)
  );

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
            <Input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search"
            />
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

        <div className={styles.settingsSection}>
          <Table
            columns={COLUMNS}
            data={shownFields}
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
