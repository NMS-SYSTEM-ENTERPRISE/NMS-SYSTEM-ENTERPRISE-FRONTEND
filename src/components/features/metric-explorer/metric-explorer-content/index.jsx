'use client';
import { ChartModal } from '@/components/features/metric-explorer/chart-modal';
import { MetricChartContainer } from '@/components/features/metric-explorer/metric-chart-container';
import { MetricExplorerSidebar } from '@/components/features/metric-explorer/metric-explorer-sidebar';
import sharedStyles from '@/components/features/metric-explorer/shared/styles.module.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Popup } from '@/components/ui/popup';
import { useMetricExplorer } from '@/hooks/metric-explorer';
import { usePermissions } from '@/hooks/usePermissions';
import { Icon } from '@iconify/react';
import clsx from 'clsx';

export const MetricExplorerContent = () => {
  const { can } = usePermissions();
  const canChange = can('metrics', 'write');
  const canDelete = can('metrics', 'delete');
  const {
    metricTabs,
    activeTabId,
    setActiveTabId,
    activeTab,
    expandedChart,
    setExpandedChartId,
    hasDateRange,
    isSidebarOpen,
    setIsSidebarOpen,
    renamingTab,
    setRenamingTab,
    deletingTab,
    setDeletingTab,
    newTabName,
    setNewTabName,
    monitorChange,
    setMonitorChange,
    confirmMonitorChange,
    monitors,
    metricsCatalog,
    isLoading,
    errorMessage,
    setErrorMessage,
    handleAddTab,
    handleUpdateTab,
    handleAddMetric,
    handleRemoveMetric,
    handleUpdateMetric,
    handleRenameClick,
    handleDeleteClick,
    confirmRename,
    confirmDelete,
  } = useMetricExplorer();

  return (
    <div className={sharedStyles.metricExplorer}>
      <div className={sharedStyles.header}>
        <div className={sharedStyles.headerLeft}>
          <div className={sharedStyles.headerIcon}>
            <Icon icon="mdi:chart-box-outline" width={20} height={20} />
          </div>
          <h1 className={sharedStyles.headerTitle}>Metric Explorer</h1>
        </div>
      </div>

      <div className={sharedStyles.content}>
        <div
          className={clsx(sharedStyles.sidebar, !isSidebarOpen && sharedStyles.sidebarCollapsed)}
        >
          <div className={sharedStyles.sidebarHeader}>
            <span className={sharedStyles.sidebarTitle}>Resource Selection</span>
            <Button
              type="button"
              variant="icon"
              className={sharedStyles.collapseBtn}
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              title={isSidebarOpen ? 'Collapse Sidebar' : 'Expand Sidebar'}
            >
              <Icon
                icon={isSidebarOpen ? 'mdi:chevron-double-left' : 'mdi:chevron-double-right'}
                width={20}
              />
            </Button>
          </div>
          <div className={sharedStyles.sidebarContent}>
            <MetricExplorerSidebar
              activeTab={activeTab}
              activeTabId={activeTabId}
              onUpdateTab={handleUpdateTab}
              onAddMetric={handleAddMetric}
              isSidebarOpen={isSidebarOpen}
              monitors={monitors}
              metrics={metricsCatalog}
              isLoading={isLoading}
            />
          </div>
        </div>

        <div className={sharedStyles.mainArea}>
          {errorMessage && (
            <div
              className={sharedStyles.modalText}
              style={{ padding: '10px 16px', borderBottom: '1px solid var(--color-border)' }}
              role="status"
              onClick={() => setErrorMessage('')}
            >
              {errorMessage}
            </div>
          )}
          <div className={sharedStyles.tabsBar}>
            {metricTabs.map((tab) => (
              <div
                key={tab.id}
                role="button"
                tabIndex={0}
                className={clsx(sharedStyles.tab, activeTabId === tab.id && sharedStyles.tabActive)}
                onClick={() => setActiveTabId(tab.id)}
                onKeyDown={(e) => e.key === 'Enter' && setActiveTabId(tab.id)}
              >
                <span>{tab.name}</span>
                {(canChange || canDelete) && (
                  <Popup
                    closeOnClick
                    placement="bottom-end"
                    trigger={
                      <Button type="button" variant="icon" className={sharedStyles.tabActionBtn}>
                        <Icon icon="mdi:dots-vertical" width={14} />
                      </Button>
                    }
                    content={
                      <div className={sharedStyles.menuContent}>
                        {canChange && (
                          <Button
                            type="button"
                            variant="ghost"
                            className={sharedStyles.menuItem}
                            onClick={() => handleRenameClick(tab)}
                          >
                            <Icon icon="mdi:pencil" width={14} />
                            Rename
                          </Button>
                        )}
                        {canDelete && (
                          <Button
                            type="button"
                            variant="ghost"
                            className={clsx(sharedStyles.menuItem, sharedStyles.menuItemDanger)}
                            onClick={() => handleDeleteClick(tab)}
                          >
                            <Icon icon="mdi:delete" width={14} />
                            Delete
                          </Button>
                        )}
                      </div>
                    }
                  />
                )}
              </div>
            ))}
            {canChange && (
              <Button type="button" variant="icon" className={sharedStyles.addTabBtn} onClick={handleAddTab}>
                <Icon icon="mdi:plus" width={16} />
              </Button>
            )}
          </div>

          <div className={sharedStyles.chartGrid}>
            <MetricChartContainer
              metrics={activeTab?.selectedMetrics || []}
              onRemoveMetric={handleRemoveMetric}
              onUpdateMetric={handleUpdateMetric}
              onExpandChart={setExpandedChartId}
              hasDateRange={hasDateRange}
            />
          </div>
        </div>
      </div>

      {expandedChart && (
        <ChartModal
          metric={expandedChart}
          hasDateRange={hasDateRange}
          onClose={() => setExpandedChartId(null)}
        />
      )}

      <Modal
        isOpen={!!renamingTab}
        onClose={() => setRenamingTab(null)}
        title="Rename Workspace"
        className={sharedStyles.modalContent}
      >
        <div className={sharedStyles.modalBody}>
          <label className={sharedStyles.label}>Workspace Name</label>
          <Input
            type="text"
            className={sharedStyles.modalInput}
            value={newTabName}
            onChange={(e) => setNewTabName(e.target.value)}
            autoFocus
          />
          <div className={sharedStyles.modalActions}>
            <Button type="button" variant="secondary" onClick={() => setRenamingTab(null)}>
              Cancel
            </Button>
            <Button type="button" variant="primary" onClick={confirmRename}>
              Save Changes
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={!!deletingTab}
        onClose={() => setDeletingTab(null)}
        title="Delete Workspace"
        className={sharedStyles.modalContent}
      >
        <div className={sharedStyles.modalBody}>
          <p className={sharedStyles.modalText}>
            Are you sure you want to delete <strong>{deletingTab?.name}</strong>? This action cannot
            be undone.
          </p>
          <div className={sharedStyles.modalActions}>
            <Button type="button" variant="secondary" onClick={() => setDeletingTab(null)}>
              Cancel
            </Button>
            <Button type="button" variant="danger" onClick={confirmDelete}>
              Delete Workspace
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={!!monitorChange}
        onClose={() => setMonitorChange(null)}
        title="Change Monitor"
        className={sharedStyles.modalContent}
      >
        <div className={sharedStyles.modalBody}>
          <p className={sharedStyles.modalText}>
            Another monitor removes all charts of this workspace. This action cannot be undone.
          </p>
          <div className={sharedStyles.modalActions}>
            <Button type="button" variant="secondary" onClick={() => setMonitorChange(null)}>
              Cancel
            </Button>
            <Button type="button" variant="danger" onClick={confirmMonitorChange}>
              Change Monitor
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
