import { AdminProvider } from '@/screens/ncm/shared/admin';

/** The NCM settings use the NCM components, which need to know whether the user is an administrator. */
export default function NcmSettingsLayout({ children }) {
  return <AdminProvider>{children}</AdminProvider>;
}
