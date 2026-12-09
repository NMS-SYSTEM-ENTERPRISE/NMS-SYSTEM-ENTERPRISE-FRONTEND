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
  StatusBadge,
  useLoader,
  usePolling,
} from '../shared/components';
import { errorMessage, formatDateTime, timeAgo } from '../shared/ncm-utils';
import styles from '../shared/ncm.module.css';
import ov from './overview.module.css';

const REFRESH_MS = 120000;
const FAILED_JOB = ['FAILED', 'TIMEOUT'];

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const pct = (part, total) =>
  total ? `${Math.round((part / total) * 100)}%` : '—';

/** One actionable "needs attention" row: count, label, hover detail, 1 click to the list. */
const AttentionRow = ({ tone, icon, count, label, sub, hint, onClick }) => (
  <button
    type="button"
    className={clsx(ov.attn, tone === 'bad' ? ov.attnBad : ov.attnWarn)}
    title={hint}
    onClick={onClick}
  >
    <span className={clsx(ov.attnIcon, styles[tone])}>
      <Icon icon={icon} width={18} />
    </span>
    <span className={clsx(ov.attnCount, styles[tone])}>{count}</span>
    <span className={ov.attnText}>
      <span className={ov.attnLabel}>{label}</span>
      {sub && <span className={ov.attnSub}>{sub}</span>}
    </span>
    <Icon icon="lucide:chevron-right" width={16} className={ov.chev} />
  </button>
);

/** Stacked bar + clickable legend. parts: [{key,label,value,tone,hint,href}] */
const Breakdown = ({ parts, go }) => {
  const total = parts.reduce((s, p) => s + (p.value || 0), 0);
  const toneClass = {
    ok: ov.segOk,
    warn: ov.segWarn,
    bad: ov.segBad,
    idle: ov.segIdle,
  };
  return (
    <>
      <div className={ov.bar} role="img" aria-label="Breakdown">
        {total > 0 &&
          parts
            .filter((p) => p.value > 0)
            .map((p) => (
              <button
                key={p.key}
                type="button"
                className={clsx(ov.seg, toneClass[p.tone])}
                style={{ flexGrow: p.value, flexBasis: 0 }}
                title={`${p.label}: ${p.value} (${pct(p.value, total)})${p.hint ? `\n${p.hint}` : ''}`}
                onClick={() => go(p.href)}
              />
            ))}
      </div>
      <div className={ov.legend}>
        {parts.map((p) => (
          <button
            key={p.key}
            type="button"
            className={ov.legendItem}
            title={`${p.hint || p.label}${total ? ` — ${pct(p.value || 0, total)}` : ''}`}
            onClick={() => go(p.href)}
          >
            <span className={clsx(ov.dot, toneClass[p.tone])} />
            <span className={ov.legendLabel}>{p.label}</span>
            <strong>{p.value ?? '—'}</strong>
          </button>
        ))}
      </div>
    </>
  );
};

const HealthBlock = ({ icon, title, hero, hint, children }) => (
  <div className={ov.block}>
    <div className={ov.blockHead}>
      <span className={ov.blockTitle}>
        <Icon icon={icon} width={15} />
        {title}
      </span>
      {hero && (
        <span className={ov.blockHero} title={hint}>
          {hero}
        </span>
      )}
    </div>
    {children}
  </div>
);

const JobSection = ({ title, icon, data, names, href, empty, go }) => {
  const items = data?.items || [];
  return (
    <div className={ov.jobSection}>
      <div className={ov.jobHead}>
        <span className={ov.blockTitle}>
          <Icon icon={icon} width={15} />
          {title}
          {data?.total > 0 && (
            <span className={ov.titleCount}>{data.total} total</span>
          )}
        </span>
        <Button variant="ghost" size="sm" onClick={() => go(href)}>
          View all <Icon icon="lucide:arrow-right" width={13} />
        </Button>
      </div>
      <div className={ov.jobList}>
        {data === null ? (
          <div className={ov.empty}>Could not load.</div>
        ) : items.length === 0 ? (
          <div className={ov.empty}>{empty}</div>
        ) : (
          items.map((j) => {
            const dev = names?.[j.device_id];
            return (
              <button
                key={j.job_id}
                type="button"
                className={ov.job}
                onClick={() => go(`${href}?job=${j.job_id}`)}
                title={[
                  j.description || j.change_summary,
                  j.error_message && `Error: ${j.error_message}`,
                  j.requested_by && `By ${j.requested_by}`,
                  formatDateTime(j.created_at),
                ]
                  .filter(Boolean)
                  .join('\n')}
              >
                <span className={ov.jobId}>#{j.job_id}</span>
                <span className={styles.listItemMain}>
                  <div className={clsx(styles.cellMain, styles.ellipsis)}>
                    {dev?.name || `Device #${j.device_id}`}
                  </div>
                  <div
                    className={clsx(
                      styles.cellSub,
                      styles.mono,
                      styles.ellipsis
                    )}
                  >
                    {dev?.ip || ''}
                    {j.lines_added || j.lines_removed
                      ? ` · +${j.lines_added || 0}/-${j.lines_removed || 0}`
                      : ''}
                  </div>
                </span>
                <span className={ov.jobMeta}>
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
  const go = (href) => router.push(href);
  // One request for the whole screen (counters + recent jobs + their device names)
  const res = useLoader(() => getNcmOverviewApi(), []);
  usePolling(() => res.reload(true), REFRESH_MS, true);
  const [loadedAt, setLoadedAt] = useState(null);
  useEffect(() => {
    if (res.data) setLoadedAt(new Date());
  }, [res.data]);

  const d = res.data || {};
  const ready = Boolean(res.data);
  const sectionErrors = d.errors || {};
  const failedSections = Object.keys(sectionErrors);
  const devices = d.devices; // null when that section failed
  const counts = devices?.status_counts || {};
  const bt = d.backups;
  const cp = d.compliance;
  const sch = d.schedules;
  const prof = d.credential_profiles;

  const active = counts.ACTIVE || 0;
  const errorN = counts.ERROR || 0;
  const backupFailedN = counts.BACKUP_FAILED || 0;
  const notConfigured = counts.NOT_CONFIGURED || 0;
  const inventory = devices?.total ?? 0;
  const otherStatuses = Object.entries(counts).filter(
    ([k]) => !['ACTIVE', 'ERROR', 'BACKUP_FAILED', 'NOT_CONFIGURED'].includes(k)
  );
  const failedJobs = (data) =>
    (data?.items || []).filter((j) => FAILED_JOB.includes(j.status)).length;
  const failedDeploys = failedJobs(d.recent_deployments);
  const failedRollbacks = failedJobs(d.recent_rollbacks);

  // ── What needs attention now (only shown when > 0; the rest is listed as "all clear") ──
  const checks = [
    devices && {
      key: 'unreachable',
      tone: 'bad',
      icon: 'lucide:plug-zap',
      count: errorN + backupFailedN,
      label: 'Login / backup failed',
      sub: `${errorN} cannot log in · ${backupFailedN} backup failed`,
      hint: 'ERROR: NCM could not log in (unreachable, port closed, wrong credentials).\nBACKUP FAILED: login worked but fetching the configuration failed.\nClick to open these devices in Device Enrollment.',
      href: '/ncm/devices?ncm_status=BACKUP_FAILED,ERROR',
      okText: 'Every enrolled device is reachable',
    },
    bt && {
      key: 'drift',
      tone: 'warn',
      icon: 'lucide:git-compare',
      count: bt.drift || 0,
      label: '⚠ Changed from baseline',
      sub: `${bt.recent_change || 0} changed in the last 7 days`,
      hint: 'Latest backup differs from the baseline (uptime / clock lines ignored). Review the diff, then accept it as the new baseline or roll back.',
      href: '/ncm/drift?status=DRIFT_DETECTED',
      okText: 'All configurations match their baseline',
    },
    cp && {
      key: 'compliance',
      tone: 'bad',
      icon: 'lucide:shield-alert',
      count: cp.NON_COMPLIANT || 0,
      label: 'Compliance failures',
      sub: 'Failing device × rule results (latest evaluation)',
      hint: 'Latest compliance result per device and rule: failing. Click to see which devices and rules.',
      href: '/ncm/compliance?tab=results&status=NON_COMPLIANT',
      okText: 'No compliance rule is failing',
    },
    sch && {
      key: 'schedules',
      tone: 'warn',
      icon: 'lucide:calendar-x',
      count: sch.with_failures || 0,
      label: 'Schedules with failed devices',
      sub: 'Some devices failed in the last run',
      hint: 'Active backup schedules whose last run had at least one failed device.',
      href: '/ncm/backups?tab=schedules',
      okText: 'Every schedule ran without failures',
    },
    sch &&
      active > 0 &&
      (sch.active || 0) === 0 && {
        key: 'noSchedule',
        tone: 'warn',
        icon: 'lucide:calendar-off',
        count: 0,
        forceShow: true,
        label: 'Active backup schedules',
        sub: 'Backups only run when started manually',
        hint: `${plural(active, 'device')} enrolled but no active backup schedule${sch.total ? ` (${sch.total} paused)` : ''}. Create a daily schedule so changes are caught automatically.`,
        href: '/ncm/backups?tab=schedules',
      },
    bt && {
      key: 'noBackup',
      tone: 'warn',
      icon: 'lucide:archive-x',
      count: (bt.no_backup || 0) + (bt.no_baseline || 0),
      label: 'No backup / baseline',
      sub: `${bt.no_backup || 0} without backup · ${bt.no_baseline || 0} without baseline`,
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
      href: '/ncm/deployments',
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
      href: '/ncm/rollback',
      okText: d.recent_rollbacks.total
        ? 'Recent rollbacks succeeded'
        : 'No rollbacks yet',
    },
  ].filter(Boolean);
  const attention = checks.filter((c) => c.count > 0 || c.forceShow);
  const clear = checks.filter((c) => !(c.count > 0 || c.forceShow));
  const attentionTotal = attention.length;

  // Setup checklist: only while the basics are missing
  const showSetup =
    ready && ((prof && prof.total === 0) || (devices && active === 0));
  const steps = [
    {
      path: '/ncm/credentials',
      icon: 'lucide:key-round',
      title: 'Credential profiles',
      text: 'Store SSH / Telnet logins once and reuse them.',
      done: (prof?.total || 0) > 0,
    },
    {
      path: '/ncm/devices',
      icon: 'lucide:server',
      title: 'Enroll devices',
      text: 'Test access, then enroll manually or auto-enroll the inventory.',
      done: active > 0,
    },
    {
      path: '/ncm/backups?tab=schedules',
      icon: 'lucide:calendar-clock',
      title: 'Schedule backups',
      text: 'Hourly, daily, weekly or monthly backups for a device, a group, all devices, or by type, vendor and IP range.',
      done: (sch?.total || 0) > 0,
    },
    {
      path: '/ncm/changes?baseline_policy=1',
      icon: 'lucide:archive',
      title: 'Baselines',
      text: 'Automatic: the first backup of a device becomes its baseline.',
      done: (bt?.devices || 0) > 0 && !bt?.no_baseline,
    },
    {
      path: '/ncm/compliance?tab=policies',
      icon: 'lucide:shield-check',
      title: 'Compliance',
      text: 'Define required / forbidden config rules and evaluate them.',
      done: (cp?.COMPLIANT || 0) + (cp?.NON_COMPLIANT || 0) > 0,
    },
    {
      path: '/ncm/templates',
      icon: 'lucide:file-code',
      title: 'Templates & deploy',
      text: 'Render validated templates and push them with pre-backup and verification.',
      done: (d.recent_deployments?.total || 0) > 0,
    },
  ];
  const nextStep = steps.findIndex((s) => !s.done);

  const cpTotal = (cp?.COMPLIANT || 0) + (cp?.NON_COMPLIANT || 0);
  const loadingText = <div className={ov.empty}>Loading…</div>;

  return (
    <NcmPage
      title="Overview"
      icon="lucide:file-cog"
      description="Start here: what needs attention now, the state of the estate, and the latest changes. Click any number to open the filtered list."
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
                ? `Updated ${loadedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })}`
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
          <Button
            variant="secondary"
            size="sm"
            onClick={() => res.reload()}
            disabled={res.loading}
          >
            <Icon
              icon={res.loading ? 'lucide:loader-2' : 'lucide:refresh-cw'}
              width={14}
              className={res.loading ? 'spin' : undefined}
            />{' '}
            Refresh
          </Button>
        ),
      }}
    >
      {res.error && (
        <div className={styles.notice}>
          Could not load the overview: {errorMessage(res.error)}
        </div>
      )}

      {showSetup && (
        <div className={styles.panel}>
          <div className={styles.panelTitle}>
            <span>Getting started</span>
            <span className={ov.titleCount}>
              {steps.filter((s) => s.done).length} of {steps.length} done
            </span>
          </div>
          <div className={ov.steps}>
            {steps.map((s, i) => (
              <button
                key={s.path}
                type="button"
                className={clsx(
                  ov.step,
                  s.done && ov.stepDone,
                  i === nextStep && ov.stepNext
                )}
                title={s.text}
                onClick={() => go(s.path)}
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

      <div className={ov.grid}>
        {/* ── Needs attention ── */}
        <div className={clsx(styles.panel, ov.col)}>
          <div className={styles.panelTitle}>
            <span>Needs attention</span>
          </div>
          <div className={ov.scroll}>
            {!ready ? (
              res.loading ? (
                loadingText
              ) : (
                <div className={ov.empty}>No data.</div>
              )
            ) : (
              <>
                {attention.length === 0 ? (
                  <div className={ov.allClear}>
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
                      onClick={() => go(c.href)}
                    />
                  ))
                )}
                {clear.length > 0 && (
                  <>
                    <div className={ov.sectionLabel}>All clear</div>
                    {clear.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        className={ov.okRow}
                        title={c.hint}
                        onClick={() => go(c.href)}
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
        <div className={clsx(styles.panel, ov.col)}>
          <div className={styles.panelTitle}>
            <span>Estate health</span>
          </div>
          <div className={ov.scroll}>
            {!ready ? (
              res.loading ? (
                loadingText
              ) : (
                <div className={ov.empty}>No data.</div>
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
                        {pct(active, inventory)}
                      </>
                    ) : (
                      '—'
                    )
                  }
                  hint="NCM-enrolled devices of all devices in the monitoring inventory"
                >
                  {devices ? (
                    <Breakdown
                      go={go}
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
                          value: errorN,
                          tone: 'bad',
                          hint: 'ERROR: no login (unreachable, port closed, wrong credentials)',
                          href: '/ncm/devices?ncm_status=BACKUP_FAILED,ERROR',
                        },
                        {
                          key: 'b',
                          label: '⚠ Backup failed',
                          value: backupFailedN,
                          tone: 'warn',
                          hint: 'Login worked, fetching the configuration failed',
                          href: '/ncm/devices?ncm_status=BACKUP_FAILED,ERROR',
                        },
                        {
                          key: 'n',
                          label: 'Not configured',
                          value: notConfigured,
                          tone: 'idle',
                          hint: 'Never enrolled. Use Auto-Enroll on Device Enrollment.',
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
                    <div className={ov.empty}>Could not load devices.</div>
                  )}
                </HealthBlock>

                <HealthBlock
                  icon="lucide:archive"
                  title="Backups & baselines"
                  hero={
                    bt ? (
                      <>
                        <strong>{pct(bt.in_sync || 0, bt.devices)}</strong>{' '}
                        match baseline
                      </>
                    ) : (
                      '—'
                    )
                  }
                  hint="Share of enrolled devices whose latest backup equals the baseline"
                >
                  {bt ? (
                    <Breakdown
                      go={go}
                      parts={[
                        {
                          key: 's',
                          label: '✓ Matches baseline',
                          value: bt.in_sync || 0,
                          tone: 'ok',
                          hint: 'Latest backup equals the baseline',
                          href: '/ncm/drift?status=NO_DRIFT',
                        },
                        {
                          key: 'd',
                          label: '⚠ Changed',
                          value: bt.drift || 0,
                          tone: 'warn',
                          hint: 'Latest backup differs from the baseline',
                          href: '/ncm/drift?status=DRIFT_DETECTED',
                        },
                        {
                          key: 'nb',
                          label: 'No baseline',
                          value: bt.no_baseline || 0,
                          tone: 'idle',
                          hint: 'Has backups but no baseline',
                          href: '/ncm/backups',
                        },
                        {
                          key: 'nk',
                          label: 'No backup',
                          value: bt.no_backup || 0,
                          tone: 'idle',
                          hint: 'Enrolled but never backed up',
                          href: '/ncm/backups',
                        },
                      ]}
                    />
                  ) : (
                    <div className={ov.empty}>Could not load backups.</div>
                  )}
                </HealthBlock>

                <HealthBlock
                  icon="lucide:shield-check"
                  title="Compliance"
                  hero={
                    cp ? (
                      cpTotal ? (
                        <>
                          <strong>{pct(cp.COMPLIANT || 0, cpTotal)}</strong>{' '}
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
                  {cp ? (
                    cpTotal ? (
                      <Breakdown
                        go={go}
                        parts={[
                          {
                            key: 'p',
                            label: '✓ Passing',
                            value: cp.COMPLIANT || 0,
                            tone: 'ok',
                            hint: 'Device × rule results passing',
                            href: '/ncm/compliance?tab=results&status=COMPLIANT',
                          },
                          {
                            key: 'f',
                            label: '✕ Failing',
                            value: cp.NON_COMPLIANT || 0,
                            tone: 'bad',
                            hint: 'Device × rule results failing',
                            href: '/ncm/compliance?tab=results&status=NON_COMPLIANT',
                          },
                        ]}
                      />
                    ) : (
                      <button
                        type="button"
                        className={styles.linkButton}
                        onClick={() => go('/ncm/compliance?tab=policies')}
                      >
                        Define a policy and evaluate it →
                      </button>
                    )
                  ) : (
                    <div className={ov.empty}>Could not load compliance.</div>
                  )}
                </HealthBlock>

                <HealthBlock icon="lucide:settings-2" title="Setup">
                  <div className={ov.legend}>
                    <button
                      type="button"
                      className={ov.legendItem}
                      title={
                        prof
                          ? `${prof.active} active of ${prof.total} SSH / Telnet login profiles`
                          : sectionErrors.credential_profiles
                      }
                      onClick={() => go('/ncm/credentials')}
                    >
                      <Icon icon="lucide:key-round" width={13} />
                      <span className={ov.legendLabel}>
                        Credential profiles
                      </span>
                      <strong>
                        {prof ? `${prof.active}/${prof.total}` : '—'}
                      </strong>
                    </button>
                    <button
                      type="button"
                      className={ov.legendItem}
                      title={
                        sch
                          ? `${sch.active} active of ${sch.total} backup schedules`
                          : sectionErrors.schedules
                      }
                      onClick={() => go('/ncm/backups?tab=schedules')}
                    >
                      <Icon icon="lucide:calendar-clock" width={13} />
                      <span className={ov.legendLabel}>Backup schedules</span>
                      <strong>
                        {sch ? `${sch.active}/${sch.total}` : '—'}
                      </strong>
                    </button>
                  </div>
                </HealthBlock>
              </>
            )}
          </div>
        </div>

        {/* ── Recent activity ── */}
        <div className={clsx(styles.panel, ov.col, ov.activity)}>
          <div className={styles.panelTitle}>
            <span>Recent activity</span>
          </div>
          {!ready ? (
            res.loading ? (
              loadingText
            ) : (
              <div className={ov.empty}>No data.</div>
            )
          ) : (
            <>
              <JobSection
                title="Deployments"
                icon="lucide:rocket"
                data={d.recent_deployments}
                names={d.device_names}
                href="/ncm/deployments"
                empty="No deployments yet. Render a template and deploy it from Templates."
                go={go}
              />
              <JobSection
                title="Rollbacks"
                icon="lucide:history"
                data={d.recent_rollbacks}
                names={d.device_names}
                href="/ncm/rollback"
                empty="No rollbacks yet. Restore any backup version from Rollback & Recovery."
                go={go}
              />
            </>
          )}
        </div>
      </div>
    </NcmPage>
  );
};

export default NcmOverview;
