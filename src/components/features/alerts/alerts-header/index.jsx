'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import sharedStyles from '@/components/features/alerts/shared/styles.module.css';
import { useAlerts } from '@/hooks/alerts';
import { ALERT_CATEGORIES, ALERT_SEVERITY_TABS, CLEARED_ALERTS_TAB } from '@/utils/constants/alerts';

const VIEWS = [
  { id: 'overview', label: 'Overview', icon: 'mdi:view-dashboard' },
  { id: 'list', label: 'List', icon: 'mdi:format-list-bulleted' },
];

export const AlertsHeader = () => {
  const { activeTab, isFlap, hasDateRange, defaultStatus, view, setView, filters, setFilters, overview,
    setShowFilterSidebar, refresh } = useAlerts();

  const tabs = hasDateRange ? [...ALERT_SEVERITY_TABS, CLEARED_ALERTS_TAB] : ALERT_SEVERITY_TABS;
  const activeSeverity = hasDateRange && filters.status === 'cleared' ? CLEARED_ALERTS_TAB.id : filters.severity;
  const total = overview && Object.values(overview.severities).reduce((sum, count) => sum + count, 0);

  // The overview shows all severities: choosing one opens the list of it
  const handleSeverityChange = (severity) => {
    if (severity === CLEARED_ALERTS_TAB.id) setFilters({ severity: null, status: 'cleared' });
    else setFilters({ severity, status: severity ? 'active' : defaultStatus });
    if (severity) setView('list');
  };

  return (
    <header className={sharedStyles.header}>
      <div className={sharedStyles.headerLeft}>
        <div className={sharedStyles.headerIcon}>
          <Icon icon="mdi:bell-ring" width={22} />
        </div>
        <h1 className={sharedStyles.headerTitle}>{ALERT_CATEGORIES.find((tab) => tab.id === activeTab).title}</h1>
      </div>

      <div className={sharedStyles.headerRight}>
        {!isFlap && (
          <>
            <div className={sharedStyles.severityTabs}>
              {tabs.map(({ id, label }) => (
                <Button
                  key={label}
                  variant="ghost"
                  className={clsx(sharedStyles.severityTab, activeSeverity === id && sharedStyles.severityTabActive)}
                  onClick={() => handleSeverityChange(id)}
                  title={hasDateRange && id && id !== CLEARED_ALERTS_TAB.id ? 'Still open' : undefined}
                >
                  {label}{' '}
                  <span className={sharedStyles.countBadge}>
                    {overview ? (id ? overview.severities[id] ?? 0 : total) : '–'}
                  </span>
                </Button>
              ))}
            </div>
            <div className={sharedStyles.viewToggle}>
              {VIEWS.map(({ id, label, icon }) => (
                <Button
                  key={id}
                  variant={view === id ? 'primary' : 'ghost'}
                  className={clsx(sharedStyles.viewToggleBtn, view === id && sharedStyles.viewToggleBtnActive)}
                  onClick={() => {
                    setView(id);
                    if (id === 'overview') setFilters({ severity: null, ...(hasDateRange && { status: defaultStatus }) });
                  }}
                >
                  <Icon icon={icon} width={16} /> {label}
                </Button>
              ))}
            </div>
          </>
        )}

        <div className={sharedStyles.headerActions}>
          <Button variant="ghost" size="icon" className={sharedStyles.actionBtn} title="Filters"
            onClick={() => setShowFilterSidebar(true)}>
            <Icon icon="mdi:filter-variant" width={20} />
          </Button>
          <Button variant="ghost" size="icon" className={sharedStyles.actionBtn} title="Refresh" onClick={refresh}>
            <Icon icon="mdi:refresh" width={20} />
          </Button>
        </div>
      </div>
    </header>
  );
};
