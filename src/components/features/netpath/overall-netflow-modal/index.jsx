import React, { useEffect, useMemo, useRef, useState } from 'react';
import cytoscape from 'cytoscape';
import { Icon } from '@iconify/react';
import { getOverallNetFlow } from '@/networking/network-monitoring/network-monitoring-apis';
import { deviceIcon, uniqueSorted } from '../helpers';
import styles from './styles.module.css';

// More cables, bigger device: the main switches stand out
const nodeSize = (node) => Math.min(64 + 8 * node.connectedEdges().length, 170);

/** Map of every discovered cable. path: IPs of the path shown on the page, highlighted here. */
export const OverallNetFlowModal = ({ onClose, types, devices, path }) => {
  const [deviceType, setDeviceType] = useState('');
  const [deviceGroup, setDeviceGroup] = useState('');
  const [counts, setCounts] = useState(null);
  const [failed, setFailed] = useState(false);
  const pathKey = path.join(',');
  const groups = useMemo(
    () => uniqueSorted(devices.filter((d) => !deviceType || d.device_type === deviceType).map((d) => d.device_group)),
    [devices, deviceType]
  );
  const wrapperRef = useRef(null);
  const containerRef = useRef(null);
  const cyRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [layoutType, setLayoutType] = useState('cose');

  useEffect(() => {
    let cy;
    let cancelled = false;
    const fetchAndRender = async () => {
      try {
        setLoading(true);
        setFailed(false);
        const params = {};
        if (deviceType) params.device_type = deviceType;
        if (deviceGroup) params.device_group = deviceGroup;
        const data = await getOverallNetFlow(params);
        if (cancelled) return;
        const byType = {};
        (data.nodes || []).forEach((n) => {
          const type = n.device_type || 'Other';
          byType[type] = (byType[type] || 0) + 1;
        });
        setCounts({ devices: data.total_devices, cables: data.total_links, byType: Object.entries(byType).sort() });

        // Map nodes to cytoscape format
        const cyNodes = (data.nodes || []).map(n => ({
          data: {
            id: n.id,
            label: n.name,
            ip: n.ip_address,
            status: n.status,
            icon: deviceIcon(n.device_type, n.status)
          }
        }));

        // Map edges
        const cyEdges = (data.links || []).map(l => ({
          data: {
            id: l.id,
            source: l.source,
            target: l.target,
            status: l.status
          }
        }));

        if (containerRef.current) {
          cy = cytoscape({
            container: containerRef.current,
            elements: [...cyNodes, ...cyEdges],
            style: [
              {
                selector: 'node',
                style: {
                  'width': nodeSize,
                  'height': nodeSize,
                  'background-image': 'data(icon)',
                  'background-width': '58%',
                  'background-height': '58%',
                  'background-color': '#1e293b',
                  'border-width': 3,
                  'border-color': (ele) => ele.data('status') === 'UP' ? '#4ade80' : ele.data('status') === 'DOWN' ? '#f87171' : '#94a3b8',
                  'label': 'data(label)',
                  'color': '#fff',
                  'font-size': '14px',
                  'font-weight': 'bold',
                  'text-valign': 'bottom',
                  'text-margin-y': 12,
                  'text-background-color': '#0f172a',
                  'text-background-opacity': 0.85,
                  'text-background-padding': '6px',
                  'text-background-shape': 'roundrectangle',
                  'content': (ele) => ele.data('label') + '\n' + ele.data('ip'),
                  'text-wrap': 'wrap'
                }
              },
              {
                selector: 'edge',
                style: {
                  'width': 4,
                  'line-color': (ele) => (ele.data('status') === 'down' ? 'rgba(239, 68, 68, 0.6)' : 'rgba(34, 211, 238, 0.6)'),
                  'curve-style': 'bezier'
                }
              },
              {
                selector: 'node.onPath',
                style: { 'border-width': 8, 'background-color': '#0e7490' }
              },
              {
                selector: 'edge.onPath',
                style: { 'width': 12, 'line-color': '#22d3ee' }
              }
            ],
            layout: {
              name: 'cose',
              padding: 40,
              nodeRepulsion: 8000,
              idealEdgeLength: 100,
              animate: true,
              animationDuration: 800,
              fit: true
            },
            minZoom: 0.05,
            maxZoom: 5,
            wheelSensitivity: 0.15
          });

          const byIp = new Map(cy.nodes().map((n) => [n.data('ip'), n]));
          pathKey.split(',').forEach((ip, i, ips) => {
            const node = byIp.get(ip);
            if (!node) return;
            node.addClass('onPath');
            const next = byIp.get(ips[i + 1]);
            if (next) node.edgesWith(next).addClass('onPath');
          });

          cy.on('tap', 'node', (evt) => {
            const node = evt.target;
            const hood = node.closedNeighborhood();
            cy.elements().style('opacity', 0.15);
            hood.style('opacity', 1);
          });

          cy.on('tap', 'edge', (evt) => {
            const edge = evt.target;
            cy.elements().style('opacity', 0.15);
            edge.style('opacity', 1);
            edge.connectedNodes().style('opacity', 1);
          });

          cy.on('tap', (evt) => {
            if (evt.target === cy) {
              cy.elements().style('opacity', 1);
            }
          });

          cyRef.current = cy;
          setLoading(false);

          setTimeout(() => {
            if (cy && !cy.destroyed()) {
              cy.fit(undefined, 80);
              cy.center();
            }
          }, 1300);
        }
      } catch (err) {
        console.error("Failed to fetch overall netflow", err);
        if (!cancelled) {
          setFailed(true);
          setLoading(false);
        }
      }
    };

    fetchAndRender();

    return () => {
      cancelled = true;
      if (cy && !cy.destroyed()) cy.destroy();
    };
}, [deviceType, deviceGroup, pathKey]);

const handleZoomIn = () => cyRef.current && cyRef.current.zoom(cyRef.current.zoom() * 1.5);
const handleZoomOut = () => cyRef.current && cyRef.current.zoom(cyRef.current.zoom() / 1.5);
const handleReset = () => cyRef.current && cyRef.current.fit(undefined, 80);

const handleLayoutChange = (nextLayout) => {
  setLayoutType(nextLayout);
  const cy = cyRef.current;
  if (!cy || cy.destroyed()) return;
  const opts =
    nextLayout === 'breadthfirst'
      ? { name: 'breadthfirst', directed: true, padding: 40, spacingFactor: 1.35, animate: true, fit: true }
      : nextLayout === 'cose'
        ? { name: 'cose', padding: 40, nodeRepulsion: 8000, idealEdgeLength: 100, animate: true, fit: true }
        : { name: 'concentric', padding: 50, minNodeSpacing: 60, animate: true, fit: true };
  cy.layout(opts).run();
};

const toggleFullscreen = async () => {
  try {
    if (!document.fullscreenElement) {
      if (wrapperRef.current.requestFullscreen) {
        await wrapperRef.current.requestFullscreen();
      }
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        await document.exitFullscreen();
      }
      setIsFullscreen(false);
    }
  } catch (err) {
    console.error("Error toggling fullscreen", err);
  }
};

useEffect(() => {
  const handleFullscreenChange = () => {
    setIsFullscreen(!!document.fullscreenElement);
    // Re-fit cytoscape slightly after transition
    setTimeout(() => cyRef.current?.fit(undefined, 80), 200);
  };
  document.addEventListener('fullscreenchange', handleFullscreenChange);
  return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
}, []);

useEffect(() => {
  const closeOnEscape = (e) => {
    if (e.key === 'Escape' && !document.fullscreenElement) onClose();
  };
  document.addEventListener('keydown', closeOnEscape);
  return () => document.removeEventListener('keydown', closeOnEscape);
}, [onClose]);

return (
  <div className={styles.modalOverlay} ref={wrapperRef}>
    {/* Absolute Branding Overlay */}
    <div className={styles.brandOverlay}>
      <div className={styles.brandIcon}>
        <Icon icon="mdi:sitemap" width={28} />
      </div>
      <div className={styles.brandText}>
        <h2>Network map</h2>
        <p>{counts ? `${counts.devices} devices, ${counts.cables} cables` : ''}</p>
      </div>
    </div>

    {/* Floating Action Controls */}
    <div className={styles.overlayControls}>
      <select
        className={styles.select}
        value={deviceType}
        aria-label="Device type"
        onChange={(e) => {
          setDeviceType(e.target.value);
          setDeviceGroup('');
        }}
      >
        <option value="">All types</option>
        {types.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
      <select className={styles.select} value={deviceGroup} aria-label="Device group" onChange={(e) => setDeviceGroup(e.target.value)}>
        <option value="">All groups</option>
        {groups.map((g) => (
          <option key={g}>{g}</option>
        ))}
      </select>
      <select className={styles.select} value={layoutType} aria-label="Layout" onChange={(e) => handleLayoutChange(e.target.value)}>
        <option value="breadthfirst">Hierarchical</option>
        <option value="cose">Force-Directed</option>
        <option value="concentric">Circular</option>
      </select>
      <button className={styles.controlBtn} onClick={handleZoomIn} title="Zoom In">
        <Icon icon="mdi:magnify-plus-outline" width={24} />
      </button>
      <button className={styles.controlBtn} onClick={handleZoomOut} title="Zoom Out">
        <Icon icon="mdi:magnify-minus-outline" width={24} />
      </button>
      <button className={styles.controlBtn} onClick={handleReset} title="Reset View">
        <Icon icon="mdi:image-filter-center-focus" width={24} />
      </button>
      <button className={styles.controlBtn} onClick={toggleFullscreen} title="Toggle Fullscreen (F11)">
        <Icon icon={isFullscreen ? "mdi:fullscreen-exit" : "mdi:fullscreen"} width={24} />
      </button>

      <button className={`${styles.controlBtn} ${styles.closeBtn}`} onClick={onClose} title="Close (Esc)">
        <Icon icon="mdi:close" width={24} />
      </button>
    </div>

    {counts?.byType.length > 0 && (
      <div className={styles.legend}>
        {counts.byType.map(([type, count]) => (
          <span key={type}>
            <img src={deviceIcon(type)} alt="" width={18} height={18} /> {type} ({count})
          </span>
        ))}
        <span>
          <i style={{ background: '#4ade80' }} /> Up
        </span>
        <span>
          <i style={{ background: '#f87171' }} /> Down
        </span>
        <span>Bigger = more cables</span>
      </div>
    )}

    <div className={styles.cyContainer}>
      {loading && (
        <div className={styles.loader}>
          <Icon icon="svg-spinners:pulse-rings-multiple" width={60} />
          <div>Loading the map…</div>
        </div>
      )}
      {failed && <div className={styles.loader}>The map could not be loaded.</div>}
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
    </div>
  </div>
);
};
