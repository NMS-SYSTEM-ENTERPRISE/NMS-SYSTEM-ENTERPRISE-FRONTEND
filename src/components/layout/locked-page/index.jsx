import { Icon } from '@iconify/react';

/** Shown instead of a page the user cannot open. */
export const LockedPage = ({ title, text, children }) => (
  <div
    style={{
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
      padding: 32,
      textAlign: 'center',
      color: 'var(--color-text-secondary)',
    }}
  >
    <Icon icon="mdi:lock-outline" width={48} style={{ color: 'var(--color-text-muted)' }} />
    <h2 style={{ margin: 0, color: 'var(--color-text-primary)', fontSize: 'var(--font-xl)' }}>{title}</h2>
    <p style={{ margin: 0, maxWidth: 460, fontSize: 'var(--font-sm)' }}>{text}</p>
    {children}
  </div>
);
