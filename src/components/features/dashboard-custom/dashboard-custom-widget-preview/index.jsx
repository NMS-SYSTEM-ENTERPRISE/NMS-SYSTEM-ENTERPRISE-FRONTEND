'use client';

import { Icon } from '@iconify/react';
import sharedStyles from '@/components/features/dashboard-custom/shared/styles.module.css';

/** Custom widgets have no data source yet */
export const DashboardCustomWidgetPreview = () => (
  <div className={sharedStyles.emptyState}>
    <Icon icon="mdi:database-off-outline" width={40} />
    <h3>No data</h3>
    <p>Custom widgets are not connected yet</p>
  </div>
);
