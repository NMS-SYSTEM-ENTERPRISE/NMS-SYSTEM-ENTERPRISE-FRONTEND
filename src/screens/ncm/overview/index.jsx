'use client';

import { Button } from '@/components/ui/button';
import { getNcmOverviewApi } from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  FooterStat,
  NcmPage,
  RefreshButton,
  StatusBadge,
  useLoader,
  usePolling,
} from '../shared/components';
import { errorMessage, formatDateTime, timeAgo } from '../shared/ncm-utils';
import styles from '../shared/ncm.module.css';
import overviewStyles from './overview.module.css';
import { formatTime } from '@/utils/time';

const REFRESH_MS = 120000;
const FAILED_JOB = ['FAILED', 'TIMEOUT'];

const formatPlural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const formatPercent = (part, total) =>
  total ? `${Math.round((part / total) * 100)}%` : '—';

/** One actionable "needs attention" row: count, label, hover detail, 1 click to the list. */
const AttentionRow = ({ tone, icon, count, label, sub, hint, onClick }) => (
  <button
    type="button"
    className={clsx(overviewStyles.attn, tone === 'bad' ? overviewStyles.attnBad : overviewStyles.attnWarn)}
    title={hint}
    onClick={onClick}
  >
    <span className={clsx(overviewStyles.attnIcon, styles[tone])}>
      <Icon icon={icon} width={18} />
    </span>
    <span className={clsx(overviewStyles.attnCount, styles[tone])}>{count}</span>
    <span className={overviewStyles.attnText}>
      <span className={overviewStyles.attnLabel}>{label}</span>
      {sub && <span className={overviewStyles.attnSub}>{sub}</span>}
    </span>
    <Icon icon="lucide:chevron-right" width={16} className={overviewStyles.chev} />
  </button>
);

/** Stacked bar + clickable legend. parts: [{key,label,value,tone,hint,href}] */
const Breakdown = ({ parts, openPage }) => {
  const total = parts.reduce((s, p) => s + (p.value || 0), 0);
  const toneClass = {
    ok: overviewStyles.segOk,
    warn: overviewStyles.segWarn,
    bad: overviewStyles.segBad,
    idle: overviewStyles.segIdle,
  };
  return (
    <>
      <div className={overviewStyles.bar} role="img" aria-label="Breakdown">
        {total > 0 &&
          parts
            .filter((p) => p.value > 0)
            .map((p) => (
              <button
                key={p.key}
                type="button"
                className={clsx(overviewStyles.seg, toneClass[p.tone])}
                style={{ flexGrow: p.value, flexBasis: 0 }}
                title={`${p.label}: ${p.value} (${formatPercent(p.value, total)})${p.hint ? `\n${p.hint}` : ''}`}
                onClick={() => openPage(p.href)}
              />
            ))}
      </div>
      <div className={overviewStyles.legend}>
        {parts.map((p) => (
          <button
            key={p.key}
            type="button"
            className={overviewStyles.legendItem}
            title={`${p.hint || p.label}${total ? ` — ${formatPercent(p.value || 0, total)}` : ''}`}
            onClick={() => openPage(p.href)}
          >
            <span className={clsx(overviewStyles.dot, toneClass[p.tone])} />
            <span className={overviewStyles.legendLabel}>{p.label}</span>
            <strong>{p.value ?? '—'}</strong>
          </button>
        ))}
      </div>
    </>
  );
};

const HealthBlock = ({ icon, title, hero, hint, children }) => (
  <div className={overviewStyles.block}>
    <div className={overviewStyles.blockHead}>
      <span className={overviewStyles.blockTitle}>
        <Icon icon={icon} width={15} />
        {title}
      </span>
      {hero && (
        <span className={overviewStyles.blockHero} title={hint}>
          {hero}
        </span>
      )}
    </div>
    {children}
  </div>
);

const JobSection = ({ title, icon, data, names, href, empty, openPage }) => {
  const items = data?.items || [];
  return (
    <div className={overviewStyles.jobSection}>
      <div className={overviewStyles.jobHead}>
        <span className={overviewStyles.blockTitle}>
          <Icon icon={icon} width={15} />
          {title}
          {data?.total > 0 && (
            <span className={overviewStyles.titleCount}>{data.total} total</span>
          )}
        </span>
        <Button variant="ghost" size="sm" onClick={() => openPage(href)}>
          View all <Icon icon="lucide:arrow-right" width={13} />
        </Button>
      </div>
      <div className={overviewStyles.jobList}>
        {data === null ? (
          <div className={overviewStyles.empty}>Could not load.</div>
        ) : items.length === 0 ? (
          <div className={overviewStyles.empty}>{empty}</div>
        ) : (
          items.map((j) => {
            const device = names?.[j.device_id];
            return (
              <button
                key={j.job_id}
                type="button"
                className={overviewStyles.job}
                onClick={() => openPage(`${href}&job=${j.job_id}`)}
                title={[
                  j.description || j.change_summary,
                  j.error_message && `Error: ${j.error_message}`,
                  j.requested_by && `By ${j.requested_by}`,
                  formatDateTime(j.created_at),
                ]
                  .filter(Boolean)
                  .join('\n')}
              >
                <span className={overviewStyles.jobId}>#{j.job_id}</span>
                <span className={styles.listItemMain}>
                  <div className={clsx(styles.cellMain, styles.ellipsis)}>
                    {device?.name || `Device #${j.device_id}`}
                  </div>
                  <div
                    className={clsx(
                      styles.cellSub,
                      styles.mono,
                      styles.ellipsis
                    )}
                  >
                    {device?.ip || ''}
                    {j.lines_added || j.lines_removed
                      ? ` · +${j.lines_added || 0}/-${j.lines_removed || 0}${j.status === 'COMPLETED' ? '' : ' planned'}`
                      : ''}
                  </div>
                </span>
                <span className={overviewStyles.jobMeta}>
                  <StatusBadge status={j.status} />
                  <span className={styles.cellSub}>
                    {timeAgo(j.created_at)}
                  </span>
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

const NcmOverview = () => {
  const router = useRouter();
  const openPage = (href) => router.push(href);
  // One request for the whole screen (counters + recent jobs + their device names)
  const overviewState = useLoader(() => getNcmOverviewApi(), []);
  usePolling(() => overviewState.reload(true), REFRESH_MS, true);
  const [loadedAt, setLoadedAt] = useState(null);
  useEffect(() => {
    if (overviewState.data) setLoadedAt(new Date());
  }, [overviewState.data]);

  const d = overviewState.data || {};
  const ready = Boolean(overviewState.data);
  const sectionErrors = d.errors || {};
  const failedSections = Object.keys(sectionErrors);
  const devices = d.devices; // null when that section failed
  const counts = devices?.status_counts || {};
  const backups = d.backups;
  const compliance = d.compliance;
  const schedules = d.schedules;
  const profiles = d.credential_profiles;

  const active = counts.ACTIVE || 0;
  const errorCount = counts.ERROR || 0;
  const backupFailedCount = counts.BACKUP_FAILED || 0;
  const notConfigured = counts.NOT_CONFIGURED || 0;
  const inventory = devices?.total ?? 0;
  const otherStatuses = Object.entries(counts).filter(
    ([k]) => !['ACTIVE', 'ERROR', 'BACKUP_FAILED', 'NOT_CONFIGURED'].includes(k)
  );
  const failedJobs = (data) =>
    (data?.items || []).filter((j) => FAILED_JOB.includes(j.status)).length;
  const failedDeploys = failedJobs(d.recent_deployments);
  const failedRollbacks = failedJobs(d.recent_rollbacks);

  // 0: not evaluated yet
  const complianceTotal =
    (compliance?.COMPLIANT || 0) + (compliance?.NON_COMPLIANT || 0) + (compliance?.ERROR || 0);

  // ── What needs attention now (only shown when > 0; the rest is listed as "all clear") ──
  const checks = [
    devices && {
      key: 'unreachable',
      tone: 'bad',
      icon: 'lucide:plug-zap',
      count: errorCount + backupFailedCount,
      label: 'Login / backup failed',
      sub: `${errorCount} cannot log in · ${backupFailedCount} backup failed`,
      hint: 'ERROR: NCM could not log in (unreachable, port closed, wrong credentials).\nBACKUP FAILED: login worked but fetching the configuration failed.\nClick to open these devices in Devices.',
      href: '/ncm/devices?ncm_status=BACKUP_FAILED,ERROR',
      okText: 'No device failed its enrollment',
    },
    backups?.last_backup_failed != null && {
      key: 'lastBackupFailed',
      tone: 'bad',
      icon: 'lucide:archive-x',
      count: backups.last_backup_failed,
      label: 'Last backup failed',
      sub: 'Enrolled devices whose newest backup attempt failed',
      hint: 'The device is enrolled, but its newest backup did not work (unreachable, login refused, command failed). The stored versions may be old.',
      href: '/ncm/backups?state=FAILED',
      okText:
        backups.devices > backups.no_backup
          ? 'The newest backup of every enrolled device worked'
          : 'No failed backup',
    },
    backups && {
      key: 'drift',
      tone: 'warn',
      icon: 'lucide:git-compare',
      count: backups.drift || 0,
      label: '⚠ Changed from baseline',
      sub: `${backups.recent_change || 0} changed in the last 7 days`,
      hint: 'Latest backup differs from the baseline (uptime / clock lines ignored). Review the diff, then accept it as the new baseline or roll back.',
      href: '/ncm/changes?status=DRIFT_DETECTED',
      okText: 'All configurations match their baseline',
    },
    compliance?.ERROR > 0 && {
      key: 'complianceErrors',
      tone: 'warn',
      icon: 'lucide:shield-alert',
      count: compliance.ERROR,
      label: 'Compliance checks with an error',
      sub: 'These rules could not be evaluated',
      hint: 'Checks that could not be evaluated, for example because of an invalid pattern. Click to see them.',
      href: '/ncm/compliance?status=ERROR',
    },
    (compliance?.COMPLIANT || compliance?.NON_COMPLIANT) > 0 && {
      key: 'compliance',
      tone: 'bad',
      icon: 'lucide:shield-alert',
      count: compliance.NON_COMPLIANT || 0,
      label: 'Compliance failures',
      sub: 'Failing device × rule results (latest evaluation)',
      hint: 'Latest compliance result per device and rule: failing. Click to see which devices and rules.',
      href: '/ncm/compliance?status=NON_COMPLIANT',
      okText: 'No compliance rule is failing',
    },
    schedules && {
      key: 'schedules',
      tone: 'warn',
      icon: 'lucide:calendar-x',
      count: schedules.with_failures || 0,
      label: 'Schedules with failed devices',
      sub: 'Some devices failed in the last run',
      hint: 'Active backup schedules whose last run had at least one failed device.',
      href: '/settings/ncm/backup-schedules',
      okText: 'Every schedule ran without failures',
    },
    schedules &&
      active > 0 &&
      (schedules.active || 0) === 0 && {
        key: 'noSchedule',
        tone: 'warn',
        icon: 'lucide:calendar-off',
        count: 0,
        forceShow: true,
        label: 'Active backup schedules',
        sub: 'Backups only run when started manually',
        hint: `${formatPlural(active, 'device')} enrolled but no active backup schedule${schedules.total ? ` (${schedules.total} paused)` : ''}. Create a daily schedule so changes are caught automatically.`,
        href: '/settings/ncm/backup-schedules',
      },
    backups && {
      key: 'noBackup',
      tone: 'warn',
      icon: 'lucide:archive-x',
      count: (backups.no_backup || 0) + (backups.no_baseline || 0),
      label: 'No backup / baseline',
      sub: `${backups.no_backup || 0} without backup · ${backups.no_baseline || 0} without baseline`,
      hint: 'Enrolled devices that cannot be checked for drift yet. The first backup becomes the baseline automatically.',
      href: '/ncm/backups',
      okText: 'Every enrolled device has a baseline',
    },
    d.recent_deployments && {
      key: 'deployFailed',
      tone: 'bad',
      icon: 'lucide:rocket',
      count: failedDeploys,
      label: 'Failed deployments',
      sub: 'Among the 5 most recent',
      hint: 'Failed or timed-out deployment jobs among the latest five. Check the device and roll back from its pre-deployment backup if needed.',
      href: '/ncm/jobs?tab=deployments',
      okText: d.recent_deployments.total
        ? 'Recent deployments succeeded'
        : 'No deployments yet',
    },
    d.recent_rollbacks && {
      key: 'rollbackFailed',
      tone: 'bad',
      icon: 'lucide:history',
      count: failedRollbacks,
      label: 'Failed rollbacks',
      sub: 'Among the 5 most recent',
      hint: 'Failed or timed-out rollback jobs among the latest five.',
      href: '/ncm/jobs?tab=restores',
      okText: d.recent_rollbacks.total
        ? 'Recent rollbacks succeeded'
        : 'No rollbacks yet',
    },
  ].filter(Boolean);
  const attention = checks.filter((c) => c.count > 0 || c.forceShow);
  const clearChecks = checks.filter((c) => !(c.count > 0 || c.forceShow));
  const attentionTotal = attention.length;

  // Setup checklist: only while the basics are missing
  const showSetup =
    ready && ((profiles && profiles.total === 0) || (devices && active === 0));
  const steps = [
    {
      path: '/settings/ncm/device-logins',
      icon: 'lucide:key-round',
      title: 'Device login profiles',
      text: 'Store SSH / Telnet logins once and reuse them.',
      done: (profiles?.total || 0) > 0,
    },
    {
      path: '/ncm/devices',
      icon: 'lucide:server',
      title: 'Enroll devices',
      text: 'Test access, then enroll manually or auto-enroll the inventory.',
      done: active > 0,
    },
    {
      path: '/settings/ncm/backup-schedules',
      icon: 'lucide:calendar-clock',
      title: 'Schedule backups',
      text: 'Hourly, daily, weekly or monthly backups for a device, a group, all devices, or by type, vendor and IP range.',
      done: (schedules?.total || 0) > 0,
    },
    {
      path: '/settings/ncm/baseline-policy',
      icon: 'lucide:archive',
      title: 'Baselines',
      text: 'Automatic: the first backup of a device becomes its baseline.',
      done: (backups?.devices || 0) > 0 && !backups?.no_baseline,
    },
    {
      path: '/settings/ncm/compliance-policies',
      icon: 'lucide:shield-check',
      title: 'Compliance',
      text: 'Define required / forbidden config rules and evaluate them.',
      done: (compliance?.COMPLIANT || 0) + (compliance?.NON_COMPLIANT || 0) > 0,
    },
    {
      path: '/ncm/templates',
      icon: 'lucide:file-code',
      title: 'Templates & deploy',
      text: 'Render validated templates and push them, with a backup before and after.',
      done: (d.recent_deployments?.total || 0) > 0,
    },
  ];
  const nextStep = steps.findIndex((s) => !s.done);

  const loadingText = <div className={overviewStyles.empty}>Loading…</div>;

  return (
    <NcmPage
      title="Overview"
      icon="lucide:file-cog"
      description="Problems, device status and recent jobs. Click a number to see its list."
      footer={{
        status: (
          <>
            <FooterStat
              label={
                attentionTotal === 1
                  ? 'item needs attention'
                  : 'items need attention'
              }
              value={ready ? attentionTotal : null}
              tone={attentionTotal ? 'warn' : 'ok'}
              hint="Open problems listed in the Needs attention column"
            />
            <span
              title={`Refreshes automatically every ${REFRESH_MS / 60000} minutes`}
            >
              {loadedAt
                ? `Updated ${formatTime(loadedAt)}`
                : 'Loading…'}
            </span>
            {failedSections.length > 0 && (
              <span
                className={styles.bad}
                title={Object.entries(sectionErrors)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join('\n')}
              >
                ✕ {failedSections.length} section
                {failedSections.length > 1 ? 's' : ''} could not be loaded
              </span>
            )}
          </>
        ),
        actions: (
          <RefreshButton loading={overviewState.loading} onClick={() => overviewState.reload()} />
        ),
      }}
    >
      {overviewState.error && (
        <div className={styles.notice}>
          Could not load the overview: {errorMessage(overviewState.error)}
        </div>
      )}

      {showSetup && (
        <div className={styles.panel}>
          <div className={styles.panelTitle}>
            <span>Getting started</span>
            <span className={overviewStyles.titleCount}>
              {steps.filter((s) => s.done).length} of {steps.length} done
            </span>
          </div>
          <div className={overviewStyles.steps}>
            {steps.map((s, i) => (
              <button
                key={s.path}
                type="button"
                className={clsx(
                  overviewStyles.step,
                  s.done && overviewStyles.stepDone,
                  i === nextStep && overviewStyles.stepNext
                )}
                title={s.text}
                onClick={() => openPage(s.path)}
              >
                <Icon
                  icon={s.done ? 'lucide:check-circle-2' : s.icon}
                  width={15}
                  className={s.done ? styles.ok : undefined}
                />
                <span className={styles.ellipsis}>
                  {i + 1}. {s.title}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={overviewStyles.grid}>
        {/* ── Needs attention ── */}
        <div className={clsx(styles.panel, overviewStyles.col)}>
          <div className={styles.panelTitle}>
            <span>Needs attention</span>
          </div>
          <div className={overviewStyles.scroll}>
            {!ready ? (
              overviewState.loading ? (
                loadingText
              ) : (
                <div className={overviewStyles.empty}>No data.</div>
              )
            ) : (
              <>
                {attention.length === 0 ? (
                  <div className={overviewStyles.allClear}>
                    <Icon
                      icon="lucide:check-circle-2"
                      width={20}
                      className={styles.ok}
                    />
                    Nothing needs attention right now.
                  </div>
                ) : (
                  attention.map((c) => (
                    <AttentionRow
                      key={c.key}
                      tone={c.tone}
                      icon={c.icon}
                      count={c.count}
                      label={c.label}
                      sub={c.sub}
                      hint={c.hint}
                      onClick={() => openPage(c.href)}
                    />
                  ))
                )}
                {clearChecks.length > 0 && (
                  <>
                    <div className={overviewStyles.sectionLabel}>All clear</div>
                    {clearChecks.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        className={overviewStyles.okRow}
                        title={c.hint}
                        onClick={() => openPage(c.href)}
                      >
                        <Icon
                          icon="lucide:check"
                          width={14}
                          className={styles.ok}
                        />
                        {c.okText}
                      </button>
                    ))}
                  </>
                )}
              </>
            )}
          </div>
        </div>

        {/* ── Estate health ── */}
        <div className={clsx(styles.panel, overviewStyles.col)}>
          <div className={styles.panelTitle}>
            <span>Estate health</span>
          </div>
          <div className={overviewStyles.scroll}>
            {!ready ? (
              overviewState.loading ? (
                loadingText
              ) : (
                <div className={overviewStyles.empty}>No data.</div>
              )
            ) : (
              <>
                <HealthBlock
                  icon="lucide:server"
                  title="Enrollment"
                  hero={
                    devices ? (
                      <>
                        <strong>{active}</strong> of {inventory} enrolled ·{' '}
                        {formatPercent(active, inventory)}
                      </>
                    ) : (
                      '—'
                    )
                  }
                  hint="NCM-enrolled devices of all devices in the monitoring inventory"
                >
                  {devices ? (
                    <Breakdown
                      openPage={openPage}
                      parts={[
                        {
                          key: 'a',
                          label: '✓ Active',
                          value: active,
                          tone: 'ok',
                          hint: 'Enrolled: NCM logs in and backs up the configuration',
                          href: '/ncm/devices?ncm_status=ACTIVE',
                        },
                        {
                          key: 'e',
                          label: '✕ Cannot log in',
                          value: errorCount,
                          tone: 'bad',
                          hint: 'ERROR: no login (unreachable, port closed, wrong credentials)',
                          href: '/ncm/devices?ncm_status=BACKUP_FAILED,ERROR',
                        },
                        {
                          key: 'b',
                          label: '⚠ Backup failed',
                          value: backupFailedCount,
                          tone: 'warn',
                          hint: 'Login worked, fetching the configuration failed',
                          href: '/ncm/devices?ncm_status=BACKUP_FAILED,ERROR',
                        },
                        {
                          key: 'n',
                          label: 'Not configured',
                          value: notConfigured,
                          tone: 'idle',
                          hint: 'Never enrolled. Use Auto-Enroll on the Devices page.',
                          href: '/ncm/devices?ncm_status=NOT_CONFIGURED',
                        },
                        ...otherStatuses.map(([k, v]) => ({
                          key: k,
                          label: k.replace(/_/g, ' ').toLowerCase(),
                          value: v,
                          tone: 'idle',
                          href: '/ncm/devices',
                        })),
                      ]}
                    />
                  ) : (
                    <div className={overviewStyles.empty}>Could not load devices.</div>
                  )}
                </HealthBlock>

                <HealthBlock
                  icon="lucide:archive"
                  title="Backups & baselines"
                  hero={
                    backups ? (
                      <>
                        <strong>{formatPercent(backups.in_sync || 0, backups.devices)}</strong>{' '}
                        match baseline
                      </>
                    ) : (
                      '—'
                    )
                  }
                  hint="Share of enrolled devices whose latest backup equals the baseline"
                >
                  {backups ? (
                    <Breakdown
                      openPage={openPage}
                      parts={[
                        {
                          key: 's',
                          label: '✓ Matches baseline',
                          value: backups.in_sync || 0,
                          tone: 'ok',
                          hint: 'Latest backup equals the baseline',
                          href: '/ncm/changes?status=NO_DRIFT',
                        },
                        {
                          key: 'd',
                          label: '⚠ Changed',
                          value: backups.drift || 0,
                          tone: 'warn',
                          hint: 'Latest backup differs from the baseline',
                          href: '/ncm/changes?status=DRIFT_DETECTED',
                        },
                        {
                          key: 'nb',
                          label: 'No baseline',
                          value: backups.no_baseline || 0,
                          tone: 'idle',
                          hint: 'Has backups but no baseline',
                          href: '/ncm/backups?state=NO_BASELINE',
                        },
                        {
                          key: 'nk',
                          label: 'No backup',
                          value: backups.no_backup || 0,
                          tone: 'idle',
                          hint: 'Enrolled but never backed up',
                          href: '/ncm/backups?state=NO_BACKUP',
                        },
                      ]}
                    />
                  ) : (
                    <div className={overviewStyles.empty}>Could not load backups.</div>
                  )}
                </HealthBlock>

                <HealthBlock
                  icon="lucide:shield-check"
                  title="Compliance"
                  hero={
                    compliance ? (
                      complianceTotal ? (
                        <>
                          <strong>{formatPercent(compliance.COMPLIANT || 0, complianceTotal)}</strong>{' '}
                          passing
                        </>
                      ) : (
                        'not evaluated'
                      )
                    ) : (
                      '—'
                    )
                  }
                  hint="Latest result per device and rule"
                >
                  {compliance ? (
                    complianceTotal ? (
                      <Breakdown
                        openPage={openPage}
                        parts={[
                          {
                            key: 'p',
                            label: '✓ Passing',
                            value: compliance.COMPLIANT || 0,
                            tone: 'ok',
                            hint: 'Device × rule results passing',
                            href: '/ncm/compliance?status=COMPLIANT',
                          },
                          {
                            key: 'f',
                            label: '✕ Failing',
                            value: compliance.NON_COMPLIANT || 0,
                            tone: 'bad',
                            hint: 'Device × rule results failing',
                            href: '/ncm/compliance?status=NON_COMPLIANT',
                          },
                          ...(compliance.ERROR
                            ? [
                                {
                                  key: 'e',
                                  label: '⚠ Error',
                                  value: compliance.ERROR,
                                  tone: 'warn',
                                  hint: 'Device × rule checks that could not be evaluated',
                                  href: '/ncm/compliance?status=ERROR',
                                },
                              ]
                            : []),
                        ]}
                      />
                    ) : (
                      <button
                        type="button"
                        className={styles.linkButton}
                        onClick={() => openPage('/settings/ncm/compliance-policies')}
                      >
                        Define a policy and evaluate it →
                      </button>
                    )
                  ) : (
                    <div className={overviewStyles.empty}>Could not load compliance.</div>
                  )}
                </HealthBlock>

                <HealthBlock icon="lucide:settings-2" title="Setup">
                  <div className={overviewStyles.legend}>
                    <button
                      type="button"
                      className={overviewStyles.legendItem}
                      title={
                        profiles
                          ? `${profiles.active} active of ${profiles.total} SSH / Telnet login profiles`
                          : sectionErrors.credential_profiles
                      }
                      onClick={() => openPage('/settings/ncm/device-logins')}
                    >
                      <Icon icon="lucide:key-round" width={13} />
                      <span className={overviewStyles.legendLabel}>
                        Device login profiles
                      </span>
                      <strong>
                        {profiles ? `${profiles.active}/${profiles.total}` : '—'}
                      </strong>
                    </button>
                    <button
                      type="button"
                      className={overviewStyles.legendItem}
                      title={
                        schedules
                          ? `${schedules.active} active of ${schedules.total} backup schedules`
                          : sectionErrors.schedules
                      }
                      onClick={() => openPage('/settings/ncm/backup-schedules')}
                    >
                      <Icon icon="lucide:calendar-clock" width={13} />
                      <span className={overviewStyles.legendLabel}>Backup schedules</span>
                      <strong>
                        {schedules ? `${schedules.active}/${schedules.total}` : '—'}
                      </strong>
                    </button>
                  </div>
                </HealthBlock>
              </>
            )}
          </div>
        </div>

        {/* ── Recent activity ── */}
        <div className={clsx(styles.panel, overviewStyles.col, overviewStyles.activity)}>
          <div className={styles.panelTitle}>
            <span>Recent activity</span>
          </div>
          {!ready ? (
            overviewState.loading ? (
              loadingText
            ) : (
              <div className={overviewStyles.empty}>No data.</div>
            )
          ) : (
            <>
              <JobSection
                title="Deployments"
                icon="lucide:rocket"
                data={d.recent_deployments}
                names={d.device_names}
                href="/ncm/jobs?tab=deployments"
                empty="No deployments yet. Render a template and deploy it from Templates."
                openPage={openPage}
              />
              <JobSection
                title="Rollbacks"
                icon="lucide:history"
                data={d.recent_rollbacks}
                names={d.device_names}
                href="/ncm/jobs?tab=restores"
                empty="No rollbacks yet. Restore any backup version from Jobs → Rollbacks."
                openPage={openPage}
              />
            </>
          )}
        </div>
      </div>
    </NcmPage>
  );
};

export default NcmOverview;
