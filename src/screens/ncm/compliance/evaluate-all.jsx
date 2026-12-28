'use client';

import { Button } from '@/components/ui/button';
import { runComplianceApi } from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { AdminOnly, ConfirmDialog } from '../shared/components';
import { errorMessage } from '../shared/ncm-utils';

/** Checks every enrolled device in the background. onEvaluated: called a few times while the results come in. */
export const EvaluateAllButton = ({ onEvaluated }) => {
  const [isAsking, setIsAsking] = useState(false);
  const [isStarting, setIsStarting] = useState(false);

  const evaluateAll = async () => {
    setIsAsking(false);
    setIsStarting(true);
    try {
      const res = await runComplianceApi();
      toast.success(res.message || 'All devices are being checked. The results update by themselves.');
      [5000, 15000, 30000].forEach((ms) => setTimeout(onEvaluated, ms));
    } catch (e) {
      toast.error(errorMessage(e, 'Could not start the evaluation'));
    } finally {
      setIsStarting(false);
    }
  };

  return (
    <AdminOnly>
      <Button
        variant="secondary"
        size="sm"
        disabled={isStarting}
        title="Check the latest backup of every enrolled device against the active policies"
        onClick={() => setIsAsking(true)}
      >
        <Icon
          icon={isStarting ? 'lucide:loader-2' : 'lucide:play'}
          width={13}
          className={isStarting ? 'spin' : undefined}
        />{' '}
        Evaluate all
      </Button>
      <ConfirmDialog
        isOpen={isAsking}
        title="Evaluate all devices"
        message="All active policies are checked against every enrolled device's latest backup."
        changes={[
          'Runs in the background; the counts refresh automatically',
          'Reads stored backups only: nothing is sent to or changed on the devices',
        ]}
        confirmLabel="Evaluate all"
        onConfirm={evaluateAll}
        onClose={() => setIsAsking(false)}
      />
    </AdminOnly>
  );
};
