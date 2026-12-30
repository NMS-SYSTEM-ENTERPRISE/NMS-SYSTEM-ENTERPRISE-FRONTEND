import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import localStyles from './styles.module.css';

export const formatInterval = (hours) =>
  hours === 1 ? 'Every hour' : `Every ${hours} hours`;

const INTERVALS = [1, 2, 4, 6, 12, 24].map((hours) => ({
  value: hours,
  label: formatInterval(hours),
}));

/** Window to change how often the switches are scanned */
export const ScheduleForm = ({ intervalHours, isSaving, onSave, onClose }) => {
  const [hours, setHours] = useState(intervalHours);

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Topology Scan Schedule"
      className={localStyles.form}
    >
      <FormField label="Scan the switches">
        <SelectComponent
          value={hours}
          onChange={(e) => setHours(Number(e.target.value))}
          options={INTERVALS}
          isSearchable={false}
          isClearable={false}
        />
      </FormField>
      <p className={styles.pageDescription}>
        A cable that both devices stop reporting leaves the map after three
        scans without it.
      </p>
      <div className={localStyles.buttons}>
        <Button variant="secondary" onClick={onClose} disabled={isSaving}>
          Cancel
        </Button>
        <Button
          variant="cyan"
          onClick={() => onSave(hours)}
          disabled={isSaving || hours === intervalHours}
        >
          {isSaving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Modal>
  );
};
