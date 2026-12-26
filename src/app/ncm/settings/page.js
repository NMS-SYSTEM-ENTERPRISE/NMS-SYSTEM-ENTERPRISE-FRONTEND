import { ForwardPage } from '@/components/layout/forward-page';

// The only NCM setting (baseline policy) lives on the Changes screen
export default function Page() {
  return <ForwardPage to="/ncm/changes?baseline_policy=1" />;
}
