'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  createTemplateVersionApi,
  getTemplateVersionApi,
  promoteTemplateVersionApi,
  validateTemplateApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AdminOnly,
  CodeView,
  DataTable,
  IconButton,
  useConfirm,
} from '@/screens/ncm/shared/components';
import { errorMessage, formatDateTime } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import local from './templates.module.css';
import { getTypeLabel } from '@/screens/ncm/shared/variable-inputs';
import { isVariableUsed } from './variables-panel';

// Live (approximate) check in the editor; the backend validation on save is authoritative.
const JINJA_WORDS = new Set([
  'loop',
  'range',
  'true',
  'false',
  'none',
  'True',
  'False',
  'None',
  'not',
]);

const getReferencedNames = (content) => {
  const text = content || '';
  const locals = new Set();
  for (const m of text.matchAll(/\{%-?\s*for\s+([\w\s,]+?)\s+in\s/g))
    m[1].split(',').forEach((v) => locals.add(v.trim()));
  for (const m of text.matchAll(/\{%-?\s*set\s+(\w+)/g)) locals.add(m[1]);
  const names = new Set();
  for (const m of text.matchAll(/\{\{-?\s*([A-Za-z_]\w*)/g)) names.add(m[1]);
  for (const m of text.matchAll(
    /\{%-?\s*(?:if|elif|for\s+[\w\s,]+?\s+in)\s+(?:not\s+)?([A-Za-z_]\w*)/g
  ))
    names.add(m[1]);
  return [...names].filter((n) => !locals.has(n) && !JINJA_WORDS.has(n));
};

/** Validation result (✓ valid / ✕ N problems), details on hover. */
const CheckCell = ({ check, onCheck }) => {
  if (!check)
    return (
      <button
        type="button"
        className={styles.linkButton}
        onClick={onCheck}
        title="Validate syntax and variables"
      >
        Check
      </button>
    );
  const problems = [...(check.errors || []), ...(check.warnings || [])];
  if (check.valid)
    return (
      <span
        className={check.warnings?.length ? styles.warn : styles.ok}
        title={
          problems.length ? problems.join('\n') : 'Syntax and variables OK'
        }
      >
        {check.warnings?.length ? '⚠ valid, warnings' : '✓ valid'}
      </span>
    );
  return (
    <span className={styles.bad} title={problems.join('\n')}>
      ✕ {check.errors?.length || 1} problem
      {(check.errors?.length || 1) === 1 ? '' : 's'}
    </span>
  );
};

export const VersionsPanel = ({
  template,
  versions,
  variables,
  loading,
  error,
  reload,
  validations,
  recordValidation,
  onTest,
}) => {
  const [editor, setEditor] = useState(null); // { content, result? }
  const [viewer, setViewer] = useState(null);
  const [saving, setSaving] = useState(false);
  const [ask, confirmDialog] = useConfirm();
  const activeVersion = versions.find((v) => v.status === 'ACTIVE');
  const latest = versions[0];
  const latestCheck = latest && validations[latest.id];

  const openEditor = async (from) => {
    const base = from || activeVersion || latest;
    let content = base?.template_content || '';
    if (base && !from) {
      try {
        content = (await getTemplateVersionApi(base.id)).template_content;
      } catch {
        /* keep the listed content */
      }
    }
    setEditor({ content, baseNumber: base?.version_number });
  };

  const saveVersion = async () => {
    if (!editor.content.trim()) return toast.error('Template content is empty');
    setSaving(true);
    try {
      const v = await createTemplateVersionApi({
        template_id: template.id,
        template_content: editor.content,
      });
      const check = v.validation
        ? { ...v.validation, version_number: v.version_number }
        : null;
      if (check) recordValidation(v.id, check);
      reload();
      if (check && !check.valid) {
        // Keep the editor open with the problems inline; fix and save again
        setEditor((e) => ({ ...e, result: check }));
        toast.warning(
          `v${v.version_number} saved as draft but it is not valid: see the problems in the editor`
        );
      } else {
        setEditor(null);
        toast.success(
          `v${v.version_number} saved as draft and valid${check?.warnings?.length ? ' (with warnings)' : ''}`,
          {
            action: {
              label: 'Promote now',
              onClick: () => confirmPromote({ ...v, status: 'DRAFT' }),
            },
          }
        );
      }
    } catch (e) {
      toast.error(errorMessage(e, 'Saving the version failed'));
    } finally {
      setSaving(false);
    }
  };

  const validate = async (v) => {
    try {
      const res = await validateTemplateApi({
        template_id: template.id,
        version_id: v.id,
      });
      recordValidation(v.id, res);
      toast[res.valid ? 'success' : 'warning'](
        res.valid
          ? `v${res.version_number} is valid`
          : `v${res.version_number}: ${res.errors.join('; ')}`
      );
    } catch (e) {
      toast.error(errorMessage(e, 'Validation failed'));
    }
  };

  const promote = async (v) => {
    try {
      await promoteTemplateVersionApi(v.id);
      toast.success(`v${v.version_number} is now ACTIVE`);
      reload();
    } catch (e) {
      const validationErrors = e?.detail?.validation_errors;
      if (validationErrors)
        recordValidation(v.id, {
          valid: false,
          errors: validationErrors,
          warnings: [],
          version_number: v.version_number,
        });
      toast.error(errorMessage(e, 'Promotion failed'));
    }
  };

  const confirmPromote = (v) =>
    ask({
      title: `Promote v${v.version_number} to ACTIVE`,
      message: `Make v${v.version_number} of "${template.name}" the version that deployments use?`,
      changes: [
        `v${v.version_number} is validated first; an invalid version is refused`,
        activeVersion
          ? `v${activeVersion.version_number} (currently ACTIVE) is archived`
          : 'This becomes the first ACTIVE version',
        'New deployments render this version',
        'Nothing is pushed to any device now',
      ],
      confirmLabel: 'Promote',
      onConfirm: () => promote(v),
    });

  // Suggest the next step: promote the newest valid draft
  const promotable =
    latest &&
    latest.status === 'DRAFT' &&
    latestCheck?.valid &&
    (!activeVersion || latest.version_number > activeVersion.version_number)
      ? latest
      : null;

  const editorRefs = useMemo(
    () => (editor ? getReferencedNames(editor.content) : []),
    [editor]
  );
  const definedNames = new Set(variables.map((v) => v.name));
  const editorUndefined = editorRefs.filter((n) => !definedNames.has(n));
  const textRef = useRef(null);
  const insertVariable = (name) => {
    const el = textRef.current;
    const snippet = `{{ ${name} }}`;
    if (!el) return;
    const start = el.selectionStart ?? editor.content.length;
    const end = el.selectionEnd ?? start;
    const content =
      editor.content.slice(0, start) + snippet + editor.content.slice(end);
    setEditor((e) => ({ ...e, content }));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + snippet.length, start + snippet.length);
    });
  };

  return (
    <>
      <div className={local.tabToolbar}>
        <AdminOnly>
          <Button size="sm" variant="primary" onClick={() => openEditor()}>
            <Icon icon="lucide:file-plus" width={14} />{' '}
            {versions.length ? 'New version' : 'Write first version'}
          </Button>
        </AdminOnly>
        {latestCheck && !latestCheck.valid && (
          <span className={styles.bad} title={latestCheck.errors.join('\n')}>
            ✕ v{latest.version_number} invalid: {latestCheck.errors[0]}
            {latestCheck.errors.length > 1
              ? ` (+${latestCheck.errors.length - 1})`
              : ''}
          </span>
        )}
        <span className={local.tabToolbarEnd}>
          {promotable && (
            <AdminOnly>
              <Button
                size="sm"
                variant="primary"
                onClick={() => confirmPromote(promotable)}
                title="Make this valid draft the ACTIVE (deployed) version"
              >
                <Icon icon="lucide:badge-check" width={14} /> Promote v
                {promotable.version_number}
              </Button>
            </AdminOnly>
          )}
        </span>
      </div>
      {error && (
        <span className={styles.bad}>
          {errorMessage(error, 'Could not load versions')}
        </span>
      )}
      <DataTable
        height="sm"
        className={styles.fillTable}
        columns={[
          { key: 'version_number', label: 'Version' },
          { key: 'status', label: 'Status' },
          { key: 'check', label: 'Validation' },
          { key: 'created', label: 'Created' },
          { key: 'actions', label: '', align: 'right' },
        ]}
        data={versions}
        isLoading={loading && !versions.length}
        keyExtractor={(v) => v.id}
        emptyTitle="No versions yet"
        emptyMessage="A version holds the template content."
        onRowClick={(v) => setViewer(v)}
        renderCell={(v, c) => {
          if (c.key === 'version_number')
            return <strong>v{v.version_number}</strong>;
          if (c.key === 'status')
            return v.status === 'ACTIVE' ? (
              <Badge variant="success" dot>
                Active
              </Badge>
            ) : v.status === 'DRAFT' ? (
              <Badge variant="warning">Draft</Badge>
            ) : (
              <Badge variant="neutral">Archived</Badge>
            );
          if (c.key === 'check')
            return (
              <CheckCell
                check={validations[v.id]}
                onCheck={() => validate(v)}
              />
            );
          if (c.key === 'created')
            return (
              <span className={styles.cellSub}>
                {formatDateTime(v.created_at)} · {v.created_by}
              </span>
            );
          return (
            <div className={styles.rowActions}>
              <IconButton
                icon="lucide:eye"
                title="View content"
                onClick={() => setViewer(v)}
              />
              <IconButton
                icon="lucide:check-check"
                title="Validate this version"
                onClick={() => validate(v)}
              />
              <IconButton
                icon="lucide:flask-conical"
                title="Test this version (render / compare with a device)"
                onClick={() => onTest(v.status === 'ACTIVE' ? '' : v.id)}
              />
              <AdminOnly>
                <IconButton
                  icon="lucide:copy"
                  title="New version from this one"
                  onClick={() => openEditor(v)}
                />
              </AdminOnly>
              {v.status !== 'ACTIVE' && (
                <AdminOnly>
                  <IconButton
                    icon="lucide:badge-check"
                    title="Promote to ACTIVE (validated first; only a valid version can become ACTIVE)"
                    onClick={() => confirmPromote(v)}
                  />
                </AdminOnly>
              )}
            </div>
          );
        }}
      />
      <Modal
        isOpen={Boolean(editor)}
        onClose={() => !saving && setEditor(null)}
        title={`New version — ${template.name}`}
        className={styles.wideModal}
      >
        {editor && (
          <div className={styles.form}>
            <div className={local.editorGrid}>
              <textarea
                ref={textRef}
                className={clsx(styles.textarea, local.editor)}
                value={editor.content}
                onChange={(e) =>
                  setEditor((ed) => ({ ...ed, content: e.target.value }))
                }
                spellCheck={false}
                placeholder={'vlan {{ vlan_id }}\n  name {{ vlan_name }}'}
                aria-label="Template content (Jinja2)"
              />
              <div className={local.side}>
                <div className={local.sideTitle}>
                  <span>Variables ({variables.length})</span>
                  <span
                    title={
                      'Jinja2: {{ name }}, {% if x %}…{% endif %}, {% for i in items %}…{% endfor %}.\nClick a variable to insert it at the cursor.'
                    }
                  >
                    <Icon icon="lucide:info" width={13} />
                  </span>
                </div>
                {!variables.length && (
                  <span className={styles.muted} style={{ fontSize: 12 }}>
                    None defined yet. Add them in the Variables tab.
                  </span>
                )}
                {variables.map((v) => {
                  const used = isVariableUsed(editor.content, v.name);
                  return (
                    <button
                      key={v.id}
                      type="button"
                      className={local.varItem}
                      title={`Insert {{ ${v.name} }}${v.description ? `\n${v.description}` : ''}\n${getTypeLabel(v.data_type)}${v.required ? ', required' : ', optional'}${used ? '' : '\nNot used in this content yet'}`}
                      onClick={() => insertVariable(v.name)}
                    >
                      <Icon
                        icon={used ? 'lucide:circle-check' : 'lucide:circle'}
                        width={13}
                        className={used ? styles.ok : styles.muted}
                      />
                      <span className={local.varName}>{v.name}</span>
                      <span className={local.varType}>
                        {getTypeLabel(v.data_type)}
                      </span>
                    </button>
                  );
                })}
                {editorUndefined.length > 0 && (
                  <>
                    <div className={local.sideTitle}>
                      <span className={styles.warn}>Not defined</span>
                    </div>
                    {editorUndefined.map((n) => (
                      <span
                        key={n}
                        className={clsx(styles.pill, styles.pillWarn)}
                        title="Used in the content but not defined: the version will be invalid until it is added under Variables"
                      >
                        ⚠ {n}
                      </span>
                    ))}
                  </>
                )}
              </div>
            </div>
            {editor.result && (
              <div className={styles.notice}>
                <strong className={styles.bad}>
                  ✕ Saved as draft v{editor.result.version_number}, but it is
                  not valid
                </strong>
                <ul className={local.problemList}>
                  {editor.result.errors.map((m) => (
                    <li key={m} className={styles.bad}>
                      {m}
                    </li>
                  ))}
                  {(editor.result.warnings || []).map((m) => (
                    <li key={m} className={styles.warn}>
                      {m}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className={styles.formActions}>
              <span className={styles.muted} style={{ marginRight: 'auto' }}>
                {editor.baseNumber ? `Based on v${editor.baseNumber}. ` : ''}
                Saved as a new draft; validated on save.
              </span>
              <Button
                variant="secondary"
                onClick={() => setEditor(null)}
                disabled={saving}
              >
                {editor.result ? 'Close' : 'Cancel'}
              </Button>
              <Button variant="primary" onClick={saveVersion} disabled={saving}>
                {saving
                  ? 'Saving…'
                  : editor.result
                    ? 'Save fixed version'
                    : 'Save draft'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
      <Modal
        isOpen={Boolean(viewer)}
        onClose={() => setViewer(null)}
        title={`${template.name} — v${viewer?.version_number} (${viewer?.status?.toLowerCase()})`}
        className={styles.wideModal}
      >
        {viewer && (
          <div className={styles.form}>
            {validations[viewer.id] && !validations[viewer.id].valid && (
              <div className={styles.notice}>
                <ul className={local.problemList}>
                  {validations[viewer.id].errors.map((m) => (
                    <li key={m} className={styles.bad}>
                      {m}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <CodeView text={viewer.template_content} />
            <div className={styles.formActions}>
              <Button
                variant="secondary"
                onClick={() => {
                  const v = viewer;
                  setViewer(null);
                  onTest(v.status === 'ACTIVE' ? '' : v.id);
                }}
              >
                <Icon icon="lucide:flask-conical" width={14} /> Test
              </Button>
              <AdminOnly>
                <Button
                  variant="primary"
                  onClick={() => {
                    const v = viewer;
                    setViewer(null);
                    openEditor(v);
                  }}
                >
                  <Icon icon="lucide:copy" width={14} /> New version from this
                </Button>
              </AdminOnly>
            </div>
          </div>
        )}
      </Modal>
      {confirmDialog}
    </>
  );
};
