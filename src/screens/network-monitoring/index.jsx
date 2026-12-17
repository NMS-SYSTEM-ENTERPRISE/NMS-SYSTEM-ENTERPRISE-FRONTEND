'use client';

import { Suspense } from 'react';
import { NetworkMonitoringContent } from '@/components/features/network-monitoring/network-monitoring-content';
import { NetworkMonitoringProvider } from '@/contexts/network-monitoring';

// The provider reads the category and group from the URL (useSearchParams needs a Suspense boundary)
export default function NetworkMonitoringPage() {
  return (
    <Suspense fallback={null}>
      <NetworkMonitoringProvider>
        <NetworkMonitoringContent />
      </NetworkMonitoringProvider>
    </Suspense>
  );
}
