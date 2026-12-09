import { Suspense } from 'react';
import Screen from '@/screens/ncm/schedules';

// Backup Schedules is its own page (spec v2 §5.6).
export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
