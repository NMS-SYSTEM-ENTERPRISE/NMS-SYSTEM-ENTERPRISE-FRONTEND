import { useEffect, useRef, useState } from 'react';
import { DayPicker } from 'react-day-picker';
import { format, parseISO, startOfMonth, subDays, subMonths, endOfMonth } from 'date-fns';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import 'react-day-picker/style.css';
import styles from './styles.module.css';
import { dayKey, dayStart, dayEnd, formatDay, formatTimeOfDay } from '@/utils/time';

const DAY_START = '00:00';
const DAY_END = '23:59';

const TIME_OPTIONS = Array.from({ length: 96 }, (_, i) =>
  `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`
);

const MODES = [
  { id: 'single', label: 'Single', icon: 'mdi:calendar-today' },
  { id: 'range', label: 'Range', icon: 'mdi:calendar-range' },
];

const QUICK_SELECTS = [
  { label: 'Today', getDays: (today) => [today, today] },
  { label: 'Yesterday', getDays: (today) => [subDays(today, 1), subDays(today, 1)] },
  { label: 'Last 7 Days', getDays: (today) => [subDays(today, 6), today] },
  { label: 'Last 30 Days', getDays: (today) => [subDays(today, 29), today] },
  { label: 'This Month', getDays: (today) => [startOfMonth(today), today] },
  { label: 'Last Month', getDays: (today) => [startOfMonth(subMonths(today, 1)), endOfMonth(subMonths(today, 1))] },
];

const toDayKey = (date) => format(date, 'yyyy-MM-dd');

/** The length of a range: '2 days', '1 day 8 hours' */
const formatLength = (from, startTime, to, endTime) => {
  const minutes = Math.round((new Date(dayEnd(to, endTime)) - new Date(dayStart(from, startTime))) / 60000);
  const units = [
    [Math.floor(minutes / 1440), 'day'],
    [Math.floor((minutes % 1440) / 60), 'hour'],
    [minutes % 60, 'minute'],
  ];
  return units.filter(([count]) => count).map(([count, unit]) => `${count} ${unit}${count === 1 ? '' : 's'}`).join(' ');
};

/** value and onApply: { from, to, startTime, endTime } as '2026-12-24' and '14:30'; null for no range */
export const MultiDateTimePicker = ({ value, onClose, onApply }) => {
  const [mode, setMode] = useState(value && value.from === value.to ? 'single' : 'range');
  const [days, setDays] = useState(
    value ? { from: parseISO(value.from), to: parseISO(value.to) } : { from: undefined, to: undefined }
  );
  const [startTime, setStartTime] = useState(value?.startTime || DAY_START);
  const [endTime, setEndTime] = useState(value?.endTime || DAY_END);

  const today = parseISO(dayKey(Date.now())); // the day at the NMS, not at the browser
  const [month, setMonth] = useState(days.to || today);
  const from = days.from && toDayKey(days.from);
  const to = days.from && toDayKey(days.to || days.from);
  const isEndBeforeStart = Boolean(from) && dayEnd(to, endTime) <= dayStart(from, startTime);
  const isStartInFuture = Boolean(from) && dayStart(from, startTime) >= new Date().toISOString();

  // The keyboard starts in the dialog and goes back to the button that opened it
  const dialogRef = useRef(null);
  useEffect(() => {
    const opener = document.activeElement;
    dialogRef.current.focus();
    return () => opener?.focus();
  }, []);

  useEffect(() => {
    const closeOnEscape = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  const handleModeChange = (id) => {
    setMode(id);
    if (id === 'single') setDays({ from: days.from, to: days.from });
  };

  // Whole days, and the calendar shows them
  const handleQuickSelect = ([first, last]) => {
    setMode(toDayKey(first) === toDayKey(last) ? 'single' : 'range');
    setDays({ from: first, to: last });
    setMonth(last);
    setStartTime(DAY_START);
    setEndTime(DAY_END);
  };

  // A click after a complete range starts a new one; the second click completes it
  const handleRangeSelect = (range, clickedDay) => {
    if (from !== to) setDays({ from: clickedDay, to: clickedDay });
    else setDays(range || { from: clickedDay, to: clickedDay }); // the same day twice: that day
  };

  const handleApply = () => {
    onApply(from ? { from, to, startTime, endTime } : null);
    onClose();
  };

  const handleReset = () => {
    setDays({ from: undefined, to: undefined });
    setStartTime(DAY_START);
    setEndTime(DAY_END);
  };

  const getSelectedText = () => {
    if (!from) return 'No dates selected';
    if (from === to) return formatDay(from);
    return `${formatDay(from)}, ${formatTimeOfDay(startTime)} - ${formatDay(to)}, ${formatTimeOfDay(endTime)}`;
  };

  const getSelectedTime = () => {
    if (isEndBeforeStart) return 'The end time must be after the start time';
    if (isStartInFuture) return 'The start time is in the future';
    if (from !== to) return `${formatLength(from, startTime, to, endTime)} without a break`;
    return `${formatTimeOfDay(startTime)} - ${formatTimeOfDay(endTime)}`;
  };

  const calendarProps = {
    numberOfMonths: 1,
    className: styles.calendar,
    showOutsideDays: true,
    month,
    onMonthChange: setMonth,
    today,
    disabled: { after: today },
  };

  return (
    <div
      ref={dialogRef}
      className={styles.multiDateTimePicker}
      role="dialog"
      aria-modal="true"
      aria-label="Select Date & Time"
      tabIndex={-1}
    >
      <div className={styles.header}>
        <div className={styles.headerTitle}>
          <Icon icon="mdi:calendar-clock" width={20} height={20} />
          <span>Select Date & Time</span>
        </div>
        <button type="button" className={styles.closeButton} onClick={onClose} aria-label="Close">
          <Icon icon="mdi:close" width={18} height={18} />
        </button>
      </div>

      <div className={styles.content}>
        <div className={styles.modeSelector}>
          {MODES.map(({ id, label, icon }) => (
            <button
              key={id}
              type="button"
              className={clsx(styles.modeButton, mode === id && styles.active)}
              onClick={() => handleModeChange(id)}
            >
              <Icon icon={icon} width={16} height={16} />
              {label}
            </button>
          ))}
        </div>

        <div className={styles.mainContent}>
          <div className={styles.quickSelectSidebar}>
            <div className={styles.sidebarTitle}>Quick Select</div>
            {QUICK_SELECTS.map(({ label, getDays }) => (
              <button
                key={label}
                type="button"
                className={styles.quickSelectButton}
                onClick={() => handleQuickSelect(getDays(today))}
              >
                <Icon icon="mdi:clock-fast" width={14} height={14} />
                {label}
              </button>
            ))}
          </div>

          <div className={styles.calendarWrapper}>
            {mode === 'range' ? (
              <DayPicker
                mode="range"
                selected={days}
                onSelect={handleRangeSelect}
                {...calendarProps}
              />
            ) : (
              <DayPicker
                mode="single"
                required
                selected={days.from}
                onSelect={(date) => setDays({ from: date, to: date })}
                {...calendarProps}
              />
            )}
          </div>
        </div>

        <div className={styles.timeSection}>
          <div className={styles.timeSectionTitle}>
            <Icon icon="mdi:clock-outline" width={16} height={16} />
            Time Range
          </div>
          <div className={styles.timeInputs}>
            <div className={styles.timeInput}>
              <label htmlFor="date-range-start">{from && from !== to ? `Start Time, ${formatDay(from)}` : 'Start Time'}</label>
              <select
                id="date-range-start"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className={styles.timeSelect}
              >
                {TIME_OPTIONS.map((time) => (
                  <option key={time} value={time}>
                    {formatTimeOfDay(time)}
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.timeSeparator}>
              <Icon icon="mdi:arrow-right" width={16} height={16} />
            </div>
            <div className={styles.timeInput}>
              <label htmlFor="date-range-end">{from && from !== to ? `End Time, ${formatDay(to)}` : 'End Time'}</label>
              <select
                id="date-range-end"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className={styles.timeSelect}
              >
                {[...TIME_OPTIONS, DAY_END].map((time) => (
                  <option key={time} value={time}>
                    {formatTimeOfDay(time)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className={styles.summary}>
          <div className={styles.summaryLabel}>Selected Date Range</div>
          <div className={styles.summaryValue}>{getSelectedText()}</div>
          <div className={styles.summaryTime}>
            <Icon icon="mdi:clock-outline" width={14} height={14} />
            {getSelectedTime()}
          </div>
        </div>
      </div>

      <div className={styles.footer}>
        <button type="button" className={styles.resetButton} onClick={handleReset}>
          <Icon icon="mdi:refresh" width={16} height={16} />
          Reset
        </button>
        <div className={styles.footerActions}>
          <button type="button" className={styles.cancelButton} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={styles.applyButton} onClick={handleApply} disabled={isEndBeforeStart || isStartInFuture}>
            <Icon icon="mdi:check" width={16} height={16} />
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};
