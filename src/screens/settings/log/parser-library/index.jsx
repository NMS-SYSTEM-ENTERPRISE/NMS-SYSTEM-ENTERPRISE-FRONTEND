'use client';

import { LoadError } from '@/components/features/settings/shared/load-error';
import { ActionCell } from '@/components/ui/action-cell';
import { Badge } from '@/components/ui/badge';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import {
  deleteLogParserApi,
  getLogParsersApi,
} from '@/networking/settings/log-setting-apis';
import { useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from '../../snmp-trap/styles.module.css';
import { LogListPage } from '../log-list-page';
import { useLogItems } from '../use-log-items';
import { ParserForm } from './parser-form';

const COLUMNS = [
  { key: 'name', label: 'Parser Name', width: '24%' },
  { key: 'status', label: 'Status', width: '130px' },
  { key: 'pattern', label: 'Pattern', width: '28%' },
  { key: 'description', label: 'Description' },
  { key: 'actions', label: 'Actions', align: 'right', width: '140px' },
];
const LABELS = { button: 'Create Parser', search: 'Search name, description or pattern' };

const LogParserLibrary = () => {
  const { data, loadError, isBusy, load, change } = useLogItems(getLogParsersApi);
  const [openForm, setOpenForm] = useState(null); // { parser }, null for a new one
  const [parserToDelete, setParserToDelete] = useState(null);

  if (!data) return <LoadError text={loadError} />;

  const handleSaved = () => {
    setOpenForm(null);
    load();
  };
  const handleDelete = async () => {
    setParserToDelete(null);
    await change(() => deleteLogParserApi(parserToDelete.id));
  };

  const renderStatus = ({ is_built_in, is_enabled }) => {
    if (is_built_in) return <Badge variant="info">Built in</Badge>;
    return is_enabled ? (
      <Badge variant="success">On</Badge>
    ) : (
      <Badge variant="neutral">Switched off</Badge>
    );
  };

  const renderCell = (parser, { key }) => {
    switch (key) {
      case 'name':
        return <span className={styles.table_name}>{parser.name}</span>;
      case 'pattern':
        return <span className={localStyles.oid}>{parser.pattern}</span>;
      case 'status':
        return renderStatus(parser);
      case 'actions':
        return (
          <ActionCell
            actions={[
              {
                icon: 'mdi:pencil',
                title: parser.is_built_in ? 'Built in: cannot be changed' : 'Edit',
                variant: 'primary',
                onClick: () => setOpenForm({ parser }),
                disabled: isBusy || parser.is_built_in,
              },
              {
                icon: 'mdi:content-copy',
                title: 'Copy',
                onClick: () =>
                  setOpenForm({
                    parser: { ...parser, id: null, name: `${parser.name} copy` },
                  }),
                disabled: isBusy,
              },
              {
                icon: 'mdi:trash-can-outline',
                title: parser.is_built_in ? 'Built in: cannot be deleted' : 'Delete',
                variant: 'danger',
                onClick: () => setParserToDelete(parser),
                disabled: isBusy || parser.is_built_in,
              },
            ]}
          />
        );
      default:
        return parser[key];
    }
  };

  return (
    <LogListPage
      loadError={loadError}
      title="Log Parser Library"
      description="A parser finds the readable part and the event number in the message of a device. Log Management, alerts and reports show that part."
      labels={LABELS}
      onCreate={() => setOpenForm({ parser: null })}
      items={data.items}
      columns={COLUMNS}
      getKey={(parser) => parser.id || parser.name}
      renderCell={renderCell}
      getSearchTexts={({ name, description, pattern }) => [name, description, pattern]}
      note="Your own parsers are tried first, by name; the first one that fits is used. The full message stays stored, so a parser works for old messages too."
    >
      {openForm && (
        <ParserForm
          parser={openForm.parser}
          onSaved={handleSaved}
          onClose={() => setOpenForm(null)}
        />
      )}
      {parserToDelete && (
        <DeleteConfirmationModal
          isOpen
          onClose={() => setParserToDelete(null)}
          onConfirm={handleDelete}
          itemName={parserToDelete.name}
          itemType="Log Parser"
          warningText="Its messages are shown as they were received again. The parser can be restored from the Recycle Bin."
        />
      )}
    </LogListPage>
  );
};

export default LogParserLibrary;
