'use client';

import Link from 'next/link';
import { LockedPage } from '@/components/layout/locked-page';
import { MODULE_LABELS, moduleForPath } from '@/utils/constants/license-modules';

/** Shown instead of a page whose module is not included in this server's license. */
export const ModuleNotLicensed = ({ pathname }) => (
  <LockedPage
    title={`${MODULE_LABELS[moduleForPath(pathname)] || 'This module'} is not included in your license`}
    text="Contact your NMS administrator to add this module to your license."
  >
    <Link href="/settings/license-info" style={{ color: 'var(--color-accent-blue)', fontSize: 'var(--font-sm)' }}>
      View your license
    </Link>
  </LockedPage>
);
