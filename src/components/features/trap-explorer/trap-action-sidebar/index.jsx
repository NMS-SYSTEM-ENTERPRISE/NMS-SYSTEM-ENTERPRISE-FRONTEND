'use client';

import { TrapLiveStream } from '@/components/features/trap-explorer/trap-live-stream';
import { Button } from '@/components/ui/button';
import { SelectComponent } from '@/components/ui/select';
import { Icon } from '@iconify/react';
import { useState } from 'react';
import { useTrapExplorer } from '@/hooks/trap-explorer';
import {
  ACKNOWLEDGED_FILTER_OPTIONS,
  DEFAULT_TRAP_FILTERS,
  SEVERITY_FILTER_OPTIONS,
} from '@/utils/constants/trap-explorer';
import styles from './styles.module.css';

/** The choices are kept here until "Apply Filters" (or Enter in the search box). */
const ActionPanel = ({ onClose }) => {
  const { searchQuery, changeSearch, filters, changeFilters, resetFilters, trapList } = useTrapExplorer();
  const [activeView, setActiveView] = useState('filters');
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [draft, setDraft] = useState(filters);
  const change = (key) => (e) => setDraft((current) => ({ ...current, [key]: e.target.value || '' }));

  // The chosen trap stays in the list, also when the period has none
  const names = new Set([...(trapList.summary?.names || []), ...(draft.trapName ? [draft.trapName] : [])]);
  const trapNameOptions = [
    { value: '', label: 'All' },
    ...[...names].map((name) => ({ value: name, label: name })),
  ];

  const handleApply = () => {
    changeFilters(draft);
    changeSearch(localSearch);
    onClose();
  };
  const handleReset = () => {
    resetFilters();
    setDraft(DEFAULT_TRAP_FILTERS);
    setLocalSearch('');
  };
  const handleSearch = () => changeSearch(localSearch);
  const handleKeyDown = (e) => {
    if (e.key === 'Enter') handleSearch();
  };

  return (
    <>
      <div className={styles.overlay} onClick={onClose} role="presentation" />

      <aside className={styles.sidebar}>
        {/* ── Header ── */}
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <div className={styles.headerIconWrap}>
              <Icon icon="mdi:alert-octagon" width={18} />
            </div>
            <h2 className={styles.title}>Trap Explorer Actions</h2>
          </div>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Close">
            <Icon icon="mdi:close" width={20} />
          </button>
        </div>

        {/* ── Tab Toggle ── */}
        <div className={styles.viewToggle}>
          <button
            className={`${styles.viewToggleBtn} ${activeView === 'filters' ? styles.viewToggleBtnActive : ''}`}
            onClick={() => setActiveView('filters')}
          >
            <Icon icon="mdi:filter-variant" width={16} />
            Filters
          </button>
          <button
            className={`${styles.viewToggleBtn} ${activeView === 'live' ? styles.viewToggleBtnActive : ''}`}
            onClick={() => setActiveView('live')}
          >
            <Icon icon="mdi:access-point" width={16} />
            Live Viewer
          </button>
        </div>

        {/* ── Content ── */}
        <div className={styles.content}>
          {activeView === 'filters' ? (
            <>
              {/* Search */}
              <div className={styles.searchSection}>
                <div className={styles.searchBar}>
                  <Icon icon="mdi:magnify" className={styles.searchLeadIcon} width={16} />
                  <input
                    type="text"
                    className={styles.searchInput}
                    placeholder="Search name, OID, device, message…"
                    value={localSearch}
                    onChange={(e) => setLocalSearch(e.target.value)}
                    onKeyDown={handleKeyDown}
                  />
                  {localSearch && (
                    <button
                      className={styles.searchClear}
                      onClick={() => { setLocalSearch(''); changeSearch(''); }}
                      aria-label="Clear search"
                    >
                      <Icon icon="mdi:close-circle" width={14} />
                    </button>
                  )}
                  <button className={styles.searchSubmitBtn} onClick={handleSearch} aria-label="Search">
                    Search
                  </button>
                </div>
              </div>

              {/* Filters */}
              <div className={styles.filtersSection}>
                <div className={styles.filtersSectionHeader}>
                  <Icon icon="mdi:tune-variant" width={16} className={styles.filtersTitleIcon} />
                  <span className={styles.sectionTitle}>Filter Options</span>
                </div>

                <div className={styles.filterGrid}>
                  <div className={styles.filterGroup}>
                    <label className={styles.filterLabel}>Trap</label>
                    <SelectComponent
                      value={draft.trapName}
                      onChange={change('trapName')}
                      options={trapNameOptions}
                      placeholder="Any trap"
                    />
                  </div>

                  <div className={styles.filterGroup}>
                    <label className={styles.filterLabel}>Severity</label>
                    <SelectComponent
                      value={draft.severity}
                      onChange={change('severity')}
                      options={SEVERITY_FILTER_OPTIONS}
                      placeholder="Select severity"
                    />
                  </div>

                  <div className={styles.filterGroup}>
                    <label className={styles.filterLabel}>Acknowledged</label>
                    <SelectComponent
                      value={draft.acknowledged}
                      onChange={change('acknowledged')}
                      options={ACKNOWLEDGED_FILTER_OPTIONS}
                      placeholder="Any status"
                    />
                  </div>

                  <div className={styles.filterGroup}>
                    <label className={styles.filterLabel}>Source</label>
                    <input
                      type="text"
                      className={styles.textInput}
                      value={draft.source}
                      onChange={change('source')}
                      placeholder="IP address or device name"
                    />
                  </div>
                </div>
              </div>
            </>
          ) : (
            <TrapLiveStream />
          )}
        </div>

        {/* ── Footer (Filters only) ── */}
        {activeView === 'filters' && (
          <div className={styles.footer}>
            <button className={styles.resetBtn} onClick={handleReset}>
              <Icon icon="mdi:refresh" width={16} />
              Reset
            </button>
            <button className={styles.applyBtn} onClick={handleApply}>
              <Icon icon="mdi:check" width={16} />
              Apply Filters
            </button>
          </div>
        )}
      </aside>
    </>
  );
};

export const TrapActionSidebar = () => {
  const { showFilterSidebar, setShowFilterSidebar } = useTrapExplorer();
  return showFilterSidebar ? <ActionPanel onClose={() => setShowFilterSidebar(false)} /> : null;
};
