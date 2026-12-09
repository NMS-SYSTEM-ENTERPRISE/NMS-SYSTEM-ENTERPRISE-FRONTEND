import { Suspense } from 'react';
import Deployments from '@/screens/ncm/deployments';
import Rollback from '@/screens/ncm/rollback';

// TEMPORARY until the v2 Jobs screen lands: ?tab=restores shows restores, otherwise deployments.
export default async function Page({ searchParams }) {
  const sp = (await searchParams) || {};
  const tab = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  return (
    <Suspense fallback={null}>
      {tab === 'restores' ? <Rollback /> : <Deployments />}
    </Suspense>
  );
}
