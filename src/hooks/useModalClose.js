import { useEffect, useId, useRef } from 'react';

const openModals = []; // the last one is on top: Escape closes only that one

/**
 * Closes a window with Escape or a click outside. The mouse has to be pressed and released outside:
 * selecting text up to the edge does not close it. Without onClose (while it saves) it stays open.
 * Returns the props of the overlay around the window.
 */
export const useModalClose = (isOpen, onClose) => {
  const id = useId();
  const isOutside = useRef(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    openModals.push(id);
    return () => {
      openModals.splice(openModals.indexOf(id), 1);
    };
  }, [isOpen, id]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOnEscape = (e) => {
      // Handled already: by an open list, or by the window on top of this one
      if (e.key !== 'Escape' || e.defaultPrevented || openModals.at(-1) !== id) return;
      e.preventDefault();
      onClose?.();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [isOpen, id, onClose]);

  return {
    onMouseDown: (e) => {
      isOutside.current = e.target === e.currentTarget;
    },
    onMouseUp: (e) => {
      if (e.target !== e.currentTarget) isOutside.current = false;
    },
    onClick: () => {
      if (isOutside.current) onClose?.();
    },
  };
};
