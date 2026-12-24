'use client';

import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { createVm, getVmOptions } from '@/networking/network-monitoring/virtualization-apis';
import { useLoader } from '@/screens/ncm/shared/hooks';
import { errorMessage } from '@/screens/ncm/shared/ncm-utils';
import ncm from '@/screens/ncm/shared/ncm.module.css';
import { FormRow } from '@/screens/ncm/shared/primitives';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { formatBytes } from '../shared/format';
import { LoadError } from '../shared/parts';

const GB = 1024 ** 3;
const EMPTY = { name: '', template: '', place: '', datastore: '', network: '', cpu: '', memory: '', notes: '', power_on: false };

const Choice = ({ value, onChange, options, ...props }) => (
  <SelectComponent
    value={value}
    options={options}
    onChange={(e) => onChange(e.target.value || '')}
    menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
    {...props}
  />
);

const NoTemplate = ({ onClose }) => (
  <div className={ncm.form}>
    <div className={clsx(ncm.notice, ncm.noticeInfo)}>
      The vCenter has no template yet. A template is a prepared machine that new ones are copied from. To make one, open
      the vCenter, right-click a machine and choose Clone &gt; Clone to Template. It can be used here about a minute later.
    </div>
    <div className={ncm.formActions}>
      <button type="button" className={ncm.toolBtn} onClick={onClose}>Close</button>
    </div>
  </div>
);

/** The places in the datacenter of the template, and what the hosts of the chosen place can use. */
const useChoices = (options, form) =>
  useMemo(() => {
    const template = options?.templates.find((t) => t.id === form.template);
    if (!template) return { places: [], datastores: [], networks: [] };
    const near = (o) => o.vcenter_id === template.vcenter_id && o.datacenter_id === template.datacenter_id;
    const hosts = options.hosts.filter(near);
    const places = [
      ...options.clusters.filter(near).map((c) => ({ value: `cluster-${c.id}`, label: `${c.name} (the vCenter chooses the host)` })),
      ...hosts.map((h) => ({ value: `host-${h.id}`, label: h.name })),
    ];
    const [kind, id] = form.place.split('-');
    const chosen = hosts.filter((h) => (kind === 'host' ? h.id : h.cluster_id) === Number(id));
    const usable = (key, o) => chosen.some((h) => h[key].includes(o.id));
    return {
      template,
      places,
      datastores: options.datastores.filter((d) => usable('datastore_ids', d))
        .map((d) => ({ value: d.id, label: `${d.name} (${formatBytes(d.free_bytes, 1)} free)` })),
      networks: options.networks.filter((n) => usable('network_ids', n))
        .map((n) => ({ value: n.id, label: n.vlan ? `${n.name} (VLAN ${n.vlan})` : n.name })),
    };
  }, [options, form.template, form.place]);

export const CreateVmForm = ({ onClose, onCreated }) => {
  const { data: options, loading, error } = useLoader(getVmOptions, []);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  const { template, places, datastores, networks } = useChoices(options, form);

  const set = (field, value) => {
    setProblem(null);
    setForm((f) => ({ ...f, [field]: value }));
  };
  const chooseTemplate = (id) => {
    const found = options.templates.find((t) => t.id === id);
    setProblem(null);
    setForm((f) => ({
      ...f, template: id, place: '', datastore: '', network: '',
      cpu: found?.cpu_count || '', memory: found ? Math.max(1, Math.round(found.memory_total_bytes / GB)) : '',
    }));
  };
  const choosePlace = (place) => {
    setProblem(null);
    setForm((f) => ({ ...f, place, datastore: '', network: '' }));
  };
  const complete = form.name.trim() && template && form.place && form.datastore && form.cpu > 0 && form.memory > 0;

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    const [kind, id] = form.place.split('-');
    try {
      await createVm({
        name: form.name, template_id: template.id, [`${kind}_id`]: Number(id), datastore_id: form.datastore,
        network_id: form.network || null, cpu_count: Number(form.cpu), memory_gb: Number(form.memory),
        notes: form.notes || null, power_on: form.power_on,
      });
      toast.success(`${form.name.trim()} is being created`);
      onCreated();
    } catch (e) {
      setProblem(errorMessage(e, 'The machine could not be created'));
      setBusy(false);
    }
  };

  return (
    <Modal isOpen onClose={busy ? undefined : onClose} title="Create VM from a template">
      {loading && <div className={ncm.muted}>Loading…</div>}
      {error && <LoadError message="The choices could not be loaded. Close this window and try again." />}
      {options && !options.templates.length && <NoTemplate onClose={onClose} />}
      {options?.templates.length > 0 && (
        <form className={ncm.form} onSubmit={save} autoComplete="off">
          <div className={ncm.formGrid}>
            <FormRow label="Name" required>
              <input className={ncm.input} value={form.name} maxLength={80} pattern="[^\/\\%]+"
                title="Without / \ %" onChange={(e) => set('name', e.target.value)} />
            </FormRow>
            <FormRow label="Template" required hint={template?.guest_os}>
              <Choice value={form.template} onChange={chooseTemplate} placeholder="Choose a template"
                options={options.templates.map((t) => ({ value: t.id, label: t.name }))} />
            </FormRow>
            <FormRow label="Runs on" required>
              <Choice value={form.place} onChange={choosePlace} options={places} placeholder="Choose a host"
                isDisabled={!template} />
            </FormRow>
            <FormRow label="Datastore" required
              hint={template && `The template uses ${formatBytes(template.storage_used_bytes, 1)}`}>
              <Choice value={form.datastore} onChange={(v) => set('datastore', v)} options={datastores}
                placeholder="Choose a datastore" isDisabled={!form.place} />
            </FormRow>
            <FormRow label="Processors" required>
              <input className={ncm.input} type="number" min={1} max={256} value={form.cpu}
                onChange={(e) => set('cpu', e.target.value)} />
            </FormRow>
            <FormRow label="Memory (GB)" required>
              <input className={ncm.input} type="number" min={1} max={16384} value={form.memory}
                onChange={(e) => set('memory', e.target.value)} />
            </FormRow>
            <FormRow label="Network" hint="For the first network adapter">
              <Choice value={form.network} onChange={(v) => set('network', v)} options={networks}
                placeholder={template && !template.has_network ? 'The template has no adapter' : 'As in the template'}
                isDisabled={!form.place || !template?.has_network} />
            </FormRow>
            <FormRow label="Notes">
              <input className={ncm.input} value={form.notes} maxLength={1000}
                onChange={(e) => set('notes', e.target.value)} />
            </FormRow>
          </div>
          <label className={ncm.checkboxRow}>
            <input type="checkbox" checked={form.power_on} onChange={(e) => set('power_on', e.target.checked)} />
            Start the machine when it is ready
          </label>
          {form.power_on && (
            <div className={ncm.notice}>
              The new machine is an exact copy: it has the host name of the template, and its IP address when that is a
              fixed one. Two machines with the same address disturb each other.
            </div>
          )}
          {problem && <div className={ncm.notice} role="alert">{problem}</div>}
          <div className={ncm.formActions}>
            <button type="button" className={ncm.toolBtn} onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" className={clsx(ncm.toolBtn, ncm.toolBtnPrimary)} disabled={busy || !complete}>
              {busy && <Icon icon="lucide:loader-2" width={14} className="spin" />}
              {busy ? 'Working…' : 'Create'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};
