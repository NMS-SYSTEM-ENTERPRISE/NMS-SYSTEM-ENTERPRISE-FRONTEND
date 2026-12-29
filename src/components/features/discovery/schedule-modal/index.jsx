import { Button } from '@/components/ui/button';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import { Input } from '@/components/ui/input';
import { SelectComponent } from '@/components/ui/select';
import { TimePickerInput } from '@/components/ui/time-picker-input';
import { Icon } from '@iconify/react';
import { useState } from 'react';
import styles from './styles.module.css';
import { useModalClose } from '@/hooks/useModalClose';
import { isWaitingToStart } from '@/utils/constants/settings/discovery/profile/details';
import { dayKey, formatDay, formatDayTime, formatTimeOfDay } from '@/utils/time';

const FREQUENCIES = ['hourly', 'daily', 'weekly', 'monthly'];

// An interval in minutes: offered only to a profile that already has one, see getSavedFrequency
const CUSTOM = 'custom';

/** '' without a repeating schedule. Intervals that are not whole hours can only be kept in minutes */
const getSavedFrequency = (profile) => {
  const type = (profile?.schedule_type || '').toLowerCase();
  if (['custom', 'periodic'].includes(type) || (type === 'hourly' && profile.schedule_interval % 60)) return CUSTOM;
  return FREQUENCIES.includes(type) ? type : '';
};

const isNumberBetween = (value, lowest, highest) =>
  /^\d+$/.test(value) && Number(value) >= lowest && Number(value) <= highest;

const describeInterval = (count, unit) => (Number(count) === 1 ? `Runs every ${unit}` : `Runs every ${count} ${unit}s`);

export const ScheduleModal = ({ profile, profileName, onClose, onSave }) => {
  // Start from the profile's saved schedule when it has a recurring one
  const savedFrequency = getSavedFrequency(profile);
  const hasSavedSchedule = Boolean(savedFrequency);
  const frequencies = savedFrequency === CUSTOM ? [...FREQUENCIES, CUSTOM] : FREQUENCIES;
  const [scheduleData, setScheduleData] = useState({
    enabled: hasSavedSchedule || !profile,
    frequency: hasSavedSchedule ? savedFrequency : 'daily',
    time: profile?.schedule_time || '02:00',
    dayOfWeek: String(profile?.schedule_day_of_week ?? '1'),
    dayOfMonth: String(profile?.schedule_day_of_month ?? '1'),
    interval:
      savedFrequency === 'hourly'
        ? String((profile.schedule_interval || 60) / 60)
        : '6',
    minutes: savedFrequency === CUSTOM ? String(profile.schedule_interval || '') : '',
    startDate: hasSavedSchedule && profile?.start_date ? dayKey(profile.start_date) : dayKey(Date.now()),
    endDate: hasSavedSchedule && profile?.end_date ? dayKey(profile.end_date) : '',
    runImmediately: false,
  });
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const overlayProps = useModalClose(true, isSaving ? undefined : onClose);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    if (scheduleData.enabled) {
      if (scheduleData.frequency === 'hourly' && !isNumberBetween(scheduleData.interval, 1, 23)) {
        setError('Run Every must be between 1 and 23 hours.');
        return;
      }
      if (scheduleData.frequency === CUSTOM && !isNumberBetween(scheduleData.minutes, 1, 525600)) {
        setError('Run Every must be a number of minutes, 1 or more.');
        return;
      }
      if (scheduleData.frequency === 'monthly' && !isNumberBetween(scheduleData.dayOfMonth, 1, 31)) {
        setError('Day of Month must be between 1 and 31.');
        return;
      }
      if (scheduleData.endDate && scheduleData.startDate && scheduleData.endDate < scheduleData.startDate) {
        setError('End Date must be on or after Start Date.');
        return;
      }
      if (scheduleData.endDate && scheduleData.endDate < dayKey(Date.now())) {
        setError('End Date has passed. Choose a later day or clear it.');
        return;
      }
    }
    setError('');
    setIsSaving(true);
    await onSave(scheduleData);
    setIsSaving(false);
  };

  return (
    <div className={styles.modalOverlay} {...overlayProps}>
      <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modal_header}>
          <div>
            <h2 className={styles.modal_title}>Schedule Discovery</h2>
            <p className={styles.modal_subtitle}>{profileName}</p>
          </div>
          <button type="button" className={styles.modal_close} onClick={onClose} disabled={isSaving}>
            <Icon icon="mdi:close" width={20} height={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className={styles.modal_body} noValidate>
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

          {profile?.status === 'Scheduled' && profile.next_run_at && !isWaitingToStart(profile) && (
            <p className={styles.summaryDates}>Next run as saved now: {formatDayTime(profile.next_run_at)}</p>
          )}

          {scheduleData.enabled && (
            <>
              <div className={styles.formGroup}>
                <label>Frequency *</label>
                <div className={styles.frequencyButtons}>
                  {frequencies.map((frequency) => (
                    <button
                      key={frequency}
                      type="button"
                      className={`${styles.freqButton} ${
                        scheduleData.frequency === frequency
                          ? styles.freqButton_active
                          : ''
                      }`}
                      onClick={() =>
                        setScheduleData({ ...scheduleData, frequency })
                      }
                    >
                      <Icon icon="mdi:clock-outline" width={16} height={16} />
                      {frequency.charAt(0).toUpperCase() + frequency.slice(1)}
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

              {scheduleData.frequency === CUSTOM && (
                <div className={styles.formGroup}>
                  <label>Run Every (minutes) *</label>
                  <Input
                    type="number"
                    min="1"
                    value={scheduleData.minutes}
                    onChange={(e) => setScheduleData({ ...scheduleData, minutes: e.target.value })}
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
                  <TimePickerInput
                    value={scheduleData.time}
                    onChange={(time) => setScheduleData({ ...scheduleData, time })}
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
                    isClearable={false}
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
                    describeInterval(scheduleData.interval, 'hour')}
                  {scheduleData.frequency === CUSTOM && describeInterval(scheduleData.minutes, 'minute')}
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

          {error && <p role="alert" style={{ color: 'var(--color-danger)' }}>{error}</p>}

          <div className={styles.modal_footer}>
            <Button type="button" onClick={onClose} variant="secondary" disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save Schedule'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
