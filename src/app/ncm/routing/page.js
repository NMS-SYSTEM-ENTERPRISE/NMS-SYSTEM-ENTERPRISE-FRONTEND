import { ForwardPage } from '@/components/layout/forward-page';

// Old address (bookmarks): this page is in Settings now
export default async function Page({ searchParams }) {
  const query = new URLSearchParams(await searchParams);
  return <ForwardPage to={`/settings/ncm/routing?${query}`} />;
}
