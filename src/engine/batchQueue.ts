import { filterBookAtCheckpoint } from './spoilerGuard';
import {
  buildBookBatchPlan,
  isSegmentReadyAndComplete,
  mergeExtractedEntitiesIntoMemory,
  mergeTranslationResult,
  runChapterCompletenessTest,
} from './translationGuards';
import type {
  BookDocument,
  ChapterCompletenessReport,
  CompletenessAuditResult,
  Segment,
  SegmentType,
  TranslationBatchRecord,
} from '../types/midad';

export interface ServerProcessedBatchResponse {
  results: Array<{
    segmentId: string;
    detectedType: SegmentType;
    speakerName: string;
    speakerConfidence: 'confirmed' | 'probable' | 'unknown';
    speakerEvidence: string;
    stageA: {
      directMeaning: string;
      intendedMeaning: string;
      idiomsAndMetaphors: string[];
      literaryTone: string;
      speakerMood: string;
      pronounReferences: string[];
      relationToPrevious: string;
      hasGenuineAmbiguity: boolean;
      ambiguityNote?: string;
    };
    stageB_initialTranslation: string;
    stageC_literaryNotes: string[];
    stageD_fidelityFindings: string[];
    reviewedRevisedTranslation?: string;
    reviewExecuted: boolean;
    certification: 'approved' | 'needs_review' | 'failed_verification';
    issues: Array<{
      stage: 'literary_review' | 'fidelity_audit';
      location: string;
      reason: string;
      suggestedFix: string;
    }>;
    finalCandidateTranslation: string;
    mainEvent: string;
    contextNotes: string;
    modelUsed: string;
  }>;
  completenessAudit?: CompletenessAuditResult;
  extractedEntities?: {
    characters?: { name: string; originalName: string; trait: string; sourceSegmentId: string; evidenceQuote: string }[];
    places?: { name: string; originalName: string; description: string; sourceSegmentId: string; evidenceQuote: string }[];
    newGlossaryTerms?: { originalTerm: string; suggestedArabic: string; category: string; definition: string; sourceSegmentId: string }[];
  };
  modelsUsed?: string[];
  timings?: {
    translationMs: number;
    reviewMs: number;
    totalMs: number;
  };
}

export function buildBatchRequestPayload(
  book: BookDocument,
  targetSegments: Segment[],
  allowPaidModels: boolean
) {
  const minOrderInBatch = Math.min(...targetSegments.map((s) => s.order));
  const maxOrderInBatch = Math.max(...targetSegments.map((s) => s.order));
  const boundedKnowledge = filterBookAtCheckpoint(book, maxOrderInBatch);

  const precedingNeighborTexts = book.segments
    .filter((s) => s.order < minOrderInBatch && s.type !== 'scene_break')
    .slice(-2)
    .map((s) => ({ order: s.order, text: s.originalText }));

  const followingLookaheadTexts = book.segments
    .filter((s) => s.order > maxOrderInBatch && s.type !== 'scene_break')
    .slice(0, 2)
    .map((s) => ({ order: s.order, text: s.originalText }));

  const priorContextSummary = book.segments
    .filter((s) => s.order < minOrderInBatch && s.mainEvent)
    .slice(-5)
    .map((s) => `#${s.order}: ${s.mainEvent}`)
    .join('\n');

  const combinedLower = [
    ...targetSegments.map((s) => s.originalText),
    ...precedingNeighborTexts.map((n) => n.text),
    ...followingLookaheadTexts.map((n) => n.text),
  ]
    .join('\n')
    .toLowerCase();

  const relevantGlossary = boundedKnowledge.glossary.filter(
    (g) => !g.originalTerm || combinedLower.includes(g.originalTerm.toLowerCase()) || boundedKnowledge.glossary.length <= 20
  );

  const relevantVoices = boundedKnowledge.characters.filter(
    (c) =>
      boundedKnowledge.characters.length <= 12 ||
      combinedLower.includes(c.name.toLowerCase()) ||
      combinedLower.includes(c.originalName.toLowerCase())
  );

  return {
    bookTitle: book.title,
    author: book.author,
    chapterTitle: targetSegments[0]?.chapterTitle ?? book.title,
    segments: targetSegments.map((s) => ({
      id: s.id,
      order: s.order,
      chapterTitle: s.chapterTitle,
      originalText: s.originalText,
      type: s.type,
      speaker: s.speaker,
    })),
    precedingNeighborTexts,
    followingLookaheadTexts,
    styleSettings: book.styleSettings,
    glossary: relevantGlossary.map((g) => ({
      originalTerm: g.originalTerm,
      approvedArabic: g.approvedArabic,
      keepOriginalFictional: g.keepOriginalFictional,
    })),
    characterVoices: relevantVoices.map((c) => ({
      name: c.name,
      styleProfile: c.derivedStyleProfile,
      relationships: c.relationships.map((r) => `${r.targetName}: ${r.relation}`),
    })),
    priorContextSummary,
    allowPaidModels,
  };
}

export function applyServerBatchResponseToBook(
  book: BookDocument,
  targetSegments: Segment[],
  data: ServerProcessedBatchResponse,
  batchId?: string
): BookDocument {
  const outputs = data.results ?? [];
  const maxOrderInBatch = Math.max(...targetSegments.map((s) => s.order));

  const updatedSegments = book.segments.map((seg) => {
    const match = outputs.find((o) => o.segmentId === seg.id);
    if (!match) return seg;

    const merged = mergeTranslationResult(seg, {
      translatedText: match.finalCandidateTranslation,
      style: book.styleSettings.style,
      certification: match.certification,
      reviewExecuted: match.reviewExecuted,
      issues: match.issues,
      modelUsed: match.modelUsed,
      contextNotes: match.contextNotes,
      ambiguityNote: match.stageA.ambiguityNote,
    });

    return {
      ...merged,
      type: match.detectedType,
      mainEvent: match.mainEvent || merged.mainEvent,
      speaker: {
        speakerId: merged.speaker?.speakerId ?? null,
        speakerName: match.speakerName || merged.speaker?.speakerName || 'غير معروف',
        confidence: match.speakerConfidence,
        isDirectSpeech:
          match.detectedType === 'direct_dialogue' ||
          Boolean(merged.speaker?.isDirectSpeech),
        evidenceQuote: match.speakerEvidence || merged.speaker?.evidenceQuote,
        revealOrder: merged.speaker?.revealOrder ?? seg.order,
      },
      pipelineReport: {
        stageA_Analysis: match.stageA,
        stageB_InitialTranslation: match.stageB_initialTranslation,
        stageC_LiteraryReviewNotes: match.stageC_literaryNotes,
        stageD_FidelityAuditFindings: match.stageD_fidelityFindings,
        reviewedRevisedTranslation: match.reviewedRevisedTranslation,
        reviewExecuted: match.reviewExecuted,
        issues: match.issues,
        modelUsed: match.modelUsed,
        processedAt: new Date().toISOString(),
      },
    };
  });

  const enrichedMemory = data.extractedEntities
    ? mergeExtractedEntitiesIntoMemory(book.memory, data.extractedEntities, updatedSegments)
    : book.memory;

  const touchedChapters = new Set(targetSegments.map((s) => s.chapterIndex));
  const chapterReports: Record<number, ChapterCompletenessReport> = {
    ...(book.chapterReports ?? {}),
  };
  for (const chIdx of touchedChapters) {
    const chSegs = updatedSegments.filter((s) => s.chapterIndex === chIdx);
    chapterReports[chIdx] = runChapterCompletenessTest(chSegs);
  }

  let updatedBatches = book.batches;
  if (batchId && updatedBatches) {
    const anyFailed = outputs.some((o) => o.certification === 'failed_verification');
    updatedBatches = updatedBatches.map((b) =>
      b.batchId === batchId
        ? {
            ...b,
            translationStatus: anyFailed ? 'Needs Retry' : 'Completed',
            reviewStatus: anyFailed ? 'Failed' : 'Completed',
            status: anyFailed ? 'Needs Retry' : 'Completed',
            finishedAt: new Date().toISOString(),
            resultsCount: outputs.length,
            durationMs: data.timings?.totalMs,
            error: anyFailed ? 'بعض الفقرات تتطلب إعادة التحقق أو المحاولة.' : undefined,
          }
        : b
    );
  }

  return {
    ...book,
    segments: updatedSegments,
    memory: enrichedMemory,
    chapterReports,
    batches: updatedBatches,
    lastProcessedOrder: Math.max(book.lastProcessedOrder, maxOrderInBatch),
  };
}

export function getBookChapterProgressList(book: BookDocument): Array<{
  chapterIndex: number;
  chapterTitle: string;
  totalCount: number;
  translatedCount: number;
  failedCount: number;
  isComplete: boolean;
}> {
  const map = new Map<
    number,
    {
      chapterIndex: number;
      chapterTitle: string;
      totalCount: number;
      translatedCount: number;
      failedCount: number;
    }
  >();

  for (const seg of book.segments) {
    if (seg.type === 'scene_break') continue;
    let entry = map.get(seg.chapterIndex);
    if (!entry) {
      entry = {
        chapterIndex: seg.chapterIndex,
        chapterTitle: seg.chapterTitle,
        totalCount: 0,
        translatedCount: 0,
        failedCount: 0,
      };
      map.set(seg.chapterIndex, entry);
    }
    entry.totalCount += 1;
    if (seg.processingStatus === 'failed' || seg.translationStatus === 'failed') {
      entry.failedCount += 1;
    }
    if (isSegmentReadyAndComplete(seg)) {
      entry.translatedCount += 1;
    }
  }

  return Array.from(map.values())
    .sort((a, b) => a.chapterIndex - b.chapterIndex)
    .map((e) => ({
      ...e,
      isComplete: e.totalCount > 0 && e.translatedCount === e.totalCount && e.failedCount === 0,
    }));
}

export function ensureBookBatchPlan(
  book: BookDocument,
  onlyFailedOrRetry = false
): TranslationBatchRecord[] {
  const existing = book.batches ?? [];
  if (onlyFailedOrRetry && existing.length > 0) {
    const failed = existing.filter(
      (b) => b.status === 'Failed' || b.status === 'Needs Retry'
    );
    if (failed.length > 0) return failed;
  }

  const freshPlan = buildBookBatchPlan(book, 4600, 10);
  if (freshPlan.length === 0) return [];

  // Preserve Completed batch records from earlier runs while appending pending work
  const completedExisting = existing.filter((b) => b.status === 'Completed');
  return [...completedExisting, ...freshPlan];
}
