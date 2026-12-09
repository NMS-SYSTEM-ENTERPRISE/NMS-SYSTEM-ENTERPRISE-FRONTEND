import { redirect } from 'next/navigation';

// Spec v2 §3.3: Rollback & Recovery is folded into Jobs › Restores; starting a
// restore goes to the restore wizard (which keeps its own preview + confirm).
const first = (v) => (Array.isArray(v) ? v[0] : v) || '';
const isId = (v) => /^\d+$/.test(v);

export default async function Page({ searchParams }) {
  const sp = (await searchParams) || {};
  const job = first(sp.job);

  if (isId(job)) redirect(`/ncm/jobs?tab=restores&job=${job}`);

  const qs = new URLSearchParams();
  for (const key of ['device', 'version', 'deployment']) {
    const val = first(sp[key]);
    if (isId(val)) qs.set(key, val);
  }
  if (qs.has('device') || qs.has('version') || qs.has('deployment')) {
    redirect(`/ncm/jobs/restore/new?${qs.toString()}`);
  }
  redirect('/ncm/jobs?tab=restores');
}
