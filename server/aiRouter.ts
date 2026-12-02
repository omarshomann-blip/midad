import crypto from 'crypto';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  auditGlossaryConsistency,
  inspectTranslationFidelitySignals,
  verifyTranslationCompleteness,
} from '../src/engine/translationGuards';
import type {
  AILogEntry,
  AIProviderInfo,
  AITaskType,
  AssistantCitation,
  AssistantReply,
  CertificationStatus,
  CharacterStyleProfile,
  CompletenessAuditResult,
  GlossaryTerm,
  Segment,
  SegmentType,
  StyleSettings,
  TranslationIssue,
} from '../src/types/midad';

const FREE_TIER_MODELS = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
const PAID_TIER_MODELS = ['gemini-4-neon', 'gemini-4-carbon', 'gemini-4-argon'] as const;

interface CachedEntry {
  createdAt: number;
  data: unknown;
  modelUsed: string;
}

const responseCache = new Map<string, CachedEntry>();
const requestLogs: AILogEntry[] = [];

function addLog(entry: Omit<AILogEntry, 'id' | 'timestamp'>): void {
  requestLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (requestLogs.length > 80) {
    requestLogs.length = 80;
  }
}

function getClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 45_000,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function getProviderStatus(allowPaidModels = false): {
  keyConfigured: boolean;
  providers: AIProviderInfo[];
  logs: AILogEntry[];
  cacheSize: number;
} {
  const keyConfigured = Boolean(getClient());
  const providers: AIProviderInfo[] = [
    {
      id: 'gemini-hydrogen-free',
      name: 'Gemini 4 Hydrogen (المجاني الأساسي)',
      model: 'gemini-4-hydrogen',
      tier: 'free',
      enabled: keyConfigured,
      blockedReason: keyConfigured ? undefined : 'مفتاح GEMINI_API_KEY غير مهيأ على الخادم',
      supportedTasks: [
        'text_analysis',
        'literary_translation',
        'dialogue_analysis',
        'entity_extraction',
        'quality_review',
        'literary_assistant',
      ],
      configured: keyConfigured,
    },
    {
      id: 'gemini-flash-lite-free',
      name: 'Gemini 3.1 Flash Lite (البديل والمراجع المستقل المجاني)',
      model: 'gemini-3.1-flash-lite',
      tier: 'free',
      enabled: keyConfigured,
      blockedReason: keyConfigured ? undefined : 'مفتاح GEMINI_API_KEY غير مهيأ على الخادم',
      supportedTasks: [
        'text_analysis',
        'dialogue_analysis',
        'entity_extraction',
        'quality_review',
        'literary_assistant',
      ],
      configured: keyConfigured,
    },
    {
      id: 'gemini-neon-paid',
      name: 'Gemini 4 Neon (مدفوع — محظور افتراضيًا)',
      model: 'gemini-4-neon',
      tier: 'paid',
      enabled: keyConfigured && allowPaidModels,
      blockedReason: !allowPaidModels
        ? 'محظور تلقائيًا لمنع أي طلب مدفوع دون إذن صريح'
        : keyConfigured
          ? undefined
          : 'مفتاح GEMINI_API_KEY غير مهيأ',
      supportedTasks: ['literary_translation', 'quality_review'],
      configured: keyConfigured,
    },
    {
      id: 'gemini-carbon-paid',
      name: 'Gemini 4 Carbon (مدفوع — محظور افتراضيًا)',
      model: 'gemini-4-carbon',
      tier: 'paid',
      enabled: keyConfigured && allowPaidModels,
      blockedReason: !allowPaidModels
        ? 'محظور تلقائيًا لمنع أي طلب مدفوع دون إذن صريح'
        : keyConfigured
          ? undefined
          : 'مفتاح GEMINI_API_KEY غير مهيأ',
      supportedTasks: ['text_analysis', 'quality_review'],
      configured: keyConfigured,
    },
  ];

  return {
    keyConfigured,
    providers,
    logs: requestLogs.slice(0, 30),
    cacheSize: responseCache.size,
  };
}

function selectModelChain(task: AITaskType, allowPaidModels = false): string[] {
  const freePriority: string[] =
    task === 'quality_review'
      ? ['gemini-3.1-flash-lite', 'gemini-4-hydrogen']
      : ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];

  if (allowPaidModels) {
    return [...freePriority, ...PAID_TIER_MODELS];
  }
  return freePriority;
}

async function runWithRetryAndFallback<T>(
  task: AITaskType,
  cacheKeyPayload: unknown,
  allowPaidModels: boolean,
  runner: (ai: GoogleGenAI, model: string) => Promise<T>
): Promise<{ result: T; modelUsed: string; cached: boolean; latencyMs: number }> {
  const hash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ task, cacheKeyPayload }))
    .digest('hex');

  const cached = responseCache.get(hash);
  if (cached) {
    addLog({
      task,
      provider: 'Cache',
      model: cached.modelUsed,
      status: 'cached',
      latencyMs: 1,
      detail: 'استرجاع نتيجة موثقة من الذاكرة المؤقتة دون استهلاك حصة.',
    });
    return {
      result: cached.data as T,
      modelUsed: cached.modelUsed,
      cached: true,
      latencyMs: 1,
    };
  }

  const ai = getClient();
  if (!ai) {
    addLog({
      task,
      provider: 'Gemini Server',
      model: FREE_TIER_MODELS[0],
      status: 'failed',
      latencyMs: 0,
      detail: 'مفتاح GEMINI_API_KEY غير متاح على الخادم.',
    });
    throw Object.assign(
      new Error('مفتاح GEMINI_API_KEY غير متاح على الخادم (Settings > Secrets).'),
      { statusCode: 503 }
    );
  }

  const models = selectModelChain(task, allowPaidModels);
  let lastError: unknown = null;

  for (const model of models) {
    if ((PAID_TIER_MODELS as readonly string[]).includes(model) && !allowPaidModels) {
      addLog({
        task,
        provider: 'Gemini Server',
        model,
        status: 'blocked_paid',
        latencyMs: 0,
        detail: 'تم منع النموذج المدفوع تلقائيًا وفق سياسة الأولوية المجانية.',
      });
      continue;
    }

    for (let attempt = 1; attempt <= 2; attempt++) {
      const started = Date.now();
      try {
        const result = await Promise.race([
          runner(ai, model),
          new Promise<never>((_resolve, reject) =>
            setTimeout(
              () => reject(new Error(`انتهت مهلة استجابة النموذج (${model}) بعد 45 ثانية.`)),
              45_000
            )
          ),
        ]);
        const latencyMs = Date.now() - started;
        responseCache.set(hash, {
          createdAt: Date.now(),
          data: result,
          modelUsed: model,
        });
        addLog({
          task,
          provider: 'Google GenAI',
          model,
          status: attempt > 1 ? 'retried' : 'success',
          latencyMs,
          detail: `اكتملت مهمة ${task} بنجاح.`,
        });
        return { result, modelUsed: model, cached: false, latencyMs };
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const latencyMs = Date.now() - started;
        addLog({
          task,
          provider: 'Google GenAI',
          model,
          status: 'failed',
          latencyMs,
          detail: `محاولة ${attempt}: ${msg.slice(0, 140)}`,
        });

        const isRateOrTransient =
          msg.includes('429') ||
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('503') ||
          msg.includes('مهلة') ||
          msg.includes('fetch');
        if (isRateOrTransient && attempt === 1) {
          await new Promise((r) => setTimeout(r, 900));
          continue;
        }
        break;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('تعذر إتمام الطلب عبر أي نموذج مجاني متاح.');
}

export interface ProcessBatchInput {
  bookTitle?: string;
  author?: string;
  chapterTitle?: string;
  segments: Pick<Segment, 'id' | 'order' | 'originalText' | 'type' | 'speaker' | 'chapterTitle'>[];
  precedingNeighborTexts?: { order: number; text: string }[];
  followingLookaheadTexts?: { order: number; text: string }[];
  styleSettings: StyleSettings;
  glossary: Pick<GlossaryTerm, 'originalTerm' | 'approvedArabic' | 'keepOriginalFictional'>[];
  characterVoices: {
    name: string;
    styleProfile: CharacterStyleProfile | null;
    relationships?: string[];
  }[];
  priorContextSummary: string;
  allowPaidModels?: boolean;
}

export interface ProcessedSegmentOutput {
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
  certification: CertificationStatus;
  issues: TranslationIssue[];
  finalCandidateTranslation: string;
  mainEvent: string;
  contextNotes: string;
  modelUsed: string;
}

interface StageABItemRaw {
  segmentId: string;
  detectedType: string;
  speakerName: string;
  speakerConfidence: string;
  speakerEvidence?: string;
  literaryTone?: string;
  speakerMood?: string;
  hasGenuineAmbiguity?: boolean;
  ambiguityNote?: string;
  translation: string;
  mainEvent?: string;
  contextNotes?: string;
}

interface StageABPayloadRaw {
  items?: StageABItemRaw[];
  characters?: Array<{
    name: string;
    originalName: string;
    trait: string;
    sourceSegmentId: string;
    evidenceQuote: string;
  }>;
  places?: Array<{
    name: string;
    originalName: string;
    description: string;
    sourceSegmentId: string;
    evidenceQuote: string;
  }>;
  newGlossaryTerms?: Array<{
    originalTerm: string;
    suggestedArabic: string;
    category: string;
    definition: string;
    sourceSegmentId: string;
  }>;
}

function filterRelevantGlossary(
  glossary: ProcessBatchInput['glossary'],
  combinedBatchTextLower: string
): ProcessBatchInput['glossary'] {
  if (glossary.length <= 24) return glossary;
  const matched = glossary.filter(
    (g) => g.originalTerm && combinedBatchTextLower.includes(g.originalTerm.toLowerCase())
  );
  return matched.length > 0 ? matched : glossary.slice(0, 15);
}

function filterRelevantVoices(
  voices: ProcessBatchInput['characterVoices'],
  combinedBatchTextLower: string
): ProcessBatchInput['characterVoices'] {
  if (voices.length <= 12) return voices;
  const matched = voices.filter(
    (v) => v.name && combinedBatchTextLower.includes(v.name.toLowerCase())
  );
  return matched.length > 0 ? matched : voices.slice(0, 8);
}

export async function processLiteraryBatch(
  input: ProcessBatchInput
): Promise<{
  results: ProcessedSegmentOutput[];
  completenessAudit: CompletenessAuditResult;
  extractedEntities: {
    characters: { name: string; originalName: string; trait: string; sourceSegmentId: string; evidenceQuote: string }[];
    places: { name: string; originalName: string; description: string; sourceSegmentId: string; evidenceQuote: string }[];
    newGlossaryTerms: { originalTerm: string; suggestedArabic: string; category: string; definition: string; sourceSegmentId: string }[];
  };
  modelsUsed: string[];
  timings: {
    translationMs: number;
    reviewMs: number;
    totalMs: number;
  };
}> {
  const totalStart = Date.now();
  const allowPaid = Boolean(input.allowPaidModels);

  // Separate structural scene_break items (never need LLM round-trip) from translatable segments
  const translatableSegments = input.segments.filter((s) => s.type !== 'scene_break');
  if (translatableSegments.length === 0) {
    const breakResults: ProcessedSegmentOutput[] = input.segments.map((seg) => ({
      segmentId: seg.id,
      detectedType: 'scene_break',
      speakerName: 'الراوي',
      speakerConfidence: 'confirmed',
      speakerEvidence: '',
      stageA: {
        directMeaning: 'فاصل مشهد',
        intendedMeaning: 'انتقال بين مشهدين',
        idiomsAndMetaphors: [],
        literaryTone: 'بنيوي',
        speakerMood: 'محايد',
        pronounReferences: [],
        relationToPrevious: '',
        hasGenuineAmbiguity: false,
      },
      stageB_initialTranslation: seg.originalText,
      stageC_literaryNotes: [],
      stageD_fidelityFindings: [],
      reviewExecuted: true,
      certification: 'approved',
      issues: [],
      finalCandidateTranslation: seg.originalText,
      mainEvent: '',
      contextNotes: '',
      modelUsed: 'structural',
    }));
    const completenessAudit = verifyTranslationCompleteness(
      input.segments,
      breakResults.map((r) => ({
        segmentId: r.segmentId,
        translatedText: r.finalCandidateTranslation,
      }))
    );
    return {
      results: breakResults,
      completenessAudit,
      extractedEntities: { characters: [], places: [], newGlossaryTerms: [] },
      modelsUsed: [],
      timings: { translationMs: 0, reviewMs: 0, totalMs: 0 },
    };
  }

  const combinedTextLower = [
    ...translatableSegments.map((s) => s.originalText),
    ...(input.precedingNeighborTexts ?? []).map((n) => n.text),
    ...(input.followingLookaheadTexts ?? []).map((n) => n.text),
  ]
    .join('\n')
    .toLowerCase();

  const relevantGlossary = filterRelevantGlossary(input.glossary, combinedTextLower);
  const relevantVoices = filterRelevantVoices(input.characterVoices, combinedTextLower);

  const glossaryText = relevantGlossary
    .map(
      (g) =>
        `- ${g.originalTerm} => ${g.keepOriginalFictional ? `${g.originalTerm} (حفظ اللفظ الخيالي)` : g.approvedArabic}`
    )
    .join('\n');

  const voicesText = relevantVoices
    .map((v) => {
      const rels = v.relationships?.length ? ` | ${v.relationships.slice(0, 3).join('، ')}` : '';
      if (!v.styleProfile) return `- ${v.name}${rels}`;
      return `- ${v.name}: ${v.styleProfile.toneOfSpeech}، ${v.styleProfile.formalityLevel}، [${v.styleProfile.habitualVocabulary.slice(0, 4).join('، ')}]${rels}`;
    })
    .join('\n');

  const precedingBlock = (input.precedingNeighborTexts ?? [])
    .slice(-2)
    .map((n) => `[سابق #${n.order}]: ${n.text}`)
    .join('\n');

  const lookaheadBlock = (input.followingLookaheadTexts ?? [])
    .slice(0, 2)
    .map((n) => `[لاحق للفهم الداخلي فقط — ممنوع كشفه #${n.order}]: ${n.text}`)
    .join('\n');

  const styleGuideMap: Record<StyleSettings['style'], string> = {
    balanced: 'أدبي متوازن: فصحى عربية طبيعية جزلة وواضحة بعيدة عن الحرفية.',
    elevated: 'أدبي رفيع: لغة ثرية بليغة ذات إيقاع أدبي عالٍ مع دقة المعنى.',
    simplified: 'أدبي مبسط: فصحى سلسة ميسرة المفردات تحفظ روح النص.',
    faithful: 'أقرب إلى الأصل: يحافظ على بناء الجمل وإيقاعها دون ركاكة.',
  };

  const formatSegmentsPrompt = (segs: typeof translatableSegments) =>
    segs
      .map(
        (s) =>
          `[ID: ${s.id} | Order: ${s.order} | TypeHint: ${s.type}]\n${s.originalText}`
      )
      .join('\n\n---\n\n');

  const callStageAB = async (targetSegs: typeof translatableSegments, cacheSalt: string) =>
    runWithRetryAndFallback(
      'literary_translation',
      {
        stage: `A_B_v3_${cacheSalt}`,
        bookTitle: input.bookTitle,
        segments: targetSegs.map((s) => ({ id: s.id, text: s.originalText })),
        precedingBlock,
        lookaheadBlock,
        styleSettings: input.styleSettings,
        glossaryText,
        voicesText,
      },
      allowPaid,
      async (ai, model) => {
        const response = await ai.models.generateContent({
          model,
          contents: `الكتاب: ${input.bookTitle || 'عمل أدبي'} | الكاتب: ${input.author || 'غير محدد'} | الفصل: ${input.chapterTitle || targetSegs[0]?.chapterTitle || 'غير محدد'}

أنت مترجم أدبي محترف في محرك مِداد.
ترجم كل مقطع أدناه ترجمة عربية فصيحة طبيعية وأدبية تحافظ على صوت الكاتب وإيقاعه وتصويره وسخريته ومعانيه الكاملة.

قواعد صارمة غير قابلة للتجاوز:
1. ممنوع الحذف أو الاختصار أو التلخيص أو إعادة الصياغة المختصرة: كل جملة، كل حوار، كل وصف، كل تكرار مقصود، وكل سطر شعري أو غنائي يجب أن يُترجم بالكامل وبالمستوى التفصيلي نفسه.
2. لا تترجم كلمةً بكلمة إذا أنتج ذلك ركاكة، ولا تبتعد عن المعنى الأصلي، ولا تضف أحداثًا أو شروحًا غير موجودة.
3. التزم حرفيًا بالمصطلحات والأسماء المذكورة في المعجم، وحافظ على نبرة كل شخصية، ولا تخمّن المتحدث (اجعله "غير معروف" عند غياب الدليل).
4. في الشعر والأغاني والرسائل والعناوين: حافظ على البنية وتقسيم الأبيات والتحية والتوقيع.
5. الأسلوب: ${styleGuideMap[input.styleSettings.style]} | العامية: ${input.styleSettings.allowColloquial ? 'مسموحة في الحوار عند الحاجة' : 'ممنوعة (فصحى فقط)'}.
6. أعد كائن JSON يحتوي عنصرًا واحدًا لكل segmentId مطلوب بالضبط دون إسقاط أي ID.

المعجم ذو الصلة:
${glossaryText || 'لا يوجد.'}

أصوات الشخصيات:
${voicesText || 'لا يوجد.'}

ملخص الأحداث السابقة:
${input.priorContextSummary || 'بداية المشهد.'}

${precedingBlock ? `سياق سابق مباشر:\n${precedingBlock}\n` : ''}${lookaheadBlock ? `${lookaheadBlock}\n` : ''}
المقاطع المطلوب ترجمتها كاملةً (${targetSegs.length} مقطع):
${formatSegmentsPrompt(targetSegs)}`,
          config: {
            systemInstruction:
              'أنت مترجم أدبي عربي متمرس تنقل النصوص الأدبية كاملة دون أي حذف أو تلخيص أو اختصار، بأسلوب عربي فصيح حيّ ومطابق لمعرفات المقاطع.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                items: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      segmentId: { type: Type.STRING },
                      detectedType: { type: Type.STRING },
                      speakerName: { type: Type.STRING },
                      speakerConfidence: { type: Type.STRING },
                      speakerEvidence: { type: Type.STRING },
                      literaryTone: { type: Type.STRING },
                      speakerMood: { type: Type.STRING },
                      hasGenuineAmbiguity: { type: Type.BOOLEAN },
                      ambiguityNote: { type: Type.STRING },
                      translation: { type: Type.STRING },
                      mainEvent: { type: Type.STRING },
                      contextNotes: { type: Type.STRING },
                    },
                  },
                },
                characters: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      originalName: { type: Type.STRING },
                      trait: { type: Type.STRING },
                      sourceSegmentId: { type: Type.STRING },
                      evidenceQuote: { type: Type.STRING },
                    },
                  },
                },
                places: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      originalName: { type: Type.STRING },
                      description: { type: Type.STRING },
                      sourceSegmentId: { type: Type.STRING },
                      evidenceQuote: { type: Type.STRING },
                    },
                  },
                },
                newGlossaryTerms: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      originalTerm: { type: Type.STRING },
                      suggestedArabic: { type: Type.STRING },
                      category: { type: Type.STRING },
                      definition: { type: Type.STRING },
                      sourceSegmentId: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        });

        return JSON.parse((response.text ?? '{}').trim()) as StageABPayloadRaw;
      }
    );

  const trStarted = Date.now();
  const stageAB = await callStageAB(translatableSegments, 'main');

  const stageAItemMap = new Map<string, StageABItemRaw>();
  for (const item of stageAB.result.items ?? []) {
    if (item.segmentId) stageAItemMap.set(item.segmentId, item);
  }

  // Deterministic completeness/anti-abbreviation gate right after translation:
  // Retry ONLY missing/untranslated/abbreviated segments instead of failing the batch
  const segmentsNeedingRetry = translatableSegments.filter((seg) => {
    const item = stageAItemMap.get(seg.id);
    if (!item || !item.translation?.trim()) return true;
    const sig = inspectTranslationFidelitySignals(
      seg.originalText,
      item.translation,
      seg.type
    );
    return sig.untranslated || sig.untranslatedSentence || sig.abbreviated || sig.omittedSentence;
  });

  const modelsUsedSet = new Set<string>([stageAB.modelUsed]);
  if (segmentsNeedingRetry.length > 0 && segmentsNeedingRetry.length < translatableSegments.length) {
    try {
      const retryRun = await callStageAB(segmentsNeedingRetry, 'retry_incomplete');
      modelsUsedSet.add(retryRun.modelUsed);
      for (const retryItem of retryRun.result.items ?? []) {
        if (retryItem.segmentId && retryItem.translation?.trim()) {
          stageAItemMap.set(retryItem.segmentId, retryItem);
        }
      }
    } catch {
      // Keep original partial results; failed items will be accurately flagged by audit below
    }
  }
  const translationMs = Date.now() - trStarted;

  // Step 2: Independent Stage C/D/E (14-point check; returns revisedTranslation ONLY when revision needed)
  const reviewPairPayload = translatableSegments.map((seg) => {
    const match = stageAItemMap.get(seg.id);
    return {
      segmentId: seg.id,
      type: match?.detectedType ?? seg.type,
      speakerName: match?.speakerName ?? seg.speaker?.speakerName ?? 'غير معروف',
      originalText: seg.originalText,
      initialTranslation: match?.translation ?? '',
    };
  });

  const revStarted = Date.now();
  const stageCDE = await runWithRetryAndFallback(
    'quality_review',
    {
      stage: 'C_D_E_v3_targeted',
      pairs: reviewPairPayload,
      glossaryText,
      voicesText,
      style: input.styleSettings.style,
    },
    allowPaid,
    async (ai, model) => {
      const response = await ai.models.generateContent({
        model,
        contents: `أنت مراجع أدبي ولغوي مستقل في محرك مِداد.
افحص كل زوج (النص الأصلي ← الترجمة الأولية) عبر النقاط الحاسمة التالية:
1. اكتمال المعنى ووجود كل الجمل والأبيات والتفاصيل دون حذف أو تلخيص أو اختصار.
2. خلو الترجمة من الجمل غير المترجمة أو المعلومات المضافة من خارج النص.
3. جودة العربية الفصيحة وطبيعتها الأدبية وتجنب الترجمة الحرفية الركيكة.
4. الحفاظ على أسلوب المتحدث ونبرته والزمن السردي والضمائر.
5. مطابقة أسماء العلم والمصطلحات للمعجم وتنسيق الشعر والرسائل.

توجيه الكفاءة:
- إذا كانت الترجمة الأولية أمينة ومكتملة وأدبية وطبيعية، ضع needsRevision = false وcertification = "approved" ولا تكرر كتابة النص في revisedTranslation.
- إذا وُجد أي حذف أو اختصار أو جملة منسية أو ركاكة أو خطأ معجمي، ضع needsRevision = true وقدّم في revisedTranslation النسخة العربية الكاملة المصقولة والمكتملة.
- قيّم الحالات باستخدام فقط: "approved" أو "needs_review" أو "failed_verification".

المعجم: ${glossaryText || 'لا يوجد.'}
الأسلوب: ${styleGuideMap[input.styleSettings.style]}

الأزواج:
${JSON.stringify(reviewPairPayload)}`,
        config: {
          systemInstruction:
            'أنت ناقد ومراجع ترجمة أدبية مستقل تتحقق من الاكتمال الكامل وسلامة اللغة العربية وتعيد صياغة المقاطع التي تحتاج تعديلًا فقط.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reviews: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    segmentId: { type: Type.STRING },
                    needsRevision: { type: Type.BOOLEAN },
                    revisedTranslation: { type: Type.STRING },
                    literaryReviewNotes: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    fidelityAuditFindings: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    certification: { type: Type.STRING },
                    issues: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          stage: { type: Type.STRING },
                          location: { type: Type.STRING },
                          reason: { type: Type.STRING },
                          suggestedFix: { type: Type.STRING },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });

      return JSON.parse((response.text ?? '{}').trim()) as {
        reviews?: Array<{
          segmentId: string;
          needsRevision?: boolean;
          revisedTranslation?: string;
          literaryReviewNotes?: string[];
          fidelityAuditFindings?: string[];
          certification: string;
          issues?: Array<{
            stage: string;
            location: string;
            reason: string;
            suggestedFix: string;
          }>;
        }>;
      };
    }
  );
  const reviewMs = Date.now() - revStarted;
  modelsUsedSet.add(stageCDE.modelUsed);

  const reviewItems = stageCDE.result.reviews ?? [];

  const validTypes = new Set<SegmentType>([
    'heading',
    'scene_break',
    'footnote',
    'narration',
    'direct_dialogue',
    'indirect_dialogue',
    'description',
    'internal_thought',
    'song',
    'poetry',
    'letter',
    'quote',
    'stage_direction',
    'flashback',
    'unclassified',
  ]);

  const glossaryAsTerms: GlossaryTerm[] = input.glossary.map((g, i) => ({
    id: `g-${i}`,
    originalTerm: g.originalTerm,
    approvedArabic: g.approvedArabic,
    keepOriginalFictional: g.keepOriginalFictional,
    category: 'world_term',
    documentedDefinition: '',
    firstAppearanceOrder: 1,
    occurrences: [],
    literalTranslationPolicy: g.keepOriginalFictional ? 'keep_original' : 'contextual_arabic',
  }));

  const results: ProcessedSegmentOutput[] = input.segments.map((seg) => {
    if (seg.type === 'scene_break') {
      return {
        segmentId: seg.id,
        detectedType: 'scene_break',
        speakerName: 'الراوي',
        speakerConfidence: 'confirmed',
        speakerEvidence: '',
        stageA: {
          directMeaning: 'فاصل مشهد',
          intendedMeaning: 'انتقال بين مشهدين',
          idiomsAndMetaphors: [],
          literaryTone: 'بنيوي',
          speakerMood: 'محايد',
          pronounReferences: [],
          relationToPrevious: '',
          hasGenuineAmbiguity: false,
        },
        stageB_initialTranslation: seg.originalText,
        stageC_literaryNotes: [],
        stageD_fidelityFindings: [],
        reviewExecuted: true,
        certification: 'approved',
        issues: [],
        finalCandidateTranslation: seg.originalText,
        mainEvent: '',
        contextNotes: '',
        modelUsed: 'structural',
      };
    }

    const ab = stageAItemMap.get(seg.id);
    const cde = reviewItems.find((r) => r.segmentId === seg.id);

    const detectedType = validTypes.has(ab?.detectedType as SegmentType)
      ? (ab?.detectedType as SegmentType)
      : seg.type;

    const initialTr = (ab?.translation || '').trim();
    const revisedTr = cde?.needsRevision && cde?.revisedTranslation
      ? cde.revisedTranslation.trim()
      : '';
    const chosenTranslation = revisedTr.length > 0 ? revisedTr : initialTr;

    const reviewExecuted = Boolean(cde);
    const glossaryMismatches = chosenTranslation
      ? auditGlossaryConsistency(seg.originalText, chosenTranslation, glossaryAsTerms)
      : [];
    const fidelitySignals = inspectTranslationFidelitySignals(
      seg.originalText,
      chosenTranslation,
      detectedType
    );

    const certRaw = cde?.certification;
    let certification: CertificationStatus =
      certRaw === 'approved' ||
      certRaw === 'needs_review' ||
      certRaw === 'failed_verification'
        ? certRaw
        : 'needs_review';

    const issues: TranslationIssue[] = (cde?.issues || []).map((iss) => ({
      stage: iss.stage === 'literary_review' ? 'literary_review' : 'fidelity_audit',
      location: iss.location || 'المقطع',
      reason: iss.reason || '',
      suggestedFix: iss.suggestedFix || revisedTr || initialTr,
    }));

    if (!reviewExecuted && certification === 'approved') {
      certification = 'needs_review';
    }
    if (!chosenTranslation || fidelitySignals.untranslated) {
      certification = 'failed_verification';
    } else if (fidelitySignals.abbreviated || fidelitySignals.omittedSentence) {
      certification = 'needs_review';
      issues.push({
        stage: 'fidelity_audit',
        location: 'حجم الترجمة واكتمال الجمل',
        reason: fidelitySignals.reason || 'احتمال اختصار أو حذف جزئي في الترجمة.',
        suggestedFix: chosenTranslation,
      });
    } else if (glossaryMismatches.length > 0) {
      certification = 'needs_review';
      for (const m of glossaryMismatches) {
        issues.push({
          stage: 'fidelity_audit',
          location: `المصطلح: ${m.term.originalTerm}`,
          reason: `لم يظهر المقابل المعتمد في المعجم («${m.missingArabic}») داخل الترجمة النهائية.`,
          suggestedFix: chosenTranslation,
        });
      }
    }

    const speakerConf =
      ab?.speakerConfidence === 'confirmed' ||
      ab?.speakerConfidence === 'probable' ||
      ab?.speakerConfidence === 'unknown'
        ? ab.speakerConfidence
        : 'unknown';

    return {
      segmentId: seg.id,
      detectedType,
      speakerName: ab?.speakerName || seg.speaker?.speakerName || 'غير معروف',
      speakerConfidence: speakerConf,
      speakerEvidence: ab?.speakerEvidence || '',
      stageA: {
        directMeaning: ab?.mainEvent || 'تحليل سياقي مدمج للمعنى المباشر',
        intendedMeaning: ab?.contextNotes || ab?.mainEvent || 'نقل الدلالة الأدبية الكاملة',
        idiomsAndMetaphors: [],
        literaryTone: ab?.literaryTone || 'سردي أدبي',
        speakerMood: ab?.speakerMood || 'متزن',
        pronounReferences: [],
        relationToPrevious: '',
        hasGenuineAmbiguity: Boolean(ab?.hasGenuineAmbiguity),
        ambiguityNote: ab?.ambiguityNote,
      },
      stageB_initialTranslation: initialTr,
      stageC_literaryNotes: cde?.literaryReviewNotes || [],
      stageD_fidelityFindings: cde?.fidelityAuditFindings || [],
      reviewedRevisedTranslation: revisedTr || undefined,
      reviewExecuted,
      certification,
      issues,
      finalCandidateTranslation: chosenTranslation,
      mainEvent: ab?.mainEvent || '',
      contextNotes: ab?.contextNotes || '',
      modelUsed: `${stageAB.modelUsed} ← مراجعة: ${stageCDE.modelUsed}`,
    };
  });

  const completenessAudit = verifyTranslationCompleteness(
    input.segments,
    results.map((r) => ({
      segmentId: r.segmentId,
      translatedText: r.finalCandidateTranslation,
    }))
  );

  if (!completenessAudit.passed) {
    for (const r of results) {
      if (
        completenessAudit.missingSegmentIds.includes(r.segmentId) ||
        completenessAudit.untranslatedSegmentIds.includes(r.segmentId) ||
        completenessAudit.duplicateTranslations.includes(r.segmentId)
      ) {
        r.certification = 'failed_verification';
        r.issues.push({
          stage: 'fidelity_audit',
          location: 'التحقق من الاكتمال',
          reason: completenessAudit.summary,
          suggestedFix: r.finalCandidateTranslation,
        });
      }
    }
  }

  return {
    results,
    completenessAudit,
    extractedEntities: {
      characters: stageAB.result.characters ?? [],
      places: stageAB.result.places ?? [],
      newGlossaryTerms: stageAB.result.newGlossaryTerms ?? [],
    },
    modelsUsed: Array.from(modelsUsedSet),
    timings: {
      translationMs,
      reviewMs,
      totalMs: Date.now() - totalStart,
    },
  };
}

export interface AssistantInput {
  question: string;
  bookTitle: string;
  author: string;
  currentChapterTitle: string;
  checkpointOrder: number;
  visibleSegments: {
    id: string;
    order: number;
    chapterTitle: string;
    originalText: string;
    translatedText: string;
    speakerName?: string;
  }[];
  visibleCharacters: {
    name: string;
    originalName: string;
    identitySummary: string;
    traits: string[];
  }[];
  visiblePlaces: {
    name: string;
    originalName: string;
    region: string;
    descriptions: string[];
  }[];
  visibleEvents: {
    title: string;
    description: string;
    sourceSegmentId: string;
  }[];
  glossary: {
    originalTerm: string;
    approvedArabic: string;
    documentedDefinition: string;
  }[];
  allowPaidModels?: boolean;
}

export async function askLiteraryAssistant(
  input: AssistantInput
): Promise<AssistantReply> {
  const allowPaid = Boolean(input.allowPaidModels);

  const boundedSegments = input.visibleSegments
    .filter((s) => s.order <= input.checkpointOrder)
    .slice(-30);

  const validSegmentIds = new Map(boundedSegments.map((s) => [s.id, s]));

  const contextPayload = {
    book: `${input.bookTitle} — ${input.author}`,
    currentChapter: input.currentChapterTitle,
    checkpointOrder: input.checkpointOrder,
    characters: input.visibleCharacters,
    places: input.visiblePlaces,
    events: input.visibleEvents,
    glossary: input.glossary,
    segments: boundedSegments.map((s) => ({
      id: s.id,
      order: s.order,
      speaker: s.speakerName || 'الراوي',
      original: s.originalText,
      arabic: s.translatedText || '(لم يُترجم بعد)',
    })),
  };

  const reply = await runWithRetryAndFallback(
    'literary_assistant',
    {
      question: input.question.trim(),
      checkpointOrder: input.checkpointOrder,
      bookTitle: input.bookTitle,
      segCount: boundedSegments.length,
    },
    allowPaid,
    async (ai, model) => {
      const response = await ai.models.generateContent({
        model,
        contents: `سؤال القارئ:
"${input.question}"

البيانات المتاحة حصريًا حتى موضع القراءة (#${input.checkpointOrder}) — لا يوجد أي شيء خارجها:
${JSON.stringify(contextPayload, null, 2)}`,
        config: {
          systemInstruction: `أنت «المساعد الأدبي» الذكي داخل قارئ مِداد.
القواعد الصارمة:
1. أجب بلغة عربية طبيعية واضحة ودقيقة وغير مطوّلة بلا داعٍ، اعتمادًا فقط على النص والأحداث والشخصيات المتاحة حتى موضع القراءة الحالي (#${input.checkpointOrder}).
2. ممنوع تمامًا كشف أي حدث مستقبلي أو معلومة خارج النص أو تعريف من الإنترنت عن أي شخصية أو كتاب.
3. حدد أساس الإجابة بدقة في الحقل basis:
   - "from_text": إذا كانت المعلومة صريحة في النص المتاح.
   - "inference": إذا كانت استنتاجًا مدعومًا بقرائن من النص (ووضّح ذلك للقارئ في الإجابة).
   - "not_available": إذا لم ترد المعلومة في المقاطع المقروءة حتى الموضع الحالي (واذكر ذلك بوضوح دون اختراع).
4. أرفق في citations فقط معرفات المقاطع (segmentId) الموجودة فعلًا في البيانات المرفقة مع اقتباس قصير داعم.`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answer: { type: Type.STRING },
              basis: { type: Type.STRING },
              citations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    segmentId: { type: Type.STRING },
                    order: { type: Type.INTEGER },
                    quote: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      return JSON.parse((response.text ?? '{}').trim()) as {
        answer?: string;
        basis?: string;
        citations?: AssistantCitation[];
      };
    }
  );

  const rawBasis = reply.result.basis;
  const basis: AssistantReply['basis'] =
    rawBasis === 'from_text' ||
    rawBasis === 'inference' ||
    rawBasis === 'not_available'
      ? rawBasis
      : 'from_text';

  const safeCitations = (reply.result.citations ?? [])
    .filter((c) => validSegmentIds.has(c.segmentId))
    .map((c) => {
      const seg = validSegmentIds.get(c.segmentId)!;
      return {
        segmentId: seg.id,
        order: seg.order,
        quote: c.quote || seg.originalText.slice(0, 90),
      };
    });

  return {
    answer:
      reply.result.answer?.trim() ||
      'لم تتوفر إجابة واضحة من المقاطع المقروءة حتى موضع القراءة الحالي.',
    basis,
    citations: safeCitations,
    modelUsed: reply.modelUsed,
  };
}
