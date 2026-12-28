import { Suspense } from 'react';
import { ForwardPage } from '@/components/layout/forward-page';
import Screen from '@/screens/ncm/compliance';

export default async function Page({ searchParams }) {
  const { tab } = await searchParams;
  // Old address (bookmarks): this part is in Settings now
  if (tab === 'policies') return <ForwardPage to="/settings/ncm/compliance-policies" />;
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
