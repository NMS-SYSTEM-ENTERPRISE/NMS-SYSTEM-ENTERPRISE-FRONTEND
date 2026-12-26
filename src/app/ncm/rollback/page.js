import { ForwardPage } from '@/components/layout/forward-page';

// Old address (bookmarks): rollbacks are a tab of Jobs
export default async function Page({ searchParams }) {
  const query = new URLSearchParams(await searchParams);
  query.set('tab', 'restores');
  return <ForwardPage to={`/ncm/jobs?${query}`} />;
}
