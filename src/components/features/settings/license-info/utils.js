import { useEffect, useState } from 'react';

/** Readable message from an API error (axios interceptor rejects with response.data). */
export const apiError = (err, fallback = 'Something went wrong') => {
  if (!err) return fallback;
  // A server error with a plain-text body (e.g. "Internal Server Error")
  if (typeof err === 'string') return `${fallback}: the server reported an error (see /var/log/nms/nms-api-error.log).`;
  if (err.code === 'ECONNABORTED') return `${fallback}: the server took too long to answer. Wait a minute and try again.`;
  const { detail } = err;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length) {
    // FastAPI 422: [{ loc: ['body', 'email'], msg: '...' }]
    return detail
      .map((d) => {
        const field = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : '';
        const msg = String(d.msg || '').replace(/^Value error, /, '');
        return field && field !== 'body' ? `${String(field).replace(/_/g, ' ')}: ${msg}` : msg;
      })
      .join('; ');
  }
  return err.message || fallback;
};

export const formatDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
};

export const formatDateTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

/** 'just now', '5 min ago', '3 h ago', '2 d ago' */
export const timeAgo = (value) => {
  if (!value) return 'never';
  const diff = (Date.now() - new Date(value).getTime()) / 1000;
  if (Number.isNaN(diff)) return '—';
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  return `${Math.floor(diff / 86400)} d ago`;
};

/** status → tone used by <StatusBadge> */
const STATUS_TONES = {
  APPROVED: 'success',
  ACTIVE: 'success',
  PENDING: 'warning',
  SUSPENDED: 'warning',
  REJECTED: 'danger',
  REVOKED: 'danger',
  EXPIRED: 'danger',
  INACTIVE: 'muted',
  DISCONNECTED: 'danger',
  ONLINE: 'success',
  IDLE: 'warning',
  OFFLINE: 'danger',
  NEVER: 'muted',
  TRIAL: 'warning',
  GRACE: 'warning',
  READ_ONLY: 'danger',
  TRIAL_ENDED: 'danger',
};
export const statusTone = (status) => STATUS_TONES[String(status || '').toUpperCase()] || 'muted';

export const titleCase = (s) => (s ? String(s).charAt(0) + String(s).slice(1).toLowerCase() : '');

/** Value that follows `value` after `delay` ms without changes (for search boxes). */
export const useDebouncedValue = (value, delay = 400) => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
};

export const copyToClipboard = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for http:// pages where the Clipboard API is unavailable
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  }
};
