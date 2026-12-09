import { Suspense } from 'react';
import Screen from '@/screens/ncm/routing';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
