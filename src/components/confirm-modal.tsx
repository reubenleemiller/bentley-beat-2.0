'use client';

import { Icon, Spinner } from './icons';

export function ConfirmModal({ title, message, confirmLabel = 'Delete', busy, onConfirm, onCancel }: { title: string; message: string; confirmLabel?: string; busy?: boolean; onConfirm: () => void; onCancel: () => void }) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onCancel(); }}><div className="modal confirm-modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title"><div className="modal-header"><div><h2 id="confirm-title">{title}</h2><p>{message}</p></div><button type="button" className="modal-close" onClick={onCancel} disabled={busy} aria-label="Close"><Icon name="close" size={18} /></button></div><div className="modal-footer"><button type="button" className="secondary-btn" onClick={onCancel} disabled={busy}>Cancel</button><button type="button" className={`primary-btn danger-confirm ${busy ? 'button-loading' : ''}`} onClick={onConfirm} disabled={busy}><span className="button-label">{confirmLabel}</span>{busy && <Spinner />}</button></div></div></div>;
}
