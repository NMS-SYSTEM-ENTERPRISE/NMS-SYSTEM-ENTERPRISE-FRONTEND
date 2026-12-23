'use client';
import { OverallNetFlowModal } from '@/components/features/netpath/overall-netflow-modal';
import sharedStyles from '@/components/features/netpath/shared/styles.module.css';
import { Button } from '@/components/ui/button';
import { NoDataFound } from '@/components/ui/no-data-found';
import { analyzeNetPath, getNetPathDevices } from '@/networking/network-monitoring/network-monitoring-apis';
import { Icon } from '@iconify/react';
import { useCallback, useEffect, useMemo, useState } from 'react';

export const NetPathContent = () => {
  const [devices, setDevices] = useState([]);
  const [deviceTypeFilter, setDeviceTypeFilter] = useState('');
  const [deviceGroupFilter, setDeviceGroupFilter] = useState('');
  const [sourceIp, setSourceIp] = useState('');
  const [targetIp, setTargetIp] = useState('');
  const [showOverallFlow, setShowOverallFlow] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [loadingDevices, setLoadingDevices] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    let mounted = true;
    const loadDevices = async () => {
      try {
        setLoadingDevices(true);
        const res = await getNetPathDevices();
        const list = res?.devices || [];
        const normalized = Array.isArray(list)
          ? list
              .filter((d) => d?.ip_address)
              .map((d) => ({
                ip: d.ip_address,
                name: d.name || d.ip_address,
                type: d.device_type || 'Device',
                group: d.device_group || '',
                status: d.status || 'UNKNOWN',
              }))
              .sort((a, b) => a.name.localeCompare(b.name))
          : [];
        if (mounted) {
          setDevices(normalized);
          if (normalized.length > 0 && !sourceIp) {
            const preferred =
              normalized.find((d) => (d.group || '').toLowerCase().includes('core')) ||
              normalized.find((d) => (d.type || '').toLowerCase() === 'switch') ||
              normalized[0];
            setSourceIp(preferred.ip);
          }
        }
      } catch (err) {
        if (mounted) setError('Failed to load monitored devices.');
      } finally {
        if (mounted) setLoadingDevices(false);
      }
    };
    loadDevices();
    return () => {
      mounted = false;
    };
  }, []);

  const runAnalysis = useCallback(
    async (src = sourceIp, dst = targetIp) => {
      if (!src) return;
      try {
        setAnalyzing(true);
        setError('');
        setPage(1);
        const res = await analyzeNetPath(src, dst || undefined);
        setAnalysis(res);
      } catch (err) {
        setError('Failed to analyze network path.');
        setAnalysis(null);
      } finally {
        setAnalyzing(false);
      }
    },
    [sourceIp, targetIp]
  );

  useEffect(() => {
    if (sourceIp) {
      runAnalysis(sourceIp, targetIp);
    }
  }, [sourceIp, targetIp]);

  const deviceTypes = useMemo(
    () => Array.from(new Set(devices.map((d) => d.type).filter(Boolean))).sort(),
    [devices]
  );
  const deviceGroups = useMemo(
    () =>
      Array.from(
        new Set(
          devices
            .filter((d) => !deviceTypeFilter || d.type === deviceTypeFilter)
            .map((d) => d.group)
            .filter(Boolean)
        )
      ).sort(),
    [devices, deviceTypeFilter]
  );
  const deviceOptions = useMemo(
    () =>
      devices.filter((d) => {
        if (deviceTypeFilter && d.type !== deviceTypeFilter) return false;
        if (deviceGroupFilter && d.group !== deviceGroupFilter) return false;
        return true;
      }),
    [devices, deviceTypeFilter, deviceGroupFilter]
  );

  return (
    <div className={sharedStyles.container} style={{ flexDirection: 'column', padding: '20px', gap: '16px' }}>
      {/* Header & Controls */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          gap: '12px',
          padding: '16px',
          borderRadius: '10px',
          background: 'rgba(15, 23, 42, 0.7)',
          border: '1px solid rgba(148, 163, 184, 0.15)',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '160px' }}>
          <label style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase' }}>
            Device Type
          </label>
          <select
            value={deviceTypeFilter}
            onChange={(e) => {
              const nextType = e.target.value;
              setDeviceTypeFilter(nextType);
              setDeviceGroupFilter('');
              const firstMatch = devices.find((d) => !nextType || d.type === nextType);
              if (firstMatch) setSourceIp(firstMatch.ip);
            }}
            disabled={loadingDevices}
            style={{
              height: '38px',
              padding: '0 10px',
              borderRadius: '6px',
              background: '#0f172a',
              color: '#f1f5f9',
              border: '1px solid rgba(148, 163, 184, 0.25)',
            }}
          >
            <option value="">All Types</option>
            {deviceTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '180px' }}>
          <label style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase' }}>
            Device Group
          </label>
          <select
            value={deviceGroupFilter}
            onChange={(e) => {
              const nextGroup = e.target.value;
              setDeviceGroupFilter(nextGroup);
              const firstMatch = devices.find(
                (d) =>
                  (!deviceTypeFilter || d.type === deviceTypeFilter) &&
                  (!nextGroup || d.group === nextGroup)
              );
              if (firstMatch) setSourceIp(firstMatch.ip);
            }}
            disabled={loadingDevices}
            style={{
              height: '38px',
              padding: '0 10px',
              borderRadius: '6px',
              background: '#0f172a',
              color: '#f1f5f9',
              border: '1px solid rgba(148, 163, 184, 0.25)',
            }}
          >
            <option value="">All Groups</option>
            {deviceGroups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '240px', flex: 1 }}>
          <label style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase' }}>
            Source Device
          </label>
          <select
            value={sourceIp}
            onChange={(e) => setSourceIp(e.target.value)}
            disabled={loadingDevices}
            style={{
              height: '38px',
              padding: '0 10px',
              borderRadius: '6px',
              background: '#0f172a',
              color: '#f1f5f9',
              border: '1px solid rgba(148, 163, 184, 0.25)',
            }}
          >
            {deviceOptions.map((d) => (
              <option key={d.ip} value={d.ip}>
                {d.name} ({d.ip})
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '240px', flex: 1 }}>
          <label style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase' }}>
            Destination Device (Optional)
          </label>
          <select
            value={targetIp}
            onChange={(e) => setTargetIp(e.target.value)}
            disabled={loadingDevices}
            style={{
              height: '38px',
              padding: '0 10px',
              borderRadius: '6px',
              background: '#0f172a',
              color: '#f1f5f9',
              border: '1px solid rgba(148, 163, 184, 0.25)',
            }}
          >
            <option value="">All Reachable Devices</option>
            {devices.map((d) => (
              <option key={d.ip} value={d.ip}>
                {d.name} ({d.ip})
              </option>
            ))}
          </select>
        </div>

        <Button
          onClick={() => runAnalysis(sourceIp, targetIp)}
          disabled={!sourceIp || analyzing}
          style={{ height: '38px', padding: '0 16px' }}
        >
          <Icon icon="mdi:routes" width={18} height={18} style={{ marginRight: '6px' }} />
          {analyzing ? 'Analyzing...' : 'Analyze Path'}
        </Button>

        <Button
          variant="outline"
          onClick={() => setShowOverallFlow(true)}
          style={{ height: '38px', padding: '0 16px' }}
        >
          <Icon icon="mdi:graph-outline" width={18} height={18} style={{ marginRight: '6px' }} />
          Overall Path Analysis
        </Button>
      </div>

      {error && (
        <div style={{ padding: '12px 16px', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.12)', color: '#fca5a5' }}>
          {error}
        </div>
      )}

      {/* Results */}
      {!analysis && !analyzing ? (
        <NoDataFound title="Select a source device to analyze network paths" />
      ) : analysis?.target_ip ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            padding: '16px',
            borderRadius: '10px',
            background: 'rgba(15, 23, 42, 0.7)',
            border: '1px solid rgba(148, 163, 184, 0.15)',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px', alignItems: 'center' }}>
              <div>
                <span style={{ fontSize: '11px', color: '#94a3b8', display: 'block' }}>STATUS</span>
                <strong style={{ color: analysis.reachable ? '#22c55e' : '#ef4444' }}>
                  {analysis.reachable ? 'Reachable' : 'Unreachable'}
                </strong>
              </div>
              <div>
                <span style={{ fontSize: '11px', color: '#94a3b8', display: 'block' }}>HOPS</span>
                <strong style={{ color: '#f1f5f9' }}>{analysis.hop_count ?? 0}</strong>
              </div>
              <div>
                <span style={{ fontSize: '11px', color: '#94a3b8', display: 'block' }}>TOTAL LATENCY</span>
                <strong style={{ color: '#38bdf8' }}>
                  {analysis.total_latency_ms != null ? `${analysis.total_latency_ms} ms` : '—'}
                </strong>
              </div>
              <div>
                <span style={{ fontSize: '11px', color: '#94a3b8', display: 'block' }}>PATH TYPE</span>
                <strong style={{ color: '#f1f5f9' }}>{analysis.path_type}</strong>
              </div>
            </div>
            <Button size="sm" variant="outline" onClick={() => setTargetIp('')}>
              <Icon icon="mdi:arrow-left" width={16} height={16} style={{ marginRight: '6px' }} />
              Back to All Reachable
            </Button>
          </div>

          {analysis.hops?.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'nowrap', overflowX: 'auto', alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '24px 12px' }}>
              {analysis.hops.map((hop, idx) => {
                const link = idx > 0 ? analysis.links?.[idx - 1] : null;
                const dt = (hop.device_type || '').toLowerCase();
                const hopIcon = dt.includes('switch')
                  ? 'mdi:switch'
                  : dt.includes('router')
                  ? 'mdi:router-network'
                  : dt.includes('firewall')
                  ? 'mdi:wall-fire'
                  : dt.includes('cctv') || dt.includes('camera')
                  ? 'mdi:cctv'
                  : dt.includes('ups')
                  ? 'mdi:battery-charging'
                  : 'mdi:server';
                return (
                  <div key={hop.ip_address} style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    {link && (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: '130px', padding: '0 6px' }}>
                        <span style={{ fontSize: '11px', color: '#38bdf8', fontFamily: 'monospace' }}>
                          {link.source_port || '?'} → {link.target_port || '?'}
                        </span>
                        <div style={{ width: '100%', height: '2px', background: '#22c55e', margin: '4px 0', position: 'relative' }} />
                        <span style={{ fontSize: '10px', color: '#94a3b8', textTransform: 'uppercase' }}>
                          {link.connection_type || 'LLDP'} • {link.status || 'up'}
                        </span>
                      </div>
                    )}
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        textAlign: 'center',
                        minWidth: '180px',
                        padding: '14px 16px',
                        borderRadius: '10px',
                        background: 'rgba(30, 41, 59, 0.85)',
                        border: '1px solid rgba(56, 189, 248, 0.35)',
                        gap: '4px',
                      }}
                    >
                      <Icon icon={hopIcon} width={26} height={26} style={{ color: '#22c55e' }} />
                      <div style={{ fontSize: '11px', color: '#38bdf8', fontWeight: 600 }}>Hop {hop.hop_number}</div>
                      <div style={{ fontWeight: 600, color: '#f1f5f9', fontSize: '13px' }}>{hop.name}</div>
                      <div style={{ fontSize: '11px', color: '#94a3b8', fontFamily: 'monospace' }}>{hop.ip_address}</div>
                      <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                        {hop.device_type} {hop.device_group ? `• ${hop.device_group}` : ''}
                      </div>
                      <div style={{ fontSize: '11px', color: '#38bdf8', marginTop: '4px' }}>
                        {hop.latency_ms != null ? `${hop.latency_ms} ms` : '—'} • Loss {hop.packet_loss != null ? `${hop.packet_loss}%` : '—'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <NoDataFound title={analysis.message || 'No path found'} />
          )}
        </div>
      ) : (
        <div
          style={{
            padding: '16px',
            borderRadius: '10px',
            background: 'rgba(15, 23, 42, 0.7)',
            border: '1px solid rgba(148, 163, 184, 0.15)',
            overflowX: 'auto',
          }}
        >
          <div style={{ marginBottom: '12px', fontWeight: 600, color: '#f1f5f9' }}>
            Reachable Devices from {sourceIp}: {analysis?.total_reachable ?? 0}
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ textAlign: 'left', color: '#94a3b8', borderBottom: '1px solid rgba(148, 163, 184, 0.15)' }}>
                <th style={{ padding: '8px' }}>Device</th>
                <th style={{ padding: '8px' }}>IP</th>
                <th style={{ padding: '8px' }}>Type / Group</th>
                <th style={{ padding: '8px' }}>Hops</th>
                <th style={{ padding: '8px' }}>Latency</th>
                <th style={{ padding: '8px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {(analysis?.reachable_destinations || [])
                .slice((page - 1) * pageSize, page * pageSize)
                .map((dest) => (
                <tr key={dest.ip_address} style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.08)' }}>
                  <td style={{ padding: '8px', color: '#f1f5f9', fontWeight: 500 }}>{dest.name}</td>
                  <td style={{ padding: '8px', color: '#94a3b8', fontFamily: 'monospace' }}>{dest.ip_address}</td>
                  <td style={{ padding: '8px', color: '#94a3b8' }}>
                    {dest.device_type} {dest.device_group ? `• ${dest.device_group}` : ''}
                  </td>
                  <td style={{ padding: '8px', color: '#f1f5f9' }}>{dest.hop_count}</td>
                  <td style={{ padding: '8px', color: '#38bdf8' }}>
                    {dest.latency_ms != null ? `${dest.latency_ms} ms` : '—'}
                  </td>
                  <td style={{ padding: '8px' }}>
                    <Button size="sm" variant="outline" onClick={() => setTargetIp(dest.ip_address)}>
                      View Path
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {(analysis?.reachable_destinations?.length || 0) > pageSize && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', fontSize: '12px', color: '#94a3b8' }}>
              <span>
                Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, analysis.reachable_destinations.length)} of {analysis.reachable_destinations.length}
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page * pageSize >= analysis.reachable_destinations.length}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {showOverallFlow && (
        <OverallNetFlowModal
          isOpen={showOverallFlow}
          onClose={() => setShowOverallFlow(false)}
          deviceType={deviceTypeFilter}
          deviceGroup={deviceGroupFilter}
        />
      )}
    </div>
  );
};
