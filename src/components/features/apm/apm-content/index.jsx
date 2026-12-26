'use client';

import { AnalyticsAccordion } from '@/components/features/apm/analytics-accordion';
import { ExplorerAccordion } from '@/components/features/apm/explorer-accordion';
import { ServiceAccordion } from '@/components/features/apm/service-accordion';
import sharedStyles from '@/components/features/apm/shared/styles.module.css';
import { Button } from '@/components/ui/button';
import { FilterSidebar } from '@/components/ui/filter-sidebar';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { ApmSkeleton } from '@/components/ui/skeleton-loaders/apm-skeleton';
import { useApm } from '@/hooks/apm';
import { getServiceStatusColor } from '@/utils/constants/apm/status-colors';
import {
  ANALYTICS_DISTRIBUTION_DATA,
  ANALYTICS_TOP_SERVICES,
  SIDEBAR_ITEMS,
} from '@/utils/dummy-data/apm';
import { formatDayTime } from '@/utils/time';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';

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
    filteredServices,
    filteredTraces,
    analyticsData,
    filterOptions,
    pagination,
    setPagination,
    isLoading,
    loadData,
    handleResetFilters,
  } = useApm();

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
          s.type || s.framework || '',
          s.status || '',
          s.responseTime ?? s.latency_ms ?? 0,
          s.throughput ?? s.throughput_tpm ?? 0,
          s.errorCount ?? s.error_count ?? 0,
          s.error_rate ?? 0,
        ]),
      ];
    } else if (activeView === 'explorer') {
      rows = [
        ['Trace ID', 'Timestamp', 'Service', 'Endpoint', 'Duration (ms)', 'Spans', 'Status'],
        ...filteredTraces.map((t) => [
          t.trace_id || '',
          formatDayTime(t.timestamp, { seconds: true }),
          t.service || '',
          t.endpoint || '',
          t.duration_ms ?? 0,
          t.spans_count ?? 1,
          t.status || '',
        ]),
      ];
    } else {
      const hist = analyticsData?.history || [];
      rows = [
        ['Timestamp', 'Requests', 'Avg Latency (ms)', 'Error Rate (%)'],
        ...hist.map((h) => [
          formatDayTime(h.timestamp, { seconds: true }),
          h.requests ?? 0,
          h.avg_latency_ms ?? 0,
          h.error_rate ?? 0,
        ]),
      ];
    }
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `apm_${activeView}_${new Date().toISOString().split('T')[0]}.csv`;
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
                onClick={loadData}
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
          ) : (
            <>
              {activeView === 'services' && (
                <ServiceAccordion
                  servicesData={filteredServices.map((service) => ({
                    name: service.name,
                    type: service.type || service.framework || 'Service',
                    latency: service.responseTime ?? service.latency_ms ?? 0,
                    throughput: service.throughput ?? service.throughput_tpm ?? 0,
                    errors: service.errorCount ?? service.error_count ?? 0,
                    trend: service.responseTimeTrend,
                    color: getServiceStatusColor(service.status),
                  }))}
                  topLatencyData={[...filteredServices]
                    .sort((a, b) => (b.responseTime ?? b.latency_ms ?? 0) - (a.responseTime ?? a.latency_ms ?? 0))
                    .slice(0, 5)
                    .map((service) => ({
                      name: service.name,
                      endpoint: service.type || service.framework || 'Service',
                      value: `${Number(service.responseTime ?? service.latency_ms ?? 0).toFixed(2)} ms`,
                      sparkline: service.responseTimeTrend,
                    }))}
                  topThroughputData={[...filteredServices]
                    .sort((a, b) => (b.throughput ?? b.throughput_tpm ?? 0) - (a.throughput ?? a.throughput_tpm ?? 0))
                    .slice(0, 5)
                    .map((service) => ({
                      name: service.name,
                      endpoint: service.type || service.framework || 'Service',
                      value: `${service.throughput ?? service.throughput_tpm ?? 0} tpm`,
                      sparkline: service.throughputTrend,
                    }))}
                  topErrorsData={[...filteredServices]
                    .sort((a, b) => (b.errorCount ?? b.error_count ?? 0) - (a.errorCount ?? a.error_count ?? 0))
                    .slice(0, 5)
                    .map((service) => ({
                      name: service.name,
                      endpoint: service.type || service.framework || 'Service',
                      value: String(service.errorCount ?? service.error_count ?? 0),
                      sparkline: service.errorTrend,
                    }))}
                />
              )}

              {activeView === 'explorer' && (
                <>
                  <ExplorerAccordion
                    traceMetrics={(() => {
                      const hist = analyticsData?.history || [];
                      const overview = analyticsData?.overview;
                      const toLine = (vals, fallback) =>
                        vals.length === 1 ? [vals[0], vals[0]] : vals.length > 1 ? vals : fallback;
                      return {
                        count: overview?.total_requests ?? 0,
                        countTrend: toLine(hist.map((h) => h.requests), [0, 0]),
                        avgDuration: (hasDateRange ? analyticsData?.averages?.avg_latency_ms : undefined) ?? overview?.p95_latency_ms ?? 0,
                        durationTrend: toLine(hist.map((h) => h.avg_latency_ms), [0, 0]),
                        errors: overview?.total_errors
                          ?? Math.round((overview?.total_requests || 0) * (hist[hist.length - 1]?.error_rate || 0) / 100),
                        errorTrend: toLine(hist.map((h) => h.error_rate), [0, 0]),
                      };
                    })()}
                    traces={filteredTraces.map((trace) => ({
                      id: trace.trace_id,
                      timestamp: trace.timestamp,
                      serviceName: trace.service,
                      serviceType: 'service',
                      resource: trace.endpoint,
                      duration: trace.duration_ms,
                      spans: 1, // backend doesn't provide spans count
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
                  performanceData={(() => {
                    const hist = analyticsData?.history || [];
                    const toLine = (vals) =>
                      vals.length === 1 ? [vals[0], vals[0]] : vals.length > 1 ? vals : [0, 0];
                    return {
                      requestRate: toLine(hist.map((h) => h.requests ?? 0)),
                      responseTime: toLine(hist.map((h) => h.avg_latency_ms ?? 0)),
                      errorRate: toLine(hist.map((h) => h.error_rate ?? 0)),
                    };
                  })()}
                  averages={analyticsData?.averages}
                  hasDateRange={hasDateRange}
                  distributionData={
                    analyticsData?.distributionData ||
                    (hasDateRange ? null : ANALYTICS_DISTRIBUTION_DATA)
                  }
                  topServices={
                    analyticsData?.top_endpoints ? analyticsData.top_endpoints.map(ep => ({
                      name: ep.endpoint,
                      type: 'endpoint',
                      requests: ep.count,
                      avgLatency: ep.avg_latency,
                      errorRate: ep.error_rate ?? 0,
                      throughput: ep.throughput ?? 0,
                    })) : hasDateRange ? [] : ANALYTICS_TOP_SERVICES
                  }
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
        onApply={(appliedFilters) => {
          setSearchQuery(appliedFilters.search || '');
        }}
        onReset={handleResetFilters}
      />
    </div>
  );
};
