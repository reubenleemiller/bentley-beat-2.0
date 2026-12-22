/**
 * Server-side allowlist for editor HTML. The editor only needs a small HTML
 * vocabulary; stripping everything else makes stored content safe even when a
 * caller bypasses the editor and posts directly to the API.
 */
export function sanitizeHtml(value: string) {
  const allowedTags = new Set(['p', 'strong', 'b', 'em', 'i', 'u', 's', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'hr', 'br', 'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'mark', 'span']);
  const allowedAttributes = new Set(['href', 'src', 'alt', 'title', 'target', 'rel', 'colspan', 'rowspan', 'colwidth', 'class', 'data-math', 'data-color', 'data-display', 'data-crop', 'data-object-position', 'width', 'height', 'style']);
  const withoutDangerousBlocks = value
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|object|embed|form|svg|math)[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(script|style|iframe|object|embed|form|svg|math)[^>]*\/?\s*>/gi, '');
  return withoutDangerousBlocks.replace(/<\/?([a-z0-9]+)([^>]*)>/gi, (full, tagName: string, rawAttributes: string) => {
    const tag = tagName.toLowerCase();
    if (!allowedTags.has(tag)) return '';
    if (full.startsWith('</')) return `</${tag}>`;
    const attrs: string[] = [];
    rawAttributes.replace(/([a-zA-Z:-]+)\s*=\s*("[^"]*"|'[^']*'|[^\s"'=<>`]+)/g, (_match: string, name: string, rawValue: string) => {
      const attribute = name.toLowerCase();
      if (!allowedAttributes.has(attribute)) return '';
      const attributeValue = rawValue.replace(/^["']|["']$/g, '').trim();
      if ((attribute === 'href' || attribute === 'src') && !/^(https?:|mailto:|\/)/i.test(attributeValue)) return '';
      if (attribute === 'target' && attributeValue !== '_blank') return '';
      if ((attribute === 'width' || attribute === 'height') && !/^\d{1,4}$/.test(attributeValue)) return '';
      if (attribute === 'data-crop' && attributeValue !== 'true') return '';
      if (attribute === 'data-object-position' && !/^\d{1,3}%\s+\d{1,3}%$/.test(attributeValue)) return '';
      if (attribute === 'style') {
        if (tag === 'span') {
          const safeColor = attributeValue.split(';').map((part) => part.trim()).filter((part) => {
            const [property, value] = part.split(':').map((item) => item.trim().toLowerCase());
            return property === 'color' && /^#[0-9a-f]{6}$/.test(value);
          }).join('; ');
          if (!safeColor) return '';
          attrs.push(`style="${escapeAttribute(safeColor)}"`);
          return '';
        }
        if (tag === 'tr') {
          const safeHeight = attributeValue.split(';').map((part) => part.trim()).find((part) => /^height\s*:\s*\d{2,4}px$/i.test(part));
          if (!safeHeight) return '';
          attrs.push(`style="${escapeAttribute(safeHeight.toLowerCase())}"`);
          return '';
        }
        if (tag !== 'img') return '';
        const safeStyles = attributeValue.split(';').map((part) => part.trim()).filter((part) => {
          const [property, value] = part.split(':').map((item) => item.trim().toLowerCase());
          if (!property || !value) return false;
          if ((property === 'width' || property === 'height') && /^\d{1,4}px$/.test(value)) return true;
          if (property === 'object-fit' && (value === 'cover' || value === 'contain')) return true;
          return property === 'object-position' && /^\d{1,3}%\s+\d{1,3}%$/.test(value);
        }).join('; ');
        if (!safeStyles) return '';
        attrs.push(`style="${escapeAttribute(safeStyles)}"`);
        return '';
      }
      attrs.push(`${attribute}="${escapeAttribute(attributeValue)}"`);
      return '';
    });
    if (tag === 'a' && attrs.some((attribute) => attribute.startsWith('target=')) && !attrs.some((attribute) => attribute.startsWith('rel='))) attrs.push('rel="noopener noreferrer"');
    return `<${tag}${attrs.length ? ` ${attrs.join(' ')}` : ''}>`;
  });
}

export function plainText(value: string) { return value.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }

function escapeAttribute(value: string) { return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[character] || character)); }
