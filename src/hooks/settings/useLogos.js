import { getLogosApi } from '@/networking/settings/system/system-apis';
import { useSyncExternalStore } from 'react';

// The own logos of the customer: read once, then shared by every screen that shows a logo
let logos = null;
let isRequested = false;
const listeners = new Set();

/** After an upload: the new logo shows everywhere at once */
export const setLogos = (value) => {
  logos = value;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener) => {
  listeners.add(listener);
  if (!isRequested) {
    isRequested = true;
    getLogosApi()
      .then(({ data }) => setLogos(data))
      .catch(() => setLogos({ hasFailed: true })); // the logo of the product
  }
  return () => listeners.delete(listener);
};

/** { login, menu }: pictures as data URLs, empty = the logo of the product. null while not known yet. */
export const useLogos = () =>
  useSyncExternalStore(
    subscribe,
    () => logos,
    () => null
  );
