import test from 'node:test';
import assert from 'node:assert/strict';
import { FLAGSHIP_BOOK } from '../data/flagshipBook';
import {
  ACCEPTANCE_SCENARIO_SPECS,
  runAcceptanceVerificationSuite,
} from './acceptanceSuite';
import { segmentLiteraryText, verifyLosslessIntegrity } from './segmentation';
import { filterBookAtCheckpoint } from './spoilerGuard';
import {
  acceptSuggestedFixOnSegment,
  applyManualEdit,
  mergeExtractedEntitiesIntoMemory,
  mergeTranslationResult,
  prepareIncrementalBatches,
  verifyTranslationCompleteness,
} from './translationGuards';

test('all 13 acceptance scenarios pass deterministically', () => {
  const results = runAcceptanceVerificationSuite();
  assert.equal(results.length, 13);
  for (const res of results) {
    assert.equal(
      res.passed,
      true,
      `Acceptance scenario failed: ${res.name} -> ${JSON.stringify(res.checks)}`
    );
  }
});

test('lossless segmentation never drops characters or duplicates IDs', () => {
  const combined = ACCEPTANCE_SCENARIO_SPECS.map((s) => s.sampleText).join('\n\n');
  const segments = segmentLiteraryText({ rawText: combined });
  const integrity = verifyLosslessIntegrity(combined, segments);
  assert.equal(integrity.lossless, true);
  assert.equal(integrity.noDuplicates, true);
  assert.equal(integrity.monotonicOrder, true);
  assert.equal(integrity.subSegmentsExact, true);
});

test('spoiler guard strictly blocks future characters, relations, locations, and speaker identities', () => {
  const cp4 = filterBookAtCheckpoint(FLAGSHIP_BOOK, 4);
  assert.equal(cp4.characters.some((c) => c.id === 'char-rowan'), false);
  assert.equal(cp4.characters.some((c) => c.id === 'char-mareen'), false);
  assert.equal(cp4.places.some((p) => p.id === 'place-saltwatch-caves'), false);
  assert.equal(cp4.movements.length, 0);

  // At checkpoint 9, Julian and Clara have moved to river crossing, but Mareen is still hidden
  const cp9 = filterBookAtCheckpoint(FLAGSHIP_BOOK, 9);
  assert.equal(cp9.movements.length, 2);
  assert.equal(cp9.characters.some((c) => c.id === 'char-mareen'), false);
  const seg12At9 = cp9.segments.find((s) => s.id === 'seg-012');
  assert.equal(seg12At9?.speaker?.confidence, 'unknown');

  // At checkpoint 14, Mareen and her reveal on seg-012 become visible
  const cp14 = filterBookAtCheckpoint(FLAGSHIP_BOOK, 14);
  assert.equal(cp14.characters.some((c) => c.id === 'char-mareen'), true);
  const seg12At14 = cp14.segments.find((s) => s.id === 'seg-012');
  assert.equal(seg12At14?.speaker?.speakerName, 'القبطانة مارين');
});

test('manual edit protection and suggested fix keep version history intact', () => {
  const baseSeg = FLAGSHIP_BOOK.segments[5]; // needs_review segment
  const fix = baseSeg.pipelineReport?.issues[0]?.suggestedFix;
  assert.ok(fix, 'Segment 6 should have a suggested fix');

  const fixed = acceptSuggestedFixOnSegment(baseSeg, fix);
  assert.equal(fixed.certification, 'approved');
  assert.equal(fixed.previousTranslation, baseSeg.translatedText);
  assert.equal(fixed.translatedText, fix);

  const manual = applyManualEdit(fixed, 'نسخة المحرر اليدوية النهائية', true);
  const afterAI = mergeTranslationResult(manual, {
    translatedText: 'مخرجات آلية جديدة',
    style: 'elevated',
    certification: 'approved',
    modelUsed: 'gemini-4-hydrogen',
  });
  assert.equal(afterAI.translatedText, 'نسخة المحرر اليدوية النهائية');
  assert.equal(afterAI.versions.length, manual.versions.length + 1);
});

test('incremental batching preserves dialogue continuity and resumes after last processed order', () => {
  const batches = prepareIncrementalBatches(FLAGSHIP_BOOK.segments, 5, 650);
  assert.ok(batches.length >= 2);
  assert.equal(batches[0].startOrder, 6);
  const totalBatched = batches.reduce((sum, b) => sum + b.segments.length, 0);
  assert.equal(totalBatched, FLAGSHIP_BOOK.segments.length - 5);
});

test('completeness audit detects missing, untranslated, or duplicated paragraphs and enforces reviewExecuted', () => {
  const segs = FLAGSHIP_BOOK.segments.slice(0, 3);
  const validAudit = verifyTranslationCompleteness(
    segs,
    segs.map((s) => ({ segmentId: s.id, translatedText: s.translatedText }))
  );
  assert.equal(validAudit.passed, true);

  const duplicateAudit = verifyTranslationCompleteness(segs, [
    { segmentId: segs[0].id, translatedText: 'هذه ترجمة مكررة تمامًا عبر أكثر من فقرة مختلفة في النص الأصلي.' },
    { segmentId: segs[1].id, translatedText: 'هذه ترجمة مكررة تمامًا عبر أكثر من فقرة مختلفة في النص الأصلي.' },
    { segmentId: segs[2].id, translatedText: segs[2].translatedText },
  ]);
  assert.equal(duplicateAudit.passed, false);
  assert.equal(duplicateAudit.duplicateTranslations.length, 1);

  // Never mark 'reviewed' if reviewExecuted is false
  const unreviewed = mergeTranslationResult(FLAGSHIP_BOOK.segments[0], {
    translatedText: 'ترجمة أولية دون مراجعة مستقلة',
    style: 'balanced',
    certification: 'approved',
    reviewExecuted: false,
    modelUsed: 'gemini-4-hydrogen',
  });
  assert.equal(unreviewed.certification, 'needs_review');
  assert.equal(unreviewed.workflowStatus, 'translated');
});

test('chapter-aware segmentation detects chapters without losing text', () => {
  const text =
    'Chapter 1: Dawn\n\nMist rose above the stone quay.\n\nChapter 2: The Crossing\n\nThe ferryman waited by the reeds.';
  const segs = segmentLiteraryText({ rawText: text });
  const integrity = verifyLosslessIntegrity(text, segs);
  assert.equal(integrity.lossless, true);
  assert.equal(segs[0].chapterIndex, 1);
  assert.equal(segs[2].chapterIndex, 2);
  assert.equal(segs[2].chapterTitle, 'Chapter 2: The Crossing');
});

import {
  buildExtractionIntegrityReport,
  INCOMPLETE_EXTRACTION_WARNING,
} from './extractionIntegrity';
import {
  inspectAndRepairBookDocument,
  inspectTranslationFidelitySignals,
  runChapterCompletenessTest,
} from './translationGuards';

test('mergeExtractedEntitiesIntoMemory anchors revealOrder to source segment and preserves approved glossary', () => {
  const enriched = mergeExtractedEntitiesIntoMemory(
    FLAGSHIP_BOOK.memory,
    {
      characters: [
        {
          name: 'ناظر الميناء',
          originalName: 'Harbor Master',
          trait: 'مراقب لحركة الرصيف',
          sourceSegmentId: 'seg-002',
          evidenceQuote: 'If the harbor master asks',
        },
      ],
      newGlossaryTerms: [
        {
          originalTerm: 'Aethelhaven',
          suggestedArabic: 'اسم مختلف خاطئ',
          category: 'place',
          definition: 'should not overwrite existing',
          sourceSegmentId: 'seg-001',
        },
      ],
    },
    FLAGSHIP_BOOK.segments
  );
  const harborMaster = enriched.characters.find((c) => c.originalName === 'Harbor Master');
  assert.ok(harborMaster);
  assert.equal(harborMaster.firstAppearanceOrder, 2);
  const existingPlace = enriched.glossary.find((g) => g.originalTerm === 'Aethelhaven');
  assert.equal(existingPlace?.approvedArabic, 'ميناء إيثل');
});

test('hierarchical segmentation handles Chapter 12, two-line titles, Prologue, scene breaks, and single-newline dense prose losslessly', () => {
  const text = [
    'Prologue\nThe Grey Crossing',
    'Rain hammered the slate roof along the outer breakwater while lantern light flickered.\n"Hold the rope steady," shouted Rowan across the gale.\nNobody answered him from the lower pier, and the dark water rose higher.',
    '***',
    'CHAPTER XII\nThe Long Return',
    'Years had passed before Julian set foot on the timber dock again.',
  ].join('\n\n');

  const segs = segmentLiteraryText({ rawText: text });
  const lossless = verifyLosslessIntegrity(text, segs);
  assert.equal(lossless.lossless, true);
  assert.ok(segs.some((s) => s.type === 'heading' && s.chapterIndex === 1));
  assert.ok(segs.some((s) => s.type === 'scene_break'));
  assert.ok(segs.some((s) => s.chapterIndex === 2 && s.chapterTitle.includes('CHAPTER XII')));
  assert.ok(segs.every((s) => /^ch\d{2}-p\d{3}-\d+$/.test(s.id)));
  // Dense single-newline block expanded cleanly into multiple distinct paragraphs
  assert.ok(segs.length >= 6);
});

test('extraction integrity and fidelity signals detect incomplete source and abbreviated translations', () => {
  const src = 'Chapter 1: Dawn\n\nJulian walked along the stone pier carrying the brass lantern.\n\nClara awaited by the harbor gate.';
  const segs = segmentLiteraryText({ rawText: src });
  const okReport = buildExtractionIntegrityReport({
    format: 'txt',
    sourceText: src,
    segments: segs,
  });
  assert.equal(okReport.integrityStatus, 'verified_complete');

  const badReport = buildExtractionIntegrityReport({
    format: 'pdf',
    sourceText: src,
    segments: segs.slice(0, 2),
    expectedPagesOrFiles: 5,
    extractedPagesOrFiles: 2,
    failedPagesOrFiles: ['صفحة 4'],
  });
  assert.equal(badReport.integrityStatus, 'warning_incomplete');
  assert.equal(badReport.warningMessage, INCOMPLETE_EXTRACTION_WARNING);

  const longOrig =
    'The old watchtower stood above the cold northern bay for three hundred winters, guarding every ship that slipped through the fog with muffled oars and hooded lanterns while the harbor bells rang in the mist.';
  const abbrSig = inspectTranslationFidelitySignals(longOrig, 'برج قديم يطل على الميناء.', 'narration');
  assert.equal(abbrSig.abbreviated, true);

  const untranslatedSentenceSig = inspectTranslationFidelitySignals(
    longOrig,
    'وقف برج المراقبة القديم فوق الخليج، while every ship slipped silently through the thick northern harbor fog.',
    'narration'
  );
  assert.equal(untranslatedSentenceSig.untranslatedSentence, true);
});

test('10-point chapter completeness test and non-destructive book repair work accurately', () => {
  const ch1Segs = FLAGSHIP_BOOK.segments.filter((s) => s.chapterIndex === 1);
  const passReport = runChapterCompletenessTest(ch1Segs);
  assert.equal(passReport.passed, true);
  assert.equal(passReport.translatedCount, passReport.originalCount);

  const brokenSegs = ch1Segs.map((s, i) =>
    i === 1 ? { ...s, translatedText: '', processingStatus: 'failed' as const } : s
  );
  const failReport = runChapterCompletenessTest(brokenSegs);
  assert.equal(failReport.passed, false);
  assert.equal(failReport.untranslatedIds.length, 1);
  assert.equal(failReport.failedIds.length, 1);

  const legacyBook = {
    ...FLAGSHIP_BOOK,
    id: 'book-legacy-test',
    rawSourceText: undefined,
    extractionIntegrity: undefined,
  };
  const repaired = inspectAndRepairBookDocument(legacyBook);
  assert.equal(repaired.extractionIntegrity?.integrityStatus, 'warning_incomplete');
  assert.ok(repaired.repairNotice);
});
