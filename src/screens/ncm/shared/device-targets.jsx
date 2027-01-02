'use client';

import { Button } from '@/components/ui/button';
import { previewScheduleTargetsApi } from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import { DataTable, StatusBadge } from '@/screens/ncm/shared/components';
import { errorMessage, toOptions } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import local from './device-targets.module.css';

// Light client-side check; the server validates strictly (python ipaddress)
const IPV4_OR_CIDR =
  /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}(\/([0-9]|[12]\d|3[0-2]))?$/;

const isIpOrCidr = (v) =>
  IPV4_OR_CIDR.test(v) ||
  (v.includes(':') && /^[0-9a-fA-F:.]+(\/\d{1,3})?$/.test(v));

export const splitIps = (text) =>
  (text || '')
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

/** Schedule target fields of the form, as sent to the API. */
export const buildTargetBody = (form) => ({
  schedule_scope: form.schedule_scope,
  device_id: form.schedule_scope === 'DEVICE' ? form.device_id : null,
  device_group:
    form.schedule_scope === 'DEVICE_GROUP' ? form.device_group || null : null,
  target_filters:
    form.schedule_scope === 'DEVICE_FILTER'
      ? {
          device_types: form.filter_types || [],
          device_groups: form.filter_groups || [],
          vendors: form.filter_vendors || [],
          ip_addresses: splitIps(form.filter_ips),
        }
      : null,
});

/** Problem with the target settings that should block preview/save, or null. */
export const getTargetProblem = (form) => {
  if (form.schedule_scope === 'DEVICE' && !form.device_id)
    return 'Choose a device';
  if (form.schedule_scope === 'DEVICE_GROUP' && !form.device_group)
    return 'Choose a device group';
  if (form.schedule_scope === 'DEVICE_FILTER') {
    const ips = splitIps(form.filter_ips);
    const invalidIps = ips.filter((v) => !isIpOrCidr(v));
    if (invalidIps.length)
      return `Not an IP address or CIDR: ${invalidIps.slice(0, 3).join(', ')}${invalidIps.length > 3 ? '…' : ''}`;
    if (
      !ips.length &&
      !form.filter_types?.length &&
      !form.filter_groups?.length &&
      !form.filter_vendors?.length
    )
      return 'Choose at least one device type, group, vendor or IP address';
  }
  return null;
};

export const filtersToForm = (f) => ({
  filter_types: f?.device_types || [],
  filter_groups: f?.device_groups || [],
  filter_vendors: f?.vendors || [],
  filter_ips: (f?.ip_addresses || []).join('\n'),
});

// Options from /devices/filter-options plus any stored value no longer in them
export const mergeOptions = (values = [], selected = []) =>
  toOptions([
    ...values,
    ...selected.filter(
      (s) => !values.some((v) => String(v).toLowerCase() === s.toLowerCase())
    ),
  ]);

/** Live "N devices match" preview with an expandable device list. */
export const TargetPreview = ({ form }) => {
  const [state, setState] = useState({ loading: false });
  const [open, setOpen] = useState(false);
  const requestNumber = useRef(0);
  const problem = getTargetProblem(form);
  const key = JSON.stringify(buildTargetBody(form));

  useEffect(() => {
    if (problem) {
      setState({ loading: false });
      return undefined;
    }
    const id = ++requestNumber.current;
    setState((s) => ({ ...s, loading: true }));
    const t = setTimeout(() => {
      previewScheduleTargetsApi(JSON.parse(key), { limit: 500 })
        .then(
          (data) =>
            id === requestNumber.current &&
            setState({ loading: false, data, error: null })
        )
        .catch(
          (error) =>
            id === requestNumber.current &&
            setState({ loading: false, data: null, error })
        );
    }, 450);
    return () => clearTimeout(t);
  }, [key, problem]);

  if (problem) return <div className={styles.cellSub}>{problem}</div>;
  if (state.error)
    return (
      <div className={styles.bad}>
        {errorMessage(state.error, 'Could not preview matching devices')}
      </div>
    );
  const d = state.data;
  if (!d)
    return <div className={styles.cellSub}>Checking matching devices…</div>;
  const columns = [
    { key: 'device', label: 'Device' },
    { key: 'vendor', label: 'Vendor' },
    { key: 'device_type', label: 'Type' },
    { key: 'device_group', label: 'Group' },
    { key: 'ncm_status', label: 'NCM' },
  ];
  return (
    <div>
      <div className={clsx(local.previewHead, styles.cellSub)}>
        <span
          title={
            d.matched_not_active
              ? 'Devices that are not enrolled in NCM are skipped at run time'
              : undefined
          }
        >
          <strong className={d.matched_ncm_active ? styles.ok : styles.warn}>
            {d.matched_ncm_active ? '✓' : '⚠'} {d.matched_devices} device
            {d.matched_devices === 1 ? '' : 's'} match
          </strong>{' '}
          ({d.matched_ncm_active} enrolled in NCM
          {d.matched_not_active
            ? `, ${d.matched_not_active} not enrolled will be skipped`
            : ''}
          ){state.loading ? ' …' : ''}
        </span>
        {d.matched_devices > 0 && (
          <Button size="sm" variant="secondary" onClick={() => setOpen(!open)}>
            <Icon
              icon={open ? 'lucide:chevron-up' : 'lucide:chevron-down'}
              width={14}
            />{' '}
            {open ? 'Hide devices' : 'Show devices'}
          </Button>
        )}
      </div>
      {open && d.matched_devices > 0 && (
        <div className={local.previewTable}>
          <DataTable
            height="sm"
            columns={columns}
            data={d.devices}
            keyExtractor={(x) => x.device_id}
            renderCell={(x, col) => {
              if (col.key === 'device')
                return (
                  <div>
                    <div className={styles.cellMain}>{x.device_name}</div>
                    <div className={`${styles.cellSub} ${styles.mono}`}>
                      {x.device_ip}
                    </div>
                  </div>
                );
              if (col.key === 'ncm_status')
                return <StatusBadge status={x.ncm_status} />;
              return x[col.key] || '—';
            }}
          />
          {d.truncated && (
            <div className={styles.cellSub}>
              Showing the first {d.devices.length} devices.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
