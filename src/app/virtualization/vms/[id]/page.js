import { Suspense } from 'react';
import Screen from '@/screens/virtualization/vm-detail';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
