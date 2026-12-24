import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import styles from './styles.module.css';

/** Asks before a change that affects everybody. children = what will happen */
export const ConfirmModal = ({ isOpen, title, confirmText, danger = false, onConfirm, onClose, children }) => (
  <Modal isOpen={isOpen} onClose={onClose} title={title}>
    <div className={styles.text}>{children}</div>
    <div className={styles.actions}>
      <Button variant="secondary" onClick={onClose}>
        Cancel
      </Button>
      <Button variant={danger ? 'danger' : 'cyan'} onClick={onConfirm}>
        {confirmText}
      </Button>
    </div>
  </Modal>
);
