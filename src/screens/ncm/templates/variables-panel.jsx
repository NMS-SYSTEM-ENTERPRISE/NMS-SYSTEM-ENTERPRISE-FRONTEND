'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  createTemplateVariableApi,
  deleteTemplateVariableApi,
  updateTemplateVariableApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  AdminOnly,
  ConfirmDialog,
  DataTable,
  FormRow,
  IconButton,
  useNcmAdmin,
} from '@/screens/ncm/shared/components';
import { errorMessage } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import local from './templates.module.css';
import {
  DATA_TYPES,
  TYPE_INFO,
  getTypeLabel,
} from '@/screens/ncm/shared/variable-inputs';

const REDACTED = '***REDACTED***';

// Backend error "Template references undefined variables: ['a', 'b']" -> ['a', 'b']
export const getUndefinedNames = (errors) =>
  (errors || [])
    .filter((e) => e.includes('undefined variables'))
    .flatMap((e) => [...e.matchAll(/'([^']+)'/g)].map((m) => m[1]));

export const isVariableUsed = (content, name) =>
  new RegExp(`\\b${name}\\b`).test(content || '');

const EMPTY_VAR = {
  name: '',
  description: '',
  data_type: 'STRING',
  required: true,
  default_value: '',
  secret: false,
  validation_pattern: '',
};

export const VariablesPanel = ({
  template,
  variables,
  loading,
  error,
  reload,
  latestVersion,
  latestCheck,
}) => {
  const isAdmin = useNcmAdmin();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const undefinedNames = getUndefinedNames(latestCheck?.errors);
  const openForm = (v) =>
    setForm({
      ...EMPTY_VAR,
      ...v,
      default_value: v.default_value || '',
      validation_pattern: v.validation_pattern || '',
    });

  const save = async () => {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(form.name))
      return toast.error(
        'Variable name must be a valid identifier (letters, digits, _)'
      );
    // validation_pattern is checked server-side with Python `re` (JS RegExp syntax differs)
    setSaving(true);
    const body = {
      template_id: template.id,
      name: form.name,
      description: form.description || null,
      data_type: form.data_type,
      required: form.required,
      secret: form.secret,
      validation_pattern: form.validation_pattern || null,
    };
    // Keep the stored secret default unless the user typed a new one
    if (!(form.id && form.secret && form.default_value === REDACTED))
      body.default_value = form.default_value || null;
    try {
      if (form.id)
        await updateTemplateVariableApi({ variable_id: form.id, ...body });
      else await createTemplateVariableApi(body);
      toast.success(`Variable "${form.name}" saved`);
      setForm(null);
      reload();
    } catch (e) {
      toast.error(errorMessage(e, 'Saving the variable failed'));
    } finally {
      setSaving(false);
    }
  };

  const deleteItem = async () => {
    try {
      await deleteTemplateVariableApi(template.id, deleting.id);
      toast.success('Variable deleted');
      reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setDeleting(null);
    }
  };

  return (
    <>
      <div className={local.tabToolbar}>
        <AdminOnly>
          <Button
            size="sm"
            variant="primary"
            onClick={() => setForm({ ...EMPTY_VAR })}
          >
            <Icon icon="lucide:plus" width={14} /> Variable
          </Button>
        </AdminOnly>
        {undefinedNames.length > 0 && (
          <span className={styles.warn}>
            ⚠ v{latestVersion?.version_number} uses undefined:
            <span className={local.inlineChips}>
              {undefinedNames.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={clsx(styles.chip, styles.chipWarn)}
                  title={`Define "${n}"`}
                  disabled={!isAdmin}
                  onClick={() => setForm({ ...EMPTY_VAR, name: n })}
                >
                  + {n}
                </button>
              ))}
            </span>
          </span>
        )}
      </div>
      {error && (
        <span className={styles.bad}>
          {errorMessage(error, 'Could not load variables')}
        </span>
      )}
      <DataTable
        height="sm"
        className={styles.fillTable}
        columns={[
          { key: 'name', label: 'Variable' },
          { key: 'data_type', label: 'Type' },
          { key: 'required', label: 'Required' },
          { key: 'default_value', label: 'Default' },
          {
            key: 'used',
            label: latestVersion
              ? `In v${latestVersion.version_number}`
              : 'Used',
          },
          { key: 'actions', label: '', align: 'right' },
        ]}
        data={variables}
        isLoading={loading && !variables.length}
        keyExtractor={(v) => v.id}
        emptyTitle="No variables"
        emptyMessage="A variable is a value the template uses (e.g. vlan_id)."
        onRowClick={isAdmin ? openForm : undefined}
        renderCell={(v, c) => {
          if (c.key === 'name')
            return (
              <div style={{ minWidth: 0 }}>
                <code className={clsx(styles.mono, styles.cellMain)}>
                  {v.name}
                </code>
                {v.description && (
                  <div
                    className={clsx(styles.cellSub, styles.ellipsis)}
                    style={{ maxWidth: 320 }}
                    title={v.description}
                  >
                    {v.description}
                  </div>
                )}
              </div>
            );
          if (c.key === 'data_type') {
            const t = TYPE_INFO[v.data_type];
            return (
              <span
                className={local.typeCell}
                title={`${v.data_type}${t ? ` · e.g. ${t.example}` : ''}${v.validation_pattern ? `\nMust match: ${v.validation_pattern}` : ''}`}
              >
                <Icon icon={t?.icon || 'lucide:type'} width={14} />
                {getTypeLabel(v.data_type)}
                {v.validation_pattern && (
                  <span className={clsx(styles.pill, styles.mono)}>regex</span>
                )}
              </span>
            );
          }
          if (c.key === 'required')
            return (
              <span className={local.typeCell}>
                {v.required ? (
                  'Required'
                ) : (
                  <span className={styles.muted}>Optional</span>
                )}
                {v.secret && <Badge variant="warning">secret</Badge>}
              </span>
            );
          if (c.key === 'default_value')
            return v.default_value == null || v.default_value === '' ? (
              <span className={styles.muted}>—</span>
            ) : (
              <span
                className={clsx(styles.mono, styles.ellipsis)}
                style={{ maxWidth: 200, display: 'inline-block' }}
                title={v.secret ? 'Stored (hidden)' : v.default_value}
              >
                {v.secret ? '••••••' : v.default_value}
              </span>
            );
          if (c.key === 'used') {
            if (!latestVersion) return <span className={styles.muted}>—</span>;
            return isVariableUsed(latestVersion.template_content, v.name) ? (
              <span
                className={styles.ok}
                title="Referenced in the latest version"
              >
                ✓ used
              </span>
            ) : (
              <span
                className={styles.muted}
                title={`Not referenced in v${latestVersion.version_number}`}
              >
                unused
              </span>
            );
          }
          return (
            <AdminOnly>
              <div className={styles.rowActions}>
                <IconButton
                  icon="lucide:pencil"
                  title="Edit"
                  onClick={() => openForm(v)}
                />
                <IconButton
                  icon="lucide:trash-2"
                  title="Delete"
                  danger
                  onClick={() => setDeleting(v)}
                />
              </div>
            </AdminOnly>
          );
        }}
      />
      <Modal
        isOpen={Boolean(form)}
        onClose={() => !saving && setForm(null)}
        title={form?.id ? `Edit variable ${form.name}` : 'New Variable'}
      >
        {form && (
          <div className={styles.form}>
            <div className={styles.formGrid}>
              <FormRow
                label="Name"
                required
                hint="Used as {{ name }} in the template"
              >
                <input
                  className={`${styles.input} ${styles.mono}`}
                  value={form.name}
                  autoFocus={!form.id}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                  placeholder="ntp_server"
                />
              </FormRow>
              <FormRow
                label="Type"
                hint={`Values are checked on render${TYPE_INFO[form.data_type] ? ` · e.g. ${TYPE_INFO[form.data_type].example}` : ''}`}
              >
                <select
                  className={styles.nativeSelect}
                  value={form.data_type}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, data_type: e.target.value }))
                  }
                >
                  {DATA_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label} ({t.value})
                    </option>
                  ))}
                </select>
              </FormRow>
              <FormRow
                label="Default value"
                hint={
                  form.secret && form.id
                    ? `Leave as ${REDACTED} to keep the stored value`
                    : 'Used when no value is given'
                }
              >
                <input
                  className={styles.input}
                  type={form.secret ? 'password' : 'text'}
                  value={form.default_value}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, default_value: e.target.value }))
                  }
                />
              </FormRow>
              <FormRow
                label="Validation pattern (regex)"
                hint="Optional; the whole value must match"
              >
                <input
                  className={`${styles.input} ${styles.mono}`}
                  value={form.validation_pattern}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      validation_pattern: e.target.value,
                    }))
                  }
                />
              </FormRow>
              <FormRow label="Description" full>
                <input
                  className={styles.input}
                  value={form.description || ''}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, description: e.target.value }))
                  }
                />
              </FormRow>
              <label className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  checked={form.required}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, required: e.target.checked }))
                  }
                />{' '}
                Required
              </label>
              <label
                className={styles.checkboxRow}
                title="Masked in API output and logs"
              >
                <input
                  type="checkbox"
                  checked={form.secret}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, secret: e.target.checked }))
                  }
                />{' '}
                Secret (masked)
              </label>
            </div>
            <div className={styles.formActions}>
              <Button
                variant="secondary"
                onClick={() => setForm(null)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button variant="primary" onClick={save} disabled={saving}>
                {saving ? 'Saving…' : 'Save Variable'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
      <ConfirmDialog
        isOpen={Boolean(deleting)}
        title="Delete variable"
        message={`Delete variable "${deleting?.name}"?`}
        changes={[
          'An administrator can restore it in Settings > Recycle Bin',
          'Versions that use it become invalid (they cannot be promoted or deployed)',
        ]}
        confirmLabel="Delete"
        danger
        onConfirm={deleteItem}
        onClose={() => setDeleting(null)}
      />
    </>
  );
};
