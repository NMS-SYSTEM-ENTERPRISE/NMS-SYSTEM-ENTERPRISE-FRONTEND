import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  resetDependencyApi,
  updateDependencyApi,
} from '@/networking/settings/dependency-mapper-apis';
import { useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import { findDevicesBehind, formatDevice, NMS_SERVER } from './dependencies';
import localStyles from './styles.module.css';

const SERVER_ID = 'server'; // the server has no device id here

/** Window to set by hand what a device depends on */
export const ParentForm = ({ device, devices, onSaved, onClose }) => {
  const isKnown = device.is_connected || device.is_manual;
  const savedId = isKnown ? (device.parent_id ?? SERVER_ID) : null;
  const [parentId, setParentId] = useState(savedId);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  // Not itself, and not a device behind it: that would be a circle
  const excludedIds = new Set([
    device.id,
    ...findDevicesBehind(devices, device.id).map(({ id }) => id),
  ]);
  const options = [
    { value: SERVER_ID, label: NMS_SERVER },
    ...devices
      .filter(({ id }) => !excludedIds.has(id))
      .map((item) => ({ value: item.id, label: formatDevice(item) })),
  ];

  const send = async (name, request) => {
    const answer = await run(name, request);
    if (!answer) return;
    showSuccess(answer.message);
    onSaved();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Dependency of ${device.name}`}
      className={localStyles.form}
    >
      <FormField label="Depends on" required>
        <SelectComponent
          value={parentId}
          onChange={(e) => setParentId(e.target.value)}
          options={options}
          placeholder="Search a device"
          isClearable={false}
          isDisabled={!!busy}
        />
      </FormField>
      <p className={styles.pageDescription}>
        When that device is down, the NMS cannot reach {device.name} either. A
        dependency set by hand stays until you change it, also when the topology
        scan finds another path.
      </p>
      <div className={localStyles.buttons}>
        {device.is_manual && (
          <Button
            variant="secondary"
            onClick={() => send('reset', () => resetDependencyApi(device.id))}
            disabled={!!busy}
          >
            Use the topology scan
          </Button>
        )}
        <Button variant="secondary" onClick={onClose} disabled={!!busy}>
          Cancel
        </Button>
        <Button
          variant="cyan"
          onClick={() =>
            send('save', () =>
              updateDependencyApi(
                device.id,
                parentId === SERVER_ID ? null : Number(parentId)
              )
            )
          }
          disabled={
            !!busy ||
            parentId === null ||
            (device.is_manual && String(parentId) === String(savedId))
          }
        >
          {busy === 'save' ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Modal>
  );
};
