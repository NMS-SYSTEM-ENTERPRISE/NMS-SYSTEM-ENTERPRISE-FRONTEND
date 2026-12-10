'use client';

import Link from 'next/link';
import { Icon } from '@iconify/react';
import { useDeploymentMode } from '@/hooks/use-deployment-mode';

const WARN_DAYS = 15;

/** Client servers only: red bar when the license is not valid, amber bar shortly before it expires. */
export const LicenseBanner = () => {
  const { isClient, status } = useDeploymentMode();
  if (!isClient || !status) return null;

  const invalid = status.active === false;
  const days = status.days_remaining;
  if (!invalid && (days == null || days > WARN_DAYS)) return null;

  const color = invalid ? 'var(--color-danger)' : 'var(--color-warning)';
  return (
    <div
      role="alert"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '6px 16px',
        fontSize: 'var(--font-sm)',
        color,
        background: invalid ? 'rgba(239, 68, 68, 0.12)' : 'rgba(234, 179, 8, 0.12)',
        borderBottom: `1px solid ${color}`,
        flexShrink: 0,
      }}
    >
      <Icon icon={invalid ? 'mdi:shield-alert' : 'mdi:calendar-alert'} width={18} />
      <span style={{ flex: 1 }}>
        {invalid
          ? status.message || 'The license of this server is not valid. Contact your administrator.'
          : `The license of this server expires in ${days} day${days === 1 ? '' : 's'}. Contact your administrator to renew it.`}
      </span>
      <Link href="/settings/license-info" style={{ color, textDecoration: 'underline', whiteSpace: 'nowrap' }}>
        License details
      </Link>
    </div>
  );
};
