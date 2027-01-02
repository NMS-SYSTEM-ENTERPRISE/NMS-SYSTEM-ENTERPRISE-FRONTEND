'use client';

/**
 * Cross-screen links + device quick view + device pickers.
 * Device name → quick view inside grids of pages that opt in (NcmPage deviceQuickView), else the
 * full page /ncm/devices/{id}.
 */
import { SelectComponent } from '@/components/ui/select';
import { listNcmDevicesApi } from '@/networking/ncm/ncm-apis';
import { useEffect, useState } from 'react';
import styles from './ncm.module.css';

/* ── Device quick view (480px drawer) ──────────────────────────────────────── */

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
  const [failed, setFailed] = useState(false);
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
        setFailed(false);
        setOptions(
          (res?.devices || []).map((d) => ({
            value: d.device_id,
            label: `${d.device_name || d.device_ip} (${d.device_ip})${d.vendor ? ` · ${d.vendor}` : ''}`,
          }))
        );
      })
      .catch(() => {
        if (!alive) return;
        setOptions([]);
        setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [activeOnly]);
  return (
    <SelectComponent
      options={options}
      value={value}
      isMulti={isMulti}
      placeholder={failed ? 'Could not load the devices' : placeholder}
      onChange={(e) => onChange(e.target.value === '' ? null : e.target.value)}
      menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
    />
  );
};

/** Two-line device label (name + IP) from a useDeviceNames() map. `link` makes the name a DeviceLink. */
export const DeviceLabel = ({ id, names }) => {
  const d = names?.[id];
  if (!d) return <span>Device #{id}</span>;
  return (
    <div>
      <div className={styles.cellMain}>
        {d.name}
      </div>
      <div className={`${styles.cellSub} ${styles.mono}`}>{d.ip}</div>
    </div>
  );
};
