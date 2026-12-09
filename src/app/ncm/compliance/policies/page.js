import { redirect } from 'next/navigation';

// Compliance Policies is the Policies tab of the single Compliance screen
export default function Page() {
  redirect('/ncm/compliance?tab=policies');
}
