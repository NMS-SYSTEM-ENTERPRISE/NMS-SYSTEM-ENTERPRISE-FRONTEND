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
  green: '--color-success',
};

const resolveColor = (token) => getCssVar(COLOR_TOKEN_MAP[token]) || '#06b6d4';

const DAY = 24 * 60 * 60 * 1000;

/** Charts of the Log Explorer, drawn from the `timeline` of the log summary. */
export const useLogManagementChartOptions = (timeline) => {
  return useMemo(() => {
    const muted = getCssVar('--color-text-secondary') || '#9ca3af';
    const border = getCssVar('--color-border') || '#374151';
    const text = getCssVar('--color-text-primary') || '#f3f4f6';
    const accentCyan = resolveColor('cyan');

    const steps = timeline || [];
    const daily = steps.length > 1 && new Date(steps[1].time) - new Date(steps[0].time) >= DAY;
    const stepLabel = (time) =>
      daily
        ? new Date(time).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
        : new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

    const lineChartOption = {
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(17, 24, 39, 0.9)',
        borderColor: border,
        textStyle: { color: text },
      },
      grid: { left: '24px', right: '32px', bottom: '24px', top: '32px', containLabel: true },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: steps.map((step) => stepLabel(step.time)),
        axisLabel: { color: muted, fontSize: 10, margin: 16 },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: muted, fontSize: 10 },
        splitLine: {
          lineStyle: { type: 'dashed', color: 'rgba(255,255,255,0.05)' },
        },
      },
      series: [
        {
          name: 'Events',
          type: 'line',
          smooth: 0.4,
          smoothMonotone: 'x',
          symbol: 'none',
          lineStyle: { color: accentCyan, width: 2 },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(6, 182, 212, 0.4)' },
              { offset: 1, color: 'rgba(6, 182, 212, 0.01)' },
            ]),
          },
          data: steps.map((step) => step.total),
        },
        {
          name: 'Warnings',
          type: 'line',
          smooth: 0.4,
          smoothMonotone: 'x',
          symbol: 'none',
          lineStyle: { color: resolveColor('green'), width: 2 },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(16, 185, 129, 0.3)' },
              { offset: 1, color: 'rgba(16, 185, 129, 0.01)' },
            ]),
          },
          data: steps.map((step) => step.warnings),
        },
        {
          name: 'Critical',
          type: 'line',
          smooth: 0.4,
          smoothMonotone: 'x',
          symbol: 'none',
          lineStyle: { color: resolveColor('violet'), width: 2 },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(192, 132, 252, 0.3)' },
              { offset: 1, color: 'rgba(192, 132, 252, 0.01)' },
            ]),
          },
          data: steps.map((step) => step.critical),
        }
      ],
    };

    const getSummarySparklineOption = (series, colorToken) => {
      let color = resolveColor(colorToken);
      if (colorToken === 'cyan') color = '#06b6d4';
      if (colorToken === 'violet') color = '#c084fc';
      if (colorToken === 'green') color = '#10b981';

      return {
        grid: { left: 4, right: 4, top: 6, bottom: 6 },
        xAxis: { type: 'category', show: false, boundaryGap: false },
        yAxis: { type: 'value', show: false, min: 0 },
        series: [
          {
            type: 'line',
            data: steps.map((step) => step[series]),
            smooth: 0.4,
            smoothMonotone: 'x',
            showSymbol: false,
            lineStyle: { width: 2, color },
            areaStyle: {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color },
                { offset: 1, color: 'transparent' },
              ]),
              opacity: 0.2,
            },
          },
        ],
      };
    };

    return { lineChartOption, getSummarySparklineOption };
  }, [timeline]);
};
