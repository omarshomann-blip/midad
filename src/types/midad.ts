export type SegmentType =
  | 'heading'
  | 'scene_break'
  | 'footnote'
  | 'narration'
  | 'direct_dialogue'
  | 'indirect_dialogue'
  | 'description'
  | 'internal_thought'
  | 'song'
  | 'poetry'
  | 'letter'
  | 'quote'
  | 'stage_direction'
  | 'flashback'
  | 'unclassified';

export const SEGMENT_TYPE_LABELS: Record<SegmentType, string> = {
  heading: 'عنوان فصل أو قسم',
  scene_break: 'فاصل مشهد',
  footnote: 'حاشية أو هامش',
  narration: 'سرد',
  direct_dialogue: 'حوار مباشر',
  indirect_dialogue: 'حوار غير مباشر',
  description: 'وصف',
  internal_thought: 'أفكار داخلية',
  song: 'أغنية',
  poetry: 'شعر',
  letter: 'رسالة',
  quote: 'اقتباس',
  stage_direction: 'حركة وتوجيه حواري',
  flashback: 'استرجاع زمني',
  unclassified: 'غير مصنف',
};

export type TranslationStyle =
  | 'balanced'
  | 'elevated'
  | 'simplified'
  | 'faithful';

export const TRANSLATION_STYLE_LABELS: Record<
  TranslationStyle,
  { label: string; description: string }
> = {
  balanced: {
    label: 'أدبي متوازن',
    description: 'لغة عربية فصيحة سلسة تجمع بين الجزالة والوضوح الطبيعي.',
  },
  elevated: {
    label: 'أدبي رفيع',
    description: 'صياغة أكثر ثراءً وبلاغة وجزالة مع الحفاظ على دقة المعنى.',
  },
  simplified: {
    label: 'أدبي مبسط',
    description: 'يحافظ على جمال النص وروحه مع مفردات وتراكيب ميسرة.',
  },
  faithful: {
    label: 'أقرب إلى الأصل',
    description: 'يحافظ بدرجة أكبر على تركيب النص الأصلي وإيقاعه ونبرته.',
  },
};

export type CertificationStatus =
  | 'approved'
  | 'needs_review'
  | 'failed_verification';

export type WorkflowStageStatus =
  | 'extracted'
  | 'translating'
  | 'translated'
  | 'reviewing'
  | 'reviewed'
  | 'needs_additional_review'
  | 'failed';

export const WORKFLOW_STATUS_LABELS: Record<WorkflowStageStatus, string> = {
  extracted: 'النص الأصلي مستخرج',
  translating: 'الترجمة قيد التنفيذ',
  translated: 'تمت الترجمة',
  reviewing: 'قيد المراجعة',
  reviewed: 'تمت مراجعة الترجمة',
  needs_additional_review: 'تحتاج إلى مراجعة إضافية',
  failed: 'فشل التنفيذ',
};

export const CERTIFICATION_LABELS: Record<CertificationStatus, string> = {
  approved: 'تمت مراجعة الترجمة',
  needs_review: 'تحتاج إلى مراجعة إضافية',
  failed_verification: 'فشل التنفيذ',
};

export type SpeakerConfidence = 'confirmed' | 'probable' | 'unknown';

export interface SpeakerAttribution {
  speakerId: string | null;
  speakerName: string; // e.g., 'الراوي' for narration, 'غير معروف' when uncertain
  confidence: SpeakerConfidence;
  addressee?: string;
  isDirectSpeech: boolean;
  actionBeat?: string;
  narratorComment?: string;
  evidenceQuote?: string;
  /** Order index at which the speaker's identity is actually revealed to the reader */
  revealOrder: number;
}

export interface SubSegment {
  id: string;
  type: SegmentType;
  originalText: string;
  translatedText: string;
  speakerName?: string;
  speakerId?: string | null;
  speakerConfidence?: SpeakerConfidence;
  speakerRevealOrder?: number;
  actionBeat?: string;
}

export interface LetterMetadata {
  sender?: string;
  recipient?: string;
  salutation?: string;
  signature?: string;
  revealOrder: number;
}

export interface TranslationIssue {
  stage: 'literary_review' | 'fidelity_audit';
  location: string;
  reason: string;
  suggestedFix: string;
}

export interface StageAnalysis {
  directMeaning: string;
  intendedMeaning: string;
  idiomsAndMetaphors: string[];
  literaryTone: string;
  speakerMood: string;
  pronounReferences: string[];
  relationToPrevious: string;
  hasGenuineAmbiguity: boolean;
  ambiguityNote?: string;
}

export interface PipelineStageReport {
  stageA_Analysis: StageAnalysis;
  stageB_InitialTranslation: string;
  stageC_LiteraryReviewNotes: string[];
  stageD_FidelityAuditFindings: string[];
  reviewedRevisedTranslation?: string;
  reviewExecuted?: boolean;
  issues: TranslationIssue[];
  modelUsed: string;
  processedAt: string;
}

export interface TranslationVersion {
  versionId: string;
  text: string;
  style: TranslationStyle;
  createdAt: string;
  source: 'ai_pipeline' | 'suggested_fix' | 'manual_edit';
  modelUsed?: string;
  isApproved: boolean;
}

export type BatchJobStatus =
  | 'Pending'
  | 'Translating'
  | 'Reviewing'
  | 'Completed'
  | 'Failed'
  | 'Needs Retry';

export interface Segment {
  id: string;
  order: number; // 1-indexed monotonic reading order
  chapterIndex: number;
  chapterTitle: string;
  sceneIndex?: number;
  paragraphIndex: number;
  pageNumber?: number;
  footnoteRefs?: string[];
  footnoteOfOrder?: number;
  sourceChecksum?: string;
  type: SegmentType;
  originalText: string; // Never mutated or overwritten
  translatedText: string;
  previousTranslation?: string;
  isManuallyApproved: boolean;
  appliedStyle: TranslationStyle;
  subSegments?: SubSegment[];
  letterMeta?: LetterMetadata;
  speaker?: SpeakerAttribution;
  linkedCharacterIds: string[];
  placeId?: string;
  mainEvent?: string;
  contextNotes?: string;
  ambiguityNote?: string;
  certification: CertificationStatus;
  workflowStatus?: WorkflowStageStatus;
  translationStatus?: 'pending' | 'translating' | 'completed' | 'failed' | 'needs_retry';
  reviewStatus?: 'pending' | 'reviewing' | 'approved' | 'needs_fix' | 'failed';
  errorMessage?: string;
  pipelineReport?: PipelineStageReport;
  versions: TranslationVersion[];
  processingStatus: 'pending' | 'processed' | 'failed';
  processingError?: string;
}

export interface CharacterStyleProfile {
  sentenceStructure: string;
  habitualVocabulary: string[];
  formalityLevel: string;
  sentenceLength: string;
  toneOfSpeech: string;
  emotionalExpression: string;
  interlocutorVariations: string;
  sampleSegmentIds: string[];
}

export interface CharacterTraitRecord {
  trait: string;
  revealOrder: number;
  sourceSegmentId: string;
  evidenceQuote: string;
}

export interface RelationshipRecord {
  targetCharacterId: string;
  targetName: string;
  relation: string;
  revealOrder: number;
  sourceSegmentId: string;
  evidenceQuote: string;
}

export interface CharacterActionRecord {
  description: string;
  order: number;
  placeName?: string;
  sourceSegmentId: string;
  evidenceQuote: string;
}

export interface CharacterProfile {
  id: string;
  name: string;
  originalName: string;
  titles: { title: string; revealOrder: number; sourceSegmentId: string }[];
  identitySummary: string;
  firstAppearanceOrder: number;
  traits: CharacterTraitRecord[];
  relationships: RelationshipRecord[];
  actions: CharacterActionRecord[];
  placesVisited: { placeId: string; placeName: string; revealOrder: number; sourceSegmentId: string }[];
  voiceObservations: {
    order: number;
    sourceSegmentId: string;
    tone: string;
    sentenceLength: string;
    vocabulary: string[];
    formality: string;
    emotionNote: string;
    interlocutorNote?: string;
  }[];
  sourceRefs: { segmentId: string; order: number; quote: string }[];
}

export interface PlaceMapPosition {
  x: number; // 0..100 percentage on map image
  y: number; // 0..100 percentage on map image
  certainty: 'confirmed' | 'approximate';
  basisNote: string;
}

export interface PlaceRecord {
  id: string;
  name: string;
  originalName: string;
  siteType: string;
  region: string;
  firstAppearanceOrder: number;
  descriptions: { text: string; revealOrder: number; sourceSegmentId: string; quote: string }[];
  geographicRelations: { relation: string; revealOrder: number; sourceSegmentId: string }[];
  charactersArrived: { characterId: string; characterName: string; revealOrder: number; sourceSegmentId: string }[];
  eventIds: string[];
  mapPosition?: PlaceMapPosition;
  sourceRefs: { segmentId: string; order: number; quote: string }[];
}

export interface EventRecord {
  id: string;
  title: string;
  description: string;
  sequenceOrder: number;
  revealOrder: number;
  characterIds: string[];
  characterNames: string[];
  placeId?: string;
  placeName?: string;
  sourceSegmentId: string;
  evidenceQuote: string;
}

export type GlossaryCategory =
  | 'character'
  | 'place'
  | 'title'
  | 'people_race'
  | 'weapon_artifact'
  | 'world_term'
  | 'cultural_term'
  | 'fictional_language';

export const GLOSSARY_CATEGORY_LABELS: Record<GlossaryCategory, string> = {
  character: 'شخصية',
  place: 'مكان',
  title: 'لقب',
  people_race: 'شعب أو جنس',
  weapon_artifact: 'سلاح أو أداة',
  world_term: 'مصطلح عالمي',
  cultural_term: 'دلالة ثقافية',
  fictional_language: 'لغة خيالية',
};

export interface GlossaryTerm {
  id: string;
  originalTerm: string;
  approvedArabic: string;
  pronunciation?: string;
  category: GlossaryCategory;
  documentedDefinition: string;
  firstAppearanceOrder: number;
  occurrences: { segmentId: string; order: number; quote: string }[];
  translatorNotes?: string;
  keepOriginalFictional?: boolean;
  literalTranslationPolicy: 'transliterate' | 'keep_original' | 'contextual_arabic';
}

export interface MovementTransition {
  id: string;
  characterId: string;
  characterName: string;
  fromPlaceId: string;
  toPlaceId: string;
  revealOrder: number;
  sourceSegmentId: string;
  evidenceQuote: string;
}

export interface BookMemory {
  characters: CharacterProfile[];
  places: PlaceRecord[];
  events: EventRecord[];
  glossary: GlossaryTerm[];
  movements: MovementTransition[];
}

export interface StyleSettings {
  style: TranslationStyle;
  allowColloquial: boolean;
}

export type ReaderDisplayMode = 'translation' | 'original' | 'bilingual';
export type ReaderPaperTheme = 'alabaster' | 'warm' | 'sage' | 'night';
export type ReaderPageWidth = 'narrow' | 'medium' | 'wide';

export interface ReaderPreferences {
  displayMode: ReaderDisplayMode;
  fontSize: number; // px, e.g. 17..26
  lineHeight: number; // e.g. 1.75..2.2
  pageWidth: ReaderPageWidth;
  paperTheme: ReaderPaperTheme;
  showGentleSpeakerCue: boolean;
}

export interface ExtractionIntegrityReport {
  format: 'pdf' | 'epub' | 'docx' | 'html' | 'rtf' | 'txt' | 'paste';
  sourceCharCount: number;
  sourceWordCount: number;
  extractedCharCount: number;
  extractedWordCount: number;
  expectedPagesOrFiles?: number;
  extractedPagesOrFiles?: number;
  failedPagesOrFiles: string[];
  emptyPagesOrFiles: number[];
  detectedChapterCount: number;
  detectedHeadingCount: number;
  paragraphCount: number;
  segmentCount: number;
  failedSegmentCount: number;
  textStartPreview: string;
  textEndPreview: string;
  orderIntact: boolean;
  potentialGaps: string[];
  integrityStatus: 'verified_complete' | 'warning_incomplete';
  warningMessage?: string;
  extractionTimeMs?: number;
}

export interface TranslationBatchRecord {
  batchId: string;
  chapterIndex: number;
  orderIndex: number;
  segmentIds: string[];
  segmentCount: number;
  translationStatus: 'Pending' | 'Translating' | 'Completed' | 'Failed' | 'Needs Retry';
  reviewStatus: 'Pending' | 'Reviewing' | 'Completed' | 'Failed' | 'Skipped';
  status: BatchJobStatus;
  attempts: number;
  startedAt?: string;
  finishedAt?: string;
  error?: string;
  resultsCount: number;
  durationMs?: number;
}

export interface ChapterCompletenessReport {
  chapterIndex: number;
  chapterTitle: string;
  originalCount: number;
  translatedCount: number;
  untranslatedIds: string[];
  failedIds: string[];
  orderPreserved: boolean;
  untranslatedSentenceIds: string[];
  omittedSentenceIds: string[];
  abbreviatedIds: string[];
  divergentIds: string[];
  duplicateIds: string[];
  passed: boolean;
  summary: string;
}

export interface BookDocument {
  id: string;
  title: string;
  originalTitle: string;
  author: string;
  sourceLanguage: string;
  targetLanguage: string;
  sourceFormat?: 'pdf' | 'epub' | 'docx' | 'html' | 'rtf' | 'txt' | 'paste';
  rawSourceText?: string;
  sourceFileAvailable?: boolean;
  extractionIntegrity?: ExtractionIntegrityReport;
  batches?: TranslationBatchRecord[];
  chapterReports?: Record<number, ChapterCompletenessReport>;
  repairNotice?: string;
  mapImageUrl?: string;
  mapTitle?: string;
  hasReliableMap: boolean;
  segments: Segment[];
  memory: BookMemory;
  checkpointOrder: number;
  lastProcessedOrder: number;
  currentChapterIndex?: number;
  lastReadSegmentId?: string;
  styleSettings: StyleSettings;
}

export interface CompletenessAuditResult {
  passed: boolean;
  expectedCount: number;
  actualCount: number;
  missingSegmentIds: string[];
  untranslatedSegmentIds: string[];
  duplicateTranslations: string[];
  abbreviatedSegmentIds?: string[];
  untranslatedSentenceIds?: string[];
  orderPreserved: boolean;
  summary: string;
}

export interface AssistantCitation {
  segmentId: string;
  order: number;
  quote: string;
}

export interface AssistantReply {
  answer: string;
  basis: 'from_text' | 'inference' | 'not_available';
  citations: AssistantCitation[];
  modelUsed: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  basis?: 'from_text' | 'inference' | 'not_available';
  citations?: AssistantCitation[];
  createdAt: string;
}

export type AITaskType =
  | 'text_analysis'
  | 'literary_translation'
  | 'dialogue_analysis'
  | 'entity_extraction'
  | 'quality_review'
  | 'literary_assistant';

export interface AIProviderInfo {
  id: string;
  name: string;
  model: string;
  tier: 'free' | 'paid';
  enabled: boolean;
  blockedReason?: string;
  supportedTasks: AITaskType[];
  configured: boolean;
}

export interface AILogEntry {
  id: string;
  timestamp: string;
  task: AITaskType;
  provider: string;
  model: string;
  status: 'success' | 'cached' | 'retried' | 'blocked_paid' | 'failed';
  latencyMs: number;
  detail: string;
}

export interface AcceptanceTestResult {
  id: string;
  name: string;
  category: string;
  passed: boolean;
  checks: { label: string; passed: boolean; detail: string }[];
}
