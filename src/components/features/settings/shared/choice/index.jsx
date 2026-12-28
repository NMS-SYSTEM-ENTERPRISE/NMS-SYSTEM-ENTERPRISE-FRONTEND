import styles from '@/screens/settings/shared-settings-styles.module.css';

/** One of a few options, as a row of buttons */
export const Choice = ({ options, value, onChange, disabled = false }) => (
  <div className={styles.buttonGroup}>
    {options.map((option) => (
      <button
        key={option}
        type="button"
        className={`${styles.modeBtn} ${value === option ? styles.modeBtnActive : ''}`}
        onClick={() => onChange(option)}
        disabled={disabled}
      >
        {option}
      </button>
    ))}
  </div>
);
