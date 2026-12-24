'use client';

import * as echarts from '@/lib/echarts';
import { useEffect, useRef } from 'react';
import sharedStyles from '@/components/features/alerts/shared/styles.module.css';

/** One chart. It draws when it is on the page, and again when its option or size changes. */
export const AlertChart = ({ option }) => {
  const box = useRef(null);
  const chart = useRef(null);

  useEffect(() => {
    chart.current = echarts.init(box.current);
    const observer = new ResizeObserver(() => chart.current?.resize());
    observer.observe(box.current);
    return () => {
      observer.disconnect();
      chart.current.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    chart.current.setOption(option, true);
  }, [option]);

  return <div ref={box} className={sharedStyles.chartBox} />;
};
