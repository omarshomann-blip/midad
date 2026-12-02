import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Compass,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { getBookChapterProgressList } from '../engine/batchQueue';
import { INCOMPLETE_EXTRACTION_WARNING } from '../engine/extractionIntegrity';
import type { BookDocument } from '../types/midad';

interface LibraryViewProps {
  books: BookDocument[];
  activeBookId: string;
  translatingBookId?: string | null;
  onContinueReading: (bookId: string) => void;
  onOpenAtlasForBook: (bookId: string) => void;
  onStartOrResumeBookTranslation?: (bookId: string, retryFailedOnly?: boolean) => void;
  onOpenImport: () => void;
  onDeleteBook?: (bookId: string) => void;
}

const COVER_PALETTES = [
  'bg-[#1E293B] text-[#F8FAFC] border-[#334155]',
  'bg-[#2C241E] text-[#F5EFE6] border-[#4A3D33]',
  'bg-[#1B3328] text-[#ECFDF5] border-[#2E5242]',
  'bg-[#382124] text-[#FDF2F2] border-[#59363B]',
];

export const LibraryView: React.FC<LibraryViewProps> = ({
  books,
  activeBookId,
  translatingBookId,
  onContinueReading,
  onOpenAtlasForBook,
  onStartOrResumeBookTranslation,
  onOpenImport,
  onDeleteBook,
}) => {
  return (
    <div className="space-y-8" data-testid="library-view">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4DDD0] pb-5 dark:border-[#2E2A24]">
        <div>
          <h1 className="font-editorial-ar text-3xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
            المكتبة الأدبية
          </h1>
          <p className="mt-1 text-sm text-[#57534E] dark:text-[#A8A29E]">
            اختر كتابًا لمتابعة القراءة من حيث توقفت، أو استورد كتابًا جديدًا بأي صيغة.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenImport}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#172D6B] cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>استيراد كتاب جديد</span>
        </button>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {books.map((book, idx) => {
          const translatableSegments = book.segments.filter(
            (s) => s.type !== 'scene_break'
          );
          const total = Math.max(1, translatableSegments.length);
          const progressPct = Math.min(
            100,
            Math.round((book.checkpointOrder / Math.max(1, book.segments.length)) * 100)
          );
          const translatedCount = translatableSegments.filter(
            (s) => s.translatedText && s.translatedText.trim().length > 0
          ).length;
          const translationPct = Math.round((translatedCount / total) * 100);

          const chaptersProgress = getBookChapterProgressList(book);
          const completedChapters = chaptersProgress.filter((c) => c.isComplete).length;
          const partialChapters = chaptersProgress.filter(
            (c) => !c.isComplete && c.translatedCount > 0
          ).length;
          const pendingChapters = chaptersProgress.filter(
            (c) => c.translatedCount === 0
          ).length;
          const failedSegmentsCount = translatableSegments.filter(
            (s) =>
              s.processingStatus === 'failed' ||
              s.translationStatus === 'failed' ||
              s.translationStatus === 'needs_retry'
          ).length;

          const isCurrent = book.id === activeBookId;
          const isTranslatingThis = translatingBookId === book.id;
          const palette = COVER_PALETTES[idx % COVER_PALETTES.length];
          const integrity = book.extractionIntegrity;
          const hasExtractionWarning = integrity?.integrityStatus === 'warning_incomplete';

          return (
            <article
              key={book.id}
              data-testid={`library-book-${book.id}`}
              className={`flex flex-col overflow-hidden rounded-lg border transition-colors ${
                isCurrent
                  ? 'border-[#1E3A8A] bg-white dark:border-[#93C5FD] dark:bg-[#181613]'
                  : 'border-[#E4DDD0] bg-white/80 dark:border-[#2E2A24] dark:bg-[#181613]'
              }`}
            >
              {/* Archival Typographic Book Cover */}
              <div
                className={`relative flex h-44 flex-col justify-between border-b p-5 ${palette}`}
              >
                <div className="flex items-center justify-between text-[11px] opacity-80">
                  <span>{book.sourceLanguage} ← العربية</span>
                  <span className="font-mono-num">{chaptersProgress.length} فصول</span>
                </div>
                <div>
                  <h2 className="font-editorial-ar text-2xl font-bold leading-snug line-clamp-2">
                    {book.title}
                  </h2>
                  {book.originalTitle && book.originalTitle !== book.title && (
                    <p className="mt-1 font-display-en text-xs italic opacity-80 truncate" dir="ltr">
                      {book.originalTitle}
                    </p>
                  )}
                </div>
                <p className="text-xs opacity-90 truncate">{book.author}</p>
              </div>

              {/* Book Progress & Honest Status */}
              <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                <div className="space-y-2.5 text-xs text-[#57534E] dark:text-[#A8A29E]">
                  <div className="flex items-center justify-between">
                    <span>تقدم القراءة</span>
                    <span className="font-mono-num font-semibold text-[#1C1917] dark:text-[#EAE5DC]">
                      {progressPct}% ({book.checkpointOrder}/{book.segments.length})
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EBE6DF] dark:bg-[#2E2A24]">
                    <div
                      className="h-full bg-[#1E3A8A] dark:bg-[#60A5FA]"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  {/* Honest Whole-Book Translation Coverage */}
                  <div className="flex items-center justify-between pt-1">
                    <span>الترجمة الكلية للكتاب</span>
                    <span className="font-mono-num font-semibold text-[#1C1917] dark:text-[#EAE5DC]">
                      {translationPct}% ({translatedCount}/{total} فقرة)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EBE6DF] dark:bg-[#2E2A24]">
                    <div
                      className="h-full bg-[#14532D] dark:bg-[#4ADE80]"
                      style={{ width: `${translationPct}%` }}
                    />
                  </div>

                  <p className="text-[11px] leading-relaxed">
                    الفصول: <span className="font-mono-num">{completedChapters}</span> جاهزة
                    {partialChapters > 0 ? ` · ${partialChapters} قيد الاستكمال` : ''}
                    {pendingChapters > 0 ? ` · ${pendingChapters} لم تبدأ بعد` : ''}
                    {failedSegmentsCount > 0 ? ` · ${failedSegmentsCount} بحاجة لإعادة محاولة` : ''}
                  </p>

                  {integrity && (
                    <div
                      className={`flex items-start gap-1.5 rounded px-2 py-1.5 text-[11px] ${
                        hasExtractionWarning
                          ? 'bg-[#FFFBEB] text-[#92400E] dark:bg-[#291E0E] dark:text-[#FCD34D]'
                          : 'bg-[#F0FDF4]/80 text-[#14532D] dark:bg-[#14261B] dark:text-[#86EFAC]'
                      }`}
                    >
                      {hasExtractionWarning ? (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <span>
                        {hasExtractionWarning
                          ? integrity.warningMessage || INCOMPLETE_EXTRACTION_WARNING
                          : `استخراج موثق بالكامل (${integrity.extractedWordCount.toLocaleString()} كلمة)`}
                      </span>
                    </div>
                  )}

                  {book.repairNotice && (
                    <p className="text-[11px] text-[#92400E] dark:text-[#FCD34D]">
                      {book.repairNotice}
                    </p>
                  )}
                </div>

                <div className="space-y-2 pt-1">
                  {onStartOrResumeBookTranslation &&
                    (translatedCount < total || failedSegmentsCount > 0) && (
                      <button
                        type="button"
                        disabled={isTranslatingThis}
                        onClick={() =>
                          onStartOrResumeBookTranslation(
                            book.id,
                            translatedCount === total && failedSegmentsCount > 0
                          )
                        }
                        className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[#1E3A8A]/40 bg-[#1E3A8A]/5 px-3 py-1.5 text-xs font-medium text-[#1E3A8A] hover:bg-[#1E3A8A]/10 disabled:opacity-50 dark:border-[#93C5FD]/30 dark:bg-[#93C5FD]/10 dark:text-[#93C5FD] cursor-pointer"
                      >
                        {isTranslatingThis ? (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {isTranslatingThis
                            ? 'جارٍ الترجمة التدريجية...'
                            : failedSegmentsCount > 0 && translatedCount >= total
                              ? `إعادة معالجة الفقرات المعلقة (${failedSegmentsCount})`
                              : translatedCount === 0
                                ? 'ترجمة الفصل الأول ثم استكمال الكتاب'
                                : 'استكمال ترجمة بقية الفصول'}
                        </span>
                      </button>
                    )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onContinueReading(book.id)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#1C1917] px-3 py-2 text-xs font-medium text-white hover:bg-[#292524] dark:bg-[#F5F2EB] dark:text-[#121110] dark:hover:bg-[#E7E5E4] cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isCurrent ? 'متابعة القراءة' : 'فتح الكتاب'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenAtlasForBook(book.id)}
                      title="فتح الأطلس الجغرافي للكتاب"
                      aria-label={`أطلس ${book.title}`}
                      className="rounded-md border border-[#D6CEBE] p-2 text-[#57534E] hover:bg-[#F3EFE7] dark:border-[#3A352D] dark:text-[#D6D3D1] cursor-pointer"
                    >
                      <Compass className="h-4 w-4" aria-hidden="true" />
                    </button>

                    {onDeleteBook && books.length > 1 && book.id !== 'book-fog-harbor-letters' && (
                      <button
                        type="button"
                        onClick={() => onDeleteBook(book.id)}
                        title="إزالة من المكتبة"
                        aria-label={`حذف ${book.title}`}
                        className="rounded-md border border-[#D6CEBE] p-2 text-[#9A3412] hover:bg-[#FEF2F2] dark:border-[#3A352D] dark:text-[#FCA5A5] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
