'use client';

import * as echarts from '@/lib/echarts';
import { useEffect, useRef } from 'react';
import sharedStyles from '@/components/features/alerts/shared/styles.module.css';

/** One chart. It draws when it is on the page, and again when its option or size changes. */
export const AlertChart = ({ option }) => {
  const containerRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    chartRef.current = echarts.init(containerRef.current);
    const observer = new ResizeObserver(() => chartRef.current?.resize());
    observer.observe(containerRef.current);
    return () => {
      observer.disconnect();
      chartRef.current.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    chartRef.current.setOption(option, true);
  }, [option]);

  return <div ref={containerRef} className={sharedStyles.chartBox} />;
};
