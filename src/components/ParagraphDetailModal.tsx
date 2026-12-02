import React, { useEffect, useState } from 'react';
import {
  BookmarkCheck,
  Edit3,
  Lock,
  MapPin,
  RefreshCw,
  User,
  X,
} from 'lucide-react';
import {
  CERTIFICATION_LABELS,
  SEGMENT_TYPE_LABELS,
  WORKFLOW_STATUS_LABELS,
  type CharacterProfile,
  type PlaceRecord,
  type Segment,
} from '../types/midad';

interface ParagraphDetailModalProps {
  segment: Segment | null;
  isAtCheckpoint: boolean;
  characters: CharacterProfile[];
  places: PlaceRecord[];
  onClose: () => void;
  onSetCheckpoint: (order: number) => void;
  onInspectCharacter: (id: string) => void;
  onInspectPlace: (id: string) => void;
  onSaveManualEdit: (segmentId: string, newText: string, lock: boolean) => void;
  onAcceptSuggestedFix: (segmentId: string, suggestedFix: string) => void;
  onReprocessSingle: (segmentId: string) => void;
  isProcessingThis: boolean;
}

export const ParagraphDetailModal: React.FC<ParagraphDetailModalProps> = ({
  segment,
  isAtCheckpoint,
  characters,
  places,
  onClose,
  onSetCheckpoint,
  onInspectCharacter,
  onInspectPlace,
  onSaveManualEdit,
  onAcceptSuggestedFix,
  onReprocessSingle,
  isProcessingThis,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [lockOnSave, setLockOnSave] = useState(true);

  useEffect(() => {
    if (segment) {
      setDraftText(segment.translatedText);
      setIsEditing(false);
    }
  }, [segment?.id]);

  if (!segment) return null;

  const linkedChars = characters.filter((c) =>
    segment.linkedCharacterIds.includes(c.id)
  );
  const linkedPlace = places.find((p) => p.id === segment.placeId);

  const statusText = segment.workflowStatus
    ? WORKFLOW_STATUS_LABELS[segment.workflowStatus]
    : CERTIFICATION_LABELS[segment.certification];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="تفاصيل الفقرة والأصل والمراجعة"
      data-testid="paragraph-detail-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-lg border border-[#D6CEBE] bg-[#FBF9F5] p-6 shadow-2xl dark:border-[#3A352D] dark:bg-[#141210]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4DDD0] pb-4 dark:border-[#2E2A24]">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C] dark:text-[#A8A29E]">
              <span>{segment.chapterTitle}</span>
              <span>·</span>
              <span>{SEGMENT_TYPE_LABELS[segment.type]}</span>
              <span>·</span>
              <span className="font-medium text-[#1E3A8A] dark:text-[#93C5FD]">
                {statusText}
              </span>
              {segment.isManuallyApproved && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 text-[#14532D] dark:text-[#86EFAC]">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    تعديل يدوي محمي
                  </span>
                </>
              )}
            </div>
            <h2 className="font-editorial-ar text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
              معاينة النص الأصلي وتدقيق الترجمة
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSetCheckpoint(segment.order)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                isAtCheckpoint
                  ? 'border-[#854D0E] bg-[#FEF3C7]/60 text-[#854D0E] dark:border-[#FBBF24]/40 dark:bg-[#292012] dark:text-[#FBBF24]'
                  : 'border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#F3EFE7] dark:border-[#3A352D] dark:bg-[#181613] dark:text-[#EAE5DC]'
              }`}
            >
              <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isAtCheckpoint ? 'نقطة القراءة الحالية' : 'تثبيت موضع القراءة هنا'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق النافذة"
              className="rounded-md p-1.5 text-[#57534E] hover:bg-[#EBE6DF] dark:text-[#A8A29E] cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Bilingual Comparison */}
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div className="rounded-md border border-[#E4DDD0] bg-white p-4 dark:border-[#2E2A24] dark:bg-[#181613]">
            <div className="mb-2 flex items-center justify-between text-xs text-[#78716C] dark:text-[#A8A29E]">
              <span>الترجمة العربية</span>
              <button
                type="button"
                onClick={() => {
                  setDraftText(segment.translatedText);
                  setIsEditing((v) => !v);
                }}
                className="inline-flex items-center gap-1 text-[#1E3A8A] hover:underline dark:text-[#93C5FD] cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isEditing ? 'إلغاء التعديل' : 'تعديل يدوي'}</span>
              </button>
            </div>

            {isEditing ? (
              <div className="space-y-3">
                <textarea
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  rows={5}
                  className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] p-2.5 text-sm leading-relaxed dark:border-[#3A352D] dark:bg-[#121110]"
                />
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lockOnSave}
                    onChange={(e) => setLockOnSave(e.target.checked)}
                  />
                  <span>حماية التعديل اليدوي عند إعادة الترجمة</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    onSaveManualEdit(segment.id, draftText, lockOnSave);
                    setIsEditing(false);
                  }}
                  className="rounded bg-[#14532D] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#166534] cursor-pointer"
                >
                  حفظ واعتماد
                </button>
              </div>
            ) : (
              <p className="whitespace-pre-line font-editorial-ar text-lg leading-relaxed text-[#1C1917] dark:text-[#F5F2EB]">
                {segment.translatedText || 'لم تُترجم هذه الفقرة بعد.'}
              </p>
            )}
          </div>

          <div
            dir="ltr"
            className="rounded-md border border-[#E4DDD0] bg-[#F7F4EE] p-4 text-left dark:border-[#2E2A24] dark:bg-[#181613]"
          >
            <p className="mb-2 text-xs text-[#78716C] dark:text-[#A8A29E]">
              Original Source Text (Intact)
            </p>
            <p className="whitespace-pre-line font-editorial-en text-sm leading-relaxed text-[#292524] dark:text-[#D6D3D1]">
              {segment.originalText}
            </p>
          </div>
        </div>

        {/* Grounded Attribution & Entities */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4DDD0] pt-4 text-xs dark:border-[#2E2A24]">
          <div className="flex flex-wrap items-center gap-2">
            {segment.speaker && (
              <span className="text-[#57534E] dark:text-[#A8A29E]">
                المتحدث: <strong className="text-[#1C1917] dark:text-[#F5F2EB]">{segment.speaker.speakerName}</strong>
                {segment.speaker.evidenceQuote ? ` (${segment.speaker.evidenceQuote})` : ''}
              </span>
            )}
            {linkedChars.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  onClose();
                  onInspectCharacter(ch.id);
                }}
                className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-white px-2.5 py-1 text-xs font-medium hover:border-[#1E3A8A] dark:border-[#3A352D] dark:bg-[#181613] cursor-pointer"
              >
                <User className="h-3 w-3" aria-hidden="true" />
                <span>{ch.name}</span>
              </button>
            ))}
            {linkedPlace && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onInspectPlace(linkedPlace.id);
                }}
                className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-white px-2.5 py-1 text-xs font-medium hover:border-[#854D0E] dark:border-[#3A352D] dark:bg-[#181613] cursor-pointer"
              >
                <MapPin className="h-3 w-3" aria-hidden="true" />
                <span>{linkedPlace.name}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={isProcessingThis}
            onClick={() => onReprocessSingle(segment.id)}
            className="inline-flex items-center gap-1.5 rounded bg-[#1E3A8A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#172D6B] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isProcessingThis ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isProcessingThis ? 'جارٍ الترجمة والمراجعة...' : 'إعادة الترجمة والمراجعة عبر Gemini'}</span>
          </button>
        </div>

        {/* Review Notes, Issues & History */}
        {segment.pipelineReport && (
          <div className="mt-5 space-y-4 border-t border-[#E4DDD0] pt-4 text-xs dark:border-[#2E2A24]">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded bg-[#F7F4EE] p-3 space-y-1 dark:bg-[#181613]">
                <p className="font-semibold">التحليل السياقي</p>
                <p>المعنى المقصود: {segment.pipelineReport.stageA_Analysis.intendedMeaning}</p>
                <p>النبرة: {segment.pipelineReport.stageA_Analysis.literaryTone}</p>
                <p>حالة المتحدث: {segment.pipelineReport.stageA_Analysis.speakerMood}</p>
              </div>
              <div className="rounded bg-[#F7F4EE] p-3 space-y-1 dark:bg-[#181613]">
                <p className="font-semibold">تقرير المراجع الأدبي المستقل</p>
                <ul className="list-disc pr-4 space-y-1">
                  {segment.pipelineReport.stageC_LiteraryReviewNotes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                  {segment.pipelineReport.stageD_FidelityAuditFindings.map((n, i) => (
                    <li key={`f-${i}`}>{n}</li>
                  ))}
                </ul>
                <p className="text-[11px] text-[#78716C] pt-1">
                  النموذج: {segment.pipelineReport.modelUsed}
                </p>
              </div>
            </div>

            {segment.pipelineReport.issues.length > 0 && (
              <div className="space-y-2 rounded border border-[#9A3412]/40 bg-[#FEF2F2] p-3 dark:border-[#FDBA74]/30 dark:bg-[#291813]">
                {segment.pipelineReport.issues.map((iss, idx) => (
                  <div key={idx} className="space-y-1.5">
                    <p className="font-semibold text-[#9A3412] dark:text-[#FDBA74]">
                      ملاحظة مراجعة ({iss.location}): {iss.reason}
                    </p>
                    {iss.suggestedFix && (
                      <>
                        <p className="rounded bg-white/80 p-2 font-editorial-ar text-sm dark:bg-[#121110]">
                          {iss.suggestedFix}
                        </p>
                        <button
                          type="button"
                          onClick={() => onAcceptSuggestedFix(segment.id, iss.suggestedFix)}
                          className="rounded bg-[#1E3A8A] px-3 py-1 text-xs font-medium text-white hover:bg-[#172D6B] cursor-pointer"
                        >
                          اعتماد التصحيح المقترح
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {segment.versions.length > 0 && (
          <div className="mt-4 border-t border-[#E4DDD0] pt-4 text-xs dark:border-[#2E2A24]">
            <p className="font-semibold mb-2">سجل الإصدارات المحفوظة ({segment.versions.length})</p>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {segment.versions.map((ver, i) => (
                <div key={ver.versionId} className="rounded border border-[#E4DDD0] p-2 dark:border-[#2E2A24]">
                  <span className="text-[#78716C] dark:text-[#A8A29E]">
                    إصدار {i + 1} · {ver.source === 'manual_edit' ? 'تعديل يدوي' : ver.source === 'suggested_fix' ? 'تصحيح معتمد' : 'محرك الترجمة'}
                  </span>
                  <p className="mt-1 font-editorial-ar text-sm">{ver.text}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
