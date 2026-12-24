import { Suspense } from 'react';
import Deployments from '@/screens/ncm/deployments';
import Rollback from '@/screens/ncm/rollback';

export default async function Page({ searchParams }) {
  const { tab } = await searchParams;
  return (
    <Suspense fallback={null}>
      {tab === 'restores' ? <Rollback /> : <Deployments />}
    </Suspense>
  );
}
