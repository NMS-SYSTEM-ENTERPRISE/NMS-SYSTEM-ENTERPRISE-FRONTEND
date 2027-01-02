'use client';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { TimePickerInput } from '@/components/ui/time-picker-input';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import {
  createBackupScheduleApi,
  deleteBackupScheduleApi,
  getDeviceFilterOptionsApi,
  listBackupSchedulesApi,
  triggerBackupScheduleApi,
  updateBackupScheduleApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AdminOnly,
  ConfirmDialog,
  DataTable,
  DeviceLabel,
  DevicePicker,
  FilterSelect,
  FooterStat,
  FormRow,
  IconButton,
  NcmPage,
  RefreshButton,
  SearchBox,
  useConfirm,
  useDeviceNames,
  useLoader,
  useNcmAdmin,
} from '@/screens/ncm/shared/components';
import {
  errorMessage,
  formatDateTime,
  timeAgo,
  toOptions,
} from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import local from './schedules.module.css';
import { dayKey, formatDay, formatTimeOfDay } from '@/utils/time';
import {
  TargetPreview,
  buildTargetBody,
  filtersToForm,
  getTargetProblem,
  mergeOptions,
} from '@/screens/ncm/shared/device-targets';

const DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const TYPE_OPTIONS = ['HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY'].map((v) => ({
  value: v,
  label: v[0] + v.slice(1).toLowerCase(),
}));

const SCOPE_OPTIONS = [
  { value: 'GLOBAL', label: 'All enrolled devices' },
  { value: 'DEVICE', label: 'Single device' },
  { value: 'DEVICE_GROUP', label: 'Device group' },
  { value: 'DEVICE_FILTER', label: 'By filters (type, group, vendor, IP)' },
];

const EMPTY_FORM = {
  name: '',
  description: '',
  schedule_type: 'DAILY',
  schedule_scope: 'GLOBAL',
  device_id: null,
  device_group: '',
  filter_types: [],
  filter_groups: [],
  filter_vendors: [],
  filter_ips: '',
  schedule_interval: 6,
  schedule_time: '02:00',
  schedule_day: 0,
  month_day: 1,
  is_active: true,
};

const SKIPPED_KEY = 'SKIPPED_NOT_NCM_ACTIVE';

/** Day of a monthly schedule. Schedules saved before the day could be chosen keep the day they are planned for. */
const getMonthDay = (s) =>
  s.schedule_day || Number(dayKey(s.next_run_at).slice(8)) || 1;

const describeTiming = (s) => {
  switch (s.schedule_type) {
    case 'HOURLY':
      return `Every ${s.schedule_interval || 1} h`;
    case 'DAILY':
      return `Daily at ${formatTimeOfDay(s.schedule_time || '00:00')}`;
    case 'WEEKLY':
      return `${DAYS[s.schedule_day ?? 0]}s at ${formatTimeOfDay(s.schedule_time || '00:00')}`;
    case 'MONTHLY':
      return `Monthly on day ${getMonthDay(s)} at ${formatTimeOfDay(s.schedule_time || '00:00')}`;
    default:
      return s.schedule_type;
  }
};

/** "in 3 h" / "in 12 min" / "overdue" for a future timestamp. */
const timeUntil = (value) => {
  if (!value) return '—';
  const diff = (new Date(value).getTime() - Date.now()) / 1000;
  if (Number.isNaN(diff)) return '—';
  if (diff < 60) return diff < -600 ? 'overdue' : 'due now';
  if (diff < 3600) return `in ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `in ${Math.floor(diff / 3600)} h`;
  return `in ${Math.floor(diff / 86400)} d`;
};

const parseReasons = (raw) => {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const STATUS_CHIPS = [
  { key: '', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'paused', label: 'Paused' },
  {
    key: 'failing',
    label: '✕ Failures',
    hint: 'Schedules whose last run had failed devices',
  },
];

const matchesStatus = (s, key) =>
  !key ||
  (key === 'active' && s.is_active) ||
  (key === 'paused' && !s.is_active) ||
  (key === 'failing' && s.devices_failed > 0);

const BackupSchedules = () => {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [scope, setScope] = useState('');
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(null);
  const [running, setRunning] = useState(null); // schedule id | 'all'
  const [confirmRun, setConfirmRun] = useState(null);
  const [ask, confirmDialog] = useConfirm();
  const isAdmin = useNcmAdmin();

  const { data: options } = useLoader(() => getDeviceFilterOptionsApi(), []);
  const deviceNames = useDeviceNames();
  // All schedules in one request (a few dozen at most); filtering is client-side so
  // the status chips can show counts.
  const { data, loading, error, reload } = useLoader(
    () => listBackupSchedulesApi({ limit: 1000 }),
    []
  );
  const all = useMemo(() => data || [], [data]);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const statusCounts = useMemo(
    () =>
      Object.fromEntries(
        STATUS_CHIPS.map((c) => [
          c.key,
          all.filter((s) => matchesStatus(s, c.key)).length,
        ])
      ),
    [all]
  );

  const schedules = useMemo(() => {
    const q = search.toLowerCase();
    return all
      .filter((s) => matchesStatus(s, status))
      .filter((s) => !type || s.schedule_type === type)
      .filter((s) => !scope || s.schedule_scope === scope)
      .filter(
        (s) =>
          !q ||
          [s.name, s.description, s.target_summary, s.device_group]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))
      )
      .sort(
        (a, b) =>
          Number(b.is_active) - Number(a.is_active) ||
          (a.name || '').localeCompare(b.name || '')
      );
  }, [all, search, status, type, scope]);

  const nextRun = useMemo(
    () =>
      all
        .filter((s) => s.is_active && s.next_run_at)
        .sort((a, b) => new Date(a.next_run_at) - new Date(b.next_run_at))[0],
    [all]
  );
  const lastRun = useMemo(
    () =>
      all
        .filter((s) => s.last_run_at)
        .sort((a, b) => new Date(b.last_run_at) - new Date(a.last_run_at))[0],
    [all]
  );
  const hasFilters = Boolean(search || status || type || scope);
  const clearFilters = () => {
    setSearch('');
    setStatus('');
    setType('');
    setScope('');
  };

  const save = async () => {
    if (!form.name.trim()) return toast.error('Schedule name is required');
    const problem = getTargetProblem(form);
    if (problem) return toast.error(problem);
    if (
      form.schedule_type !== 'HOURLY' &&
      !/^([01]?\d|2[0-3]):[0-5]\d$/.test(form.schedule_time || '')
    )
      return toast.error('Time must be HH:MM (24h)');
    if (
      form.schedule_type === 'HOURLY' &&
      !(
        Number(form.schedule_interval) >= 1 &&
        Number(form.schedule_interval) <= 168
      )
    )
      return toast.error('Interval must be 1–168 hours');
    const body = {
      name: form.name.trim(),
      description: form.description || null,
      schedule_type: form.schedule_type,
      ...buildTargetBody(form),
      schedule_interval:
        form.schedule_type === 'HOURLY' ? Number(form.schedule_interval) : null,
      schedule_time:
        form.schedule_type === 'HOURLY' ? null : form.schedule_time,
      schedule_day:
        form.schedule_type === 'WEEKLY'
          ? Number(form.schedule_day)
          : form.schedule_type === 'MONTHLY'
            ? Number(form.month_day)
            : null,
      is_active: form.is_active,
    };
    setSaving(true);
    try {
      if (form.id) await updateBackupScheduleApi({ id: form.id, ...body });
      else await createBackupScheduleApi(body);
      toast.success(`Schedule "${body.name}" saved`);
      setForm(null);
      reload(true);
    } catch (e) {
      toast.error(errorMessage(e, 'Saving the schedule failed'));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (s) => {
    setToggling(s.id);
    try {
      await updateBackupScheduleApi({ id: s.id, is_active: !s.is_active });
      toast.success(
        `Schedule "${s.name}" ${s.is_active ? 'paused' : 'activated'}`
      );
      reload(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setToggling(null);
    }
  };

  const runNow = async () => {
    const target = confirmRun;
    setConfirmRun(null);
    setRunning(target === 'all' ? 'all' : target.id);
    try {
      const res = await triggerBackupScheduleApi(
        target === 'all' ? undefined : target.id
      );
      const r = res.results || {};
      const failed = (r.results || []).filter((x) => !x.success).length;
      const scheduleResult = target !== 'all' ? (r.schedules || [])[0] : null;
      toast[failed ? 'warning' : 'success'](
        scheduleResult
          ? `${res.message}: ${scheduleResult.devices_backed_up} backed up (${scheduleResult.versions_created} new version${scheduleResult.versions_created === 1 ? '' : 's'}, ${scheduleResult.unchanged} unchanged), ${scheduleResult.devices_failed} failed` +
              (scheduleResult.devices_skipped_not_active
                ? `, ${scheduleResult.devices_skipped_not_active} not enrolled skipped`
                : '')
          : `${res.message}: ${r.executed ?? 0} device backups, ${failed} failed`
      );
      reload(true);
    } catch (e) {
      toast.error(errorMessage(e, 'Run failed'));
    } finally {
      setRunning(null);
    }
  };

  const confirmDelete = (s) =>
    ask({
      title: 'Delete backup schedule',
      message: `Schedule "${s.name}" (${describeTiming(s).toLowerCase()}) moves to Settings > Recycle Bin and can be restored there.`,
      changes: [
        `No more automatic backups from this schedule${s.matched_ncm_active != null ? ` for its ${s.matched_ncm_active} enrolled device(s)` : ''}`,
        'Existing backups and configuration versions are kept',
        'Devices covered by other schedules are still backed up by them',
      ],
      danger: true,
      confirmLabel: 'Delete schedule',
      onConfirm: async () => {
        try {
          await deleteBackupScheduleApi(s.id);
          toast.success('Schedule deleted');
          reload(true);
        } catch (e) {
          toast.error(errorMessage(e));
        }
      },
    });

  const openEdit = (s) =>
    setForm({
      ...EMPTY_FORM,
      ...s,
      device_group: s.device_group || '',
      // keep the defaults for fields this schedule type does not use (switching type stays valid)
      schedule_interval: s.schedule_interval ?? EMPTY_FORM.schedule_interval,
      schedule_time: s.schedule_time || EMPTY_FORM.schedule_time,
      schedule_day:
        s.schedule_type === 'WEEKLY'
          ? (s.schedule_day ?? EMPTY_FORM.schedule_day)
          : EMPTY_FORM.schedule_day,
      month_day:
        s.schedule_type === 'MONTHLY' ? getMonthDay(s) : EMPTY_FORM.month_day,
      ...filtersToForm(s.target_filters),
    });

  const columns = [
    { key: 'is_active', label: 'On', width: 56 },
    { key: 'name', label: 'Schedule' },
    { key: 'timing', label: 'When' },
    { key: 'scope', label: 'Targets' },
    { key: 'runs', label: 'Last run' },
    { key: 'result', label: 'Failures' },
    { key: 'actions', label: '', align: 'right' },
  ];

  const renderCell = (s, col) => {
    switch (col.key) {
      case 'is_active':
        return (
          <span
            onClick={(e) => e.stopPropagation()}
            title={
              isAdmin
                ? s.is_active
                  ? 'Active: click to pause'
                  : 'Paused: click to activate'
                : s.is_active
                  ? 'Active'
                  : 'Paused'
            }
          >
            <ToggleSwitch
              size="sm"
              checked={s.is_active}
              disabled={!isAdmin || toggling === s.id}
              onChange={() => toggle(s)}
            />
          </span>
        );
      case 'name':
        return (
          <div title={s.description || undefined}>
            <div
              className={clsx(styles.cellMain, !s.is_active && styles.muted)}
            >
              {s.name}
            </div>
            {s.description && (
              <div className={clsx(styles.cellSub, styles.ellipsis)}>
                {s.description}
              </div>
            )}
          </div>
        );
      case 'timing':
        return (
          <div className={styles.noWrap}>
            <div>{describeTiming(s)}</div>
            <div
              className={styles.cellSub}
              title={
                s.is_active
                  ? `Next run: ${formatDateTime(s.next_run_at)} (IST)`
                  : undefined
              }
            >
              {!s.is_active
                ? 'paused'
                : s.schedule_type === 'MONTHLY' && s.next_run_at
                  ? `Next on ${formatDay(s.next_run_at)}`
                  : `Next ${timeUntil(s.next_run_at)}`}
            </div>
          </div>
        );
      case 'scope': {
        const label =
          s.schedule_scope === 'DEVICE' ? (
            <DeviceLabel id={s.device_id} names={deviceNames} />
          ) : s.schedule_scope === 'GLOBAL' ? (
            'All enrolled devices'
          ) : (
            s.target_summary ||
            (s.schedule_scope === 'DEVICE_GROUP'
              ? `Group: ${s.device_group}`
              : 'Filters')
          );
        const hasNoTargets = s.matched_ncm_active === 0;
        return (
          <div className={local.targetCell}>
            <div>{label}</div>
            {s.schedule_scope !== 'DEVICE' && s.matched_ncm_active != null && (
              <div
                className={clsx(styles.cellSub, hasNoTargets && styles.warn)}
                title={
                  s.matched_devices != null
                    ? `${s.matched_devices} device(s) match, ${s.matched_ncm_active} enrolled in NCM (only enrolled devices are backed up)`
                    : undefined
                }
              >
                {hasNoTargets ? '⚠ ' : ''}
                {s.matched_ncm_active} enrolled
                {s.matched_devices != null &&
                s.matched_devices !== s.matched_ncm_active
                  ? ` of ${s.matched_devices} matched`
                  : ''}
              </div>
            )}
          </div>
        );
      }
      case 'runs': {
        if (!s.last_run_at) return <span className={styles.muted}>never</span>;
        const { [SKIPPED_KEY]: skipped } =
          parseReasons(s.failure_reasons) || {};
        return (
          <div className={styles.noWrap} title={formatDateTime(s.last_run_at)}>
            <div>{timeAgo(s.last_run_at)}</div>
            <div className={styles.cellSub}>
              <span className={styles.ok}>✓ {s.devices_backed_up}</span>
              {s.devices_failed > 0 && (
                <span className={styles.bad}> · ✕ {s.devices_failed}</span>
              )}{' '}
              of {s.total_devices}
              {skipped ? ` · ${skipped} skipped` : ''}
            </div>
          </div>
        );
      }
      case 'result': {
        if (!s.last_run_at || !s.devices_failed)
          return <span className={styles.muted}>—</span>;
        const { [SKIPPED_KEY]: _skipped, ...reasons } =
          parseReasons(s.failure_reasons) || {};
        const text = Object.entries(reasons)
          .map(([k, v]) => `${k.replace(/_/g, ' ').toLowerCase()}: ${v}`)
          .join(', ');
        return (
          <div className={clsx(styles.cellSub, local.reasons)} title={text}>
            <span className={styles.bad}>✕ {s.devices_failed} failed</span>
            {text ? ` · ${text}` : ''}
          </div>
        );
      }
      case 'actions':
        return (
          <div className={clsx(styles.rowActions, styles.noWrap)}>
            <AdminOnly>
              <IconButton
                icon="lucide:play-circle"
                title={
                  s.is_active ? 'Run now…' : 'Activate the schedule to run it'
                }
                spinning={running === s.id}
                disabled={Boolean(running) || !s.is_active}
                onClick={() => setConfirmRun(s)}
              />
              <IconButton
                icon="lucide:pencil"
                title="Edit"
                onClick={() => openEdit(s)}
              />
              <IconButton
                icon="lucide:trash-2"
                title="Delete…"
                danger
                onClick={() => confirmDelete(s)}
              />
            </AdminOnly>
          </div>
        );
      default:
        return s[col.key];
    }
  };

  const subheader = (
    <>
      <div className={styles.subheaderEnd}>
        <div className={styles.chipRow}>
          {STATUS_CHIPS.map((c) => (
            <button
              key={c.key || 'all'}
              type="button"
              title={c.hint}
              className={clsx(
                styles.chip,
                status === c.key && styles.chipActive,
                c.key === 'failing' &&
                  statusCounts.failing > 0 &&
                  styles.chipWarn
              )}
              onClick={() => setStatus(c.key)}
            >
              {c.label}
              {c.key && ` ${data ? statusCounts[c.key] : '—'}`}
            </button>
          ))}
        </div>
        <FilterSelect
          value={type}
          onChange={setType}
          options={TYPE_OPTIONS}
          placeholder="Any frequency"
        />
        <FilterSelect
          value={scope}
          onChange={setScope}
          options={SCOPE_OPTIONS}
          placeholder="Any target"
        />
        <div className={local.searchField}>
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search schedules…"
          />
        </div>
      </div>
    </>
  );

  const footer = {
    status: (
      <>
        <FooterStat
          label={all.length === 1 ? 'schedule' : 'schedules'}
          value={data ? all.length : null}
          hint="Times are IST. The scheduler checks every 5 minutes and catches up on runs missed while the server was down."
          onClick={hasFilters ? clearFilters : undefined}
        />
        <FooterStat
          label={nextRun ? `next: ${nextRun.name}` : 'next run'}
          value={nextRun ? timeUntil(nextRun.next_run_at) : '—'}
          hint={
            nextRun
              ? `${formatDateTime(nextRun.next_run_at)} (IST)`
              : data ? 'No active schedule' : undefined
          }
        />
        <FooterStat
          label={lastRun ? `last: ${lastRun.name}` : 'last run'}
          value={lastRun ? timeAgo(lastRun.last_run_at) : data ? 'never' : '—'}
          tone={lastRun ? (lastRun.devices_failed ? 'bad' : 'ok') : undefined}
          hint={
            lastRun
              ? `${formatDateTime(lastRun.last_run_at)}: ${lastRun.devices_backed_up} backed up, ${lastRun.devices_failed} failed of ${lastRun.total_devices}`
              : undefined
          }
        />
      </>
    ),
    actions: (
      <>
        {hasFilters && (
          <Button size="sm" variant="ghost" onClick={clearFilters}>
            Clear filters
          </Button>
        )}
        <RefreshButton loading={loading} onClick={() => reload()} />
      </>
    ),
  };

  return (
    <NcmPage
      title="Backup Schedules"
      adminNote="Only administrators can add, change, run, pause or delete schedules."
      icon="lucide:calendar-clock"
      description="When the enrolled devices are backed up. Times are in IST."
      actions={
        <>
          <AdminOnly>
            <Button
              variant="secondary"
              onClick={() => setConfirmRun('all')}
              disabled={Boolean(running) || !statusCounts.active}
              title="Run every active schedule now"
            >
              <Icon
                icon={
                  running === 'all' ? 'lucide:loader-2' : 'lucide:play-circle'
                }
                width={15}
                className={running === 'all' ? 'spin' : undefined}
              />{' '}
              Run all active
            </Button>
            <Button variant="primary" onClick={() => setForm({ ...EMPTY_FORM })}>
              <Icon icon="lucide:plus" width={16} /> New schedule
            </Button>
          </AdminOnly>
        </>
      }
      subheader={subheader}
      footer={footer}
    >
      {error && (
        <div className={styles.notice}>
          Could not load schedules: {errorMessage(error)}{' '}
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => reload()}
          >
            Retry
          </button>
        </div>
      )}

      <div className={clsx(styles.panel, styles.fillPanel, local.fullPanel)}>
        <DataTable
          className={styles.fillTable}
          columns={columns}
          data={schedules}
          keyExtractor={(s) => s.id}
          renderCell={renderCell}
          onRowClick={isAdmin ? openEdit : undefined}
          isLoading={loading && !data}
          emptyTitle={!data ? 'Schedules could not be loaded' : hasFilters ? 'No schedule matches' : 'No backup schedules'}
          emptyMessage={
            !data
              ? 'Use Refresh to try again.'
              : hasFilters
              ? 'Clear the filters to see all schedules.'
              : 'Click "New schedule" to back up enrolled devices automatically.'
          }
        />
      </div>

      <Modal
        isOpen={Boolean(form)}
        onClose={() => !saving && setForm(null)}
        title={form?.id ? 'Edit Backup Schedule' : 'New Backup Schedule'}
        className={styles.mediumModal}
      >
        {form && (
          <div className={styles.form}>
            <div className={styles.formGrid}>
              <FormRow label="Name" required full>
                <input
                  className={styles.input}
                  value={form.name}
                  onChange={(e) => set('name', e.target.value)}
                  placeholder="e.g. Nightly core switches"
                />
              </FormRow>
              <FormRow label="Frequency" required>
                <select
                  className={styles.nativeSelect}
                  value={form.schedule_type}
                  onChange={(e) => set('schedule_type', e.target.value)}
                >
                  {TYPE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </FormRow>
              {form.schedule_type === 'HOURLY' ? (
                <FormRow label="Every (hours)" required hint="1–168">
                  <input
                    className={styles.input}
                    type="number"
                    min={1}
                    max={168}
                    value={form.schedule_interval || ''}
                    onChange={(e) => set('schedule_interval', e.target.value)}
                  />
                </FormRow>
              ) : (
                <FormRow label="Time (IST)" required>
                  <TimePickerInput value={form.schedule_time} onChange={(time) => set('schedule_time', time)} />
                </FormRow>
              )}
              {form.schedule_type === 'WEEKLY' && (
                <FormRow label="Day" required>
                  <select
                    className={styles.nativeSelect}
                    value={form.schedule_day ?? 0}
                    onChange={(e) => set('schedule_day', e.target.value)}
                  >
                    {DAYS.map((d, i) => (
                      <option key={d} value={i}>
                        {d}
                      </option>
                    ))}
                  </select>
                </FormRow>
              )}
              {form.schedule_type === 'MONTHLY' && (
                <FormRow
                  label="Day of the month"
                  required
                  hint={
                    form.month_day > 28
                      ? 'Shorter months: the last day is used'
                      : undefined
                  }
                >
                  <select
                    className={styles.nativeSelect}
                    value={form.month_day}
                    onChange={(e) => set('month_day', e.target.value)}
                  >
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                      <option key={day} value={day}>
                        {day}
                      </option>
                    ))}
                  </select>
                </FormRow>
              )}
              <FormRow label="Applies to" required full>
                <select
                  className={styles.nativeSelect}
                  value={form.schedule_scope}
                  onChange={(e) => set('schedule_scope', e.target.value)}
                >
                  {SCOPE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </FormRow>
              {form.schedule_scope === 'DEVICE' && (
                <FormRow
                  label="Device"
                  required
                  full
                  hint="Only enrolled (NCM active) devices are backed up"
                >
                  <DevicePicker
                    value={form.device_id}
                    onChange={(v) => set('device_id', v)}
                    activeOnly
                  />
                </FormRow>
              )}
              {form.schedule_scope === 'DEVICE_GROUP' && (
                <FormRow label="Device group" required full>
                  <SelectComponent
                    options={toOptions(options?.device_groups)}
                    value={form.device_group}
                    onChange={(e) => set('device_group', e.target.value)}
                  />
                </FormRow>
              )}
              {form.schedule_scope === 'DEVICE_FILTER' && (
                <>
                  <FormRow label="Device types" hint="Any of these">
                    <SelectComponent
                      isMulti
                      options={mergeOptions(
                        options?.device_types,
                        form.filter_types
                      )}
                      value={form.filter_types}
                      placeholder="Any type"
                      onChange={(e) => set('filter_types', e.target.value)}
                      menuPortalTarget={
                        typeof document !== 'undefined' ? document.body : null
                      }
                    />
                  </FormRow>
                  <FormRow label="Vendors" hint="Any of these">
                    <SelectComponent
                      isMulti
                      options={mergeOptions(
                        options?.vendors,
                        form.filter_vendors
                      )}
                      value={form.filter_vendors}
                      placeholder="Any vendor"
                      onChange={(e) => set('filter_vendors', e.target.value)}
                      menuPortalTarget={
                        typeof document !== 'undefined' ? document.body : null
                      }
                    />
                  </FormRow>
                  <FormRow label="Device groups" hint="Any of these" full>
                    <SelectComponent
                      isMulti
                      options={mergeOptions(
                        options?.device_groups,
                        form.filter_groups
                      )}
                      value={form.filter_groups}
                      placeholder="Any group"
                      onChange={(e) => set('filter_groups', e.target.value)}
                      menuPortalTarget={
                        typeof document !== 'undefined' ? document.body : null
                      }
                    />
                  </FormRow>
                  <FormRow
                    label="IP addresses / CIDR ranges"
                    full
                    hint="One per line or comma separated, e.g. 192.168.100.0/24 or 192.168.10.104. Leave empty for any IP. A device must match every filter that is set (any value within a filter)."
                  >
                    <textarea
                      className={styles.textarea}
                      rows={3}
                      value={form.filter_ips}
                      onChange={(e) => set('filter_ips', e.target.value)}
                      placeholder={'192.168.100.0/24\n192.168.10.104'}
                    />
                  </FormRow>
                </>
              )}
              <FormRow label="Devices covered" full>
                <TargetPreview form={form} />
              </FormRow>
              <FormRow label="Description" full>
                <input
                  className={styles.input}
                  value={form.description || ''}
                  onChange={(e) => set('description', e.target.value)}
                />
              </FormRow>
              <label className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => set('is_active', e.target.checked)}
                />{' '}
                Active
              </label>
            </div>
            <div className={styles.formActions}>
              <Button
                variant="secondary"
                onClick={() => setForm(null)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button variant="primary" onClick={save} disabled={saving}>
                {saving ? 'Saving…' : 'Save Schedule'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmRun)}
        title="Run backups now"
        message={
          confirmRun === 'all'
            ? 'All active schedules run now and every device they cover is backed up.'
            : `Schedule "${confirmRun?.name}" runs now. Its next automatic run is recalculated afterwards.`
        }
        changes={[
          confirmRun === 'all'
            ? `${statusCounts.active} active schedule(s) run now; this can take several minutes for many devices`
            : confirmRun?.matched_ncm_active != null
              ? `${confirmRun.matched_ncm_active} enrolled device(s) are contacted and backed up`
              : 'Every enrolled device it covers is contacted and backed up',
          'A new version is stored only for devices whose configuration changed',
          'Nothing is changed on the devices (read-only backup)',
        ]}
        confirmLabel="Run now"
        onConfirm={runNow}
        onClose={() => setConfirmRun(null)}
      />

      {confirmDialog}
    </NcmPage>
  );
};

export default BackupSchedules;
