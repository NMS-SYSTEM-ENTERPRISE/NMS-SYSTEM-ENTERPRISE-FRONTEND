import { Button } from '@/components/ui/button';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import { Input } from '@/components/ui/input';
import { SelectComponent } from '@/components/ui/select';
import { Icon } from '@iconify/react';
import { useState } from 'react';
import styles from './styles.module.css';
import { formatDay, formatTimeOfDay } from '@/utils/time';

// YYYY-MM-DD of a date in the browser's local zone
const toLocalDay = (value) => {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const FREQUENCIES = ['hourly', 'daily', 'weekly', 'monthly'];

export const ScheduleModal = ({ profile, profileName, onClose, onSave }) => {
  // Start from the profile's saved schedule when it has a recurring one
  const savedFreq = (profile?.schedule_type || '').toLowerCase();
  const hasSaved = FREQUENCIES.includes(savedFreq);
  const [scheduleData, setScheduleData] = useState({
    enabled: hasSaved || !profile,
    frequency: hasSaved ? savedFreq : 'daily',
    time: profile?.schedule_time || '02:00',
    dayOfWeek: String(profile?.schedule_day_of_week ?? '1'),
    dayOfMonth: String(profile?.schedule_day_of_month ?? '1'),
    interval:
      savedFreq === 'hourly' && profile?.schedule_interval
        ? String(Math.max(1, Math.round(profile.schedule_interval / 60)))
        : '6',
    startDate: hasSaved && profile?.start_date ? toLocalDay(profile.start_date) : toLocalDay(),
    endDate: hasSaved && profile?.end_date ? toLocalDay(profile.end_date) : '',
    runImmediately: false,
  });
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (scheduleData.enabled) {
      const hours = parseInt(scheduleData.interval, 10);
      const dom = parseInt(scheduleData.dayOfMonth, 10);
      if (scheduleData.frequency === 'hourly' && (Number.isNaN(hours) || hours < 1 || hours > 23)) {
        setError('Run Every must be between 1 and 23 hours.');
        return;
      }
      if (scheduleData.frequency === 'monthly' && (Number.isNaN(dom) || dom < 1 || dom > 31)) {
        setError('Day of Month must be between 1 and 31.');
        return;
      }
      if (scheduleData.endDate && scheduleData.startDate && scheduleData.endDate < scheduleData.startDate) {
        setError('End Date must be on or after Start Date.');
        return;
      }
    }
    setError('');
    onSave(scheduleData);
  };

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modal_header}>
          <div>
            <h2 className={styles.modal_title}>Schedule Discovery</h2>
            <p className={styles.modal_subtitle}>{profileName}</p>
          </div>
          <button className={styles.modal_close} onClick={onClose}>
            <Icon icon="mdi:close" width={20} height={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className={styles.modal_body}>
          <div className={styles.toggleGroup}>
            <label className={styles.toggleLabel}>
              <input
                type="checkbox"
                checked={scheduleData.enabled}
                onChange={(e) =>
                  setScheduleData({
                    ...scheduleData,
                    enabled: e.target.checked,
                  })
                }
              />
              <span>Enable Scheduling</span>
            </label>
          </div>

          {scheduleData.enabled && (
            <>
              <div className={styles.formGroup}>
                <label>Frequency *</label>
                <div className={styles.frequencyButtons}>
                  {['hourly', 'daily', 'weekly', 'monthly'].map((freq) => (
                    <button
                      key={freq}
                      type="button"
                      className={`${styles.freqButton} ${
                        scheduleData.frequency === freq
                          ? styles.freqButton_active
                          : ''
                      }`}
                      onClick={() =>
                        setScheduleData({ ...scheduleData, frequency: freq })
                      }
                    >
                      <Icon icon="mdi:clock-outline" width={16} height={16} />
                      {freq.charAt(0).toUpperCase() + freq.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              {scheduleData.frequency === 'hourly' && (
                <div className={styles.formGroup}>
                  <label>Run Every (hours) *</label>
                  <Input
                    type="number"
                    min="1"
                    max="23"
                    value={scheduleData.interval}
                    onChange={(e) =>
                      setScheduleData({
                        ...scheduleData,
                        interval: e.target.value,
                      })
                    }
                    required
                  />
                </div>
              )}

              {(scheduleData.frequency === 'daily' ||
                scheduleData.frequency === 'weekly' ||
                scheduleData.frequency === 'monthly') && (
                <div className={styles.formGroup}>
                  <label className={styles.fieldLabel}>
                    <Icon
                      icon="mdi:clock-time-four-outline"
                      width={14}
                      height={14}
                      className={styles.labelIcon}
                    />
                    Time *
                  </label>
                  <Input
                    type="time"
                    value={scheduleData.time}
                    onChange={(e) =>
                      setScheduleData({ ...scheduleData, time: e.target.value })
                    }
                    required
                  />
                </div>
              )}

              {scheduleData.frequency === 'weekly' && (
                <div className={styles.formGroup}>
                  <label>Day of Week *</label>
                  <SelectComponent
                    className={styles.select}
                    value={scheduleData.dayOfWeek}
                    onChange={(e) =>
                      setScheduleData({
                        ...scheduleData,
                        dayOfWeek: e.target.value,
                      })
                    }
                    options={[
                      { value: '0', label: 'Sunday' },
                      { value: '1', label: 'Monday' },
                      { value: '2', label: 'Tuesday' },
                      { value: '3', label: 'Wednesday' },
                      { value: '4', label: 'Thursday' },
                      { value: '5', label: 'Friday' },
                      { value: '6', label: 'Saturday' },
                    ]}
                    placeholder="Select day"
                  />
                </div>
              )}

              {scheduleData.frequency === 'monthly' && (
                <div className={styles.formGroup}>
                  <label>Day of Month *</label>
                  <Input
                    type="number"
                    min="1"
                    max="31"
                    value={scheduleData.dayOfMonth}
                    onChange={(e) =>
                      setScheduleData({
                        ...scheduleData,
                        dayOfMonth: e.target.value,
                      })
                    }
                    required
                  />
                </div>
              )}

              <div className={styles.formRow}>
                <div className={styles.formGroup}>
                  <label className={styles.fieldLabel}>
                    <Icon
                      icon="mdi:calendar"
                      width={14}
                      height={14}
                      className={styles.labelIcon}
                    />
                    Start Date *
                  </label>
                  <DatePickerInput
                    value={scheduleData.startDate}
                    onChange={(date) =>
                      setScheduleData({
                        ...scheduleData,
                        startDate: date,
                      })
                    }
                    required
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.fieldLabel}>
                    <Icon
                      icon="mdi:calendar"
                      width={14}
                      height={14}
                      className={styles.labelIcon}
                    />
                    End Date (optional)
                  </label>
                  <DatePickerInput
                    value={scheduleData.endDate}
                    onChange={(date) =>
                      setScheduleData({
                        ...scheduleData,
                        endDate: date,
                      })
                    }
                  />
                </div>
              </div>

              <div className={styles.summaryBox}>
                <h4>Schedule Summary</h4>
                <p>
                  {scheduleData.frequency === 'hourly' &&
                    `Runs every ${scheduleData.interval} hour(s)`}
                  {scheduleData.frequency === 'daily' &&
                    `Runs daily at ${formatTimeOfDay(scheduleData.time)}`}
                  {scheduleData.frequency === 'weekly' &&
                    `Runs weekly on ${
                      [
                        'Sunday',
                        'Monday',
                        'Tuesday',
                        'Wednesday',
                        'Thursday',
                        'Friday',
                        'Saturday',
                      ][parseInt(scheduleData.dayOfWeek)]
                    } at ${formatTimeOfDay(scheduleData.time)}`}
                  {scheduleData.frequency === 'monthly' &&
                    `Runs monthly on day ${scheduleData.dayOfMonth} at ${formatTimeOfDay(scheduleData.time)}` +
                      (parseInt(scheduleData.dayOfMonth, 10) > 28 ? ' (last day in shorter months)' : '')}
                </p>
                <p className={styles.summaryDates}>
                  Starting from {formatDay(scheduleData.startDate)}
                  {scheduleData.endDate && ` until ${formatDay(scheduleData.endDate)}`}
                </p>
              </div>

              <div className={styles.toggleGroup}>
                <label className={styles.toggleLabel}>
                  <input
                    type="checkbox"
                    checked={scheduleData.runImmediately}
                    onChange={(e) =>
                      setScheduleData({
                        ...scheduleData,
                        runImmediately: e.target.checked,
                      })
                    }
                  />
                  <span>Run immediately after saving</span>
                </label>
              </div>
            </>
          )}

          {!scheduleData.enabled && (
            <p className={styles.summaryDates}>
              Without a schedule the profile runs once. Use Re-Discover to run it again.
            </p>
          )}

          {error && <p style={{ color: 'var(--color-danger, #e5484d)' }}>{error}</p>}

          <div className={styles.modal_footer}>
            <Button type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Save Schedule</Button>
          </div>
        </form>
      </div>
    </div>
  );
};
