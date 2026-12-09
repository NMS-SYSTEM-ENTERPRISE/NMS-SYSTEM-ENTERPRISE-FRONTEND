import { redirect } from 'next/navigation';

// Spec v2 §3.3: there is no standalone Backups page any more. Versions live in
// Device detail, drift in Changes, schedules on their own page.
const first = (v) => (Array.isArray(v) ? v[0] : v) || '';
const isId = (v) => /^\d+$/.test(v);

export default async function Page({ searchParams }) {
  const sp = (await searchParams) || {};
  const tab = first(sp.tab);
  const device = first(sp.device);
  const version = first(sp.version) || first(sp.v);
  const state = first(sp.state).toUpperCase();

  if (tab === 'schedules') redirect('/ncm/schedules');
  if (isId(device)) {
    const qs = new URLSearchParams({ tab: 'versions' });
    if (isId(version)) qs.set('v', version);
    redirect(`/ncm/devices/${device}?${qs.toString()}`);
  }
  if (state === 'DRIFT') redirect('/ncm/changes?tab=drift');
  if (state === 'NO_BACKUP') redirect('/ncm/devices?backup=never');
  if (state === 'NO_BASELINE') redirect('/ncm/devices?baseline=none');
  redirect('/ncm/devices');
}
