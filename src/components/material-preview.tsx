"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { icon } from "@fortawesome/fontawesome-svg-core";
import { faDownload } from "@fortawesome/free-solid-svg-icons";

type Material = { url: string; name: string };
type Preview = { kind: "image" | "pdf" | "text" | "sheets" | "external" | "unsupported"; text?: string; sheets?: Array<{ name: string; rows: string[][] }> };

function isDriveLink(href: string) {
  const url = new URL(href, location.href);
  return url.protocol === "https:" && ["drive.google.com", "docs.google.com"].includes(url.hostname);
}

function drivePreviewUrl(href: string) {
  const url = new URL(href, location.href);
  const id = url.pathname.match(/\/d\/([^/]+)/)?.[1] || url.searchParams.get("id");
  if (!id) return href;
  if (url.hostname === "docs.google.com") {
    const kind = url.pathname.split("/")[1];
    if (["document", "spreadsheets", "presentation"].includes(kind))
      return "https://docs.google.com/" + kind + "/d/" + encodeURIComponent(id) + "/preview";
  }
  return "https://drive.google.com/file/d/" + encodeURIComponent(id) + "/preview";
}

function materialFor(link: HTMLAnchorElement): Material | null {
  const href = link.getAttribute("href");
  if (!href) return null;
  const attachment = link.closest(".file-attachment");
  let url: URL;
  try { url = new URL(href, window.location.href); } catch { return null; }
  const uploaded = /^\/api\/uploads\/[a-f\d]{24}\/?$/i.test(url.pathname);
  const localImage = Boolean(attachment && href.startsWith("data:image/"));
  const drive = Boolean(attachment && isDriveLink(href));
  const localAttachment = Boolean(attachment && url.origin === location.origin && /^https?:$/.test(url.protocol) && href !== "#");
  if (!uploaded && !localImage && !drive && !localAttachment) return null;
  return { url: uploaded ? url.pathname + url.search : href, name: attachment?.getAttribute("title") || link.textContent?.trim() || "Uploaded material" };
}

// Render the control with the attachment HTML so it survives React renders.
export function withMaterialDownloadLinks(html: string) {
  const downloadIcon = icon(faDownload).html.join("");
  return html.replace(/<span\b[^>]*>[\s\S]*?<\/span>/gi, span => {
    const opening = span.match(/^<span\b[^>]*>/i)?.[0] || "";
    const classes = opening.match(/\bclass\s*=\s*["']([^"']*)["']/i)?.[1].split(/\s+/) || [];
    if (!classes.includes("file-attachment") || !/<a\b[^>]*\bhref\s*=/i.test(span) || span.includes("data-material-download") || /(?:drive|docs)\.google\.com/i.test(span)) return span;
    return span.replace(/<\/span>$/i, '<a href="#" class="material-download-icon" data-material-download="true" aria-label="Download material" title="Download material">' + downloadIcon + '</a></span>');
  });
}

// Add a separate download control alongside attachment links in rendered messages.
export function enhanceMaterialLinks(root: ParentNode) {
  const spans = Array.from(root.querySelectorAll<HTMLElement>(".file-attachment"));
  if (root instanceof HTMLElement && root.matches(".file-attachment")) spans.unshift(root);
  spans.forEach(span => {
    const link = span.querySelector("a");
    if (!link || !materialFor(link) || isDriveLink(link.href) || span.querySelector("[data-material-download]")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "material-download-icon";
    button.dataset.materialDownload = "true";
    button.setAttribute("aria-label", "Download " + (span.title || link.textContent || "material"));
    button.title = "Download material";
    button.innerHTML = icon(faDownload).html.join("");
    span.appendChild(button);
  });
}

async function readMaterial(response: Response, progress?: (value: number) => void): Promise<Blob> {
  if (!response.ok) throw new Error("Unable to load this material.");
  const total = Number(response.headers.get("content-length"));
  if (!response.body) return response.blob();
  const reader = response.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let received = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(new Uint8Array(value));
    received += value.byteLength;
    if (total > 0) progress?.(Math.min(99, Math.floor(received / total * 100)));
  }
  progress?.(100);
  return new Blob(chunks, { type: response.headers.get("content-type") || "application/octet-stream" });
}

async function makePreview(blob: Blob, name: string): Promise<Preview> {
  const type = blob.type.split(";")[0];
  if (type.startsWith("image/")) return { kind: "image" };
  if (type === "application/pdf") return { kind: "pdf" };
  const extension = name.split(".").pop()?.toLowerCase();
  if (extension === "xlsx" || extension === "xls" || type.includes("spreadsheet")) {
    const XLSX = await import("xlsx");
    const book = XLSX.read(await blob.arrayBuffer(), { type: "array" });
    return { kind: "sheets", sheets: book.SheetNames.map(sheet => ({
      name: sheet,
      rows: XLSX.utils.sheet_to_json<string[]>(book.Sheets[sheet], { header: 1, raw: false, defval: "" }).slice(0, 500).map(row => row.map(String))
    })) };
  }
  if (extension === "docx" || extension === "pptx" || type.includes("wordprocessingml") || type.includes("presentationml")) {
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const paths = Object.keys(zip.files).filter(path => /^word\/document\.xml$|^ppt\/slides\/slide\d+\.xml$/.test(path))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const sections = await Promise.all(paths.map(async path => {
      const xml = new DOMParser().parseFromString(await zip.files[path].async("text"), "application/xml");
      const paragraphs = Array.from(xml.getElementsByTagNameNS("*", "p"));
      return paragraphs.map(p => Array.from(p.getElementsByTagNameNS("*", "t")).map(t => t.textContent || "").join("")).filter(Boolean).join("\n");
    }));
    return { kind: "text", text: sections.join("\n\n────────\n\n") };
  }
  return { kind: "unsupported" };
}

export function MaterialPreviewHost() {
  const [material, setMaterial] = useState<Material | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [objectUrl, setObjectUrl] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLElement>(null);
  const downloadLock = useRef(false);
  const cachedBlob = useRef<{ url: string; blob: Blob } | null>(null);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const download = event.target.closest("[data-material-download]");
      const link = download?.closest(".file-attachment")?.querySelector("a") || event.target.closest("a");
      if (!(link instanceof HTMLAnchorElement)) return;
      const item = materialFor(link);
      if (!item) return;
      event.preventDefault();
      event.stopPropagation();
      if (download instanceof HTMLElement) { void downloadFile(item, download); return; }
      setError("");
      setPreview(null);
      setObjectUrl("");
      setMaterial(item);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (!material) return;
    const controller = new AbortController();
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    let url = "";
    void (async () => {
      try {
        if (isDriveLink(material.url)) {
          setPreview({ kind: "external" });
          return;
        }
        const blob = await readMaterial(await fetch(material.url, { signal: controller.signal }));
        const result = await makePreview(blob, material.name);
        if (controller.signal.aborted) return;
        cachedBlob.current = { url: material.url, blob };
        if (result.kind === "image" || result.kind === "pdf") {
          url = URL.createObjectURL(blob);
          setObjectUrl(url);
        }
        setPreview(result);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to preview this material.");
      }
    })();
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); previous?.focus(); };
  }, [material]);

  useEffect(() => {
    if (!material && progress === null) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !downloadLock.current) { setMaterial(null); setError(""); }
      if (event.key === "Tab" && dialog.current) {
        const items = Array.from(dialog.current.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], iframe"));
        if (!items.length) { event.preventDefault(); return; }
        if (event.shiftKey && (document.activeElement === items[0] || document.activeElement === dialog.current)) {
          event.preventDefault(); items[items.length - 1].focus();
        } else if (!event.shiftKey && document.activeElement === items[items.length - 1]) {
          event.preventDefault(); items[0].focus();
        }
      }
    };
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  }, [material, progress]);

  async function downloadFile(item: Material, button?: HTMLElement) {
    if (downloadLock.current) return;
    if (isDriveLink(item.url)) return;
    downloadLock.current = true;
    setError("");
    let indicator: HTMLSpanElement | undefined;
    const originalTitle = button?.title;
    if (button) {
      indicator = document.createElement("span");
      indicator.className = "material-button-progress";
      indicator.textContent = "0%";
      indicator.setAttribute("aria-hidden", "true");
      button.appendChild(indicator);
      button.classList.add("is-downloading");
      button.setAttribute("aria-busy", "true");
    } else setProgress(0);
    const update = (value: number) => {
      if (button && indicator) {
        indicator.textContent = value + "%";
        indicator.style.setProperty("--download-progress", value + "%");
      } else setProgress(value);
    };
    let target = 0;
    let shown = 0;
    let frame = 0;
    const animate = () => {
      if (shown < target) { shown++; update(shown); }
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    try {
      const blob = cachedBlob.current?.url === item.url ? cachedBlob.current.blob :
        await readMaterial(await fetch(item.url), value => { target = value; });
      target = 100;
      // Let the indicator display each integer before saving the file.
      await new Promise<void>(resolve => {
        const wait = () => shown >= 100 ? resolve() : requestAnimationFrame(wait);
        wait();
      });
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = item.name;
      document.body.appendChild(link);
      // A blob link is not an attachment link.
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Unable to download this material.";
      if (button) button.title = message;
      else setError(message);
    } finally {
      cancelAnimationFrame(frame);
      downloadLock.current = false;
      if (button) {
        indicator?.remove();
        button.classList.remove("is-downloading");
        button.removeAttribute("aria-busy");
        if (button.title === originalTitle) button.title = originalTitle || "";
      } else setProgress(null);
    }
  }

  if (!material) return null;
  return <div className="modal-backdrop material-backdrop" onMouseDown={event => {
    if (event.target === event.currentTarget && !downloadLock.current) { setMaterial(null); setError(""); }
  }}>
    <section className="modal material-modal" role="dialog" aria-modal="true" aria-label={"Preview " + material.name} tabIndex={-1} ref={dialog}>
      <header className="modal-header"><div><h2>{material.name}</h2><p>Material preview</p></div>
        <div className="material-actions">
          {!isDriveLink(material.url) && <button className="material-download-icon" type="button" aria-label={"Download " + material.name} disabled={progress !== null} onClick={() => void downloadFile(material)}>
            {progress === null ? <Icon name="download" size={20} /> :
              <span className="material-button-progress" style={{ "--download-progress": progress + "%" } as React.CSSProperties}>{progress}%</span>}
          </button>}
          <button className="modal-close" type="button" aria-label="Close preview" disabled={progress !== null} onClick={() => { setMaterial(null); setError(""); }}><Icon name="close" size={18} /></button>
        </div>
      </header>
      <div className="material-preview-body">
        {error ? <p role="alert">{error}</p> :
          !preview ? <p role="status">Loading preview…</p> :
          preview.kind === "image" && objectUrl ? <img src={objectUrl} alt={material.name} /> :
          preview.kind === "pdf" && objectUrl ? <iframe title={material.name} src={objectUrl} /> :
          preview.kind === "external" ? <><iframe title={material.name} src={drivePreviewUrl(material.url)} /><a href={material.url} target="_blank" rel="noopener noreferrer">Open in Google Drive</a></> :
          preview.kind === "text" ? <pre className="material-text">{preview.text || "No text available in this document."}</pre> :
          preview.kind === "sheets" ? <div className="material-sheets">{preview.sheets?.map(sheet => <section key={sheet.name}><h3>{sheet.name}</h3><table><tbody>{sheet.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody></table></section>)}</div> :
          <p>Preview is unavailable for this file format. Use the download button to open it.</p>}
      </div>
    </section>
  </div>;
}
