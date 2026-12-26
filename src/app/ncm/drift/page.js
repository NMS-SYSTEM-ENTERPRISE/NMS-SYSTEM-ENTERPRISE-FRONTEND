import { ForwardPage } from '@/components/layout/forward-page';

// Old address (bookmarks): the screen is called Changes
export default async function Page({ searchParams }) {
  const query = new URLSearchParams(await searchParams);
  return <ForwardPage to={`/ncm/changes?${query}`} />;
}
