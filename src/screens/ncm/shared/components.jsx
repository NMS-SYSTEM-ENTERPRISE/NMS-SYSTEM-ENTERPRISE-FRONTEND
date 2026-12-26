'use client';

/** Everything the NCM screens share, in one import. */

export { AdminOnly, WriterOnly, useNcmAdmin } from './admin';
export { NcmPage, PageTabs } from './frame';
export {
  ChangeWarn,
  FilterSelect,
  FooterStat,
  FormRow,
  IconButton,
  RefreshButton,
  SearchBox,
  StatusBadge,
} from './primitives';
export { ConfirmDialog, useConfirm } from './confirm';
export { DataTable } from './table';
export { DeviceLabel, DevicePicker } from './links';
export { DiffView } from './diff';
export { CodeView } from './code';
export { useDeviceNames, useLoader, usePolling, useUrlParams } from './hooks';
