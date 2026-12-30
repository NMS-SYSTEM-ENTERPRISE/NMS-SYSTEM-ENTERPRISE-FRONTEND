import { Checkbox } from '@/components/ui/checkbox';
import { Icon } from '@iconify/react';
import { useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import localStyles from './styles.module.css';

const matches = (device, text) =>
  [device.name, device.ip_address, device.device_type, device.device_group]
    .some((value) => value?.toLowerCase().includes(text));

/** List of devices to tick. hoursNames: { id: name } of the other monitoring hours */
export const DevicePicker = ({
  devices,
  selectedIds,
  onChange,
  hoursNames,
  disabled,
}) => {
  const [search, setSearch] = useState('');
  const text = search.trim().toLowerCase();
  const selected = new Set(selectedIds);
  const shown = devices.filter((device) => matches(device, text));
  const areAllSelected =
    shown.length > 0 && shown.every(({ id }) => selected.has(id));

  const setSelected = (ids, isSelected) => {
    const next = new Set(selectedIds);
    ids.forEach((id) => (isSelected ? next.add(id) : next.delete(id)));
    // In the order of the list: the form compares it with what is saved
    onChange(devices.flatMap(({ id }) => (next.has(id) ? id : [])));
  };

  return (
    <div className={localStyles.picker}>
      <div className={`${styles.searchBox} ${localStyles.pickerSearch}`}>
        <Icon icon="mdi:magnify" width={18} height={18} />
        <input
          type="text"
          placeholder="Search name, IP address, type or group"
          aria-label="Search devices"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className={localStyles.pickerHeader}>
        <Checkbox
          checked={areAllSelected}
          onChange={(e) =>
            setSelected(
              shown.map(({ id }) => id),
              e.target.checked
            )
          }
          disabled={disabled || !shown.length}
          label={text ? `All ${shown.length} found` : `All ${shown.length}`}
        />
        <span className={styles.pageDescription}>
          {selectedIds.length} selected
        </span>
      </div>
      <ul className={localStyles.deviceList}>
        {shown.map((device) => (
          <li key={device.id}>
            <Checkbox
              checked={selected.has(device.id)}
              onChange={(e) => setSelected([device.id], e.target.checked)}
              disabled={disabled}
              label={
                device.name === device.ip_address
                  ? device.name
                  : `${device.name} (${device.ip_address})`
              }
            />
            <span className={localStyles.deviceNote}>
              {hoursNames[device.monitoring_hour_id]
                ? `now in ${hoursNames[device.monitoring_hour_id]}`
                : device.device_type}
            </span>
          </li>
        ))}
        {!shown.length && <li>No device found.</li>}
      </ul>
    </div>
  );
};
