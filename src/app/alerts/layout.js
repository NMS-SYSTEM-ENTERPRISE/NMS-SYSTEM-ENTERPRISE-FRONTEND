import { AlertsProvider } from '@/contexts/alerts';

// Around the list and the detail page: the back button finds the tab, page and filters as they were
export default function Layout({ children }) {
  return <AlertsProvider>{children}</AlertsProvider>;
}
