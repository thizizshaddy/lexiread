import type { PassageHighlight } from '../types';

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeAttr(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function decodeBasicEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&ldquo;/gi, '“')
    .replace(/&rdquo;/gi, '”')
    .replace(/&lsquo;/gi, '‘')
    .replace(/&rsquo;/gi, '’');
}

/**
 * Wraps saved passage highlights inside sanitized chapter HTML as interactive
 * <mark class="lr-saved-highlight"> spans while strictly preserving HTML tags
 * and never corrupting markup attributes.
 */
export function applyHighlightsToHtml(
  html: string,
  highlights: readonly PassageHighlight[]
): string {
  if (!html || !highlights || highlights.length === 0) return html;

  // Apply longest highlights first so shorter highlights don't fragment longer ones
  const ordered = [...highlights]
    .filter((h) => h.text.trim().length >= 2)
    .sort((a, b) => b.text.length - a.text.length);

  if (ordered.length === 0) return html;

  // Tokenize HTML into tags vs text segments
  let result = html;

  for (const hl of ordered) {
    const target = hl.text.replace(/\s+/g, ' ').trim();
    if (!target) continue;

    // Build flexible whitespace/entity regex for text nodes
    const tokens = target.split(/\s+/).map((tok) => {
      const escaped = escapeRegExp(tok)
        .replace(/'/g, "(?:'|&#39;|&apos;|’)")
        .replace(/"/g, '(?:"|&quot;|“|”)')
        .replace(/—/g, '(?:—|&mdash;)')
        .replace(/–/g, '(?:–|&ndash;)')
        .replace(/&/g, '(?:&amp;|&)');
      return escaped;
    });
    const pattern = new RegExp(tokens.join('(?:\\s|&nbsp;)+'), 'i');

    const parts = result.split(/(<[^>]+>)/g);
    let insideMarkDepth = 0;
    let matched = false;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part) continue;

      if (part.startsWith('<')) {
        if (/^<mark\b/i.test(part)) insideMarkDepth += 1;
        else if (/^<\/mark>/i.test(part)) insideMarkDepth = Math.max(0, insideMarkDepth - 1);
        continue;
      }

      if (insideMarkDepth > 0 || matched) continue;

      const m = pattern.exec(part);
      if (m) {
        const before = part.slice(0, m.index);
        const hit = part.slice(m.index, m.index + m[0].length);
        const after = part.slice(m.index + m[0].length);
        parts[i] = `${before}<mark class="lr-saved-highlight" data-highlight-id="${escapeAttr(hl.id)}">${hit}</mark>${after}`;
        matched = true;
      }
    }

    // Fallback: handle highlights spanning across inline tags (e.g. <em>, <strong>) inside a single paragraph
    if (!matched) {
      const plain = decodeBasicEntities(result.replace(/<[^>]+>/g, ''));
      if (plain.toLowerCase().includes(target.toLowerCase())) {
        const crossTagPattern = new RegExp(
          tokens.join('(?:\\s|&nbsp;|<\\/?(?:em|strong|i|b|span|sup|sub)\\b[^>]*>)+'),
          'i'
        );
        const m = crossTagPattern.exec(result);
        if (m && !/<\/?(?:p|div|h[1-6]|blockquote|li|mark)\b/i.test(m[0])) {
          const before = result.slice(0, m.index);
          const hit = m[0];
          const after = result.slice(m.index + hit.length);
          result = `${before}<mark class="lr-saved-highlight" data-highlight-id="${escapeAttr(hl.id)}">${hit}</mark>${after}`;
          continue;
        }
      }
    }

    result = parts.join('');
  }

  return result;
}
