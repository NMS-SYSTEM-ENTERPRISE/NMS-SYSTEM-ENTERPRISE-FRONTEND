import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  createCustomFieldApi,
  updateCustomFieldApi,
} from '@/networking/settings/monitor/custom-fields-apis';
import { useState } from 'react';
import styles from './styles.module.css';

/** Window to add or change a custom field; field: null for a new one */
export const FieldForm = ({ field, onSaved, onClose }) => {
  const [name, setName] = useState(field?.name || '');
  const [description, setDescription] = useState(field?.description || '');
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const fieldId = field?.id;
  const hasChanges =
    name.trim() !== (field?.name || '') ||
    description.trim() !== (field?.description || '');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = {
      name: name.trim(),
      description: description.trim() || null,
    };
    const answer = await run('save', () =>
      fieldId
        ? updateCustomFieldApi(fieldId, payload)
        : createCustomFieldApi(payload)
    );
    if (!answer) return;
    showSuccess(answer.message);
    onSaved();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={
        field ? 'Edit Custom Monitoring Field' : 'Create Custom Monitoring Field'
      }
      className={styles.form}
    >
      <form onSubmit={handleSubmit} className={styles.fields}>
        <FormField label="Field Name" required>
          <Input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={50}
            placeholder="e.g., Location, Environment"
            disabled={!!busy}
          />
        </FormField>
        <FormField label="Description">
          <Input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={300}
            placeholder="Enter field description"
            disabled={!!busy}
          />
        </FormField>
        <div className={styles.buttons}>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="cyan"
            disabled={!!busy || !name.trim() || !hasChanges}
          >
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
