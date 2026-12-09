import { Suspense } from 'react';
import Screen from '@/screens/ncm/drift';

// TEMPORARY until the v2 Changes screen lands: shows the drift view.
export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
