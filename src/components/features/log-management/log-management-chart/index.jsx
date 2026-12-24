'use client';

import * as echarts from '@/lib/echarts';
import { useEffect, useRef } from 'react';
import sharedStyles from '@/components/features/log-management/shared/styles.module.css';

/** Fills the box around it. */
export const LogManagementChart = ({ option }) => {
  const chartRef = useRef(null);

  useEffect(() => {
    const chart = echarts.init(chartRef.current);
    chart.setOption(option);
    // The box also changes size when a side menu opens or closes
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(chartRef.current);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [option]);

  return <div ref={chartRef} className={sharedStyles.chartBox} />;
};
