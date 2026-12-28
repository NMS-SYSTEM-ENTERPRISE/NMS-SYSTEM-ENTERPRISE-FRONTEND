import { Suspense } from 'react';
import { ForwardPage } from '@/components/layout/forward-page';
import Screen from '@/screens/ncm/drift';

export default async function Page({ searchParams }) {
  const { baseline_policy } = await searchParams;
  // Old address (bookmarks): this part is in Settings now
  if (baseline_policy) return <ForwardPage to="/settings/ncm/baseline-policy" />;
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
