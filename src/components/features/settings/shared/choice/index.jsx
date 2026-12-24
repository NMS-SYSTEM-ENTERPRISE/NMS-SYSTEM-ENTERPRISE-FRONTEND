import styles from '@/screens/settings/shared-settings-styles.module.css';

/** One of a few options, as a row of buttons */
export const Choice = ({ options, value, onChange }) => (
  <div className={styles.buttonGroup}>
    {options.map((option) => (
      <button
        key={option}
        type="button"
        className={`${styles.modeBtn} ${value === option ? styles.modeBtnActive : ''}`}
        onClick={() => onChange(option)}
      >
        {option}
      </button>
    ))}
  </div>
);
