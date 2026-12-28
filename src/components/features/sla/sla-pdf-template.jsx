import { STATUS_LABEL, formatPercent, groupLabel } from '@/utils/constants/service-level';
import snrLogo from '@/assets/images/snr-logo-xl.svg';
import { formatSlaPeriod } from '@/utils/constants/sla';
import { formatDayTime } from '@/utils/time';

// ─── Columns ──────────────────────────────────────────────────────────────────

const STATUS_COLOR = { Ok: '#16a34a', Warning: '#ea580c', Breached: '#dc2626' };

// weight: part of the page width
const COLUMNS = [
  { label: 'IP Address', weight: 1, bold: true, value: (row) => row.ip_address },
  { label: 'Device', weight: 1.6, bold: true, value: (row) => row.hostname },
  { label: 'Type', weight: 0.7, value: (row) => row.device_type },
  { label: 'Group', weight: 1.2, value: (row) => groupLabel(row.group) },
  { label: 'Status', weight: 0.7, colored: true, value: (row) => STATUS_LABEL[row.status] },
  { label: 'Availability', weight: 0.8, colored: true, value: (row) => formatPercent(row.availability) },
  { label: 'Target', weight: 0.6, value: (row) => formatPercent(row.availability_target) },
  { label: 'Online', weight: 0.8, value: (row) => row.online_time },
  { label: 'Total Downtime', weight: 0.95, value: (row) => row.offline_time },
  { label: 'Longest Single Outage', weight: 1.3, value: (row) => row.longest_outage },
  { label: 'No Data (Not Monitored)', weight: 1.45, value: (row) => row.not_measured },
];
const TOTAL_WEIGHT = COLUMNS.reduce((sum, column) => sum + column.weight, 0);

// ─── Page layout constants (A4 Landscape @ 96 DPI = 1122 × 794 px) ───────────
const PAGE_W = 1122;
const PAGE_H = 794;
const PAD = 28;

const HDR_H = 48;
const HDR_MB = 8;
const TBL_HDR = 26;
const ROW_H = 22;
const FOOTER_H = 22;
const FTR_MT = 8;

const CONTENT_H = PAGE_H - PAD * 2 - FOOTER_H - FTR_MT;
const ROWS_PER_PAGE = Math.floor((CONTENT_H - HDR_H - HDR_MB - TBL_HDR) / ROW_H);

// ─── Sub-components ───────────────────────────────────────────────────────────

const PageHeader = ({ ownLogo, exportDate, evaluationWindow, totalTime }) => (
  <div style={{
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: '8px',
    borderBottom: '1.5px solid #e2e8f0',
    marginBottom: `${HDR_MB}px`,
    height: `${HDR_H}px`,
    boxSizing: 'border-box',
    flexShrink: 0,
  }}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={ownLogo || snrLogo.src} alt="Logo" style={{ maxHeight: '30px', maxWidth: '180px' }} />
    <div style={{ textAlign: 'right' }}>
      <p style={{ fontSize: '14px', fontWeight: 800, margin: '0 0 2px 0', color: '#0f172a', letterSpacing: '-0.2px' }}>
        SLA Compliance Report
      </p>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '10px', marginTop: '2px' }}>
        {evaluationWindow && (
          <p style={{ fontSize: '8.5px', color: '#475569', margin: 0, fontWeight: 600 }}>
            📅 {evaluationWindow}
          </p>
        )}
        {evaluationWindow && totalTime && (
          <span style={{ fontSize: '8px', color: '#cbd5e1' }}>|</span>
        )}
        {totalTime && (
          <p style={{ fontSize: '8.5px', color: '#475569', margin: 0, fontWeight: 600 }}>
            ⏱ {totalTime}
          </p>
        )}
        <p style={{ fontSize: '8px', color: '#94a3b8', margin: 0, fontWeight: 500 }}>
          Generated: {exportDate}
        </p>
      </div>
    </div>
  </div>
);

const DataTable = ({ rows }) => (
  <table style={{
    width: '100%',
    borderCollapse: 'collapse',
    tableLayout: 'fixed',
    fontSize: '9px',
  }}>
    <thead>
      <tr style={{ backgroundColor: '#f1f5f9', height: `${TBL_HDR}px` }}>
        {COLUMNS.map((column) => (
          <th
            key={column.label}
            style={{
              width: `${(100 * column.weight) / TOTAL_WEIGHT}%`,
              padding: '0 6px',
              textAlign: 'left',
              fontWeight: 800,
              color: '#334155',
              fontSize: '8px',
              textTransform: 'uppercase',
              letterSpacing: '0.35px',
              borderBottom: '1.5px solid #cbd5e1',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {column.label}
          </th>
        ))}
      </tr>
    </thead>
    <tbody>
      {rows.map((row, i) => (
        <tr
          key={row.ip_address}
          style={{
            backgroundColor: i % 2 === 0 ? '#ffffff' : '#f8fafc',
            borderBottom: '1px solid #f1f5f9',
            height: `${ROW_H}px`,
          }}
        >
          {COLUMNS.map((column) => (
            <td
              key={column.label}
              style={{
                padding: '0 6px',
                color: (column.colored && STATUS_COLOR[row.status]) || '#0f172a',
                fontWeight: column.bold ? 700 : 500,
                fontSize: '9px',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                verticalAlign: 'middle',
              }}
            >
              {column.value(row) || '-'}
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  </table>
);

const PageFooter = ({ ownLogo, pageNum, totalPages }) => (
  <div style={{
    marginTop: `${FTR_MT}px`,
    height: `${FOOTER_H}px`,
    borderTop: '1px solid #e2e8f0',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexShrink: 0,
  }}>
    <p style={{ fontSize: '8px', color: '#94a3b8', margin: 0, fontWeight: 500 }}>
      {ownLogo ? 'NetMonitor' : 'SNR Edatas Private Limited, NetMonitor'}
    </p>
    <p style={{ fontSize: '8px', color: '#94a3b8', margin: 0, fontWeight: 700 }}>
      Page {pageNum} / {totalPages}
    </p>
  </div>
);

// ─── Main Export Component ────────────────────────────────────────────────────

export const SlaPdfTemplate = ({ report, pageRefs, ownLogo }) => {
  const exportDate = formatDayTime(new Date());

  // Pre-chunk rows — no row ever crosses a page boundary
  const pages = [];
  const remaining = [...report.items];
  while (remaining.length > 0) {
    pages.push(remaining.splice(0, Math.max(1, ROWS_PER_PAGE)));
  }
  const totalPages = pages.length;

  return (
    <div style={{ position: 'absolute', top: '-9999px', left: '-9999px', zIndex: -1 }}>
      {pages.map((rows, pageIndex) => (
        <div
          key={pageIndex}
          ref={(el) => { if (pageRefs) pageRefs.current[pageIndex] = el; }}
          style={{
            width: `${PAGE_W}px`,
            height: `${PAGE_H}px`,
            backgroundColor: '#ffffff',
            padding: `${PAD}px`,
            fontFamily: 'var(--font-manrope), Manrope, sans-serif',
            color: '#0f172a',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            marginBottom: '16px',
          }}
        >
          <PageHeader ownLogo={ownLogo} exportDate={exportDate} evaluationWindow={formatSlaPeriod(report)} totalTime={`${report.total_time} | General target ${report.availability_target}%`} />
          <div style={{ flex: 1, overflow: 'hidden', minHeight: 0 }}>
            <DataTable rows={rows} />
          </div>
          <PageFooter ownLogo={ownLogo} pageNum={pageIndex + 1} totalPages={totalPages} />
        </div>
      ))}
    </div>
  );
};
