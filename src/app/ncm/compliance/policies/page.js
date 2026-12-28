import { ForwardPage } from '@/components/layout/forward-page';

// Old address (bookmarks): this page is in Settings now
export default function Page() {
  return <ForwardPage to="/settings/ncm/compliance-policies" />;
}
