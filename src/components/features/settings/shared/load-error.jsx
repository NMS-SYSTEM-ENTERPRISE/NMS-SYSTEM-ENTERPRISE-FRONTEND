import { NoDataFound } from '@/components/ui/no-data-found';

/** In place of a settings form that could not be loaded. No text: it is still loading. */
export const LoadError = ({ text }) =>
  text ? <NoDataFound title="These settings could not be loaded" description={text} icon="mdi:alert-circle-outline" /> : null;
