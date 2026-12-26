'use client';

import * as echarts from '@/lib/echarts';
import { useEffect, useRef } from 'react';
import { getTimeLabelFormatter } from '@/hooks/log-management/log-management-chart-options';
import { TRAP_SEVERITY } from '@/utils/constants/trap-explorer';

const getCssVar = (name) => {
  if (typeof window === 'undefined') return '';
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
};

const withAlpha = (color, alpha) => {
  if (!color) return `rgba(0, 0, 0, ${alpha})`;
  if (color.startsWith('#')) {
    const hex = color.replace('#', '');
    const normalized = hex.length === 3
      ? hex.split('').map((char) => char + char).join('')
      : hex;
    const value = Number.parseInt(normalized, 16);
    const red = (value >> 16) & 255;
    const green = (value >> 8) & 255;
    const blue = value & 255;
    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
  }
  if (color.startsWith('rgb(')) {
    return color.replace('rgb(', 'rgba(').replace(')', `, ${alpha})`);
  }
  return color;
};

/** 'var(--x)' -> its value: a canvas cannot read CSS variables. */
const resolveCssColor = (color) => getCssVar(color.slice(4, -1)) || '#6b7280';

export const useTrapDashboardCharts = (trendsOpen, chartData) => {
  const volumeChartRef = useRef(null);
  const severityChartRef = useRef(null);
  const charts = useRef({});

  useEffect(() => {
    if (!trendsOpen || !chartData) return undefined;

    const timer = setTimeout(() => {
      drawVolumeChart();
      drawSeverityChart();
    }, 200);

    const handleResize = () => {
      Object.values(charts.current).forEach((c) => c?.resize());
    };

    window.addEventListener('resize', handleResize);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', handleResize);
      Object.values(charts.current).forEach((c) => c?.dispose());
      charts.current = {};
    };
  }, [trendsOpen, chartData]);

  const drawVolumeChart = () => {
    if (!volumeChartRef.current || !chartData) return;
    charts.current.volume?.dispose();

    const chart = echarts.init(volumeChartRef.current);
    charts.current.volume = chart;

    const cyan = getCssVar('--color-chart-cyan') || '#22d3ee';
    const border = getCssVar('--color-border') || 'rgba(255,255,255,0.05)';
    const muted = getCssVar('--color-text-muted') || '#94a3b8';
    const bgSecondary = getCssVar('--color-bg-secondary') || '#0b0f19';
    const textPrimary = getCssVar('--color-text-primary') || '#f3f4f6';
    const times = chartData.hours.map((hour) => hour.time);
    const formatLabel = getTimeLabelFormatter(times);

    chart.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: bgSecondary,
        borderColor: border,
        textStyle: { color: textPrimary, fontSize: 11 },
      },
      grid: { left: '0%', right: '0%', bottom: '0%', top: '10%', containLabel: true },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: times.map((time) => formatLabel(time)),
        axisLine: { lineStyle: { color: border } },
        axisLabel: { color: muted, fontSize: 10, alignMaxLabel: 'right' },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: border, type: 'dashed' } },
        axisLabel: { color: muted, fontSize: 10 },
      },
      series: [
        {
          name: 'Traps',
          type: 'line',
          smooth: true,
          showSymbol: times.length === 1, // one step alone would draw no line
          lineStyle: { width: 2, color: cyan },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: withAlpha(cyan, 0.15) },
              { offset: 1, color: 'transparent' },
            ]),
          },
          data: chartData.hours.map((hour) => hour.count),
        },
      ],
    });
  };

  const drawSeverityChart = () => {
    if (!severityChartRef.current || !chartData) return;
    charts.current.severity?.dispose();

    const chart = echarts.init(severityChartRef.current);
    charts.current.severity = chart;

    const bgPrimary = getCssVar('--color-bg-primary') || '#0b0f19';

    chart.setOption({
      tooltip: { trigger: 'item' },
      series: [
        {
          name: 'Severity',
          type: 'pie',
          radius: ['60%', '85%'],
          center: ['50%', '50%'],
          avoidLabelOverlap: false,
          itemStyle: { borderRadius: 4, borderColor: bgPrimary, borderWidth: 2 },
          label: { show: false },
          data: Object.entries(TRAP_SEVERITY).map(([key, { label, color }]) => ({
            value: chartData.severities[key],
            name: label,
            itemStyle: { color: resolveCssColor(color) },
          })),
        },
      ],
    });
  };

  return { volumeChartRef, severityChartRef };
};
