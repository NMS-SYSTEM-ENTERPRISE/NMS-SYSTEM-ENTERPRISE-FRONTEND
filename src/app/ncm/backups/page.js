import { Suspense } from 'react';
import Screen from '@/screens/ncm/backups';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
