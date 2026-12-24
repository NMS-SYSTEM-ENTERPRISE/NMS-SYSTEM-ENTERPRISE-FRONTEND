import { AdminProvider } from '@/screens/ncm/shared/admin';

/** Every NCM page knows whether the user is an administrator. */
export default function NcmLayout({ children }) {
  return <AdminProvider>{children}</AdminProvider>;
}
