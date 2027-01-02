'use client';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { updateDeviceRoutingApi } from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useState } from 'react';
import { toast } from 'sonner';
import { FormRow } from '@/screens/ncm/shared/components';
import { errorMessage } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import local from './routing.module.css';
import { MODES, getModeInfo } from './devices-tab';

export const SetRouteModal = ({ devices, policies, hasPolicies, onClose, onDone, ask }) => {
  const single = devices.length === 1 ? devices[0] : null;
  const [mode, setMode] = useState(single ? single.access_mode || 'AUTO' : 'AUTO');
  const [policyId, setPolicyId] = useState(single?.route_policy_id ? String(single.route_policy_id) : '');
  const [saving, setSaving] = useState(false);
  const usablePolicies = policies.filter((p) => p.enabled && p.jump_hosts?.some((j) => j.enabled));
  const policy = policies.find((p) => String(p.id) === policyId);

  const submit = () => {
    if (mode === 'JUMP_HOST' && !policyId) return toast.error('Choose a route policy');
    const target = `${getModeInfo(mode).label}${mode !== 'DIRECT' && policy ? ` via "${policy.name}"` : ''}`;
    const targetLabel = single ? `${single.display_name || single.ip_address}` : `${devices.length} devices`;
    ask({
      title: `Set route for ${targetLabel}`,
      warning:
        mode === 'JUMP_HOST'
          ? 'Backups, deployments and rollbacks of these devices will only connect through the jump host. If it is down they fail.'
          : 'Applies to the next backup, deployment or rollback.',
      changes: [
        `Route: ${target}`,
        mode === 'AUTO' && !policyId && 'No fallback: Auto without a policy behaves like Direct',
        mode === 'DIRECT' && 'Any route policy assignment is cleared',
        'Nothing is changed on the devices themselves',
      ].filter(Boolean),
      confirmLabel: 'Set route',
      onConfirm: async () => {
        setSaving(true);
        try {
          const res = await updateDeviceRoutingApi({
            device_ids: devices.map((d) => d.device_id),
            access_mode: mode,
            route_policy_id: mode === 'DIRECT' || !policyId ? null : Number(policyId),
          });
          toast.success(`Route updated for ${res.updated} device${res.updated === 1 ? '' : 's'}`);
          onDone();
        } catch (e) {
          toast.error(errorMessage(e, 'Could not set the route'));
        } finally {
          setSaving(false);
        }
      },
    });
  };

  return (
    <Modal
      isOpen
      onClose={saving ? undefined : onClose}
      title={single ? `Route for ${single.display_name || single.ip_address}` : `Route for ${devices.length} devices`}
    >
      <div className={styles.form}>
        <FormRow label="Access mode" required>
          <div className={local.modeCards}>
            {Object.entries(MODES).map(([k, m]) => (
              <label key={k} className={clsx(local.modeCard, mode === k && local.modeCardOn)}>
                <input type="radio" name="mode" checked={mode === k} onChange={() => setMode(k)} />
                <Icon icon={m.icon} width={16} />
                <div>
                  <div className={styles.cellMain}>{m.label}</div>
                  <div className={styles.cellSub}>{m.hint}</div>
                </div>
              </label>
            ))}
          </div>
        </FormRow>
        {mode !== 'DIRECT' && (
          <FormRow
            label={mode === 'AUTO' ? 'Fallback route policy' : 'Route policy'}
            required={mode === 'JUMP_HOST'}
            hint={
              !hasPolicies
                ? 'The route policies are not loaded, so only Direct can be set now'
                : usablePolicies.length
                ? mode === 'AUTO'
                  ? 'Optional: used only when the device cannot be reached directly'
                  : undefined
                : 'No usable policy yet: create a jump host and a route policy first'
            }
          >
            <select className={styles.nativeSelect} value={policyId} onChange={(e) => setPolicyId(e.target.value)}>
              <option value="">{mode === 'AUTO' ? 'None (direct only)' : 'Choose a policy…'}</option>
              {policies.map((p) => {
                const ok = usablePolicies.includes(p);
                return (
                  <option key={p.id} value={p.id} disabled={!ok && mode === 'JUMP_HOST'}>
                    {p.name}
                    {p.jump_hosts?.length ? ` — ${p.jump_hosts.map((j) => j.name).join(' → ')}` : ' — no jump hosts'}
                    {!p.enabled ? ' (disabled)' : ''}
                  </option>
                );
              })}
            </select>
          </FormRow>
        )}
        <div className={styles.formActions}>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={submit} disabled={saving || (mode !== 'DIRECT' && !hasPolicies)}>
            {saving ? 'Saving…' : 'Set route'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
