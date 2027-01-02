'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  createTemplateApi,
  createTemplateVariableApi,
  createTemplateVersionApi,
  deleteTemplateApi,
  deleteTemplateVariableApi,
  getTemplateApi,
  getTemplateVersionApi,
  listTemplateVariablesApi,
  listTemplateVersionsApi,
  listTemplatesApi,
  previewTemplateApi,
  promoteTemplateVersionApi,
  updateTemplateApi,
  updateTemplateVariableApi,
  validateTemplateApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useRouter, useSearchParams } from 'next/navigation';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AdminOnly,
  CodeView,
  ConfirmDialog,
  DataTable,
  DevicePicker,
  DiffView,
  FooterStat,
  FormRow,
  IconButton,
  NcmPage,
  PageTabs,
  SearchBox,
  useConfirm,
  useLoader,
  useNcmAdmin,
} from '../shared/components';
import { errorMessage, formatDateTime } from '../shared/ncm-utils';
import styles from '../shared/ncm.module.css';
import local from './templates.module.css';

const TEMPLATE_TYPES = [
  { value: 'FULL', label: 'Full configuration' },
  { value: 'PARTIAL', label: 'Partial (commands appended)' },
  { value: 'SNIPPET', label: 'Snippet' },
];
const DATA_TYPES = [
  { value: 'STRING', label: 'Text', example: 'any text', icon: 'lucide:type' },
  { value: 'INTEGER', label: 'Integer', example: '42', icon: 'lucide:hash' },
  {
    value: 'BOOLEAN',
    label: 'Yes / no',
    example: 'true / false',
    icon: 'lucide:toggle-left',
  },
  {
    value: 'IP_ADDRESS',
    label: 'IP address',
    example: '10.0.0.1',
    icon: 'lucide:network',
  },
  {
    value: 'CIDR',
    label: 'Subnet (CIDR)',
    example: '10.0.0.0/24',
    icon: 'lucide:git-fork',
  },
  {
    value: 'HOSTNAME',
    label: 'Hostname',
    example: 'core-sw-01',
    icon: 'lucide:server',
  },
  { value: 'PORT', label: 'Port', example: '1–65535', icon: 'lucide:plug' },
];
const TYPE_INFO = Object.fromEntries(DATA_TYPES.map((t) => [t.value, t]));
const getTypeLabel = (dt) => TYPE_INFO[dt]?.label || dt;
const VENDORS = [
  'Cisco',
  'Aruba',
  'Tejas',
  'Juniper',
  'HPE',
  'Dell',
  'Huawei',
  'Mikrotik',
  'Fortinet',
];
const REDACTED = '***REDACTED***';

// Backend error "Template references undefined variables: ['a', 'b']" -> ['a', 'b']
const getUndefinedNames = (errors) =>
  (errors || [])
    .filter((e) => e.includes('undefined variables'))
    .flatMap((e) => [...e.matchAll(/'([^']+)'/g)].map((m) => m[1]));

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
const isVariableUsed = (content, name) =>
  new RegExp(`\\b${name}\\b`).test(content || '');

const STEP_ICON = {
  ok: 'lucide:circle-check',
  warn: 'lucide:triangle-alert',
  bad: 'lucide:circle-x',
  todo: 'lucide:circle-dashed',
  pending: 'lucide:loader-2',
};
const STEP_CLASS = {
  ok: local.stepOk,
  warn: local.stepWarn,
  bad: local.stepBad,
  todo: local.stepTodo,
  pending: local.stepTodo,
};

const Templates = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlTemplate = Number(searchParams.get('template')) || null;
  const [search, setSearch] = useState('');
  // Linked from elsewhere (?template=ID): show all so an inactive one is still selectable
  const [activeFilter, setActiveFilter] = useState(urlTemplate ? '' : 'true'); // 'true' | 'false' | ''
  const [selectedId, setSelectedId] = useState(urlTemplate);
  const [tab, setTab] = useState('versions');
  const [testVersionId, setTestVersionId] = useState(''); // '' = ACTIVE version
  const [templateForm, setTemplateForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  // Validation results by version id (from save / validate / promote / auto-check)
  const [validations, setValidations] = useState({});
  // Last successful test render this session: { [templateId]: versionId }
  const [tested, setTested] = useState({});
  const recordValidation = (versionId, res) =>
    setValidations((m) => ({ ...m, [versionId]: res }));

  // All templates once (they are few); search / status filter locally
  const listState = useLoader(() => listTemplatesApi({ page_size: 500 }), []);
  // A linked template (?template=ID) that the list does not hold is fetched on its own
  const [linkedTemplate, setLinkedTemplate] = useState(null);
  const listLoaded = Boolean(listState.data);
  const listHasUrlTemplate = (listState.data?.items || []).some(
    (t) => t.id === urlTemplate
  );
  useEffect(() => {
    if (!urlTemplate || !listLoaded || listHasUrlTemplate) return;
    getTemplateApi(urlTemplate)
      .then(setLinkedTemplate)
      .catch((e) =>
        toast.error(errorMessage(e, `Template #${urlTemplate} not found`))
      );
  }, [urlTemplate, listLoaded, listHasUrlTemplate]);
  const allTemplates = useMemo(() => {
    const items = listState.data?.items || [];
    return linkedTemplate && !items.some((t) => t.id === linkedTemplate.id)
      ? [linkedTemplate, ...items]
      : items;
  }, [listState.data, linkedTemplate]);
  const activeCount = allTemplates.filter((t) => t.active).length;
  const templates = useMemo(() => {
    const q = search.toLowerCase();
    return allTemplates
      .filter((t) => activeFilter === '' || String(t.active) === activeFilter)
      .filter(
        (t) =>
          !q ||
          [t.name, t.vendor, t.platform, t.description]
            .filter(Boolean)
            .some((v) => v.toLowerCase().includes(q))
      );
  }, [allTemplates, search, activeFilter]);
  const selected = allTemplates.find((t) => t.id === selectedId);
  useEffect(() => {
    if (!templates.some((t) => t.id === selectedId) && templates.length)
      setSelectedId(templates[0].id);
  }, [templates, selectedId]);
  useEffect(() => setTestVersionId(''), [selectedId]);

  // Versions + variables of the selected template (shared by the step indicator, tabs, footer).
  // `forId` guards against showing the previous template's data while the new one loads.
  const versionsState = useLoader(
    () =>
      selectedId
        ? listTemplateVersionsApi(selectedId, { page_size: 200 }).then((r) => ({
            ...r,
            forId: selectedId,
          }))
        : Promise.resolve(null),
    [selectedId]
  );
  const variablesState = useLoader(
    () =>
      selectedId
        ? listTemplateVariablesApi(selectedId, { page_size: 500 }).then(
            (r) => ({ ...r, forId: selectedId })
          )
        : Promise.resolve(null),
    [selectedId]
  );
  const versionsReady = versionsState.data?.forId === selectedId;
  const variablesReady = variablesState.data?.forId === selectedId;
  const versions = useMemo(
    () => (versionsReady ? versionsState.data.items || [] : []),
    [versionsReady, versionsState.data]
  );
  const variables = useMemo(
    () => (variablesReady ? variablesState.data.items || [] : []),
    [variablesReady, variablesState.data]
  );
  const activeVersion = versions.find((v) => v.status === 'ACTIVE');
  const latestVersion = versions[0]; // backend sorts newest first

  // Check the latest (and the ACTIVE) version whenever versions or variable names change
  const variablesKey = variablesReady
    ? variables.map((v) => `${v.id}:${v.name}`).join(',')
    : null;
  useEffect(() => {
    if (!selectedId || !versionsReady || variablesKey === null) return;
    const ids = [...new Set([latestVersion?.id, activeVersion?.id])].filter(
      Boolean
    );
    ids.forEach((id) =>
      validateTemplateApi({ template_id: selectedId, version_id: id })
        .then((res) => recordValidation(id, res))
        .catch(() => {})
    );
  }, [
    selectedId,
    versionsReady,
    latestVersion?.id,
    activeVersion?.id,
    variablesKey,
  ]);

  const latestCheck = latestVersion && validations[latestVersion.id];
  const steps = useMemo(() => {
    if (!selected || !versionsReady || !variablesReady) return [];
    const undefinedNames = getUndefinedNames(latestCheck?.errors);
    const n = variables.length;
    const variablesStep = undefinedNames.length
      ? {
          state: 'bad',
          label: `${undefinedNames.length} undefined`,
          hint: `v${latestVersion.version_number} uses variables that are not defined: ${undefinedNames.join(', ')}`,
        }
      : n
        ? {
            state: 'ok',
            label: `${n} variable${n === 1 ? '' : 's'}`,
            hint: 'Variables defined',
          }
        : latestCheck?.valid
          ? {
              state: 'ok',
              label: 'No variables',
              hint: 'The template uses no variables',
            }
          : {
              state: 'todo',
              label: 'Variables',
              hint: 'Define the variables the template uses',
            };
    let versionStep;
    if (!latestVersion)
      versionStep = {
        state: 'todo',
        label: 'Write a version',
        hint: 'No version yet: write the template content',
      };
    else if (!latestCheck)
      versionStep = {
        state: 'pending',
        label: `v${latestVersion.version_number} checking…`,
        hint: 'Validating the latest version',
      };
    else if (latestCheck.valid)
      versionStep = {
        state: 'ok',
        label: `v${latestVersion.version_number} valid`,
        hint: latestCheck.warnings?.length
          ? `Valid. Warnings:\n${latestCheck.warnings.join('\n')}`
          : 'Latest version: syntax and variables OK',
      };
    else
      versionStep = {
        state: 'bad',
        label: `v${latestVersion.version_number} invalid`,
        hint: latestCheck.errors.join('\n'),
      };
    let activeStep;
    if (!activeVersion)
      activeStep = {
        state: 'todo',
        label: 'Not active',
        hint: 'Promote a valid version to make it deployable',
      };
    else if (latestVersion.id !== activeVersion.id)
      activeStep = {
        state: 'warn',
        label: `Active v${activeVersion.version_number} · v${latestVersion.version_number} not promoted`,
        hint: `Deployments use v${activeVersion.version_number}. Newer v${latestVersion.version_number} is a draft.`,
      };
    else
      activeStep = {
        state: 'ok',
        label: `Active v${activeVersion.version_number}`,
        hint: 'This version is used by deployments',
      };
    const testedId = tested[selected.id];
    const testedVersion = versions.find((v) => v.id === testedId);
    const testStep =
      testedVersion && (!activeVersion || testedVersion.id === activeVersion.id)
        ? {
            state: 'ok',
            label: `Tested v${testedVersion.version_number}`,
            hint: 'Rendered successfully in this session',
          }
        : {
            state: 'todo',
            label: 'Test',
            hint: testedVersion
              ? `v${testedVersion.version_number} was tested; test the ACTIVE version too`
              : 'Render with values (optionally against a device) before deploying',
          };
    return [
      { key: 'variables', tab: 'variables', ...variablesStep },
      { key: 'version', tab: 'versions', ...versionStep },
      { key: 'active', tab: 'versions', ...activeStep },
      { key: 'test', tab: 'test', ...testStep },
    ];
  }, [
    selected,
    versionsReady,
    variablesReady,
    variables.length,
    latestVersion,
    activeVersion,
    latestCheck,
    tested,
    versions,
  ]);

  const openTest = (versionId = '') => {
    setTestVersionId(versionId ? String(versionId) : '');
    setTab('test');
  };

  const newTemplate = () =>
    setTemplateForm({
      name: '',
      description: '',
      vendor: '',
      platform: '',
      model_pattern: '',
      template_type: 'PARTIAL',
    });

  const saveTemplate = async () => {
    if (!templateForm.name.trim())
      return toast.error('Template name is required');
    // model_pattern is validated server-side with Python `re` (JS RegExp syntax differs)
    setSaving(true);
    const body = {
      name: templateForm.name.trim(),
      description: templateForm.description || null,
      vendor: templateForm.vendor || null,
      platform: templateForm.platform || null,
      model_pattern: templateForm.model_pattern || null,
      template_type: templateForm.template_type,
    };
    try {
      const res = templateForm.id
        ? await updateTemplateApi({ template_id: templateForm.id, ...body })
        : await createTemplateApi(body);
      toast.success(
        templateForm.id
          ? `Template "${res.name}" saved`
          : `Template "${res.name}" created: now define its variables`
      );
      if (!templateForm.id) setTab('variables');
      setTemplateForm(null);
      setSelectedId(res.id);
      listState.reload(true);
    } catch (e) {
      toast.error(errorMessage(e, 'Saving the template failed'));
    } finally {
      setSaving(false);
    }
  };

  const deleteItem = async () => {
    try {
      await deleteTemplateApi(deleting.id);
      toast.success('Template deactivated');
      setSelectedId(null);
      listState.reload(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setDeleting(null);
    }
  };

  const deployBlock = !selected
    ? 'Select a template'
    : !selected.active
      ? 'This template is inactive'
      : versionsReady && !activeVersion
        ? 'No ACTIVE version yet: promote a valid version first'
        : null;

  return (
    <NcmPage
      title="Config Templates"
      adminNote="Only administrators can change or deploy templates. You can view and test them."
      icon="lucide:file-code"
      description="Jinja2 configuration templates with typed variables: define variables → save a version → promote it → test → deploy."
      actions={
        <AdminOnly>
          <Button variant="primary" onClick={newTemplate}>
            <Icon icon="lucide:plus" width={15} /> New template
          </Button>
        </AdminOnly>
      }
      subheader={
        selected && (
          <>
            <PageTabs
              value={tab}
              onChange={setTab}
              tabs={[
                {
                  key: 'versions',
                  label: 'Versions',
                  icon: 'lucide:git-branch',
                  hint: 'Template content; the ACTIVE version is the one deployed',
                  count: versionsReady ? versions.length : undefined,
                },
                {
                  key: 'variables',
                  label: 'Variables',
                  icon: 'lucide:braces',
                  hint: 'Typed values filled in when the template is rendered',
                  count: variablesReady ? variables.length : undefined,
                },
                {
                  key: 'test',
                  label: 'Test',
                  icon: 'lucide:flask-conical',
                  hint: 'Render with values and compare with a device configuration (nothing is pushed)',
                },
              ]}
            />
            <div className={styles.subheaderEnd}>
              <div className={local.stepper} aria-label="Template lifecycle">
                {steps.map((s, i) => (
                  <Fragment key={s.key}>
                    {i > 0 && (
                      <Icon
                        icon="lucide:chevron-right"
                        width={14}
                        className={local.stepArrow}
                      />
                    )}
                    <button
                      type="button"
                      className={clsx(local.step, STEP_CLASS[s.state])}
                      title={s.hint}
                      onClick={() =>
                        s.tab === 'test' ? openTest() : setTab(s.tab)
                      }
                    >
                      <Icon
                        icon={STEP_ICON[s.state]}
                        width={13}
                        className={s.state === 'pending' ? 'spin' : undefined}
                      />
                      {s.label}
                    </button>
                  </Fragment>
                ))}
              </div>
            </div>
          </>
        )
      }
      footer={{
        status: (
          <>
            <FooterStat
              label={allTemplates.length === 1 ? 'template' : 'templates'}
              value={listState.data ? allTemplates.length : null}
            />
            <FooterStat
              label="active"
              value={listState.data ? activeCount : null}
              tone={activeCount ? 'ok' : undefined}
              hint="Show active templates"
              onClick={() => setActiveFilter('true')}
            />
            {selected && (
              <span
                className={clsx(styles.ellipsis, styles.muted)}
                style={{ maxWidth: 260 }}
                title={selected.name}
              >
                Selected: {selected.name}
              </span>
            )}
            {selected && versionsReady && (
              <FooterStat
                label={activeVersion ? `active version` : 'no active version'}
                value={activeVersion ? `v${activeVersion.version_number}` : '–'}
                tone={activeVersion ? 'ok' : 'warn'}
                hint="Versions tab"
                onClick={() => setTab('versions')}
              />
            )}
            {selected && variablesReady && (
              <FooterStat
                label={variables.length === 1 ? 'variable' : 'variables'}
                value={variables.length}
                hint="Variables tab"
                onClick={() => setTab('variables')}
              />
            )}
          </>
        ),
        actions: selected && (
          <AdminOnly>
            <Button
              size="sm"
              variant="primary"
              disabled={Boolean(deployBlock)}
              title={
                deployBlock ||
                `Deploy the ACTIVE version (v${activeVersion?.version_number ?? '?'}) to devices`
              }
              onClick={() =>
                router.push(`/ncm/jobs?tab=deployments&template=${selected.id}`)
              }
            >
              <Icon icon="lucide:rocket" width={14} /> Deploy
              {activeVersion ? ` v${activeVersion.version_number}` : ''}
            </Button>
          </AdminOnly>
        ),
      }}
    >
      <div className={styles.backupSplit}>
        {/* ── Template list ──────────────────────────────────────── */}
        <div className={clsx(styles.panel, styles.fillPanel)}>
          <div className={styles.panelSearch}>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search name, vendor, platform…"
            />
          </div>
          <div className={styles.chipRow}>
            {[
              ['true', 'Active'],
              ['false', 'Inactive'],
              ['', 'All'],
            ].map(([v, label]) => (
              <button
                key={label}
                type="button"
                className={clsx(
                  styles.chip,
                  activeFilter === v && styles.chipActive
                )}
                onClick={() => setActiveFilter(v)}
              >
                {label}{' '}
                {v === ''
                  ? allTemplates.length
                  : allTemplates.filter((t) => String(t.active) === v).length}
              </button>
            ))}
          </div>
          <div className={styles.fillList}>
            {listState.loading && !allTemplates.length && (
              <span className={styles.muted}>Loading…</span>
            )}
            {listState.error && (
              <span className={styles.bad}>
                {errorMessage(listState.error, 'Could not load templates')}{' '}
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={() => listState.reload()}
                >
                  Retry
                </button>
              </span>
            )}
            {!listState.loading && !listState.error && !templates.length && (
              <span className={styles.muted}>
                {allTemplates.length ? (
                  'No template matches.'
                ) : (
                  <>
                    No templates yet.{' '}
                    <AdminOnly>
                      <button
                        type="button"
                        className={styles.linkButton}
                        onClick={newTemplate}
                      >
                        Create the first one
                      </button>
                    </AdminOnly>
                  </>
                )}
              </span>
            )}
            {templates.map((t) => (
              <div
                key={t.id}
                className={clsx(
                  styles.listItem,
                  t.id === selectedId && styles.listItemActive
                )}
                title={`${t.name}\nVendor: ${t.vendor || 'any'} · Platform: ${t.platform || 'any'}\nType: ${t.template_type?.toLowerCase()}${t.description ? `\n${t.description}` : ''}`}
                onClick={() => setSelectedId(t.id)}
              >
                <div className={styles.listItemMain}>
                  <div className={clsx(styles.cellMain, styles.ellipsis)}>
                    {t.name}
                  </div>
                  <div className={clsx(styles.cellSub, styles.ellipsis)}>
                    {[t.vendor || 'Any vendor', t.platform]
                      .filter(Boolean)
                      .join(' / ')}{' '}
                    · {t.template_type?.toLowerCase()}
                  </div>
                </div>
                {!t.active && (
                  <span className={styles.listItemMeta}>
                    <Badge variant="neutral">inactive</Badge>
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* ── Selected template ──────────────────────────────────── */}
        <div className={clsx(styles.panel, styles.fillPanel)}>
          {selected ? (
            <>
              <div className={styles.panelTitle}>
                <span
                  className={styles.ellipsis}
                  title={selected.description || selected.name}
                >
                  {selected.name}
                </span>
                <span className={clsx(styles.rowActions, styles.noWrap)}>
                  {!selected.active && (
                    <Badge variant="neutral">inactive</Badge>
                  )}
                  <AdminOnly>
                    <IconButton
                      icon="lucide:pencil"
                      title="Edit name, vendor, platform, type"
                      onClick={() => setTemplateForm({ ...selected })}
                    />
                  </AdminOnly>
                  {selected.active && (
                    <AdminOnly>
                      <IconButton
                        icon="lucide:trash-2"
                        title="Deactivate template"
                        danger
                        onClick={() => setDeleting(selected)}
                      />
                    </AdminOnly>
                  )}
                </span>
              </div>
              <div className={styles.statusLine}>
                <span
                  className={styles.pill}
                  title="Vendor / platform this template is written for"
                >
                  <Icon icon="lucide:cpu" width={12} />
                  {[selected.vendor, selected.platform]
                    .filter(Boolean)
                    .join(' / ') || 'Any vendor'}
                </span>
                <span
                  className={styles.pill}
                  title={
                    selected.template_type === 'FULL'
                      ? 'Full: its lines are added or changed, other lines on the device stay (preview shows a diff)'
                      : 'Partial: these lines are added to the configuration'
                  }
                >
                  {selected.template_type === 'FULL'
                    ? 'Full config'
                    : selected.template_type === 'SNIPPET'
                      ? 'Snippet'
                      : 'Partial (appended)'}
                </span>
                {selected.model_pattern && (
                  <span
                    className={clsx(styles.pill, styles.mono)}
                    title="Only device models matching this regex"
                  >
                    model ~ {selected.model_pattern}
                  </span>
                )}
                {selected.description && (
                  <span
                    className={clsx(styles.cellSub, styles.ellipsis)}
                    title={selected.description}
                  >
                    {selected.description}
                  </span>
                )}
              </div>
              {tab === 'versions' && (
                <VersionsPanel
                  key={selected.id}
                  template={selected}
                  versions={versions}
                  variables={variables}
                  loading={!versionsReady || versionsState.loading}
                  error={versionsState.error}
                  reload={() => versionsState.reload(true)}
                  validations={validations}
                  recordValidation={recordValidation}
                  onTest={openTest}
                />
              )}
              {tab === 'variables' && (
                <VariablesPanel
                  key={selected.id}
                  template={selected}
                  variables={variables}
                  loading={!variablesReady || variablesState.loading}
                  error={variablesState.error}
                  reload={() => variablesState.reload(true)}
                  latestVersion={latestVersion}
                  latestCheck={latestCheck}
                />
              )}
              {tab === 'test' && (
                <TestPanel
                  key={selected.id}
                  template={selected}
                  variables={variables}
                  versions={versions}
                  versionId={testVersionId}
                  setVersionId={setTestVersionId}
                  onTested={(versionId) =>
                    setTested((m) => ({ ...m, [selected.id]: versionId }))
                  }
                />
              )}
            </>
          ) : (
            <span className={local.emptyLine}>
              {allTemplates.length ? (
                'Select a template on the left.'
              ) : listState.loading ? (
                'Loading…'
              ) : (
                <>
                  No templates yet.{' '}
                  <AdminOnly>
                    <button
                      type="button"
                      className={styles.linkButton}
                      onClick={newTemplate}
                    >
                      + Template
                    </button>
                  </AdminOnly>{' '}
                  to create one.
                </>
              )}
            </span>
          )}
        </div>
      </div>

      <Modal
        isOpen={Boolean(templateForm)}
        onClose={() => !saving && setTemplateForm(null)}
        title={templateForm?.id ? 'Edit Template' : 'New Template'}
      >
        {templateForm && (
          <div className={styles.form}>
            <div className={styles.formGrid}>
              <FormRow label="Name" required full>
                <input
                  className={styles.input}
                  value={templateForm.name}
                  autoFocus
                  onChange={(e) =>
                    setTemplateForm((f) => ({ ...f, name: e.target.value }))
                  }
                />
              </FormRow>
              <FormRow
                label="Type"
                hint="Both only add or change lines; nothing is removed from the device. Full also shows a diff with the latest backup"
              >
                <select
                  className={styles.nativeSelect}
                  value={templateForm.template_type}
                  onChange={(e) =>
                    setTemplateForm((f) => ({
                      ...f,
                      template_type: e.target.value,
                    }))
                  }
                >
                  {TEMPLATE_TYPES.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </FormRow>
              <FormRow label="Vendor" hint="Empty = any vendor">
                <input
                  className={styles.input}
                  list="ncm-vendors"
                  value={templateForm.vendor || ''}
                  onChange={(e) =>
                    setTemplateForm((f) => ({ ...f, vendor: e.target.value }))
                  }
                />
                <datalist id="ncm-vendors">
                  {VENDORS.map((v) => (
                    <option key={v} value={v} />
                  ))}
                </datalist>
              </FormRow>
              <FormRow
                label="Platform"
                hint="e.g. aruba_aoscx, tejas_os, cisco_ios"
              >
                <input
                  className={styles.input}
                  value={templateForm.platform || ''}
                  onChange={(e) =>
                    setTemplateForm((f) => ({ ...f, platform: e.target.value }))
                  }
                />
              </FormRow>
              <FormRow label="Model pattern (regex)" hint="Empty = any model">
                <input
                  className={`${styles.input} ${styles.mono}`}
                  value={templateForm.model_pattern || ''}
                  onChange={(e) =>
                    setTemplateForm((f) => ({
                      ...f,
                      model_pattern: e.target.value,
                    }))
                  }
                />
              </FormRow>
              <FormRow label="Description" full>
                <input
                  className={styles.input}
                  value={templateForm.description || ''}
                  onChange={(e) =>
                    setTemplateForm((f) => ({
                      ...f,
                      description: e.target.value,
                    }))
                  }
                />
              </FormRow>
            </div>
            <div className={styles.formActions}>
              <Button
                variant="secondary"
                onClick={() => setTemplateForm(null)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={saveTemplate}
                disabled={saving}
              >
                {saving ? 'Saving…' : 'Save Template'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleting)}
        title="Deactivate template"
        message={`Deactivate "${deleting?.name}"?`}
        changes={[
          'It is hidden from the active list and cannot be deployed',
          'Its versions, variables and past deployments are kept',
          'Nothing is changed on any device',
        ]}
        confirmLabel="Deactivate"
        danger
        onConfirm={deleteItem}
        onClose={() => setDeleting(null)}
      />
    </NcmPage>
  );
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

const VersionsPanel = ({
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

const EMPTY_VAR = {
  name: '',
  description: '',
  data_type: 'STRING',
  required: true,
  default_value: '',
  secret: false,
  validation_pattern: '',
};

const VariablesPanel = ({
  template,
  variables,
  loading,
  error,
  reload,
  latestVersion,
  latestCheck,
}) => {
  const isAdmin = useNcmAdmin();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const undefinedNames = getUndefinedNames(latestCheck?.errors);
  const openForm = (v) =>
    setForm({
      ...EMPTY_VAR,
      ...v,
      default_value: v.default_value || '',
      validation_pattern: v.validation_pattern || '',
    });

  const save = async () => {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(form.name))
      return toast.error(
        'Variable name must be a valid identifier (letters, digits, _)'
      );
    // validation_pattern is checked server-side with Python `re` (JS RegExp syntax differs)
    setSaving(true);
    const body = {
      template_id: template.id,
      name: form.name,
      description: form.description || null,
      data_type: form.data_type,
      required: form.required,
      secret: form.secret,
      validation_pattern: form.validation_pattern || null,
    };
    // Keep the stored secret default unless the user typed a new one
    if (!(form.id && form.secret && form.default_value === REDACTED))
      body.default_value = form.default_value || null;
    try {
      if (form.id)
        await updateTemplateVariableApi({ variable_id: form.id, ...body });
      else await createTemplateVariableApi(body);
      toast.success(`Variable "${form.name}" saved`);
      setForm(null);
      reload();
    } catch (e) {
      toast.error(errorMessage(e, 'Saving the variable failed'));
    } finally {
      setSaving(false);
    }
  };

  const deleteItem = async () => {
    try {
      await deleteTemplateVariableApi(template.id, deleting.id);
      toast.success('Variable deleted');
      reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setDeleting(null);
    }
  };

  return (
    <>
      <div className={local.tabToolbar}>
        <AdminOnly>
          <Button
            size="sm"
            variant="primary"
            onClick={() => setForm({ ...EMPTY_VAR })}
          >
            <Icon icon="lucide:plus" width={14} /> Variable
          </Button>
        </AdminOnly>
        {undefinedNames.length > 0 && (
          <span className={styles.warn}>
            ⚠ v{latestVersion?.version_number} uses undefined:
            <span className={local.inlineChips}>
              {undefinedNames.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={clsx(styles.chip, styles.chipWarn)}
                  title={`Define "${n}"`}
                  disabled={!isAdmin}
                  onClick={() => setForm({ ...EMPTY_VAR, name: n })}
                >
                  + {n}
                </button>
              ))}
            </span>
          </span>
        )}
      </div>
      {error && (
        <span className={styles.bad}>
          {errorMessage(error, 'Could not load variables')}
        </span>
      )}
      <DataTable
        height="sm"
        className={styles.fillTable}
        columns={[
          { key: 'name', label: 'Variable' },
          { key: 'data_type', label: 'Type' },
          { key: 'required', label: 'Required' },
          { key: 'default_value', label: 'Default' },
          {
            key: 'used',
            label: latestVersion
              ? `In v${latestVersion.version_number}`
              : 'Used',
          },
          { key: 'actions', label: '', align: 'right' },
        ]}
        data={variables}
        isLoading={loading && !variables.length}
        keyExtractor={(v) => v.id}
        emptyTitle="No variables"
        emptyMessage="A variable is a value the template uses (e.g. vlan_id)."
        onRowClick={isAdmin ? openForm : undefined}
        renderCell={(v, c) => {
          if (c.key === 'name')
            return (
              <div style={{ minWidth: 0 }}>
                <code className={clsx(styles.mono, styles.cellMain)}>
                  {v.name}
                </code>
                {v.description && (
                  <div
                    className={clsx(styles.cellSub, styles.ellipsis)}
                    style={{ maxWidth: 320 }}
                    title={v.description}
                  >
                    {v.description}
                  </div>
                )}
              </div>
            );
          if (c.key === 'data_type') {
            const t = TYPE_INFO[v.data_type];
            return (
              <span
                className={local.typeCell}
                title={`${v.data_type}${t ? ` · e.g. ${t.example}` : ''}${v.validation_pattern ? `\nMust match: ${v.validation_pattern}` : ''}`}
              >
                <Icon icon={t?.icon || 'lucide:type'} width={14} />
                {getTypeLabel(v.data_type)}
                {v.validation_pattern && (
                  <span className={clsx(styles.pill, styles.mono)}>regex</span>
                )}
              </span>
            );
          }
          if (c.key === 'required')
            return (
              <span className={local.typeCell}>
                {v.required ? (
                  'Required'
                ) : (
                  <span className={styles.muted}>Optional</span>
                )}
                {v.secret && <Badge variant="warning">secret</Badge>}
              </span>
            );
          if (c.key === 'default_value')
            return v.default_value == null || v.default_value === '' ? (
              <span className={styles.muted}>—</span>
            ) : (
              <span
                className={clsx(styles.mono, styles.ellipsis)}
                style={{ maxWidth: 200, display: 'inline-block' }}
                title={v.secret ? 'Stored (hidden)' : v.default_value}
              >
                {v.secret ? '••••••' : v.default_value}
              </span>
            );
          if (c.key === 'used') {
            if (!latestVersion) return <span className={styles.muted}>—</span>;
            return isVariableUsed(latestVersion.template_content, v.name) ? (
              <span
                className={styles.ok}
                title="Referenced in the latest version"
              >
                ✓ used
              </span>
            ) : (
              <span
                className={styles.muted}
                title={`Not referenced in v${latestVersion.version_number}`}
              >
                unused
              </span>
            );
          }
          return (
            <AdminOnly>
              <div className={styles.rowActions}>
                <IconButton
                  icon="lucide:pencil"
                  title="Edit"
                  onClick={() => openForm(v)}
                />
                <IconButton
                  icon="lucide:trash-2"
                  title="Delete"
                  danger
                  onClick={() => setDeleting(v)}
                />
              </div>
            </AdminOnly>
          );
        }}
      />
      <Modal
        isOpen={Boolean(form)}
        onClose={() => !saving && setForm(null)}
        title={form?.id ? `Edit variable ${form.name}` : 'New Variable'}
      >
        {form && (
          <div className={styles.form}>
            <div className={styles.formGrid}>
              <FormRow
                label="Name"
                required
                hint="Used as {{ name }} in the template"
              >
                <input
                  className={`${styles.input} ${styles.mono}`}
                  value={form.name}
                  autoFocus={!form.id}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                  placeholder="ntp_server"
                />
              </FormRow>
              <FormRow
                label="Type"
                hint={`Values are checked on render${TYPE_INFO[form.data_type] ? ` · e.g. ${TYPE_INFO[form.data_type].example}` : ''}`}
              >
                <select
                  className={styles.nativeSelect}
                  value={form.data_type}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, data_type: e.target.value }))
                  }
                >
                  {DATA_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label} ({t.value})
                    </option>
                  ))}
                </select>
              </FormRow>
              <FormRow
                label="Default value"
                hint={
                  form.secret && form.id
                    ? `Leave as ${REDACTED} to keep the stored value`
                    : 'Used when no value is given'
                }
              >
                <input
                  className={styles.input}
                  type={form.secret ? 'password' : 'text'}
                  value={form.default_value}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, default_value: e.target.value }))
                  }
                />
              </FormRow>
              <FormRow
                label="Validation pattern (regex)"
                hint="Optional; the whole value must match"
              >
                <input
                  className={`${styles.input} ${styles.mono}`}
                  value={form.validation_pattern}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      validation_pattern: e.target.value,
                    }))
                  }
                />
              </FormRow>
              <FormRow label="Description" full>
                <input
                  className={styles.input}
                  value={form.description || ''}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, description: e.target.value }))
                  }
                />
              </FormRow>
              <label className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  checked={form.required}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, required: e.target.checked }))
                  }
                />{' '}
                Required
              </label>
              <label
                className={styles.checkboxRow}
                title="Masked in API output and logs"
              >
                <input
                  type="checkbox"
                  checked={form.secret}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, secret: e.target.checked }))
                  }
                />{' '}
                Secret (masked)
              </label>
            </div>
            <div className={styles.formActions}>
              <Button
                variant="secondary"
                onClick={() => setForm(null)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button variant="primary" onClick={save} disabled={saving}>
                {saving ? 'Saving…' : 'Save Variable'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
      <ConfirmDialog
        isOpen={Boolean(deleting)}
        title="Delete variable"
        message={`Delete variable "${deleting?.name}"?`}
        changes={[
          'An administrator can restore it in Settings > Recycle Bin',
          'Versions that use it become invalid (they cannot be promoted or deployed)',
        ]}
        confirmLabel="Delete"
        danger
        onConfirm={deleteItem}
        onClose={() => setDeleting(null)}
      />
    </>
  );
};

/** Variable inputs for a template, prefilled with defaults. Shared with the deployment screen. */
export const VariableInputs = ({ variables, values, onChange, className }) =>
  variables.length ? (
    <div className={clsx(styles.formGrid, className)}>
      {variables.map((v) => (
        <FormRow
          key={v.id}
          label={`${v.name} · ${getTypeLabel(v.data_type).toLowerCase()}`}
          required={v.required}
          hint={v.description}
        >
          {v.data_type === 'BOOLEAN' ? (
            <select
              className={styles.nativeSelect}
              value={values[v.name] ?? ''}
              onChange={(e) =>
                onChange({ ...values, [v.name]: e.target.value })
              }
            >
              <option value="">
                {v.default_value != null && v.default_value !== ''
                  ? `— (default ${v.secret ? 'stored' : v.default_value})`
                  : '—'}
              </option>
              <option value="true">true</option>
              <option value="false">false</option>
            </select>
          ) : (
            <input
              className={styles.input}
              type={v.secret ? 'password' : 'text'}
              value={values[v.name] ?? ''}
              placeholder={
                v.secret && v.default_value
                  ? '(stored default)'
                  : v.default_value ||
                    (TYPE_INFO[v.data_type] && v.data_type !== 'STRING'
                      ? `e.g. ${TYPE_INFO[v.data_type].example}`
                      : '')
              }
              onChange={(e) =>
                onChange({ ...values, [v.name]: e.target.value })
              }
            />
          )}
        </FormRow>
      ))}
    </div>
  ) : (
    <span className={styles.muted}>This template has no variables.</span>
  );

// Empty values are dropped so the backend applies variable defaults
export const removeEmptyValues = (values) =>
  Object.fromEntries(
    Object.entries(values).filter(([, v]) => v !== '' && v !== undefined)
  );

const TestPanel = ({
  template,
  variables,
  versions,
  versionId, // '' = ACTIVE version (what deployments use)
  setVersionId,
  onTested,
}) => {
  const [values, setValues] = useState({});
  const [deviceId, setDeviceId] = useState(null);
  const [result, setResult] = useState(null);
  const [problems, setProblems] = useState(null);
  const [view, setView] = useState('rendered'); // 'rendered' | 'diff'
  const [busy, setBusy] = useState(false);
  // A result belongs to the version, device and values it was rendered with
  const requestNumber = useRef(0);
  useEffect(() => {
    requestNumber.current += 1;
    setResult(null);
    setProblems(null);
    setBusy(false);
  }, [versionId, deviceId, values]);
  const activeVersion = versions.find((v) => v.status === 'ACTIVE');
  const missing = variables.filter(
    (v) =>
      v.required &&
      (v.default_value == null || v.default_value === '') &&
      !String(values[v.name] ?? '').trim()
  );

  const run = async () => {
    const id = ++requestNumber.current;
    setBusy(true);
    setResult(null);
    setProblems(null);
    try {
      const res = await previewTemplateApi({
        template_id: template.id,
        variables: removeEmptyValues(values),
        device_id: deviceId || undefined,
        version_id: versionId ? Number(versionId) : undefined,
      });
      if (id !== requestNumber.current) return;
      setResult(res);
      setView(res.diff?.unified_diff !== undefined ? 'diff' : 'rendered');
      onTested(res.template_version_id);
    } catch (e) {
      if (id !== requestNumber.current) return;
      const validationErrors = e?.detail?.validation_errors;
      setProblems(validationErrors?.length ? validationErrors : [errorMessage(e, 'Rendering failed')]);
    } finally {
      if (id === requestNumber.current) setBusy(false);
    }
  };

  const renderedVersion = result
    ? versions.find((v) => v.id === result.template_version_id)
    : null;
  const hasDiff = result?.diff?.unified_diff !== undefined;

  return (
    <div className={styles.fillScroll}>
      <div className={local.testGrid}>
        <div className={local.testInputs}>
          <FormRow label="Version" hint="Test a draft before promoting it">
            <select
              className={styles.nativeSelect}
              value={versionId}
              onChange={(e) => setVersionId(e.target.value)}
            >
              <option value="">
                {activeVersion
                  ? `Active (v${activeVersion.version_number})`
                  : versions.length
                    ? `No active version: latest (v${versions[0].version_number})`
                    : 'No version yet'}
              </option>
              {versions
                .filter((v) => v.status !== 'ACTIVE')
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.version_number} ({v.status.toLowerCase()})
                  </option>
                ))}
            </select>
          </FormRow>
          <FormRow
            label="Compare with device (optional)"
            hint={
              template.template_type === 'FULL'
                ? 'Diff against its latest backup; lines marked − stay on the device'
                : 'Checks compatibility; partial templates show no diff'
            }
          >
            <DevicePicker
              value={deviceId}
              onChange={setDeviceId}
              activeOnly
              placeholder="No device"
            />
          </FormRow>
          <VariableInputs
            variables={variables}
            values={values}
            onChange={setValues}
            className={local.oneCol}
          />
          <div>
            <Button
              variant="primary"
              onClick={run}
              disabled={busy || !versions.length}
              title={
                !versions.length
                  ? 'Write a version first'
                  : missing.length
                    ? `Required without default: ${missing.map((v) => v.name).join(', ')}`
                    : 'Render (nothing is pushed to the device)'
              }
            >
              <Icon icon="lucide:play" width={14} />{' '}
              {busy ? 'Rendering…' : 'Render preview'}
            </Button>
            {missing.length > 0 && (
              <div className={styles.cellSub} style={{ marginTop: 6 }}>
                Needs: {missing.map((v) => v.name).join(', ')}
              </div>
            )}
          </div>
        </div>

        <div className={local.output}>
          {problems && (
            <div className={styles.notice}>
              <strong className={styles.bad}>✕ Could not render</strong>
              <ul className={local.problemList}>
                {problems.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          {!result && !problems && (
            <div className={local.outputEmpty}>
              {versions.length
                ? 'Fill in values and click Render preview: the rendered configuration (and the diff against the device) appears here.'
                : 'Write and save a version first (Versions tab).'}
            </div>
          )}
          {result && (
            <>
              <div className={local.outputHead}>
                <span className={styles.ok}>
                  ✓ Rendered
                  {renderedVersion ? ` v${renderedVersion.version_number}` : ''}
                </span>
                {hasDiff && (
                  <div className={styles.segmented}>
                    <button
                      type="button"
                      className={clsx(
                        styles.segment,
                        view === 'rendered' && styles.segmentActive
                      )}
                      onClick={() => setView('rendered')}
                    >
                      Rendered
                    </button>
                    <button
                      type="button"
                      className={clsx(
                        styles.segment,
                        view === 'diff' && styles.segmentActive
                      )}
                      onClick={() => setView('diff')}
                      title="Device's latest backup → rendered template"
                    >
                      Diff vs device{' '}
                      <span className={styles.ok}>
                        +{result.diff.lines_added}
                      </span>{' '}
                      <span className={styles.bad}>
                        −{result.diff.lines_removed}
                      </span>
                    </button>
                  </div>
                )}
                {result.diff?.info && (
                  <span className={styles.muted} title={result.diff.info}>
                    {result.diff.info}
                  </span>
                )}
              </div>
              {hasDiff && view === 'diff' ? (
                <DiffView
                  diff={result.diff.unified_diff}
                  emptyText="The device's latest backup already matches the rendered configuration."
                />
              ) : (
                <CodeView text={result.rendered_configuration} />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Templates;
