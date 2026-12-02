import React, { useMemo, useRef } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Pause,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { INCOMPLETE_EXTRACTION_WARNING } from '../engine/extractionIntegrity';
import type { FilteredBookKnowledge, FilteredCharacterView } from '../engine/spoilerGuard';
import { isSegmentReadyAndComplete } from '../engine/translationGuards';
import type {
  BookDocument,
  PlaceRecord,
  ReaderPreferences,
  Segment,
} from '../types/midad';

interface BookReaderViewProps {
  book: BookDocument;
  knowledge: FilteredBookKnowledge;
  currentChapterIndex: number;
  onSelectChapter: (chapterIndex: number) => void;
  preferences: ReaderPreferences;
  highlightedSegmentId: string | null;
  onOpenSettings: () => void;
  onOpenAssistant: () => void;
  onInspectCharacter: (id: string) => void;
  onInspectPlace: (id: string) => void;
  onOpenParagraphDetail: (segment: Segment) => void;
  onProcessChapterPending: (chapterSegments: Segment[]) => void;
  onStartBookBackgroundQueue?: () => void;
  onPauseBackgroundQueue?: () => void;
  onRetryFailedSegments?: () => void;
  queueProgressLabel?: string | null;
  isBatchProcessing: boolean;
  batchError: string | null;
}

interface EntityMatchTarget {
  label: string;
  kind: 'character' | 'place';
  id: string;
}

export const BookReaderView: React.FC<BookReaderViewProps> = ({
  book,
  knowledge,
  currentChapterIndex,
  onSelectChapter,
  preferences,
  highlightedSegmentId,
  onOpenSettings,
  onOpenAssistant,
  onInspectCharacter,
  onInspectPlace,
  onOpenParagraphDetail,
  onProcessChapterPending,
  onStartBookBackgroundQueue,
  onPauseBackgroundQueue,
  onRetryFailedSegments,
  queueProgressLabel,
  isBatchProcessing,
  batchError,
}) => {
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

  const chapters = useMemo(() => {
    const map = new Map<number, { index: number; title: string; count: number }>();
    for (const seg of knowledge.segments) {
      const existing = map.get(seg.chapterIndex);
      if (!existing) {
        map.set(seg.chapterIndex, {
          index: seg.chapterIndex,
          title: seg.chapterTitle,
          count: 1,
        });
      } else {
        existing.count += 1;
      }
    }
    return Array.from(map.values()).sort((a, b) => a.index - b.index);
  }, [knowledge.segments]);

  const activeChapterPos = Math.max(
    0,
    chapters.findIndex((c) => c.index === currentChapterIndex)
  );
  const activeChapter = chapters[activeChapterPos] ?? chapters[0];

  const chapterSegments = useMemo(() => {
    if (!activeChapter) return knowledge.segments;
    return knowledge.segments.filter((s) => s.chapterIndex === activeChapter.index);
  }, [knowledge.segments, activeChapter]);

  const pendingInChapter = useMemo(
    () => chapterSegments.filter((s) => !isSegmentReadyAndComplete(s)),
    [chapterSegments]
  );

  const totalPendingInBook = useMemo(
    () => book.segments.filter((s) => !isSegmentReadyAndComplete(s)).length,
    [book.segments]
  );

  const failedInBook = useMemo(
    () =>
      book.segments.filter(
        (s) =>
          s.type !== 'scene_break' &&
          (s.processingStatus === 'failed' ||
            s.translationStatus === 'failed' ||
            s.translationStatus === 'needs_retry')
      ).length,
    [book.segments]
  );

  // Checkpoint-bounded entity targets for interactive inline mentions (click or 450ms long-press)
  const entityTargets = useMemo<EntityMatchTarget[]>(() => {
    const list: EntityMatchTarget[] = [];
    for (const ch of knowledge.characters as FilteredCharacterView[]) {
      if (ch.name) list.push({ label: ch.name, kind: 'character', id: ch.id });
      if (ch.originalName && ch.originalName !== ch.name) {
        list.push({ label: ch.originalName, kind: 'character', id: ch.id });
      }
    }
    for (const pl of knowledge.places as PlaceRecord[]) {
      if (pl.name) list.push({ label: pl.name, kind: 'place', id: pl.id });
      if (pl.originalName && pl.originalName !== pl.name) {
        list.push({ label: pl.originalName, kind: 'place', id: pl.id });
      }
    }
    return list
      .filter((t) => t.label.trim().length >= 3)
      .sort((a, b) => b.label.length - a.label.length);
  }, [knowledge.characters, knowledge.places]);

  const renderInteractiveText = (text: string): React.ReactNode => {
    if (!text || entityTargets.length === 0) return text;

    const escaped = entityTargets.map((t) =>
      t.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    );
    const regex = new RegExp(`(${escaped.join('|')})`, 'g');
    const parts = text.split(regex);

    return parts.map((part, idx) => {
      const target = entityTargets.find((t) => t.label === part);
      if (!target) return <React.Fragment key={idx}>{part}</React.Fragment>;

      const trigger = () => {
        if (target.kind === 'character') onInspectCharacter(target.id);
        else onInspectPlace(target.id);
      };

      return (
        <button
          key={idx}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            trigger();
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
            startLongPress(trigger);
          }}
          onPointerUp={cancelLongPress}
          onPointerLeave={cancelLongPress}
          title={
            target.kind === 'character'
              ? `انقر أو اضغط مطولًا لملف ${target.label}`
              : `انقر أو اضغط مطولًا لتفاصيل ${target.label}`
          }
          className="inline underline decoration-dotted decoration-current/35 underline-offset-4 hover:text-[#1E3A8A] hover:decoration-[#1E3A8A] dark:hover:text-[#93C5FD] cursor-pointer"
        >
          {part}
        </button>
      );
    });
  };

  const paperStyles: Record<ReaderPreferences['paperTheme'], string> = {
    alabaster: 'bg-[#FFFFFF] text-[#1C1917] border-[#E4DDD0]',
    warm: 'bg-[#F6EEDC] text-[#292117] border-[#DDD0B6]',
    sage: 'bg-[#EEF3EC] text-[#1C261D] border-[#C8D5C3]',
    night: 'bg-[#171512] text-[#E6E0D6] border-[#2E2A24]',
  };

  const widthClass: Record<ReaderPreferences['pageWidth'], string> = {
    narrow: 'max-w-xl',
    medium: preferences.displayMode === 'bilingual' ? 'max-w-5xl' : 'max-w-3xl',
    wide: 'max-w-5xl',
  };

  const progressPct = Math.round(
    (book.checkpointOrder / Math.max(1, book.segments.length)) * 100
  );

  const renderProseParagraph = (seg: Segment, isPrimaryArabic: boolean) => {
    const rawDisplay = isPrimaryArabic
      ? seg.translatedText || seg.originalText
      : seg.originalText;
    const dir = isPrimaryArabic && seg.translatedText ? 'rtl' : 'ltr';
    const fontClass =
      isPrimaryArabic && seg.translatedText
        ? 'font-editorial-ar'
        : 'font-editorial-en';

    const speakerName = seg.speaker?.speakerName;
    const showGentleCue =
      preferences.showGentleSpeakerCue &&
      seg.type === 'direct_dialogue' &&
      speakerName &&
      speakerName !== 'الراوي' &&
      !speakerName.includes('لم يُكشف بعد');

    if (seg.type === 'scene_break') {
      return (
        <div
          aria-label="فاصل مشهد"
          className="my-6 flex items-center justify-center gap-4 text-xs tracking-[0.4em] opacity-45 select-none"
        >
          <span>*</span>
          <span>*</span>
          <span>*</span>
        </div>
      );
    }

    if (seg.type === 'heading') {
      return (
        <h2
          dir={dir}
          className={`mt-8 mb-3 text-center font-bold ${fontClass}`}
          style={{
            fontSize: `${preferences.fontSize + 4}px`,
            lineHeight: 1.45,
          }}
        >
          {renderInteractiveText(rawDisplay)}
        </h2>
      );
    }

    if (seg.type === 'footnote') {
      return (
        <aside
          dir={dir}
          className={`my-3 border-r-2 border-current/25 pr-3 text-xs opacity-80 ${fontClass}`}
          style={{
            fontSize: `${Math.max(13, preferences.fontSize - 5)}px`,
            lineHeight: 1.65,
          }}
        >
          {renderInteractiveText(rawDisplay)}
        </aside>
      );
    }

    if (seg.type === 'poetry' || seg.type === 'song') {
      return (
        <div
          dir={dir}
          className={`my-7 border-y border-current/15 py-5 text-center ${fontClass}`}
        >
          <p
            className="whitespace-pre-line"
            style={{
              fontSize: `${preferences.fontSize}px`,
              lineHeight: preferences.lineHeight + 0.15,
            }}
          >
            {renderInteractiveText(rawDisplay)}
          </p>
        </div>
      );
    }

    if (seg.type === 'letter') {
      return (
        <div
          dir={dir}
          className={`my-7 rounded-md border border-current/15 bg-black/[0.025] px-6 py-5 dark:bg-white/[0.03] ${fontClass}`}
        >
          <p
            className="whitespace-pre-line"
            style={{
              fontSize: `${preferences.fontSize - 1}px`,
              lineHeight: preferences.lineHeight,
            }}
          >
            {renderInteractiveText(rawDisplay)}
          </p>
        </div>
      );
    }

    if (seg.type === 'quote') {
      return (
        <blockquote
          dir={dir}
          className={`my-6 border-y border-current/15 py-4 italic ${fontClass}`}
          style={{
            fontSize: `${preferences.fontSize}px`,
            lineHeight: preferences.lineHeight,
          }}
        >
          {renderInteractiveText(rawDisplay.replace(/^>\s*/, ''))}
        </blockquote>
      );
    }

    return (
      <div dir={dir} className={fontClass}>
        {seg.type === 'flashback' && (
          <div className="my-5 flex items-center justify-center gap-3 text-xs opacity-60">
            <span className="h-px w-10 bg-current/25" />
            <span>استرجاع زمني</span>
            <span className="h-px w-10 bg-current/25" />
          </div>
        )}
        <p
          className={`${seg.type === 'internal_thought' ? 'italic opacity-85' : ''} ${
            dir === 'rtl' ? 'text-justify' : 'text-left'
          }`}
          style={{
            fontSize: `${preferences.fontSize}px`,
            lineHeight: preferences.lineHeight,
          }}
        >
          {showGentleCue && (
            <span className="ml-2 text-[0.78em] font-semibold opacity-65">
              {speakerName}:
            </span>
          )}
          {renderInteractiveText(rawDisplay)}
        </p>
      </div>
    );
  };

  return (
    <div className="space-y-5" data-testid="book-reader-view">
      {/* Quiet Book Utility Header */}
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#57534E] dark:text-[#A8A29E]">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#1C1917] dark:text-[#EAE5DC]">
            <BookOpen className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
            <span>{book.title}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>{book.author}</span>
          <span aria-hidden="true">·</span>
          <label htmlFor="chapter-selector" className="sr-only">
            اختيار الفصل
          </label>
          <select
            id="chapter-selector"
            value={activeChapter?.index ?? 1}
            onChange={(e) => onSelectChapter(Number(e.target.value))}
            className="rounded border border-[#D6CEBE] bg-white/80 px-2.5 py-1 text-xs font-medium text-[#1C1917] dark:border-[#3A352D] dark:bg-[#181613] dark:text-[#F5F2EB]"
          >
            {chapters.map((ch) => (
              <option key={ch.index} value={ch.index}>
                {ch.title} ({ch.count} فقرة)
              </option>
            ))}
          </select>
          <span className="font-mono-num">التقدم {progressPct}%</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isBatchProcessing && onPauseBackgroundQueue && (
            <button
              type="button"
              onClick={onPauseBackgroundQueue}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#9A3412]/40 bg-white/90 px-3 py-1.5 text-xs font-medium text-[#9A3412] hover:bg-[#FEF2F2] dark:border-[#FCA5A5]/30 dark:bg-[#181613] dark:text-[#FCA5A5] cursor-pointer"
            >
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              <span>إيقاف مؤقت</span>
            </button>
          )}

          {!isBatchProcessing && failedInBook > 0 && onRetryFailedSegments && (
            <button
              type="button"
              onClick={onRetryFailedSegments}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#9A3412]/40 bg-[#FEF2F2] px-3 py-1.5 text-xs font-medium text-[#9A3412] hover:bg-[#FEE2E2] dark:border-[#FCA5A5]/30 dark:bg-[#291813] dark:text-[#FCA5A5] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>إعادة المتعثر ({failedInBook})</span>
            </button>
          )}

          {!isBatchProcessing && pendingInChapter.length > 0 && (
            <button
              type="button"
              onClick={() => onProcessChapterPending(pendingInChapter)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#1E3A8A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#172D6B] cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{`ترجمة ومراجعة الفصل (${pendingInChapter.length})`}</span>
            </button>
          )}

          {!isBatchProcessing &&
            totalPendingInBook > pendingInChapter.length &&
            onStartBookBackgroundQueue && (
              <button
                type="button"
                onClick={onStartBookBackgroundQueue}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#1E3A8A]/40 bg-white/90 px-3 py-1.5 text-xs font-medium text-[#1E3A8A] hover:bg-[#F3EFE7] dark:border-[#93C5FD]/30 dark:bg-[#181613] dark:text-[#93C5FD] cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ترجمة الكتاب تدريجيًا ({totalPendingInBook})</span>
              </button>
            )}

          {isBatchProcessing && (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#1E3A8A]/10 px-3 py-1.5 text-xs font-medium text-[#1E3A8A] dark:bg-[#93C5FD]/15 dark:text-[#93C5FD]">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>جارٍ المعالجة...</span>
            </span>
          )}

          <button
            type="button"
            onClick={onOpenAssistant}
            data-testid="open-assistant-btn"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white/90 px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7] dark:border-[#3A352D] dark:bg-[#181613] dark:text-[#EAE5DC] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
            <span>المساعد الأدبي</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            data-testid="open-reading-settings-btn"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white/90 px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7] dark:border-[#3A352D] dark:bg-[#181613] dark:text-[#EAE5DC] cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>إعدادات القراءة</span>
          </button>
        </div>
      </div>

      {/* Thin Reading Progress Bar */}
      <div className="mx-auto max-w-5xl space-y-2">
        <div className="h-1 w-full overflow-hidden rounded-full bg-[#E4DDD0] dark:bg-[#2E2A24]">
          <div
            className="h-full bg-[#1E3A8A] transition-all duration-300 dark:bg-[#60A5FA]"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        {queueProgressLabel && (
          <p className="text-xs text-[#1E3A8A] dark:text-[#93C5FD]">
            {queueProgressLabel}
          </p>
        )}
      </div>

      {(book.extractionIntegrity?.integrityStatus === 'warning_incomplete' ||
        book.repairNotice) && (
        <div
          data-testid="reader-integrity-warning"
          className="mx-auto max-w-3xl rounded-md border border-[#B45309]/40 bg-[#FFFBEB] p-3 text-xs text-[#92400E] dark:border-[#F59E0B]/30 dark:bg-[#291E0E] dark:text-[#FCD34D]"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              {book.extractionIntegrity?.integrityStatus === 'warning_incomplete' && (
                <p className="font-semibold">
                  {book.extractionIntegrity.warningMessage || INCOMPLETE_EXTRACTION_WARNING}
                </p>
              )}
              {book.repairNotice && <p>{book.repairNotice}</p>}
            </div>
          </div>
        </div>
      )}

      {batchError && (
        <div className="mx-auto max-w-3xl rounded-md border border-[#9A3412]/40 bg-[#FEF2F2] p-3 text-xs text-[#9A3412] dark:border-[#FDBA74]/30 dark:bg-[#291813] dark:text-[#FDBA74]">
          {batchError}
        </div>
      )}

      {/* Primary Book Page Canvas */}
      <article
        className={`mx-auto ${widthClass[preferences.pageWidth]} rounded-lg border px-6 py-10 shadow-sm sm:px-14 sm:py-14 transition-colors ${
          paperStyles[preferences.paperTheme]
        }`}
      >
        {/* Chapter Title Header */}
        <header className="mb-10 border-b border-current/15 pb-6 text-center">
          <p className="text-xs opacity-60">{book.title}</p>
          <h1 className="mt-2 font-editorial-ar text-3xl sm:text-4xl font-bold leading-snug">
            {activeChapter?.title ?? book.title}
          </h1>
        </header>

        {/* Continuous Literary Prose Flow (NO paragraph cards, NO #01 numbers, NO permanent status boxes) */}
        <div className="space-y-5">
          {chapterSegments.map((seg) => {
            const isAtCheckpoint = seg.order === book.checkpointOrder;
            const isHighlighted = highlightedSegmentId === seg.id;

            return (
              <div
                key={seg.id}
                id={`segment-${seg.id}`}
                data-testid={`reader-paragraph-${seg.order}`}
                onDoubleClick={() => onOpenParagraphDetail(seg)}
                className={`group relative rounded-md px-2 py-1 -mx-2 transition-colors ${
                  isHighlighted
                    ? 'bg-[#1E3A8A]/10 ring-1 ring-[#1E3A8A]/40'
                    : isAtCheckpoint
                      ? 'bg-[#854D0E]/[0.06] dark:bg-[#FBBF24]/[0.06]'
                      : ''
                }`}
              >
                {/* Quiet hover/checkpoint action on the outer margin */}
                <button
                  type="button"
                  onClick={() => onOpenParagraphDetail(seg)}
                  title="معاينة النص الأصلي وتفاصيل الفقرة أو تثبيت موضع القراءة"
                  aria-label={`خيارات الفقرة ${seg.paragraphIndex}`}
                  className={`absolute -right-7 top-1.5 hidden sm:inline-flex h-6 w-6 items-center justify-center rounded text-xs transition-opacity cursor-pointer ${
                    isAtCheckpoint
                      ? 'text-[#854D0E] opacity-100 dark:text-[#FBBF24]'
                      : 'opacity-0 group-hover:opacity-70 hover:!opacity-100'
                  }`}
                >
                  {isAtCheckpoint ? (
                    <Bookmark className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  ) : (
                    <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>

                {preferences.displayMode === 'bilingual' ? (
                  <div className="grid gap-6 border-b border-current/10 pb-5 md:grid-cols-2">
                    <div>{renderProseParagraph(seg, true)}</div>
                    <div className="border-t border-current/10 pt-4 md:border-t-0 md:border-r md:border-current/15 md:pr-6 md:pt-0">
                      {renderProseParagraph(seg, false)}
                    </div>
                  </div>
                ) : preferences.displayMode === 'original' ? (
                  renderProseParagraph(seg, false)
                ) : (
                  renderProseParagraph(seg, true)
                )}

                {isAtCheckpoint && (
                  <div className="mt-2 flex items-center justify-between text-[11px] opacity-65">
                    <span>علامة توقف القراءة الحالية (ما بعد هذا الموضع محمي من الحرق)</span>
                    <button
                      type="button"
                      onClick={() => onOpenParagraphDetail(seg)}
                      className="underline cursor-pointer"
                    >
                      الأصل والتدقيق
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Chapter Footer Pagination */}
        <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-current/15 pt-6 text-xs">
          <button
            type="button"
            disabled={activeChapterPos <= 0}
            onClick={() =>
              activeChapterPos > 0 &&
              onSelectChapter(chapters[activeChapterPos - 1].index)
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-current/20 px-4 py-2 font-medium disabled:opacity-35 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
            <span>الفصل السابق</span>
          </button>

          <span className="font-mono-num opacity-70">
            الفصل {activeChapterPos + 1} من {chapters.length}
          </span>

          <button
            type="button"
            disabled={activeChapterPos >= chapters.length - 1}
            onClick={() =>
              activeChapterPos < chapters.length - 1 &&
              onSelectChapter(chapters[activeChapterPos + 1].index)
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-current/20 px-4 py-2 font-medium disabled:opacity-35 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] cursor-pointer"
          >
            <span>الفصل التالي</span>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
        </footer>
      </article>
    </div>
  );
};
