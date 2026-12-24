import { Suspense } from 'react';
import Screen from '@/screens/virtualization/vcenters';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
