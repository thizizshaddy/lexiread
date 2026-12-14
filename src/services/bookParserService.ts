import DOMPurify from 'dompurify';
import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { BookRecord, Chapter } from '../types';
import { countWords, markdownToHtml } from '../utils/textUtils';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export { pdfjsLib };

const ALLOWED_TAGS = [
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'ul',
  'ol',
  'li',
  'em',
  'i',
  'strong',
  'b',
  'u',
  'sup',
  'sub',
  'br',
  'hr',
  'div',
  'span',
  'section',
  'article',
  'figure',
  'figcaption',
  'img',
  'a',
  'code',
  'pre',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'small',
];

const ALLOWED_ATTR = ['href', 'src', 'alt', 'title', 'id', 'colspan', 'rowspan'];

export function sanitizeReaderHtml(dirtyHtml: string): string {
  const clean = DOMPurify.sanitize(dirtyHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'style', 'form', 'input', 'button', 'link', 'meta', 'base'],
    FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover', 'srcset'],
    ALLOW_DATA_ATTR: false,
  });

  if (typeof DOMParser === 'undefined') return clean;
  const doc = new DOMParser().parseFromString(`<div>${clean}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return clean;

  root.querySelectorAll('a').forEach((anchor) => {
    const href = anchor.getAttribute('href') || '';
    if (/^\s*(javascript|data|vbscript):/i.test(href)) {
      anchor.removeAttribute('href');
    } else if (/^https?:/i.test(href)) {
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noopener noreferrer');
    }
  });

  root.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src') || '';
    const isSafe = src.startsWith('data:image/') || src.startsWith('blob:') || src.startsWith('/src/assets/');
    if (!isSafe) {
      img.remove();
    } else {
      img.setAttribute('referrerpolicy', 'no-referrer');
    }
  });

  return root.innerHTML;
}

function extractPlainTextFromHtml(html: string): string {
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  }
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function resolveZipPath(baseDir: string, relativePath: string): string {
  const cleanRel = relativePath.split('#')[0].split('?')[0];
  const combined = baseDir ? `${baseDir}/${cleanRel}` : cleanRel;
  const parts = combined.split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }
  return resolved.join('/');
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function parseEpubBuffer(
  buffer: ArrayBuffer,
  fallbackTitle = 'Untitled EPUB',
  onProgress?: (msg: string) => void
): Promise<BookRecord> {
  onProgress?.('Opening EPUB archive…');
  const zip = await JSZip.loadAsync(buffer);

  const containerFile = zip.file('META-INF/container.xml');
  if (!containerFile) {
    throw new Error('This EPUB file appears to be corrupted (missing container.xml).');
  }
  const containerXml = await containerFile.async('string');
  const parser = new DOMParser();
  const containerDoc = parser.parseFromString(containerXml, 'application/xml');
  const opfPath = containerDoc.querySelector('rootfile')?.getAttribute('full-path');
  if (!opfPath) {
    throw new Error('Could not find book metadata inside this EPUB file.');
  }

  const opfFile = zip.file(opfPath);
  if (!opfFile) {
    throw new Error('This EPUB file is missing its table of contents.');
  }

  const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/')) : '';
  const opfDoc = parser.parseFromString(await opfFile.async('string'), 'application/xml');

  const getMeta = (selectors: string[]) => {
    for (const sel of selectors) {
      const el = opfDoc.querySelector(sel);
      if (el?.textContent?.trim()) return el.textContent.trim();
    }
    return '';
  };

  const title = getMeta(['metadata title', 'dc\\:title', 'title']) || fallbackTitle.replace(/\.epub$/i, '');
  const author = getMeta(['metadata creator', 'dc\\:creator', 'creator']) || 'EPUB Book';

  const manifest = new Map<string, { href: string; mediaType: string; properties: string }>();
  opfDoc.querySelectorAll('manifest item').forEach((item) => {
    const id = item.getAttribute('id') || '';
    const href = item.getAttribute('href') || '';
    const mediaType = item.getAttribute('media-type') || '';
    const properties = item.getAttribute('properties') || '';
    if (id && href) {
      manifest.set(id, { href: decodeURIComponent(href), mediaType, properties });
    }
  });

  // Extract cover if present
  let coverUrl: string | undefined;
  let coverItem = Array.from(manifest.values()).find((m) => m.properties.includes('cover-image'));
  if (!coverItem) {
    const coverId = opfDoc.querySelector('meta[name="cover"]')?.getAttribute('content');
    if (coverId && manifest.has(coverId)) coverItem = manifest.get(coverId);
  }
  if (coverItem) {
    const coverEntry = zip.file(resolveZipPath(opfDir, coverItem.href));
    if (coverEntry) {
      try {
        const blob = await coverEntry.async('blob');
        coverUrl = await blobToDataUrl(new Blob([blob], { type: coverItem.mediaType || 'image/jpeg' }));
      } catch {
        // Ignore broken cover
      }
    }
  }

  // TOC labels
  const tocTitleByHref = new Map<string, string>();
  const ncxItem = Array.from(manifest.values()).find((m) => m.mediaType === 'application/x-dtbncx+xml');
  if (ncxItem) {
    const ncxFile = zip.file(resolveZipPath(opfDir, ncxItem.href));
    if (ncxFile) {
      const ncxDoc = parser.parseFromString(await ncxFile.async('string'), 'application/xml');
      ncxDoc.querySelectorAll('navPoint').forEach((np) => {
        const label = np.querySelector('navLabel text')?.textContent?.trim();
        const src = np.querySelector('content')?.getAttribute('src');
        if (label && src) {
          const normalized = resolveZipPath(opfDir, decodeURIComponent(src));
          if (!tocTitleByHref.has(normalized)) tocTitleByHref.set(normalized, label);
        }
      });
    }
  }

  const spineIds = Array.from(opfDoc.querySelectorAll('spine itemref'))
    .map((el) => el.getAttribute('idref') || '')
    .filter(Boolean);

  const chapters: Chapter[] = [];
  for (let i = 0; i < spineIds.length; i++) {
    const item = manifest.get(spineIds[i]);
    if (!item || !item.mediaType.includes('html')) continue;

    const fullPath = resolveZipPath(opfDir, item.href);
    const chapterFile = zip.file(fullPath);
    if (!chapterFile) continue;

    if (i % 5 === 0) onProgress?.(`Reading EPUB section ${i + 1} of ${spineIds.length}…`);

    const rawXhtml = await chapterFile.async('string');
    const htmlDoc = parser.parseFromString(rawXhtml, 'text/html');
    const chapterDir = fullPath.includes('/') ? fullPath.slice(0, fullPath.lastIndexOf('/')) : '';

    for (const img of Array.from(htmlDoc.querySelectorAll('img'))) {
      const src = img.getAttribute('src');
      if (!src || src.startsWith('http') || src.startsWith('data:')) continue;
      const imgPath = resolveZipPath(chapterDir, decodeURIComponent(src));
      const imgEntry = zip.file(imgPath);
      if (imgEntry) {
        try {
          const blob = await imgEntry.async('blob');
          const ext = imgPath.split('.').pop()?.toLowerCase() || 'png';
          const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'svg' ? 'image/svg+xml' : `image/${ext}`;
          img.setAttribute('src', await blobToDataUrl(new Blob([blob], { type: mime })));
        } catch {
          img.remove();
        }
      } else {
        img.remove();
      }
    }

    const sanitizedHtml = sanitizeReaderHtml(htmlDoc.body?.innerHTML || rawXhtml);
    const plainText = extractPlainTextFromHtml(sanitizedHtml);
    if (plainText.length < 20) continue;

    const headingTitle =
      tocTitleByHref.get(fullPath) ||
      htmlDoc.querySelector('h1, h2, h3, title')?.textContent?.trim() ||
      `Chapter ${chapters.length + 1}`;

    chapters.push({
      id: `epub-ch-${chapters.length + 1}`,
      index: chapters.length,
      title: headingTitle.slice(0, 120),
      html: sanitizedHtml,
      plainText,
      wordCount: countWords(plainText),
    });
  }

  if (chapters.length === 0) {
    throw new Error('No readable text chapters were found in this EPUB.');
  }

  return {
    id: `book-${crypto.randomUUID()}`,
    title,
    author,
    format: 'epub',
    coverUrl,
    addedAt: Date.now(),
    chapters,
    totalWords: chapters.reduce((s, c) => s + c.wordCount, 0),
  };
}

export async function parsePdfBuffer(
  buffer: ArrayBuffer,
  fallbackTitle = 'Untitled PDF',
  onProgress?: (msg: string) => void
): Promise<BookRecord> {
  onProgress?.('Opening PDF document…');
  const workerCopy = buffer.slice(0);
  const storedCopy = buffer.slice(0);

  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(workerCopy) }).promise;

  let title = fallbackTitle.replace(/\.pdf$/i, '');
  let author = 'PDF Document';
  try {
    const meta = await pdf.getMetadata();
    const info = meta.info as Record<string, unknown> | undefined;
    if (typeof info?.Title === 'string' && info.Title.trim()) title = info.Title.trim();
    if (typeof info?.Author === 'string' && info.Author.trim()) author = info.Author.trim();
  } catch {
    // Keep filename title
  }

  const chapters: Chapter[] = [];
  const maxPages = Math.min(pdf.numPages, 400);

  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    if (pageNum === 1 || pageNum % 5 === 0 || pageNum === maxPages) {
      onProgress?.(`Reading PDF page ${pageNum} of ${maxPages}…`);
    }

    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();

    const lines: string[] = [];
    let currentLine = '';
    let lastY: number | null = null;
    let lastHeight = 12;

    for (const rawItem of textContent.items) {
      if (!('str' in rawItem)) continue;
      const item = rawItem as { str: string; transform: number[]; height?: number; hasEOL?: boolean };
      const str = item.str;
      if (!str && !item.hasEOL) continue;

      const y = item.transform[5];
      const itemHeight = Math.abs(item.height || item.transform[3] || 12) || 12;
      const lineBreakThreshold = Math.max(5, Math.min(lastHeight, itemHeight) * 0.72);
      const paraBreakThreshold = Math.max(15, Math.max(lastHeight, itemHeight) * 1.65);

      if (lastY !== null && Math.abs(y - lastY) > lineBreakThreshold) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        if (Math.abs(y - lastY) > paraBreakThreshold) {
          lines.push('');
        }
        currentLine = str;
      } else {
        const needsSpace =
          currentLine.length > 0 &&
          !currentLine.endsWith(' ') &&
          !currentLine.endsWith('-') &&
          str.length > 0 &&
          !str.startsWith(' ') &&
          !/^[,.;:!?)]/.test(str);
        currentLine += (needsSpace ? ' ' : '') + str;
      }

      lastY = y;
      lastHeight = itemHeight;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    const paragraphs: string[] = [];
    let para = '';
    for (const line of lines) {
      if (line === '') {
        if (para.trim()) paragraphs.push(para.trim());
        para = '';
      } else if (para.endsWith('-')) {
        // Rejoin hyphenated PDF line wraps cleanly
        para = para.slice(0, -1) + line;
      } else {
        para += (para ? ' ' : '') + line;
      }
    }
    if (para.trim()) paragraphs.push(para.trim());

    const safeHtml =
      paragraphs.length > 0
        ? paragraphs
            .map((p) => `<p>${p.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`)
            .join('\n')
        : `<p><em>(Page ${pageNum} has no selectable text — switch to Original PDF above to view this page.)</em></p>`;

    const plainText = paragraphs.join('\n\n') || `Page ${pageNum}`;
    chapters.push({
      id: `pdf-page-${pageNum}`,
      index: pageNum - 1,
      title: `Page ${pageNum}`,
      html: sanitizeReaderHtml(safeHtml),
      plainText,
      wordCount: countWords(plainText),
      pageNumber: pageNum,
    });
  }

  return {
    id: `book-${crypto.randomUUID()}`,
    title,
    author,
    subtitle: `${pdf.numPages} ${pdf.numPages === 1 ? 'Page' : 'Pages'} · PDF`,
    format: 'pdf',
    addedAt: Date.now(),
    chapters,
    totalWords: chapters.reduce((s, c) => s + c.wordCount, 0),
    pdfData: storedCopy,
  };
}

export function parseTextOrMarkdown(
  rawText: string,
  title: string,
  format: 'txt' | 'md' = 'txt',
  author = 'Text Document'
): BookRecord {
  const cleanedText = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleanedText) {
    throw new Error('This document appears to be empty.');
  }

  const lines = cleanedText.split('\n');
  const sections: { title: string; body: string }[] = [];

  let currentTitle = title.replace(/\.(txt|md|markdown)$/i, '');
  let currentLines: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    const isChapterHeader =
      (format === 'md' && /^#{1,2}\s+.+/.test(trimmed)) ||
      /^(CHAPTER|PART)\s+([IVXLC0-9]+|[A-Z][a-z]+)\b.{0,60}$/.test(trimmed);

    if (isChapterHeader && currentLines.join('').trim().length > 150) {
      sections.push({ title: currentTitle, body: currentLines.join('\n') });
      currentTitle = trimmed.replace(/^#{1,2}\s+/, '').trim();
      currentLines = [];
    } else if (isChapterHeader && currentLines.length === 0) {
      currentTitle = trimmed.replace(/^#{1,2}\s+/, '').trim();
    } else {
      currentLines.push(line);
    }
  }
  if (currentLines.join('').trim().length > 0) {
    sections.push({ title: currentTitle, body: currentLines.join('\n') });
  }

  const finalSections: { title: string; body: string }[] = [];
  for (const sec of sections) {
    if (countWords(sec.body) > 4500) {
      const paragraphs = sec.body.split(/\n{2,}/);
      let chunk: string[] = [];
      let chunkWords = 0;
      let part = 1;
      for (const p of paragraphs) {
        chunk.push(p);
        chunkWords += countWords(p);
        if (chunkWords >= 2200) {
          finalSections.push({ title: `${sec.title} (Part ${part++})`, body: chunk.join('\n\n') });
          chunk = [];
          chunkWords = 0;
        }
      }
      if (chunk.length > 0) {
        finalSections.push({ title: `${sec.title} (Part ${part})`, body: chunk.join('\n\n') });
      }
    } else {
      finalSections.push(sec);
    }
  }

  const chapters: Chapter[] = finalSections.map((sec, idx) => {
    const html = sanitizeReaderHtml(markdownToHtml(sec.body));
    const plainText = extractPlainTextFromHtml(html);
    return {
      id: `doc-ch-${idx + 1}`,
      index: idx,
      title: sec.title || `Section ${idx + 1}`,
      html,
      plainText,
      wordCount: countWords(plainText),
    };
  });

  return {
    id: `book-${crypto.randomUUID()}`,
    title: title.replace(/\.(txt|md|markdown)$/i, ''),
    author,
    format,
    addedAt: Date.now(),
    chapters,
    totalWords: chapters.reduce((s, c) => s + c.wordCount, 0),
  };
}

export async function parseUploadedFile(
  file: File,
  onProgress?: (msg: string) => void
): Promise<BookRecord> {
  const name = file.name;
  const lower = name.toLowerCase();

  if (lower.endsWith('.pdf')) {
    const buffer = await file.arrayBuffer();
    return parsePdfBuffer(buffer, name, onProgress);
  }
  if (lower.endsWith('.epub')) {
    const buffer = await file.arrayBuffer();
    return parseEpubBuffer(buffer, name, onProgress);
  }
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
    onProgress?.('Formatting Markdown document…');
    const text = await file.text();
    return parseTextOrMarkdown(text, name, 'md');
  }
  if (lower.endsWith('.txt')) {
    onProgress?.('Formatting text document…');
    const text = await file.text();
    return parseTextOrMarkdown(text, name, 'txt');
  }

  throw new Error('Unsupported file type. Please choose a PDF, EPUB, TXT, or Markdown file.');
}
