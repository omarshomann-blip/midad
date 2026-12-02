import { buildExtractionIntegrityReport, countWords } from './extractionIntegrity';
import type {
  BookDocument,
  BookMemory,
  CertificationStatus,
  ChapterCompletenessReport,
  CompletenessAuditResult,
  GlossaryTerm,
  Segment,
  SegmentType,
  TranslationBatchRecord,
  TranslationIssue,
  TranslationStyle,
  WorkflowStageStatus,
} from '../types/midad';

export interface BatchSlice {
  batchIndex: number;
  chapterIndex: number;
  segments: Segment[];
  startOrder: number;
  endOrder: number;
}

/**
 * Checks whether a segment is already translated & valid (skipping redundant API calls).
 */
export function isSegmentReadyAndComplete(seg: Segment): boolean {
  if (seg.type === 'scene_break') return true;
  if (seg.isManuallyApproved && seg.translatedText.trim().length > 0) return true;
  if (!seg.translatedText || seg.translatedText.trim().length === 0) return false;
  if (
    seg.processingStatus === 'failed' ||
    seg.translationStatus === 'failed' ||
    seg.translationStatus === 'needs_retry' ||
    seg.certification === 'failed_verification'
  ) {
    return false;
  }
  return true;
}

/**
 * Groups pending segments into scene-aware batches without splitting mid-dialogue
 * when adjacent dialogue turns share a character count budget.
 */
export function prepareIncrementalBatches(
  segments: Segment[],
  resumeAfterOrder: number,
  maxCharsPerBatch = 4600,
  maxSegmentsPerBatch = 10,
  skipCompleted = false
): BatchSlice[] {
  const remaining = segments.filter(
    (s) =>
      s.order > resumeAfterOrder &&
      (!skipCompleted || !isSegmentReadyAndComplete(s))
  );
  if (remaining.length === 0) return [];

  const batches: BatchSlice[] = [];
  let current: Segment[] = [];
  let currentChars = 0;

  for (let i = 0; i < remaining.length; i++) {
    const seg = remaining[i];
    const segLen = seg.originalText.length;
    const prev = current[current.length - 1];

    const chapterChanged = prev && prev.chapterIndex !== seg.chapterIndex;
    const isDialogue =
      seg.type === 'direct_dialogue' || seg.type === 'indirect_dialogue';
    const prevWasDialogue =
      prev &&
      (prev.type === 'direct_dialogue' || prev.type === 'indirect_dialogue');

    const softLimit =
      isDialogue && prevWasDialogue
        ? Math.floor(maxCharsPerBatch * 1.25)
        : maxCharsPerBatch;

    if (
      current.length > 0 &&
      (chapterChanged ||
        current.length >= maxSegmentsPerBatch ||
        currentChars + segLen > softLimit)
    ) {
      batches.push({
        batchIndex: batches.length + 1,
        chapterIndex: current[0].chapterIndex,
        segments: current,
        startOrder: current[0].order,
        endOrder: current[current.length - 1].order,
      });
      current = [];
      currentChars = 0;
    }

    current.push(seg);
    currentChars += segLen;
  }

  if (current.length > 0) {
    batches.push({
      batchIndex: batches.length + 1,
      chapterIndex: current[0].chapterIndex,
      segments: current,
      startOrder: current[0].order,
      endOrder: current[current.length - 1].order,
    });
  }

  return batches;
}

/**
 * Builds persistent TranslationBatchRecord items ordered so Chapter 1 batches come first
 * (allowing immediate reading once Chapter 1 finishes) followed by subsequent chapters.
 */
export function buildBookBatchPlan(
  book: Pick<BookDocument, 'id' | 'segments' | 'batches'>,
  maxCharsPerBatch = 4600,
  maxSegmentsPerBatch = 10
): TranslationBatchRecord[] {
  const chapterIndexes = Array.from(
    new Set(book.segments.map((s) => s.chapterIndex))
  ).sort((a, b) => a - b);

  const plan: TranslationBatchRecord[] = [];
  let globalOrder = 1;

  for (const chIdx of chapterIndexes) {
    const chPending = book.segments.filter(
      (s) => s.chapterIndex === chIdx && !isSegmentReadyAndComplete(s)
    );
    if (chPending.length === 0) continue;

    const slices = prepareIncrementalBatches(
      chPending,
      0,
      maxCharsPerBatch,
      maxSegmentsPerBatch
    );

    for (const slice of slices) {
      const batchId = `${book.id}-ch${chIdx}-b${globalOrder}`;
      const existing = book.batches?.find(
        (b) =>
          b.segmentIds.length === slice.segments.length &&
          b.segmentIds[0] === slice.segments[0].id
      );

      plan.push({
        batchId: existing?.batchId ?? batchId,
        chapterIndex: chIdx,
        orderIndex: globalOrder++,
        segmentIds: slice.segments.map((s) => s.id),
        segmentCount: slice.segments.length,
        translationStatus: existing?.translationStatus === 'Failed' ? 'Needs Retry' : 'Pending',
        reviewStatus: 'Pending',
        status: existing?.status === 'Failed' ? 'Needs Retry' : 'Pending',
        attempts: existing?.attempts ?? 0,
        resultsCount: 0,
        error: existing?.error,
      });
    }
  }

  return plan;
}

/**
 * Audits a translated segment against source length, language script coverage,
 * sentence coverage, and poetic line preservation to catch summarization or untranslated sentences.
 */
export function inspectTranslationFidelitySignals(
  originalText: string,
  translatedText: string,
  segmentType: SegmentType = 'narration'
): {
  untranslated: boolean;
  untranslatedSentence: boolean;
  abbreviated: boolean;
  omittedSentence: boolean;
  divergent: boolean;
  reason?: string;
} {
  const orig = originalText.trim();
  const trans = translatedText.trim();

  if (!trans || trans.length < 2) {
    return {
      untranslated: true,
      untranslatedSentence: true,
      abbreviated: false,
      omittedSentence: true,
      divergent: true,
      reason: 'الترجمة فارغة أو مفقودة.',
    };
  }

  if (segmentType === 'scene_break') {
    return {
      untranslated: false,
      untranslatedSentence: false,
      abbreviated: false,
      omittedSentence: false,
      divergent: false,
    };
  }

  const origWords = countWords(orig);
  const transWords = countWords(trans);
  const latinCharsInOrig = (orig.match(/[A-Za-z]/g) || []).length;
  const arabicCharsInOrig = (orig.match(/[\u0600-\u06FF]/g) || []).length;
  const latinCharsInTrans = (trans.match(/[A-Za-z]/g) || []).length;
  const arabicCharsInTrans = (trans.match(/[\u0600-\u06FF]/g) || []).length;

  // Detect untranslated English text copied straight through or left mid-paragraph
  const sourceWasNonArabic = latinCharsInOrig >= 18 && arabicCharsInOrig < 5;
  const untranslated =
    sourceWasNonArabic &&
    (arabicCharsInTrans < 4 ||
      (latinCharsInTrans / Math.max(1, trans.replace(/\s+/g, '').length) > 0.45 &&
        latinCharsInTrans > 20));

  // Detect untranslated English sentence embedded inside an Arabic paragraph (excluding short proper names)
  const longEnglishSentencesInTrans = (
    trans.match(/(?:^|[.!؟?\n]\s*)[A-Za-z][A-Za-z\s,'’"-]{28,}[.!?]/g) || []
  ).length;
  const untranslatedSentence =
    sourceWasNonArabic && (untranslated || longEnglishSentencesInTrans > 0);

  // Detect summarization / truncation on multi-sentence or long paragraphs
  const ratio = transWords / Math.max(1, origWords);
  const abbreviated = origWords >= 28 && ratio < 0.42;

  const origSentenceStops = (orig.match(/[.!?]+(?=\s|$|["”»])/g) || []).length;
  const transSentenceStops = (trans.match(/[.!?؟؛،\n]+/g) || []).length;
  const omittedSentence =
    (origSentenceStops >= 4 && transSentenceStops < Math.floor(origSentenceStops * 0.45)) ||
    ((segmentType === 'poetry' || segmentType === 'song') &&
      orig.split('\n').filter((l) => l.trim()).length >= 3 &&
      trans.split('\n').filter((l) => l.trim()).length <
        Math.max(2, orig.split('\n').filter((l) => l.trim()).length - 1));

  const divergent = origWords >= 20 && (ratio > 2.6 || ratio < 0.32);

  let reason: string | undefined;
  if (untranslated) reason = 'تحتوي الترجمة على نص غير مترجم من المصدر.';
  else if (untranslatedSentence) reason = 'توجد جملة كاملة بقيت دون ترجمة داخل الفقرة.';
  else if (abbreviated) reason = 'طول الترجمة يوحي باختصار أو تلخيص غير مسموح.';
  else if (omittedSentence) reason = 'يبدو أن بعض الجمل أو الأسطر الشعرية لم تُمثَّل بالكامل.';
  else if (divergent) reason = 'تباين حاد غير مبرر في الحجم مقارنة بالمصدر.';

  return {
    untranslated,
    untranslatedSentence,
    abbreviated,
    omittedSentence,
    divergent,
    reason,
  };
}

/**
 * Checks whether approved glossary Arabic equivalents are respected in a translation
 * whenever the original term appears in the source segment.
 */
export function auditGlossaryConsistency(
  originalText: string,
  translatedText: string,
  glossary: GlossaryTerm[]
): { term: GlossaryTerm; missingArabic: string }[] {
  const mismatches: { term: GlossaryTerm; missingArabic: string }[] = [];
  const lowerOrig = originalText.toLowerCase();

  for (const term of glossary) {
    if (!term.originalTerm) continue;
    if (lowerOrig.includes(term.originalTerm.toLowerCase())) {
      const expected = term.keepOriginalFictional
        ? term.originalTerm
        : term.approvedArabic;
      if (expected && !translatedText.includes(expected)) {
        mismatches.push({ term, missingArabic: expected });
      }
    }
  }
  return mismatches;
}

/**
 * Verifies post-translation completeness and alignment against source segments:
 * paragraph count, order preservation, zero missing/empty paragraphs,
 * zero duplicate translations across distinct long paragraphs, and anti-abbreviation signals.
 */
export function verifyTranslationCompleteness(
  sourceSegments: Pick<Segment, 'id' | 'order' | 'originalText' | 'type'>[],
  outputs: { segmentId: string; translatedText: string }[]
): CompletenessAuditResult {
  const expectedIds = new Set(sourceSegments.map((s) => s.id));
  const outById = new Map<string, string>();
  const extraIds: string[] = [];

  for (const item of outputs) {
    if (!expectedIds.has(item.segmentId)) {
      extraIds.push(item.segmentId);
    } else if (!outById.has(item.segmentId)) {
      outById.set(item.segmentId, (item.translatedText || '').trim());
    }
  }

  const missingSegmentIds: string[] = [];
  const untranslatedSegmentIds: string[] = [];
  const abbreviatedSegmentIds: string[] = [];
  const untranslatedSentenceIds: string[] = [];
  const seenNormalized = new Map<string, string>();
  const duplicateTranslations: string[] = [];

  let prevOrder = 0;
  let orderPreserved = true;

  for (const seg of sourceSegments) {
    if (seg.order <= prevOrder) orderPreserved = false;
    prevOrder = seg.order;

    if (!outById.has(seg.id)) {
      missingSegmentIds.push(seg.id);
      continue;
    }

    const tr = outById.get(seg.id) || '';
    const sig = inspectTranslationFidelitySignals(seg.originalText, tr, seg.type);
    if (!tr || tr.length < 2 || sig.untranslated) {
      untranslatedSegmentIds.push(seg.id);
      continue;
    }
    if (sig.untranslatedSentence) {
      untranslatedSentenceIds.push(seg.id);
    }
    if (sig.abbreviated) {
      abbreviatedSegmentIds.push(seg.id);
    }

    const normTr = tr.replace(/\s+/g, ' ').trim();
    if (normTr.length >= 24) {
      const prevSegId = seenNormalized.get(normTr);
      if (prevSegId) {
        const prevSource = sourceSegments
          .find((s) => s.id === prevSegId)
          ?.originalText.trim();
        if (prevSource && prevSource !== seg.originalText.trim()) {
          duplicateTranslations.push(seg.id);
        }
      } else {
        seenNormalized.set(normTr, seg.id);
      }
    }
  }

  const passed =
    missingSegmentIds.length === 0 &&
    untranslatedSegmentIds.length === 0 &&
    duplicateTranslations.length === 0 &&
    abbreviatedSegmentIds.length === 0 &&
    extraIds.length === 0 &&
    orderPreserved &&
    outputs.length === sourceSegments.length;

  const summary = passed
    ? `اكتمل التحقق البنيوي لـ ${sourceSegments.length} فقرة دون فقد أو اختصار أو تكرار.`
    : `تعذر اعتماد الاكتمال: مفقود (${missingSegmentIds.length})، غير مترجم (${untranslatedSegmentIds.length})، مختصر (${abbreviatedSegmentIds.length})، مكرر (${duplicateTranslations.length})، زائد (${extraIds.length}).`;

  return {
    passed,
    expectedCount: sourceSegments.length,
    actualCount: outputs.length,
    missingSegmentIds,
    untranslatedSegmentIds,
    duplicateTranslations,
    abbreviatedSegmentIds,
    untranslatedSentenceIds,
    orderPreserved,
    summary,
  };
}

/**
 * Full 10-point Chapter Completeness Test executed after translating a chapter.
 */
export function runChapterCompletenessTest(
  chapterSegments: Segment[]
): ChapterCompletenessReport {
  const ordered = [...chapterSegments].sort((a, b) => a.order - b.order);
  const first = ordered[0];
  const chapterIndex = first?.chapterIndex ?? 1;
  const chapterTitle = first?.chapterTitle ?? `الفصل ${chapterIndex}`;

  const translatable = ordered.filter((s) => s.type !== 'scene_break');
  const untranslatedIds: string[] = [];
  const failedIds: string[] = [];
  const untranslatedSentenceIds: string[] = [];
  const omittedSentenceIds: string[] = [];
  const abbreviatedIds: string[] = [];
  const divergentIds: string[] = [];
  const duplicateIds: string[] = [];
  const seenNormalized = new Map<string, string>();

  let prevOrder = 0;
  let orderPreserved = true;

  for (const seg of ordered) {
    if (seg.order <= prevOrder) orderPreserved = false;
    prevOrder = seg.order;
  }

  let translatedCount = 0;
  for (const seg of translatable) {
    if (seg.processingStatus === 'failed' || seg.translationStatus === 'failed') {
      failedIds.push(seg.id);
    }

    const tr = (seg.translatedText || '').trim();
    if (!tr) {
      untranslatedIds.push(seg.id);
      continue;
    }

    const sig = inspectTranslationFidelitySignals(seg.originalText, tr, seg.type);
    if (sig.untranslated) {
      untranslatedIds.push(seg.id);
      continue;
    }

    translatedCount += 1;
    if (sig.untranslatedSentence) untranslatedSentenceIds.push(seg.id);
    if (sig.omittedSentence) omittedSentenceIds.push(seg.id);
    if (sig.abbreviated) abbreviatedIds.push(seg.id);
    if (sig.divergent) divergentIds.push(seg.id);

    const norm = tr.replace(/\s+/g, ' ').trim();
    if (norm.length >= 24) {
      const prevId = seenNormalized.get(norm);
      if (prevId) {
        const prevOrig = translatable.find((s) => s.id === prevId)?.originalText.trim();
        if (prevOrig && prevOrig !== seg.originalText.trim()) {
          duplicateIds.push(seg.id);
        }
      } else {
        seenNormalized.set(norm, seg.id);
      }
    }
  }

  const passed =
    translatable.length > 0 &&
    translatedCount === translatable.length &&
    untranslatedIds.length === 0 &&
    failedIds.length === 0 &&
    orderPreserved &&
    untranslatedSentenceIds.length === 0 &&
    omittedSentenceIds.length === 0 &&
    abbreviatedIds.length === 0 &&
    duplicateIds.length === 0;

  const summary = passed
    ? `اجتاز الفصل (${translatedCount}/${translatable.length} فقرة مترجمة بالكامل دون حذف أو اختصار أو تكرار).`
    : `الفصل غير مكتمل الاعتماد: مترجم ${translatedCount}/${translatable.length} | متبقٍ (${untranslatedIds.length}) | فشل (${failedIds.length}) | اختصار محتمل (${abbreviatedIds.length}) | جمل مفقودة (${omittedSentenceIds.length}).`;

  return {
    chapterIndex,
    chapterTitle,
    originalCount: translatable.length,
    translatedCount,
    untranslatedIds,
    failedIds,
    orderPreserved,
    untranslatedSentenceIds,
    omittedSentenceIds,
    abbreviatedIds,
    divergentIds,
    duplicateIds,
    passed,
    summary,
  };
}

/**
 * Protects manually approved user edits from being overwritten during re-translation.
 * Records new translation in version history so nothing is lost.
 */
export function mergeTranslationResult(
  segment: Segment,
  incoming: {
    translatedText: string;
    style: TranslationStyle;
    certification: CertificationStatus;
    reviewExecuted?: boolean;
    issues?: TranslationIssue[];
    modelUsed: string;
    contextNotes?: string;
    ambiguityNote?: string;
  }
): Segment {
  const now = new Date().toISOString();
  const reviewExecuted = Boolean(incoming.reviewExecuted);
  const newVersion = {
    versionId: `ver-${segment.versions.length + 1}-${Date.now()}`,
    text: incoming.translatedText,
    style: incoming.style,
    createdAt: now,
    source: 'ai_pipeline' as const,
    modelUsed: incoming.modelUsed,
    isApproved: reviewExecuted && incoming.certification === 'approved',
  };

  if (segment.isManuallyApproved) {
    return {
      ...segment,
      versions: [...segment.versions, newVersion],
      contextNotes: incoming.contextNotes ?? segment.contextNotes,
      ambiguityNote: incoming.ambiguityNote ?? segment.ambiguityNote,
    };
  }

  const effectiveCertification: CertificationStatus =
    !reviewExecuted && incoming.certification === 'approved'
      ? 'needs_review'
      : incoming.certification;

  let workflowStatus: WorkflowStageStatus = 'translated';
  if (effectiveCertification === 'failed_verification') {
    workflowStatus = 'failed';
  } else if (reviewExecuted && effectiveCertification === 'approved') {
    workflowStatus = 'reviewed';
  } else if (reviewExecuted && effectiveCertification === 'needs_review') {
    workflowStatus = 'needs_additional_review';
  }

  const hasValidText = Boolean(incoming.translatedText && incoming.translatedText.trim().length > 0);

  return {
    ...segment,
    previousTranslation:
      segment.translatedText && segment.translatedText !== incoming.translatedText
        ? segment.translatedText
        : segment.previousTranslation,
    translatedText: incoming.translatedText || segment.translatedText,
    appliedStyle: incoming.style,
    certification: effectiveCertification,
    workflowStatus,
    translationStatus:
      effectiveCertification === 'failed_verification' && !hasValidText
        ? 'failed'
        : effectiveCertification === 'failed_verification'
          ? 'needs_retry'
          : 'completed',
    reviewStatus:
      effectiveCertification === 'failed_verification'
        ? 'failed'
        : reviewExecuted && effectiveCertification === 'approved'
          ? 'approved'
          : reviewExecuted
            ? 'needs_fix'
            : 'pending',
    errorMessage:
      effectiveCertification === 'failed_verification'
        ? incoming.issues?.[0]?.reason || 'تتطلب هذه الفقرة إعادة معالجة.'
        : undefined,
    contextNotes: incoming.contextNotes ?? segment.contextNotes,
    ambiguityNote: incoming.ambiguityNote ?? segment.ambiguityNote,
    versions: [...segment.versions, newVersion],
    processingStatus:
      effectiveCertification === 'failed_verification' && !hasValidText
        ? 'failed'
        : 'processed',
    processingError:
      effectiveCertification === 'failed_verification' && !hasValidText
        ? incoming.issues?.[0]?.reason
        : undefined,
  };
}

export function applyManualEdit(
  segment: Segment,
  editedText: string,
  lockFromOverwrite = true
): Segment {
  const now = new Date().toISOString();
  return {
    ...segment,
    previousTranslation: segment.translatedText || segment.previousTranslation,
    translatedText: editedText,
    isManuallyApproved: lockFromOverwrite,
    certification: 'approved',
    workflowStatus: 'reviewed',
    translationStatus: 'completed',
    reviewStatus: 'approved',
    errorMessage: undefined,
    versions: [
      ...segment.versions,
      {
        versionId: `ver-manual-${segment.versions.length + 1}-${Date.now()}`,
        text: editedText,
        style: segment.appliedStyle,
        createdAt: now,
        source: 'manual_edit',
        isApproved: true,
      },
    ],
  };
}

export function acceptSuggestedFixOnSegment(
  segment: Segment,
  suggestedFix: string
): Segment {
  const now = new Date().toISOString();
  return {
    ...segment,
    previousTranslation: segment.translatedText || segment.previousTranslation,
    translatedText: suggestedFix,
    certification: 'approved',
    workflowStatus: 'reviewed',
    translationStatus: 'completed',
    reviewStatus: 'approved',
    errorMessage: undefined,
    versions: [
      ...segment.versions,
      {
        versionId: `ver-fix-${segment.versions.length + 1}-${Date.now()}`,
        text: suggestedFix,
        style: segment.appliedStyle,
        createdAt: now,
        source: 'suggested_fix',
        isApproved: true,
      },
    ],
  };
}

/**
 * Inspects and repairs an existing BookDocument without deleting user data:
 * - Audits original vs translated coverage per chapter
 * - Rebuilds extraction integrity when rawSourceText is present
 * - Clearly flags books missing raw source text without inventing missing text
 */
export function inspectAndRepairBookDocument(book: BookDocument): BookDocument {
  const repairedSegments: Segment[] = book.segments.map((seg): Segment => {
    if (seg.type === 'scene_break') return seg;
    if (!seg.translatedText?.trim()) {
      return {
        ...seg,
        translationStatus: seg.translationStatus ?? 'pending',
        reviewStatus: seg.reviewStatus ?? 'pending',
      };
    }

    const sig = inspectTranslationFidelitySignals(
      seg.originalText,
      seg.translatedText,
      seg.type
    );

    if (sig.abbreviated || sig.untranslated || sig.omittedSentence) {
      return {
        ...seg,
        certification:
          seg.isManuallyApproved ? seg.certification : 'needs_review',
        translationStatus: seg.isManuallyApproved
          ? 'completed'
          : 'needs_retry',
        reviewStatus: seg.isManuallyApproved ? 'approved' : 'needs_fix',
        errorMessage: sig.reason,
      };
    }

    return {
      ...seg,
      translationStatus: seg.translationStatus ?? 'completed',
      reviewStatus:
        seg.reviewStatus ??
        (seg.certification === 'approved' ? 'approved' : 'needs_fix'),
    };
  });

  const chapters = Array.from(
    new Set(repairedSegments.map((s) => s.chapterIndex))
  ).sort((a, b) => a - b);

  const chapterReports: Record<number, ChapterCompletenessReport> = {};
  for (const chIdx of chapters) {
    const chSegs = repairedSegments.filter((s) => s.chapterIndex === chIdx);
    chapterReports[chIdx] = runChapterCompletenessTest(chSegs);
  }

  let extractionIntegrity = book.extractionIntegrity;
  let repairNotice = book.repairNotice;

  if (book.rawSourceText && !extractionIntegrity) {
    extractionIntegrity = buildExtractionIntegrityReport({
      format: book.sourceFormat ?? 'txt',
      sourceText: book.rawSourceText,
      segments: repairedSegments,
    });
  } else if (!book.rawSourceText && !extractionIntegrity && book.id !== 'book-fog-harbor-letters') {
    const reconstructedSource = repairedSegments.map((s) => s.originalText).join('\n\n');
    extractionIntegrity = {
      ...buildExtractionIntegrityReport({
        format: book.sourceFormat ?? 'txt',
        sourceText: reconstructedSource,
        segments: repairedSegments,
      }),
      integrityStatus: 'warning_incomplete',
      warningMessage:
        'لم يتم التحقق من استخراج الكتاب بالكامل. بعض أجزاء المصدر قد تكون مفقودة أو تحتاج إلى مراجعة.',
    };
    repairNotice =
      'هذا الكتاب محفوظ من نسخة سابقة دون الاحتفاظ بملف المصدر الأصلي؛ يرجى إعادة رفع الملف الأصلي إذا كانت هناك أجزاء مفقودة.';
  }

  const batches =
    book.batches && book.batches.length > 0
      ? book.batches
      : buildBookBatchPlan({
          id: book.id,
          segments: repairedSegments,
          batches: book.batches,
        });

  return {
    ...book,
    segments: repairedSegments,
    extractionIntegrity,
    chapterReports,
    batches,
    repairNotice,
  };
}

/**
 * Incrementally enriches BookMemory with newly grounded characters, places, and glossary terms
 * extracted from a processed batch, strictly anchored to the source segment's revealOrder
 * and never overwriting already-approved glossary terms.
 */
export function mergeExtractedEntitiesIntoMemory(
  memory: BookMemory,
  extracted: {
    characters?: { name: string; originalName: string; trait: string; sourceSegmentId: string; evidenceQuote: string }[];
    places?: { name: string; originalName: string; description: string; sourceSegmentId: string; evidenceQuote: string }[];
    newGlossaryTerms?: { originalTerm: string; suggestedArabic: string; category: string; definition: string; sourceSegmentId: string }[];
  },
  segments: Segment[]
): BookMemory {
  const segById = new Map(segments.map((s) => [s.id, s]));
  const characters = [...memory.characters];
  const places = [...memory.places];
  const glossary = [...memory.glossary];

  for (const ch of extracted.characters ?? []) {
    if (!ch.name?.trim()) continue;
    const seg = segById.get(ch.sourceSegmentId);
    const revealOrder = seg?.order ?? 1;
    const existingIdx = characters.findIndex(
      (c) =>
        c.name === ch.name.trim() ||
        (ch.originalName &&
          c.originalName.toLowerCase() === ch.originalName.trim().toLowerCase())
    );
    if (existingIdx === -1) {
      characters.push({
        id: `char-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: ch.name.trim(),
        originalName: ch.originalName?.trim() || ch.name.trim(),
        titles: [],
        identitySummary: ch.trait?.trim() || `شخصية ورد ذكرها عند الموضع #${revealOrder}.`,
        firstAppearanceOrder: revealOrder,
        traits: ch.trait
          ? [
              {
                trait: ch.trait.trim(),
                revealOrder,
                sourceSegmentId: ch.sourceSegmentId,
                evidenceQuote: ch.evidenceQuote || '',
              },
            ]
          : [],
        relationships: [],
        actions: [],
        placesVisited: [],
        voiceObservations: [],
        sourceRefs: [
          {
            segmentId: ch.sourceSegmentId,
            order: revealOrder,
            quote: ch.evidenceQuote || '',
          },
        ],
      });
    } else if (ch.trait) {
      const existing = characters[existingIdx];
      const alreadyHas = existing.traits.some((t) => t.trait === ch.trait.trim());
      if (!alreadyHas) {
        characters[existingIdx] = {
          ...existing,
          traits: [
            ...existing.traits,
            {
              trait: ch.trait.trim(),
              revealOrder,
              sourceSegmentId: ch.sourceSegmentId,
              evidenceQuote: ch.evidenceQuote || '',
            },
          ],
        };
      }
    }
  }

  for (const pl of extracted.places ?? []) {
    if (!pl.name?.trim()) continue;
    const seg = segById.get(pl.sourceSegmentId);
    const revealOrder = seg?.order ?? 1;
    const existingIdx = places.findIndex(
      (p) =>
        p.name === pl.name.trim() ||
        (pl.originalName &&
          p.originalName.toLowerCase() === pl.originalName.trim().toLowerCase())
    );
    if (existingIdx === -1) {
      places.push({
        id: `place-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: pl.name.trim(),
        originalName: pl.originalName?.trim() || pl.name.trim(),
        siteType: 'موقع سردي',
        region: 'مذكور في النص',
        firstAppearanceOrder: revealOrder,
        descriptions: pl.description
          ? [
              {
                text: pl.description.trim(),
                revealOrder,
                sourceSegmentId: pl.sourceSegmentId,
                quote: pl.evidenceQuote || '',
              },
            ]
          : [],
        geographicRelations: [],
        charactersArrived: [],
        eventIds: [],
        sourceRefs: [
          {
            segmentId: pl.sourceSegmentId,
            order: revealOrder,
            quote: pl.evidenceQuote || '',
          },
        ],
      });
    }
  }

  const validCategories = new Set<GlossaryTerm['category']>([
    'character',
    'place',
    'title',
    'people_race',
    'weapon_artifact',
    'world_term',
    'cultural_term',
    'fictional_language',
  ]);

  for (const term of extracted.newGlossaryTerms ?? []) {
    if (!term.originalTerm?.trim() || !term.suggestedArabic?.trim()) continue;
    const exists = glossary.some(
      (g) => g.originalTerm.toLowerCase() === term.originalTerm.trim().toLowerCase()
    );
    if (exists) continue;
    const seg = segById.get(term.sourceSegmentId);
    const revealOrder = seg?.order ?? 1;
    const category = validCategories.has(term.category as GlossaryTerm['category'])
      ? (term.category as GlossaryTerm['category'])
      : 'world_term';
    glossary.push({
      id: `term-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      originalTerm: term.originalTerm.trim(),
      approvedArabic: term.suggestedArabic.trim(),
      category,
      documentedDefinition: term.definition?.trim() || 'مصطلح مستخرج من النص.',
      firstAppearanceOrder: revealOrder,
      occurrences: seg
        ? [{ segmentId: seg.id, order: seg.order, quote: seg.originalText.slice(0, 80) }]
        : [],
      literalTranslationPolicy:
        category === 'fictional_language' ? 'keep_original' : 'contextual_arabic',
      keepOriginalFictional: category === 'fictional_language',
    });
  }

  return {
    ...memory,
    characters,
    places,
    glossary,
  };
}
