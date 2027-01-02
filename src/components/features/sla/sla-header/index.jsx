'use client';

import { useEffect, useRef, useState } from 'react';
import { ManageTargetsButton } from '@/components/features/service-level/manage-targets-button';
import { Button } from '@/components/ui/button';
import { useLogos } from '@/hooks/settings/useLogos';
import { useSla } from '@/hooks/sla';
import { Icon } from '@iconify/react';
import { buildReportParams } from '@/contexts/sla';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { SlaPdfTemplate } from '../sla-pdf-template';
import watermarkSrc from '@/assets/images/snr-edatas-favicon.png';
import { getSlaReport } from '@/networking/network-monitoring/network-monitoring-apis';
import styles from './styles.module.css';
import { formatSlaPeriod } from '@/utils/constants/sla';
import { dayKey } from '@/utils/time';
import { toast } from 'sonner';

const loadImageDataUrl = (src) =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      canvas.getContext('2d').drawImage(img, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(null);
    img.src = typeof src === 'string' ? src : src.src;
  });

export const SlaHeader = () => {
  const {
    report,
    query,
    setSearch,
    viewMode,
    setViewMode,
    setShowActionSidebar,
    refresh,
    isLoading,
    hasFilters,
    resetFilters,
  } = useSla();

  const pageRefs = useRef([]);
  const ownLogo = useLogos()?.login;
  const [isExporting, setIsExporting] = useState(false);
  const [exportData, setExportData] = useState(null);

  const handleExportPdf = async () => {
    setIsExporting(true);
    try {
      // 1. All devices that match the filters, not only the page on screen
      const params = { ...buildReportParams(query), limit: 500 };
      const first = await getSlaReport({ ...params, page: 1 }, { fresh: true });
      const items = [...first.items];
      for (let page = 2; page <= first.total_pages; page++) {
        items.push(...(await getSlaReport({ ...params, page }, { fresh: true })).items);
      }
      if (items.length === 0) {
        toast.info('There are no devices to export');
        return;
      }

      // 2. Render them into the PDF template
      // As a PNG: html2canvas cuts off an SVG without a size
      const logo = ownLogo && (await loadImageDataUrl(ownLogo));
      setExportData({ ...first, items, logo });
      await new Promise((r) => setTimeout(r, 500));

      // 3. Pre-load watermark (the logo of the product, so not with an own logo)
      const wmDataUrl = ownLogo ? null : await loadImageDataUrl(watermarkSrc);

      // 4. Create A4 Landscape PDF
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4', compress: true });
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = pdf.internal.pageSize.getHeight();
      const wmSize = 200;
      const wmX = (pdfW - wmSize) / 2;
      const wmY = (pdfH - wmSize) / 2;

      const domPages = pageRefs.current.filter(Boolean);

      // 5. Capture each pre-chunked A4 page div individually
      for (let i = 0; i < domPages.length; i++) {
        const canvas = await html2canvas(domPages[i], {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: '#ffffff',
        });

        if (i > 0) pdf.addPage();
        pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, pdfW, pdfH);

        // Centered watermark on every page
        if (wmDataUrl) {
          pdf.saveGraphicsState();
          pdf.setGState(new pdf.GState({ opacity: 0.04 }));
          pdf.addImage(wmDataUrl, 'PNG', wmX, wmY, wmSize, wmSize);
          pdf.restoreGraphicsState();
        }
      }

      pdf.save(`SLA_Report_${dayKey(Date.now()).replaceAll('-', '')}.pdf`);
    } catch (err) {
      console.error('PDF generation failed', err);
      toast.error(typeof err?.detail === 'string' ? err.detail : 'The PDF could not be created');
    } finally {
      setExportData(null);
      setIsExporting(false);
    }
  };

  // Every search asks the API: only on Enter
  const [typed, setTyped] = useState(query.search);

  useEffect(() => {
    setTyped(query.search);
  }, [query.search]);

  return (
    <div className={styles.headerContainer}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <div className={styles.headerIcon}>
            <Icon icon="ph:chart-line-up-bold" width={20} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <h1 className={styles.headerTitle}>SLA Report</h1>
            {report && (
              <div className={styles.headerPeriod}>
                <Icon icon="ph:calendar-blank-bold" /> {formatSlaPeriod(report)}
                <span className={styles.headerTotal}>
                  <span className={styles.headerPeriodDivider}>|</span>
                  <Icon icon="ph:clock-bold" /> {report.total_time}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className={styles.headerRight}>
          <div className={styles.headerSearch}>
            <div className={styles.searchWrapper}>
              <Icon icon="ph:magnifying-glass-bold" className={styles.searchIcon} />
              <input
                type="text"
                placeholder="Search devices... (Hit Enter)"
                title="Name, IP address, type or group"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && setSearch(typed.trim())}
                className={styles.searchInputCustom}
              />
            </div>
          </div>

          <div className={styles.viewToggle}>
            <Button
              variant={viewMode === 'table' ? 'primary' : 'ghost'}
              size="icon"
              className={`${styles.viewToggleBtn} ${viewMode === 'table' ? styles.viewToggleBtnActive : ''}`}
              onClick={() => setViewMode('table')}
              title="Table view"
            >
              <Icon icon="ph:list-bold" />
            </Button>
            <Button
              variant={viewMode === 'grid' ? 'primary' : 'ghost'}
              size="icon"
              className={`${styles.viewToggleBtn} ${viewMode === 'grid' ? styles.viewToggleBtnActive : ''}`}
              onClick={() => setViewMode('grid')}
              title="Grid view"
            >
              <Icon icon="ph:squares-four-bold" />
            </Button>
          </div>

          <div className={styles.headerActions}>
            <ManageTargetsButton />
            <Button
              variant="outline"
              className={styles.exportBtn}
              title="Export PDF"
              onClick={handleExportPdf}
              disabled={isExporting}
              style={{
                cursor: isExporting ? 'not-allowed' : 'pointer',
                minWidth: '120px',
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              {isExporting ? (
                <>
                  <style>{`@keyframes sla-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}@keyframes sla-pulse{0%,100%{opacity:1}50%{opacity:0.5}}`}</style>
                  <span style={{
                    display: 'inline-block',
                    width: 16,
                    height: 16,
                    border: '2.5px solid rgba(6,182,212,0.25)',
                    borderTopColor: 'var(--color-primary, #06b6d4)',
                    borderRadius: '50%',
                    animation: 'sla-spin 0.75s linear infinite',
                    flexShrink: 0,
                  }} />
                  <span style={{ animation: 'sla-pulse 1.5s ease-in-out infinite' }}>Generating...</span>
                </>
              ) : (
                <>
                  <Icon icon="ph:file-pdf-bold" color="var(--color-danger)" width={18} />
                  <span>EXPORT</span>
                </>
              )}
            </Button>
            <Button
              variant={hasFilters ? 'primary' : 'ghost'}
              size="icon"
              className={`${styles.actionBtn} ${hasFilters ? styles.actionBtnActive : ''}`}
              onClick={() => setShowActionSidebar(true)}
              title="Filters"
            >
              <Icon icon="ph:funnel-bold" />
            </Button>
            {hasFilters && (
              <Button
                variant="ghost"
                size="icon"
                className={styles.actionBtn}
                title="Reset Filters"
                onClick={resetFilters}
              >
                <Icon icon="ph:x-circle-bold" color="var(--color-danger)" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className={styles.actionBtn}
              title="Refresh"
              onClick={() => refresh(true)}
              disabled={isLoading}
            >
              <Icon icon="ph:arrows-clockwise-bold" />
            </Button>
          </div>
        </div>
      </header>
      {/* Hidden PDF Template — rendered only during export with full API data */}
      {exportData && <SlaPdfTemplate report={exportData} pageRefs={pageRefs} ownLogo={exportData.logo} />}
    </div>
  );
};
