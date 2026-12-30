import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import { saveLogProfileApi } from '@/networking/settings/log-setting-apis';
import { useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from '../../snmp-trap/styles.module.css';
import { LEVEL_OPTIONS, STORE_LEVEL_OPTIONS } from '../severity-levels';

/**
 * profile: null for a new one
 * sources: from the Log Inventory
 * usedBy: Map of source IP -> name of the other profile it is in
 */
export const ProfileForm = ({ profile, sources, usedBy, onSaved, onClose }) => {
  const isDefault = !!profile?.is_default;
  const [form, setForm] = useState({
    name: profile?.name || '',
    description: profile?.description || '',
    source_ips: profile?.source_ips || [],
    lowest_severity: profile?.lowest_severity || 'debug',
  });
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const names = new Map(sources.map(({ ip, name }) => [ip, name]));
  const sourceOptions = [...new Set([...sources.map(({ ip }) => ip), ...form.source_ips])]
    .filter((ip) => !usedBy.has(ip))
    .map((ip) => ({ value: ip, label: names.get(ip) ? `${names.get(ip)} (${ip})` : ip }));

  const updateField = (key) => (e) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSave = async () => {
    const answer = await run('save', () =>
      isDefault
        ? saveLogProfileApi('default', { lowest_severity: form.lowest_severity })
        : saveLogProfileApi(profile?.id, { ...form, name: form.name.trim() })
    );
    if (!answer) return;
    showSuccess(answer.message);
    onSaved();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={profile ? 'Edit Collection Profile' : 'Create Collection Profile'}
      className={localStyles.form}
    >
      <div className={styles.formGrid}>
        <FormField label="Name" required>
          <Input
            type="text"
            value={form.name}
            onChange={updateField('name')}
            maxLength={100}
            placeholder="e.g. Core switches"
            disabled={!!busy || isDefault}
          />
        </FormField>
        <FormField
          label="Store"
          required
          helpText={
            form.lowest_severity !== 'debug' && (
              <span className={localStyles.warning}>
                Other messages are not stored and open no alert. They cannot be
                brought back later.
              </span>
            )
          }
        >
          <SelectComponent
            value={form.lowest_severity}
            onChange={updateField('lowest_severity')}
            options={isDefault ? LEVEL_OPTIONS : STORE_LEVEL_OPTIONS}
            isClearable={false}
            isSearchable={false}
            isDisabled={!!busy}
          />
        </FormField>
        {!isDefault && (
          <>
            <div className={localStyles.wide}>
              <FormField label="Description">
                <Input
                  type="text"
                  value={form.description}
                  onChange={updateField('description')}
                  maxLength={500}
                  disabled={!!busy}
                />
              </FormField>
            </div>
            <div className={localStyles.wide}>
              <FormField
                label="Sources"
                required
                helpText={
                  usedBy.size > 0 &&
                  'Sources of another profile are not in the list: a source can be in one profile only.'
                }
              >
                <SelectComponent
                  isMulti
                  value={form.source_ips}
                  onChange={updateField('source_ips')}
                  options={sourceOptions}
                  placeholder="Choose devices and servers"
                  isDisabled={!!busy}
                />
              </FormField>
            </div>
          </>
        )}
      </div>
      <div className={localStyles.buttons}>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="cyan"
          onClick={handleSave}
          disabled={!!busy || (!isDefault && (!form.name.trim() || !form.source_ips.length))}
        >
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Modal>
  );
};
