'use client';

import { Button } from '@/components/ui/button';
import { SelectComponent } from '@/components/ui/select';
import { Icon } from '@iconify/react';
import { useState, useEffect } from 'react';
import { useAlerts } from '@/hooks/alerts';
import styles from './styles.module.css';
import { ALERT_SEVERITY_TABS, ALERT_STATUS_OPTIONS } from '@/utils/constants/alerts';

const SEVERITY_FILTER_OPTIONS = ALERT_SEVERITY_TABS.filter((tab) => tab.id).map((tab) => ({ value: tab.id, label: tab.label }));
const NO_FILTERS = { search: '', severity: null, status: 'active' };

export const AlertsActionSidebar = () => {
  const { isFlap, setView, showFilterSidebar, setShowFilterSidebar, filters, setFilters } = useAlerts();
  const [draft, setDraft] = useState(filters);
  const change = (changes) => setDraft((old) => ({ ...old, ...changes }));

  useEffect(() => {
    setDraft(filters);
  }, [filters, showFilterSidebar]);

  const handleApplyFilters = () => {
    setFilters(draft);
    setView('list'); // the overview always shows the whole tab
    setShowFilterSidebar(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') handleApplyFilters();
  };

  const handleResetFilters = () => setFilters(NO_FILTERS);

  if (!showFilterSidebar) return null;

  return (
    <>
      <div className={styles.overlay} onClick={() => setShowFilterSidebar(false)} role="presentation" />

      <aside className={styles.sidebar}>
        {/* ── Header ── */}
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <div className={styles.headerIconWrap}>
              <Icon icon="mdi:filter-variant" width={18} />
            </div>
            <h2 className={styles.title}>Alert Filters</h2>
          </div>
          <button className={styles.closeBtn} onClick={() => setShowFilterSidebar(false)} aria-label="Close">
            <Icon icon="mdi:close" width={20} />
          </button>
        </div>

        {/* ── Content ── */}
        <div className={styles.content}>
          {/* Search */}
          <div className={styles.searchSection}>
            <div className={styles.searchBar}>
              <Icon icon="mdi:magnify" className={styles.searchLeadIcon} width={16} />
              <input
                type="text"
                className={styles.searchInput}
                placeholder="Search by device, alert or port..."
                value={draft.search}
                onChange={(e) => change({ search: e.target.value })}
                onKeyDown={handleKeyDown}
              />
              {draft.search && (
                <button
                  className={styles.searchClear}
                  onClick={() => change({ search: '' })}
                  aria-label="Clear search"
                >
                  <Icon icon="mdi:close-circle" width={14} />
                </button>
              )}
            </div>
          </div>

          {/* Filters */}
          {!isFlap && (
            <div className={styles.filtersSection}>
              <div className={styles.filtersSectionHeader}>
                <Icon icon="mdi:tune-variant" width={16} className={styles.filtersTitleIcon} />
                <span className={styles.sectionTitle}>Filter Options</span>
              </div>

              <div className={styles.filterGrid}>
                <div className={styles.filterGroup}>
                  <label className={styles.filterLabel}>Status</label>
                  <SelectComponent
                    value={draft.status}
                    onChange={(e) => change({ status: e.target.value || 'active' })}
                    options={ALERT_STATUS_OPTIONS}
                    isClearable={false}
                  />
                </div>
                {draft.status === 'active' && (
                  <div className={styles.filterGroup}>
                    <label className={styles.filterLabel}>Severity</label>
                    <SelectComponent
                      value={draft.severity}
                      onChange={(e) => change({ severity: e.target.value || null })}
                      options={SEVERITY_FILTER_OPTIONS}
                      placeholder="Any severity"
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ── Footer ── */}
        <div className={styles.footer}>
          <button className={styles.resetBtn} onClick={handleResetFilters}>
            <Icon icon="mdi:refresh" width={16} />
            Reset
          </button>
          <button className={styles.applyBtn} onClick={handleApplyFilters}>
            <Icon icon="mdi:check" width={16} />
            Apply Filters
          </button>
        </div>
      </aside>
    </>
  );
};
