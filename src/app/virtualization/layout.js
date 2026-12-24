import { AdminProvider } from '@/screens/ncm/shared/admin';
import { VCenterProvider } from '@/screens/virtualization/shared/vcenters';

/** Every Virtualization page knows the vCenters, the chosen one and whether the user is an administrator. */
export default function VirtualizationLayout({ children }) {
  return (
    <AdminProvider>
      <VCenterProvider>{children}</VCenterProvider>
    </AdminProvider>
  );
}
