import React, { useEffect, useRef, useState } from 'react';
import cytoscape from 'cytoscape';
import { Icon } from '@iconify/react';
import { getOverallNetFlow } from '@/networking/network-monitoring/network-monitoring-apis';
import styles from './styles.module.css';

export const OverallNetFlowModal = ({ onClose, deviceType, deviceGroup }) => {
  const wrapperRef = useRef(null);
  const containerRef = useRef(null);
  const cyRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [layoutType, setLayoutType] = useState('cose');
  const [selectedItem, setSelectedItem] = useState(null);

  useEffect(() => {
    let cy;
    const fetchAndRender = async () => {
      try {
        setLoading(true);
        const params = {};
        if (deviceType) params.device_type = deviceType;
        if (deviceGroup) params.device_group = deviceGroup;
        const data = await getOverallNetFlow(params);

        // Map nodes to cytoscape format
        const cyNodes = (data.nodes || []).map(n => ({
          data: {
            id: n.id,
            label: n.name || n.label || n.ip_address || n.ip || '',
            ip: n.ip_address || n.ip || '',
            status: n.status,
            type: (n.device_type || n.type || 'device').toLowerCase(),
            device_type: n.device_type || 'Device',
            device_group: n.device_group || '',
            latency_ms: n.latency_ms,
            icon: n.icon
          }
        }));

        // Map edges
        const cyEdges = data.links.map(l => ({
          data: {
            id: l.id,
            source: l.source,
            target: l.target,
            latency: l.latency,
            animated: true, // Force animate
            link_type: l.link_type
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
                  'width': 80,
                  'height': 80,
                  'background-color': '#1e293b',
                  'border-width': 3,
                  'border-color': (ele) => ele.data('status') === 'online' ? '#4ade80' : '#f87171',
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
                selector: 'node[type="source"]',
                style: {
                  'shape': 'rectangle',
                  'width': 90,
                  'height': 90,
                  'border-color': '#c084fc',
                  'background-color': 'rgba(192, 132, 252, 0.15)'
                }
              },
              {
                selector: 'node[type="router"]',
                style: {
                  'shape': 'hexagon',
                  'border-color': '#3b82f6'
                }
              },
              {
                selector: 'node[type="switch"]',
                style: {
                  'shape': 'diamond',
                  'border-color': '#10b981'
                }
              },
              {
                selector: 'edge',
                style: {
                  'width': 4,
                  'line-color': (ele) => {
                    if (!ele.data('animated')) return 'rgba(239, 68, 68, 0.6)';
                    const t = ele.data('link_type');
                    if (t === 'core') return 'rgba(192, 132, 252, 0.8)';
                    if (t === 'agg') return 'rgba(59, 130, 246, 0.8)';
                    if (t === 'access') return 'rgba(16, 185, 129, 0.8)';
                    return 'rgba(34, 211, 238, 0.6)';
                  },
                  'curve-style': 'bezier',
                  'target-arrow-shape': 'triangle',
                  'target-arrow-color': (ele) => {
                    if (!ele.data('animated')) return 'rgba(239, 68, 68, 0.6)';
                    const t = ele.data('link_type');
                    if (t === 'core') return 'rgba(192, 132, 252, 0.8)';
                    if (t === 'agg') return 'rgba(59, 130, 246, 0.8)';
                    if (t === 'access') return 'rgba(16, 185, 129, 0.8)';
                    return 'rgba(34, 211, 238, 0.6)';
                  },
                  'line-style': 'solid',
                  'label': (ele) => ele.data('latency') ? `${ele.data('latency')}ms` : '',
                  'font-size': '12px',
                  'font-weight': 'bold',
                  'color': (ele) => {
                    if (!ele.data('animated')) return '#ef4444';
                    const t = ele.data('link_type');
                    if (t === 'core') return '#c084fc';
                    if (t === 'agg') return '#3b82f6';
                    if (t === 'access') return '#10b981';
                    return '#22d3ee';
                  },
                  'text-background-color': '#0b0f19',
                  'text-background-opacity': 1,
                  'text-background-padding': '4px',
                  'edge-text-rotation': 'autorotate'
                }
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

          // Animation for dashed lines
          let offset = 0;
          const animateEdges = () => {
            if (cy && !cy.destroyed()) {
              offset -= 1.0;
              cy.edges().style('line-dash-offset', offset);
              requestAnimationFrame(animateEdges);
            }
          };
          animateEdges();

          cy.on('tap', 'node', (evt) => {
            const node = evt.target;
            const hood = node.closedNeighborhood();
            cy.elements().style('opacity', 0.15);
            hood.style('opacity', 1);
            setSelectedItem({ kind: 'node', data: node.data() });
          });

          cy.on('tap', 'edge', (evt) => {
            const edge = evt.target;
            cy.elements().style('opacity', 0.15);
            edge.style('opacity', 1);
            edge.connectedNodes().style('opacity', 1);
            setSelectedItem({ kind: 'edge', data: edge.data() });
          });

          cy.on('tap', (evt) => {
            if (evt.target === cy) {
              cy.elements().style('opacity', 1);
              setSelectedItem(null);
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
        setLoading(false);
      }
    };

    fetchAndRender();

    return () => {
      if (cy && !cy.destroyed()) cy.destroy();
    };
}, [deviceType, deviceGroup]);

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

return (
  <div className={styles.modalOverlay} ref={wrapperRef}>
    {/* Absolute Branding Overlay */}
    <div className={styles.brandOverlay}>
      <div className={styles.brandIcon}>
        <Icon icon="mdi:sitemap" width={28} />
      </div>
      <div className={styles.brandText}>
        <h2>Integrated Circuit Net Flow</h2>
        <p>Holistic View of All Enterprise Network Paths</p>
      </div>
    </div>

    {/* Floating Action Controls */}
    <div className={styles.overlayControls}>
      <select
        value={layoutType}
        onChange={(e) => handleLayoutChange(e.target.value)}
        style={{
          height: '36px',
          padding: '0 10px',
          borderRadius: '8px',
          background: '#0f172a',
          color: '#f1f5f9',
          border: '1px solid rgba(148, 163, 184, 0.25)',
          fontSize: '12px',
        }}
      >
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

      <button className={`${styles.controlBtn} ${styles.closeBtn}`} onClick={onClose} title="Close Net Flow">
        <Icon icon="mdi:close" width={24} />
      </button>
    </div>

    <div className={styles.cyContainer}>
      {loading && (
        <div className={styles.loader}>
          <Icon icon="svg-spinners:pulse-rings-multiple" width={60} />
          <div>Mapping Circuit Topology...</div>
        </div>
      )}
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
    </div>
  </div>
);
};
