'use client';

import Link from 'next/link';
import { Icon } from '@iconify/react';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { useDeploymentMode } from '@/hooks/use-deployment-mode';
import { formatTimesInText } from '@/utils/time';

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
  const isAdmin = useIsAdmin();
  if (!isClient || !status) return null;

  const licenseStatus = status.status;
  const isInvalid = status.active === false;
  const isDanger = isInvalid || licenseStatus === 'GRACE' || licenseStatus === 'READ_ONLY';
  if (!isDanger && !status.warning) return null;

  let text = formatTimesInText(status.message);
  if (!text && licenseStatus === 'TRIAL') text = `Free trial: ${status.trial?.days_remaining} day(s) left.`;
  if (!text && isInvalid) text = 'The license of this server is not valid.';
  // Once licensed, only administrators can change the license
  const canChange = isAdmin !== false || isInvalid || !status.activated;
  const action = canChange && (licenseStatus === 'TRIAL' || isInvalid || licenseStatus === 'GRACE' || licenseStatus === 'READ_ONLY') ? 'Activate / import license' : 'License details';
  const href = action === 'License details' ? '/settings/license-info' : '/setup';

  const color = isDanger ? 'var(--color-danger)' : 'var(--color-warning)';
  const icon = licenseStatus === 'TRIAL' ? 'mdi:timer-sand' : licenseStatus === 'READ_ONLY' ? 'mdi:lock-outline' : isDanger ? 'mdi:shield-alert' : 'mdi:calendar-alert';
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
        background: isDanger ? 'rgba(239, 68, 68, 0.12)' : 'rgba(234, 179, 8, 0.12)',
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
