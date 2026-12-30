import { Badge } from '@/components/ui/badge';

const countDevices = (count) => `${count} device${count === 1 ? '' : 's'}`;

export const describeRun = ({ status, device_count, done_count, failed_count, error }) => {
  if (status === 'waiting') return 'Starts within a few seconds';
  if (status === 'running') return `${done_count} of ${countDevices(device_count)} done`;
  if (error) return error;
  return failed_count
    ? `${failed_count} of ${countDevices(device_count)} with a problem`
    : countDevices(device_count);
};

export const RunBadge = ({ run }) => {
  if (run.status === 'waiting') return <Badge variant="info">Waiting</Badge>;
  if (run.status === 'running') return <Badge variant="info">Running</Badge>;
  if (run.status === 'failed') return <Badge variant="danger">Failed</Badge>;
  return run.failed_count ? (
    <Badge variant="warning">Problems</Badge>
  ) : (
    <Badge variant="success">Completed</Badge>
  );
};
