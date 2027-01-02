'use client';
import {
  createMetricExplorerWorkspace,
  deleteMetricExplorerWorkspace,
  getMetricExplorerBootstrap,
  getMetricExplorerSeries,
  updateMetricExplorerWorkspace,
} from '@/networking/network-monitoring/network-monitoring-apis';
import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDateRange } from '@/contexts/date-range';
import { usePermissions } from '@/hooks/usePermissions';
import { useToast } from '@/hooks/useToast';

export const MetricExplorerContext = createContext(null);

const buildEmptyWorkspace = () => ({
  id: 'local-1',
  name: 'Workspace 1',
  monitor: null,
  instanceType: null,
  instance: null,
  selectedMetrics: [],
});

const serializeMetric = (metric) => ({
  id: metric.id,
  name: metric.name,
  displayName: metric.displayName,
  unit: metric.unit,
  monitor: metric.monitor,
  monitorIp: metric.monitorIp,
  instanceType: metric.instanceType,
  instance: metric.instance,
  timeRange: metric.timeRange || '6h',
});

const serializeWorkspaceMetrics = (metrics = []) => metrics.map(serializeMetric);

export const MetricExplorerProvider = ({ children }) => {
  const { showSuccess, showError } = useToast();
  const canChange = usePermissions().can('metrics', 'write');
  // The range of the top bar goes before the time range of each chart; it is not saved in the workspace
  const { hasDateRange, timeParams, clearDateRange } = useDateRange();
  const [metricTabs, setMetricTabs] = useState([buildEmptyWorkspace()]);
  const [activeTabId, setActiveTabId] = useState('local-1');
  const [expandedChartId, setExpandedChartId] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [monitors, setMonitors] = useState([]);
  const [metricsCatalog, setMetricsCatalog] = useState([]);
  const [instanceTypes, setInstanceTypes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [renamingTab, setRenamingTab] = useState(null);
  const [deletingTab, setDeletingTab] = useState(null);
  const [newTabName, setNewTabName] = useState('');
  const [monitorChange, setMonitorChange] = useState(null); // { tabId, updates } waiting for the user's yes

  const latestTabs = useRef(metricTabs);
  const latestRequests = useRef({}); // chart id -> number of its newest request
  const savedAt = useRef({}); // workspace id -> its updated_at, sent with a save
  const lastSave = useRef(Promise.resolve()); // saves run one after the other, each with the time of the one before
  const loadCount = useRef(0); // a save that waited while the workspaces were loaded again is dropped

  useEffect(() => {
    latestTabs.current = metricTabs;
  }, [metricTabs]);

  const activeTab = useMemo(
    () => metricTabs.find((tab) => tab.id === activeTabId),
    [metricTabs, activeTabId]
  );
  const expandedChart = activeTab?.selectedMetrics.find((metric) => metric.id === expandedChartId) || null;

  const loadWorkspaces = useCallback(async () => {
    loadCount.current += 1;
    setIsLoading(true);
    setErrorMessage('');
    try {
      const response = await getMetricExplorerBootstrap();
      const loadedMonitors = response.monitors || [];
      setMonitors(loadedMonitors);
      setMetricsCatalog(response.metrics || []);
      setInstanceTypes(response.instance_types || []);

      const tabs = (response.workspaces || []).map((workspace) => {
        savedAt.current[workspace.id] = workspace.updated_at;
        const selectedMetrics = (workspace.selected_metrics || []).map((metric, index) => ({
          ...metric,
          id: metric.id || `${workspace.id}-${metric.name}-${index}`,
          timeRange: metric.timeRange || '6h',
          data: [],
          isLoading: true,
          message: '',
        }));
        const firstMetric = selectedMetrics[0];
        return {
          id: String(workspace.id),
          name: workspace.name,
          monitor: firstMetric?.monitorIp || null,
          instanceType: firstMetric?.instanceType || null,
          instance: firstMetric?.instance || null,
          selectedMetrics,
        };
      });

      const nextTabs = tabs.length ? tabs : [buildEmptyWorkspace()];
      setMetricTabs(nextTabs);
      setActiveTabId((id) => (nextTabs.some((tab) => tab.id === id) ? id : nextTabs[0].id));
    } catch (error) {
      console.error('Failed to load metric explorer metadata:', error);
      setErrorMessage('Unable to load metric explorer data right now.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspaces();
  }, [loadWorkspaces]);

  /** Resolves to false when the change was not saved */
  const persistWorkspace = useCallback((tabId, updates) => {
    // Without the right to change workspaces the charts can still be chosen, for this visit only
    if (!canChange || !tabId || String(tabId).startsWith('local-')) return undefined;
    const load = loadCount.current;
    lastSave.current = lastSave.current.then(async () => {
      if (load !== loadCount.current) return false;
      try {
        const saved = await updateMetricExplorerWorkspace(tabId, { ...updates, updated_at: savedAt.current[tabId] });
        savedAt.current[tabId] = saved.updated_at;
        return true;
      } catch (error) {
        console.error('Failed to save metric workspace:', error);
        if (typeof error?.detail === 'string') {
          // Another user changed or deleted the workspace: show what is stored now
          showError(error.detail);
          await loadWorkspaces();
        } else {
          setErrorMessage('Unable to save workspace changes right now.');
        }
        return false;
      }
    });
    return lastSave.current;
  }, [canChange, loadWorkspaces, showError]);

  const loadMetricSeries = useCallback(async (tabId, metricConfig) => {
    if (!metricConfig.monitorIp || !metricConfig.name) return;
    const request = (latestRequests.current[metricConfig.id] || 0) + 1;
    latestRequests.current[metricConfig.id] = request;
    setMetricTabs((prev) =>
      prev.map((tab) =>
        tab.id === tabId
          ? {
              ...tab,
              selectedMetrics: tab.selectedMetrics.map((metric) =>
                metric.id === metricConfig.id
                  ? { ...metric, isLoading: true, message: '', data: metric.data || [] }
                  : metric
              ),
            }
          : tab
      )
    );

    try {
      const response = await getMetricExplorerSeries({
        deviceIp: metricConfig.monitorIp,
        metric: metricConfig.name,
        timeRange: metricConfig.timeRange || '6h',
        timeParams,
      });
      if (request !== latestRequests.current[metricConfig.id]) return;
      setMetricTabs((prev) =>
        prev.map((tab) =>
          tab.id === tabId
            ? {
                ...tab,
                selectedMetrics: tab.selectedMetrics.map((metric) =>
                  metric.id === metricConfig.id
                    ? {
                        ...metric,
                        data: response.data || [],
                        unit: response.metric?.unit || metric.unit || '%',
                        isLoading: false,
                        message: response.message || '',
                      }
                    : metric
                ),
              }
            : tab
        )
      );
    } catch (error) {
      if (request !== latestRequests.current[metricConfig.id]) return;
      console.error('Failed to load metric series:', error);
      setMetricTabs((prev) =>
        prev.map((tab) =>
          tab.id === tabId
            ? {
                ...tab,
                selectedMetrics: tab.selectedMetrics.map((metric) =>
                  metric.id === metricConfig.id
                    ? { ...metric, data: [], isLoading: false, message: 'Unable to load this metric series.' }
                    : metric
                ),
              }
            : tab
        )
      );
    }
  }, [timeParams]);

  // All charts: after the workspaces are loaded and when the range of the top bar changes
  useEffect(() => {
    if (isLoading) return;
    latestTabs.current.forEach((tab) => {
      tab.selectedMetrics.forEach((metric) => loadMetricSeries(tab.id, metric));
    });
  }, [isLoading, loadMetricSeries]);

  const handleAddTab = useCallback(async () => {
    try {
      const created = await createMetricExplorerWorkspace({
        name: `Workspace ${metricTabs.length + 1}`,
        selected_metrics: [],
      });
      const tab = {
        id: String(created.id),
        name: created.name,
        monitor: null,
        instanceType: null,
        instance: null,
        selectedMetrics: [],
      };
      savedAt.current[tab.id] = created.updated_at;
      setMetricTabs((prev) => [...prev, tab]);
      setActiveTabId(tab.id);
      showSuccess(`Workspace "${created.name}" created successfully.`);
    } catch (error) {
      console.error('Failed to create metric workspace:', error);
      showError('Unable to create workspace right now.');
      setErrorMessage('Unable to create workspace right now.');
    }
  }, [metricTabs.length, showSuccess, showError]);

  const handleUpdateTab = useCallback((tabId, updates, isConfirmed = false) => {
    const currentTab = latestTabs.current.find((tab) => tab.id === tabId);
    const monitorChanged = Object.prototype.hasOwnProperty.call(updates, 'monitor')
      && updates.monitor !== currentTab?.monitor;
    // Another monitor removes the charts of the workspace
    if (monitorChanged && currentTab?.selectedMetrics.length && !isConfirmed) {
      setMonitorChange({ tabId, updates });
      return;
    }
    setMetricTabs((prev) =>
      prev.map((tab) =>
        tab.id === tabId ? { ...tab, ...updates, ...(monitorChanged && { selectedMetrics: [] }) } : tab
      )
    );
    if (monitorChanged) persistWorkspace(tabId, { selected_metrics: [] });
  }, [persistWorkspace]);

  const confirmMonitorChange = useCallback(() => {
    handleUpdateTab(monitorChange.tabId, monitorChange.updates, true);
    setMonitorChange(null);
  }, [handleUpdateTab, monitorChange]);

  const handleAddMetric = useCallback(
    async (metric) => {
      if (!activeTab) return;
      if (!activeTab.monitor) {
        setErrorMessage('Select a monitor before adding metrics.');
        return;
      }

      const selectedMonitor = monitors.find((monitor) => monitor.id === activeTab.monitor);
      const newMetric = {
        id: `${activeTab.id}-${Date.now()}`,
        name: metric.name,
        displayName: metric.label || metric.name,
        unit: metric.unit || '%',
        monitor: selectedMonitor?.name || activeTab.monitor,
        monitorIp: activeTab.monitor,
        instanceType: activeTab.instanceType,
        instance: activeTab.instance,
        timeRange: '6h',
        data: [],
        isLoading: true,
        message: '',
      };
      const nextMetrics = [...activeTab.selectedMetrics, newMetric];
      setMetricTabs((prev) =>
        prev.map((tab) =>
          tab.id === activeTab.id ? { ...tab, selectedMetrics: nextMetrics } : tab
        )
      );
      persistWorkspace(activeTab.id, { selected_metrics: serializeWorkspaceMetrics(nextMetrics) });
      loadMetricSeries(activeTab.id, newMetric);
      showSuccess(`Metric "${newMetric.displayName}" added to workspace.`);
    },
    [activeTab, loadMetricSeries, monitors, persistWorkspace, showSuccess, showError]
  );

  const handleRemoveMetric = useCallback(
    (metricId) => {
      if (!activeTab) return;
      const nextMetrics = activeTab.selectedMetrics.filter((metric) => metric.id !== metricId);
      setMetricTabs((prev) =>
        prev.map((tab) =>
          tab.id === activeTab.id ? { ...tab, selectedMetrics: nextMetrics } : tab
        )
      );
      persistWorkspace(activeTab.id, { selected_metrics: serializeWorkspaceMetrics(nextMetrics) });
      showSuccess('Metric removed from workspace.');
    },
    [activeTab, persistWorkspace, showSuccess]
  );

  const handleUpdateMetric = useCallback(
    async (metricId, updates) => {
      if (!activeTab) return;
      const targetMetric = activeTab.selectedMetrics.find((metric) => metric.id === metricId);
      const nextMetrics = activeTab.selectedMetrics.map((metric) =>
        metric.id === metricId ? { ...metric, ...updates } : metric
      );
      setMetricTabs((prev) =>
        prev.map((tab) =>
          tab.id === activeTab.id ? { ...tab, selectedMetrics: nextMetrics } : tab
        )
      );
      persistWorkspace(activeTab.id, { selected_metrics: serializeWorkspaceMetrics(nextMetrics) });

      if (targetMetric && Object.prototype.hasOwnProperty.call(updates, 'timeRange')) {
        if (hasDateRange) clearDateRange(); // loads all charts again
        else loadMetricSeries(activeTab.id, { ...targetMetric, ...updates });
        showSuccess(`Time range updated for "${targetMetric.displayName}".`);
      } else if (targetMetric && Object.prototype.hasOwnProperty.call(updates, 'displayName')) {
        showSuccess(`Metric renamed to "${updates.displayName}".`);
      }
    },
    [activeTab, clearDateRange, hasDateRange, loadMetricSeries, persistWorkspace, showSuccess]
  );

  const handleRenameClick = useCallback((tab) => {
    setRenamingTab(tab);
    setNewTabName(tab.name);
  }, []);

  const handleDeleteClick = useCallback((tab) => {
    setDeletingTab(tab);
  }, []);

  const confirmRename = useCallback(async () => {
    if (renamingTab && newTabName.trim()) {
      const name = newTabName.trim();
      setMetricTabs((prev) =>
        prev.map((tab) => (tab.id === renamingTab.id ? { ...tab, name } : tab))
      );
      const isSaved = await persistWorkspace(renamingTab.id, { name });
      setRenamingTab(null);
      if (isSaved !== false) showSuccess(`Workspace renamed to "${name}".`);
    }
  }, [newTabName, persistWorkspace, renamingTab, showSuccess]);

  const confirmDelete = useCallback(async () => {
    if (!deletingTab || metricTabs.length <= 1) {
      setDeletingTab(null);
      return;
    }
    try {
      await deleteMetricExplorerWorkspace(deletingTab.id);
      setMetricTabs((prev) => {
        const nextTabs = prev.filter((tab) => tab.id !== deletingTab.id);
        if (activeTabId === deletingTab.id) {
          setActiveTabId(nextTabs[0].id);
        }
        return nextTabs;
      });
      showSuccess(`Workspace "${deletingTab.name}" deleted successfully.`);
    } catch (error) {
      console.error('Failed to delete metric workspace:', error);
      const message = typeof error?.detail === 'string' ? error.detail : 'Unable to delete workspace right now.';
      showError(message);
      setErrorMessage(message);
    } finally {
      setDeletingTab(null);
    }
  }, [activeTabId, deletingTab, metricTabs.length, showSuccess, showError]);

  const value = {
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
    instanceTypes,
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
  };

  return (
    <MetricExplorerContext.Provider value={value}>
      {children}
    </MetricExplorerContext.Provider>
  );
};
