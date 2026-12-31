'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon, Spinner } from './icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faGoogleDrive } from '@fortawesome/free-brands-svg-icons';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons';
import { driveConfigured, driveFileToAttachment, pickDriveFiles, type GoogleExportFormat } from './drive-picker';
import { attachmentTypes, normalizeAttachmentFile } from '@/lib/attachment-types';

export type PendingAttachment = { name: string; file?: File; url?: string };

const types = attachmentTypes;
const maxBytes = 15 * 1024 * 1024;

export function AttachmentDialog({ onClose, onInsert, imagesOnly = false, initialFiles = [] }: {
  onClose: () => void;
  onInsert: (items: PendingAttachment[], onProgress: (index: number, percent: number) => void) => Promise<void>;
  imagesOnly?: boolean;
  initialFiles?: File[];
}) {
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const normalizedInitialFiles = initialFiles.map(normalizeAttachmentFile);
  const [items, setItems] = useState<PendingAttachment[]>(() => normalizedInitialFiles.filter(file => types.includes(file.type) && file.size > 0 && file.size <= maxBytes && (!imagesOnly || file.type.startsWith('image/'))).map(file => ({ name: file.name, file })));
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [driveLaunching, setDriveLaunching] = useState(false);
  const [exportFormat, setExportFormat] = useState<GoogleExportFormat>('office');
  const [progress, setProgress] = useState<Record<number, number>>({});
  const [error, setError] = useState(() => normalizedInitialFiles.some(file => !types.includes(file.type) || !file.size || file.size > maxBytes) ? 'Some files were skipped. Use supported files up to 15 MB.' : '');
  const depth = useRef(0);
  const [previews, setPreviews] = useState<Record<string, string>>({});

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    return () => previous?.focus();
  }, []);

  useEffect(() => {
    const urls: Record<string, string> = {};
    items.forEach((item, index) => {
      if (item.file?.type.startsWith('image/')) urls[index] = URL.createObjectURL(item.file);
    });
    setPreviews(urls);
    return () => Object.values(urls).forEach(url => URL.revokeObjectURL(url));
  }, [items]);

  function addFiles(files: File[]) {
    const valid = files.map(normalizeAttachmentFile).filter(file => types.includes(file.type) && (!imagesOnly || file.type.startsWith('image/')) && file.size > 0 && file.size <= maxBytes);
    setError(valid.length !== files.length ? 'Some files were skipped. Use JPG, PNG, WebP, PDF, Word, Excel or PowerPoint files up to 15 MB.' : '');
    setItems(current => [...current, ...valid.map(file => ({ name: file.name, file }))]);
  }

  async function fromDrive() {
    setBusy(true); setDriveLaunching(true); setError('');
    try {
      const result = await pickDriveFiles(() => setDriveLaunching(false));
      if (!result) return;
      const selected: PendingAttachment[] = [];
      for (const file of result.files) {
        const attachment = await driveFileToAttachment(file, result.token, exportFormat);
        if (attachment && (!imagesOnly || attachment.type.startsWith('image/'))) selected.push({ name: attachment.name, file: attachment });
        else if (!imagesOnly) selected.push({ name: file.name, url: file.webViewLink || 'https://drive.google.com/file/d/' + encodeURIComponent(file.id) + '/view' });
        else setError('The selected file could not be added as an image.');
      }
      setItems(current => [...current, ...selected]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not connect to Google Drive.'); }
    finally { setDriveLaunching(false); setBusy(false); }
  }

  async function insert() {
    setBusy(true); setError(''); setProgress({});
    try { await onInsert(items, (index, percent) => setProgress(current => ({ ...current, [index]: percent }))); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not add attachments.'); }
    finally { setBusy(false); }
  }

  return <div className="attachment-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <div className="attachment-dialog" role="dialog" aria-modal="true" aria-labelledby="attachment-title" tabIndex={-1} ref={dialog}
      onKeyDown={event => {
        if (event.key === 'Escape') { event.stopPropagation(); if (!busy) onClose(); }
        if (event.key === 'Tab') {
          const elements = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled):not([hidden]), select:not(:disabled), a[href]') || []);
          if (!elements.length) { event.preventDefault(); return; }
          if (event.shiftKey && (document.activeElement === elements[0] || document.activeElement === dialog.current)) { event.preventDefault(); elements[elements.length - 1]?.focus(); }
          else if (!event.shiftKey && document.activeElement === elements[elements.length - 1]) { event.preventDefault(); elements[0].focus(); }
        }
      }}>
      <div className="attachment-heading"><div><span className="attachment-eyebrow">Editor attachments</span><h2 id="attachment-title">{imagesOnly ? 'Insert image' : 'Add files'}</h2><p>Choose a file from your device or Google Drive.</p></div>
        <button type="button" className="modal-close" aria-label="Close attachment dialog" disabled={busy} onClick={onClose}><Icon name="close" size={18} /></button></div>
      <div className="attachment-body">
        <div className={'attachment-drop ' + (dragging ? 'is-dragging' : '')}
          onDragEnter={event => { event.preventDefault(); depth.current++; setDragging(true); }}
          onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; }}
          onDragLeave={event => { event.preventDefault(); if (--depth.current <= 0) { depth.current = 0; setDragging(false); } }}
          onDrop={event => { event.preventDefault(); event.stopPropagation(); depth.current = 0; setDragging(false); if (!busy) addFiles(Array.from(event.dataTransfer.files)); }}>
          <span className="attachment-drop-icon"><Icon name="image" size={24} /></span>
          <strong>{dragging ? 'Drop files here' : 'Drag and drop files here'}</strong>
          <span>{imagesOnly ? 'JPG, PNG or WebP' : 'Images, PDF, Word, Excel or PowerPoint'} · up to 15 MB each</span>
          <button type="button" className="secondary-btn" disabled={busy} onClick={() => input.current?.click()}>Browse device</button>
          <input ref={input} type="file" hidden multiple accept={imagesOnly ? 'image/jpeg,image/png,image/webp' : 'image/jpeg,image/png,image/webp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx'} onChange={event => { addFiles(Array.from(event.target.files || [])); event.target.value = ''; }} />
        </div>
        {!imagesOnly && driveConfigured && <label className="drive-format-select">Google files format
          <span className="editor-select-wrap drive-select-wrap">
          <select value={exportFormat} disabled={busy} onChange={event => setExportFormat(event.target.value as GoogleExportFormat)}>
            <option value="office">Office files (DOCX, XLSX, PPTX)</option>
            <option value="pdf">PDF</option>
          </select>
          <FontAwesomeIcon icon={faChevronDown} size="xs" aria-hidden="true" />
          </span>
        </label>}
        <button type="button" className={'attachment-drive' + (driveLaunching ? ' is-launching' : '')} disabled={busy || !driveConfigured} onClick={() => void fromDrive()} aria-busy={driveLaunching} aria-label={driveLaunching ? 'Opening Google Drive' : 'Upload from Google Drive'}>
          {driveLaunching ? <span className="google-button-spinner" aria-hidden="true" /> : <FontAwesomeIcon icon={faGoogleDrive} className="drive-icon" aria-hidden="true" />}
          {!driveLaunching && <span><strong>Upload from Google Drive</strong><small>{driveConfigured ? 'Select files from your Drive' : 'Not configured for this site'}</small></span>}
        </button>
        <p className="attachment-note">Drive access is optional. After you select a file, the app reads its details and may copy it into the message. Staff with access to the message can see the copy or link. Read the <a href="/privacy-policy.html" target="_blank" rel="noopener noreferrer">privacy policy</a>.</p>
        {!imagesOnly && <p className="attachment-note">Large or unsupported Drive files are added as links. Recipients need access to the original file.</p>}
        {!!items.length && <div className="attachment-list" aria-label="Selected files">{items.map((item, index) => <div className="attachment-row" key={index}>
          {previews[index] ? <img src={previews[index]} alt="" /> : <Icon name="file" size={18} />}
          <span>{item.name}<small>{item.url ? 'Drive link' : item.file ? Math.max(1, Math.round(item.file.size / 1024)) + ' KB' : ''}</small>
            {progress[index] !== undefined && <span className="attachment-progress" role="progressbar" aria-label={'Upload ' + item.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress[index]}>
              <span style={{ width: progress[index] + '%' }} />
            </span>}
          </span>
          <button type="button" aria-label={'Remove ' + item.name} disabled={busy} onClick={() => setItems(current => current.filter((_, i) => i !== index))}><Icon name="close" size={14} /></button>
        </div>)}</div>}
        {error && <p className="editor-upload-error" role="status">{error}</p>}
      </div>
      <div className="attachment-footer"><button type="button" className="secondary-btn" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="button" className="primary-btn" disabled={busy || !items.length} onClick={() => void insert()}>{busy ? <><Spinner /> Working…</> : 'Insert' + (items.length ? ' (' + items.length + ')' : '')}</button></div>
    </div>
  </div>;
}
