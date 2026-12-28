import { Suspense } from 'react';
import Screen from '@/screens/settings/ncm/compliance-policies';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
