'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  createTemplateApi,
  deleteTemplateApi,
  getTemplateApi,
  listTemplateVariablesApi,
  listTemplateVersionsApi,
  listTemplatesApi,
  updateTemplateApi,
  validateTemplateApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useRouter, useSearchParams } from 'next/navigation';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AdminOnly,
  ConfirmDialog,
  FooterStat,
  FormRow,
  IconButton,
  NcmPage,
  PageTabs,
  SearchBox,
  useLoader,
} from '@/screens/ncm/shared/components';
import { errorMessage } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import local from './templates.module.css';
import { VersionsPanel } from './versions-panel';
import { VariablesPanel, getUndefinedNames } from './variables-panel';
import { TestPanel } from './test-panel';

const TEMPLATE_TYPES = [
  { value: 'FULL', label: 'Full configuration' },
  { value: 'PARTIAL', label: 'Partial (commands appended)' },
  { value: 'SNIPPET', label: 'Snippet' },
];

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

export default Templates;
