import { redirect } from 'next/navigation';

// Old address (bookmarks): rollbacks are a tab of Jobs
export default async function Page({ searchParams }) {
  const query = new URLSearchParams(await searchParams);
  query.set('tab', 'restores');
  redirect(`/ncm/jobs?${query}`);
}
