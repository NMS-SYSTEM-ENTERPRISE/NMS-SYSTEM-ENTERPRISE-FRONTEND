import { ForwardPage } from '@/components/layout/forward-page';

// Old address (bookmarks): deployments are a tab of Jobs
export default async function Page({ searchParams }) {
  const query = new URLSearchParams(await searchParams);
  query.set('tab', 'deployments');
  return <ForwardPage to={`/ncm/jobs?${query}`} />;
}
