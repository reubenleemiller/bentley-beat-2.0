'use client';

import { useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { Icon } from './icons';

export function RichEditor({ onChange }: { onChange?: (html: string) => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [accept, setAccept] = useState('image/*,.pdf,.doc,.docx');
  const [uploading, setUploading] = useState(false);
  const editor = useEditor({
    extensions: [
      StarterKit,
      Link.configure({ openOnClick: false }),
      Placeholder.configure({ placeholder: 'Share an update, question, or useful resource with your colleagues…' })
    ],
    content: '<p></p>',
    immediatelyRender: false,
    onUpdate: ({ editor: current }) => onChange?.(current.getHTML())
  });

  if (!editor) return <div className="editor-wrap"><div className="editor-content">Loading editor…</div></div>;

  const tools = [
    { label: 'B', title: 'Bold', action: () => editor.chain().focus().toggleBold().run(), active: editor.isActive('bold') },
    { label: 'I', title: 'Italic', action: () => editor.chain().focus().toggleItalic().run(), active: editor.isActive('italic') },
    { label: 'U', title: 'Underline-like emphasis', action: () => editor.chain().focus().toggleStrike().run(), active: editor.isActive('strike') },
    { label: 'H', title: 'Heading', action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(), active: editor.isActive('heading', { level: 2 }) },
    { label: '•', title: 'Bullet list', action: () => editor.chain().focus().toggleBulletList().run(), active: editor.isActive('bulletList') },
    { label: '1.', title: 'Numbered list', action: () => editor.chain().focus().toggleOrderedList().run(), active: editor.isActive('orderedList') },
    { label: '“', title: 'Quote', action: () => editor.chain().focus().toggleBlockquote().run(), active: editor.isActive('blockquote') },
    { label: '↗', title: 'Add link', action: () => { const url = window.prompt('Paste a link'); if (url) editor.chain().focus().setLink({ href: url }).run(); }, active: editor.isActive('link') }
  ];

  async function upload(file: File) {
    setUploading(true);
    const form = new FormData(); form.append('file', file);
    const response = await fetch('/api/uploads', { method: 'POST', body: form });
    const data = await response.json();
    if (response.ok) editor?.chain().focus().insertContent(`<p><a href="${data.attachment.url}" target="_blank" rel="noopener noreferrer">${file.name}</a></p>`).run();
    setUploading(false);
  }

  return <div className="editor-wrap">
    <div className="editor-tools">
      {tools.map((tool) => <button type="button" key={tool.title} title={tool.title} className={tool.active ? 'is-active' : ''} onClick={tool.action}>{tool.label}</button>)}
      <span style={{ width: 1, height: 18, background: '#dce5e2', margin: '0 4px' }} />
      <button type="button" title="Attach an image" onClick={() => { setAccept('image/*'); fileInput.current?.click(); }} disabled={uploading}><Icon name="image" size={14} /></button>
      <button type="button" title="Attach a document" onClick={() => { setAccept('.pdf,.doc,.docx'); fileInput.current?.click(); }} disabled={uploading}><Icon name="file" size={14} /></button>
      <button type="button" title="Undo" onClick={() => editor.chain().focus().undo().run()}>↶</button>
      <button type="button" title="Redo" onClick={() => editor.chain().focus().redo().run()}>↷</button>
    </div>
    <input ref={fileInput} type="file" accept={accept} hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); event.target.value = ''; }} />
    {uploading && <div style={{ padding: '5px 12px', color: '#718087', fontSize: 10 }}>Uploading attachment…</div>}
    <EditorContent editor={editor} className="editor-content" />
  </div>;
}
