import { Suspense } from 'react';
import Screen from '@/screens/virtualization/networks';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
