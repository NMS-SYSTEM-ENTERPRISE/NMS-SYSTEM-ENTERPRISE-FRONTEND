import { Suspense } from 'react';
import Screen from '@/screens/virtualization/alarms';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
