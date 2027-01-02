'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import sharedStyles from '@/components/features/log-management/shared/styles.module.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useLogManagement } from '@/hooks/log-management';
import { hasLogFilters, logsToCsv, getSourceNames } from '@/utils/constants/log-management';
import { ROUTE_PATHS } from '@/utils/constants/route-paths';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { toast } from 'sonner';

const VIEWS = [
  { id: 'dashboard', title: 'Dashboard View', icon: 'mdi:view-dashboard-outline' },
  { id: 'list', title: 'List View', icon: 'mdi:format-list-bulleted' },
];

export const LogManagementHeader = () => {
  const router = useRouter();
  const {
    layoutView,
    setLayoutView,
    searchQuery,
    setSearchQuery,
    filters,
    setShowFilterSidebar,
    refreshLogs,
    isRefreshing,
    fetchAllLogs,
    sources,
  } = useLogManagement();
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const logs = await fetchAllLogs();
      if (logs.length === 0) {
        toast.error('No logs match the filters');
        return;
      }
      // The mark at the start tells Excel that it is UTF-8
      const url = URL.createObjectURL(new Blob(['\uFEFF', logsToCsv(logs, getSourceNames(sources))], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'logs-export.csv';
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`${logs.length} logs exported`);
    } catch (error) {
      console.error('Failed to export logs', error);
      toast.error('The logs could not be exported');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <header className={sharedStyles.header}>
      <div className={sharedStyles.headerLeft}>
        <div className={sharedStyles.headerIcon}>
          <Icon icon="mdi:file-document-multiple" width={24} height={24} />
        </div>
        <h1 className={sharedStyles.headerTitle}>Log Management</h1>
      </div>

      <div className={sharedStyles.headerRight}>
        <Input
          type="text"
          placeholder="Search logs..."
          containerClassName={sharedStyles.headerSearch}
          className={sharedStyles.headerSearchField}
          icon={<Icon icon="mdi:magnify" width={18} height={18} />}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />

        <div className={sharedStyles.viewToggleGroup}>
          {VIEWS.map(({ id, title, icon }) => (
            <button
              key={id}
              type="button"
              className={clsx(sharedStyles.viewToggleBtn, layoutView === id && sharedStyles.viewToggleBtnActive)}
              onClick={() => setLayoutView(id)}
              title={title}
            >
              <Icon icon={icon} width={18} height={18} />
            </button>
          ))}
        </div>

        <div className={sharedStyles.headerDivider} />

        <div className={sharedStyles.headerActions}>
          <Button
            variant="ghost"
            size="icon"
            className={sharedStyles.actionBtn}
            title="Live Trail"
            onClick={() => router.push(ROUTE_PATHS.LOG_MANAGEMENT_LIVE_TRAIL)}
          >
            <Icon icon="mdi:play-circle-outline" width={18} height={18} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={sharedStyles.actionBtn}
            title="Refresh"
            onClick={refreshLogs}
            disabled={isRefreshing}
          >
            <Icon icon="mdi:refresh" width={18} height={18} className={isRefreshing ? sharedStyles.spin : ''} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={sharedStyles.actionBtn}
            title="Advanced Filters"
            onClick={() => setShowFilterSidebar(true)}
          >
            <Icon icon="mdi:filter-variant" width={18} height={18} />
            {hasLogFilters(filters) && <span className={sharedStyles.filterDot} />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={sharedStyles.actionBtn}
            title="Export"
            onClick={handleExport}
            disabled={isExporting}
          >
            <Icon icon="mdi:download" width={18} height={18} />
          </Button>
        </div>
      </div>
    </header>
  );
};
