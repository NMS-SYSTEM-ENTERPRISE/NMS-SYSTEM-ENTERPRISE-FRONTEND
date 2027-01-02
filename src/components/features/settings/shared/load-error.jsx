import { SettingsStatusMessage } from '@/components/features/settings/shared/settings-status-message';
import { NoDataFound } from '@/components/ui/no-data-found';

/** In place of a settings form that could not be loaded. No text: it is still loading. */
export const LoadError = ({ text }) =>
  text ? <NoDataFound title="These settings could not be loaded" description={text} icon="mdi:alert-circle-outline" /> : null;

/** Above what was loaded before, when the newest refresh failed. No text: the refresh worked. */
export const RefreshError = ({ text }) =>
  text ? (
    <SettingsStatusMessage variant="error">
      This page could not be refreshed, so what it shows can be old. {text}
    </SettingsStatusMessage>
  ) : null;
