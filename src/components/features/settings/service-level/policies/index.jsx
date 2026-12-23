'use client';

import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { Table } from '@/components/ui/table';
import { useToast } from '@/hooks/useToast';
import { deletePolicy, getPolicies, getSlaOptions } from '@/networking/network-monitoring/network-monitoring-apis';
import sharedStyles from '@/screens/settings/shared-settings-styles.module.css';
import { errorText } from '../error-text';
import { PolicyModal } from '../policy-modal';
import { SCOPES, choicesOf, scopeOf } from '../scope';
import styles from '../styles.module.css';

const COLUMNS = [
  { key: 'scope', label: 'Applies to' },
  { key: 'names', label: 'Devices' },
  { key: 'availability_target', label: 'Availability target' },
  { key: 'performance_target', label: 'Performance target' },
  { key: 'resolution_hours', label: 'Longest outage' },
  { key: 'description', label: 'Description' },
];
const ACTIONS = { key: 'actions', label: 'Actions', align: 'right' };

const percentOrGeneral = (value) => (value === null ? 'General' : `${value}%`);

export const Policies = ({ canEdit }) => {
  const { showSuccess, showError } = useToast();
  const [policies, setPolicies] = useState(null);
  const [options, setOptions] = useState({ types: [], devices: [] });
  const [loadError, setLoadError] = useState('');
  const [edited, setEdited] = useState(null); // {}: a new policy
  const [toDelete, setToDelete] = useState(null);

  const load = useCallback(async () => {
    try {
      const [items, offered] = await Promise.all([getPolicies(), getSlaOptions()]);
      setPolicies(items);
      setOptions(offered);
      setLoadError('');
    } catch (error) {
      setLoadError(errorText(error));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const namesOf = (policy) => {
    const scope = scopeOf(policy);
    return choicesOf(scope, options, policy[scope])
      .filter(({ value }) => policy[scope].includes(value))
      .map(({ label }) => label)
      .join(', ');
  };

  const handleSaved = () => {
    setEdited(null);
    showSuccess('Policy saved');
    load();
  };

  const handleDelete = async () => {
    try {
      await deletePolicy(toDelete.id);
      showSuccess('Policy deleted');
    } catch (error) {
      showError(`Not deleted: ${errorText(error)}`);
    }
    setToDelete(null);
    load();
  };

  const renderCell = (policy, column) => {
    switch (column.key) {
      case 'scope':
        return SCOPES.find(({ value }) => value === scopeOf(policy)).label;
      case 'names':
        return namesOf(policy);
      case 'availability_target':
      case 'performance_target':
        return percentOrGeneral(policy[column.key]);
      case 'resolution_hours':
        return policy.resolution_hours === null ? 'No limit' : `${policy.resolution_hours} h`;
      case 'description':
        return policy.description || '-';
      case 'actions':
        return (
          <div className={styles.actions}>
            <Button variant="ghost" size="icon" title="Edit policy" onClick={() => setEdited(policy)}>
              <Icon icon="mdi:pencil" width={18} />
            </Button>
            <Button variant="ghost" size="icon" title="Delete policy" onClick={() => setToDelete(policy)}>
              <Icon icon="mdi:trash-can-outline" width={18} />
            </Button>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <section className={styles.section}>
      <div className={styles.header}>
        <div>
          <h2 className={sharedStyles.pageTitle}>Policies</h2>
          <p className={sharedStyles.pageDescription}>
            Own targets for device types, groups or single devices. The most exact policy counts: single device, then
            group, then type.
          </p>
        </div>
        {canEdit && (
          <Button variant="cyan" onClick={() => setEdited({})}>
            <Icon icon="mdi:plus" width={18} /> Add Policy
          </Button>
        )}
      </div>

      {loadError ? (
        <p className={styles.error}>Could not load the policies: {loadError}</p>
      ) : (
        <Table
          className={styles.table}
          columns={canEdit ? [...COLUMNS, ACTIONS] : COLUMNS}
          data={policies || []}
          keyExtractor={(policy) => policy.id}
          renderCell={renderCell}
          isLoading={!policies}
          emptyTitle="No Policies"
          emptyMessage="All devices use the general targets."
          emptyIcon="mdi:target-variant"
        />
      )}

      {edited && (
        <PolicyModal policy={edited} options={options} onClose={() => setEdited(null)} onSaved={handleSaved} />
      )}

      <DeleteConfirmationModal
        isOpen={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={handleDelete}
        itemName={toDelete ? namesOf(toDelete) : ''}
        itemType="Policy"
      />
    </section>
  );
};
