'use client';

import Link from 'next/link';
import { Icon } from '@iconify/react';
import { useDeploymentMode } from '@/hooks/use-deployment-mode';

/**
 * Client servers only:
 *   TRIAL      amber: days left in the free trial, link to activate
 *   ACTIVE     amber when the API reports a warning (expires within 30 days)
 *   GRACE      red: expired, still working until the grace end
 *   READ_ONLY  red: expired, view only
 *   not active red (normally the setup screen is shown instead)
 */
export const LicenseBanner = () => {
  const { isClient, status } = useDeploymentMode();
  if (!isClient || !status) return null;

  const st = status.status;
  const invalid = status.active === false;
  const danger = invalid || st === 'GRACE' || st === 'READ_ONLY';
  if (!danger && !status.warning) return null;

  let text = status.message;
  if (!text && st === 'TRIAL') text = `Free trial: ${status.trial?.days_remaining} day(s) left.`;
  if (!text && invalid) text = 'The license of this server is not valid.';
  const action = st === 'TRIAL' || invalid || st === 'GRACE' || st === 'READ_ONLY' ? 'Activate / import license' : 'License details';
  const href = action === 'License details' ? '/settings/license-info' : '/setup';

  const color = danger ? 'var(--color-danger)' : 'var(--color-warning)';
  const icon = st === 'TRIAL' ? 'mdi:timer-sand' : st === 'READ_ONLY' ? 'mdi:lock-outline' : danger ? 'mdi:shield-alert' : 'mdi:calendar-alert';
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
        background: danger ? 'rgba(239, 68, 68, 0.12)' : 'rgba(234, 179, 8, 0.12)',
        borderBottom: `1px solid ${color}`,
        flexShrink: 0,
      }}
    >
      <Icon icon={icon} width={18} />
      <span style={{ flex: 1 }}>{text}</span>
      <Link href={href} style={{ color, textDecoration: 'underline', whiteSpace: 'nowrap' }}>
        {action}
      </Link>
    </div>
  );
};
