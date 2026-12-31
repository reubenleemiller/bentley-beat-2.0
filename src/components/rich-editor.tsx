'use client';

import { useEffect, useRef, useState } from 'react';
import { Mark, Node as TiptapNode } from '@tiptap/core';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import Highlight from '@tiptap/extension-highlight';
import Table from '@tiptap/extension-table';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import TableRow from '@tiptap/extension-table-row';
import katex from 'katex';
import { icon } from '@fortawesome/fontawesome-svg-core';
import { faXmark } from '@fortawesome/free-solid-svg-icons';
import { Icon } from './icons';
import { AttachmentDialog, type PendingAttachment } from './attachment-dialog';
import { enhanceMaterialLinks } from './material-preview';

const Underline = Mark.create({
  name: 'underline',
  parseHTML() { return [{ tag: 'u' }, { style: 'text-decoration', getAttrs: (value) => value === 'underline' ? {} : false }]; },
  renderHTML() { return ['u', 0]; },
});

const TextColor = Mark.create({
  name: 'textColor',
  addAttributes() { return { color: { default: null } }; },
  parseHTML() { return [{ tag: 'span[style*="color"]' }]; },
  renderHTML({ HTMLAttributes }) { return ['span', { style: `color: ${HTMLAttributes.color}` }, 0]; }
});

const editorFonts = [
  { id: 'times', label: 'Times New Roman' },
  { id: 'arial', label: 'Arial' },
  { id: 'georgia', label: 'Georgia' },
  { id: 'verdana', label: 'Verdana' },
  { id: 'courier', label: 'Courier New' },
  { id: 'calibri', label: 'Calibri' }
] as const;

const FontFamily = Mark.create({
  name: 'fontFamily',
  addAttributes() { return { font: { default: 'times' } }; },
  parseHTML() {
    return editorFonts.map(({ id }) => ({
      tag: 'span.text-font-' + id,
      getAttrs: () => ({ font: id })
    }));
  },
  renderHTML({ mark }) {
    const font = editorFonts.find(({ id }) => id === mark.attrs.font)?.id || 'times';
    return ['span', { class: 'text-font-' + font }, 0];
  }
});

const editorFontSizes = [10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48] as const;

const FontSize = Mark.create({
  name: 'fontSize',
  addAttributes() { return { size: { default: 16 } }; },
  parseHTML() {
    return editorFontSizes.map(size => ({
      tag: 'span.text-size-' + size,
      getAttrs: () => ({ size })
    }));
  },
  renderHTML({ mark }) {
    const size = editorFontSizes.find(value => value === Number(mark.attrs.size)) || 16;
    return ['span', { class: 'text-size-' + size }, 0];
  }
});

const ResizableTableRow = TableRow.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      rowHeight: {
        default: null,
        parseHTML: (element) => Number.parseInt(element.getAttribute('data-row-height') || element.style.height, 10) || null,
        renderHTML: (attributes) => attributes.rowHeight ? { 'data-row-height': attributes.rowHeight, style: `height: ${attributes.rowHeight}px` } : {}
      }
    };
  }
});

const MathNode = TiptapNode.create({
  name: 'math',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      latex: { default: 'x', parseHTML: (element) => element.getAttribute('data-math') || 'x' },
      display: { default: false, parseHTML: (element) => element.getAttribute('data-display') === 'true' }
    };
  },
  parseHTML() { return [{ tag: 'span[data-math]' }]; },
  renderHTML({ node }) { return ['span', { class: `math-formula${node.attrs.display ? ' math-formula-display' : ''}`, 'data-math': node.attrs.latex, ...(node.attrs.display ? { 'data-display': 'true' } : {}) }, node.attrs.latex]; },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('span');
      dom.className = `math-formula${node.attrs.display ? ' math-formula-display' : ''}`; dom.dataset.math = node.attrs.latex; dom.contentEditable = 'false'; dom.setAttribute('aria-label', `Formula ${node.attrs.latex}`);
      katex.render(node.attrs.latex, dom, { throwOnError: false, displayMode: node.attrs.display });
      return { dom, update(updatedNode) { if (updatedNode.type.name !== 'math') return false; dom.className = `math-formula${updatedNode.attrs.display ? ' math-formula-display' : ''}`; dom.dataset.math = updatedNode.attrs.latex; katex.render(updatedNode.attrs.latex, dom, { throwOnError: false, displayMode: updatedNode.attrs.display }); return true; } };
    };
  }
});

const ImageNode = TiptapNode.create({
  name: 'image',
  inline: true,
  group: 'inline',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      src: { default: null },
      alt: { default: null },
      title: { default: null },
      width: { default: null },
      height: { default: null },
      crop: { default: false },
      objectPosition: { default: '50% 50%' }
    };
  },
  parseHTML() {
    return [{
      tag: 'img[src]',
      getAttrs: (dom) => {
        const image = dom as HTMLImageElement;
        const width = Number(image.getAttribute('width') || parseFloat(image.style.width)) || null;
        const height = Number(image.getAttribute('height') || parseFloat(image.style.height)) || null;
        return {
          src: image.getAttribute('src'),
          alt: image.getAttribute('alt'),
          title: image.getAttribute('title'),
          width,
          height,
          crop: image.dataset.crop === 'true' || image.style.objectFit === 'cover',
          objectPosition: image.dataset.objectPosition || image.style.objectPosition || '50% 50%'
        };
      }
    }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const width = Number(node.attrs.width) || null;
    const height = Number(node.attrs.height) || null;
    const style = [
      width ? `width: ${width}px` : '',
      height ? `height: ${height}px` : '',
      width && height ? `object-fit: ${node.attrs.crop ? 'cover' : 'contain'}` : '',
      width && height ? `object-position: ${node.attrs.objectPosition || '50% 50%'}` : ''
    ].filter(Boolean).join('; ');
    return ['img', {
      ...HTMLAttributes,
      ...(width ? { width } : {}),
      ...(height ? { height } : {}),
      ...(node.attrs.crop ? { 'data-crop': 'true' } : {}),
      ...(node.attrs.objectPosition ? { 'data-object-position': node.attrs.objectPosition } : {}),
      ...(style ? { style } : {})
    }];
  },
  addNodeView() {
    return ({ node, getPos, editor }) => {
      let currentNode = node;
      const dom = document.createElement('span');
      const image = document.createElement('img');
      const handle = document.createElement('span');
      dom.className = 'editor-image-node';
      dom.contentEditable = 'false';
      image.className = 'editor-image-node-image';
      handle.className = 'editor-image-resize-handle';
      handle.setAttribute('aria-label', 'Resize image');
      handle.title = 'Drag to resize image';
      dom.append(image, handle);

      function renderImage() {
        image.src = currentNode.attrs.src || '';
        image.alt = currentNode.attrs.alt || '';
        if (currentNode.attrs.title) image.title = currentNode.attrs.title;
        else image.removeAttribute('title');
        const width = Number(currentNode.attrs.width) || null;
        const height = Number(currentNode.attrs.height) || null;
        image.dataset.crop = currentNode.attrs.crop ? 'true' : 'false';
        image.style.objectPosition = currentNode.attrs.objectPosition || '50% 50%';
        image.style.objectFit = width && height ? (currentNode.attrs.crop ? 'cover' : 'contain') : '';
        image.style.width = width ? `${width}px` : '';
        image.style.height = height ? `${height}px` : '';
      }

      handle.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (typeof getPos !== 'function') return;
        const position = getPos();
        const rect = image.getBoundingClientRect();
        const startWidth = rect.width;
        const startHeight = rect.height;
        const ratio = startHeight > 0 ? startHeight / startWidth : 0.66;
        editor.commands.setNodeSelection(position);

        const move = (moveEvent: PointerEvent) => {
          const nextWidth = Math.max(80, Math.round(startWidth + moveEvent.clientX - event.clientX));
          const nextHeight = Math.max(50, Math.round(nextWidth * ratio));
          editor.commands.command(({ tr }) => {
            const selected = tr.doc.nodeAt(position);
            if (!selected || selected.type.name !== 'image') return false;
            tr.setNodeMarkup(position, undefined, { ...selected.attrs, width: nextWidth, height: nextHeight });
            return true;
          });
        };
        const stop = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', stop);
          window.removeEventListener('pointercancel', stop);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', stop, { once: true });
        window.addEventListener('pointercancel', stop, { once: true });
      });

      renderImage();
      return {
        dom,
        selectNode() { dom.classList.add('is-selected'); },
        deselectNode() { dom.classList.remove('is-selected'); },
        update(updatedNode) {
          if (updatedNode.type.name !== 'image') return false;
          currentNode = updatedNode;
          renderImage();
          return true;
        }
      };
    };
  }
});

const FileAttachmentNode = TiptapNode.create({
  name: 'fileAttachment',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return { href: { default: '' }, name: { default: 'Attachment' }, kind: { default: 'file' } };
  },
  parseHTML() {
    return [{
      tag: 'span.file-attachment',
      getAttrs: (dom) => {
        const element = dom as HTMLElement;
        const link = element.querySelector('a');
        return { href: link?.getAttribute('href') || '', name: element.title || link?.textContent || 'Attachment', kind: element.classList.contains('file-attachment-image') ? 'image' : 'file' };
      }
    }];
  },
  renderHTML({ node }) {
    return ['span', { class: 'file-attachment' + (node.attrs.kind === 'image' ? ' file-attachment-image' : ''), title: node.attrs.name },
      ['a', { href: node.attrs.href, target: '_blank', rel: 'noopener noreferrer' }, node.attrs.name]];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement('span');
      const link = document.createElement('a');
      const remove = document.createElement('button');
      dom.contentEditable = 'false';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      remove.type = 'button';
      remove.className = 'file-attachment-remove';
      remove.innerHTML = icon(faXmark).html.join('');
      remove.addEventListener('mousedown', event => event.preventDefault());
      remove.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        if (typeof getPos === 'function') {
          const pos = getPos();
          if (typeof pos === 'number') editor.chain().focus().deleteRange({ from: pos, to: pos + 1 }).run();
        }
      });
      const render = (current: typeof node) => {
        dom.className = 'file-attachment' + (current.attrs.kind === 'image' ? ' file-attachment-image' : '');
        dom.title = current.attrs.name;
        link.href = current.attrs.href;
        link.textContent = current.attrs.name;
        remove.setAttribute('aria-label', 'Remove ' + current.attrs.name);
        remove.title = 'Remove attachment';
        if (dom.contains(link)) enhanceMaterialLinks(dom);
      };
      render(node);
      dom.append(link, remove);
      enhanceMaterialLinks(dom);
      return { dom, ignoreMutation: () => true, update(updated) {
        if (updated.type.name !== 'fileAttachment') return false;
        render(updated);
        return true;
      } };
    };
  }
});

function uploadEditorFile(file: File, progress: (percent: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', '/api/uploads');
    request.upload.onprogress = event => {
      if (event.lengthComputable) progress(Math.min(99, Math.round(event.loaded / event.total * 100)));
    };
    request.onerror = () => reject(new Error('Unable to reach the upload service.'));
    request.onload = () => {
      let data: { error?: string; attachment?: { url: string } } = {};
      try { data = JSON.parse(request.responseText); } catch { /* Report the upload failure below. */ }
      if (request.status < 200 || request.status >= 300 || !data.attachment?.url) {
        reject(new Error(data.error || 'Unable to upload this file.'));
      } else { progress(100); resolve(data.attachment.url); }
    };
    const form = new FormData();
    form.append('file', file);
    progress(0);
    request.send(form);
  });
}

export function RichEditor({ onChange, initialContent = '<p></p>', autosave = false, saveStatus }: {
  onChange?: (html: string) => void; initialContent?: string;
  autosave?: boolean; saveStatus?: "saving" | "saved" | "device" | "error";
}) {
  const [attachmentDialog, setAttachmentDialog] = useState<{ imagesOnly: boolean; files: File[] } | null>(null);
  const attachmentSelection = useRef<{ from: number; to: number } | null>(null);
  const uploadedFiles = useRef(new WeakMap<File, string>());
  const [fileHover, setFileHover] = useState(false);
  const [wordCount, setWordCount] = useState(0);
  const [mathOpen, setMathOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const linkSelection = useRef<{ from: number; to: number } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [moreTools, setMoreTools] = useState(false);
  const [sourceMode, setSourceMode] = useState(false);
  const [sourceHtml, setSourceHtml] = useState("");
  const editorWrap = useRef<HTMLDivElement>(null);
  const [toolbarWidth, setToolbarWidth] = useState(1000);
  const [imageSelection, setImageSelection] = useState<{ pos: number; attrs: Record<string, unknown> } | null>(null);
  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      TextColor,
      FontFamily,
      FontSize,
      Highlight.configure({ multicolor: true }),
      MathNode,
      ImageNode,
      FileAttachmentNode,
      Link.configure({ openOnClick: false, autolink: true, linkOnPaste: true }),
      Table.configure({ resizable: true, allowTableNodeSelection: true, HTMLAttributes: { class: 'editor-table' } }),
      ResizableTableRow,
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

  useEffect(() => {
    const element = editorWrap.current;
    if (!element) return;
    const update = () => setToolbarWidth(element.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    const updateImageSelection = () => {
      const selection = editor.state.selection;
      const selectedNode = 'node' in selection ? (selection as unknown as { node?: { type: { name: string }; attrs: Record<string, unknown> } }).node : null;
      if (selectedNode?.type.name === 'image') setImageSelection({ pos: selection.from, attrs: selectedNode.attrs });
      else setImageSelection(null);
    };
    updateImageSelection();
    editor.on('selectionUpdate', updateImageSelection);
    editor.on('transaction', updateImageSelection);
    return () => {
      editor.off('selectionUpdate', updateImageSelection);
      editor.off('transaction', updateImageSelection);
    };
  }, [editor]);

  if (!editor) return <div className="editor-wrap"><div className="editor-content">Loading editor…</div></div>;

  const run = (action: () => boolean) => { action(); };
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
  const renderTool = (tool: (typeof tools)[number]) => <button type="button" key={tool.title} title={tool.title} aria-label={tool.title} aria-pressed={tool.active} className={`${tool.active ? 'is-active ' : ''}${tool.className}`} onMouseDown={event => event.preventDefault()} onClick={tool.action}><Icon name={({ Bold: "bold", Italic: "italic", Underline: "underline", Strikethrough: "strike", Heading: "heading", "Bullet list": "bullets", "Numbered list": "numbers", Quote: "quote" } as Record<string, string>)[tool.title]} size={14} /></button>;
  function toggleSource() {
    if (!editor) return;
    if (sourceMode) {
      editor.commands.setContent(sourceHtml, true);
      setSourceMode(false);
    } else {
      setSourceHtml(editor.getHTML());
      setSourceMode(true);
      setMoreTools(false);
    }
  }

  function openAttachments(imagesOnly = false, files: File[] = []) {
    if (!editor) return;
    attachmentSelection.current = { from: editor.state.selection.from, to: editor.state.selection.to };
    setAttachmentDialog({ imagesOnly, files });
  }

  async function insertAttachments(items: PendingAttachment[], onProgress: (index: number, percent: number) => void) {
    if (!editor) return;
    const content: any[] = [];
    for (const [index, item] of items.entries()) {
      let url = item.url;
      if (item.file) {
        url = uploadedFiles.current.get(item.file);
        if (!url) {
          url = await uploadEditorFile(item.file, percent => onProgress(index, percent));
          uploadedFiles.current.set(item.file, url);
        } else onProgress(index, 100);
      }
      if (!url) continue;
      content.push({ type: 'fileAttachment', attrs: { href: url, name: item.name, kind: item.file?.type.startsWith('image/') ? 'image' : 'file' } });
      content.push({ type: 'text', text: ' ' });
    }
    const chain = editor.chain().focus();
    if (attachmentSelection.current) chain.setTextSelection(attachmentSelection.current);
    chain.insertContent(content).run();
  }

  function openTableMenu(event: React.MouseEvent<HTMLDivElement>) {
    if (!(event.target as HTMLElement).closest('td, th')) { setContextMenu(null); return; }
    event.preventDefault();
    setContextMenu({ x: Math.max(8, Math.min(event.clientX, window.innerWidth - 230)), y: Math.max(8, Math.min(event.clientY, window.innerHeight - 270)) });
  }

  function tableCommand(command: () => boolean) { command(); setContextMenu(null); }

  function resizeSelectedColumn(delta: number) {
    const currentEditor = editor;
    if (!currentEditor) return;
    const attrs = currentEditor.getAttributes(currentEditor.isActive('tableHeader') ? 'tableHeader' : 'tableCell');
    const current = Array.isArray(attrs.colwidth) ? Number(attrs.colwidth[0]) : 140;
    const width = Math.max(70, Math.min(640, (Number.isFinite(current) && current > 0 ? current : 140) + delta));
    currentEditor.chain().focus().setCellAttribute('colwidth', [width]).run();
  }

  function resizeSelectedRow(delta: number) {
    const currentEditor = editor;
    if (!currentEditor) return;
    const current = Number(currentEditor.getAttributes('tableRow').rowHeight) || 42;
    const height = Math.max(30, Math.min(360, current + delta));
    currentEditor.commands.command(({ state, tr }) => {
      for (let depth = state.selection.$from.depth; depth > 0; depth--) {
        const node = state.selection.$from.node(depth);
        if (node.type.name !== 'tableRow') continue;
        tr.setNodeMarkup(state.selection.$from.before(depth), undefined, { ...node.attrs, rowHeight: height });
        return true;
      }
      return false;
    });
  }

  function updateImageAttributes(attributes: Record<string, unknown>) {
    if (!editor || !imageSelection) return;
    editor.commands.command(({ tr }) => {
      const node = tr.doc.nodeAt(imageSelection.pos);
      if (!node || node.type.name !== 'image') return false;
      tr.setNodeMarkup(imageSelection.pos, undefined, { ...node.attrs, ...attributes });
      return true;
    });
  }

  function toggleImageCrop() {
    if (!editor || !imageSelection) return;
    const currentCrop = imageSelection.attrs.crop === true;
    if (currentCrop) {
      updateImageAttributes({ crop: false, width: null, height: null, objectPosition: '50% 50%' });
      return;
    }
    const dom = editor.view.nodeDOM(imageSelection.pos) as HTMLElement | null;
    const image = dom?.querySelector('img') || (dom?.tagName === 'IMG' ? dom : null);
    const width = Math.max(80, Math.round(image?.getBoundingClientRect().width || Number(imageSelection.attrs.width) || 320));
    const height = Math.max(50, Math.round(width * 0.66));
    updateImageAttributes({ crop: true, width, height, objectPosition: '50% 50%' });
  }

  function openLinkEditor() {
    if (!editor) return;
    linkSelection.current = { from: editor.state.selection.from, to: editor.state.selection.to };
    setLinkOpen(true);
  }

  function handleEditorKeyDown(event: React.KeyboardEvent) {
    const currentEditor = editor;
    if (!currentEditor || event.key !== 'Tab' || (!currentEditor.isActive('tableCell') && !currentEditor.isActive('tableHeader'))) return;
    event.preventDefault();
    if (event.shiftKey) currentEditor.chain().focus().goToPreviousCell().run();
    else if (!currentEditor.chain().focus().goToNextCell().run()) currentEditor.chain().focus().addRowAfter().goToNextCell().run();
  }

  const compactToolbar = toolbarWidth < 735;
  const narrowToolbar = toolbarWidth < 585;
  const hideSelectors = toolbarWidth < 510;
  const attachmentTools = <>
    <button type="button" title="Add link" aria-label="Add link" onClick={openLinkEditor}><Icon name="link" size={14} /></button>
    <button type="button" title="Attach an image" aria-label="Attach an image" onClick={() => openAttachments(true)}><Icon name="image" size={14} /></button>
    <button type="button" title="Add files or Google Drive attachments" aria-label="Add files or Google Drive attachments" onClick={() => openAttachments()}><Icon name="file" size={14} /></button>
  </>;
  const fontSelector = <span className="editor-select-wrap">
    <select className="editor-font-select" aria-label="Text font" title="Text font"
      value={editor.getAttributes('fontFamily').font || 'times'}
      onChange={event => editor.chain().focus().setMark('fontFamily', { font: event.target.value }).run()}>
      {editorFonts.map(font => <option key={font.id} value={font.id}>{font.label}</option>)}
    </select><Icon name="chevronDown" size={11} />
  </span>;
  const sizeSelector = <span className="editor-select-wrap">
    <select className="editor-size-select" aria-label="Font size" title="Font size"
      value={editor.getAttributes('fontSize').size || 16}
      onChange={event => editor.chain().focus().setMark('fontSize', { size: Number(event.target.value) }).run()}>
      {editorFontSizes.map(size => <option key={size} value={size}>{size} px</option>)}
    </select><Icon name="chevronDown" size={11} />
  </span>;
  const historyTools = <>
    <button type="button" title="Undo" aria-label="Undo" onClick={() => editor.chain().focus().undo().run()}><Icon name="undo" size={14} /></button>
    <button type="button" title="Redo" aria-label="Redo" onClick={() => editor.chain().focus().redo().run()}><Icon name="redo" size={14} /></button>
  </>;
  return <div className={expanded ? 'editor-expand-backdrop' : undefined}>
  <div ref={editorWrap} className={`editor-wrap ${expanded ? 'editor-expanded' : ''} ${compactToolbar ? 'editor-compact-toolbar' : ''}`}>
    <div className="editor-toolbar-top"><span className="editor-toolbar-title">Message</span><span className="editor-toolbar-hint">Rich text <button type="button" className="editor-expand-btn" onClick={() => setExpanded((current) => !current)} aria-label={expanded ? 'Exit expanded editor' : 'Expand editor'} title={expanded ? 'Exit expanded editor' : 'Expand editor'}><Icon name={expanded ? "compress" : "expand"} size={14} /></button></span></div>
    <div className="editor-tools editor-main-tools" role="toolbar" aria-label="Formatting tools">
      {!sourceMode && <>
        {[0, 1, 2].map(index => renderTool(tools[index]))}
        {!narrowToolbar && [5, 6].map(index => renderTool(tools[index]))}
        {!compactToolbar && <><span className="editor-divider" />{attachmentTools}</>}
        {!hideSelectors && <>{fontSelector}{sizeSelector}</>}
        <span className="editor-divider" />{historyTools}
        <button type="button" className={"editor-more-trigger " + (moreTools ? "is-active" : "")} aria-expanded={moreTools}
          onMouseDown={event => event.preventDefault()} onClick={() => setMoreTools(value => !value)}><Icon name="more" size={14} /> More</button>
      </>}
      <button type="button" title="Edit HTML" aria-label="Edit HTML" aria-pressed={sourceMode} className={sourceMode ? "is-active" : ""} onClick={toggleSource}><Icon name="code" size={15} /></button>
    </div>
    {moreTools && !sourceMode && <div className="editor-tools editor-more-tools" role="toolbar" aria-label="More formatting tools">
      {narrowToolbar && [5, 6].map(index => renderTool(tools[index]))}
      {[3, 4, 7].map(index => renderTool(tools[index]))}
      {compactToolbar && attachmentTools}
      {hideSelectors && <>{fontSelector}{sizeSelector}</>}
      <button type="button" title="Insert formula" aria-label="Insert formula" onClick={() => setMathOpen(true)}><Icon name="formula" size={14} /></button>
      <span className="editor-divider" />
      <input className="editor-color-input" type="color" defaultValue="#238985" title="Text color" aria-label="Text color" onMouseDown={(event) => event.preventDefault()} onChange={(event) => editor.chain().focus().setMark('textColor', { color: event.target.value }).run()} />
      <HighlightPicker editor={editor} />
      <TablePicker onInsert={(rows, cols) => editor.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run()} />
    </div>}
    {imageSelection && <div className="editor-image-controls" role="toolbar" aria-label="Image controls">
      <span className="editor-image-controls-title">Image</span>
      <label>Width <input type="number" min="80" max="2400" value={Number(imageSelection.attrs.width) || ''} onChange={(event) => updateImageAttributes({ width: event.target.value ? Math.max(80, Number(event.target.value)) : null })} /></label>
      <label>Height <input type="number" min="50" max="2400" value={Number(imageSelection.attrs.height) || ''} onChange={(event) => updateImageAttributes({ height: event.target.value ? Math.max(50, Number(event.target.value)) : null })} /></label>
      <button type="button" className={imageSelection.attrs.crop === true ? 'is-active' : ''} onClick={toggleImageCrop}>{imageSelection.attrs.crop === true ? 'Use full image' : 'Crop image'}</button>
      {imageSelection.attrs.crop === true && <div className="editor-image-position" aria-label="Crop position">
        {(['25% 25%', '50% 50%', '75% 75%'] as const).map((position) => <button type="button" key={position} className={imageSelection.attrs.objectPosition === position ? 'is-active' : ''} onClick={() => updateImageAttributes({ objectPosition: position })}>{position === '25% 25%' ? 'Top left' : position === '75% 75%' ? 'Bottom right' : 'Center'}</button>)}
      </div>}
    </div>}
    {sourceMode && <div className="editor-source-wrap"><textarea className="editor-source" aria-label="HTML source" spellCheck={false} value={sourceHtml}
      onChange={event => { setSourceHtml(event.target.value); onChange?.(event.target.value); }}
      onKeyDown={event => {
        if (event.key !== "Tab") return;
        event.preventDefault();
        const input = event.currentTarget;
        const start = input.selectionStart;
        const next = sourceHtml.slice(0, start) + "  " + sourceHtml.slice(input.selectionEnd);
        setSourceHtml(next);
        onChange?.(next);
        requestAnimationFrame(() => { input.selectionStart = input.selectionEnd = start + 2; });
      }} /></div>}
    <div className={`editor-content-shell ${fileHover ? 'editor-file-hover' : ''}`} hidden={sourceMode} onContextMenu={openTableMenu} onClick={() => contextMenu && setContextMenu(null)}
      onDragOver={event => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setFileHover(true); } }}
      onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setFileHover(false); }}
      onDropCapture={event => { if (event.dataTransfer.files.length) { event.preventDefault(); event.stopPropagation(); setFileHover(false); openAttachments(false, Array.from(event.dataTransfer.files)); } }}>
      {fileHover && <div className="editor-drop-hint">Drop files to add them</div>}
      <EditorContent editor={editor} className="editor-content" onKeyDown={handleEditorKeyDown} />
    </div>
    {attachmentDialog && <AttachmentDialog imagesOnly={attachmentDialog.imagesOnly} initialFiles={attachmentDialog.files} onClose={() => setAttachmentDialog(null)} onInsert={insertAttachments} />}
    {contextMenu && <TableContextMenu x={contextMenu.x} y={contextMenu.y} onClose={() => setContextMenu(null)} commands={{ addRowBefore: () => tableCommand(() => editor.chain().focus().addRowBefore().run()), addRowAfter: () => tableCommand(() => editor.chain().focus().addRowAfter().run()), addColumnBefore: () => tableCommand(() => editor.chain().focus().addColumnBefore().run()), addColumnAfter: () => tableCommand(() => editor.chain().focus().addColumnAfter().run()), makeColumnNarrower: () => { resizeSelectedColumn(-24); setContextMenu(null); }, makeColumnWider: () => { resizeSelectedColumn(24); setContextMenu(null); }, makeRowShorter: () => { resizeSelectedRow(-12); setContextMenu(null); }, makeRowTaller: () => { resizeSelectedRow(12); setContextMenu(null); }, deleteRow: () => tableCommand(() => editor.chain().focus().deleteRow().run()), deleteColumn: () => tableCommand(() => editor.chain().focus().deleteColumn().run()), deleteTable: () => tableCommand(() => editor.chain().focus().deleteTable().run()) }} />}
    {linkOpen && <LinkEditor onClose={() => setLinkOpen(false)} onInsert={({ url, label }) => { const selection = linkSelection.current; const chain = editor.chain().focus(); if (selection) chain.setTextSelection(selection); if (label.trim()) chain.insertContent({ type: 'text', text: label.trim(), marks: [{ type: 'link', attrs: { href: url } }] }).run(); else chain.setLink({ href: url }).run(); setLinkOpen(false); }} />}
    {mathOpen && <MathEditor onClose={() => setMathOpen(false)} onInsert={({ latex, display }) => { editor.chain().focus().insertContent({ type: 'math', attrs: { latex, display } }).run(); setMathOpen(false); }} />}
    <div className="editor-footer"><span>{wordCount} {wordCount === 1 ? 'word' : 'words'}</span>{autosave && <EditorSaveDot status={saveStatus} />}</div>
  </div>
  </div>;
}

function EditorSaveDot({ status }: { status?: "saving" | "saved" | "device" | "error" }) {
  const failed = status === "device" || status === "error";
  const label = status === "saving" ? "Saving..." : status === "device" ? "Saved locally" : status === "error" ? "Unable to save" : "Saved";
  return <span className={`editor-save-dot ${status === "saving" ? "is-saving" : failed ? "is-failed" : ""}`}
    role="status" title={status === "device" ? "Could not sync. Saved on this device." : label}>
    <span className="editor-save-indicator" aria-hidden="true" />{label}
  </span>;
}

function HighlightPicker({ editor }: { editor: any }) {
  const [open, setOpen] = useState(false);
  const colors = [
    ['#fff2a8', 'Yellow'], ['#ffd6a5', 'Orange'], ['#ffc6d9', 'Pink'], ['#d7c8ff', 'Purple'],
    ['#bdeeff', 'Blue'], ['#bfe9d4', 'Green'], ['#d9f0c1', 'Lime'], ['#e5e7eb', 'Grey']
  ];
  return <div className="highlight-picker">
    <button type="button" className={`format-highlight ${editor.isActive('highlight') ? 'is-active' : ''}`} title="Highlight color" aria-label="Highlight color" aria-expanded={open} onClick={() => setOpen((current) => !current)}><Icon name="highlight" size={14} /></button>
    {open && <div className="highlight-picker-popover" role="dialog" aria-label="Choose highlight color">
      <span>Highlight</span><div className="highlight-swatch-grid">{colors.map(([color, label]) => <button key={color} type="button" title={label} aria-label={`${label} highlight`} className="highlight-swatch" style={{ background: color }} onMouseDown={(event) => event.preventDefault()} onClick={() => { editor.chain().focus().toggleHighlight({ color }).run(); setOpen(false); }} />)}</div>
      <button type="button" className="highlight-clear" onClick={() => { editor.chain().focus().unsetHighlight().run(); setOpen(false); }}>Remove highlight</button>
    </div>}
  </div>;
}

function LinkEditor({ onClose, onInsert }: { onClose: () => void; onInsert: (input: { url: string; label: string }) => void }) {
  const [url, setUrl] = useState('https://');
  const [label, setLabel] = useState('');
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="modal link-editor-modal" role="dialog" aria-modal="true"><div className="modal-header"><div><h2>Insert link</h2><p>Add a web address and choose the text staff will see.</p></div><button type="button" className="modal-close" onClick={onClose} aria-label="Close link dialog"><Icon name="close" size={18} /></button></div><div className="modal-body"><div className="form-group"><label className="form-label" htmlFor="rich-editor-link-label">Text to display</label><input id="rich-editor-link-label" className="form-input" value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Optional — keeps selected text if blank" autoFocus /></div><div className="form-group"><label className="form-label" htmlFor="rich-editor-link-url">Link URL</label><input id="rich-editor-link-url" className="form-input" type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com" required /></div></div><div className="modal-footer"><button type="button" className="secondary-btn" onClick={onClose}>Cancel</button><button type="button" className="primary-btn" disabled={!url.trim() || url.trim() === 'https://'} onClick={() => onInsert({ url: url.trim(), label })}>Insert link</button></div></div></div>;
}

function TablePicker({ onInsert }: { onInsert: (rows: number, cols: number) => void }) {
  const pickerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState({ rows: 0, cols: 0 });
  const [visibleRows, setVisibleRows] = useState(5);
  const [visibleCols, setVisibleCols] = useState(5);
  const [popoverPosition, setPopoverPosition] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    function close(event: PointerEvent) { if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) { setOpen(false); setHovered({ rows: 0, cols: 0 }); setVisibleRows(5); setVisibleCols(5); } }
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, []);

  useEffect(() => {
    if (!open) { setPopoverPosition(null); return; }
    function positionPopover() {
      const trigger = pickerRef.current?.querySelector<HTMLButtonElement>('.table-picker-trigger');
      const popover = popoverRef.current;
      if (!trigger || !popover) return;
      const triggerRect = trigger.getBoundingClientRect();
      const margin = 12;
      const left = Math.max(margin, Math.min(triggerRect.left + triggerRect.width / 2 - popover.offsetWidth / 2, window.innerWidth - popover.offsetWidth - margin));
      const below = triggerRect.bottom + 8;
      const top = below + popover.offsetHeight <= window.innerHeight - margin ? below : Math.max(margin, triggerRect.top - popover.offsetHeight - 8);
      setPopoverPosition({ top, left });
    }
    const frame = window.requestAnimationFrame(positionPopover);
    window.addEventListener('resize', positionPopover);
    return () => { window.cancelAnimationFrame(frame); window.removeEventListener('resize', positionPopover); };
  }, [open, visibleRows, visibleCols, hovered.rows, hovered.cols]);

  function choose(rows: number, cols: number) {
    onInsert(rows, cols);
    setOpen(false);
    setHovered({ rows: 0, cols: 0 });
    setVisibleRows(5);
    setVisibleCols(5);
  }

  function hoverCell(rows: number, cols: number) {
    setHovered({ rows, cols });
    if (rows === visibleRows) setVisibleRows((current) => current + 1);
    if (cols === visibleCols) setVisibleCols((current) => current + 1);
  }

  return <div className="table-picker" ref={pickerRef}>
    <button type="button" className="table-picker-trigger" title="Insert table" aria-label="Insert table" aria-expanded={open} onPointerDown={(event) => event.stopPropagation()} onClick={() => setOpen((current) => !current)}><Icon name="table" size={14} /></button>
    {open && <div ref={popoverRef} className="table-picker-popover" role="dialog" aria-label="Choose table size" onPointerDown={(event) => event.stopPropagation()} onPointerLeave={() => { setHovered({ rows: 0, cols: 0 }); setVisibleRows(5); setVisibleCols(5); }} style={{ position: 'fixed', top: popoverPosition?.top ?? 0, left: popoverPosition?.left ?? 0, visibility: popoverPosition ? 'visible' : 'hidden' }}>
      <div className="table-picker-label">{hovered.rows && hovered.cols ? `${hovered.cols} × ${hovered.rows}` : 'Choose table size'}</div>
      <div className="table-picker-grid" role="grid" aria-label="Table dimensions" style={{ gridTemplateColumns: `repeat(${visibleCols}, 16px)` }}>
        {Array.from({ length: visibleRows }, (_, row) => Array.from({ length: visibleCols }, (_, col) => {
          const rows = row + 1; const cols = col + 1; const active = rows <= hovered.rows && cols <= hovered.cols;
          return <button key={`${rows}-${cols}`} type="button" role="gridcell" className={active ? 'is-selected' : ''} aria-label={`${cols} columns by ${rows} rows`} onPointerDown={(event) => { event.preventDefault(); hoverCell(rows, cols); }} onPointerEnter={() => hoverCell(rows, cols)} onPointerUp={() => choose(rows, cols)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(rows, cols); } }} />;
        }))}
      </div>
      <div className="table-picker-help">Drag across the grid, then release</div>
    </div>}
  </div>;
}

function TableContextMenu({ x, y, onClose, commands }: { x: number; y: number; onClose: () => void; commands: Record<string, () => void> }) {
  const items = [
    ['addRowBefore', 'Insert row above'], ['addRowAfter', 'Insert row below'],
    ['addColumnBefore', 'Insert column left'], ['addColumnAfter', 'Insert column right'],
    ['makeColumnNarrower', 'Make selected column narrower'], ['makeColumnWider', 'Make selected column wider'],
    ['makeRowShorter', 'Make selected row shorter'], ['makeRowTaller', 'Make selected row taller'],
    ['deleteRow', 'Delete row'], ['deleteColumn', 'Delete column'], ['deleteTable', 'Delete table']
  ] as const;
  return <div className="table-context-menu" role="menu" style={{ left: x, top: y }} onMouseDown={(event) => event.preventDefault()}>{items.map(([key, label]) => <button key={key} type="button" role="menuitem" onClick={() => { commands[key](); onClose(); }}>{label}</button>)}</div>;
}

function MathEditor({ onClose, onInsert }: { onClose: () => void; onInsert: (input: { latex: string; display: boolean }) => void }) {
  const [latex, setLatex] = useState('\\frac{a}{b}');
  const [display, setDisplay] = useState(false);
  const templates = [
    ['Fraction', '\\frac{a}{b}'], ['Power', 'x^{2}'], ['Root', '\\sqrt{x}'], ['Sum', '\\sum_{i=1}^{n} i'],
    ['Integral', '\\int_a^b f(x)\\,dx'], ['Matrix', '\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}'], ['Greek', '\\alpha + \\beta = \\gamma']
  ];
  let preview = '';
  try { preview = katex.renderToString(latex || 'x', { throwOnError: false, displayMode: display }); } catch { preview = '<span class="katex-error">Invalid formula</span>'; }
  return <div className="math-editor-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="math-editor-dialog" role="dialog" aria-modal="true" aria-labelledby="math-editor-title"><div className="modal-header"><div><h2 id="math-editor-title">Formula builder</h2><p>Use a template or write KaTeX, then check the live preview.</p></div><button type="button" className="modal-close" onClick={onClose} aria-label="Close formula editor"><Icon name="close" size={18} /></button></div><div className="math-editor-body"><div className="math-template-grid">{templates.map(([label, value]) => <button key={label} type="button" onClick={() => setLatex(value)}>{label}</button>)}</div><label className="form-label" htmlFor="math-editor-input">KaTeX</label><textarea id="math-editor-input" className="form-input math-editor-input" value={latex} onChange={(event) => setLatex(event.target.value)} rows={4} autoFocus placeholder="e.g. \\sum_{i=1}^{n} i" /><label className="math-display-toggle"><input type="checkbox" checked={display} onChange={(event) => setDisplay(event.target.checked)} /> Display as a centred equation</label><div className="math-preview" dangerouslySetInnerHTML={{ __html: preview }} /></div><div className="modal-footer"><button type="button" className="secondary-btn" onClick={onClose}>Cancel</button><button type="button" className="primary-btn" onClick={() => onInsert({ latex: latex.trim() || 'x', display })} disabled={!latex.trim()}>Insert formula</button></div></div></div>;
}
