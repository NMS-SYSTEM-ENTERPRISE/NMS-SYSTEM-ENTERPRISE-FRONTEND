import { useEffect, useMemo, useRef, useState } from 'react';
import cytoscape from 'cytoscape';
import { Icon } from '@iconify/react';
import { getOverallNetFlow } from '@/networking/network-monitoring/network-monitoring-apis';
import { Loader } from '@/components/ui/loader';
import { LAYOUT_OPTIONS, getLayoutPositions } from '@/utils/network-topology/layouts';
import { getDeviceIcon, getStatusStyle, getUniqueSorted } from '../helpers';
import { MAP_STYLE, buildMapElements, markView, zoomTo } from './map';
import styles from './styles.module.css';

const formatCableCount = (count) => `${count} ${count === 1 ? 'cable' : 'cables'}`;

/** Map of every discovered cable. path: IPs of the path shown on the page, highlighted here. */
export const OverallNetFlowModal = ({ onClose, types, devices, path }) => {
  const [deviceType, setDeviceType] = useState('');
  const [deviceGroup, setDeviceGroup] = useState('');
  const [layoutType, setLayoutType] = useState('clusters');
  const [reloadKey, setReloadKey] = useState(0);
  const [counts, setCounts] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [selected, setSelected] = useState(null); // the clicked device or cable: { id, text }
  const [focusOn, setFocusOn] = useState(false);
  const [hovered, setHovered] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const wrapperRef = useRef(null);
  const containerRef = useRef(null);
  const cyRef = useRef(null);
  const viewRef = useRef({}); // the current choices, for the handlers of the map
  const pathKey = path.join(',');
  // A filter can hide devices of the path, so Focus View needs all of them
  const canFocus = path.length > 0 && !deviceType && !deviceGroup;
  const focusPath = focusOn && canFocus;
  useEffect(() => {
    viewRef.current = { layoutType, selected, focusPath };
  }, [layoutType, selected, focusPath]);
  const groups = useMemo(
    () => getUniqueSorted(devices.filter((d) => !deviceType || d.device_type === deviceType).map((d) => d.device_group)),
    [devices, deviceType]
  );

  useEffect(() => {
    let cy;
    let observer;
    let cancelled = false;
    const draw = async () => {
      setIsLoading(true);
      setHasError(false);
      setSelected(null);
      try {
        const params = {};
        if (deviceType) params.device_type = deviceType;
        if (deviceGroup) params.device_group = deviceGroup;
        const data = await getOverallNetFlow(params);
        if (cancelled) return;
        const byType = {};
        data.nodes.forEach((n) => {
          const type = n.device_type || 'Other';
          byType[type] = (byType[type] || 0) + 1;
        });
        setCounts({ devices: data.total_devices, cables: data.total_links, byType: Object.entries(byType).sort() });

        // Placing the devices keeps the browser busy: let it draw the loader first
        await new Promise((resolve) => setTimeout(resolve, 60));
        if (cancelled || !containerRef.current) return;

        cy = cytoscape({
          container: containerRef.current,
          elements: buildMapElements(data, pathKey ? pathKey.split(',') : []),
          style: MAP_STYLE,
          layout: { name: 'preset' },
          minZoom: 0.05,
          maxZoom: 5,
          wheelSensitivity: 0.15,
          boxSelectionEnabled: false,
        });
        cyRef.current = cy;
        const positions = getLayoutPositions(cy, viewRef.current.layoutType);
        cy.nodes().positions((node) => positions[node.id()]);
        zoomTo(cy, markView(cy, null, viewRef.current.focusPath));

        cy.on('tap', (evt) => {
          if (evt.target === cy) {
            setSelected(null);
          } else if (evt.target.isNode()) {
            const { id, name, connections } = evt.target.data();
            setSelected({ id, text: `${name} and its ${formatCableCount(connections)}` });
          } else {
            const [a, b] = evt.target.connectedNodes().map((n) => n.data('name'));
            setSelected({ id: evt.target.id(), text: `Cable ${a} ↔ ${b}` });
          }
        });
        cy.on('mouseover', 'node', ({ target }) => {
          const { x, y } = target.renderedPosition();
          const side = x > cy.width() / 2 ? -1 : 1;
          setHovered({ ...target.data(), x: x + side * (target.renderedWidth() / 2 + 10), y, side });
        });
        cy.on('mouseout tap', 'node', () => setHovered(null));
        cy.on('viewport', () => setHovered(null));

        // The browser window or full screen changed
        observer = new ResizeObserver(() => {
          cy.resize();
          zoomTo(cy, markView(cy, viewRef.current.selected?.id, viewRef.current.focusPath));
        });
        observer.observe(containerRef.current);
      } catch (err) {
        console.error('Failed to load the network map', err);
        if (!cancelled) setHasError(true);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    draw();
    return () => {
      cancelled = true;
      cyRef.current = null;
      setHovered(null);
      observer?.disconnect();
      cy?.stop();
      cy?.destroy();
    };
  }, [deviceType, deviceGroup, pathKey, reloadKey]);

  // Another layout, another device clicked, Focus View on or off, back to all devices
  const drawnLayout = useRef(layoutType);
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    if (drawnLayout.current !== layoutType) {
      drawnLayout.current = layoutType;
      const positions = getLayoutPositions(cy, layoutType);
      cy.nodes().positions((node) => positions[node.id()]);
    }
    zoomTo(cy, markView(cy, selected?.id, focusPath));
  }, [layoutType, selected, focusPath]);

  const zoomBy = (factor) => {
    const cy = cyRef.current;
    cy?.zoom({ level: cy.zoom() * factor, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
  };
  const handleShowAll = () => {
    setSelected(null);
    setFocusOn(false);
    if (cyRef.current) zoomTo(cyRef.current, markView(cyRef.current, null, false));
  };
  const handleReload = () => {
    setFocusOn(false);
    setReloadKey((n) => n + 1);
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
        <select className={styles.select} value={layoutType} aria-label="Layout" onChange={(e) => setLayoutType(e.target.value)}>
          {LAYOUT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {canFocus && (
          <button
            className={`${styles.focusBtn} ${focusPath ? styles.focusBtnOn : ''}`}
            onClick={() => {
              setSelected(null);
              setFocusOn(!focusOn);
            }}
            aria-pressed={focusPath}
            title={focusPath ? 'Show all devices' : 'Show only the path from the source to the destination'}
          >
            <Icon icon="mdi:target-variant" width={18} /> Focus View
          </button>
        )}
        <button className={styles.controlBtn} onClick={handleReload} disabled={isLoading} title="Reload the map">
          <Icon icon="mdi:refresh" width={24} />
        </button>
        <button className={styles.controlBtn} onClick={() => zoomBy(1.4)} title="Zoom In">
          <Icon icon="mdi:magnify-plus-outline" width={24} />
        </button>
        <button className={styles.controlBtn} onClick={() => zoomBy(1 / 1.4)} title="Zoom Out">
          <Icon icon="mdi:magnify-minus-outline" width={24} />
        </button>
        <button className={styles.controlBtn} onClick={handleShowAll} title="Show all devices">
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
              <img src={getDeviceIcon(type)} alt="" width={18} height={18} /> {type} ({count})
            </span>
          ))}
          <span>
            <i style={{ background: '#4ade80' }} /> Up
          </span>
          <span>
            <i style={{ background: '#f87171' }} /> Down
          </span>
          {path.length > 0 && (
            <span>
              <i className={styles.pathLine} /> Path
            </span>
          )}
          <span>Bigger = more cables</span>
        </div>
      )}

      {(selected || focusPath) && !isLoading && (
        <div className={styles.viewBar}>
          <span>{selected?.text || `Path: ${path.length} devices from the source to the destination`}</span>
          <button onClick={handleShowAll}>
            <Icon icon="mdi:arrow-left" width={16} /> Show all devices
          </button>
        </div>
      )}

      <div className={styles.cyContainer}>
        <Loader show={isLoading} fullScreen={false} message="Loading the map…" />
        {hasError && <div className={styles.loader}>The map could not be loaded.</div>}
        {hovered && (
          <div
            className={styles.tooltip}
            style={{ left: hovered.x, top: hovered.y, transform: `translate(${hovered.side < 0 ? '-100%' : '0'}, -50%)` }}
          >
            <strong>{hovered.name}</strong>
            <span>{hovered.ip}</span>
            <span>{[hovered.type, hovered.group?.replace(/_/g, ' ')].filter(Boolean).join(' • ')}</span>
            <span>
              <b style={{ color: getStatusStyle(hovered.status).color }}>{getStatusStyle(hovered.status).label}</b>
              {` • ${formatCableCount(hovered.connections)}`}
            </span>
          </div>
        )}
        <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      </div>
    </div>
  );
};
