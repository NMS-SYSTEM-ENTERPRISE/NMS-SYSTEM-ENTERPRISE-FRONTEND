import { Suspense } from 'react';
import Screen from '@/screens/virtualization/topology';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
