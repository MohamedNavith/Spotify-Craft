'use client';

import { ReactNode, useLayoutEffect, useRef } from 'react';

// Mount only while open. The browser handles the top layer, focus containment
// and returning focus to the opener, including over an expanded mobile player.
export default function PlayerDialog({ label, onClose, children, className = '' }: {
  label: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className={`wl-dialog ${className}`}
    >
      {children}
    </dialog>
  );
}
