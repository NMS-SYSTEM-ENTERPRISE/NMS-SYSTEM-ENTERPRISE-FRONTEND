import { LoadError } from '@/components/features/settings/shared/load-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { SelectComponent } from '@/components/ui/select';
import { Table } from '@/components/ui/table';
import {
  getRunbookOutputApi,
  getRunbookResultsApi,
  getRunbookRunsApi,
} from '@/networking/settings/runbook-apis';
import { formatDayTime } from '@/utils/time';
import { useCallback, useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import { describeRun, RunBadge } from './run-status';
import localStyles from './styles.module.css';
import { useRefresh } from './use-refresh';

const REFRESH_WHILE_RUNNING_MS = 4000;
const COLUMNS = [
  { key: 'device_name', label: 'Device', width: '34%' },
  { key: 'status', label: 'Result' },
  { key: 'actions', label: 'Output', align: 'right', width: '130px' },
];
const RESULT_BADGES = {
  ok: { variant: 'success', label: 'OK' },
  refused: { variant: 'warning', label: 'Command refused' },
  failed: { variant: 'danger', label: 'No answer' },
};

const getErrorText = (error) => error?.detail || error?.message || 'Please try again.';
const describeStart = ({ requested_at, started_at, requested_by }) =>
  `${formatDayTime(started_at || requested_at)}, ${requested_by ? `by ${requested_by}` : 'by the schedule'}`;

/** What one device answered. result: a row of the list */
const DeviceOutput = ({ result, onBack }) => {
  const [outputs, setOutputs] = useState(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    getRunbookOutputApi(result.id)
      .then(({ data }) => setOutputs(data.outputs))
      .catch((error) => setLoadError(getErrorText(error)));
  }, [result.id]);

  return (
    <>
      <div className={localStyles.outputHead}>
        <Button variant="secondary" onClick={onBack}>
          Back to the devices
        </Button>
        <strong>{result.device_name}</strong>
        <span>{result.device_ip}</span>
      </div>
      {!outputs && <LoadError text={loadError} />}
      {outputs?.map(({ command, output, is_refused }) => (
        <section key={command} className={localStyles.output}>
          <h4>
            {command} {is_refused && <Badge variant="warning">Refused by the device</Badge>}
          </h4>
          <pre>{output.trim() ? output : '(the device answered with nothing)'}</pre>
        </section>
      ))}
    </>
  );
};

/** The last runs of a runbook, and the devices of the chosen one */
export const RunResults = ({ runbook, onClose }) => {
  const [runs, setRuns] = useState(null);
  const [runId, setRunId] = useState(null); // empty: the newest
  const [results, setResults] = useState({ runId: null, items: [] });
  const [loadError, setLoadError] = useState('');
  const [openResult, setOpenResult] = useState(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const load = useCallback(async () => {
    try {
      const { items } = (await getRunbookRunsApi(runbook.id)).data;
      setRuns(items);
      const shownId = runId || items[0]?.id;
      if (!shownId) return;
      const answer = await getRunbookResultsApi(shownId);
      setResults({ runId: shownId, items: answer.data.items });
      setLoadError('');
    } catch (error) {
      setLoadError(getErrorText(error));
    }
  }, [runbook.id, runId]);

  useEffect(() => {
    load();
  }, [load]);
  const run = runs?.find(({ id }) => id === runId) || runs?.[0];
  useRefresh(load, run && !run.finished_at ? REFRESH_WHILE_RUNNING_MS : 0);

  const items = run && results.runId === run.id ? results.items : [];
  const wanted = search.trim().toLowerCase();
  const found = items.filter(({ device_name, device_ip, error }) =>
    [device_name, device_ip, error].some((text) => (text || '').toLowerCase().includes(wanted))
  );
  const shownPage = Math.min(page, Math.max(1, Math.ceil(found.length / pageSize)));

  const renderCell = (result, { key }) => {
    switch (key) {
      case 'device_name':
        return (
          <>
            <span className={styles.table_name}>{result.device_name}</span>
            <p className={styles.pageDescription}>{result.device_ip}</p>
          </>
        );
      case 'status': {
        const { variant, label } = RESULT_BADGES[result.status];
        return (
          <>
            <Badge variant={variant}>{label}</Badge>
            {result.error && <p className={styles.pageDescription}>{result.error}</p>}
          </>
        );
      }
      default:
        return (
          result.status !== 'failed' && (
            <button
              type="button"
              className={styles.linkBlue}
              onClick={() => setOpenResult(result)}
            >
              Show
            </button>
          )
        );
    }
  };

  const renderRun = () => (
    <>
      <div className={localStyles.runBar}>
        <SelectComponent
          value={run.id}
          onChange={(e) => {
            setRunId(e.target.value);
            setPage(1);
          }}
          options={runs.map((item) => ({
            value: item.id,
            label: `${describeStart(item)} (${describeRun(item)})`,
          }))}
          isClearable={false}
          isSearchable={false}
        />
        <Input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search device or problem"
        />
      </div>
      <p className={localStyles.runText}>
        <RunBadge run={run} /> {describeRun(run)}
      </p>
      <Table
        className={styles.wideTable}
        columns={COLUMNS}
        data={found.slice((shownPage - 1) * pageSize, shownPage * pageSize)}
        keyExtractor={(result) => result.id}
        renderCell={renderCell}
        emptyTitle={items.length ? 'Nothing found' : 'No results'}
        emptyMessage={
          loadError ||
          (run.finished_at ? 'Nothing was read in this run.' : 'The devices appear here one by one.')
        }
        emptyIcon="mdi:magnify"
      />
      <Pagination
        currentPage={shownPage}
        totalItems={found.length}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
    </>
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Results of ${runbook.name}`}
      className={localStyles.results}
    >
      {openResult && (
        <DeviceOutput result={openResult} onBack={() => setOpenResult(null)} />
      )}
      {!openResult && !runs && <LoadError text={loadError} />}
      {!openResult && run && renderRun()}
    </Modal>
  );
};
