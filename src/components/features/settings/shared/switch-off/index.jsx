import { ConfirmModal } from '@/components/features/settings/shared/confirm-modal';
import { FormField } from '@/components/ui/form-field';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Icon } from '@iconify/react';
import styles from './styles.module.css';

const DEFAULT_EFFECT =
  'It is not checked any more, so you get no alert when it fails. An alert that is open now is closed.';

const Warning = ({ children }) => (
  <span className={styles.warning}>
    <Icon icon="mdi:alert" width={18} height={18} />
    <span>{children}</span>
  </span>
);

/** Asks before something is switched off. effect: what happens then */
export const SwitchOffModal = ({
  itemName,
  effect = DEFAULT_EFFECT,
  onConfirm,
  onClose,
}) => (
  <ConfirmModal
    isOpen
    title="Switch off?"
    confirmText="Switch Off"
    danger
    onConfirm={onConfirm}
    onClose={onClose}
  >
    <p>
      You are about to switch off <strong>{itemName}</strong>.
    </p>
    <p>
      <Warning>{effect}</Warning>
    </p>
    <p>Nothing is deleted. You can switch it on again at any time.</p>
  </ConfirmModal>
);

/** The Enabled switch of a form, with the same warning while it is off */
export const EnabledField = ({ effect = DEFAULT_EFFECT, ...switchProps }) => (
  <FormField
    label="Enabled"
    helpText={!switchProps.checked && <Warning>{effect}</Warning>}
  >
    <ToggleSwitch {...switchProps} showInlineLabel />
  </FormField>
);
