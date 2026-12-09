import { redirect } from 'next/navigation';

// The only NCM setting (baseline policy) lives on the Changes screen
export default function Page() {
  redirect('/ncm/changes?baseline_policy=1');
}
