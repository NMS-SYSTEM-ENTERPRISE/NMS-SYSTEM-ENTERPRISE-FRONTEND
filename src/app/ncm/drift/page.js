import { redirect } from 'next/navigation';

// Spec v2 §3.3: Drift Detection moved into Changes (and Device detail › Changes).
const first = (v) => (Array.isArray(v) ? v[0] : v) || '';
const isId = (v) => /^\d+$/.test(v);

export default async function Page({ searchParams }) {
  const sp = (await searchParams) || {};
  const device = first(sp.device);

  if (isId(device)) redirect(`/ncm/devices/${device}?tab=changes`);
  // Old links filtered by drift status (?status=DRIFT_DETECTED|NO_DRIFT) land on the Drift tab.
  if (first(sp.status)) redirect('/ncm/changes?tab=drift');
  redirect('/ncm/changes');
}
