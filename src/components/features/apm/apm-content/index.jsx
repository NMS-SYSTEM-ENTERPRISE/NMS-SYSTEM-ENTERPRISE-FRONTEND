'use client';

import { AnalyticsAccordion } from '@/components/features/apm/analytics-accordion';
import { ExplorerAccordion } from '@/components/features/apm/explorer-accordion';
import { ServiceAccordion } from '@/components/features/apm/service-accordion';
import sharedStyles from '@/components/features/apm/shared/styles.module.css';
import { Button } from '@/components/ui/button';
import { FilterSidebar } from '@/components/ui/filter-sidebar';
import { Input } from '@/components/ui/input';
import { NoDataFound } from '@/components/ui/no-data-found';
import { Pagination } from '@/components/ui/pagination';
import { ApmSkeleton } from '@/components/ui/skeleton-loaders/apm-skeleton';
import { useApm } from '@/hooks/apm';
import { SIDEBAR_ITEMS } from '@/utils/constants/apm/sidebar-items';
import { getServiceStatusColor } from '@/utils/constants/apm/status-colors';
import { formatCsvCell } from '@/utils/csv';
import { dayKey, formatDayTime } from '@/utils/time';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';

const TOP_COUNT = 5;
const LIVE_PERIOD_MS = 24 * 60 * 60 * 1000;

// The services with the highest value; one without measured requests has none
const getTopServices = (services, key, formatValue) =>
  services
    .filter((service) => service[key] != null && service.latency_ms != null)
    .sort((a, b) => b[key] - a[key])
    .slice(0, TOP_COUNT)
    .map((service) => ({
      name: service.name,
      endpoint: service.framework,
      value: formatValue(service[key]),
    }));

export const ApmContent = () => {
  const router = useRouter();
  const {
    activeView,
    setActiveView,
    searchQuery,
    setSearchQuery,
    showFilterSidebar,
    setShowFilterSidebar,
    isSidebarOpen,
    setIsSidebarOpen,
    filters,
    handleFilterChange,
    hasDateRange,
    startTime,
    hasServices,
    filteredServices,
    tracesData,
    traceSummary,
    analyticsData,
    filterOptions,
    pagination,
    setPagination,
    isLoading,
    loadErrors,
    loadData,
    handleResetFilters,
  } = useApm();

  const traceHistory = traceSummary?.history || [];
  const analyticsHistory = analyticsData?.history || [];

  // Requests per minute; the history counts them per hour or per day
  const stepMinutes = analyticsHistory.length > 1 ? (analyticsHistory[1].timestamp - analyticsHistory[0].timestamp) / 60000 : 60;

  const loadError = loadErrors[activeView];
  const hasViewData = { services: hasServices, explorer: Boolean(traceSummary), analytics: Boolean(analyticsData) }[activeView];

  const getNote = () => {
    if (activeView === 'explorer') return 'Requests that create, change or delete something, from the activity logs.';
    const measuredSince = analyticsData?.measured_since;
    if (measuredSince === null) return 'No API requests have been measured yet.';
    const periodStart = startTime ? new Date(startTime) : new Date(Date.now() - LIVE_PERIOD_MS);
    return measuredSince && new Date(measuredSince) > periodStart
      ? `API requests are measured since ${formatDayTime(measuredSince)}. There is no data from before.`
      : null;
  };
  const note = getNote();

  const handleTraceClick = (trace) => {
    router.push(`/apm/trace/${trace.id}`);
  };

  const dynamicFilters = useMemo(() => {
    const config = [{ key: 'search', type: 'search' }];
    if (!filterOptions) return config;

    if (activeView === 'services') {
      config.push({
        key: 'status_filter',
        type: 'select',
        label: 'Status',
        options: [
          { value: '', label: 'All' },
          ...(filterOptions.service_statuses || []).map((s) => ({ value: s, label: s })),
        ],
        placeholder: 'Select status',
      });
    } else if (activeView === 'explorer') {
      config.push({
        key: 'service',
        type: 'select',
        label: 'Service',
        options: [
          { value: '', label: 'All Services' },
          ...(filterOptions.services || []).map((s) => ({ value: s, label: s })),
        ],
        placeholder: 'Select service',
      });
      config.push({
        key: 'status_code',
        type: 'select',
        label: 'Status Code',
        options: [
          { value: '', label: 'All Codes' },
          ...(filterOptions.status_codes || []).map((s) => ({ value: String(s), label: String(s) })),
        ],
        placeholder: 'Select status code',
      });
      config.push({
        key: 'user',
        type: 'select',
        label: 'User',
        options: [
          { value: '', label: 'All Users' },
          ...(filterOptions.users || []).map((u) => ({ value: u, label: u })),
        ],
        placeholder: 'Select user',
      });
      config.push({ key: 'start_date', type: 'input', inputType: 'date', label: 'Start Date' });
      config.push({ key: 'end_date', type: 'input', inputType: 'date', label: 'End Date' });
    } else if (activeView === 'analytics') {
      config.push({ key: 'start_date', type: 'input', inputType: 'date', label: 'Start Date' });
      config.push({ key: 'end_date', type: 'input', inputType: 'date', label: 'End Date' });
    }
    return config;
  }, [activeView, filterOptions]);

  const handleExport = () => {
    let rows = [];
    if (activeView === 'services') {
      rows = [
        ['Service', 'Framework', 'Status', 'Latency (ms)', 'Throughput (tpm)', 'Errors', 'Error Rate (%)'],
        ...filteredServices.map((s) => [
          s.name || '',
          s.framework || '',
          s.status || 'No data',
          s.latency_ms ?? '',
          s.throughput_tpm ?? '',
          s.error_count ?? '',
          s.error_rate ?? '',
        ]),
      ];
    } else if (activeView === 'explorer') {
      rows = [
        ['Trace ID', 'Timestamp', 'Service', 'Endpoint', 'Duration (ms)', 'Spans', 'Status'],
        ...tracesData.map((t) => [
          t.trace_id || '',
          formatDayTime(t.timestamp, { seconds: true }),
          t.service || '',
          t.endpoint || '',
          t.duration_ms ?? 'Not measured',
          1, // a request is measured as a whole
          t.status_code ?? '',
        ]),
      ];
    } else {
      rows = [
        ['Timestamp', 'Requests', 'Avg Latency (ms)', 'Error Rate (%)'],
        ...analyticsHistory.map((h) => [
          formatDayTime(h.timestamp, { seconds: true }),
          h.requests ?? '',
          h.avg_latency_ms ?? '',
          h.error_rate ?? '',
        ]),
      ];
    }
    const csv = rows
      .map((r) => r.map(formatCsvCell).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `apm_${activeView}_${dayKey(Date.now())}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={sharedStyles.apm}>
      <div
        className={clsx(
          sharedStyles.leftSidebar,
          !isSidebarOpen && sharedStyles.sidebarCollapsed
        )}
      >
        <div className={sharedStyles.sidebarHeader}>
          <span
            className={clsx(
              sharedStyles.sidebarTitle,
              !isSidebarOpen && sharedStyles.hidden
            )}
          >
            Categories
          </span>
          <Button
            type="button"
            variant="ghost"
            className={sharedStyles.collapseBtn}
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            title={isSidebarOpen ? 'Collapse' : 'Expand'}
          >
            <Icon
              icon={isSidebarOpen ? 'mdi:menu-open' : 'mdi:menu'}
              width={22}
            />
          </Button>
        </div>

        <div className={sharedStyles.sidebarNav}>
          <div className={sharedStyles.treeRoot}>
            <Icon
              icon="mdi:server-network"
              width={18}
              className={sharedStyles.rootIcon}
            />
            <span className={sharedStyles.rootLabel}>Performance</span>
          </div>

          <div className={sharedStyles.treeChildren}>
            {SIDEBAR_ITEMS.map((item) => (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                className={clsx(
                  sharedStyles.navItem,
                  activeView === item.id && sharedStyles.navItemActive
                )}
                onClick={() => setActiveView(item.id)}
                onKeyDown={(e) => e.key === 'Enter' && setActiveView(item.id)}
                title={!isSidebarOpen ? item.label : ''}
              >
                <div className={sharedStyles.treeBranch} />
                <div className={sharedStyles.itemIconWrapper}>
                  <Icon icon={item.icon} width={18} height={18} />
                </div>
                <span className={sharedStyles.navText}>{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className={sharedStyles.mainContentWrapper}>
        <div className={sharedStyles.header}>
          <div className={sharedStyles.headerLeft}>
            <div className={sharedStyles.headerIcon}>
              <Icon
                icon="mdi:chart-timeline-variant-shimmer"
                width={22}
                height={22}
              />
            </div>
            <div>
              <h1 className={sharedStyles.headerTitle}>APM</h1>
            </div>
          </div>
          <div className={sharedStyles.headerRight}>
            <Input
              type="text"
              placeholder={
                activeView === 'services'
                  ? 'Search services...'
                  : 'Search traces...'
              }
              className={sharedStyles.headerSearchInput}
              containerClassName={sharedStyles.headerSearch}
              icon={<Icon icon="mdi:magnify" width={18} />}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />

            <div className={sharedStyles.headerActions}>
              <Button
                type="button"
                variant="ghost"
                className={sharedStyles.actionBtn}
                onClick={() => setShowFilterSidebar(true)}
                title="Filters"
              >
                <Icon icon="mdi:filter-variant" width={20} height={20} />
              </Button>
              <Button
                type="button"
                variant="ghost"
                className={sharedStyles.actionBtn}
                title="Refresh"
                onClick={() => loadData()}
              >
                <Icon icon="mdi:refresh" width={20} height={20} />
              </Button>
              <Button
                type="button"
                variant="ghost"
                className={sharedStyles.actionBtn}
                title="Export CSV"
                onClick={handleExport}
              >
                <Icon icon="mdi:download" width={20} height={20} />
              </Button>
            </div>
          </div>
        </div>

        <div className={sharedStyles.contentArea}>
          {isLoading ? (
            <ApmSkeleton />
          ) : loadError && !hasViewData ? (
            <NoDataFound title="Data could not be loaded" description={loadError} icon="mdi:alert-circle-outline" />
          ) : (
            <>
              {loadError && (
                <p role="alert" className={sharedStyles.note} style={{ color: 'var(--color-danger)' }}>
                  The last refresh failed, the last data is shown: {loadError}
                </p>
              )}
              {note && <p className={sharedStyles.note}>{note}</p>}
              {activeView === 'services' && (
                <ServiceAccordion
                  servicesData={filteredServices.map((service) => ({
                    name: service.name,
                    type: service.framework,
                    latency: service.latency_ms,
                    throughput: service.throughput_tpm,
                    errors: service.error_count,
                    color: getServiceStatusColor(service.status),
                  }))}
                  topLatencyData={getTopServices(filteredServices, 'latency_ms', (value) => `${value} ms`)}
                  topThroughputData={getTopServices(filteredServices, 'throughput_tpm', (value) => `${value} tpm`)}
                  topErrorsData={getTopServices(filteredServices, 'error_count', String)}
                />
              )}

              {activeView === 'explorer' && (
                <>
                  <ExplorerAccordion
                    traceMetrics={{
                      count: traceSummary?.requests,
                      countTrend: traceHistory.map((step) => step.requests),
                      avgDuration: traceSummary?.avg_latency_ms,
                      durationTrend: traceHistory.map((step) => step.avg_latency_ms),
                      errors: traceSummary?.errors,
                      errorTrend: traceHistory.map((step) => step.errors),
                    }}
                    traces={tracesData.map((trace) => ({
                      id: trace.trace_id,
                      timestamp: trace.timestamp,
                      serviceName: trace.service,
                      serviceType: 'service',
                      resource: trace.endpoint,
                      duration: trace.duration_ms,
                      spans: 1, // a request is measured as a whole
                      status:
                        trace.status_code >= 200 && trace.status_code < 300
                          ? 'success'
                          : trace.status_code >= 400
                            ? 'error'
                            : 'warning',
                    }))}
                    onTraceClick={handleTraceClick}
                    hasDateRange={hasDateRange}
                  />
                  <div style={{ padding: '16px 24px' }}>
                    <Pagination
                      currentPage={pagination.page}
                      totalItems={pagination.total_count}
                      pageSize={pagination.limit}
                      onPageChange={(page) => setPagination((prev) => ({ ...prev, page }))}
                      onPageSizeChange={(limit) => setPagination((prev) => ({ ...prev, limit, page: 1 }))}
                    />
                  </div>
                </>
              )}

              {activeView === 'analytics' && (
                <AnalyticsAccordion
                  performanceData={{
                    requestRate: analyticsHistory.map((step) => (step.requests == null ? null : step.requests / stepMinutes)),
                    responseTime: analyticsHistory.map((step) => step.avg_latency_ms),
                    errorRate: analyticsHistory.map((step) => step.error_rate),
                  }}
                  averages={analyticsData?.averages}
                  hasDateRange={hasDateRange}
                  distributionData={analyticsData?.distributionData}
                  topServices={(analyticsData?.top_endpoints || []).map((endpoint) => ({
                    name: endpoint.endpoint,
                    type: 'endpoint',
                    requests: endpoint.count,
                    avgLatency: endpoint.avg_latency,
                    errorRate: endpoint.error_rate,
                    throughput: endpoint.throughput,
                  }))}
                />
              )}
            </>
          )}
        </div>
      </div>

      <FilterSidebar
        isOpen={showFilterSidebar}
        onClose={() => setShowFilterSidebar(false)}
        title="APM Filters"
        filters={dynamicFilters}
        filterValues={filters}
        onFilterChange={handleFilterChange}
        onReset={handleResetFilters}
      />
    </div>
  );
};
