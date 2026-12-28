import { Suspense } from 'react';
import Screen from '@/screens/settings/ncm/backup-schedules';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
