import { Choice } from '@/components/features/settings/shared/choice';
import { ActionCell } from '@/components/ui/action-cell';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  createTagRuleApi,
  previewTagRuleApi,
  updateTagRuleApi,
} from '@/networking/settings/system/rule-based-tags/rule-based-tags-apis';
import {
  isValidTag,
  TAG_MAX_LENGTH,
  TAG_RULE_TEXT,
} from '@/utils/constants/device-tags';
import { useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import {
  FIELD_LABELS,
  findConditionError,
  getOperators,
  MATCH_LABELS,
} from './conditions';
import localStyles from './styles.module.css';

const MAX_CONDITIONS = 20;
const NEW_CONDITION = { field: 'type', operator: 'is', value: '' };

const toOptions = (labels) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

/** rule: null for a new one */
const mapRuleToForm = (rule) => ({
  name: rule?.name || '',
  description: rule?.description || '',
  tag: rule?.tag || '',
  match: rule?.match || 'all',
  conditions: rule?.conditions || [NEW_CONDITION],
  is_enabled: rule?.is_enabled ?? true,
});

const DevicePreview = ({ preview }) => {
  const { count, devices } = preview;
  if (!count)
    return (
      <p className={localStyles.preview}>No device matches at the moment.</p>
    );
  return (
    <div className={localStyles.preview}>
      <p>
        <strong>
          {count === 1 ? '1 device matches' : `${count} devices match`}
        </strong>
        {count > devices.length && `, the first ${devices.length}:`}
      </p>
      <ul>
        {devices.map((device) => (
          <li key={device.ip_address}>
            {device.name}
            {device.name !== device.ip_address && ` (${device.ip_address})`}
          </li>
        ))}
      </ul>
    </div>
  );
};

/** Window to add or change a rule. options: the values the devices have, per field */
export const RuleForm = ({ rule, options, onSaved, onClose }) => {
  const [form, setForm] = useState(() => mapRuleToForm(rule));
  const [touched, setTouched] = useState({});
  const [preview, setPreview] = useState(null); // of the conditions on the screen
  const { busy, run } = useRequest(); // busy: 'save' or 'preview'
  const { showSuccess } = useToast();

  const ruleId = rule?.id;
  const errors = {
    name: !form.name.trim() && 'The name is required',
    tag:
      (!form.tag.trim() && 'The tag is required') ||
      (!isValidTag(form.tag) && TAG_RULE_TEXT),
  };
  const conditionErrors = form.conditions.map(findConditionError);
  const areConditionsValid = !conditionErrors.some(Boolean);
  const isValid = !errors.name && !errors.tag && areConditionsValid;
  const hasChanges =
    JSON.stringify(form) !== JSON.stringify(mapRuleToForm(rule));

  const touch = (key) => setTouched((prev) => ({ ...prev, [key]: true }));
  const updateField = (key, value) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const updateConditions = (conditions) => {
    updateField('conditions', conditions);
    setPreview(null);
  };
  const updateCondition = (index, changes) =>
    updateConditions(
      form.conditions.map((condition, i) =>
        i === index ? { ...condition, ...changes } : condition
      )
    );
  const removeCondition = (index) => {
    updateConditions(form.conditions.filter((_, i) => i !== index));
    setTouched(({ name, tag }) => ({ name, tag }));
  };

  const ruleConditions = {
    match: form.match,
    conditions: form.conditions.map((condition) => ({
      ...condition,
      value: condition.value.trim(),
    })),
  };

  const handlePreview = async () => {
    const result = await run('preview', () =>
      previewTagRuleApi(ruleConditions)
    );
    if (result) setPreview(result);
  };

  const handleSave = async () => {
    const payload = {
      ...ruleConditions,
      name: form.name.trim(),
      description: form.description.trim() || null,
      tag: form.tag.trim(),
      is_enabled: form.is_enabled,
    };
    const saved = await run('save', () =>
      ruleId ? updateTagRuleApi(ruleId, payload) : createTagRuleApi(payload)
    );
    if (!saved) return;
    showSuccess(
      saved.is_enabled
        ? `Rule saved. Devices with the tag: ${saved.device_count}.`
        : 'Rule saved. It is off.'
    );
    onSaved();
  };

  const renderInput = (key, props = {}) => (
    <Input
      type="text"
      value={form[key]}
      onChange={(e) => updateField(key, e.target.value)}
      onBlur={() => touch(key)}
      error={touched[key] && errors[key]}
      disabled={!!busy}
      {...props}
    />
  );

  const renderValue = (condition, index) => {
    const { field, operator, value } = condition;
    const key = `value_${index}`;
    const error = touched[key] && conditionErrors[index];
    const known = options[field];
    // A whole value can be chosen; for a part of it a text is typed
    if (known && (operator === 'is' || operator === 'is_not')) {
      const values =
        !value || known.includes(value) ? known : [value, ...known];
      return (
        <SelectComponent
          options={values.map((item) => ({ value: item, label: item }))}
          value={value}
          onChange={(e) => updateCondition(index, { value: e.target.value })}
          onBlur={() => touch(key)}
          error={error}
          placeholder="Choose or type"
          isCreatable
          isClearable={false}
          isDisabled={!!busy}
          aria-label="Value"
        />
      );
    }
    return (
      <Input
        type="text"
        value={value}
        onChange={(e) => updateCondition(index, { value: e.target.value })}
        onBlur={() => touch(key)}
        error={error}
        maxLength={200}
        placeholder={
          operator === 'in_network' ? 'e.g. 192.168.10.0/24' : 'Value'
        }
        disabled={!!busy}
        aria-label="Value"
      />
    );
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={rule ? 'Edit Rule' : 'Add Rule'}
      className={localStyles.form}
    >
      <div className={styles.formGrid}>
        <FormField label="Name" required>
          {renderInput('name', {
            maxLength: 100,
            placeholder: 'e.g. Core switches',
          })}
        </FormField>
        <FormField label="Enabled">
          <ToggleSwitch
            checked={form.is_enabled}
            onChange={(value) => updateField('is_enabled', value)}
            disabled={!!busy}
            showInlineLabel
          />
        </FormField>
        <FormField label="Tag" required>
          {renderInput('tag', {
            maxLength: TAG_MAX_LENGTH,
            placeholder: 'e.g. critical-site or site:dharamshala',
          })}
        </FormField>
        <FormField label="Description">
          {renderInput('description', { maxLength: 300 })}
        </FormField>
      </div>

      <FormField label="A device gets the tag when it matches">
        <Choice
          options={Object.values(MATCH_LABELS)}
          value={MATCH_LABELS[form.match]}
          onChange={(label) => {
            updateField('match', label === MATCH_LABELS.all ? 'all' : 'any');
            setPreview(null);
          }}
          disabled={!!busy}
        />
      </FormField>

      <div className={localStyles.conditions}>
        {form.conditions.map((condition, index) => (
          <div key={index} className={localStyles.condition}>
            <SelectComponent
              options={toOptions(FIELD_LABELS)}
              value={condition.field}
              onChange={(e) =>
                updateCondition(index, {
                  ...NEW_CONDITION,
                  field: e.target.value,
                })
              }
              isClearable={false}
              isDisabled={!!busy}
              aria-label="Field"
            />
            <SelectComponent
              options={toOptions(getOperators(condition.field))}
              value={condition.operator}
              onChange={(e) =>
                updateCondition(index, { operator: e.target.value })
              }
              isClearable={false}
              isSearchable={false}
              isDisabled={!!busy}
              aria-label="Comparison"
            />
            {renderValue(condition, index)}
            <ActionCell
              actions={[
                {
                  icon: 'mdi:trash-can-outline',
                  title: 'Remove condition',
                  variant: 'danger',
                  onClick: () => removeCondition(index),
                  disabled: !!busy || form.conditions.length === 1,
                },
              ]}
            />
          </div>
        ))}
      </div>

      <div className={localStyles.conditionButtons}>
        <Button
          variant="secondary"
          onClick={() => updateConditions([...form.conditions, NEW_CONDITION])}
          disabled={!!busy || form.conditions.length >= MAX_CONDITIONS}
        >
          Add Condition
        </Button>
        <Button
          variant="secondary"
          onClick={handlePreview}
          disabled={!!busy || !areConditionsValid}
        >
          {busy === 'preview' ? 'Searching…' : 'Preview Devices'}
        </Button>
      </div>

      {preview && <DevicePreview preview={preview} />}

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
