import { redirect } from 'next/navigation';

// Spec v2 §3.3: Deployments are a tab of Jobs; new deployments use the deploy wizard.
const first = (v) => (Array.isArray(v) ? v[0] : v) || '';
const isId = (v) => /^\d+$/.test(v);

export default async function Page({ searchParams }) {
  const sp = (await searchParams) || {};
  const job = first(sp.job);
  const template = first(sp.template);

  if (isId(job)) redirect(`/ncm/jobs?tab=deployments&job=${job}`);
  if (isId(template)) redirect(`/ncm/jobs/deploy/new?template=${template}`);
  // The old page also took ?device=ID as a list filter; Jobs calls it device_id (§3.4).
  const device = first(sp.device);
  if (isId(device)) redirect(`/ncm/jobs?tab=deployments&device_id=${device}`);
  redirect('/ncm/jobs?tab=deployments');
}
