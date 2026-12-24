import { redirect } from 'next/navigation';

// Old address (bookmarks): deployments are a tab of Jobs
export default async function Page({ searchParams }) {
  const query = new URLSearchParams(await searchParams);
  query.set('tab', 'deployments');
  redirect(`/ncm/jobs?${query}`);
}
