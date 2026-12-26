'use client';

import { Pagination } from '@/components/ui/pagination';
import { useDateRange } from '@/contexts/date-range';
import { getVCenterEvents, getVms } from '@/networking/network-monitoring/virtualization-apis';
import { useLoader, usePolling } from '@/screens/ncm/shared/hooks';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { EVENT_COLUMNS, getVmPath, VM_COLUMNS } from './columns';
import { REFRESH_MS } from './format';
import { List, LoadError } from './parts';

/** Loads one page of a list from the API. Other filters start again at page 1. */
const usePagedList = (load, filters) => {
  const key = JSON.stringify(filters);
  const [page, setPage] = useState({ number: 1, size: 25 });
  useEffect(() => setPage((p) => (p.number === 1 ? p : { ...p, number: 1 })), [key]);
  const request = JSON.stringify([key, page]);
  const result = useLoader(
    () => load({ ...filters, page: page.number, limit: page.size }).then((data) => ({ ...data, request })),
    [request]
  );
  usePolling(() => result.reload(true), REFRESH_MS, true);
  // Rows of other filters or another page must not stay when the new ones could not be loaded
  const isOldData = result.error && result.data?.request !== request;
  const loader = isOldData ? { ...result, data: null } : result;
  const pagination = {
    currentPage: page.number,
    pageSize: page.size,
    totalItems: loader.data?.total || 0,
    onPageChange: (number) => setPage((p) => ({ ...p, number })),
    onPageSizeChange: (size) => setPage({ number: 1, size: Number(size) }),
  };
  return { loader, pagination };
};

/** Lets the page around the list use its total and its Refresh button. */
const useLoaderCallback = (loader, onLoader) => {
  const { data, loading, refreshing, reload } = loader;
  useEffect(() => {
    onLoader?.({ data, loading, refreshing, reload });
  }, [data, loading, refreshing, reload, onLoader]);
};

/** Virtual machines, filtered and sorted by the API. hide: keys of columns to leave out */
export const VmList = ({ filters, hide = [], onLoader }) => {
  const router = useRouter();
  const [sort, setSort] = useState({ key: 'name', dir: 'asc' });
  const { loader, pagination } = usePagedList(getVms, { ...filters, sort: sort.key, order: sort.dir });
  useLoaderCallback(loader, onLoader);
  return (
    <>
      {loader.error && <LoadError message="The virtual machines could not be loaded. Press Refresh." />}
      {(!loader.error || loader.data) && (
        <List
          columns={VM_COLUMNS.filter((c) => !hide.includes(c.key))}
          rows={loader.data?.items}
          isLoading={loader.loading && !loader.data}
          sortKey={sort.key}
          sortDir={sort.dir}
          onSort={(key) => setSort((s) => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' }))}
          onRowClick={(vm) => router.push(getVmPath(vm))}
          emptyTitle="No virtual machines"
          emptyMessage="No virtual machine matches."
        />
      )}
      <Pagination {...pagination} />
    </>
  );
};

/** vCenter events of the period in the top bar, the newest first. */
export const EventList = ({ filters, hide = [], onLoader }) => {
  const { hasDateRange, timeParams } = useDateRange();
  const { loader, pagination } = usePagedList(getVCenterEvents, { ...filters, ...timeParams });
  useLoaderCallback(loader, onLoader);
  return (
    <>
      {loader.error && <LoadError message="The events could not be loaded. Press Refresh." />}
      {(!loader.error || loader.data) && (
        <List
          columns={EVENT_COLUMNS.filter((c) => !hide.includes(c.key))}
          rows={loader.data?.items}
          isLoading={loader.loading && !loader.data}
          emptyTitle="No events"
          emptyMessage={hasDateRange ? 'No event in the selected period matches.' : 'No event matches.'}
        />
      )}
      <Pagination {...pagination} />
    </>
  );
};
