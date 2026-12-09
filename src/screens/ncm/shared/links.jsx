'use client';

/**
 * Cross-screen links (spec §3.5) + device quick view (§0.3) + device pickers.
 * Device name → quick view inside grids of pages that opt in (NcmPage deviceQuickView), else the
 * full page /ncm/devices/{id}.
 */
import { SelectComponent } from '@/components/ui/select';
import {
  getBackupSummaryApi,
  getNcmDeviceApi,
  listComplianceResultsApi,
  listNcmDevicesApi,
} from '@/networking/ncm/ncm-apis';
import clsx from 'clsx';
import Link from 'next/link';
import { createContext, useContext, useEffect, useState } from 'react';
import { NcmDrawer, StatusStrip } from './drawer';
import { useLoader, useUrlParams } from './hooks';
import {
  NCM_HREF,
  backupHealth,
  errorMessage,
  formatDateTimeFull,
  platformMismatch,
  PLATFORM_GUARD_MSG,
  staleness,
} from './ncm-utils';
import styles from './ncm.module.css';
import {
  DiffCount,
  NcmButton,
  NcmEmpty,
  NcmErrorBanner,
  NcmPill,
  StatusBadge,
  TimeAgo,
  ToneText,
  VersionTag,
} from './primitives';

/**
 * Quick-view context. NcmPage provides { param } when `deviceQuickView` is on; DataTable marks
 * its body as a grid. DeviceLink inside a grid on such a page opens the quick view.
 */
export const QuickViewContext = createContext(null);
export const GridContext = createContext(false);

/**
 * <DeviceLink id={12} name="core-sw-12" ip="10.1.1.12" />            // auto: quick view in grids
 * <DeviceLink id={12} name="core-sw-12" page />                       // always the full page
 * <DeviceLink id={12} name="…" tab="versions" />                      // page tab
 * <DeviceLink id={12} name="…" onClick={(id) => …} />                 // custom
 * showIp → IP on a second line (comfortable density / non-grid); ip only in title otherwise.
 */
export const DeviceLink = ({
  id,
  name,
  ip,
  showIp,
  tab,
  page,
  quick,
  onClick,
  className,
}) => {
  const qv = useContext(QuickViewContext);
  const inGrid = useContext(GridContext);
  const [, setParams] = useUrlParams();
  const label = name || ip || (id != null ? `Device #${id}` : '—');
  if (id == null) return <span className={className}>{label}</span>;
  const useQuick = !page && !tab && (quick ?? (inGrid && !!qv));
  const title = `${label}${ip && ip !== label ? ` (${ip})` : ''} — ${useQuick ? 'quick view' : 'open device'}`;
  const text = (
    <>
      {useQuick || onClick ? (
        <button
          type="button"
          className={clsx(styles.deviceLink, className)}
          title={title}
          onClick={(e) => {
            e.stopPropagation();
            if (onClick) onClick(id);
            else setParams({ [qv?.param || 'device']: id }, { push: true });
          }}
        >
          {label}
        </button>
      ) : (
        <Link
          href={NCM_HREF.device(id, { tab })}
          className={clsx(styles.deviceLink, className)}
          title={title}
          onClick={(e) => e.stopPropagation()}
        >
          {label}
        </Link>
      )}
    </>
  );
  if (!showIp || !ip) return text;
  return (
    <span className={styles.deviceCell}>
      {text}
      <span className={styles.deviceCellIp}>{ip}</span>
    </span>
  );
};

/** Version link: <VersionLink deviceId={12} versionId={395} n={41} baseline latest /> → device Versions tab. */
export const VersionLink = ({
  deviceId,
  versionId,
  n,
  baseline,
  latest,
  showWord,
}) => (
  <VersionTag
    n={n}
    baseline={baseline}
    latest={latest}
    showWord={showWord}
    href={
      deviceId != null && versionId != null
        ? NCM_HREF.version(deviceId, versionId)
        : undefined
    }
  />
);

/** Job link: <JobLink type="deployment|restore" id={123} /> → "#123". */
export const JobLink = ({ type = 'deployment', id, children }) =>
  id == null ? (
    <span className={styles.muted}>—</span>
  ) : (
    <Link
      href={NCM_HREF.job(type, id)}
      className={styles.link}
      onClick={(e) => e.stopPropagation()}
    >
      {children ?? `#${id}`}
    </Link>
  );

/** Run link: <RunLink runId="…" label="DEP-12" type="deployments|restores" />. */
export const RunLink = ({ runId, label, type = 'deployments' }) =>
  runId ? (
    <Link
      href={NCM_HREF.run(runId, type)}
      className={styles.link}
      onClick={(e) => e.stopPropagation()}
    >
      {label || runId}
    </Link>
  ) : (
    <span className={styles.muted}>—</span>
  );

/* ── Device quick view (480px drawer) ──────────────────────────────────────── */

const ncmBackupCell = (dev, sum) => {
  const health = backupHealth({
    ncm_status: dev?.ncm_status,
    last_backup_at: sum?.last_backup_at || dev?.last_backup_at,
  });
  const at = sum?.last_backup_at || dev?.last_backup_at;
  if (health === 'unmanaged') return <span className={styles.muted}>—</span>;
  if (health === 'failed')
    return (
      <ToneText
        tone="critical"
        title={at ? `Last good backup ${formatDateTimeFull(at)}` : undefined}
      >
        Failed
      </ToneText>
    );
  if (health === 'never') return <ToneText tone="neutral">Never</ToneText>;
  return <TimeAgo ts={at} stale />;
};

const driftCell = (sum) => {
  if (!sum?.latest) return <span className={styles.muted}>—</span>;
  const st = sum.drift?.status;
  if (st === 'DRIFT')
    return (
      <StatusBadge
        status="DRIFT"
        suffix={`+${sum.drift.lines_added || 0}/−${sum.drift.lines_removed || 0}`}
      />
    );
  if (st === 'IN_SYNC') return <StatusBadge status="IN_SYNC" />;
  return <StatusBadge status="NO_BASELINE" />;
};

/**
 * Quick view drawer for one device. Uncontrolled: reads/clears ?device= (or `param`).
 * Controlled: <DeviceQuickView deviceId={id} onClose={…} />.
 * `actions(device)` → extra footer nodes (screen-owned verbs, e.g. Back Up Now).
 */
export const DeviceQuickView = ({
  deviceId: controlledId,
  onClose,
  param = 'device',
  actions,
}) => {
  const [params, setParams] = useUrlParams();
  const id = controlledId ?? (params[param] ? Number(params[param]) : null);
  const close = () => (onClose ? onClose() : setParams({ [param]: null }));
  const { data, loading, error, reload } = useLoader(async () => {
    if (!id) return null;
    const [dev, summary, comp] = await Promise.all([
      getNcmDeviceApi(id),
      getBackupSummaryApi({ device_ids: String(id) }).catch(() => null),
      listComplianceResultsApi({
        device_id: id,
        latest_only: true,
        page_size: 500,
      }).catch(() => null),
    ]);
    return { dev, sum: summary?.devices?.[0] || null, comp };
  }, [id]);
  if (!id) return null;
  const dev = data?.dev;
  const sum = data?.sum;
  const failing = (data?.comp?.items || []).filter(
    (r) => r.status === 'NON_COMPLIANT'
  );
  const errors = (data?.comp?.items || []).filter((r) => r.status === 'ERROR');
  const evaluated = (data?.comp?.items || []).length;
  const compCell = !evaluated ? (
    <StatusBadge status="NOT_EVALUATED" />
  ) : failing.length ? (
    <StatusBadge tone="critical" label={`${failing.length} failing`} />
  ) : errors.length ? (
    <StatusBadge
      tone="medium"
      label={`${errors.length} errors`}
      icon="lucide:circle-alert"
    />
  ) : (
    <StatusBadge status="COMPLIANT" label="Passing" />
  );
  return (
    <NcmDrawer
      open
      onClose={close}
      title={dev?.device_name || dev?.device_ip || `Device #${id}`}
      titleMono
      subtitle={
        dev ? (
          <>
            <span className={styles.mono}>{dev.device_ip}</span>
            {dev.vendor && <NcmPill>{dev.vendor}</NcmPill>}
            {dev.device_group && <NcmPill>{dev.device_group}</NcmPill>}
          </>
        ) : null
      }
      status={dev ? <StatusBadge status={dev.ncm_status} kind="ncm" /> : null}
      ariaLabel="Device quick view"
      footer={
        <>
          {actions?.(dev)}
          <div className={styles.drawerFooterEnd}>
            <NcmButton
              variant="primary"
              icon="lucide:external-link"
              href={NCM_HREF.device(id)}
            >
              Open device
            </NcmButton>
          </div>
        </>
      }
    >
      {error && (
        <NcmErrorBanner
          title={
            error?.detail && /not found/i.test(errorMessage(error))
              ? 'Device not found'
              : "Couldn't load this device"
          }
          error={error}
          onRetry={reload}
        />
      )}
      {loading && !dev && (
        <span
          className={clsx(styles.skeleton)}
          style={{ height: 64, width: '100%' }}
        />
      )}
      {dev && (
        <>
          {platformMismatch(dev) && (
            <div className={clsx(styles.notice, styles.noticeWarn)}>
              Platform is <span className={styles.mono}>cisco_ios</span> on a{' '}
              {dev.vendor} device. {PLATFORM_GUARD_MSG}
            </div>
          )}
          <StatusStrip
            cells={[
              {
                label: 'NCM status',
                value: <StatusBadge status={dev.ncm_status} kind="ncm" />,
              },
              { label: 'Backup', value: ncmBackupCell(dev, sum) },
              { label: 'Baseline', value: driftCell(sum) },
              { label: 'Compliance', value: compCell },
            ]}
          />
          {dev.ncm_status === 'NOT_CONFIGURED' ? (
            <NcmEmpty
              kind="first-use"
              compact
              icon="lucide:server-off"
              title="Not managed by NCM"
              text="Enroll this device to take backups, track changes and check compliance."
            />
          ) : null}
          <dl className={styles.kv}>
            <dt>Hostname</dt>
            <dd className={styles.mono}>{dev.device_name || '—'}</dd>
            <dt>IP address</dt>
            <dd className={styles.mono}>{dev.device_ip}</dd>
            <dt>Vendor / model</dt>
            <dd>
              {[dev.vendor, dev.model].filter(Boolean).join(' · ') || '—'}
            </dd>
            <dt>Type</dt>
            <dd>{dev.device_type || '—'}</dd>
            <dt>Group</dt>
            <dd>{dev.device_group || '—'}</dd>
            <dt>Platform</dt>
            <dd className={styles.mono}>{dev.platform || '—'}</dd>
            <dt>Firmware</dt>
            <dd>{dev.firmware_version || '—'}</dd>
            <dt>Credential profile</dt>
            <dd>
              {dev.credential_profile_id ? (
                <Link
                  className={styles.link}
                  href={NCM_HREF.credential(dev.credential_profile_id)}
                >
                  {dev.credential_profile_name ||
                    `#${dev.credential_profile_id}`}
                </Link>
              ) : (
                '—'
              )}
            </dd>
            <dt>Latest version</dt>
            <dd>
              {sum?.latest ? (
                <>
                  <VersionLink
                    deviceId={id}
                    versionId={sum.latest.id}
                    n={sum.latest.version_number}
                    latest
                  />{' '}
                  <TimeAgo ts={sum.latest.collected_at} />
                </>
              ) : (
                '—'
              )}
            </dd>
            <dt>Baseline</dt>
            <dd>
              {sum?.baseline ? (
                <VersionLink
                  deviceId={id}
                  versionId={sum.baseline.id}
                  n={sum.baseline.version_number}
                  baseline
                />
              ) : (
                '—'
              )}
            </dd>
            <dt>Last change</dt>
            <dd>
              {sum?.last_change ? (
                <>
                  <DiffCount
                    added={sum.last_change.lines_added}
                    removed={sum.last_change.lines_removed}
                  />{' '}
                  <TimeAgo ts={sum.last_change.changed_at} />
                </>
              ) : (
                '—'
              )}
            </dd>
            <dt>Versions</dt>
            <dd>{sum?.version_count ?? '—'}</dd>
          </dl>
          {failing.length > 0 && (
            <div>
              <div className={styles.sectionLabel}>Failing rules</div>
              <ul className={styles.willNotList}>
                {failing.slice(0, 5).map((r) => (
                  <li key={r.id}>
                    <StatusBadge
                      status={r.severity}
                      className={styles.sevSolid}
                    />{' '}
                    <Link
                      className={styles.link}
                      href={NCM_HREF.complianceRule(r.rule_id)}
                    >
                      {r.rule_name || `Rule #${r.rule_id}`}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {staleness(sum?.last_backup_at || dev.last_backup_at).stale && (
            <div className={clsx(styles.notice, styles.noticeWarn)}>
              The latest backup is stale. Changes made since then are not known
              yet.
            </div>
          )}
        </>
      )}
    </NcmDrawer>
  );
};

/* ── Pickers / labels (legacy API kept) ────────────────────────────────────── */

/**
 * Device picker backed by GET /ncm/devices.
 * activeOnly: only NCM ACTIVE (enrolled) devices.
 */
export const DevicePicker = ({
  value,
  onChange,
  activeOnly = false,
  isMulti = false,
  placeholder = 'Select device…',
}) => {
  const [options, setOptions] = useState([]);
  useEffect(() => {
    let alive = true;
    listNcmDevicesApi({
      page_size: 500,
      ncm_status: activeOnly ? 'ACTIVE' : undefined,
      sort_by: 'device_name',
      fields: 'device_id,device_ip,device_name,vendor,ncm_status',
    })
      .then((res) => {
        if (!alive) return;
        setOptions(
          (res?.devices || []).map((d) => ({
            value: d.device_id,
            label: `${d.device_name || d.device_ip} (${d.device_ip})${d.vendor ? ` · ${d.vendor}` : ''}`,
          }))
        );
      })
      .catch(() => setOptions([]));
    return () => {
      alive = false;
    };
  }, [activeOnly]);
  return (
    <SelectComponent
      options={options}
      value={value}
      isMulti={isMulti}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value === '' ? null : e.target.value)}
      menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
    />
  );
};

/** Two-line device label (name + IP) from a useDeviceNames() map. `link` makes the name a DeviceLink. */
export const DeviceLabel = ({ id, names, link }) => {
  const d = names?.[id];
  if (!d) return <span>Device #{id}</span>;
  return (
    <div>
      <div className={styles.cellMain}>
        {link ? <DeviceLink id={id} name={d.name} ip={d.ip} /> : d.name}
      </div>
      <div className={`${styles.cellSub} ${styles.mono}`}>{d.ip}</div>
    </div>
  );
};
