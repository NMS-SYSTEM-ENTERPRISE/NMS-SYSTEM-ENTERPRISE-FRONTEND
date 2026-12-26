import { useSyncExternalStore } from 'react';

const NO_ROWS = [];
const subscribe = () => () => {};

/** Sample rows with dates, shown only in the browser: the page made by the server does not know the user's date format */
export const useSampleRows = (rows) => useSyncExternalStore(subscribe, () => rows, () => NO_ROWS);
