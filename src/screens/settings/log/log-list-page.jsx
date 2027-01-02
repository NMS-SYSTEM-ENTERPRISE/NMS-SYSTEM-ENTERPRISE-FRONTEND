import { RefreshError } from '@/components/features/settings/shared/load-error';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { SelectComponent } from '@/components/ui/select';
import { Table } from '@/components/ui/table';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import localStyles from '../snmp-trap/styles.module.css';

/**
 * Heading, search, table and paging of the Log Settings lists.
 * @param {(item) => string[]} getSearchTexts - What the search looks in
 * @param {Array<{ value, label, test }>} [filters] - The first one is chosen at the start
 * @param {{ button, search, emptyTitle, emptyMessage }} labels - emptyTitle and emptyMessage: without any item
 * @param {node} [note] - Below the table
 * @param {string} [loadError] - Why the newest refresh failed
 */
export const LogListPage = ({
  title,
  description,
  labels,
  onCreate,
  items,
  columns,
  getKey,
  renderCell,
  getSearchTexts,
  filters,
  note,
  loadError,
  children,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState(filters?.[0].value);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const wanted = search.trim().toLowerCase();
  const isShown = filters?.find(({ value }) => value === filter).test;
  const foundItems = items.filter(
    (item) =>
      (!isShown || isShown(item)) &&
      getSearchTexts(item).some((text) => (text || '').toLowerCase().includes(wanted))
  );
  const lastPage = Math.max(1, Math.ceil(foundItems.length / pageSize));
  const shownPage = Math.min(page, lastPage);

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>{title}</h2>
            <p className={styles.pageDescription}>{description}</p>
          </div>
          <div className={styles.headerActions}>
            <Button
              variant="cyan"
              className={localStyles.createButton}
              onClick={onCreate}
            >
              {labels.button}
            </Button>
          </div>
        </div>

        <RefreshError text={loadError} />

        <div className={styles.settingsSection}>
          <div className={clsx(styles.toolbar, localStyles.toolbar)}>
            <div className={styles.searchBox}>
              <Icon icon="mdi:magnify" width={18} height={18} />
              <input
                type="text"
                placeholder={labels.search}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            {filters && (
              <div className={localStyles.filter}>
                <SelectComponent
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value);
                    setPage(1);
                  }}
                  options={filters.map(({ value, label, test }) => ({
                    value,
                    label: `${label} (${items.filter(test).length})`,
                  }))}
                  isClearable={false}
                  isSearchable={false}
                />
              </div>
            )}
          </div>
          <Table
            className={clsx(styles.wideTable, localStyles.table)}
            columns={columns}
            data={foundItems.slice((shownPage - 1) * pageSize, shownPage * pageSize)}
            keyExtractor={getKey}
            renderCell={renderCell}
            emptyTitle={items.length ? 'Nothing found' : labels.emptyTitle}
            emptyMessage={
              items.length ? 'Try another search or filter.' : labels.emptyMessage
            }
            emptyIcon="mdi:magnify"
          />
          <Pagination
            currentPage={shownPage}
            totalItems={foundItems.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
          {note && (
            <p className={`${styles.pageDescription} ${localStyles.note}`}>{note}</p>
          )}
        </div>
      </div>
      {children}
    </div>
  );
};
