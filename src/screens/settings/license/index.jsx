'use client';

import { CentralOnly } from '@/components/features/settings/multi-tenant/central-only';
import { LicenseContent } from '@/components/features/settings/license/license-content';
import { LicenseScreenProvider } from '@/contexts/settings/license/license-screen-context';

const License = () => (
  <CentralOnly>
    <LicenseScreenProvider>
      <LicenseContent />
    </LicenseScreenProvider>
  </CentralOnly>
);

export default License;
