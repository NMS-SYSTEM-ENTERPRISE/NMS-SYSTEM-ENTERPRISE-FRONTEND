'use client';

import { Button } from '@/components/ui/button';
import { previewTemplateApi } from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import {
  CodeView,
  DevicePicker,
  DiffView,
  FormRow,
} from '@/screens/ncm/shared/components';
import { errorMessage } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import local from './templates.module.css';
import {
  VariableInputs,
  removeEmptyValues,
} from '@/screens/ncm/shared/variable-inputs';

export const TestPanel = ({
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
