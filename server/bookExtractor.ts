import path from 'path';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { buildExtractionIntegrityReport } from '../src/engine/extractionIntegrity';
import { segmentLiteraryText } from '../src/engine/segmentation';
import type { ExtractionIntegrityReport } from '../src/types/midad';

export interface ExtractedBookResult {
  text: string;
  format: 'pdf' | 'epub' | 'docx' | 'html' | 'rtf' | 'txt';
  title?: string;
  author?: string;
  pageOrChapterCount: number;
  integrityReport: ExtractionIntegrityReport;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&hellip;/gi, '…')
    .replace(/&lsquo;|&rsquo;/gi, "'")
    .replace(/&ldquo;/gi, '“')
    .replace(/&rdquo;/gi, '”')
    .replace(/&laquo;/gi, '«')
    .replace(/&raquo;/gi, '»')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

export function htmlToLiteraryText(html: string): string {
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<head[\s\S]*?<\/head>/gi, '');

  const withBreaks = withoutScripts
    .replace(/<hr\b[^>]*\/?>/gi, '\n\n***\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<(?:h1|h2|h3|h4|h5|h6|p|div|blockquote|aside|section|article|tr)\b[^>]*>/gi, '\n\n')
    .replace(/<\/(?:p|div|h1|h2|h3|h4|h5|h6|li|blockquote|aside|section|article|tr)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');

  return decodeHtmlEntities(withBreaks)
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function rtfToPlainText(rtf: string): string {
  let out = rtf
    .replace(/\{\\\*\\[^}]+\}/g, '')
    .replace(/\\par[d]?\b\s?/g, '\n\n')
    .replace(/\\line\b\s?/g, '\n')
    .replace(/\\tab\b\s?/g, ' ')
    .replace(/\\emdash\b\s?/g, '—')
    .replace(/\\endash\b\s?/g, '–')
    .replace(/\\lquote\b\s?/g, '‘')
    .replace(/\\rquote\b\s?/g, '’')
    .replace(/\\ldblquote\b\s?/g, '“')
    .replace(/\\rdblquote\b\s?/g, '”');

  // Handle Unicode escapes like \u1575? or \u-1234? (UTF-16 signed 16-bit)
  out = out.replace(/\\u(-?\d+)[ ?]?/g, (_m, rawNum) => {
    let code = Number(rawNum);
    if (!Number.isFinite(code)) return '';
    if (code < 0) code += 65536;
    return String.fromCharCode(code);
  });

  out = out
    .replace(/\\'([0-9a-fA-F]{2})/g, (_m, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    )
    .replace(/\\[a-zA-Z]+-?\d* ?/g, '')
    .replace(/[{}]/g, '');

  return out
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function dehyphenateAndJoinLines(lines: string[]): string {
  if (lines.length === 0) return '';
  let acc = lines[0];
  for (let i = 1; i < lines.length; i++) {
    const next = lines[i];
    if (/[a-zA-Z]-$/.test(acc) && /^[a-z]/.test(next)) {
      acc = acc.slice(0, -1) + next;
    } else {
      acc += ' ' + next;
    }
  }
  return acc.trim();
}

async function extractPdf(buffer: Buffer): Promise<ExtractedBookResult> {
  const startedAt = Date.now();
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useWorkerFetch: false,
    verbosity: 0,
  });

  const pdfDoc = await loadingTask.promise;
  let title: string | undefined;
  let author: string | undefined;

  try {
    const meta = await pdfDoc.getMetadata();
    const info = meta?.info as Record<string, unknown> | undefined;
    if (typeof info?.Title === 'string' && info.Title.trim()) {
      title = info.Title.trim();
    }
    if (typeof info?.Author === 'string' && info.Author.trim()) {
      author = info.Author.trim();
    }
  } catch {
    // Metadata optional
  }

  const pageTexts: string[] = [];
  const failedPages: string[] = [];
  const emptyPages: number[] = [];

  for (let p = 1; p <= pdfDoc.numPages; p++) {
    try {
      const page = await pdfDoc.getPage(p);
      const content = await page.getTextContent();

      interface TextChunk {
        str: string;
        x: number;
        y: number;
        width: number;
        height: number;
        hasEOL: boolean;
      }

      const items: TextChunk[] = [];
      for (const raw of content.items) {
        if ('str' in raw && typeof raw.str === 'string') {
          const transform = Array.isArray(raw.transform)
            ? raw.transform
            : [1, 0, 0, 1, 0, 0];
          items.push({
            str: raw.str,
            x: Number(transform[4]) || 0,
            y: Number(transform[5]) || 0,
            width: Math.abs(Number((raw as { width?: number }).width)) || 0,
            height: Math.abs(Number(raw.height)) || 12,
            hasEOL: Boolean((raw as { hasEOL?: boolean }).hasEOL),
          });
        }
      }

      if (items.length === 0) {
        emptyPages.push(p);
        continue;
      }

      // Group items into visual lines by Y band (top to bottom)
      interface VisualLine {
        y: number;
        height: number;
        chunks: TextChunk[];
        minX: number;
        maxX: number;
        text: string;
      }

      const lineBuckets: { y: number; height: number; chunks: TextChunk[] }[] = [];
      for (const item of items) {
        if (!item.str && !item.hasEOL) continue;
        const tol = Math.max(3.5, item.height * 0.45);
        const existing = lineBuckets.find((b) => Math.abs(b.y - item.y) <= tol);
        if (existing) {
          existing.chunks.push(item);
          existing.height = Math.max(existing.height, item.height);
        } else {
          lineBuckets.push({ y: item.y, height: item.height, chunks: [item] });
        }
      }

      // Sort lines top-to-bottom (higher PDF Y first)
      lineBuckets.sort((a, b) => b.y - a.y);

      const lines: VisualLine[] = [];
      for (const bucket of lineBuckets) {
        bucket.chunks.sort((a, b) => a.x - b.x);
        let lineText = '';
        let prevEndX: number | null = null;
        let minX = Infinity;
        let maxX = -Infinity;

        for (const ch of bucket.chunks) {
          const s = ch.str;
          if (!s) continue;
          minX = Math.min(minX, ch.x);
          maxX = Math.max(maxX, ch.x + ch.width);
          if (prevEndX !== null) {
            const gap = ch.x - prevEndX;
            const spaceThreshold = Math.max(1.8, ch.height * 0.22);
            if (gap > spaceThreshold && !lineText.endsWith(' ') && !s.startsWith(' ')) {
              lineText += ' ';
            }
          }
          lineText += s;
          prevEndX = ch.x + (ch.width > 0 ? ch.width : s.length * ch.height * 0.48);
        }

        const cleaned = lineText.replace(/[ \t]+/g, ' ').trim();
        if (cleaned) {
          lines.push({
            y: bucket.y,
            height: bucket.height,
            chunks: bucket.chunks,
            minX: Number.isFinite(minX) ? minX : 0,
            maxX: Number.isFinite(maxX) ? maxX : 0,
            text: cleaned,
          });
        }
      }

      if (lines.length === 0) {
        emptyPages.push(p);
        continue;
      }

      // Estimate body margin & typical line width for indentation / short-line paragraph detection
      const sortedLefts = [...lines].map((l) => l.minX).sort((a, b) => a - b);
      const baseLeftX = sortedLefts[Math.floor(sortedLefts.length * 0.2)] ?? 0;
      const sortedRights = [...lines].map((l) => l.maxX).sort((a, b) => b - a);
      const bodyRightX = sortedRights[Math.floor(sortedRights.length * 0.2)] ?? 0;
      const typicalBodyWidth = Math.max(120, bodyRightX - baseLeftX);

      // Build paragraphs without dropping any line
      const paragraphs: string[] = [];
      let currentLines: string[] = [lines[0].text];

      for (let i = 1; i < lines.length; i++) {
        const prev = lines[i - 1];
        const curr = lines[i];
        const verticalGap = Math.abs(prev.y - curr.y);
        const lineHeight = Math.max(prev.height, curr.height, 10);

        const hasVerticalGap = verticalGap > lineHeight * 1.42;
        const hasIndent = curr.minX - baseLeftX > Math.max(8, lineHeight * 0.75);
        const prevLineShortWithStop =
          prev.maxX - baseLeftX < typicalBodyWidth * 0.84 &&
          /[.?!»"”’…)]$/.test(prev.text);
        const looksLikeHeadingOrBreak =
          curr.text.length < 75 &&
          (/^(?:Chapter|CHAPTER|Book|BOOK|Part|PART|Prologue|Epilogue|الفصل|الباب|\*{3,}|-{3,})\b/.test(
            curr.text
          ) ||
            /^(?:Chapter|CHAPTER|Book|BOOK|Part|PART|Prologue|Epilogue|الفصل|الباب)\b/.test(
              prev.text
            ));

        if (hasVerticalGap || hasIndent || prevLineShortWithStop || looksLikeHeadingOrBreak) {
          paragraphs.push(dehyphenateAndJoinLines(currentLines));
          currentLines = [curr.text];
        } else {
          currentLines.push(curr.text);
        }
      }

      if (currentLines.length > 0) {
        paragraphs.push(dehyphenateAndJoinLines(currentLines));
      }

      const pageOut = paragraphs.filter(Boolean).join('\n\n').trim();
      if (pageOut) {
        pageTexts.push(pageOut);
      } else {
        emptyPages.push(p);
      }
    } catch {
      failedPages.push(`صفحة ${p}`);
    }
  }

  const combined = pageTexts.join('\n\n').trim();
  if (combined.length < 15) {
    throw new Error(
      'لم يُعثر على نص مدمج داخل ملف PDF (قد يكون الملف ممسوحًا ضوئيًا كصور بدون طبقة نصية).'
    );
  }

  const segments = segmentLiteraryText({ rawText: combined });
  const integrityReport = buildExtractionIntegrityReport({
    format: 'pdf',
    sourceText: combined,
    segments,
    expectedPagesOrFiles: pdfDoc.numPages,
    extractedPagesOrFiles: pageTexts.length,
    failedPagesOrFiles: failedPages,
    emptyPagesOrFiles: emptyPages,
    extractionTimeMs: Date.now() - startedAt,
  });

  return {
    text: combined,
    format: 'pdf',
    title,
    author,
    pageOrChapterCount: pdfDoc.numPages,
    integrityReport,
  };
}

async function extractEpub(buffer: Buffer): Promise<ExtractedBookResult> {
  const startedAt = Date.now();
  const zip = await JSZip.loadAsync(buffer);
  let opfPath = '';
  let title: string | undefined;
  let author: string | undefined;

  const containerXml = await zip.file('META-INF/container.xml')?.async('string');
  if (containerXml) {
    const match = containerXml.match(/full-path=["']([^"']+)["']/i);
    if (match?.[1]) opfPath = match[1];
  }

  const orderedFiles: string[] = [];
  const failedFiles: string[] = [];

  if (opfPath && zip.file(opfPath)) {
    const opfContent = await zip.file(opfPath)!.async('string');
    const opfDir = path.posix.dirname(opfPath);

    const titleMatch = opfContent.match(/<dc:title[^>]*>([^<]+)<\/dc:title>/i);
    if (titleMatch?.[1]) title = decodeHtmlEntities(titleMatch[1].trim());
    const authorMatch = opfContent.match(/<dc:creator[^>]*>([^<]+)<\/dc:creator>/i);
    if (authorMatch?.[1]) author = decodeHtmlEntities(authorMatch[1].trim());

    const manifestMap = new Map<string, string>();
    const itemRegex = /<item\b([^>]+)\/?>/gi;
    let itemMatch: RegExpExecArray | null;
    while ((itemMatch = itemRegex.exec(opfContent)) !== null) {
      const attrs = itemMatch[1];
      const idMatch = attrs.match(/id=["']([^"']+)["']/i);
      const hrefMatch = attrs.match(/href=["']([^"']+)["']/i);
      if (idMatch?.[1] && hrefMatch?.[1]) {
        const cleanHref = decodeURIComponent(hrefMatch[1].split('#')[0]);
        const resolved =
          opfDir && opfDir !== '.'
            ? path.posix.normalize(path.posix.join(opfDir, cleanHref))
            : path.posix.normalize(cleanHref);
        manifestMap.set(idMatch[1], resolved.replace(/^\.\//, ''));
      }
    }

    const spineRegex = /<itemref\b[^>]*idref=["']([^"']+)["'][^>]*\/?>/gi;
    let spineMatch: RegExpExecArray | null;
    while ((spineMatch = spineRegex.exec(opfContent)) !== null) {
      const target = manifestMap.get(spineMatch[1]);
      if (target && /\.(xhtml|html|htm)$/i.test(target)) {
        if (zip.file(target)) {
          orderedFiles.push(target);
        } else {
          failedFiles.push(target);
        }
      }
    }
  }

  // Fallback or capture any leftover HTML/XHTML files not in spine
  const allHtmlFiles: string[] = [];
  zip.forEach((relativePath, file) => {
    if (!file.dir && /\.(xhtml|html|htm)$/i.test(relativePath)) {
      allHtmlFiles.push(relativePath);
    }
  });
  allHtmlFiles.sort();

  if (orderedFiles.length === 0) {
    orderedFiles.push(...allHtmlFiles);
  }

  const chapters: string[] = [];
  const emptyFiles: number[] = [];

  for (let i = 0; i < orderedFiles.length; i++) {
    const filePath = orderedFiles[i];
    try {
      const rawHtml = await zip.file(filePath)?.async('string');
      if (!rawHtml) {
        failedFiles.push(filePath);
        continue;
      }
      const text = htmlToLiteraryText(rawHtml);
      if (text.length > 0) {
        chapters.push(text);
      } else {
        emptyFiles.push(i + 1);
      }
    } catch {
      failedFiles.push(filePath);
    }
  }

  const combined = chapters.join('\n\n').trim();
  if (!combined) {
    throw new Error('ملف EPUB لا يحتوي على فصول نصية قابلة للقراءة.');
  }

  const segments = segmentLiteraryText({ rawText: combined });
  const integrityReport = buildExtractionIntegrityReport({
    format: 'epub',
    sourceText: combined,
    segments,
    expectedPagesOrFiles: orderedFiles.length,
    extractedPagesOrFiles: chapters.length,
    failedPagesOrFiles: failedFiles,
    emptyPagesOrFiles: emptyFiles,
    extractionTimeMs: Date.now() - startedAt,
  });

  return {
    text: combined,
    format: 'epub',
    title,
    author,
    pageOrChapterCount: chapters.length,
    integrityReport,
  };
}

export async function extractBookFromBuffer(
  buffer: Buffer,
  filename: string,
  mimeType?: string
): Promise<ExtractedBookResult> {
  const startedAt = Date.now();
  const ext = path.extname(filename).toLowerCase();

  if (ext === '.pdf' || mimeType === 'application/pdf') {
    return extractPdf(buffer);
  }

  if (ext === '.epub' || mimeType === 'application/epub+zip') {
    return extractEpub(buffer);
  }

  if (
    ext === '.docx' ||
    mimeType ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const result = await mammoth.extractRawText({ buffer });
    const text = result.value
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (!text) {
      throw new Error('ملف DOCX فارغ أو لا يحتوي على نص قابل للاستخراج.');
    }
    const warnings = (result.messages ?? [])
      .filter((m) => m.type === 'warning' || m.type === 'error')
      .map((m) => m.message);
    const segments = segmentLiteraryText({ rawText: text });
    const integrityReport = buildExtractionIntegrityReport({
      format: 'docx',
      sourceText: text,
      segments,
      failedPagesOrFiles: warnings,
      extractionTimeMs: Date.now() - startedAt,
    });
    return {
      text,
      format: 'docx',
      pageOrChapterCount: integrityReport.detectedChapterCount,
      integrityReport,
    };
  }

  if (ext === '.html' || ext === '.htm' || mimeType === 'text/html') {
    const raw = buffer.toString('utf8');
    const titleMatch = raw.match(/<title[^>]*>([^<]+)<\/title>/i);
    const text = htmlToLiteraryText(raw);
    if (!text) {
      throw new Error('ملف HTML لا يحتوي على نص قابل للقراءة.');
    }
    const segments = segmentLiteraryText({ rawText: text });
    const integrityReport = buildExtractionIntegrityReport({
      format: 'html',
      sourceText: text,
      segments,
      extractionTimeMs: Date.now() - startedAt,
    });
    return {
      text,
      format: 'html',
      title: titleMatch?.[1] ? decodeHtmlEntities(titleMatch[1].trim()) : undefined,
      pageOrChapterCount: integrityReport.detectedChapterCount,
      integrityReport,
    };
  }

  if (ext === '.rtf' || mimeType === 'application/rtf') {
    const text = rtfToPlainText(buffer.toString('utf8'));
    if (!text) {
      throw new Error('ملف RTF لا يحتوي على نص قابل للقراءة.');
    }
    const segments = segmentLiteraryText({ rawText: text });
    const integrityReport = buildExtractionIntegrityReport({
      format: 'rtf',
      sourceText: text,
      segments,
      extractionTimeMs: Date.now() - startedAt,
    });
    return {
      text,
      format: 'rtf',
      pageOrChapterCount: integrityReport.detectedChapterCount,
      integrityReport,
    };
  }

  // Default plain text (.txt, .md, etc.)
  const plain = buffer.toString('utf8').replace(/\r\n/g, '\n').trim();
  if (!plain) {
    throw new Error('الملف النصي فارغ.');
  }
  const segments = segmentLiteraryText({ rawText: plain });
  const integrityReport = buildExtractionIntegrityReport({
    format: 'txt',
    sourceText: plain,
    segments,
    extractionTimeMs: Date.now() - startedAt,
  });
  return {
    text: plain,
    format: 'txt',
    pageOrChapterCount: integrityReport.detectedChapterCount,
    integrityReport,
  };
}
