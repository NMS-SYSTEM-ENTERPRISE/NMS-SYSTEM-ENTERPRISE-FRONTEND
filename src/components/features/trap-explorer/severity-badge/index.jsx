import { getTrapSeverity } from '@/utils/constants/trap-explorer';
import styles from './styles.module.css';

export const SeverityBadge = ({ trap }) => {
  const { label, color } = getTrapSeverity(trap);
  return <span className={styles.badge} style={{ '--severity': color }}>{label}</span>;
};
