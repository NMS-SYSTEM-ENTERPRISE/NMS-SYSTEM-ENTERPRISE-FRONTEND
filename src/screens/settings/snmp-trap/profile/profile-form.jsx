import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  getTrapExampleApi,
  saveTrapProfileApi,
} from '@/networking/settings/snmp-trap-apis';
import { TRAP_SEVERITY } from '@/utils/constants/trap-explorer';
import { formatDayTime } from '@/utils/time';
import { useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from '../styles.module.css';

const SEVERITY_OPTIONS = Object.entries(TRAP_SEVERITY).map(
  ([value, { label }]) => ({ value, label })
);
const cleanOid = (value) => value.trim().replace(/^\.+/, '');
const isTrapOid = (value) => /^[0-2](\.(0|[1-9]\d{0,9}))+$/.test(cleanOid(value));
const fillMessage = (format, values) =>
  format.replace(/\$(\d+)/g, (_, number) => values[number - 1] ?? '-');

/** profile: null for a new one, without an id for a trap that has no own profile yet */
export const ProfileForm = ({ profile, onSaved, onClose }) => {
  const isUnnamed = !!profile && !profile.id && !profile.is_built_in;
  const [form, setForm] = useState({
    trap_oid: profile?.trap_oid || '',
    name: isUnnamed ? '' : profile?.name || '',
    severity: profile?.severity || 'info',
    message_format: profile?.message_format || '',
    is_ignored: !!profile?.is_ignored,
  });
  const [isOidTouched, setIsOidTouched] = useState(false);
  const [example, setExample] = useState(null);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const trapOid = cleanOid(form.trap_oid);
  const isOidValid = isTrapOid(form.trap_oid);

  // The newest trap with this OID, to see what $1, $2 … are. Without it the form works too
  useEffect(() => {
    setExample(null);
    if (!isOidValid) return undefined;
    let isCurrent = true;
    const timer = setTimeout(
      () =>
        getTrapExampleApi(trapOid)
          .then(({ data }) => isCurrent && setExample(data))
          .catch(() => {}),
      300
    );
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [trapOid, isOidValid]);

  const updateField = (key) => (e) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSave = async () => {
    const answer = await run('save', () =>
      saveTrapProfileApi(profile?.id, {
        ...form,
        trap_oid: trapOid,
        name: form.name.trim(),
      })
    );
    if (!answer) return;
    showSuccess(answer.message);
    onSaved();
  };

  const renderExample = () => {
    if (!example) return null;
    if (!example.received_at) return 'No trap with this OID is stored, so its values are not known yet.';
    const time = `Last one: ${example.source_ip}, ${formatDayTime(example.received_at)}.`;
    if (!example.values.length) return `${time} It has no values.`;
    return `${time} Its values: ${example.values.map((value, index) => `$${index + 1} = ${value}`).join(', ')}`;
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={profile?.id ? 'Edit SNMP Trap Profile' : 'Create SNMP Trap Profile'}
      className={localStyles.form}
    >
      <div className={styles.formGrid}>
        <FormField label="Trap OID" required>
          <Input
            type="text"
            value={form.trap_oid}
            onChange={updateField('trap_oid')}
            onBlur={() => setIsOidTouched(true)}
            error={
              isOidTouched && !isOidValid && 'Numbers and dots, such as 1.3.6.1.6.3.1.1.5.3'
            }
            maxLength={200}
            placeholder="e.g. 1.3.6.1.6.3.1.1.5.3"
            disabled={!!busy || !!profile}
          />
        </FormField>
        <FormField
          label="Name"
          required
          helpText={profile?.is_built_in ? 'The name of a built-in trap is fixed.' : undefined}
        >
          <Input
            type="text"
            value={form.name}
            onChange={updateField('name')}
            maxLength={100}
            placeholder="e.g. Loop detected"
            disabled={!!busy || profile?.is_built_in}
          />
        </FormField>
        <FormField
          label="Severity"
          required
          helpText="Critical and major open an alert."
        >
          <SelectComponent
            value={form.severity}
            onChange={updateField('severity')}
            options={SEVERITY_OPTIONS}
            isClearable={false}
            isSearchable={false}
            isDisabled={!!busy}
          />
        </FormField>
        <FormField
          label="Ignore this trap"
          helpText={
            form.is_ignored ? (
              <span className={localStyles.warning}>
                It is not stored and opens or closes no alert. Forwarders still send it on.
              </span>
            ) : undefined
          }
        >
          <ToggleSwitch
            checked={form.is_ignored}
            onChange={(is_ignored) => setForm((prev) => ({ ...prev, is_ignored }))}
            disabled={!!busy}
            showInlineLabel
          />
        </FormField>
        <div className={localStyles.wide}>
          <FormField
            label="Message"
            helpText="Empty: the usual text. $1 is the first value of the trap, $2 the second."
          >
            <Input
              type="text"
              value={form.message_format}
              onChange={updateField('message_format')}
              maxLength={500}
              placeholder="e.g. Loop on port $1"
              disabled={!!busy}
            />
          </FormField>
        </div>
      </div>
      <p className={`${styles.pageDescription} ${localStyles.note} ${localStyles.oid}`}>
        {renderExample()}
      </p>
      {form.message_format && example?.values.length > 0 && (
        <p className={`${styles.pageDescription} ${localStyles.oid}`}>
          The message would be: {fillMessage(form.message_format, example.values)}
        </p>
      )}
      <div className={localStyles.buttons}>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="cyan"
          onClick={handleSave}
          disabled={!!busy || !isOidValid || !form.name.trim()}
        >
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Modal>
  );
};
