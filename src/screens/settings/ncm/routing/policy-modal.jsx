'use client';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  addPolicyJumpHostApi,
  createRoutePolicyApi,
  removePolicyJumpHostApi,
  updateRoutePolicyApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useState } from 'react';
import { toast } from 'sonner';
import { FormRow, IconButton } from '@/screens/ncm/shared/components';
import { errorMessage } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import local from './routing.module.css';

/* ═════════════════════════════ Policies tab ═════════════════════════════ */

export const EMPTY_POLICY = {
  name: '',
  description: '',
  enabled: true,
  connection_timeout: 30,
  auth_timeout: 15,
  max_retries: 1,
  chain: [],
};

export const PolicyModal = ({ initial, jumpHosts, hasJumpHosts, onClose, onSaved }) => {
  const [form, setForm] = useState(initial);
  const [add, setAdd] = useState('');
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(initial.id);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const available = jumpHosts.filter((j) => !form.chain.some((c) => c.jump_host_id === j.id));
  const moveJumpHost = (i, d) =>
    setForm((f) => {
      const c = [...f.chain];
      [c[i], c[i + d]] = [c[i + d], c[i]];
      return { ...f, chain: c };
    });

  const save = async () => {
    if (!form.name.trim()) return toast.error('Policy name is required');
    const numbers = ['connection_timeout', 'auth_timeout', 'max_retries'].map((k) => Number(form[k]));
    if (numbers.some((n) => !Number.isInteger(n) || n < 0 || n > 600)) return toast.error('Timeouts and retries must be whole numbers 0–600');
    const body = {
      name: form.name.trim(),
      description: form.description?.trim() || (isEdit ? '' : null), // the API ignores null in an update
      enabled: form.enabled,
      connection_timeout: numbers[0],
      auth_timeout: numbers[1],
      max_retries: numbers[2],
    };
    setSaving(true);
    let isPolicySaved = false;
    try {
      let id = initial.id;
      if (isEdit) await updateRoutePolicyApi(id, body);
      else id = (await createRoutePolicyApi(body)).policy_id;
      isPolicySaved = true;
      // Sync the jump host chain: remove dropped/re-ordered, then add in order
      const savedChain = initial.chain || [];
      const newChain = form.chain.map((c, i) => ({ ...c, order_num: i }));
      const isSameHop = (a, b) => a && b && a.jump_host_id === b.jump_host_id && a.order_num === b.order_num;
      for (const b of savedChain) {
        const w = newChain.find((x) => x.jump_host_id === b.jump_host_id);
        if (!isSameHop(b, w)) await removePolicyJumpHostApi(id, b.jump_host_id);
      }
      for (const w of newChain) {
        const b = savedChain.find((x) => x.jump_host_id === w.jump_host_id);
        if (!isSameHop(b, w)) await addPolicyJumpHostApi(id, w.jump_host_id, w.order_num);
      }
      toast.success(`Route policy "${body.name}" ${isEdit ? 'updated' : 'created'}`);
      onSaved();
    } catch (e) {
      if (isPolicySaved) {
        toast.error(
          `Route policy "${body.name}" was only partly saved: its jump hosts are not complete. Open it again and check them. (${errorMessage(e)})`,
          { duration: 15000 }
        );
        onSaved(); // the saved part is different from this form: start again from what is stored
      } else toast.error(errorMessage(e, 'Saving the route policy failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={saving ? undefined : onClose}
      title={isEdit ? 'Edit Route Policy' : 'New Route Policy'}
      className={styles.mediumModal}
    >
      <div className={styles.form}>
        <div className={styles.formGrid}>
          <FormRow label="Policy name" required full>
            <input className={styles.input} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Site-B via bastion" />
          </FormRow>
          <FormRow label="Description" full>
            <input className={styles.input} value={form.description || ''} onChange={(e) => set('description', e.target.value)} />
          </FormRow>
          <FormRow label="Connect timeout (s)">
            <input className={styles.input} type="number" min={1} value={form.connection_timeout} onChange={(e) => set('connection_timeout', e.target.value)} />
          </FormRow>
          <FormRow label="Login timeout (s)">
            <input className={styles.input} type="number" min={1} value={form.auth_timeout} onChange={(e) => set('auth_timeout', e.target.value)} />
          </FormRow>
          <FormRow label="Jump hosts, in order" full hint="NCM uses the first enabled jump host in the list.">
            <div className={local.chain}>
              {form.chain.length === 0 && <div className={styles.muted}>No jump host yet.</div>}
              {form.chain.map((c, i) => {
                const j = jumpHosts.find((x) => x.id === c.jump_host_id) || c;
                return (
                  <div key={c.jump_host_id} className={local.chainItem}>
                    <span className={local.chainNum}>{i + 1}</span>
                    <div className={local.chainMain}>
                      <div className={styles.cellMain}>{j.name}</div>
                      <div className={clsx(styles.cellSub, styles.mono)}>
                        {j.hostname}:{j.port}
                        {j.enabled === false ? ' · disabled' : ''}
                      </div>
                    </div>
                    <IconButton icon="lucide:arrow-up" title="Move up" disabled={i === 0} onClick={() => moveJumpHost(i, -1)} />
                    <IconButton icon="lucide:arrow-down" title="Move down" disabled={i === form.chain.length - 1} onClick={() => moveJumpHost(i, 1)} />
                    <IconButton icon="lucide:x" title="Remove" danger onClick={() => set('chain', form.chain.filter((x) => x.jump_host_id !== c.jump_host_id))} />
                  </div>
                );
              })}
              <div className={local.chainAdd}>
                <select className={styles.nativeSelect} value={add} onChange={(e) => setAdd(e.target.value)} disabled={!available.length}>
                  <option value="">{available.length ? 'Add a jump host…' : !hasJumpHosts ? 'The jump hosts are not loaded' : jumpHosts.length ? 'All jump hosts added' : 'Create a jump host first'}</option>
                  {available.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.name} ({j.hostname}:{j.port}){j.enabled ? '' : ' — disabled'}
                    </option>
                  ))}
                </select>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!add}
                  onClick={() => {
                    set('chain', [...form.chain, { jump_host_id: Number(add) }]);
                    setAdd('');
                  }}
                >
                  <Icon icon="lucide:plus" width={14} /> Add
                </Button>
              </div>
            </div>
          </FormRow>
          <label className={styles.checkboxRow}>
            <input type="checkbox" checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)} />
            Enabled (a disabled policy is never used; Jump host devices on it cannot connect)
          </label>
        </div>
        <div className={styles.formActions}>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} disabled={saving}>
            {saving ? 'Saving…' : 'Save policy'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
