'use client';

import clsx from 'clsx';
import { FormRow } from './components';
import styles from './ncm.module.css';

export const DATA_TYPES = [
  { value: 'STRING', label: 'Text', example: 'any text', icon: 'lucide:type' },
  { value: 'INTEGER', label: 'Integer', example: '42', icon: 'lucide:hash' },
  {
    value: 'BOOLEAN',
    label: 'Yes / no',
    example: 'true / false',
    icon: 'lucide:toggle-left',
  },
  {
    value: 'IP_ADDRESS',
    label: 'IP address',
    example: '10.0.0.1',
    icon: 'lucide:network',
  },
  {
    value: 'CIDR',
    label: 'Subnet (CIDR)',
    example: '10.0.0.0/24',
    icon: 'lucide:git-fork',
  },
  {
    value: 'HOSTNAME',
    label: 'Hostname',
    example: 'core-sw-01',
    icon: 'lucide:server',
  },
  { value: 'PORT', label: 'Port', example: '1–65535', icon: 'lucide:plug' },
];

export const TYPE_INFO = Object.fromEntries(DATA_TYPES.map((t) => [t.value, t]));

export const getTypeLabel = (dt) => TYPE_INFO[dt]?.label || dt;

/** Variable inputs for a template, prefilled with defaults. Shared with the deployment screen. */
export const VariableInputs = ({ variables, values, onChange, className }) =>
  variables.length ? (
    <div className={clsx(styles.formGrid, className)}>
      {variables.map((v) => (
        <FormRow
          key={v.id}
          label={`${v.name} · ${getTypeLabel(v.data_type).toLowerCase()}`}
          required={v.required}
          hint={v.description}
        >
          {v.data_type === 'BOOLEAN' ? (
            <select
              className={styles.nativeSelect}
              value={values[v.name] ?? ''}
              onChange={(e) =>
                onChange({ ...values, [v.name]: e.target.value })
              }
            >
              <option value="">
                {v.default_value != null && v.default_value !== ''
                  ? `— (default ${v.secret ? 'stored' : v.default_value})`
                  : '—'}
              </option>
              <option value="true">true</option>
              <option value="false">false</option>
            </select>
          ) : (
            <input
              className={styles.input}
              type={v.secret ? 'password' : 'text'}
              value={values[v.name] ?? ''}
              placeholder={
                v.secret && v.default_value
                  ? '(stored default)'
                  : v.default_value ||
                    (TYPE_INFO[v.data_type] && v.data_type !== 'STRING'
                      ? `e.g. ${TYPE_INFO[v.data_type].example}`
                      : '')
              }
              onChange={(e) =>
                onChange({ ...values, [v.name]: e.target.value })
              }
            />
          )}
        </FormRow>
      ))}
    </div>
  ) : (
    <span className={styles.muted}>This template has no variables.</span>
  );

// Empty values are dropped so the backend applies variable defaults
export const removeEmptyValues = (values) =>
  Object.fromEntries(
    Object.entries(values).filter(([, v]) => v !== '' && v !== undefined)
  );
