'use client';

import { useEffect, useRef } from 'react';
import katex from 'katex';
import { withMaterialDownloadLinks } from './material-preview';

export function RichHtml({ html, className }: { html: string; className?: string }) {
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    contentRef.current?.querySelectorAll<HTMLElement>('[data-math]').forEach((element) => {
      katex.render(element.dataset.math || 'x', element, { throwOnError: false, displayMode: element.dataset.display === 'true' });
    });
  }, [html]);

  return <div ref={contentRef} className={className} dangerouslySetInnerHTML={{ __html: withMaterialDownloadLinks(html) }} />;
}
