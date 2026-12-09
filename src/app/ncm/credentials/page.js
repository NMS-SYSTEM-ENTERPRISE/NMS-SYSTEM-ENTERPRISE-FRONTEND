import { Suspense } from 'react';
import Screen from '@/screens/ncm/credentials';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
