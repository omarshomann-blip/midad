import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  History,
  Lock,
  MapPin,
  ShieldAlert,
  User,
} from 'lucide-react';
import {
  CERTIFICATION_LABELS,
  SEGMENT_TYPE_LABELS,
  type CharacterProfile,
  type PlaceRecord,
  type Segment,
} from '../types/midad';

interface SegmentCardProps {
  segment: Segment;
  isAtCheckpoint: boolean;
  isHighlighted: boolean;
  showOriginalSideBySide: boolean;
  characters: CharacterProfile[];
  places: PlaceRecord[];
  onSetCheckpoint: (order: number) => void;
  onInspectCharacter: (characterId: string) => void;
  onInspectPlace: (placeId: string) => void;
  onSaveManualEdit: (segmentId: string, newText: string, lock: boolean) => void;
  onAcceptSuggestedFix: (segmentId: string, suggestedFix: string) => void;
  onReprocessSingle: (segmentId: string) => void;
  isProcessingThis: boolean;
}

export const SegmentCard: React.FC<SegmentCardProps> = ({
  segment,
  isAtCheckpoint,
  isHighlighted,
  showOriginalSideBySide,
  characters,
  places,
  onSetCheckpoint,
  onInspectCharacter,
  onInspectPlace,
  onSaveManualEdit,
  onAcceptSuggestedFix,
  onReprocessSingle,
  isProcessingThis,
}) => {
  const [showPipeline, setShowPipeline] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState(segment.translatedText);
  const [lockOnSave, setLockOnSave] = useState(true);
  const longPressTimer = useRef<number | null>(null);

  const startLongPress = (cb: () => void) => {
    if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
    longPressTimer.current = window.setTimeout(() => {
      cb();
      longPressTimer.current = null;
    }, 450);
  };

  const cancelLongPress = () => {
    if (longPressTimer.current) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const linkedChars = characters.filter((c) =>
    segment.linkedCharacterIds.includes(c.id)
  );
  const linkedPlace = places.find((p) => p.id === segment.placeId);

  const isVerse = segment.type === 'poetry' || segment.type === 'song';
  const isLetter = segment.type === 'letter';
  const isThought = segment.type === 'internal_thought';
  const isQuote = segment.type === 'quote';

  const certLabel = CERTIFICATION_LABELS[segment.certification];

  const renderCertificationIndicator = () => {
    if (segment.processingStatus === 'pending') {
      return (
        <span className="inline-flex items-center gap-1 text-xs text-[#78716C] dark:text-[#A8A29E]">
          <span>بانتظار المعالجة</span>
        </span>
      );
    }
    if (segment.processingStatus === 'failed') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#9A3412] dark:text-[#FCA5A5]">
          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
          <span>تعذرت المعالجة</span>
        </span>
      );
    }
    if (segment.certification === 'approved') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#14532D] dark:text-[#86EFAC]">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{certLabel}</span>
        </span>
      );
    }
    if (segment.certification === 'needs_review') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#9A3412] dark:text-[#FDBA74]">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{certLabel}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5]">
        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{certLabel}</span>
      </span>
    );
  };

  return (
    <article
      id={`segment-${segment.id}`}
      data-testid={`segment-card-${segment.order}`}
      className={`rounded-lg border p-5 sm:p-6 transition-colors ${
        isHighlighted
          ? 'border-[#1E3A8A] bg-[#F3EFE7] dark:border-[#93C5FD] dark:bg-[#1E1C18]'
          : isAtCheckpoint
            ? 'border-[#854D0E]/50 bg-[#F9F5EB] dark:border-[#D97706]/50 dark:bg-[#191714]'
            : 'border-[#E4DDD0] bg-[#FFFFFF]/70 dark:border-[#2E2A24] dark:bg-[#181613]'
      }`}
    >
      {/* Clean Unboxed Typographic Kicker Header (Zero-Pill Rule) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4DDD0]/70 pb-3 dark:border-[#2E2A24]">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E] dark:text-[#A8A29E]">
          <span className="font-mono-num font-medium text-[#1C1917] dark:text-[#F5F2EB]">
            #{String(segment.order).padStart(2, '0')}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-[#1E3A8A] dark:text-[#93C5FD]">
            {SEGMENT_TYPE_LABELS[segment.type]}
          </span>
          {segment.speaker && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[#1C1917] dark:text-[#EAE5DC]">
                المتحدث: {segment.speaker.speakerName}
                {segment.speaker.confidence === 'probable' && ' (محتمل)'}
              </span>
            </>
          )}
          {segment.speaker?.addressee && (
            <>
              <span aria-hidden="true">·</span>
              <span>المخاطَب: {segment.speaker.addressee}</span>
            </>
          )}
          {segment.isManuallyApproved && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-medium text-[#14532D] dark:text-[#86EFAC]">
                <Lock className="h-3 w-3" aria-hidden="true" />
                تعديل يدوي محمي
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          {renderCertificationIndicator()}
          <button
            type="button"
            onClick={() => onSetCheckpoint(segment.order)}
            title="تعيين موضع القراءة عند هذا المقطع لمنع حرق ما بعده"
            className={`inline-flex items-center gap-1 text-xs transition-colors cursor-pointer whitespace-nowrap ${
              isAtCheckpoint
                ? 'font-semibold text-[#854D0E] dark:text-[#FBBF24]'
                : 'text-[#78716C] hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:text-[#F5F2EB]'
            }`}
          >
            <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isAtCheckpoint ? 'نقطة القراءة الحالية' : 'تثبيت موضع القراءة'}</span>
          </button>
        </div>
      </div>

      {/* Main Content: Bilingual Original + Literary Translation (Original NEVER replaced) */}
      <div
        className={`mt-4 grid gap-6 ${
          showOriginalSideBySide ? 'lg:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {/* Arabic Translation Column */}
        <div
          className={`${
            isLetter
              ? 'rounded-md border border-[#D6CEBE] bg-[#FBF9F5] p-4 dark:border-[#3A352D] dark:bg-[#141210]'
              : isQuote
                ? 'border-y border-[#E4DDD0] py-3 dark:border-[#2E2A24]'
                : ''
          }`}
        >
          <div className="mb-2 flex items-center justify-between text-xs text-[#78716C] dark:text-[#A8A29E]">
            <span>الترجمة الأدبية ({segment.appliedStyle === 'balanced' ? 'متوازن' : segment.appliedStyle === 'elevated' ? 'رفيع' : segment.appliedStyle === 'simplified' ? 'مبسط' : 'أقرب للأصل'})</span>
            {segment.speaker?.actionBeat && (
              <span>الحركة المرافقة: {segment.speaker.actionBeat}</span>
            )}
          </div>

          {isEditing ? (
            <div className="space-y-3">
              <label className="sr-only" htmlFor={`edit-${segment.id}`}>
                تعديل الترجمة للمقطع {segment.order}
              </label>
              <textarea
                id={`edit-${segment.id}`}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                rows={4}
                className="w-full rounded-md border border-[#D6CEBE] bg-white p-3 text-base leading-relaxed text-[#1C1917] dark:border-[#3A352D] dark:bg-[#121110] dark:text-[#F5F2EB]"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-[#57534E] dark:text-[#D6D3D1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lockOnSave}
                    onChange={(e) => setLockOnSave(e.target.checked)}
                    className="rounded border-[#D6CEBE]"
                  />
                  <span>اعتماد وحماية التعديل اليدوي عند إعادة المعالجة</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="rounded-md border border-[#D6CEBE] px-3 py-1.5 text-xs font-medium text-[#57534E] hover:bg-[#F3EFE7] dark:border-[#3A352D] dark:text-[#D6D3D1] cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSaveManualEdit(segment.id, draftText, lockOnSave);
                      setIsEditing(false);
                    }}
                    className="rounded-md bg-[#14532D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#166534] cursor-pointer"
                  >
                    حفظ واعتماد
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div
              className={`font-editorial-ar text-[19px] leading-[1.85] text-[#1C1917] dark:text-[#F5F2EB] ${
                isVerse ? 'whitespace-pre-line pr-4 text-center sm:text-right' : ''
              } ${isLetter ? 'whitespace-pre-line' : ''} ${
                isThought ? 'italic text-[#44403C] dark:text-[#D6D3D1]' : ''
              }`}
            >
              {segment.translatedText ? (
                segment.translatedText
              ) : (
                <span className="text-sm text-[#78716C] dark:text-[#A8A29E]">
                  {segment.processingError
                    ? `تعذرت الترجمة: ${segment.processingError}`
                    : 'لم تُترجم هذه الفقرة بعد — النص الأصلي محفوظ بالكامل.'}
                </span>
              )}
            </div>
          )}

          {isLetter && segment.letterMeta && (
            <div className="mt-3 flex flex-wrap gap-4 border-t border-[#E4DDD0] pt-2 text-xs text-[#57534E] dark:border-[#2E2A24] dark:text-[#A8A29E]">
              <span>المرسل: {segment.letterMeta.sender || 'غير محدد'}</span>
              <span>المستقبل: {segment.letterMeta.recipient || 'غير محدد'}</span>
            </div>
          )}
        </div>

        {/* Original Source Column (Always Preserved Intact — never hidden or replaced) */}
        <div
          dir="ltr"
          className="rounded-md border border-[#E4DDD0]/80 bg-[#F7F4EE]/70 p-4 text-left dark:border-[#2E2A24] dark:bg-[#141210]/80"
        >
          <div className="mb-2 flex items-center justify-between text-xs text-[#78716C] dark:text-[#A8A29E]">
            <span>Original Source Text</span>
            <span className="font-mono-num">Para {segment.paragraphIndex}</span>
          </div>

          {segment.subSegments && segment.subSegments.length > 1 ? (
            <p className="font-editorial-en text-[15px] leading-[1.75] text-[#292524] dark:text-[#D6D3D1]">
              {segment.subSegments.map((sub) => (
                <span
                  key={sub.id}
                  title={`${SEGMENT_TYPE_LABELS[sub.type]} — ${sub.speakerName || 'الراوي'}`}
                  className={
                    sub.type === 'direct_dialogue'
                      ? 'rounded bg-[#1E3A8A]/8 px-0.5 text-[#1E3A8A] dark:bg-[#93C5FD]/15 dark:text-[#BFDBFE]'
                      : ''
                  }
                >
                  {sub.originalText}
                </span>
              ))}
            </p>
          ) : (
            <p
              className={`font-editorial-en text-[15px] leading-[1.75] text-[#292524] dark:text-[#D6D3D1] ${
                isVerse || isLetter ? 'whitespace-pre-line' : ''
              } ${isThought ? 'italic' : ''}`}
            >
              {segment.originalText}
            </p>
          )}
        </div>
      </div>

      {/* Ambiguity Note or Main Event + Evidence */}
      {(segment.mainEvent || segment.ambiguityNote || segment.speaker?.evidenceQuote) && (
        <div className="mt-4 space-y-1.5 border-t border-[#E4DDD0]/60 pt-3 text-xs text-[#57534E] dark:border-[#2E2A24] dark:text-[#A8A29E]">
          {segment.mainEvent && (
            <p>
              <span className="font-medium text-[#1C1917] dark:text-[#EAE5DC]">الحدث الرئيسي: </span>
              {segment.mainEvent}
            </p>
          )}
          {segment.speaker?.evidenceQuote && segment.type !== 'narration' && (
            <p>
              <span className="font-medium text-[#1C1917] dark:text-[#EAE5DC]">دليل إسناد المتحدث: </span>
              {segment.speaker.evidenceQuote}
            </p>
          )}
          {segment.ambiguityNote && (
            <p className="text-[#854D0E] dark:text-[#FBBF24]">
              <span className="font-medium">ملاحظة غموض مقصود: </span>
              {segment.ambiguityNote}
            </p>
          )}
        </div>
      )}

      {/* Grounded Entities (Long-press or Click to inspect up to Checkpoint) + Controls */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          {linkedChars.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => onInspectCharacter(ch.id)}
              onPointerDown={() => startLongPress(() => onInspectCharacter(ch.id))}
              onPointerUp={cancelLongPress}
              onPointerLeave={cancelLongPress}
              title="اضغط مطولًا أو انقر لفتح ملف الشخصية حتى موضع القراءة الحالي"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#1E3A8A] hover:text-[#1E3A8A] dark:border-[#3A352D] dark:bg-[#1F1C18] dark:text-[#EAE5DC] dark:hover:border-[#93C5FD] cursor-pointer"
            >
              <User className="h-3 w-3" aria-hidden="true" />
              <span>{ch.name}</span>
            </button>
          ))}
          {linkedPlace && (
            <button
              type="button"
              onClick={() => onInspectPlace(linkedPlace.id)}
              onPointerDown={() => startLongPress(() => onInspectPlace(linkedPlace.id))}
              onPointerUp={cancelLongPress}
              onPointerLeave={cancelLongPress}
              title="اضغط مطولًا أو انقر لفتح بطاقة المكان"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1 text-xs font-medium text-[#57534E] transition-colors hover:border-[#854D0E] hover:text-[#854D0E] dark:border-[#3A352D] dark:bg-[#1F1C18] dark:text-[#D6D3D1] cursor-pointer"
            >
              <MapPin className="h-3 w-3" aria-hidden="true" />
              <span>{linkedPlace.name}</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <button
            type="button"
            onClick={() => {
              setDraftText(segment.translatedText);
              setIsEditing((v) => !v);
            }}
            className="inline-flex items-center gap-1 text-[#57534E] hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:text-[#F5F2EB] cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>تعديل يدوي</span>
          </button>

          <button
            type="button"
            onClick={() => setShowVersions((v) => !v)}
            className="inline-flex items-center gap-1 text-[#57534E] hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:text-[#F5F2EB] cursor-pointer"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span>الإصدارات ({segment.versions.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPipeline((v) => !v)}
            aria-expanded={showPipeline}
            className="inline-flex items-center gap-1 font-medium text-[#1E3A8A] hover:underline dark:text-[#93C5FD] cursor-pointer"
          >
            <span>تفاصيل الفهم والمراجعة</span>
            {showPipeline ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Multi-Stage Pipeline Report & Review Issues */}
      {showPipeline && (
        <div className="mt-4 space-y-4 border-t border-[#E4DDD0] pt-4 text-xs dark:border-[#2E2A24]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
              خط المعالجة متعدد المراحل (A ← E)
            </span>
            <button
              type="button"
              disabled={isProcessingThis}
              onClick={() => onReprocessSingle(segment.id)}
              className="rounded border border-[#D6CEBE] px-2.5 py-1 text-xs font-medium text-[#1E3A8A] hover:bg-[#F3EFE7] disabled:opacity-50 dark:border-[#3A352D] dark:text-[#93C5FD] cursor-pointer"
            >
              {isProcessingThis ? 'جارٍ إعادة الفحص...' : 'إعادة فحص وترجمة عبر Gemini'}
            </button>
          </div>

          {segment.pipelineReport ? (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5 rounded-md bg-[#F7F4EE] p-3 dark:bg-[#141210]">
                <p className="font-semibold text-[#1C1917] dark:text-[#EAE5DC]">
                  المرحلة A: التحليل السياقي
                </p>
                <p>المعنى المباشر: {segment.pipelineReport.stageA_Analysis.directMeaning}</p>
                <p>المعنى المقصود: {segment.pipelineReport.stageA_Analysis.intendedMeaning}</p>
                <p>النبرة الأدبية: {segment.pipelineReport.stageA_Analysis.literaryTone}</p>
                <p>حالة المتحدث: {segment.pipelineReport.stageA_Analysis.speakerMood}</p>
              </div>

              <div className="space-y-1.5 rounded-md bg-[#F7F4EE] p-3 dark:bg-[#141210]">
                <p className="font-semibold text-[#1C1917] dark:text-[#EAE5DC]">
                  المراحل C–E: المراجعة الأدبية والمطابقة
                </p>
                <ul className="list-disc pr-4 space-y-1">
                  {segment.pipelineReport.stageC_LiteraryReviewNotes.map((n, idx) => (
                    <li key={idx}>{n}</li>
                  ))}
                  {segment.pipelineReport.stageD_FidelityAuditFindings.map((n, idx) => (
                    <li key={`d-${idx}`}>{n}</li>
                  ))}
                </ul>
                <p className="pt-1 text-[#78716C] dark:text-[#A8A29E]">
                  النموذج: {segment.pipelineReport.modelUsed}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-[#78716C] dark:text-[#A8A29E]">
              تم التحقق البنيوي الأولي؛ اضغط «إعادة فحص وترجمة عبر Gemini» لإنتاج تقرير المراحل الخمس الكامل لهذا المقطع.
            </p>
          )}

          {/* Review Issues with Suggested Fix & Preserved Previous Translation */}
          {segment.pipelineReport && segment.pipelineReport.issues.length > 0 && (
            <div className="space-y-2 rounded-md border border-[#9A3412]/35 bg-[#FEF2F2]/60 p-3 dark:border-[#FDBA74]/30 dark:bg-[#291813]/60">
              {segment.pipelineReport.issues.map((issue, i) => (
                <div key={i} className="space-y-2">
                  <p className="font-semibold text-[#9A3412] dark:text-[#FDBA74]">
                    ملاحظة مراجعة ({issue.location}): {issue.reason}
                  </p>
                  <div className="rounded bg-white/80 p-2.5 dark:bg-[#121110]">
                    <span className="block font-medium text-[#1C1917] dark:text-[#EAE5DC]">
                      التصحيح المقترح:
                    </span>
                    <p className="mt-1 whitespace-pre-line font-editorial-ar text-sm text-[#1C1917] dark:text-[#F5F2EB]">
                      {issue.suggestedFix}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAcceptSuggestedFix(segment.id, issue.suggestedFix)}
                    className="rounded-md bg-[#1E3A8A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#172D6B] cursor-pointer"
                  >
                    اعتماد التصحيح المقترح (مع حفظ النسخة السابقة)
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Version History Drawer */}
      {showVersions && (
        <div className="mt-4 space-y-2 border-t border-[#E4DDD0] pt-3 text-xs dark:border-[#2E2A24]">
          <p className="font-semibold text-[#1C1917] dark:text-[#EAE5DC]">
            سجل إصدارات الترجمة المحفوظة
          </p>
          {segment.previousTranslation && (
            <div className="rounded bg-[#F7F4EE] p-2.5 dark:bg-[#141210]">
              <span className="font-medium text-[#78716C] dark:text-[#A8A29E]">
                الترجمة السابقة المحفوظة:
              </span>
              <p className="mt-1 font-editorial-ar text-sm">{segment.previousTranslation}</p>
            </div>
          )}
          {segment.versions.map((ver, idx) => (
            <div
              key={ver.versionId}
              className="flex flex-col gap-1 rounded border border-[#E4DDD0]/70 p-2.5 dark:border-[#2E2A24]"
            >
              <div className="flex items-center justify-between text-[#78716C] dark:text-[#A8A29E]">
                <span>
                  إصدار {idx + 1} · {ver.source === 'manual_edit' ? 'تعديل يدوي' : ver.source === 'suggested_fix' ? 'تصحيح معتمد' : 'محرك الترجمة'}
                  {ver.modelUsed ? ` · ${ver.modelUsed}` : ''}
                </span>
                <span>{ver.isApproved ? 'معتمد' : 'مسودة'}</span>
              </div>
              <p className="font-editorial-ar text-sm text-[#1C1917] dark:text-[#EAE5DC]">
                {ver.text}
              </p>
            </div>
          ))}
        </div>
      )}
    </article>
  );
};
