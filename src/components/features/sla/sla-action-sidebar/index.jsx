'use client';

import { Button } from '@/components/ui/button';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import { SelectComponent } from '@/components/ui/select';
import { TimePickerInput } from '@/components/ui/time-picker-input';
import { useSla } from '@/hooks/sla';
import { STATUS_OPTIONS, buildOptions, groupsOf } from '@/utils/constants/service-level';
import { CUSTOM_PERIOD, PERIOD_OPTIONS } from '@/utils/constants/sla';
import { dayKey, dayStart } from '@/utils/time';
import { Icon } from '@iconify/react';
import { useState } from 'react';
import styles from './styles.module.css';

const FilterField = ({ label, children }) => (
  <div className={styles.filterGroup}>
    <label className={styles.filterLabel}>{label}</label>
    {children}
  </div>
);

/** Mounted when the panel opens: it starts with the filters in use, and changes them on Apply only. */
const FilterPanel = ({ onClose }) => {
  const { options, query, setFilters, resetFilters } = useSla();
  const [draft, setDraft] = useState(query.filters);

  const setValue = (key) => (value) => setDraft((prev) => ({ ...prev, [key]: value }));
  const handleChange = (key) => (e) => setValue(key)(e.target.value);
  const isCustom = draft.quick_select === CUSTOM_PERIOD;
  const isPeriodValid =
    !isCustom ||
    (draft.start_date &&
      new Date(dayStart(draft.start_date, draft.start_time)) < new Date() &&
      `${draft.start_date} ${draft.start_time}` < `${draft.end_date || draft.start_date} ${draft.end_time}`);
  const today = dayKey(Date.now());
  const typeOptions = buildOptions('All device types', options.types.map(({ name }) => name));
  const groupOptions = buildOptions('All groups', groupsOf(options.types, draft.device_type));

  return (
    <>
      <div className={styles.overlay} onClick={onClose} role="presentation" />

      <aside className={styles.sidebar}>
        <div className={styles.header}>
          <h2 className={styles.title}>
            <Icon icon="ph:funnel-bold" />
            SLA Filters
          </h2>
          <Button variant="ghost" size="icon" className={styles.closeBtn} onClick={onClose} aria-label="Close sidebar">
            <Icon icon="ph:x-bold" />
          </Button>
        </div>

        <div className={styles.content}>
          <div className={styles.filtersSection}>
            <FilterField label="Period">
              <SelectComponent
                value={draft.quick_select}
                onChange={handleChange('quick_select')}
                options={PERIOD_OPTIONS}
                isClearable={false}
              />
            </FilterField>

            {isCustom && (
              <>
                <FilterField label="Start">
                  <div className={styles.rangeGroup}>
                    <DatePickerInput
                      value={draft.start_date}
                      onChange={setValue('start_date')}
                      isClearable={false}
                      maxDay={today}
                    />
                    <TimePickerInput value={draft.start_time} onChange={setValue('start_time')} />
                  </div>
                </FilterField>
                <FilterField label="End">
                  <div className={styles.rangeGroup}>
                    <DatePickerInput
                      value={draft.end_date}
                      onChange={setValue('end_date')}
                      isClearable={false}
                      maxDay={today}
                    />
                    <TimePickerInput value={draft.end_time} onChange={setValue('end_time')} />
                  </div>
                </FilterField>
              </>
            )}

            <FilterField label="Device Type">
              <SelectComponent
                value={draft.device_type}
                onChange={(e) => setDraft((prev) => ({ ...prev, device_type: e.target.value, device_group: '' }))}
                options={typeOptions}
                placeholder={typeOptions[0].label}
              />
            </FilterField>

            <FilterField label="Device Group">
              <SelectComponent
                value={draft.device_group}
                onChange={handleChange('device_group')}
                options={groupOptions}
                placeholder={groupOptions[0].label}
              />
            </FilterField>

            <FilterField label="Status">
              <SelectComponent
                value={draft.status}
                onChange={handleChange('status')}
                options={STATUS_OPTIONS}
                placeholder={STATUS_OPTIONS[0].label}
              />
            </FilterField>
          </div>
        </div>

        <div className={styles.footer}>
          <Button
            variant="ghost"
            className={styles.resetBtn}
            onClick={() => {
              resetFilters();
              onClose();
            }}
          >
            <Icon icon="ph:arrow-counter-clockwise-bold" />
            Reset All
          </Button>
          <Button
            variant="cyan"
            className={styles.applyBtn}
            disabled={!isPeriodValid}
            onClick={() => {
              setFilters(draft);
              onClose();
            }}
          >
            <Icon icon="ph:check-bold" />
            Apply
          </Button>
        </div>
      </aside>
    </>
  );
};

export const SlaActionSidebar = () => {
  const { showActionSidebar, setShowActionSidebar } = useSla();
  return showActionSidebar ? <FilterPanel onClose={() => setShowActionSidebar(false)} /> : null;
};
