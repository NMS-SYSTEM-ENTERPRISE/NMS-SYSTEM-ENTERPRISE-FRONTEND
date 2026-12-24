'use client';

import * as echarts from '@/lib/echarts';
import { useEffect, useRef } from 'react';
import { formatShortDay } from '@/utils/time';

const getCssVar = (varName) => {
  if (typeof window === 'undefined') return '';
  return getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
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

export const useSloDetailCharts = ({ sloData, openSections }) => {
  const trendChartRef = useRef(null);
  const burndownChartRef = useRef(null);
  const burnRateChartRef = useRef(null);
  const charts = useRef({});

  useEffect(() => {
    if (!sloData) return undefined;

    const timer = setTimeout(() => {
      if (openSections.overview) drawTrendChart();
      if (openSections.metrics) {
        drawBurndownChart();
        drawBurnRateChart();
      }
    }, 200);

    const handleResize = () => {
      Object.values(charts.current).forEach((chart) => chart?.resize());
    };

    window.addEventListener('resize', handleResize);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', handleResize);
      Object.values(charts.current).forEach((chart) => chart?.dispose());
      charts.current = {};
    };
  }, [openSections, sloData]);

  const drawTrendChart = () => {
    if (!trendChartRef.current) return;
    charts.current.trend?.dispose();

    const chart = echarts.init(trendChartRef.current);
    charts.current.trend = chart;

    const { trend } = sloData;
    const times = trend.map((point) => formatShortDay(point.day));
    const values = trend.map((point) => point.value);
    const lowest = Math.min(sloData.target, ...values.filter((value) => value !== null));

    const cyanColor = getCssVar('--color-chart-cyan') || '#06b6d4';
    const warningColor = getCssVar('--color-warning') || '#f59e0b';
    const borderColor = getCssVar('--color-border') || '#1f2937';
    const mutedColor = getCssVar('--color-text-muted') || '#6b7280';
    const bgSecondary = getCssVar('--color-bg-secondary') || '#111827';
    const textPrimary = getCssVar('--color-text-primary') || '#e4e7eb';

    chart.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'cross', label: { backgroundColor: borderColor } },
        backgroundColor: bgSecondary,
        borderColor,
        textStyle: { color: textPrimary, fontSize: 11 },
        formatter: (params) => {
          let res = `<div class="slo-chart-tooltip-header">${params[0].axisValue}</div>`;
          params.forEach((param) => {
            if (param.value !== null && param.value !== undefined) {
              res += `<div class="slo-chart-tooltip-row">
                <span class="slo-chart-tooltip-dot" style="background:${param.color}"></span>
                <span class="slo-chart-tooltip-label">${param.seriesName}</span>
                <span class="slo-chart-tooltip-value">${param.value}%</span>
              </div>`;
            }
          });
          return res;
        },
      },
      grid: { left: 0, right: 80, top: 20, bottom: 20, containLabel: true },
      xAxis: {
        type: 'category',
        data: times,
        axisLabel: { color: mutedColor, fontSize: 9 },
        axisLine: { lineStyle: { color: borderColor } },
        boundaryGap: false,
      },
      yAxis: {
        type: 'value',
        // The lowest day is always visible
        min: Math.max(0, Math.floor(lowest - (100 - lowest) * 0.2)),
        max: 100,
        splitLine: { lineStyle: { color: borderColor, type: 'dashed' } },
        axisLabel: { color: mutedColor, fontSize: 9, formatter: '{value}%' },
      },
      series: [
        {
          name: sloData.sloType,
          type: 'line',
          symbolSize: 6,
          itemStyle: { color: cyanColor },
          data: values,
          lineStyle: { width: 3, color: cyanColor },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: withAlpha(cyanColor, 0.2) },
              { offset: 1, color: 'transparent' },
            ]),
          },
          markLine: {
            symbol: 'none',
            data: [{ yAxis: sloData.target, name: 'Target' }],
            lineStyle: { color: warningColor, type: 'dashed', opacity: 0.6 },
            label: {
              position: 'end',
              formatter: `Target ${sloData.target}%`,
              fontSize: 9,
              color: warningColor,
            },
          },
        },
      ],
    });
  };

  const drawBurndownChart = () => {
    if (!burndownChartRef.current) return;
    charts.current.burndown?.dispose();

    const chart = echarts.init(burndownChartRef.current);
    charts.current.burndown = chart;

    const labels = sloData.burndown.map((point) => formatShortDay(point.day));
    const values = sloData.burndown.map((point) => point.value);

    const lineColor = getCssVar('--color-chart-cyan') || '#06b6d4';
    const mutedColor = getCssVar('--color-text-muted') || '#6b7280';
    const borderColor = getCssVar('--color-border') || '#1f2937';
    const bgSecondary = getCssVar('--color-bg-secondary') || '#111827';
    const textPrimary = getCssVar('--color-text-primary') || '#e4e7eb';

    chart.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: bgSecondary,
        borderColor,
        textStyle: { color: textPrimary, fontSize: 10 },
      },
      grid: { left: 5, right: 5, top: 10, bottom: 0, containLabel: true },
      xAxis: {
        type: 'category',
        data: labels,
        axisLabel: { color: mutedColor, fontSize: 8 },
        axisLine: { lineStyle: { color: borderColor } },
      },
      yAxis: {
        type: 'value',
        splitLine: { show: false },
        axisLabel: { color: mutedColor, fontSize: 8 },
      },
      series: [
        {
          name: 'Budget left (%)',
          type: 'line',
          data: values,
          symbolSize: 5,
          itemStyle: { color: lineColor },
          lineStyle: { width: 2, color: lineColor },
          areaStyle: { color: withAlpha(lineColor, 0.1) },
        },
      ],
    });
  };

  const drawBurnRateChart = () => {
    if (!burnRateChartRef.current) return;
    charts.current.burnrate?.dispose();

    const chart = echarts.init(burnRateChartRef.current);
    charts.current.burnrate = chart;

    const dangerColor = getCssVar('--color-danger') || '#ef4444';
    const primaryBlue = getCssVar('--color-accent-blue') || '#3b82f6';
    const bgSecondary = getCssVar('--color-bg-secondary') || '#111827';
    const borderColor = getCssVar('--color-border') || '#1f2937';
    const textPrimary = getCssVar('--color-text-primary') || '#e4e7eb';

    const series = sloData.burnRateSeries;
    const data = series.map((point) => point.value);

    chart.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: bgSecondary,
        borderColor,
        textStyle: { color: textPrimary, fontSize: 10 },
      },
      grid: { left: 5, right: 5, top: 10, bottom: 0, containLabel: true },
      xAxis: {
        type: 'category',
        data: series.map((point) => formatShortDay(point.day)),
        axisLabel: { show: false },
        axisLine: { show: false },
      },
      yAxis: {
        type: 'value',
        splitLine: { show: false },
        axisLabel: { show: false },
      },
      series: [
        {
          name: 'Burn rate',
          type: 'bar',
          data,
          itemStyle: {
            borderRadius: [2, 2, 0, 0],
            color: (p) => (p.data > 1 ? dangerColor : primaryBlue),
          },
          barWidth: '60%',
        },
      ],
    });
  };

  return { trendChartRef, burndownChartRef, burnRateChartRef };
};
