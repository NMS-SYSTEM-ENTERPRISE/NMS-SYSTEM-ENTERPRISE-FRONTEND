'use client';

import { changeVmPower } from '@/networking/network-monitoring/virtualization-apis';
import { AdminOnly } from '@/screens/ncm/shared/admin';
import { ConfirmDialog } from '@/screens/ncm/shared/confirm';
import { usePolling } from '@/screens/ncm/shared/hooks';
import { errorMessage } from '@/screens/ncm/shared/ncm-utils';
import ncm from '@/screens/ncm/shared/ncm.module.css';
import { Icon } from '@iconify/react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

const ACTIONS = {
  start: { label: 'Start', icon: 'lucide:play', done: 'is running' },
  stop: { label: 'Stop', icon: 'lucide:power-off', done: 'is switched off' },
  restart: { label: 'Restart', icon: 'lucide:rotate-cw', done: 'was restarted' },
};
const POLL_INTERVAL_MS = 5000;
const MAX_SHUTDOWN_MS = 5 * 60000;

/** The question before an action. A normal stop or restart needs VMware Tools in the machine. */
const PowerDialog = ({ vm, action, onClose, onDone }) => {
  const hasTools = vm.tools_status === 'running';
  const [isForced, setIsForced] = useState(action !== 'start' && !hasTools);
  const [isBusy, setIsBusy] = useState(false);
  const { label, done } = ACTIONS[action];

  const handleConfirm = async () => {
    setIsBusy(true);
    try {
      await changeVmPower(vm.id, { action, force: isForced, name: vm.name });
      const isShuttingDown = action !== 'start' && !isForced;
      toast.success(isShuttingDown
        ? `${vm.name} was told to ${action === 'stop' ? 'shut down' : 'restart'}. This can take a few minutes.`
        : `${vm.name} ${done}`);
      onDone(action === 'stop' && isShuttingDown);
    } catch (e) {
      toast.error(errorMessage(e, `${label} did not work`));
      onDone(false);
    }
  };

  return (
    <ConfirmDialog
      isOpen
      title={`${label} ${vm.name}?`}
      danger={isForced}
      warning={isForced ? 'Like pulling the power plug: data that is not saved in the machine is lost.' : undefined}
      changes={[
        action === 'start' && 'The machine is switched on in the vCenter',
        action !== 'start' && !isForced && `The guest system shuts down properly${action === 'restart' ? ' and starts again' : ''}`,
        action === 'stop' && isForced && 'The machine is switched off at once',
        action === 'restart' && isForced && 'The machine is reset at once',
        action !== 'start' && 'Its services are not available in the meantime',
        action === 'stop' && 'It stays off until somebody starts it',
      ]}
      confirmLabel={label}
      busy={isBusy}
      onConfirm={handleConfirm}
      onClose={onClose}
    >
      {action !== 'start' && (hasTools ? (
        <label className={ncm.checkboxRow}>
          <input type="checkbox" checked={isForced} disabled={isBusy} onChange={(e) => setIsForced(e.target.checked)} />
          Force it (only when the machine does not react any more)
        </label>
      ) : (
        <div className={ncm.confirmMessage}>
          VMware Tools is not running in this machine, so it can only be {action === 'stop' ? 'switched off' : 'reset'} by
          force. Shut it down from inside the machine if you can.
        </div>
      ))}
    </ConfirmDialog>
  );
};

/** Start, Stop and Restart in the header of a machine, for administrators. */
export const PowerActions = ({ vm, reload }) => {
  const [action, setAction] = useState(null);
  const [stoppingSince, setStoppingSince] = useState(null);
  const isOn = vm.power_state === 'poweredOn';

  usePolling(() => {
    if (Date.now() - stoppingSince > MAX_SHUTDOWN_MS) setStoppingSince(null);
    reload(true);
  }, POLL_INTERVAL_MS, stoppingSince != null);
  useEffect(() => {
    if (!isOn) setStoppingSince(null);
  }, [isOn]);

  const actionKeys = isOn ? ['restart', 'stop'] : ['start'];
  return (
    <AdminOnly>
      {stoppingSince && (
        <span className={ncm.muted}>
          <Icon icon="lucide:loader-2" width={14} className="spin" /> Shutting down…
        </span>
      )}
      {actionKeys.map((key) => {
        const reason = key === 'start' ? vm.locked : vm.stop_locked;
        return (
          <button key={key} type="button" className={ncm.toolBtn} disabled={Boolean(reason)}
            title={reason ? `Not possible from the NMS: ${reason}` : undefined} onClick={() => setAction(key)}>
            <Icon icon={ACTIONS[key].icon} width={14} /> {ACTIONS[key].label}
          </button>
        );
      })}
      {action && (
        <PowerDialog
          vm={vm}
          action={action}
          onClose={() => setAction(null)}
          onDone={(isStopping) => {
            setAction(null);
            setStoppingSince(isStopping ? Date.now() : null);
            reload(true);
          }}
        />
      )}
    </AdminOnly>
  );
};
