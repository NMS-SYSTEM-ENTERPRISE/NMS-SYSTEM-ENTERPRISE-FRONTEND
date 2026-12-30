import { EnabledField } from '@/components/features/settings/shared/switch-off';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  previewLogParserApi,
  saveLogParserApi,
} from '@/networking/settings/log-setting-apis';
import { useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from '../../snmp-trap/styles.module.css';

const PREVIEW_DELAY = 400; // ms without a key press
const OFF_EFFECT = 'Log Management shows these messages as they were received.';

const getErrorText = (error) => {
  const detail = error?.detail;
  const text = Array.isArray(detail) ? detail[0]?.msg : detail;
  return (text || 'The pattern could not be tried').replace(/^Value error, /, '');
};

/** parser: null for a new one, without an id for a copy */
export const ParserForm = ({ parser, onSaved, onClose }) => {
  const [form, setForm] = useState({
    name: parser?.name || '',
    description: parser?.description || '',
    pattern: parser?.pattern || '',
    is_enabled: parser?.is_enabled ?? true,
  });
  const [preview, setPreview] = useState(null); // { data } or { error } of the pattern in the form
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  useEffect(() => {
    setPreview(null);
    if (!form.pattern) return undefined;
    let isCurrent = true;
    const timer = setTimeout(
      () =>
        previewLogParserApi(form.pattern)
          .then(({ data }) => isCurrent && setPreview({ data }))
          .catch((error) => isCurrent && setPreview({ error: getErrorText(error) })),
      PREVIEW_DELAY
    );
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [form.pattern]);

  const updateField = (key) => (e) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSave = async () => {
    const answer = await run('save', () =>
      saveLogParserApi(parser?.id, { ...form, name: form.name.trim() })
    );
    if (!answer) return;
    showSuccess(answer.message);
    onSaved();
  };

  const renderPreview = ({ checked_count, matched_count, examples }) => (
    <>
      <p className={`${styles.pageDescription} ${localStyles.note}`}>
        {checked_count
          ? `It fits ${matched_count} of the newest ${checked_count} messages.`
          : 'No messages are stored yet to try it on.'}
        {!matched_count && !!checked_count && ' Some messages, to compare:'}
      </p>
      {examples.map(({ source_ip, message, text, event_id }, index) => (
        <p key={index} className={`${styles.pageDescription} ${localStyles.oid}`}>
          {source_ip}: {message}
          {text && (
            <>
              <br />
              <strong>
                → {text}
                {event_id !== null && ` (event ${event_id})`}
              </strong>
            </>
          )}
        </p>
      ))}
    </>
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={parser?.id ? 'Edit Log Parser' : 'Create Log Parser'}
      className={localStyles.form}
    >
      <div className={styles.formGrid}>
        <FormField label="Name" required>
          <Input
            type="text"
            value={form.name}
            onChange={updateField('name')}
            maxLength={100}
            placeholder="e.g. Cisco IOS message"
            disabled={!!busy}
          />
        </FormField>
        <EnabledField
          effect={OFF_EFFECT}
          checked={form.is_enabled}
          onChange={(is_enabled) => setForm((prev) => ({ ...prev, is_enabled }))}
          disabled={!!busy}
        />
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
            label="Pattern"
            required
            helpText="Copy a message and replace the parts that change: {text} = what is shown, {event_id} = the event number, {skip} = anything else."
          >
            <Input
              type="text"
              value={form.pattern}
              onChange={updateField('pattern')}
              error={preview?.error}
              maxLength={500}
              placeholder="e.g. {skip}%{skip}: {text}"
              disabled={!!busy}
            />
          </FormField>
        </div>
      </div>
      {preview?.data && renderPreview(preview.data)}
      <div className={localStyles.buttons}>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="cyan"
          onClick={handleSave}
          disabled={!!busy || !form.name.trim() || !preview?.data}
        >
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Modal>
  );
};
