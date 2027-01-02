import { useEffect, useState, useRef } from 'react';
import { Icon } from '@iconify/react';
import { getOverallFlowAnalysis } from '@/networking/network-monitoring/network-monitoring-apis';
import styles from './styles.module.css';
import cytoscape from 'cytoscape';
import { useFlow, useFlowData } from '@/hooks/flow';
import {
  DESTINATION_COLOR, SERVICE_COLOR, SOURCE_COLOR, getMapLabel, formatBytes, formatNumber, formatPercent, getNodePicture, SERVICE_PICTURE,
} from '@/utils/flow/formatters';
import { NoDataFound } from '@/components/ui/no-data-found';

export const OverallFlowAnalysis = () => {
  const { data, error, isLoading } = useFlowData(getOverallFlowAnalysis);
  const isEmpty = !isLoading && !data?.services.length;
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef(null);
  const cyRef = useRef(null);
  const animationRef = useRef(null);
  const viewRef = useRef(null); // zoom and position set by the user: kept when new data arrives
  const { selectedEventSource, selectedInterface, periodText, timeParams } = useFlow();

  useEffect(() => { viewRef.current = null; }, [selectedEventSource, selectedInterface, timeParams]);

  useEffect(() => {
    if (!data?.services.length) return undefined;
    renderCytoscape(data);
    const observer = new ResizeObserver(() => {
      cyRef.current?.resize();
      if (!viewRef.current) cyRef.current?.fit(null, 30);
    });
    observer.observe(containerRef.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(animationRef.current);
      cyRef.current?.destroy();
      cyRef.current = null;
    };
  }, [data]);

  useEffect(() => {
    const handleFullscreenChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const renderCytoscape = (data) => {
    const elements = [];
    
    const width = containerRef.current.clientWidth || 1000;
    const height = containerRef.current.clientHeight || 600;
    
    const xSrc = 150;
    const xSvc = width / 2;
    const xDst = width - 150;

    // Background nodes for Column Labels
    elements.push({
      group: 'nodes',
      data: { id: 'label_src', label: 'SOURCES', shape: 'rectangle', width: 0, height: 0, isLabel: true },
      position: { x: xSrc, y: 40 },
      locked: true
    });
    elements.push({
      group: 'nodes',
      data: { id: 'label_svc', label: 'SERVICES', shape: 'rectangle', width: 0, height: 0, isLabel: true },
      position: { x: xSvc, y: 40 },
      locked: true
    });
    elements.push({
      group: 'nodes',
      data: { id: 'label_dst', label: 'DESTINATIONS', shape: 'rectangle', width: 0, height: 0, isLabel: true },
      position: { x: xDst, y: 40 },
      locked: true
    });

    // Rows as far apart as the screen allows; the services spread over the same height
    const startY = 95;
    const rows = Math.max(data.sources.length, data.destinations.length, data.services.length * 1.7);
    const availableHeight = Math.max(rows * 56, height - startY - 60);
    const rowY = (i, count) => startY + (availableHeight * (i + 0.5)) / count;

    // Sources
    data.sources.forEach((s, i) => {
      const y = rowY(i, data.sources.length);
      elements.push({
        group: 'nodes',
        data: {
          id: `s_${i}`,
          side: 'left',
          label: `${getMapLabel(s.ip, s.name)}\n${formatBytes(s.bytes)}`,
          color: SOURCE_COLOR,
          iconUrl: getNodePicture(s.type, SOURCE_COLOR),
          shape: 'round-rectangle',
          width: 36,
          height: 36
        },
        position: { x: xSrc, y }
      });
    });

    // Services
    data.services.forEach((svc, i) => {
      const y = rowY(i, data.services.length);
      elements.push({
        group: 'nodes',
        data: {
          id: `svc_${i}`,
          label: `${svc.name}\n${formatBytes(svc.bytes)}\n${formatNumber(svc.conversations)} conversations`,
          color: SERVICE_COLOR,
          iconUrl: SERVICE_PICTURE,
          shape: 'hexagon',
          width: 36,
          height: 36
        },
        position: { x: xSvc, y }
      });
    });

    // Destinations
    data.destinations.forEach((d, i) => {
      const y = rowY(i, data.destinations.length);
      elements.push({
        group: 'nodes',
        data: {
          id: `d_${i}`,
          side: 'right',
          label: `${getMapLabel(d.ip, d.name)}\n${formatBytes(d.bytes)}`,
          color: DESTINATION_COLOR,
          iconUrl: getNodePicture(d.type, DESTINATION_COLOR),
          shape: 'ellipse',
          width: 36,
          height: 36
        },
        position: { x: xDst, y }
      });
    });

    // Only between those that exchange traffic
    const addEdges = (links, from, to, color) => links.forEach(([i, j]) => elements.push({
      group: 'edges',
      data: { id: `e_${from}${i}_${to}${j}`, source: `${from}_${i}`, target: `${to}_${j}`, color },
    }));
    addEdges(data.sourceLinks, 's', 'svc', SOURCE_COLOR);
    addEdges(data.destinationLinks, 'svc', 'd', DESTINATION_COLOR);

    cyRef.current = cytoscape({
      container: containerRef.current,
      elements: elements,
      layout: { name: 'preset' },
      style: [
        {
          selector: 'node[^isLabel]',
          style: {
            'shape': 'data(shape)',
            'width': 'data(width)',
            'height': 'data(height)',
            'background-color': '#0b0f19', 
            'background-image': 'data(iconUrl)',
            'background-fit': 'contain',
            'background-width': '16px',
            'background-height': '16px',
            'border-width': 2.5,
            'border-color': 'data(color)',
            'label': 'data(label)',
            'color': 'data(color)',
            'font-family': 'var(--font-geist-mono), monospace',
            'font-size': '11px',
            'text-wrap': 'wrap',
            'text-valign': 'bottom',
            'text-margin-y': 14,
            'text-outline-color': '#0b0f19',
            'text-outline-width': 3,
            'underlay-color': 'data(color)',
            'underlay-padding': 8,
            'underlay-opacity': 0.15,
            'transition-property': 'background-color, border-color, underlay-opacity, transform',
            'transition-duration': 300
          }
        },
        // Beside the icon, away from the lines: the rows can be closer and the text stays readable
        {
          selector: 'node[side]',
          style: {
            'text-halign': 'data(side)',
            'text-valign': 'center',
            'text-margin-y': 0,
            'text-margin-x': (node) => (node.data('side') === 'left' ? -14 : 14),
          }
        },
        {
          selector: 'node[?isLabel]',
          style: {
            'label': 'data(label)',
            'color': '#64748b',
            'font-family': 'var(--font-geist-sans), sans-serif',
            'font-size': '12px',
            'font-weight': 'bold',
            'text-valign': 'center',
            'text-halign': 'center',
            'letter-spacing': '2px',
            'background-opacity': 0,
            'text-outline-opacity': 0
          }
        },
        {
          selector: 'node[^isLabel]:hover',
          style: {
            'underlay-opacity': 0.4,
            'border-width': 4,
            'cursor': 'pointer'
          }
        },
        {
          selector: 'edge',
          style: {
            'width': 2.5,
            'curve-style': 'bezier',
            'control-point-step-size': 60,
            'line-color': 'data(color)',
            'target-arrow-color': 'data(color)',
            'target-arrow-shape': 'triangle',
            'opacity': 0.45,
            'line-style': 'dashed',
            'line-dash-pattern': [8, 8],
            'transition-property': 'opacity, width, line-color',
            'transition-duration': 200
          }
        },
        {
          selector: 'edge:hover',
          style: {
            'opacity': 0.9,
            'width': 4
          }
        }
      ],
      userZoomingEnabled: true,
      userPanningEnabled: true,
      boxSelectionEnabled: false,
      minZoom: 0.2,
      maxZoom: 3,
    });

    if (viewRef.current) cyRef.current.viewport(viewRef.current);
    else cyRef.current.fit(null, 30);
    cyRef.current.on('dragpan scrollzoom pinchzoom', ({ cy }) => {
      viewRef.current = { zoom: cy.zoom(), pan: { ...cy.pan() } };
    });

    let offset = 0;
    const animateEdges = () => {
      offset = (offset - 0.7) % 32; /* loop seamlessly */
      if (cyRef.current) {
        cyRef.current.edges().style('line-dash-offset', offset);
        animationRef.current = requestAnimationFrame(animateEdges);
      }
    };
    animateEdges();
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  };

  return (
    <div className={`${styles.analysisContainer} ${isFullscreen ? styles.fullscreen : ''}`}>
      <div className={styles.header}>
        <div className={styles.titleArea}>
          <div className={styles.iconWrapper}>
            <Icon icon="mdi:sitemap" width={24} color="var(--color-chart-cyan)" />
          </div>
          <div>
            <h2 className={styles.title}>Overall Flow Analysis</h2>
            <p className={styles.subtitle}>
              Largest senders and receivers of each main service in {periodText}
              {data?.senders > 0 && (
                <> · {data.sources.length} of {formatNumber(data.senders)} senders ({formatPercent(data.sentPercent)} of traffic)
                  {' '}· {data.destinations.length} of {formatNumber(data.receivers)} receivers ({formatPercent(data.receivedPercent)})</>
              )}
            </p>
            {error && data && (
              <p role="alert" className={styles.subtitle} style={{ color: 'var(--color-danger)' }}>
                The last refresh failed, the last data is shown: {error}
              </p>
            )}
          </div>
        </div>
        
        <div className={styles.controls}>
          <button className={styles.controlBtn} onClick={toggleFullscreen} title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}>
            <Icon icon={isFullscreen ? "mdi:fullscreen-exit" : "mdi:fullscreen"} width={20} />
          </button>
        </div>
      </div>

      <div className={styles.canvasArea} style={{ padding: 0 }}>
        {isLoading && (
          <div className={styles.loadingOverlay}>
            <Icon icon="mdi:loading" width={48} className={styles.spinner} />
            <span>Loading the flows...</span>
          </div>
        )}
        
        {isEmpty && (
          <NoDataFound
            title={error ? 'Flow Data Unavailable' : 'No Flow Data'}
            description={error || `No traffic was reported in ${periodText} for this selection.`}
            icon="mdi:sitemap"
            style={{ position: 'relative', zIndex: 2 }}
          />
        )}
        <div 
          ref={containerRef} 
          style={{ width: '100%', height: '100%', position: 'absolute', top: 0, left: 0, zIndex: 1, backgroundColor: '#0b0f19' }}
        />
      </div>
    </div>
  );
};
