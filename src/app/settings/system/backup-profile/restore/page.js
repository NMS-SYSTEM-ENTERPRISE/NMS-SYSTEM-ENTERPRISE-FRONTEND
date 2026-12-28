import { ForwardPage } from '@/components/layout/forward-page';

// Old address: the backups are listed in Backup Profile
export default function Page() {
  return <ForwardPage to="/settings/system/backup-profile" />;
}
