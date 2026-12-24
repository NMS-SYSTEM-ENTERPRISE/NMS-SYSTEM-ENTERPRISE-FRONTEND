'use client';

import * as echarts from '@/lib/echarts';
import { useMemo } from 'react';

const getCssVar = (name) => {
  if (typeof window === 'undefined') return '';
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
};

const COLOR_TOKEN_MAP = {
  cyan: '--color-chart-cyan',
  violet: '--color-chart-violet',
  rose: '--audit-accent-rose',
  sky: '--audit-accent-sky',
  green: '--color-success',
  danger: '--color-danger',
  muted: '--color-text-muted',
};

const resolveColor = (token) => getCssVar(COLOR_TOKEN_MAP[token]) || (token === 'muted' ? '#374151' : '#06b6d4');

/** Charts of the Activity Logs, drawn from /audit-logs/analytics (every log that matches the search). */
export const useAuditChartOptions = (analyticsData) => {
  return useMemo(() => {
    const bg = getCssVar('--audit-content-bg') || getCssVar('--color-bg-primary') || '#0b0f19';
    const border = getCssVar('--color-border') || 'rgba(255,255,255,0.1)';
    const text = getCssVar('--color-text-primary') || '#f3f4f6';
    const muted = getCssVar('--color-text-muted') || '#6b7280';
    const colors = ['cyan', 'violet', 'rose', 'sky', 'green'];

    const withColor = (items) =>
      (items || []).map((item, idx) => ({
        name: item.name,
        value: item.count,
        colorToken: colors[idx % colors.length],
      }));
    const pieData = withColor(analyticsData?.top_modules);
    const userActivityData = withColor(analyticsData?.top_users);
    const actionData = withColor(analyticsData?.top_actions);
    const trendData = analyticsData?.trend || [];

    const auditEventOption = {
      tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(11, 15, 25, 0.9)',
        borderColor: border,
        textStyle: { color: text, fontSize: 11 },
      },
      series: [
        {
          name: 'Modules',
          type: 'pie',
          radius: ['60%', '85%'],
          avoidLabelOverlap: false,
          itemStyle: { borderRadius: 6, borderColor: bg, borderWidth: 3 },
          label: { show: false, position: 'center' },
          emphasis: {
            label: {
              show: true,
              fontSize: 14,
              fontWeight: '900',
              color: text,
              formatter: '{b}\n{d}%',
            },
          },
          labelLine: { show: false },
          data: pieData.length > 0 ? pieData.map((item) => ({
            value: item.value,
            name: item.name,
            itemStyle: { color: resolveColor(item.colorToken) },
          })) : [{ value: 1, name: 'No Data', itemStyle: { color: resolveColor('muted') } }],
        },
      ],
    };

    const userActivityOption = {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: 'rgba(11, 15, 25, 0.95)',
        borderColor: border,
        textStyle: { color: text, fontSize: 11 },
      },
      grid: { left: '2%', right: '12%', top: '0%', bottom: '0%', containLabel: true },
      xAxis: { type: 'value', show: false },
      yAxis: {
        type: 'category',
        data: userActivityData.map((d) => d.name).reverse(), // ECharts bar charts are drawn bottom up
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: muted, fontSize: 11, fontWeight: '700', width: 80, overflow: 'truncate' },
      },
      series: [
        {
          name: 'Logs',
          type: 'bar',
          barWidth: 10,
          itemStyle: {
            color: resolveColor('violet'),
            borderRadius: [0, 4, 4, 0],
          },
          label: {
            show: true,
            position: 'right',
            color: text,
            fontSize: 11,
            fontWeight: '800',
            fontFamily: 'var(--font-geist-mono), monospace',
            offset: [10, 0],
            formatter: '{c}',
          },
          data: userActivityData.map((d) => d.value).reverse(),
        },
      ],
    };

    const actionDistributionOption = {
      tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(11, 15, 25, 0.9)',
        borderColor: border,
        textStyle: { color: text, fontSize: 11 },
      },
      series: [
        {
          name: 'Operations',
          type: 'pie',
          radius: ['20%', '85%'],
          roseType: 'area',
          itemStyle: { borderRadius: 6, borderColor: bg, borderWidth: 2 },
          label: {
            show: true,
            color: muted,
            fontSize: 10,
            formatter: '{b}\n{c}',
          },
          labelLine: { length: 10, length2: 10, lineStyle: { color: border } },
          data: actionData.length > 0 ? actionData.map((item) => ({
            value: item.value,
            name: item.name,
            itemStyle: { color: resolveColor(item.colorToken) },
          })) : [{ value: 1, name: 'No Data', itemStyle: { color: resolveColor('muted') } }],
        },
      ],
    };

    const eventTimelineOption = {
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(11, 15, 25, 0.95)',
        borderColor: border,
        textStyle: { color: text, fontSize: 11 },
      },
      grid: { left: '2%', right: '5%', top: '10%', bottom: '5%', containLabel: true },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: trendData.map((d) => new Date(d.day).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })),
        axisLine: { lineStyle: { color: border } },
        axisTick: { show: false },
        axisLabel: { color: muted, fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: border, type: 'dashed' } },
        axisLabel: { color: muted, fontSize: 10 },
      },
      series: [
        {
          name: 'Events',
          type: 'line',
          smooth: true,
          smoothMonotone: 'x',
          showSymbol: false,
          itemStyle: { color: resolveColor('cyan') },
          lineStyle: { width: 3, color: resolveColor('cyan') },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: resolveColor('cyan') },
              { offset: 1, color: 'transparent' },
            ]),
            opacity: 0.2,
          },
          data: trendData.map(d => d.count),
        },
      ],
    };

    const getSparklineOption = (data, colorToken) => {
      const color = resolveColor(colorToken);
      return {
        grid: { left: 0, right: 0, top: 0, bottom: 0 },
        xAxis: { type: 'category', show: false },
        yAxis: { type: 'value', show: false, min: 0 },
        series: [
          {
            type: 'line',
            data,
            smooth: true,
            smoothMonotone: 'x',
            showSymbol: false,
            lineStyle: { width: 2, color },
            areaStyle: {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color },
                { offset: 1, color: 'transparent' },
              ]),
              opacity: 0.1,
            },
          },
        ],
      };
    };

    const totalEvents = analyticsData?.total_events || 0;
    const legendData = pieData.map((item) => ({
      label: item.name,
      colorToken: item.colorToken,
      percent: `${Math.round((item.value / (totalEvents || 1)) * 100)}%`,
    }));

    // `spark` = the same number per day
    const summaryMetrics = [
      { id: 'total', label: 'TOTAL EVENTS', value: totalEvents.toLocaleString(), colorToken: 'sky', spark: trendData.map((d) => d.count) },
      { id: 'success', label: 'SUCCESSFUL LOGS', value: (analyticsData?.success_events || 0).toLocaleString(), colorToken: 'green', spark: trendData.map((d) => d.count - d.failures) },
      { id: 'failures', label: 'FAILURES', value: (analyticsData?.failure_events || 0).toLocaleString(), colorToken: 'danger', spark: trendData.map((d) => d.failures) },
    ];

    return {
      auditEventOption,
      userActivityOption,
      actionDistributionOption,
      eventTimelineOption,
      getSparklineOption,
      legendData,
      summaryMetrics,
    };
  }, [analyticsData]);
};
