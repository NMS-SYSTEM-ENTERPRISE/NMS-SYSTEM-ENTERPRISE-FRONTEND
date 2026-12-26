'use client';

import { SloTimelineView } from '@/components/features/slo/slo-timeline-view';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectComponent } from '@/components/ui/select';
import { useSlo } from '@/hooks/slo';
import { STATUS_OPTIONS, buildOptions, groupsOf } from '@/utils/constants/service-level';
import { SLO_TYPE_OPTIONS } from '@/utils/constants/slo';
import { Icon } from '@iconify/react';
import { useState } from 'react';
import styles from './styles.module.css';

export const SloActionSidebar = () => {
  const { showActionSidebar, setShowActionSidebar, types, search, setSearch, filters, setFilters, resetFilters } = useSlo();
  const [activeView, setActiveView] = useState('filters');

  if (!showActionSidebar) return null;

  const handleChange = (key) => (e) => setFilters({ ...filters, [key]: e.target.value });
  const typeOptions = buildOptions('All device types', types.map(({ name }) => name));
  const groupOptions = buildOptions('All groups', groupsOf(types, filters.deviceType));

  return (
    <>
      <div
        className={styles.overlay}
        onClick={() => setShowActionSidebar(false)}
        role="presentation"
      />

      <aside className={styles.sidebar}>
        <div className={styles.header}>
          <h2 className={styles.title}>
            <Icon icon="ph:gear-six-bold" />
            SLO Actions
          </h2>
          <Button
            variant="ghost"
            size="icon"
            className={styles.closeBtn}
            onClick={() => setShowActionSidebar(false)}
            aria-label="Close sidebar"
          >
            <Icon icon="ph:x-bold" />
          </Button>
        </div>

        <div className={styles.viewToggle}>
          <Button
            variant="ghost"
            className={`${styles.viewToggleBtn} ${activeView === 'filters' ? styles.viewToggleBtnActive : ''}`}
            onClick={() => setActiveView('filters')}
          >
            <Icon icon="ph:funnel-bold" />
            Filters
          </Button>
          <Button
            variant="ghost"
            className={`${styles.viewToggleBtn} ${activeView === 'timeline' ? styles.viewToggleBtnActive : ''}`}
            onClick={() => setActiveView('timeline')}
          >
            <Icon icon="ph:clock-bold" />
            Timeline
          </Button>
        </div>

        <div className={styles.content}>
          {activeView === 'filters' ? (
            <>
              <div className={styles.searchSection}>
                <Input
                  type="text"
                  placeholder="Search by SLO name..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  icon={<Icon icon="ph:magnifying-glass-bold" width={18} />}
                />
              </div>

              <div className={styles.filtersSection}>
                <h3 className={styles.sectionTitle}>Filter Settings</h3>

                <div className={styles.filterGroup}>
                  <label className={styles.filterLabel}>Device Type</label>
                  <SelectComponent
                    value={filters.deviceType}
                    onChange={(e) => setFilters({ ...filters, deviceType: e.target.value, deviceGroup: '' })}
                    options={typeOptions}
                    placeholder={typeOptions[0].label}
                  />
                </div>

                <div className={styles.filterGroup}>
                  <label className={styles.filterLabel}>Device Group</label>
                  <SelectComponent
                    value={filters.deviceGroup}
                    onChange={handleChange('deviceGroup')}
                    options={groupOptions}
                    placeholder={groupOptions[0].label}
                  />
                </div>

                <div className={styles.filterGroup}>
                  <label className={styles.filterLabel}>Status</label>
                  <SelectComponent
                    value={filters.status}
                    onChange={handleChange('status')}
                    options={STATUS_OPTIONS}
                    placeholder={STATUS_OPTIONS[0].label}
                  />
                </div>

                <div className={styles.filterGroup}>
                  <label className={styles.filterLabel}>Objective</label>
                  <SelectComponent
                    value={filters.sloType}
                    onChange={handleChange('sloType')}
                    options={SLO_TYPE_OPTIONS}
                    placeholder={SLO_TYPE_OPTIONS[0].label}
                  />
                </div>
              </div>
            </>
          ) : (
            <SloTimelineView />
          )}
        </div>

        {activeView === 'filters' && (
          <div className={styles.footer}>
            <Button
              variant="ghost"
              className={styles.resetBtn}
              onClick={resetFilters}
            >
              <Icon icon="ph:arrow-counter-clockwise-bold" />
              Reset All
            </Button>
            <Button
              variant="cyan"
              className={styles.applyBtn}
              onClick={() => setShowActionSidebar(false)}
            >
              <Icon icon="ph:check-bold" />
              Done
            </Button>
          </div>
        )}
      </aside>
    </>
  );
};
