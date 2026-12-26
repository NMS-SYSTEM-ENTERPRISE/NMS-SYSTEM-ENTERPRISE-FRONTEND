'use client';

import { AppDataProvider } from '@/contexts/AppDataContext';
import { AuthProvider } from '@/contexts/authentication-context';
import { DateRangeProvider } from '@/contexts/date-range';
import { CredentialGroupsProvider } from '@/contexts/discovery-settings/credential-profile/groups-context';
import { CredentialProfileProvider } from '@/contexts/discovery-settings/credential-profile/profile-context';
import { CredentialTagsProvider } from '@/contexts/discovery-settings/credential-profile/tags-context';
import { DiscoveryGroupsProvider } from '@/contexts/discovery-settings/discovery-profile/groups-context';
import { DiscoveryProfileProvider } from '@/contexts/discovery-settings/discovery-profile/profile-context';
import { DiscoveryTagsProvider } from '@/contexts/discovery-settings/discovery-profile/tags-context';
import { ToastProvider } from '@/contexts/toast-context';
import '@/lib/icons';

export function Providers({ children }) {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppDataProvider>
          <DateRangeProvider>
            <CredentialTagsProvider>
              <CredentialGroupsProvider>
                <CredentialProfileProvider>
                  <DiscoveryTagsProvider>
                    <DiscoveryGroupsProvider>
                      <DiscoveryProfileProvider>
                        {children}
                      </DiscoveryProfileProvider>
                    </DiscoveryGroupsProvider>
                  </DiscoveryTagsProvider>
                </CredentialProfileProvider>
              </CredentialGroupsProvider>
            </CredentialTagsProvider>
          </DateRangeProvider>
        </AppDataProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
