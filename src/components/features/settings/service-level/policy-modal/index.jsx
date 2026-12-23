'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { savePolicy } from '@/networking/network-monitoring/network-monitoring-apis';
import { errorText } from '../error-text';
import { SCOPES, choicesOf, scopeOf } from '../scope';
import styles from '../styles.module.css';

// Limits as in the API
const VALUES = [
  { key: 'availability_target', label: 'Availability target (%)', help: 'SLO and SLA. Empty: the general target', min: 0, max: 100 },
  { key: 'performance_target', label: 'Performance target (%)', help: 'SLO. Empty: the general target', min: 0, max: 100 },
  { key: 'resolution_hours', label: 'Longest outage allowed (hours)', help: 'SLA: a longer outage is Breached. Empty: no limit', min: 1, max: 720, whole: true },
];

const problemOf = (value, { min, max, whole }) => {
  if (value.trim() === '') return '';
  const number = Number(value);
  const isValid = number >= min && number <= max && (!whole || Number.isInteger(number));
  return isValid ? '' : `A ${whole ? 'whole ' : ''}number from ${min} to ${max}`;
};

export const PolicyModal = ({ policy, options, onClose, onSaved }) => {
  const [scope, setScope] = useState(scopeOf(policy));
  const [names, setNames] = useState(policy[scopeOf(policy)] || []);
  const [values, setValues] = useState(
    Object.fromEntries(VALUES.map(({ key }) => [key, String(policy[key] ?? '')]))
  );
  const [description, setDescription] = useState(policy.description || '');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const canSave =
    names.length > 0 &&
    VALUES.some(({ key }) => values[key].trim() !== '') &&
    VALUES.every((field) => !problemOf(values[field.key], field)) &&
    !isSaving;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canSave) return;
    setIsSaving(true);
    setErrorMessage('');
    try {
      await savePolicy({
        id: policy.id,
        [scope]: names,
        ...Object.fromEntries(VALUES.map(({ key }) => [key, values[key].trim() === '' ? null : Number(values[key])])),
        description: description.trim() || null,
      });
      onSaved();
    } catch (error) {
      setErrorMessage(`Not saved. ${errorText(error)}`);
      setIsSaving(false);
    }
  };

  const scopeLabel = SCOPES.find(({ value }) => value === scope).label;

  return (
    <Modal isOpen onClose={onClose} title={policy.id ? 'Edit Policy' : 'Add Policy'}>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <FormField label="Applies to" required>
          <SelectComponent
            options={SCOPES}
            value={scope}
            onChange={(event) => {
              setScope(event.target.value);
              setNames([]);
            }}
            isClearable={false}
          />
        </FormField>
        <FormField label={scopeLabel} required>
          <SelectComponent
            key={scope}
            isMulti
            options={choicesOf(scope, options, names)}
            value={names}
            onChange={(event) => setNames(event.target.value)}
            placeholder={`Select ${scopeLabel.toLowerCase()}`}
          />
        </FormField>
        {VALUES.map((field) => (
          <FormField key={field.key} label={field.label} helpText={field.help}>
            <Input
              type="number"
              min={field.min}
              max={field.max}
              step={field.whole ? 1 : 'any'}
              aria-label={field.label}
              value={values[field.key]}
              onChange={(event) => setValues((prev) => ({ ...prev, [field.key]: event.target.value }))}
              error={problemOf(values[field.key], field)}
            />
          </FormField>
        ))}
        <FormField label="Description">
          <Input aria-label="Description" value={description} onChange={(event) => setDescription(event.target.value)} />
        </FormField>

        {errorMessage && <p className={styles.error}>{errorMessage}</p>}

        <div className={styles.footer}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" variant="cyan" disabled={!canSave}>
            {isSaving ? 'Saving...' : 'Save Policy'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
