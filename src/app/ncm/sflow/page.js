import { Suspense } from 'react';
import Screen from '@/screens/ncm/sflow';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
