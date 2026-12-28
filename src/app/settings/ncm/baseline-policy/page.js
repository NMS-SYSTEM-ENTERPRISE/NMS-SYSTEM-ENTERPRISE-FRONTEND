import { Suspense } from 'react';
import Screen from '@/screens/settings/ncm/baseline-policy';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
