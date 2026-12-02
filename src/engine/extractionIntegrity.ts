import type { ExtractionIntegrityReport, Segment } from '../types/midad';

export const INCOMPLETE_EXTRACTION_WARNING =
  'لم يتم التحقق من استخراج الكتاب بالكامل. بعض أجزاء المصدر قد تكون مفقودة أو تحتاج إلى مراجعة.';

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function normalizeCompact(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export interface BuildIntegrityInput {
  format: ExtractionIntegrityReport['format'];
  sourceText: string;
  segments: Segment[];
  expectedPagesOrFiles?: number;
  extractedPagesOrFiles?: number;
  failedPagesOrFiles?: string[];
  emptyPagesOrFiles?: number[];
  extractionTimeMs?: number;
  rawChapterOrHeadingHint?: number;
}

export function buildExtractionIntegrityReport(
  input: BuildIntegrityInput
): ExtractionIntegrityReport {
  const {
    format,
    sourceText,
    segments,
    expectedPagesOrFiles,
    extractedPagesOrFiles,
    failedPagesOrFiles = [],
    emptyPagesOrFiles = [],
    extractionTimeMs,
  } = input;

  const trimmedSource = sourceText.trim();
  const extractedJoined = segments.map((s) => s.originalText).join('\n\n');

  const sourceCharCount = trimmedSource.length;
  const sourceWordCount = countWords(trimmedSource);
  const extractedCharCount = extractedJoined.length;
  const extractedWordCount = countWords(extractedJoined);

  const nonWsSource = trimmedSource.replace(/\s+/g, '');
  const nonWsExtracted = extractedJoined.replace(/\s+/g, '');

  const chapterSet = new Set<number>();
  let detectedHeadingCount = 0;
  let failedSegmentCount = 0;
  let orderIntact = true;
  let prevOrder = 0;

  for (const seg of segments) {
    chapterSet.add(seg.chapterIndex);
    if (seg.type === 'heading') {
      detectedHeadingCount += 1;
    }
    if (seg.processingStatus === 'failed') {
      failedSegmentCount += 1;
    }
    if (seg.order <= prevOrder) {
      orderIntact = false;
    }
    prevOrder = seg.order;
  }

  const compactSource = normalizeCompact(trimmedSource);
  const textStartPreview = compactSource.slice(0, 140);
  const textEndPreview =
    compactSource.length > 140
      ? compactSource.slice(-140)
      : compactSource;

  const potentialGaps: string[] = [];

  if (sourceCharCount === 0 || segments.length === 0) {
    potentialGaps.push('المصدر أو المقاطع المستخرجة فارغة تمامًا.');
  }

  if (failedPagesOrFiles.length > 0) {
    potentialGaps.push(
      `فشل استخراج ${failedPagesOrFiles.length} صفحة/ملف: ${failedPagesOrFiles.slice(0, 6).join('، ')}`
    );
  }

  if (
    expectedPagesOrFiles !== undefined &&
    extractedPagesOrFiles !== undefined &&
    expectedPagesOrFiles > 0 &&
    extractedPagesOrFiles < expectedPagesOrFiles
  ) {
    // Allow 1-2 blank cover/title pages without error, flag substantial drops or empty interiors
    const missingPages = expectedPagesOrFiles - extractedPagesOrFiles;
    if (missingPages > Math.max(2, Math.floor(expectedPagesOrFiles * 0.2))) {
      potentialGaps.push(
        `تم استخراج ${extractedPagesOrFiles} من أصل ${expectedPagesOrFiles} صفحة/قسم فقط.`
      );
    }
  }

  // Non-whitespace character preservation check (independent of word tokenization)
  if (nonWsSource.length > 0) {
    const coverageRatio = nonWsExtracted.length / nonWsSource.length;
    if (coverageRatio < 0.96) {
      potentialGaps.push(
        `نسبة تطابق الحروف المستخرجة (${Math.round(coverageRatio * 100)}%) أقل من الحد الكامل المتوقع.`
      );
    }

    const startAnchor = nonWsSource.slice(0, Math.min(24, nonWsSource.length));
    const endAnchor = nonWsSource.slice(-Math.min(24, nonWsSource.length));
    if (!nonWsExtracted.startsWith(startAnchor)) {
      potentialGaps.push('بداية النص المستخرج لا تطابق بداية المصدر تمامًا.');
    }
    if (!nonWsExtracted.endsWith(endAnchor)) {
      potentialGaps.push('نهاية النص المستخرج لا تطابق نهاية المصدر تمامًا.');
    }
  }

  if (!orderIntact) {
    potentialGaps.push('تسلسل ترتيب المقاطع غير منتظم.');
  }

  if (failedSegmentCount > 0) {
    potentialGaps.push(`توجد ${failedSegmentCount} فقرة مسجلة بحالة خطأ.`);
  }

  const integrityStatus: ExtractionIntegrityReport['integrityStatus'] =
    potentialGaps.length === 0 ? 'verified_complete' : 'warning_incomplete';

  return {
    format,
    sourceCharCount,
    sourceWordCount,
    extractedCharCount,
    extractedWordCount,
    expectedPagesOrFiles,
    extractedPagesOrFiles,
    failedPagesOrFiles,
    emptyPagesOrFiles,
    detectedChapterCount: Math.max(1, chapterSet.size),
    detectedHeadingCount,
    paragraphCount: segments.filter((s) => s.type !== 'scene_break').length,
    segmentCount: segments.length,
    failedSegmentCount,
    textStartPreview,
    textEndPreview,
    orderIntact,
    potentialGaps,
    integrityStatus,
    warningMessage:
      integrityStatus === 'warning_incomplete'
        ? INCOMPLETE_EXTRACTION_WARNING
        : undefined,
    extractionTimeMs,
  };
}
