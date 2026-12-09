'use client';

/**
 * NCM shared components — single import point for screens:
 *   import { NcmPage, DataTable, StatusBadge, … } from '../shared/components';
 * Implementation lives in the sibling files; API reference: ncm_shared_api_v2.md.
 */

export { NCM_NAV, NCM_TABS, activeNavPath } from './nav';
export {
  AppliedFilters,
  ColumnChooser,
  DensityToggle,
  FilterChips,
  NcmBulkBar,
  NcmFacetRail,
  NcmPage,
  NcmToolbar,
  NcmWithRail,
  PageTabs,
  RailToggle,
  RefreshButton,
  columnVisible,
  useRailOpen,
} from './frame';
export {
  ChangeWarn,
  CountBadge,
  DiffCount,
  FilterSelect,
  FooterStat,
  FormRow,
  GlossaryPopover,
  IconButton,
  NcmButton,
  NcmEmpty,
  NcmErrorBanner,
  NcmKpi,
  NcmMenu,
  NcmPill,
  NcmPopover,
  SearchBox,
  SeverityPill,
  StatusBadge,
  StatusLegend,
  SummaryCard,
  Term,
  TimeAgo,
  ToneText,
  VersionTag,
} from './primitives';
export { ConfirmDialog, useConfirm } from './confirm';
export { DataTable } from './table';
export { NcmDrawer, StatusStrip } from './drawer';
export {
  DeviceLabel,
  DeviceLink,
  DevicePicker,
  DeviceQuickView,
  GridContext,
  JobLink,
  QuickViewContext,
  RunLink,
  VersionLink,
} from './links';
export {
  CompareDrawer,
  DiffView,
  diffLines,
  isNoiseLine,
  parseUnified,
  toUnifiedText,
} from './diff';
export { CodeView } from './code';
export { NcmWizard, useWizardDraft } from './wizard';
export { NcmJobTracker, ncmJobs, ncmToast, useNcmJobs } from './jobs';
export { NcmCommandPalette } from './palette';
export {
  BP_RANK,
  NcmLayoutContext,
  bpAtLeast,
  breakpointOf,
  lockText,
  useDeviceNames,
  useDeviceStates,
  useHotkeys,
  useJobLocks,
  useLoader,
  useLocalStorage,
  useNcmLayout,
  usePolling,
  useTick,
  useUrlParams,
  useUrlState,
} from './hooks';
