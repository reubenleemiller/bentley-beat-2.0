'use client';

import { useEffect, useRef, useState } from 'react';
import { Mark } from '@tiptap/core';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import Table from '@tiptap/extension-table';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import TableRow from '@tiptap/extension-table-row';
import { Icon, Spinner } from './icons';

const Underline = Mark.create({
  name: 'underline',
  parseHTML() { return [{ tag: 'u' }, { style: 'text-decoration', getAttrs: (value) => value === 'underline' ? {} : false }]; },
  renderHTML() { return ['u', 0]; },
});

export function RichEditor({ onChange, initialContent = '<p></p>' }: { onChange?: (html: string) => void; initialContent?: string }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [accept, setAccept] = useState('image/*,.pdf,.doc,.docx');
  const [uploading, setUploading] = useState(false);
  const [wordCount, setWordCount] = useState(0);
  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      Link.configure({ openOnClick: false, autolink: true, linkOnPaste: true }),
      Table.configure({ resizable: true, HTMLAttributes: { class: 'editor-table' } }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({ placeholder: 'Share an update, question, or useful resource with your colleagues…' })
    ],
    content: initialContent,
    immediatelyRender: false,
    onUpdate: ({ editor: current }) => {
      onChange?.(current.getHTML());
      setWordCount(current.getText().trim() ? current.getText().trim().split(/\s+/).length : 0);
    }
  });

  if (!editor) return <div className="editor-wrap"><div className="editor-content">Loading editor…</div></div>;

  const run = (action: () => boolean) => { action(); };
  const inTable = editor.isActive('table');
  const tools = [
    { label: 'B', title: 'Bold', className: 'format-bold', action: () => run(() => editor.chain().focus().toggleBold().run()), active: editor.isActive('bold') },
    { label: 'I', title: 'Italic', className: 'format-italic', action: () => run(() => editor.chain().focus().toggleItalic().run()), active: editor.isActive('italic') },
    { label: 'U', title: 'Underline', className: 'format-underline', action: () => run(() => editor.chain().focus().toggleMark('underline').run()), active: editor.isActive('underline') },
    { label: 'S', title: 'Strikethrough', className: 'format-strike', action: () => run(() => editor.chain().focus().toggleStrike().run()), active: editor.isActive('strike') },
    { label: 'H', title: 'Heading', className: '', action: () => run(() => editor.chain().focus().toggleHeading({ level: 2 }).run()), active: editor.isActive('heading', { level: 2 }) },
    { label: '•', title: 'Bullet list', className: '', action: () => run(() => editor.chain().focus().toggleBulletList().run()), active: editor.isActive('bulletList') },
    { label: '1.', title: 'Numbered list', className: '', action: () => run(() => editor.chain().focus().toggleOrderedList().run()), active: editor.isActive('orderedList') },
    { label: '“', title: 'Quote', className: '', action: () => run(() => editor.chain().focus().toggleBlockquote().run()), active: editor.isActive('blockquote') }
  ];

  async function upload(file: File) {
    setUploading(true);
    try {
      const form = new FormData(); form.append('file', file);
      const response = await fetch('/api/uploads', { method: 'POST', body: form });
      const data = await response.json();
      if (!response.ok) return;
      if (file.type.startsWith('image/')) editor?.chain().focus().insertContent(`<p><img src="${data.attachment.url}" alt="${file.name.replace(/"/g, '')}" /></p>`).run();
      else editor?.chain().focus().insertContent(`<p><a href="${data.attachment.url}" target="_blank" rel="noopener noreferrer">${file.name}</a></p>`).run();
    } finally { setUploading(false); }
  }

  return <div className="editor-wrap">
    <div className="editor-toolbar-top"><span className="editor-toolbar-title">Message</span><span className="editor-toolbar-hint">Rich text</span></div>
    <div className="editor-tools" role="toolbar" aria-label="Formatting tools">
      {tools.map((tool) => <button type="button" key={tool.title} title={tool.title} aria-label={tool.title} className={`${tool.active ? 'is-active ' : ''}${tool.className}`} onClick={tool.action}>{tool.label}</button>)}
      <span className="editor-divider" />
      <button type="button" title="Add link" aria-label="Add link" onClick={() => { const url = window.prompt('Paste a link'); if (url) editor.chain().focus().setLink({ href: url }).run(); }}><Icon name="link" size={14} /></button>
      <button type="button" title="Attach an image" aria-label="Attach an image" onClick={() => { setAccept('image/*'); fileInput.current?.click(); }} disabled={uploading}><Icon name="image" size={14} /></button>
      <button type="button" title="Attach a document" aria-label="Attach a document" onClick={() => { setAccept('.pdf,.doc,.docx'); fileInput.current?.click(); }} disabled={uploading}><Icon name="file" size={14} /></button>
      <span className="editor-divider" />
      <TablePicker onInsert={(rows, cols) => editor.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run()} />
      <button type="button" title="Add row after current row" aria-label="Add row" onClick={() => editor.chain().focus().addRowAfter().run()} disabled={!inTable}>+row</button>
      <button type="button" title="Add column after current column" aria-label="Add column" onClick={() => editor.chain().focus().addColumnAfter().run()} disabled={!inTable}>+col</button>
      <button type="button" title="Delete current table" aria-label="Delete table" onClick={() => editor.chain().focus().deleteTable().run()} disabled={!inTable}>×table</button>
      <span className="editor-divider" />
      <button type="button" title="Undo" aria-label="Undo" onClick={() => editor.chain().focus().undo().run()}>↶</button>
      <button type="button" title="Redo" aria-label="Redo" onClick={() => editor.chain().focus().redo().run()}>↷</button>
    </div>
    <input ref={fileInput} type="file" accept={accept} hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); event.target.value = ''; }} />
    {uploading && <div className="editor-uploading"><Spinner /> Uploading attachment…</div>}
    <EditorContent editor={editor} className="editor-content" />
    <div className="editor-footer"><span>{wordCount} {wordCount === 1 ? 'word' : 'words'}</span><span>Autosaved while editing</span></div>
  </div>;
}

function TablePicker({ onInsert }: { onInsert: (rows: number, cols: number) => void }) {
  const pickerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState({ rows: 0, cols: 0 });
  const maxRows = 8;
  const maxCols = 10;

  useEffect(() => {
    function close(event: PointerEvent) { if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) setOpen(false); }
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, []);

  function choose(rows: number, cols: number) {
    onInsert(rows, cols);
    setOpen(false);
    setHovered({ rows: 0, cols: 0 });
  }

  return <div className="table-picker" ref={pickerRef}>
    <button type="button" className="table-picker-trigger" title="Insert table" aria-label="Insert table" aria-expanded={open} onPointerDown={(event) => event.stopPropagation()} onClick={() => setOpen((current) => !current)}>▦</button>
    {open && <div className="table-picker-popover" role="dialog" aria-label="Choose table size" onPointerDown={(event) => event.stopPropagation()}>
      <div className="table-picker-label">{hovered.rows && hovered.cols ? `${hovered.cols} × ${hovered.rows}` : 'Choose table size'}</div>
      <div className="table-picker-grid" role="grid" aria-label="Table dimensions">
        {Array.from({ length: maxRows }, (_, row) => Array.from({ length: maxCols }, (_, col) => {
          const rows = row + 1; const cols = col + 1; const active = rows <= hovered.rows && cols <= hovered.cols;
          return <button key={`${rows}-${cols}`} type="button" role="gridcell" className={active ? 'is-selected' : ''} aria-label={`${cols} columns by ${rows} rows`} onPointerDown={(event) => { event.preventDefault(); setHovered({ rows, cols }); }} onPointerEnter={() => setHovered({ rows, cols })} onPointerUp={() => choose(rows, cols)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(rows, cols); } }} />;
        }))}
      </div>
      <div className="table-picker-help">Drag across the grid, then release</div>
    </div>}
  </div>;
}
