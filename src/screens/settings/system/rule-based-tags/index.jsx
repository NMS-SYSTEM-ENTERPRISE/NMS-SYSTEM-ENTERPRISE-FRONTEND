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
  deleteTagRuleApi,
  getTagRuleOptionsApi,
  getTagRulesApi,
  runTagRuleApi,
} from '@/networking/settings/system/rule-based-tags/rule-based-tags-apis';
import { formatDayTime } from '@/utils/time';
import { useCallback, useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import { describeRule } from './conditions';
import { RuleForm } from './rule-form';
import localStyles from './styles.module.css';

const COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'tag', label: 'Tag' },
  { key: 'conditions', label: 'Conditions', width: '30%' },
  { key: 'device_count', label: 'Devices' },
  { key: 'last_run_at', label: 'Last run' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: 'Actions', align: 'right', width: '150px' },
];

const RuleBasedTags = () => {
  const [rules, setRules] = useState(null);
  const [options, setOptions] = useState({});
  const [loadError, setLoadError] = useState('');
  const [openForm, setOpenForm] = useState(null); // { rule }, null for a new one
  const [ruleToDelete, setRuleToDelete] = useState(null);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const loadRules = useCallback(
    () =>
      getTagRulesApi()
        .then(({ data }) => {
          setRules(data.items);
          setLoadError('');
        })
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    []
  );
  useEffect(() => {
    loadRules();
    // Without them the values are typed
    getTagRuleOptionsApi()
      .then(({ data }) => setOptions(data))
      .catch(() => setOptions({}));
  }, [loadRules]);

  if (!rules) return <LoadError text={loadError} />;

  const handleSaved = () => {
    setOpenForm(null);
    loadRules();
  };

  const handleRun = async ({ id }) => {
    const rule = await run('run', () => runTagRuleApi(id));
    if (rule) showSuccess(`Devices with the tag: ${rule.device_count}.`);
    loadRules();
  };

  const handleDelete = async () => {
    const { id } = ruleToDelete;
    setRuleToDelete(null);
    const answer = await run('delete', () => deleteTagRuleApi(id));
    if (answer) showSuccess(answer.message);
    loadRules();
  };

  const renderCell = (rule, { key }) => {
    switch (key) {
      case 'name':
        return (
          <>
            <span className={styles.table_name}>{rule.name}</span>
            {rule.description && (
              <p className={styles.pageDescription}>{rule.description}</p>
            )}
          </>
        );
      case 'tag':
        return <span className={localStyles.tag}>{rule.tag}</span>;
      case 'conditions':
        return (
          <span className={localStyles.conditionText}>
            {describeRule(rule)}
          </span>
        );
      case 'last_run_at':
        return rule.last_run_at ? formatDayTime(rule.last_run_at) : 'Never';
      case 'status':
        return rule.is_enabled ? (
          <Badge variant="success">On</Badge>
        ) : (
          <Badge>Off</Badge>
        );
      case 'actions':
        return (
          <ActionCell
            actions={[
              {
                icon: 'mdi:play',
                title: 'Run now',
                variant: 'primary',
                onClick: () => handleRun(rule),
                disabled: !!busy || !rule.is_enabled,
              },
              {
                icon: 'mdi:pencil',
                title: 'Edit',
                variant: 'primary',
                onClick: () => setOpenForm({ rule }),
                disabled: !!busy,
              },
              {
                icon: 'mdi:trash-can-outline',
                title: 'Delete',
                variant: 'danger',
                onClick: () => setRuleToDelete(rule),
                disabled: !!busy,
              },
            ]}
          />
        );
      default:
        return rule[key];
    }
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Rule Based Tags</h2>
            <p className={styles.pageDescription}>
              Rules that put tags on devices. Device Monitoring shows the tags
              and can filter by them.
            </p>
          </div>
          <div className={styles.headerActions}>
            <Button variant="cyan" onClick={() => setOpenForm({ rule: null })}>
              Add Rule
            </Button>
          </div>
        </div>
        <RefreshError text={loadError} />

        <div className={styles.settingsSection}>
          <Table
            columns={COLUMNS}
            data={rules}
            keyExtractor={(rule) => rule.id}
            renderCell={renderCell}
            emptyTitle="No rules yet"
            emptyMessage="Add a rule to tag devices by type, group, vendor, name or network."
            emptyIcon="mdi:tag-outline"
          />
          <p className={`${styles.pageDescription} ${localStyles.note}`}>
            Rules run when they are saved, when a device is added or edited, and
            every hour. A device that no longer matches loses the tag. Tags
            added by hand to a device always stay. A condition never matches a
            device where that field is empty, also not with &quot;is not&quot;.
          </p>
        </div>
      </div>

      {openForm && (
        <RuleForm
          rule={openForm.rule}
          options={options}
          onSaved={handleSaved}
          onClose={() => setOpenForm(null)}
        />
      )}

      {ruleToDelete && (
        <DeleteConfirmationModal
          isOpen
          onClose={() => setRuleToDelete(null)}
          onConfirm={handleDelete}
          itemName={ruleToDelete.name}
          itemType="Rule"
          warningText="Its tag is removed from the devices. Tags added by hand stay. The rule can be restored from the Recycle Bin."
        />
      )}
    </div>
  );
};

export default RuleBasedTags;
