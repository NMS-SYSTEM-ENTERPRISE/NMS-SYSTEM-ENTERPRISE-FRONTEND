'use client';

import Link from 'next/link';
import { Icon } from '@iconify/react';
import { MODULE_LABELS, moduleForPath } from '@/utils/constants/license-modules';

/** Shown instead of a page whose module is not included in this server's license. */
export const ModuleNotLicensed = ({ pathname }) => {
  const key = moduleForPath(pathname);
  const label = MODULE_LABELS[key] || 'This module';
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        padding: 32,
        textAlign: 'center',
        color: 'var(--color-text-secondary)',
      }}
    >
      <Icon icon="mdi:lock-outline" width={48} style={{ color: 'var(--color-text-muted)' }} />
      <h2 style={{ margin: 0, color: 'var(--color-text-primary)', fontSize: 'var(--font-xl)' }}>
        {label} is not included in your license
      </h2>
      <p style={{ margin: 0, maxWidth: 460, fontSize: 'var(--font-sm)' }}>
        Contact your NMS administrator to add this module to your license.
      </p>
      <Link href="/settings/license-info" style={{ color: 'var(--color-accent-blue)', fontSize: 'var(--font-sm)' }}>
        View your license
      </Link>
    </div>
  );
};
