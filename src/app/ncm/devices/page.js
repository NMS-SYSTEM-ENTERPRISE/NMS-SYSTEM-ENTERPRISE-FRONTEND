import { Suspense } from 'react';
import Screen from '@/screens/ncm/devices';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
