import type {
  LetterMetadata,
  Segment,
  SegmentType,
  SpeakerAttribution,
  SubSegment,
  TranslationStyle,
} from '../types/midad';

export interface SegmentationInput {
  rawText: string;
  chapterTitle?: string;
  chapterIndex?: number;
  startOrder?: number;
  style?: TranslationStyle;
}

const KNOWN_SPEECH_VERBS_EN =
  '(?:said|whispered|asked|replied|answered|murmured|shouted|called|cried|muttered|added|continued|noted|warned|exclaimed|demanded|insisted)';
const KNOWN_SPEECH_VERBS_AR =
  '(?:قال|قالت|همس|همست|سأل|سألت|أجاب|أجابت|رد|ردت|صاح|صاحت|تابع|تابعت|أضاف|أضافت|هتف|هتفت)';

function computeSimpleChecksum(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function cleanSpeakerCandidate(raw: string): string {
  return raw.replace(/^[\s,،.:;—–-]+|[\s,،.:;—–-]+$/g, '').trim();
}

function isLikelyGenericPronoun(name: string): boolean {
  const lower = name.toLowerCase().trim();
  return [
    'he',
    'she',
    'they',
    'someone',
    'a voice',
    'the figure',
    'the stranger',
    'هو',
    'هي',
    'أحدهم',
    'صوت',
    'المجهول',
    'شخص',
  ].includes(lower);
}

function isSceneBreak(block: string): boolean {
  const trimmed = block.trim();
  if (trimmed.length > 40 || trimmed.includes('\n')) return false;
  return /^(?:\*{3,}|(?:\*\s+){2,}\*|-{3,}|—{2,}|={3,}|~{3,}|#\s+#\s+#)$/.test(
    trimmed
  );
}

function isFootnoteBlock(block: string): { isFootnote: boolean; refNum?: string } {
  const trimmed = block.trim();
  const bracketed = trimmed.match(/^\[(\d{1,3})\]\s+\S/);
  if (bracketed) return { isFootnote: true, refNum: bracketed[1] };
  const named = trimmed.match(/^(?:Footnote|Note|حاشية|هامش)\s*(\d{1,3})?[:：]\s+\S/i);
  if (named) return { isFootnote: true, refNum: named[1] };
  return { isFootnote: false };
}

function detectLetter(block: string): LetterMetadata | null {
  const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length < 3) return null;
  const first = lines[0];
  const last = lines[lines.length - 1];
  const hasSalutation =
    /^(?:Dear|To|My dear|إلى|عزيزي|سيدي|حضرة)\b/i.test(first);
  const hasClosing =
    /(?:Sincerely|Yours|Signed|Regards|المخلص|توقيع|التوقيع|كتبه|والسلام)/i.test(
      lines.slice(-2).join(' ')
    );

  if (!hasSalutation && !hasClosing) return null;

  let recipient: string | undefined;
  if (hasSalutation) {
    recipient = first
      .replace(/^(?:Dear|To|My dear|إلى|عزيزي|سيدي|حضرة)\s+/i, '')
      .replace(/[,:،]+$/, '')
      .trim();
  }

  let sender: string | undefined;
  const sigMatch = last.match(
    /^(?:Signed|التوقيع|كتبه|المخلص)[:\s,،—-]*(.+)$/i
  );
  if (sigMatch && sigMatch[1]) {
    sender = sigMatch[1].trim();
  } else if (hasClosing && lines.length >= 4) {
    sender = last.replace(/^[,،—\s-]+/, '').trim();
  }

  return {
    sender: sender || undefined,
    recipient: recipient || undefined,
    salutation: hasSalutation ? first : undefined,
    signature: hasClosing ? last : undefined,
    revealOrder: 1,
  };
}

function isVerseOrSong(block: string): { isVerse: boolean; kind: 'song' | 'poetry' } {
  const trimmed = block.trim();
  if (/^\[(?:أغنية|Song)\b[^\]]*\]/i.test(trimmed)) {
    return { isVerse: true, kind: 'song' };
  }
  if (/^\[(?:شعر|قصيدة|Poem|Verse)\b[^\]]*\]/i.test(trimmed)) {
    return { isVerse: true, kind: 'poetry' };
  }
  const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length >= 3) {
    const avgLen =
      lines.reduce((acc, l) => acc + l.length, 0) / lines.length;
    const endsWithoutSentencePeriod =
      lines.filter((l) => !/[.؟!]$/.test(l)).length >= Math.floor(lines.length * 0.5);
    const noDialogueQuotes = !/["“”«»]/.test(block);
    if (avgLen <= 68 && endsWithoutSentencePeriod && noDialogueQuotes) {
      const songHint = /(?:غنى|غنّت|أنشد|ترنم|sang|chorus|melody|tune|refrain)/i.test(block);
      return { isVerse: true, kind: songHint ? 'song' : 'poetry' };
    }
  }
  return { isVerse: false, kind: 'poetry' };
}

function isChapterHeading(block: string): boolean {
  const normalized = block.trim().replace(/^#{1,4}\s+/, '').trim();
  if (!normalized || normalized.length > 140) return false;

  // Support two-line chapter headings like "CHAPTER I\nUnexpected Guests"
  const lines = normalized.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length > 2) return false;
  const firstLine = lines[0];

  const isEnChapter =
    /^(?:Chapter|CHAPTER|Book|BOOK|Part|PART)\s+(?:\d+|[IVXLCDM]+|[A-Za-z-]+)(?:[:.\s—–-]+.*)?$/i.test(
      firstLine
    );
  const isEnSpecial =
    /^(?:Prologue|PROLOGUE|Epilogue|EPILOGUE|Prelude|PRELUDE|Foreword|FOREWORD|Introduction|INTRODUCTION|Interlude|INTERLUDE|Appendix(?:\s+[A-Z0-9]+)?)(?:[:.\s—–-]+.*)?$/i.test(
      firstLine
    );
  const isArChapter =
    /^(?:الفصل|الباب|الجزء|المقدمة|تمهيد|الخاتمة|ملحق)(?:\s+[^\n]+)?$/.test(
      firstLine
    ) && firstLine.length <= 90;
  const isRomanStandalone =
    lines.length === 1 &&
    /^[IVXLCDM]{1,6}(?:[.:]|\s+[—–-]\s+.*)?$/.test(firstLine) &&
    firstLine.length <= 60;

  return isEnChapter || isEnSpecial || isArChapter || isRomanStandalone;
}

function splitSingleNewlineProseBlocks(block: string): string[] {
  // Never split verse, songs, letters, quotes, headings, or scene breaks
  if (
    isChapterHeading(block) ||
    isSceneBreak(block) ||
    detectLetter(block) ||
    isVerseOrSong(block).isVerse ||
    /^>\s+/.test(block.trim())
  ) {
    return [block];
  }

  const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length <= 1) return [block];

  // If lines look like distinct single-newline paragraphs (common in copied .txt / raw PDF output):
  // split ONLY at lines where the previous line clearly completes a sentence or dialogue turn.
  const endedSentences = lines
    .slice(0, -1)
    .filter((l) => /[.?!»"”’…)]$/.test(l)).length;
  const dialogueLineCount = lines.filter((l) => /^["“«—–-]/.test(l)).length;
  const looksLikeMultiParagraphBlock =
    (lines.length >= 3 &&
      endedSentences >= Math.ceil((lines.length - 1) * 0.6) &&
      block.length >= 160) ||
    (dialogueLineCount >= 1 && endedSentences >= 1 && lines.length >= 2);

  if (!looksLikeMultiParagraphBlock) {
    return [block];
  }

  const result: string[] = [];
  let acc = lines[0];
  for (let i = 1; i < lines.length; i++) {
    const prev = acc.trim();
    const curr = lines[i];
    const prevCompletesSentence = /[.?!»"”’…)]$/.test(prev);
    const currStartsDialogueOrPara = /^["“«—–-]/.test(curr) || /^[A-Z\u0600-\u06FF]/.test(curr);
    if (prevCompletesSentence && currStartsDialogueOrPara && (prev.length >= 45 || /^["“«—–-]/.test(curr))) {
      result.push(acc);
      acc = curr;
    } else {
      acc += '\n' + curr;
    }
  }
  if (acc.trim()) result.push(acc.trim());
  return result;
}

function splitMixedNarrationAndDialogue(
  block: string,
  order: number
): {
  type: SegmentType;
  subSegments?: SubSegment[];
  speaker?: SpeakerAttribution;
} {
  // Match straight "...", smart “...”, or Arabic «...» spans
  const quoteRegex = /("[^"\n]+"|“[^”\n]+”|«[^»\n]+»)/g;
  const matches = Array.from(block.matchAll(quoteRegex));

  if (matches.length === 0) {
    if (/^\s*[—–-]\s+/.test(block)) {
      return {
        type: 'direct_dialogue',
        speaker: {
          speakerId: null,
          speakerName: 'غير معروف',
          confidence: 'unknown',
          isDirectSpeech: true,
          evidenceQuote: 'حوار مسبوق بشرطة دون ذكر اسم المتحدث في المقطع.',
          revealOrder: order,
        },
      };
    }

    if (
      /^\*[^*]+\*$/.test(block.trim()) ||
      /\b(?:thought to (?:himself|herself)|wondered silently|inwardly|فكر في نفسه|حدّث نفسه|دار في خلده|تساءل في صمت)\b/i.test(
        block
      )
    ) {
      return {
        type: 'internal_thought',
        speaker: {
          speakerId: null,
          speakerName: 'أفكار داخلية',
          confidence: 'probable',
          isDirectSpeech: false,
          evidenceQuote: 'دلالة نصية على حديث نفسي غير منطوق.',
          revealOrder: order,
        },
      };
    }

    if (
      /\b(?:years earlier|ten winters ago|back in that autumn|he remembered when|she recalled|قبل سنوات|منذ أعوام|تذكّر حين|استعاد ذكرى|في ذلك الماضي)\b/i.test(
        block
      )
    ) {
      return { type: 'flashback' };
    }

    if (
      /\b(?:told (?:him|her|them) that|asked whether|replied that|أخبره أن|أخبرها أن|سأله عمّا إذا|ردّ بأن)\b/i.test(
        block
      )
    ) {
      return { type: 'indirect_dialogue' };
    }

    return {
      type: 'narration',
      speaker: {
        speakerId: null,
        speakerName: 'الراوي',
        confidence: 'confirmed',
        isDirectSpeech: false,
        revealOrder: order,
      },
    };
  }

  const subSegments: SubSegment[] = [];
  let cursor = 0;
  let subIdx = 1;
  let detectedSpeakerName = 'غير معروف';
  let detectedConfidence: SpeakerAttribution['confidence'] = 'unknown';
  let detectedEvidence = '';
  let detectedActionBeat: string | undefined;

  for (const m of matches) {
    const start = m.index ?? 0;
    const end = start + m[0].length;
    if (start > cursor) {
      const narrChunk = block.slice(cursor, start);
      subSegments.push({
        id: `sub-${order}-${subIdx++}`,
        type: 'narration',
        originalText: narrChunk,
        translatedText: '',
        speakerName: 'الراوي',
        speakerConfidence: 'confirmed',
      });
    }

    const before = block.slice(Math.max(0, start - 80), start);
    const after = block.slice(end, Math.min(block.length, end + 90));

    let subSpeaker = 'غير معروف';
    let subConfidence: SpeakerAttribution['confidence'] = 'unknown';

    const postEn = after.match(
      new RegExp(
        `^[,\\s—–-]*(?:${KNOWN_SPEECH_VERBS_EN})\\s+([A-Z][a-zA-Z'’-]+(?:\\s+[A-Z][a-zA-Z'’-]+)?)`
      )
    );
    const postEnSubjectFirst = after.match(
      new RegExp(
        `^[,\\s—–-]*([A-Z][a-zA-Z'’-]+(?:\\s+[A-Z][a-zA-Z'’-]+)?)\\s+(?:${KNOWN_SPEECH_VERBS_EN})`
      )
    );
    const postAr = after.match(
      new RegExp(
        `^[،,\\s—–-]*(?:${KNOWN_SPEECH_VERBS_AR})\\s+([^،.\\n«»"“”]+)`
      )
    );
    const preEn = before.match(
      new RegExp(
        `([A-Z][a-zA-Z'’-]+(?:\\s+[A-Z][a-zA-Z'’-]+)?)\\s+(?:${KNOWN_SPEECH_VERBS_EN})[,:\\s—–-]*$`
      )
    );
    const preAr = before.match(
      new RegExp(
        `(?:${KNOWN_SPEECH_VERBS_AR})\\s+([^:،.\\n«»"“”]+)[:،\\s—–-]*$`
      )
    );

    const candidateRaw =
      postEn?.[1] ||
      postEnSubjectFirst?.[1] ||
      postAr?.[1] ||
      preEn?.[1] ||
      preAr?.[1];

    if (candidateRaw) {
      const cleaned = cleanSpeakerCandidate(candidateRaw);
      if (cleaned && !isLikelyGenericPronoun(cleaned)) {
        subSpeaker = cleaned;
        subConfidence = 'confirmed';
        detectedSpeakerName = cleaned;
        detectedConfidence = 'confirmed';
        detectedEvidence = (
          postEn?.[0] ||
          postEnSubjectFirst?.[0] ||
          postAr?.[0] ||
          preEn?.[0] ||
          preAr?.[0] ||
          ''
        ).trim();
      }
    }

    if (after.trim().length > 0 && !detectedActionBeat) {
      const firstSentenceAfter = after.trim().split(/[.!؟\n]/)[0]?.trim();
      if (firstSentenceAfter) detectedActionBeat = firstSentenceAfter;
    }

    subSegments.push({
      id: `sub-${order}-${subIdx++}`,
      type: 'direct_dialogue',
      originalText: m[0],
      translatedText: '',
      speakerName: subSpeaker,
      speakerConfidence: subConfidence,
      speakerRevealOrder: order,
    });

    cursor = end;
  }

  if (cursor < block.length) {
    const trailing = block.slice(cursor);
    subSegments.push({
      id: `sub-${order}-${subIdx++}`,
      type: 'narration',
      originalText: trailing,
      translatedText: '',
      speakerName: 'الراوي',
      speakerConfidence: 'confirmed',
    });
  }

  const normalizedSubSegments =
    subSegments.length > 1 ? subSegments : undefined;

  return {
    type: 'direct_dialogue',
    subSegments: normalizedSubSegments,
    speaker: {
      speakerId: null,
      speakerName: detectedSpeakerName,
      confidence: detectedConfidence,
      isDirectSpeech: true,
      actionBeat: detectedActionBeat,
      evidenceQuote:
        detectedEvidence ||
        (detectedConfidence === 'unknown'
          ? 'لم يُذكر اسم المتحدث صراحة في هذا المقطع؛ امتنع المحرك عن التخمين.'
          : undefined),
      revealOrder: order,
    },
  };
}

/**
 * Hierarchically and losslessly segments raw literary text into:
 * Book -> Chapters -> Scenes -> Original Paragraphs/Units,
 * never dropping short/repetitive/difficult blocks and preserving exact characters.
 */
export function segmentLiteraryText(input: SegmentationInput): Segment[] {
  const {
    rawText,
    chapterTitle = 'الفصل الأول',
    chapterIndex = 1,
    startOrder = 1,
    style = 'balanced',
  } = input;

  const initialBlocks = rawText
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.length > 0);

  // Expand dense single-newline prose blocks cleanly without losing any characters
  const rawBlocks: string[] = [];
  for (const blk of initialBlocks) {
    const expanded = splitSingleNewlineProseBlocks(blk);
    for (const part of expanded) {
      if (part.trim().length > 0) rawBlocks.push(part.trim());
    }
  }

  let currentChapterIdx = chapterIndex;
  let currentChapterTitle = chapterTitle;
  let currentSceneIdx = 1;
  let chapterParagraphIdx = 0;
  let lastNonFootnoteOrder = startOrder;

  return rawBlocks.map((block, idx) => {
    const order = startOrder + idx;

    // Track explicit page markers if any were embedded cleanly
    let pageNumber: number | undefined;
    const inlineFootnoteRefs = Array.from(block.matchAll(/\[(\d{1,3})\]/g)).map(
      (m) => m[1]
    );

    if (isChapterHeading(block)) {
      if (idx > 0) {
        currentChapterIdx += 1;
      }
      currentChapterTitle = block.replace(/^#{1,4}\s+/, '').replace(/\n+/g, ' — ').trim();
      currentSceneIdx = 1;
      chapterParagraphIdx = 0;
    }

    if (isSceneBreak(block)) {
      currentSceneIdx += 1;
    }

    chapterParagraphIdx += 1;
    const id = `ch${String(currentChapterIdx).padStart(2, '0')}-p${String(
      chapterParagraphIdx
    ).padStart(3, '0')}-${order}`;
    const sourceChecksum = computeSimpleChecksum(block);

    // 0a. Chapter heading segment
    if (isChapterHeading(block)) {
      lastNonFootnoteOrder = order;
      return {
        id,
        order,
        chapterIndex: currentChapterIdx,
        chapterTitle: currentChapterTitle,
        sceneIndex: currentSceneIdx,
        paragraphIndex: chapterParagraphIdx,
        pageNumber,
        sourceChecksum,
        type: 'heading',
        originalText: block,
        translatedText: '',
        isManuallyApproved: false,
        appliedStyle: style,
        linkedCharacterIds: [],
        certification: 'needs_review',
        workflowStatus: 'extracted',
        translationStatus: 'pending',
        reviewStatus: 'pending',
        versions: [],
        processingStatus: 'pending',
      };
    }

    // 0b. Scene break segment
    if (isSceneBreak(block)) {
      lastNonFootnoteOrder = order;
      return {
        id,
        order,
        chapterIndex: currentChapterIdx,
        chapterTitle: currentChapterTitle,
        sceneIndex: currentSceneIdx,
        paragraphIndex: chapterParagraphIdx,
        pageNumber,
        sourceChecksum,
        type: 'scene_break',
        originalText: block,
        translatedText: block,
        isManuallyApproved: false,
        appliedStyle: style,
        linkedCharacterIds: [],
        certification: 'approved',
        workflowStatus: 'reviewed',
        translationStatus: 'completed',
        reviewStatus: 'approved',
        versions: [],
        processingStatus: 'processed',
      };
    }

    // 0c. Footnote segment
    const footnoteInfo = isFootnoteBlock(block);
    if (footnoteInfo.isFootnote) {
      return {
        id,
        order,
        chapterIndex: currentChapterIdx,
        chapterTitle: currentChapterTitle,
        sceneIndex: currentSceneIdx,
        paragraphIndex: chapterParagraphIdx,
        pageNumber,
        footnoteRefs: footnoteInfo.refNum ? [footnoteInfo.refNum] : undefined,
        footnoteOfOrder: lastNonFootnoteOrder,
        sourceChecksum,
        type: 'footnote',
        originalText: block,
        translatedText: '',
        isManuallyApproved: false,
        appliedStyle: style,
        linkedCharacterIds: [],
        certification: 'needs_review',
        workflowStatus: 'extracted',
        translationStatus: 'pending',
        reviewStatus: 'pending',
        versions: [],
        processingStatus: 'pending',
      };
    }

    lastNonFootnoteOrder = order;

    // 1. Check Letter
    const letterMeta = detectLetter(block);
    if (letterMeta) {
      letterMeta.revealOrder = order;
      return {
        id,
        order,
        chapterIndex: currentChapterIdx,
        chapterTitle: currentChapterTitle,
        sceneIndex: currentSceneIdx,
        paragraphIndex: chapterParagraphIdx,
        pageNumber,
        footnoteRefs: inlineFootnoteRefs.length ? inlineFootnoteRefs : undefined,
        sourceChecksum,
        type: 'letter',
        originalText: block,
        translatedText: '',
        isManuallyApproved: false,
        appliedStyle: style,
        letterMeta,
        speaker: {
          speakerId: null,
          speakerName: letterMeta.sender || 'غير معروف',
          confidence: letterMeta.sender ? 'confirmed' : 'unknown',
          addressee: letterMeta.recipient,
          isDirectSpeech: false,
          evidenceQuote: letterMeta.sender
            ? `توقيع الرسالة: ${letterMeta.signature || letterMeta.sender}`
            : 'رسالة بدون توقيع صريح.',
          revealOrder: order,
        },
        linkedCharacterIds: [],
        certification: 'needs_review',
        workflowStatus: 'extracted',
        translationStatus: 'pending',
        reviewStatus: 'pending',
        versions: [],
        processingStatus: 'pending',
      };
    }

    // 2. Check Poetry / Song
    const verseCheck = isVerseOrSong(block);
    if (verseCheck.isVerse) {
      return {
        id,
        order,
        chapterIndex: currentChapterIdx,
        chapterTitle: currentChapterTitle,
        sceneIndex: currentSceneIdx,
        paragraphIndex: chapterParagraphIdx,
        pageNumber,
        footnoteRefs: inlineFootnoteRefs.length ? inlineFootnoteRefs : undefined,
        sourceChecksum,
        type: verseCheck.kind,
        originalText: block,
        translatedText: '',
        isManuallyApproved: false,
        appliedStyle: style,
        linkedCharacterIds: [],
        certification: 'needs_review',
        workflowStatus: 'extracted',
        translationStatus: 'pending',
        reviewStatus: 'pending',
        versions: [],
        processingStatus: 'pending',
      };
    }

    // 3. Check Quote / Epigraph
    if (/^>\s+/.test(block)) {
      return {
        id,
        order,
        chapterIndex: currentChapterIdx,
        chapterTitle: currentChapterTitle,
        sceneIndex: currentSceneIdx,
        paragraphIndex: chapterParagraphIdx,
        pageNumber,
        footnoteRefs: inlineFootnoteRefs.length ? inlineFootnoteRefs : undefined,
        sourceChecksum,
        type: 'quote',
        originalText: block,
        translatedText: '',
        isManuallyApproved: false,
        appliedStyle: style,
        linkedCharacterIds: [],
        certification: 'needs_review',
        workflowStatus: 'extracted',
        translationStatus: 'pending',
        reviewStatus: 'pending',
        versions: [],
        processingStatus: 'pending',
      };
    }

    // 4. Dialogue / Thought / Flashback / Narration
    const classified = splitMixedNarrationAndDialogue(block, order);

    return {
      id,
      order,
      chapterIndex: currentChapterIdx,
      chapterTitle: currentChapterTitle,
      sceneIndex: currentSceneIdx,
      paragraphIndex: chapterParagraphIdx,
      pageNumber,
      footnoteRefs: inlineFootnoteRefs.length ? inlineFootnoteRefs : undefined,
      sourceChecksum,
      type: classified.type,
      originalText: block,
      translatedText: '',
      isManuallyApproved: false,
      appliedStyle: style,
      subSegments: classified.subSegments,
      speaker: classified.speaker,
      linkedCharacterIds: [],
      certification: 'needs_review',
      workflowStatus: 'extracted',
      translationStatus: 'pending',
      reviewStatus: 'pending',
      versions: [],
      processingStatus: 'pending',
    };
  });
}

export interface IntegrityCheckResult {
  lossless: boolean;
  noDuplicates: boolean;
  monotonicOrder: boolean;
  subSegmentsExact: boolean;
  missingBlocks: string[];
}

/**
 * Verifies that zero characters from source blocks were dropped, duplicated, or reordered,
 * and that any mixed subSegments concatenate back to the exact originalText.
 */
export function verifyLosslessIntegrity(
  sourceText: string,
  segments: Segment[]
): IntegrityCheckResult {
  const normalizedSourceNoWs = sourceText.replace(/\s+/g, '');
  const joinedSegmentsNoWs = segments
    .map((s) => s.originalText)
    .join('')
    .replace(/\s+/g, '');

  const ids = new Set<string>();
  let noDuplicates = true;
  let monotonicOrder = true;
  let prevOrder = 0;
  let subSegmentsExact = true;

  for (const seg of segments) {
    if (ids.has(seg.id)) noDuplicates = false;
    ids.add(seg.id);
    if (seg.order <= prevOrder) monotonicOrder = false;
    prevOrder = seg.order;

    if (seg.subSegments && seg.subSegments.length > 0) {
      const joined = seg.subSegments.map((s) => s.originalText).join('');
      if (joined !== seg.originalText) {
        subSegmentsExact = false;
      }
    }
  }

  const missingBlocks: string[] = [];
  if (normalizedSourceNoWs !== joinedSegmentsNoWs) {
    const expectedBlocks = sourceText
      .replace(/\r\n/g, '\n')
      .split(/\n{2,}/)
      .map((b) => b.trim())
      .filter((b) => b.length > 0);
    for (const blk of expectedBlocks) {
      const blkNoWs = blk.replace(/\s+/g, '');
      if (blkNoWs && !joinedSegmentsNoWs.includes(blkNoWs)) {
        missingBlocks.push(blk.slice(0, 60));
      }
    }
    if (missingBlocks.length === 0) {
      missingBlocks.push('تفاوت في الحروف غير البيضاء بين المصدر والمقاطع المستخرجة');
    }
  }

  return {
    lossless:
      missingBlocks.length === 0 &&
      normalizedSourceNoWs === joinedSegmentsNoWs &&
      segments.length > 0,
    noDuplicates,
    monotonicOrder,
    subSegmentsExact,
    missingBlocks,
  };
}
