import { Suspense } from 'react';
import Screen from '@/screens/settings/ncm/device-logins';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
