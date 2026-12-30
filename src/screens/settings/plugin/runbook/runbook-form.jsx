import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { TimePickerInput } from '@/components/ui/time-picker-input';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import { getRunbookDevicesApi, saveRunbookApi } from '@/networking/settings/runbook-apis';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import formStyles from '../../snmp-trap/styles.module.css';
import { DeviceChoice } from './device-choice';
import { DAYS } from './schedule-text';
import localStyles from './styles.module.css';

const MAX_COMMANDS = 10;
const SCHEDULE_OPTIONS = [
  { value: 'NONE', label: 'Only by hand' },
  { value: 'HOURLY', label: 'Every few hours' },
  { value: 'DAILY', label: 'Every day' },
  { value: 'WEEKLY', label: 'Every week' },
];
const DAY_OPTIONS = DAYS.map((label, value) => ({ value, label }));

const splitCommands = (text) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
const isInterval = (value) => /^\d+$/.test(value) && value >= 1 && value <= 168;

/** What the server says about the commands it refused */
const getRefusal = (error) =>
  Array.isArray(error?.detail)
    ? error.detail
        .filter(({ loc }) => loc?.includes('commands'))
        .map(({ msg }) => msg.replace('Value error, ', ''))
        .join('. ')
    : '';

/** runbook: null for a new one */
export const RunbookForm = ({ runbook, onSaved, onClose }) => {
  const [form, setForm] = useState({
    name: runbook?.name || '',
    description: runbook?.description || '',
    commands: runbook?.commands.join('\n') || '',
    device_ids: runbook?.device_ids || [],
    schedule_type: runbook?.schedule_type || 'NONE',
    schedule_interval: String(runbook?.schedule_interval || 6),
    schedule_time: runbook?.schedule_time || '02:00',
    schedule_day: runbook?.schedule_day ?? 0,
  });
  const [devices, setDevices] = useState(null);
  const [refusal, setRefusal] = useState('');
  const { busy, run } = useRequest();
  const { showSuccess, showError } = useToast();

  useEffect(() => {
    getRunbookDevicesApi()
      .then(({ data }) => {
        // The chosen ones first
        const chosen = new Set(runbook?.device_ids);
        setDevices([...data.items].sort((a, b) => chosen.has(b.id) - chosen.has(a.id)));
        // Devices that left NCM meanwhile cannot be chosen any more
        const known = new Set(data.items.map(({ id }) => id));
        setForm((prev) => ({
          ...prev,
          device_ids: prev.device_ids.filter((id) => known.has(id)),
        }));
      })
      .catch((error) => showError(error?.detail || 'The devices could not be loaded.'));
    // Once, when the window opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  const updateField = (key) => (e) => setField(key, e.target.value);

  const commands = splitCommands(form.commands);
  const scheduleType = form.schedule_type;
  const isComplete =
    form.name.trim() &&
    commands.length > 0 &&
    commands.length <= MAX_COMMANDS &&
    form.device_ids.length > 0 &&
    (scheduleType !== 'HOURLY' || isInterval(form.schedule_interval));

  const handleSave = async () => {
    setRefusal('');
    const answer = await run('save', () =>
      saveRunbookApi(runbook?.id, {
        name: form.name.trim(),
        description: form.description,
        commands,
        device_ids: form.device_ids,
        schedule_type: scheduleType === 'NONE' ? null : scheduleType,
        schedule_interval:
          scheduleType === 'HOURLY' ? Number(form.schedule_interval) : null,
        schedule_time: ['DAILY', 'WEEKLY'].includes(scheduleType) ? form.schedule_time : null,
        schedule_day: scheduleType === 'WEEKLY' ? form.schedule_day : null,
      }).catch((error) => {
        setRefusal(getRefusal(error));
        throw error;
      })
    );
    if (!answer) return;
    showSuccess(answer.message);
    onSaved();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={runbook ? 'Edit Runbook' : 'Create Runbook'}
      className={localStyles.form}
    >
      <div className={styles.formGrid}>
        <FormField label="Name" required>
          <Input
            type="text"
            value={form.name}
            onChange={updateField('name')}
            maxLength={100}
            placeholder="e.g. Daily port check"
            disabled={!!busy}
          />
        </FormField>
        <FormField label="Description">
          <Input
            type="text"
            value={form.description}
            onChange={updateField('description')}
            maxLength={500}
            disabled={!!busy}
          />
        </FormField>
        <div className={formStyles.wide}>
          <FormField
            label="Commands"
            required
            helpText={
              commands.length > MAX_COMMANDS ? (
                <span className={formStyles.warning}>
                  At most {MAX_COMMANDS} commands: remove {commands.length - MAX_COMMANDS}.
                </span>
              ) : (
                `One per line, at most ${MAX_COMMANDS}. Only commands that read: show, display, ping and traceroute. Changes belong to NCM > Deployments, which keeps a backup and can roll back.`
              )
            }
          >
            <textarea
              className={clsx(localStyles.commands, refusal && localStyles.commands_error)}
              rows={4}
              value={form.commands}
              onChange={updateField('commands')}
              placeholder={'show version\nshow interface brief'}
              spellCheck={false}
              disabled={!!busy}
            />
            {refusal && <p className={localStyles.refusal}>{refusal}</p>}
          </FormField>
        </div>
        <div className={formStyles.wide}>
          <FormField
            label={`Devices (${form.device_ids.length} chosen)`}
            required
            helpText="Devices that are enrolled in NCM. Their NCM login is used."
          >
            {devices && (
              <DeviceChoice
                devices={devices}
                value={form.device_ids}
                onChange={(ids) => setField('device_ids', ids)}
                disabled={!!busy}
              />
            )}
          </FormField>
        </div>
        <FormField label="Schedule" required>
          <SelectComponent
            value={scheduleType}
            onChange={updateField('schedule_type')}
            options={SCHEDULE_OPTIONS}
            isClearable={false}
            isSearchable={false}
            isDisabled={!!busy}
            menuPlacement="top"
          />
        </FormField>
        {scheduleType === 'HOURLY' && (
          <FormField label="Hours between two runs" required>
            <Input
              type="text"
              value={form.schedule_interval}
              onChange={updateField('schedule_interval')}
              error={!isInterval(form.schedule_interval) && 'A number from 1 to 168'}
              disabled={!!busy}
            />
          </FormField>
        )}
        {scheduleType === 'WEEKLY' && (
          <FormField label="Day" required>
            <SelectComponent
              value={form.schedule_day}
              onChange={updateField('schedule_day')}
              options={DAY_OPTIONS}
              isClearable={false}
              isSearchable={false}
              isDisabled={!!busy}
              menuPlacement="top"
            />
          </FormField>
        )}
        {['DAILY', 'WEEKLY'].includes(scheduleType) && (
          <FormField label="Time" required>
            <TimePickerInput
              value={form.schedule_time}
              onChange={(time) => setField('schedule_time', time)}
            />
          </FormField>
        )}
      </div>
      <div className={formStyles.buttons}>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="cyan" onClick={handleSave} disabled={!!busy || !isComplete}>
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Modal>
  );
};
