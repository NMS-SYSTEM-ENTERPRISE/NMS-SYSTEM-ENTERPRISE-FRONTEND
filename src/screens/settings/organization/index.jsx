'use client';

import { CentralOnly } from '@/components/features/settings/multi-tenant/central-only';
import { OrganizationContent } from '@/components/features/settings/organization/organization-content';
import { OrganizationScreenProvider } from '@/contexts/settings/organization/organization-screen-context';

const Organization = () => (
  <CentralOnly>
    <OrganizationScreenProvider>
      <OrganizationContent />
    </OrganizationScreenProvider>
  </CentralOnly>
);

export default Organization;
