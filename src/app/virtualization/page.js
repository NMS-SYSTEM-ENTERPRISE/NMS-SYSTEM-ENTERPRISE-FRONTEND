import { Suspense } from 'react';
import Screen from '@/screens/virtualization/overview';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
