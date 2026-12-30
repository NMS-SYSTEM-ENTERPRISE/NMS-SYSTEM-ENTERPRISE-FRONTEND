import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  createCatalogEntryApi,
  updateCatalogEntryApi,
} from '@/networking/settings/monitor/snmp-catalog-apis';
import { useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import localStyles from './styles.module.css';

/** entry: null for a new one, without an id for a built-in one (saved as an own entry) */
const mapEntryToForm = (entry) => ({
  system_oid: entry?.system_oid || '',
  name: entry?.name || '',
  vendor: entry?.vendor || '',
  device_type: entry?.device_type || '',
});

const cleanOid = (value) => value.trim().replace(/^\.+/, '');
const isSystemOid = (value) =>
  /^1\.3\.6\.1\.4\.1(\.(0|[1-9]\d*))+$/.test(cleanOid(value));

/** Window to add or change a catalog entry */
export const CatalogForm = ({
  entry,
  deviceTypes,
  deviceOids,
  onSaved,
  onClose,
}) => {
  const [form, setForm] = useState(() => mapEntryToForm(entry));
  const [isOidTouched, setIsOidTouched] = useState(false);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const entryId = entry?.id;
  const isOidValid = isSystemOid(form.system_oid);
  const matches = Object.entries(deviceOids)
    .filter(([oid]) => `${oid}.`.startsWith(`${cleanOid(form.system_oid)}.`))
    .reduce((sum, [, count]) => sum + count, 0);
  const isComplete =
    isOidValid && form.name.trim() && form.vendor.trim() && form.device_type;
  const hasChanges =
    !entryId ||
    JSON.stringify(form) !== JSON.stringify(mapEntryToForm(entry));

  const updateField = (key) => (e) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSave = async () => {
    const payload = {
      system_oid: cleanOid(form.system_oid),
      name: form.name.trim(),
      vendor: form.vendor.trim(),
      device_type: form.device_type,
    };
    const answer = await run('save', () =>
      entryId
        ? updateCatalogEntryApi(entryId, payload)
        : createCatalogEntryApi(payload)
    );
    if (!answer) return;
    showSuccess(answer.message);
    onSaved();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={entry ? 'Edit SNMP Device Catalog' : 'Create SNMP Device Catalog'}
      className={localStyles.form}
    >
      <div className={styles.formGrid}>
        <FormField
          label="System OID"
          required
          helpText={
            isOidValid
              ? `Monitored devices with this OID: ${matches}`
              : undefined
          }
        >
          <Input
            type="text"
            value={form.system_oid}
            onChange={updateField('system_oid')}
            onBlur={() => setIsOidTouched(true)}
            error={
              isOidTouched &&
              !isOidValid &&
              'Starts with 1.3.6.1.4.1 and the number of the maker'
            }
            maxLength={200}
            placeholder="e.g. 1.3.6.1.4.1.8255"
            disabled={!!busy}
          />
        </FormField>
        <FormField label="Name" required>
          <Input
            type="text"
            value={form.name}
            onChange={updateField('name')}
            maxLength={100}
            placeholder="e.g. Pole switches"
            disabled={!!busy}
          />
        </FormField>
        <FormField label="Vendor" required>
          <Input
            type="text"
            value={form.vendor}
            onChange={updateField('vendor')}
            maxLength={100}
            placeholder="e.g. Tejas"
            disabled={!!busy}
          />
        </FormField>
        <FormField label="Type" required>
          <SelectComponent
            value={form.device_type}
            onChange={updateField('device_type')}
            options={deviceTypes.map((type) => ({ value: type, label: type }))}
            placeholder="Select type"
            isClearable={false}
            isDisabled={!!busy}
          />
        </FormField>
      </div>
      <p className={`${styles.pageDescription} ${localStyles.note}`}>
        New devices with this OID, or one that starts with it, get this vendor
        and type. Devices that are monitored already get them only where the
        vendor or type is empty.
      </p>
      <div className={localStyles.buttons}>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="cyan"
          onClick={handleSave}
          disabled={!!busy || !isComplete || !hasChanges}
        >
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Modal>
  );
};
