import { redirect } from 'next/navigation';

// Old address (bookmarks): the screen is called Changes
export default async function Page({ searchParams }) {
  const query = new URLSearchParams(await searchParams);
  redirect(`/ncm/changes?${query}`);
}
