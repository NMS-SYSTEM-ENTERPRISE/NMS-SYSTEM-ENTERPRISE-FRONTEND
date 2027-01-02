import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import { useCallback, useEffect, useState } from 'react';

/**
 * One list page of the settings: the rows with search and paging, the form of a new or changed row, and deleting.
 * The settings object is a constant outside the component:
 * @param {string} itemType - Name in the messages, e.g. 'User'
 * @param {{ list, create, update, remove }} api - remove gets the id, the others the parameters or the payload
 * @param {Object} emptyForm - The form of a new row
 * @param {(item: Object) => Object} mapRow - API item -> table row, which also fills the form
 * @param {(form: Object, row: Object|null) => Object} buildPayload - row: the saved values, null for a new one
 */
export const useSettingsList = ({ itemType, api, emptyForm, mapRow, buildPayload }) => {
  const [query, setQuery] = useState({ page: 1, limit: 10, tags: [] });
  const [result, setResult] = useState({ rows: [], total: 0, query: null }); // query: what the rows belong to
  const [loadError, setLoadError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [editedRow, setEditedRow] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [rowToDelete, setRowToDelete] = useState(null);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  useEffect(() => {
    let isCurrent = true; // a slow answer must not replace a newer one
    setIsLoading(true);
    api
      .list({ page: query.page, limit: query.limit, search: query.tags.join(' ') || undefined })
      .then(({ data }) => {
        if (!isCurrent) return;
        setResult({ rows: data.items.map(mapRow), total: data.total_records, query });
        setLoadError('');
      })
      .catch((error) => isCurrent && setLoadError(error?.detail || error?.message || 'Please try again.'))
      .finally(() => isCurrent && setIsLoading(false));
    return () => {
      isCurrent = false;
    };
  }, [query, api, mapRow]);

  const isSameSearch = result.query?.tags.join(' ') === query.tags.join(' ');

  const openForm = (row = null) => {
    setEditedRow(row);
    setForm({ ...emptyForm, ...row });
    setIsFormOpen(true);
  };

  const changeField = useCallback((key, value) => setForm((prev) => ({ ...prev, [key]: value })), []);

  // false keeps the form open
  const save = async () => {
    const payload = buildPayload(form, editedRow);
    const saved = await run('save', () =>
      editedRow ? api.update({ ...payload, id: editedRow.id }) : api.create(payload)
    );
    if (!saved) return false;
    showSuccess(`${itemType} ${editedRow ? 'updated' : 'created'}.`);
    setQuery((prev) => ({ ...prev }));
    return true;
  };

  const confirmDelete = async () => {
    if (busy === 'delete') return;
    const deleted = await run('delete', () => api.remove(rowToDelete.id));
    if (!deleted) return;
    showSuccess(`${itemType} deleted.`);
    setRowToDelete(null);
    // The last row of a page: the page before it
    setQuery((prev) => ({ ...prev, page: Math.max(1, result.rows.length === 1 ? prev.page - 1 : prev.page) }));
  };

  return {
    itemType,
    rows: result.rows,
    total: loadError && !isSameSearch ? 0 : result.total,
    isLoading,
    loadError,
    // The rows are those of the page and search shown now, also when the newest refresh failed
    hasOwnRows: isSameSearch && result.query?.page === query.page && result.query?.limit === query.limit,
    query,
    setTags: (tags) => setQuery((prev) => ({ ...prev, tags, page: 1 })),
    setPage: (page) => setQuery((prev) => ({ ...prev, page })),
    setLimit: (limit) => setQuery((prev) => ({ ...prev, limit, page: 1 })),
    openForm,
    formProps: {
      form,
      isOpen: isFormOpen,
      isEditing: !!editedRow,
      onChange: changeField,
      onSubmit: save,
      onReset: () => setForm({ ...emptyForm, ...editedRow }),
      onClose: () => setIsFormOpen(false),
    },
    rowToDelete,
    setRowToDelete,
    confirmDelete,
  };
};
