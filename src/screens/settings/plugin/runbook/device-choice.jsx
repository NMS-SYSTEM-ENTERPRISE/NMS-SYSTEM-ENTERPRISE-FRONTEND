import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { useState } from 'react';
import styles from './styles.module.css';

const SHOWN_DEVICES = 200;

/** devices: [{ id, name, ip, vendor }], value: the chosen ids */
export const DeviceChoice = ({ devices, value, onChange, disabled }) => {
  const [search, setSearch] = useState('');

  const chosen = new Set(value);
  const wanted = search.trim().toLowerCase();
  const found = devices.filter((device) =>
    [device.name, device.ip, device.vendor].some((text) =>
      (text || '').toLowerCase().includes(wanted)
    )
  );

  const handleToggle = (id) =>
    onChange(chosen.has(id) ? value.filter((other) => other !== id) : [...value, id]);
  const handleChooseFound = () =>
    onChange([...new Set([...value, ...found.map(({ id }) => id)])]);

  return (
    <div>
      <div className={styles.choiceBar}>
        <Input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, IP address or vendor"
          disabled={disabled}
        />
        <Button
          variant="secondary"
          onClick={handleChooseFound}
          disabled={disabled || found.every(({ id }) => chosen.has(id))}
        >
          {wanted ? 'Add' : 'Choose'} all {found.length}
        </Button>
        <Button
          variant="secondary"
          onClick={() => onChange([])}
          disabled={disabled || !value.length}
        >
          Clear
        </Button>
      </div>
      <div className={styles.choiceList}>
        {found.slice(0, SHOWN_DEVICES).map(({ id, name, ip, vendor }) => (
          <Checkbox
            key={id}
            checked={chosen.has(id)}
            onChange={() => handleToggle(id)}
            disabled={disabled}
            label={[name, name !== ip && ip, vendor].filter(Boolean).join(' · ')}
          />
        ))}
        {found.length > SHOWN_DEVICES && (
          <p>{found.length - SHOWN_DEVICES} more: search to find them.</p>
        )}
        {!found.length && (
          <p>
            {devices.length
              ? 'No device found.'
              : 'No device is enrolled in NCM yet. Enroll them under Network Config first.'}
          </p>
        )}
      </div>
    </div>
  );
};
