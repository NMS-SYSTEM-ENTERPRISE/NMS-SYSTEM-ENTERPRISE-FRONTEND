import { Suspense } from 'react';
import Screen from '@/screens/virtualization/datastores';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
