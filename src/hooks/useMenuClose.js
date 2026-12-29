import { useEffect } from 'react';

/**
 * Closes the open menu of a table row with a click anywhere else or Escape.
 * The element around the menu and its button needs data-row-menu.
 */
export const useMenuClose = (isOpen, onClose) => {
  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOnOutsideClick = (e) => {
      if (!e.target.closest('[data-row-menu]')) onClose();
    };
    const closeOnEscape = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen, onClose]);
};
