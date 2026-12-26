import { SelectComponent } from '@/components/ui/select';
import { formatHour } from '@/utils/time';
import styles from './styles.module.css';

const padTwoDigits = (number) => String(number).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, hour) => padTwoDigits(hour));
const MINUTES = Array.from({ length: 60 }, (_, minute) => ({ value: padTwoDigits(minute), label: padTwoDigits(minute) }));

/** Typing '2 PM', '14' or '9' finds the options that start with it */
const matchesOption = ({ label, value }, typed) =>
  [label, value, String(Number(value))].some((text) => text.toLowerCase().startsWith(typed.trim().toLowerCase()));

/** A time of the day, '14:30', chosen in the time format of the user */
export const TimePickerInput = ({ value, onChange }) => {
  const [hour = '00', minute = '00'] = value ? value.split(':').map(padTwoDigits) : [];

  const renderSelect = (label, current, options, toValue) => (
    <SelectComponent
      className={styles.part}
      aria-label={label}
      value={current}
      onChange={(e) => onChange(toValue(e.target.value))}
      options={options}
      filterOption={matchesOption}
      isClearable={false}
      compact
    />
  );

  return (
    <div className={styles.time}>
      {renderSelect('Hour', hour, HOURS.map((h) => ({ value: h, label: formatHour(h) })), (h) => `${h}:${minute}`)}
      <span aria-hidden>:</span>
      {renderSelect('Minute', minute, MINUTES, (m) => `${hour}:${m}`)}
    </div>
  );
};
