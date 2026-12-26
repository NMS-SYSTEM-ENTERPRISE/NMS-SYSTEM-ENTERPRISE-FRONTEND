'use client';

import { Button } from '@/components/ui/button';
import { SelectComponent } from '@/components/ui/select';
import { Icon } from '@iconify/react';
import sharedStyles from '@/components/features/flow/shared/styles.module.css';
import { useFlow } from '@/hooks/flow';

export const FlowHeader = () => {
  const {
    selectedEventSource,
    setSelectedEventSource,
    selectedInterface,
    setSelectedInterface,
    refresh,
    filterOptions,
    hasDateRange,
  } = useFlow();

  return (
    <div className={sharedStyles.header}>
      <div className={sharedStyles.headerLeft}>
        <div className={sharedStyles.headerIcon}>
          <Icon icon="mdi:swap-horizontal-bold" width={24} height={24} />
        </div>
        <h1 className={sharedStyles.headerTitle}>Flow Analysis</h1>
        <span className={sharedStyles.headerWindow}>{hasDateRange ? 'Selected period' : 'Last 1 hour'}</span>
      </div>

      <div className={sharedStyles.headerRight}>
        <div className={sharedStyles.filterGroup}>
          <label className={sharedStyles.filterLabel}>Device:</label>
          <SelectComponent
            variant="borderless"
            className={sharedStyles.select}
            value={selectedEventSource}
            onChange={(e) => setSelectedEventSource(e.target.value)}
            options={filterOptions.eventSources}
            placeholder="All devices"
          />
        </div>

        <div className={sharedStyles.filterGroup}>
          <label className={sharedStyles.filterLabel}>Interface:</label>
          <SelectComponent
            variant="borderless"
            className={sharedStyles.select}
            value={selectedInterface}
            onChange={(e) => setSelectedInterface(e.target.value)}
            options={filterOptions.interfaces}
            placeholder="All interfaces"
            isDisabled={!selectedEventSource}
          />
        </div>

        <Button type="button" variant="ghost" className={sharedStyles.actionBtn} title="Refresh" onClick={refresh}>
          <Icon icon="mdi:refresh" width={20} height={20} />
        </Button>
      </div>
    </div>
  );
};
