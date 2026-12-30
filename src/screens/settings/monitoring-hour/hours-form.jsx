import { ActionCell } from '@/components/ui/action-cell';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { TimePickerInput } from '@/components/ui/time-picker-input';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  createMonitoringHoursApi,
  updateMonitoringHoursApi,
} from '@/networking/settings/monitor/monitoring-hours-apis';
import { useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import { DevicePicker } from './device-picker';
import localStyles from './styles.module.css';
import { DAYS, findSlotError, MAX_SLOTS, NEW_SLOT } from './time-slots';

/** hours: null for new ones */
const mapHoursToForm = (hours, devices) => ({
  name: hours?.name || '',
  description: hours?.description || '',
  slots: hours?.slots || [NEW_SLOT],
  device_ids: hours
    ? devices.flatMap((device) =>
        device.monitoring_hour_id === hours.id ? device.id : []
      )
    : [],
});

/** Window to add or change monitoring hours. hoursNames: { id: name } of the others */
export const HoursForm = ({ hours, devices, hoursNames, onSaved, onClose }) => {
  const [form, setForm] = useState(() => mapHoursToForm(hours, devices));
  const [isNameTouched, setIsNameTouched] = useState(false);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const hoursId = hours?.id;
  const nameError = !form.name.trim() && 'The name is required';
  const slotErrors = form.slots.map(findSlotError);
  const isValid = !nameError && !slotErrors.some(Boolean);
  const hasChanges =
    JSON.stringify(form) !== JSON.stringify(mapHoursToForm(hours, devices));

  const updateField = (key, value) =>
    setForm((prev) => ({ ...prev, [key]: value }));
  const updateSlot = (index, changes) =>
    updateField(
      'slots',
      form.slots.map((slot, i) =>
        i === index ? { ...slot, ...changes } : slot
      )
    );
  const toggleDay = (index, day) => {
    const { days } = form.slots[index];
    updateSlot(index, {
      days: days.includes(day)
        ? days.filter((value) => value !== day)
        : [...days, day].sort(),
    });
  };

  const handleSave = async () => {
    const payload = {
      ...form,
      name: form.name.trim(),
      description: form.description.trim() || null,
    };
    const saved = await run('save', () =>
      hoursId
        ? updateMonitoringHoursApi(hoursId, payload)
        : createMonitoringHoursApi(payload)
    );
    if (!saved) return;
    showSuccess(`Monitoring hours saved. Devices: ${saved.device_count}.`);
    onSaved();
  };

  const renderSlot = (slot, index) => (
    <div key={index} className={localStyles.slot}>
      <div className={localStyles.slotFields}>
        <div className={localStyles.days} role="group" aria-label="Days">
          {DAYS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              className={`${styles.modeBtn} ${slot.days.includes(value) ? styles.modeBtnActive : ''}`}
              aria-pressed={slot.days.includes(value)}
              onClick={() => toggleDay(index, value)}
              disabled={!!busy}
            >
              {label}
            </button>
          ))}
        </div>
        <TimePickerInput
          value={slot.start}
          onChange={(start) => updateSlot(index, { start })}
        />
        <span className={styles.pageDescription}>to</span>
        <TimePickerInput
          value={slot.end}
          onChange={(end) => updateSlot(index, { end })}
        />
        <ActionCell
          actions={[
            {
              icon: 'mdi:trash-can-outline',
              title: 'Remove time slot',
              variant: 'danger',
              onClick: () =>
                updateField(
                  'slots',
                  form.slots.filter((_, i) => i !== index)
                ),
              disabled: !!busy || form.slots.length === 1,
            },
          ]}
        />
      </div>
      {slotErrors[index] && (
        <p className={localStyles.error}>{slotErrors[index]}</p>
      )}
      {!slotErrors[index] && slot.end < slot.start && (
        <p className={styles.pageDescription}>Ends on the next day.</p>
      )}
    </div>
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={hours ? 'Edit Monitoring Hour' : 'Create Monitoring Hour'}
      className={localStyles.form}
    >
      <div className={styles.formGrid}>
        <FormField label="Monitoring Hour Name" required>
          <Input
            type="text"
            value={form.name}
            onChange={(e) => updateField('name', e.target.value)}
            onBlur={() => setIsNameTouched(true)}
            error={isNameTouched && nameError}
            maxLength={100}
            placeholder="e.g. Office hours"
            disabled={!!busy}
          />
        </FormField>
        <FormField label="Description">
          <Input
            type="text"
            value={form.description}
            onChange={(e) => updateField('description', e.target.value)}
            maxLength={300}
            disabled={!!busy}
          />
        </FormField>
      </div>

      <FormField
        label="Time Slots"
        required
        helpText="India time. 23:59 is the end of the day."
      >
        <div className={localStyles.slots}>{form.slots.map(renderSlot)}</div>
        <Button
          variant="secondary"
          className={localStyles.addSlot}
          onClick={() => updateField('slots', [...form.slots, NEW_SLOT])}
          disabled={!!busy || form.slots.length >= MAX_SLOTS}
        >
          Add Time Slot
        </Button>
      </FormField>

      <FormField
        label="Devices"
        className={localStyles.devices}
        helpText="A device has one monitoring hour: a chosen device leaves its other one. A device without one is monitored 24 x 7."
      >
        <DevicePicker
          devices={devices}
          selectedIds={form.device_ids}
          onChange={(ids) => updateField('device_ids', ids)}
          hoursNames={hoursNames}
          disabled={!!busy}
        />
      </FormField>

      <div className={localStyles.buttons}>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="cyan"
          onClick={handleSave}
          disabled={!!busy || !hasChanges || !isValid}
        >
          {busy === 'save' ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Modal>
  );
};
