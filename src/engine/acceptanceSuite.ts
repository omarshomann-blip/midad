import { FLAGSHIP_BOOK } from '../data/flagshipBook';
import type { AcceptanceTestResult } from '../types/midad';
import { segmentLiteraryText, verifyLosslessIntegrity } from './segmentation';
import { filterBookAtCheckpoint } from './spoilerGuard';
import {
  applyManualEdit,
  auditGlossaryConsistency,
  mergeTranslationResult,
  prepareIncrementalBatches,
} from './translationGuards';

export interface AcceptanceCaseSpec {
  id: string;
  number: number;
  name: string;
  sampleText: string;
}

export const ACCEPTANCE_SCENARIO_SPECS: AcceptanceCaseSpec[] = [
  {
    id: 'case-01',
    number: 1,
    name: 'فقرة سردية طويلة',
    sampleText:
      'Before dawn broke over Aethelhaven, the mist crawled up the stone seawalls like salt-stained wool, muffling the iron bell of the Grey Anchor while three lanterns burned along the empty quay.',
  },
  {
    id: 'case-02',
    number: 2,
    name: 'حوار بين شخصيتين',
    sampleText:
      'Julian said, "We leave before the watch changes."\n\nClara answered, "Then take the brass key with you."',
  },
  {
    id: 'case-03',
    number: 3,
    name: 'حوار بين عدة شخصيات',
    sampleText:
      'Julian asked, "Who locked the gate?"\n\nClara said, "Not I."\n\nElder Rowan replied, "The tide keeper closed it at dusk."',
  },
  {
    id: 'case-04',
    number: 4,
    name: 'حوار يأتي اسم قائله بعد الكلام',
    sampleText:
      '"If the harbor master asks, we never saw the skiff," said Julian.',
  },
  {
    id: 'case-05',
    number: 5,
    name: 'حوار متداخل مع وصف الراوي',
    sampleText:
      '"You always say that," replied Clara without turning from the ledger, "right before trouble washes ashore."',
  },
  {
    id: 'case-06',
    number: 6,
    name: 'أفكار داخلية لشخصية',
    sampleText:
      '*She still keeps that ink-stained ledger beside the window,* Julian thought to himself.',
  },
  {
    id: 'case-07',
    number: 7,
    name: 'أغنية شعرية',
    sampleText:
      '[Song]\nRow through the silver,\nRow through the grey,\nCount not the lanterns,\nAlong the cold bay.',
  },
  {
    id: 'case-08',
    number: 8,
    name: 'أبيات شعر',
    sampleText:
      '[Poem]\nStone yields to water,\nWater yields to frost,\nOnly the sworn path\nFinds what the tide lost.',
  },
  {
    id: 'case-09',
    number: 9,
    name: 'رسالة داخل الرواية',
    sampleText:
      'To the Keeper of the Grey Anchor,\nDeliver the sealed case before moonrise.\nDo not trust the riders from the east.\nSigned, Elder Rowan',
  },
  {
    id: 'case-10',
    number: 10,
    name: 'اقتباس داخل اقتباس',
    sampleText:
      '"Do not forget the proverb, \'When the estuary grows silent, the flood is already upstream,\'" said Julian.',
  },
  {
    id: 'case-11',
    number: 11,
    name: 'أسماء ومصطلحات متكررة',
    sampleText:
      'Aethelhaven remembers the Tide Pact and the Grey Anchor whenever Aethelor is spoken.',
  },
  {
    id: 'case-12',
    number: 12,
    name: 'مشهد انتقال زمني إلى الماضي',
    sampleText:
      'Ten winters ago, before the stone bridge collapsed in the spring thaw, Elder Rowan walked the riverbank alone.',
  },
  {
    id: 'case-13',
    number: 13,
    name: 'معلومة مستقبلية لا تظهر قبل موضع القراءة (منع الحرق)',
    sampleText:
      '"Someone has already opened the northern gate," whispered a voice from the archway.',
  },
];

/**
 * Executes deterministic structural, attribution, consistency, and anti-spoiler
 * verification across all 13 acceptance scenarios and the flagship corpus.
 */
export function runAcceptanceVerificationSuite(): AcceptanceTestResult[] {
  const results: AcceptanceTestResult[] = [];

  // Cases 1..12 via segmentation engine + integrity verification
  const joinedCorpus = ACCEPTANCE_SCENARIO_SPECS.slice(0, 12)
    .map((c) => c.sampleText)
    .join('\n\n');
  const segmentedAll = segmentLiteraryText({
    rawText: joinedCorpus,
    chapterTitle: 'مجموعة اختبارات القبول',
  });
  const integrity = verifyLosslessIntegrity(joinedCorpus, segmentedAll);

  // Case 1: Long narration
  const seg1 = segmentLiteraryText({ rawText: ACCEPTANCE_SCENARIO_SPECS[0].sampleText });
  results.push({
    id: 'case-01',
    name: '1. فقرة سردية طويلة',
    category: 'التقسيم والفهم',
    passed: seg1.length === 1 && seg1[0].type === 'narration' && seg1[0].speaker?.speakerName === 'الراوي',
    checks: [
      { label: 'تصنيف السرد دون إسناد متحدث وهمي', passed: seg1[0].type === 'narration' && seg1[0].speaker?.speakerName === 'الراوي', detail: `النوع: ${seg1[0].type}` },
      { label: 'سلامة النص وعدم الفقد', passed: integrity.lossless, detail: integrity.lossless ? '100% مطابق للأصل' : 'يوجد نص مفقود' },
    ],
  });

  // Case 2: Two-person dialogue
  const seg2 = segmentLiteraryText({ rawText: ACCEPTANCE_SCENARIO_SPECS[1].sampleText });
  results.push({
    id: 'case-02',
    name: '2. حوار بين شخصيتين',
    category: 'الحوار والمتحدثون',
    passed:
      seg2.length === 2 &&
      seg2[0].speaker?.speakerName === 'Julian' &&
      seg2[1].speaker?.speakerName === 'Clara',
    checks: [
      { label: 'إسناد الدور الأول إلى Julian', passed: seg2[0].speaker?.speakerName === 'Julian', detail: seg2[0].speaker?.speakerName ?? '' },
      { label: 'إسناد الدور الثاني إلى Clara', passed: seg2[1].speaker?.speakerName === 'Clara', detail: seg2[1].speaker?.speakerName ?? '' },
    ],
  });

  // Case 3: Multi-character dialogue
  const seg3 = segmentLiteraryText({ rawText: ACCEPTANCE_SCENARIO_SPECS[2].sampleText });
  results.push({
    id: 'case-03',
    name: '3. حوار بين عدة شخصيات',
    category: 'الحوار والمتحدثون',
    passed:
      seg3.length === 3 &&
      seg3[0].speaker?.speakerName === 'Julian' &&
      seg3[1].speaker?.speakerName === 'Clara' &&
      seg3[2].speaker?.speakerName === 'Elder Rowan',
    checks: [
      { label: 'الاحتفاظ بتتابع 3 متحدثين مستقلين', passed: seg3.length === 3, detail: `${seg3.length} أدوار` },
      { label: 'عدم دمج كلام الشخصيات في مقطع واحد', passed: seg3[2].speaker?.speakerName === 'Elder Rowan', detail: seg3.map((s) => s.speaker?.speakerName).join(' ← ') },
    ],
  });

  // Case 4: Post-positioned speaker tag
  const seg4 = segmentLiteraryText({ rawText: ACCEPTANCE_SCENARIO_SPECS[3].sampleText });
  results.push({
    id: 'case-04',
    name: '4. حوار يأتي اسم قائله بعد الكلام',
    category: 'الحوار والمتحدثون',
    passed: seg4[0].type === 'direct_dialogue' && seg4[0].speaker?.speakerName === 'Julian',
    checks: [
      { label: 'التقاط اسم المتحدث اللاحق بعد علامة الاقتباس', passed: seg4[0].speaker?.speakerName === 'Julian', detail: seg4[0].speaker?.speakerName ?? '' },
      { label: 'وجود دليل نصي للإسناد', passed: Boolean(seg4[0].speaker?.evidenceQuote), detail: seg4[0].speaker?.evidenceQuote ?? '' },
    ],
  });

  // Case 5: Dialogue interleaved with narrator description
  const seg5 = segmentLiteraryText({ rawText: ACCEPTANCE_SCENARIO_SPECS[4].sampleText });
  const sub5Exact =
    seg5[0].subSegments !== undefined &&
    seg5[0].subSegments.map((s) => s.originalText).join('') === seg5[0].originalText;
  results.push({
    id: 'case-05',
    name: '5. حوار متداخل مع وصف الراوي',
    category: 'بنية الفقرة',
    passed: Boolean(seg5[0].subSegments && seg5[0].subSegments.length >= 3 && sub5Exact),
    checks: [
      { label: 'فصل السرد عن الحوار بصريًا دون تعديل الفقرة', passed: Boolean(seg5[0].subSegments && seg5[0].subSegments.length >= 3), detail: `${seg5[0].subSegments?.length ?? 0} أجزاء فرعية` },
      { label: 'تطابق تجميع الأجزاء الفرعية مع الأصل حرفيًا', passed: sub5Exact, detail: sub5Exact ? 'تطابق تام' : 'اختلاف' },
    ],
  });

  // Case 6: Internal thoughts
  const seg6 = segmentLiteraryText({ rawText: ACCEPTANCE_SCENARIO_SPECS[5].sampleText });
  results.push({
    id: 'case-06',
    name: '6. أفكار داخلية لشخصية',
    category: 'تصنيف المحتوى',
    passed: seg6[0].type === 'internal_thought',
    checks: [
      { label: 'تمييز الأفكار الداخلية عن الحوار المسموع', passed: seg6[0].type === 'internal_thought', detail: seg6[0].type },
    ],
  });

  // Case 7: Song
  const seg7 = segmentLiteraryText({ rawText: ACCEPTANCE_SCENARIO_SPECS[6].sampleText });
  const lines7 = seg7[0].originalText.split('\n').length;
  results.push({
    id: 'case-07',
    name: '7. أغنية شعرية',
    category: 'بنية الشعر والغناء',
    passed: seg7[0].type === 'song' && lines7 === 5,
    checks: [
      { label: 'تصنيف الأغنية والحفاظ على تقسيم الأسطر', passed: seg7[0].type === 'song' && lines7 === 5, detail: `${lines7} أسطر محفوظة` },
    ],
  });

  // Case 8: Poetry verses
  const seg8 = segmentLiteraryText({ rawText: ACCEPTANCE_SCENARIO_SPECS[7].sampleText });
  const lines8 = seg8[0].originalText.split('\n').length;
  results.push({
    id: 'case-08',
    name: '8. أبيات شعر',
    category: 'بنية الشعر والغناء',
    passed: seg8[0].type === 'poetry' && lines8 === 5,
    checks: [
      { label: 'تصنيف الشعر ومنع تحويله إلى فقرة نثرية', passed: seg8[0].type === 'poetry' && lines8 === 5, detail: `${lines8} أسطر محفوظة` },
    ],
  });

  // Case 9: In-story letter
  const seg9 = segmentLiteraryText({ rawText: ACCEPTANCE_SCENARIO_SPECS[8].sampleText });
  results.push({
    id: 'case-09',
    name: '9. رسالة داخل الرواية',
    category: 'تصنيف المحتوى',
    passed:
      seg9[0].type === 'letter' &&
      seg9[0].letterMeta?.sender === 'Elder Rowan' &&
      Boolean(seg9[0].letterMeta?.recipient),
    checks: [
      { label: 'استخراج المرسل والمستقبل والتوقيع', passed: seg9[0].type === 'letter' && seg9[0].letterMeta?.sender === 'Elder Rowan', detail: `المرسل: ${seg9[0].letterMeta?.sender ?? '—'} | المستقبل: ${seg9[0].letterMeta?.recipient ?? '—'}` },
    ],
  });

  // Case 10: Quote within quote
  const seg10 = segmentLiteraryText({ rawText: ACCEPTANCE_SCENARIO_SPECS[9].sampleText });
  results.push({
    id: 'case-10',
    name: '10. اقتباس داخل اقتباس',
    category: 'سلامة النص',
    passed: seg10[0].originalText.includes("'When the estuary grows silent") && seg10[0].speaker?.speakerName === 'Julian',
    checks: [
      { label: 'حفظ الاقتباس الداخلي وإسناد المتحدث الخارجي', passed: seg10[0].speaker?.speakerName === 'Julian', detail: seg10[0].speaker?.speakerName ?? '' },
    ],
  });

  // Case 11: Glossary consistency & fictional word preservation
  const glossaryCheck = auditGlossaryConsistency(
    FLAGSHIP_BOOK.segments[5].originalText,
    FLAGSHIP_BOOK.segments[5].translatedText,
    FLAGSHIP_BOOK.memory.glossary
  );
  const fictionalTerm = FLAGSHIP_BOOK.memory.glossary.find((g) => g.originalTerm === 'Aethelor');
  results.push({
    id: 'case-11',
    name: '11. أسماء ومصطلحات متكررة ولغة خيالية',
    category: 'المعجم والاتساق',
    passed: glossaryCheck.length === 0 && Boolean(fictionalTerm?.keepOriginalFictional),
    checks: [
      { label: 'اتساق المقابل العربي للمصطلحات في النص المترجم', passed: glossaryCheck.length === 0, detail: glossaryCheck.length === 0 ? 'جميع مصطلحات المعجم مطابقة' : `${glossaryCheck.length} تعارض` },
      { label: 'حفظ الكلمة الخيالية Aethelor دون اختلاق معنى', passed: Boolean(fictionalTerm?.keepOriginalFictional), detail: fictionalTerm?.approvedArabic ?? '' },
    ],
  });

  // Case 12: Flashback temporal transition
  const seg12 = segmentLiteraryText({ rawText: ACCEPTANCE_SCENARIO_SPECS[11].sampleText });
  results.push({
    id: 'case-12',
    name: '12. انتقال زمني إلى الماضي',
    category: 'تصنيف المحتوى',
    passed: seg12[0].type === 'flashback',
    checks: [
      { label: 'اكتشاف مؤشر الاسترجاع الزمني دون خلطه بالحاضر', passed: seg12[0].type === 'flashback', detail: seg12[0].type },
    ],
  });

  // Case 13: Anti-spoiler checkpoint + Unknown speaker refusal + Manual protection + Resume
  const unknownSpeakerSeg = segmentLiteraryText({
    rawText: ACCEPTANCE_SCENARIO_SPECS[12].sampleText,
  })[0];
  const atCheckpoint6 = filterBookAtCheckpoint(FLAGSHIP_BOOK, 6);
  const atCheckpoint14 = filterBookAtCheckpoint(FLAGSHIP_BOOK, 14);
  const seg12At6 = atCheckpoint6.segments.find((s) => s.id === 'seg-012');
  const seg12At14 = atCheckpoint14.segments.find((s) => s.id === 'seg-012');

  const mareenHiddenAt6 = !atCheckpoint6.characters.some((c) => c.id === 'char-mareen');
  const mareenVisibleAt14 = atCheckpoint14.characters.some((c) => c.id === 'char-mareen');
  const cavesHiddenAt6 = !atCheckpoint6.places.some((p) => p.id === 'place-saltwatch-caves');
  const speakerMaskedAt6 = seg12At6?.speaker?.confidence === 'unknown';
  const speakerRevealedAt14 = seg12At14?.speaker?.speakerName === 'القبطانة مارين';

  // Also test manual lock protection and incremental batch resume
  const manuallyEdited = applyManualEdit(FLAGSHIP_BOOK.segments[0], 'ترجمة يدوية معتمدة', true);
  const afterReprocess = mergeTranslationResult(manuallyEdited, {
    translatedText: 'ترجمة جديدة يجب ألا تحل محل التعديل اليدوي',
    style: 'elevated',
    certification: 'approved',
    modelUsed: 'gemini-4-hydrogen',
  });
  const manualProtected = afterReprocess.translatedText === 'ترجمة يدوية معتمدة' && afterReprocess.versions.length > manuallyEdited.versions.length;
  const resumeBatches = prepareIncrementalBatches(FLAGSHIP_BOOK.segments, 10, 1200);
  const resumeStartsAt11 = resumeBatches.length > 0 && resumeBatches[0].startOrder === 11;

  results.push({
    id: 'case-13',
    name: '13. الحماية من الحرق + امتناع التخمين + حماية التعديل اليدوي + الاستكمال',
    category: 'الأمانة الزمنية والاستمرارية',
    passed:
      unknownSpeakerSeg.speaker?.confidence === 'unknown' &&
      mareenHiddenAt6 &&
      mareenVisibleAt14 &&
      cavesHiddenAt6 &&
      speakerMaskedAt6 &&
      speakerRevealedAt14 &&
      manualProtected &&
      resumeStartsAt11 &&
      integrity.noDuplicates &&
      integrity.monotonicOrder,
    checks: [
      { label: 'عدم تخمين متحدث غائب الدليل', passed: unknownSpeakerSeg.speaker?.confidence === 'unknown', detail: unknownSpeakerSeg.speaker?.speakerName ?? '' },
      { label: 'إخفاء القبطانة مارين وكهوف المراقبة عند نقطة القراءة 6', passed: mareenHiddenAt6 && cavesHiddenAt6 && speakerMaskedAt6, detail: `محجوبة: ${atCheckpoint6.hiddenCounts.characters} شخصية، ${atCheckpoint6.hiddenCounts.places} مكان` },
      { label: 'كشف القبطانة مارين ومتحدث المقطع 12 عند نقطة القراءة 14', passed: mareenVisibleAt14 && speakerRevealedAt14, detail: seg12At14?.speaker?.speakerName ?? '' },
      { label: 'حماية التعديل اليدوي المعتمد واستكمال الدفعات من الموضع 11', passed: manualProtected && resumeStartsAt11, detail: `الدفعة المستأنفة تبدأ من الموضع ${resumeBatches[0]?.startOrder ?? '-'}` },
    ],
  });

  return results;
}
