import { Suspense } from 'react';
import Screen from '@/screens/ncm/overview';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
