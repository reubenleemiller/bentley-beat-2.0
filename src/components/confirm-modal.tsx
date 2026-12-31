'use client';

import { Icon } from './icons';
import { useEffect, useId, useRef } from "react";

export function ConfirmModal({ title, message, confirmLabel = 'Delete', busy, onConfirm, onCancel }: { title: string; message: string; confirmLabel?: string; busy?: boolean; onConfirm: () => void; onCancel: () => void }) {
  const titleId = useId();
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.querySelector<HTMLButtonElement>(".secondary-btn")?.focus();
    return () => previous?.focus();
  }, []);
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) { event.preventDefault(); onCancel(); }
      if (event.key === "Tab") {
        const buttons = Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") || []);
        if (event.shiftKey && document.activeElement === buttons[0]) { event.preventDefault(); buttons.at(-1)?.focus(); }
        else if (!event.shiftKey && document.activeElement === buttons.at(-1)) { event.preventDefault(); buttons[0]?.focus(); }
      }
    };
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  }, [busy, onCancel]);
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onCancel(); }}><div ref={dialog} className="modal confirm-modal" role="dialog" aria-modal="true" aria-labelledby={titleId}><div className="modal-header"><div><h2 id={titleId}>{title}</h2><p>{message}</p></div><button type="button" className="modal-close" onClick={onCancel} disabled={busy} aria-label="Close"><Icon name="close" size={18} /></button></div><div className="modal-footer"><button type="button" className="secondary-btn" onClick={onCancel} disabled={busy}>Cancel</button><button type="button" className={`primary-btn danger-confirm ${busy ? "button-loading" : ""}`} onClick={onConfirm} disabled={busy} aria-busy={busy || undefined} aria-label={confirmLabel}><span className="button-label">{confirmLabel}</span>{busy && <span className="confirm-inline-spinner" aria-hidden="true"><Icon name="spinner" size={15} /></span>}</button></div></div></div>;
}
