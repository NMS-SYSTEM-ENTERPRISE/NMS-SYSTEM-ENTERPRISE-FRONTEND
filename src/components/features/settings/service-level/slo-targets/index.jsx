'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/useToast';
import { getServiceTargets, saveServiceTargets } from '@/networking/network-monitoring/network-monitoring-apis';
import sharedStyles from '@/screens/settings/shared-settings-styles.module.css';
import { errorText } from '../error-text';
import styles from '../styles.module.css';

const FIELDS = [
  { key: 'availability_target', label: 'Availability target (%)', help: 'Part of the time a device must answer pings.' },
  { key: 'performance_target', label: 'Performance target (%)', help: 'Part of the time CPU and memory must be within the limits.' },
  { key: 'cpu_threshold', label: 'CPU limit (%)', help: 'Higher CPU use counts as bad time.' },
  { key: 'memory_threshold', label: 'Memory limit (%)', help: 'Higher memory use counts as bad time.' },
];

const formOf = (targets) => Object.fromEntries(FIELDS.map(({ key }) => [key, String(targets[key])]));

const problemOf = (value) => {
  const number = Number(value);
  return value.trim() === '' || !(number >= 0 && number <= 100) ? 'A number from 0 to 100' : '';
};

export const SloTargets = ({ canEdit }) => {
  const { showSuccess, showError } = useToast();
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const show = (targets) => {
    setSaved(targets);
    setForm(formOf(targets));
  };

  useEffect(() => {
    getServiceTargets().then(show).catch((error) => setLoadError(errorText(error)));
  }, []);

  const isChanged = form && FIELDS.some(({ key }) => Number(form[key]) !== saved[key] || form[key].trim() === '');
  const isValid = form && FIELDS.every(({ key }) => !problemOf(form[key]));

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!isChanged || !isValid) return;
    setIsSaving(true);
    try {
      show(await saveServiceTargets(Object.fromEntries(FIELDS.map(({ key }) => [key, Number(form[key])]))));
      showSuccess('Targets saved');
    } catch (error) {
      showError(`Not saved: ${errorText(error)}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form className={styles.section} onSubmit={handleSubmit} noValidate>
      <div>
        <h2 className={sharedStyles.pageTitle}>General Targets</h2>
        <p className={sharedStyles.pageDescription}>
          Used by the SLO and SLA screens for all devices without a policy below. A change also applies to the days
          already measured.
        </p>
      </div>

      {loadError && <p className={styles.error}>Could not load the targets: {loadError}</p>}

      {form && (
        <>
          <div className={styles.fields}>
            {FIELDS.map(({ key, label, help }) => (
              <FormField key={key} label={label} helpText={help}>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step="any"
                  aria-label={label}
                  value={form[key]}
                  onChange={(event) => setForm((prev) => ({ ...prev, [key]: event.target.value }))}
                  error={problemOf(form[key])}
                  disabled={!canEdit}
                />
              </FormField>
            ))}
          </div>
          <div className={styles.footer}>
            {!saved.updated_at && <span className={styles.note}>These are the default values.</span>}
            {canEdit && (
              <>
                <Button type="button" variant="secondary" onClick={() => show(saved)} disabled={!isChanged || isSaving}>
                  Undo
                </Button>
                <Button type="submit" variant="cyan" disabled={!isChanged || !isValid || isSaving}>
                  {isSaving ? 'Saving...' : 'Save Targets'}
                </Button>
              </>
            )}
          </div>
        </>
      )}
    </form>
  );
};
