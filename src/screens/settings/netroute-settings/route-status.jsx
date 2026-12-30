import { Badge } from '@/components/ui/badge';

const STATUS_BADGES = {
  reached: { variant: 'success', label: 'Reached' },
  not_reached: { variant: 'danger', label: 'Not reached' },
  failed: { variant: 'warning', label: 'Check failed' },
};

/** The result of a check */
export const StatusBadge = ({ status }) => {
  const { variant, label } = STATUS_BADGES[status];
  return <Badge variant={variant}>{label}</Badge>;
};

export const formatStatus = (status) => STATUS_BADGES[status].label;

export const formatLatency = (ms) => (ms === null ? '-' : `${ms} ms`);
