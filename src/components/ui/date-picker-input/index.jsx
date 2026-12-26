import { useRef } from 'react';
import { format, parseISO, isValid } from 'date-fns';
import { DayPicker } from 'react-day-picker';
import 'react-day-picker/style.css';
import { Icon } from '@iconify/react';
import { Popup } from '@/components/ui/popup';
import { Input } from '@/components/ui/input';
import styles from './styles.module.css';
import { dayKey, getDayFormat, formatDay } from '@/utils/time';

/**
 * value, maxDay: a day as '2026-12-24'
 * isClearable: a click on the selected day empties the box; otherwise the day stays
 * maxDay: the last day that can be chosen
 */
export const DatePickerInput = ({ value, onChange, required = false, isClearable = !required, maxDay }) => {
  const selectedDate = value ? (isValid(parseISO(value)) ? parseISO(value) : null) : null;

  const triggerRef = useRef(null);

  // The calendar opens and closes with a click on the box; these keys do the same
  const handleTriggerKeyDown = (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    triggerRef.current.click();
  };
  const handleCalendarKeyDown = (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    triggerRef.current.click();
    triggerRef.current.querySelector('input').focus();
  };

  const handleSelect = (date) => {
    if (date) {
      onChange(format(date, 'yyyy-MM-dd'));
    } else {
      onChange('');
    }
  };

  const trigger = (
    <div ref={triggerRef} className={styles.inputWrapper}>
      <Input
        type="text"
        value={selectedDate ? formatDay(value) : ''}
        placeholder={getDayFormat().toLowerCase()}
        readOnly
        onKeyDown={handleTriggerKeyDown}
        required={required}
        className={styles.dateInput}
      />
      <Icon icon="mdi:calendar" width={18} height={18} className={styles.calendarIcon} />
    </div>
  );

  const content = (
    <div className={styles.calendarWrapper} onKeyDown={handleCalendarKeyDown}>
      <DayPicker
        mode="single"
        selected={selectedDate}
        defaultMonth={selectedDate || undefined}
        required={!isClearable}
        today={parseISO(dayKey(Date.now()))}
        disabled={maxDay ? { after: parseISO(maxDay) } : undefined}
        autoFocus
        onSelect={handleSelect}
        showOutsideDays
      />
    </div>
  );

  return (
    <Popup
      trigger={trigger}
      content={content}
      placement="bottom-start"
      className={styles.popupContainer}
    />
  );
};
