import { Suspense } from 'react';
import Screen from '@/screens/virtualization/hosts';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
