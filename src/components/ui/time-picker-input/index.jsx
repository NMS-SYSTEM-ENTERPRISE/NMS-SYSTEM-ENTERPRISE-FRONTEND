import { SelectComponent } from '@/components/ui/select';
import { formatHour } from '@/utils/time';
import styles from './styles.module.css';

const twoDigits = (number) => String(number).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, hour) => twoDigits(hour));
const MINUTES = Array.from({ length: 60 }, (_, minute) => ({ value: twoDigits(minute), label: twoDigits(minute) }));

/** A time of the day, '14:30', chosen in the time format of the user */
export const TimePickerInput = ({ value, onChange }) => {
  const [hour = '00', minute = '00'] = value ? value.split(':').map(twoDigits) : [];

  const select = (label, current, options, toValue) => (
    <SelectComponent
      className={styles.part}
      aria-label={label}
      value={current}
      onChange={(e) => onChange(toValue(e.target.value))}
      options={options}
      isClearable={false}
      compact
    />
  );

  return (
    <div className={styles.time}>
      {select('Hour', hour, HOURS.map((h) => ({ value: h, label: formatHour(h) })), (h) => `${h}:${minute}`)}
      <span aria-hidden>:</span>
      {select('Minute', minute, MINUTES, (m) => `${hour}:${m}`)}
    </div>
  );
};
