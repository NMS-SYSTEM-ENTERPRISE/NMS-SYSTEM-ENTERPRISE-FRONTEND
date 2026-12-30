import { LoadError } from '@/components/features/settings/shared/load-error';
import { Badge } from '@/components/ui/badge';
import { FormField } from '@/components/ui/form-field';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { Table } from '@/components/ui/table';
import { getNetRouteResultsApi } from '@/networking/settings/monitor/netroutes-apis';
import { formatDayTime } from '@/utils/time';
import { useEffect, useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import { formatLatency, formatStatus, StatusBadge } from './route-status';
import localStyles from './styles.module.css';

const COLUMNS = [
  { key: 'hop', label: 'Hop', width: '80px' },
  { key: 'ip', label: 'Address' },
  { key: 'latency', label: 'Latency', width: '140px' },
];

/** Every hop up to the last answer; the server only stores the hops that answered */
const listHops = ({ hops }) => {
  const byNumber = new Map(hops.map((hop) => [hop.hop, hop]));
  return Array.from(
    { length: hops.at(-1)?.hop || 0 },
    (_, index) => byNumber.get(index + 1) || { hop: index + 1, ip: null }
  );
};

const renderResult = (result) => {
  if (result.status === 'failed')
    return <p className={localStyles.error}>{result.error}</p>;

  const renderCell = (hop, { key }) => {
    if (key === 'hop') return hop.hop;
    if (!hop.ip)
      return (
        <span className={localStyles.noAnswer}>
          {key === 'ip' ? 'No answer' : '-'}
        </span>
      );
    if (key === 'latency') return formatLatency(hop.latency);
    return (
      <>
        {hop.ip}{' '}
        {hop.ip === result.address && <Badge variant="info">Destination</Badge>}
      </>
    );
  };

  return (
    <>
      <Table
        columns={COLUMNS}
        data={listHops(result)}
        keyExtractor={(hop) => hop.hop}
        renderCell={renderCell}
        emptyTitle="No answer"
        emptyMessage="No device on the way answered."
        emptyIcon="mdi:routes"
      />
      <div className={localStyles.note}>
        {result.status === 'not_reached' && !!result.hops.length && (
          <p className={localStyles.error}>
            No answer after hop {result.hops.at(-1).hop}.
          </p>
        )}
        <p className={styles.pageDescription}>
          A device that gives no answer can still pass the traffic on.
        </p>
      </div>
    </>
  );
};

/** Window with the hops of the last checks of a route */
export const RoutePath = ({ route, onClose }) => {
  const [results, setResults] = useState(null); // the newest first
  const [loadError, setLoadError] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const { id } = route;

  useEffect(() => {
    getNetRouteResultsApi(id)
      .then(({ data }) => {
        setResults(data.items);
        setSelectedId(data.items[0]?.id ?? null);
      })
      .catch((error) =>
        setLoadError(error?.detail || error?.message || 'Please try again.')
      );
  }, [id]);

  const selected = results?.find((result) => result.id === selectedId);

  const renderContent = () => {
    if (!results) return <LoadError text={loadError} />;
    if (!selected)
      return <p className={styles.pageDescription}>There is no check yet.</p>;
    return (
      <>
        <div className={localStyles.pathHeader}>
          <FormField label="Check" className={localStyles.pathCheck}>
            <SelectComponent
              value={selectedId}
              onChange={(e) => setSelectedId(Number(e.target.value))}
              options={results.map((result) => ({
                value: result.id,
                label: `${formatDayTime(result.checked_at)} – ${formatStatus(result.status)}`,
              }))}
              isSearchable={false}
              isClearable={false}
            />
          </FormField>
          <StatusBadge status={selected.status} />
        </div>
        {renderResult(selected)}
      </>
    );
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Path to ${route.target}`}
      className={localStyles.path}
    >
      {renderContent()}
    </Modal>
  );
};
