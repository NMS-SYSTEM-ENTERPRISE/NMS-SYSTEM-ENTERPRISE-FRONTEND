import { ForwardPage } from '@/components/layout/forward-page';

// Compliance Policies is the Policies tab of the single Compliance screen
export default function Page() {
  return <ForwardPage to="/ncm/compliance?tab=policies" />;
}
