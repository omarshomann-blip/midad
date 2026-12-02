import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookMemoryView } from './components/BookMemoryView';
import { BookReaderView } from './components/BookReaderView';
import { EngineAndTestsLabView } from './components/EngineAndTestsLabView';
import {
  EntityInspectorDrawer,
  type InspectedEntity,
} from './components/EntityInspectorDrawer';
import { GeographicalAtlasView } from './components/GeographicalAtlasView';
import { ImportBookModal } from './components/ImportBookModal';
import { LibraryView } from './components/LibraryView';
import { LiteraryAssistantDrawer } from './components/LiteraryAssistantDrawer';
import { ParagraphDetailModal } from './components/ParagraphDetailModal';
import { ReadingSettingsPanel } from './components/ReadingSettingsPanel';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import { FLAGSHIP_BOOK } from './data/flagshipBook';
import {
  applyServerBatchResponseToBook,
  buildBatchRequestPayload,
  ensureBookBatchPlan,
  type ServerProcessedBatchResponse,
} from './engine/batchQueue';
import {
  loadActiveBookIdSync,
  loadBooksFromStorage,
  loadDarkModeSync,
  loadReaderPrefsSync,
  loadSavedBooksSync,
  saveActiveBookIdSync,
  saveBooksToStorage,
  saveDarkModeSync,
  saveReaderPrefsSync,
} from './engine/bookStorage';
import { filterBookAtCheckpoint } from './engine/spoilerGuard';
import {
  acceptSuggestedFixOnSegment,
  applyManualEdit,
  inspectAndRepairBookDocument,
  isSegmentReadyAndComplete,
  prepareIncrementalBatches,
} from './engine/translationGuards';
import type {
  BookDocument,
  GlossaryTerm,
  ReaderPreferences,
  Segment,
  TranslationStyle,
} from './types/midad';

export default function App() {
  const [books, setBooks] = useState<BookDocument[]>(() =>
    loadSavedBooksSync().map((b) => inspectAndRepairBookDocument(b))
  );
  const [activeBookId, setActiveBookId] = useState<string>(() =>
    loadActiveBookIdSync(loadSavedBooksSync())
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('atlas');
  const [darkMode, setDarkMode] = useState<boolean>(loadDarkModeSync);
  const [readerPrefs, setReaderPrefs] = useState<ReaderPreferences>(loadReaderPrefsSync);

  const [inspectedEntity, setInspectedEntity] = useState<InspectedEntity>(null);
  const [detailSegmentId, setDetailSegmentId] = useState<string | null>(null);
  const [highlightedSegmentId, setHighlightedSegmentId] = useState<string | null>(null);
  const [selectedAtlasPlaceId, setSelectedAtlasPlaceId] = useState<string | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);

  const [allowPaidModels, setAllowPaidModels] = useState(false);
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  const [translatingBookId, setTranslatingBookId] = useState<string | null>(null);
  const [queueProgressLabel, setQueueProgressLabel] = useState<string | null>(null);
  const [processingSegmentId, setProcessingSegmentId] = useState<string | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);

  const savedReaderScrollY = useRef<number>(0);
  const booksRef = useRef<BookDocument[]>(books);
  booksRef.current = books;
  const allowPaidRef = useRef<boolean>(allowPaidModels);
  allowPaidRef.current = allowPaidModels;
  const queueAbortRef = useRef<AbortController | null>(null);
  const storageReadyRef = useRef(false);

  // Hydrate full lossless BookDocuments from IndexedDB on initial mount
  useEffect(() => {
    let active = true;
    loadBooksFromStorage().then((loaded) => {
      if (!active) return;
      const repaired = loaded.map((b) => inspectAndRepairBookDocument(b));
      setBooks(repaired);
      storageReadyRef.current = true;
    });
    return () => {
      active = false;
    };
  }, []);

  const activeBook = useMemo(
    () => books.find((b) => b.id === activeBookId) ?? books[0] ?? FLAGSHIP_BOOK,
    [books, activeBookId]
  );

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    saveDarkModeSync(darkMode);
  }, [darkMode]);

  // Progressive persistence to IndexedDB whenever books change
  useEffect(() => {
    if (!storageReadyRef.current && books.length <= 1) return;
    void saveBooksToStorage(books);
  }, [books]);

  useEffect(() => {
    saveActiveBookIdSync(activeBook.id);
  }, [activeBook.id]);

  useEffect(() => {
    saveReaderPrefsSync(readerPrefs);
  }, [readerPrefs]);

  const knowledge = useMemo(
    () => filterBookAtCheckpoint(activeBook),
    [activeBook]
  );

  const activeChapterIndex = useMemo(() => {
    if (activeBook.currentChapterIndex !== undefined) {
      const exists = activeBook.segments.some(
        (s) => s.chapterIndex === activeBook.currentChapterIndex
      );
      if (exists) return activeBook.currentChapterIndex;
    }
    const checkpointSeg = activeBook.segments.find(
      (s) => s.order === activeBook.checkpointOrder
    );
    return checkpointSeg?.chapterIndex ?? activeBook.segments[0]?.chapterIndex ?? 1;
  }, [activeBook]);

  const activeChapterTitle = useMemo(() => {
    return (
      activeBook.segments.find((s) => s.chapterIndex === activeChapterIndex)
        ?.chapterTitle ?? activeBook.title
    );
  }, [activeBook, activeChapterIndex]);

  const detailSegment = useMemo(
    () =>
      detailSegmentId
        ? knowledge.segments.find((s) => s.id === detailSegmentId) ?? null
        : null,
    [detailSegmentId, knowledge.segments]
  );

  const updateBookById = useCallback(
    (targetBookId: string, updater: (prev: BookDocument) => BookDocument) => {
      setBooks((prev) => {
        const next = prev.map((b) => (b.id === targetBookId ? updater(b) : b));
        booksRef.current = next;
        void saveBooksToStorage(next);
        return next;
      });
    },
    []
  );

  const updateActiveBook = (updater: (prev: BookDocument) => BookDocument) => {
    updateBookById(activeBook.id, updater);
  };

  const handleSelectTab = (tab: WorkspaceTab) => {
    if (activeTab === 'reader' && tab !== 'reader') {
      savedReaderScrollY.current = window.scrollY;
    }
    setActiveTab(tab);
    if (tab === 'reader') {
      window.setTimeout(() => {
        window.scrollTo({ top: savedReaderScrollY.current, behavior: 'auto' });
      }, 30);
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleJumpToSegment = (segmentId: string) => {
    const targetSeg = activeBook.segments.find((s) => s.id === segmentId);
    setInspectedEntity(null);
    if (targetSeg) {
      updateActiveBook((b) => ({
        ...b,
        currentChapterIndex: targetSeg.chapterIndex,
      }));
    }
    setActiveTab('reader');
    setHighlightedSegmentId(segmentId);
    window.setTimeout(() => {
      const el = document.getElementById(`segment-${segmentId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
  };

  const handleSelectChapter = (chapterIndex: number) => {
    updateActiveBook((b) => ({ ...b, currentChapterIndex: chapterIndex }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSetCheckpoint = (order: number) => {
    const clamped = Math.max(1, Math.min(order, activeBook.segments.length));
    updateActiveBook((b) => ({ ...b, checkpointOrder: clamped }));
  };

  const handleStyleChange = (style: TranslationStyle) => {
    updateActiveBook((b) => ({
      ...b,
      styleSettings: { ...b.styleSettings, style },
    }));
  };

  const handleToggleColloquial = (allowColloquial: boolean) => {
    updateActiveBook((b) => ({
      ...b,
      styleSettings: { ...b.styleSettings, allowColloquial },
    }));
  };

  const handleSaveManualEdit = (segmentId: string, newText: string, lock: boolean) => {
    updateActiveBook((b) => ({
      ...b,
      segments: b.segments.map((s) =>
        s.id === segmentId ? applyManualEdit(s, newText, lock) : s
      ),
    }));
  };

  const handleAcceptSuggestedFix = (segmentId: string, suggestedFix: string) => {
    updateActiveBook((b) => ({
      ...b,
      segments: b.segments.map((s) =>
        s.id === segmentId ? acceptSuggestedFixOnSegment(s, suggestedFix) : s
      ),
    }));
  };

  const handleAddGlossaryTerm = (term: GlossaryTerm) => {
    updateActiveBook((b) => ({
      ...b,
      memory: {
        ...b.memory,
        glossary: [...b.memory.glossary, term],
      },
    }));
  };

  const handleUploadCustomMap = (dataUrl: string, title: string) => {
    updateActiveBook((b) => ({
      ...b,
      mapImageUrl: dataUrl,
      mapTitle: title,
      hasReliableMap: true,
    }));
  };

  const handleImportBook = (newBook: BookDocument) => {
    setBooks((prev) => {
      const next = [newBook, ...prev];
      booksRef.current = next;
      void saveBooksToStorage(next);
      return next;
    });
    setActiveBookId(newBook.id);
    setActiveTab('reader');
  };

  const handleDeleteBook = (bookId: string) => {
    if (translatingBookId === bookId) {
      queueAbortRef.current?.abort();
    }
    setBooks((prev) => {
      const remaining = prev.filter((b) => b.id !== bookId);
      const safeNext = remaining.length > 0 ? remaining : [FLAGSHIP_BOOK];
      if (activeBookId === bookId) {
        setActiveBookId(safeNext[0].id);
      }
      void saveBooksToStorage(safeNext);
      return safeNext;
    });
  };

  const executeBatchViaServerForBook = async (
    targetBookId: string,
    targetSegments: Segment[],
    batchId?: string,
    signal?: AbortSignal
  ) => {
    if (targetSegments.length === 0) return;

    const latestBook = booksRef.current.find((b) => b.id === targetBookId);
    if (!latestBook) return;

    if (batchId) {
      updateBookById(targetBookId, (b) => ({
        ...b,
        batches: (b.batches ?? []).map((rec) =>
          rec.batchId === batchId
            ? {
                ...rec,
                translationStatus: 'Translating',
                reviewStatus: 'Reviewing',
                status: 'Translating',
                attempts: rec.attempts + 1,
                startedAt: new Date().toISOString(),
                error: undefined,
              }
            : rec
        ),
      }));
    }

    const payload = buildBatchRequestPayload(
      latestBook,
      targetSegments,
      allowPaidRef.current
    );

    let lastErr: Error | null = null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      if (signal?.aborted) throw new Error('تم إيقاف قائمة الترجمة مؤقتًا.');
      try {
        const res = await fetch('/api/ai/process-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal,
        });

        const data = (await res.json()) as ServerProcessedBatchResponse & { error?: string };
        if (!res.ok) {
          const err = new Error(
            data.error || 'فشل الاتصال بمحرك الذكاء الاصطناعي على الخادم.'
          );
          if ((res.status === 429 || res.status >= 500) && attempt === 1) {
            lastErr = err;
            await new Promise((r) => setTimeout(r, 1200));
            continue;
          }
          throw err;
        }

        if (data.completenessAudit && !data.completenessAudit.passed) {
          setBatchError(data.completenessAudit.summary);
        }

        updateBookById(targetBookId, (b) =>
          applyServerBatchResponseToBook(b, targetSegments, data, batchId)
        );
        return;
      } catch (err) {
        if (signal?.aborted) throw err;
        lastErr = err instanceof Error ? err : new Error('تعذرت معالجة الدفعة.');
        if (attempt === 1 && /429|RESOURCE_EXHAUSTED|503|fetch/i.test(lastErr.message)) {
          await new Promise((r) => setTimeout(r, 1200));
          continue;
        }
        break;
      }
    }

    // Mark batch failed cleanly without discarding completed work
    const errMsg = lastErr?.message || 'تعذرت معالجة الدفعة.';
    if (batchId) {
      updateBookById(targetBookId, (b) => ({
        ...b,
        batches: (b.batches ?? []).map((rec) =>
          rec.batchId === batchId
            ? {
                ...rec,
                translationStatus: 'Failed',
                reviewStatus: 'Failed',
                status: 'Failed',
                finishedAt: new Date().toISOString(),
                error: errMsg,
              }
            : rec
        ),
        segments: b.segments.map((s) =>
          targetSegments.some((t) => t.id === s.id) && !s.translatedText?.trim()
            ? {
                ...s,
                processingStatus: 'failed',
                translationStatus: 'failed',
                errorMessage: errMsg,
              }
            : s
        ),
      }));
    }
    throw lastErr ?? new Error(errMsg);
  };

  /**
   * Runs book-wide translation with Chapter 1 prioritized first (so the user can read Ch 1 immediately),
   * then continues Chapters 2..N in background using safe bounded concurrency (2 batches in flight)
   * and progressive IndexedDB saves after every batch.
   */
  const runBookTranslationQueue = async (
    targetBookId: string,
    onlyFailedBatches = false
  ) => {
    const book = booksRef.current.find((b) => b.id === targetBookId);
    if (!book) return;

    queueAbortRef.current?.abort();
    const controller = new AbortController();
    queueAbortRef.current = controller;

    setBatchError(null);
    setIsBatchProcessing(true);
    setTranslatingBookId(targetBookId);

    try {
      const plan = ensureBookBatchPlan(book, onlyFailedBatches);
      updateBookById(targetBookId, (b) => ({ ...b, batches: plan }));

      const queueBatches = plan.filter((b) =>
        onlyFailedBatches
          ? b.status === 'Failed' || b.status === 'Needs Retry'
          : b.status !== 'Completed'
      );

      if (queueBatches.length === 0) {
        setQueueProgressLabel(null);
        return;
      }

      // First chapter batches run first, then remaining chapters in background
      const firstChapterIdx = Math.min(...queueBatches.map((b) => b.chapterIndex));
      const ch1Batches = queueBatches.filter((b) => b.chapterIndex === firstChapterIdx);
      const laterBatches = queueBatches.filter((b) => b.chapterIndex !== firstChapterIdx);

      let finishedCount = 0;
      const totalQueueCount = queueBatches.length;

      const runWithBoundedConcurrency = async (
        items: typeof queueBatches,
        concurrency: number,
        phaseText: (done: number, total: number, chIdx: number) => string
      ) => {
        let cursor = 0;
        const worker = async () => {
          while (cursor < items.length && !controller.signal.aborted) {
            const batchRec = items[cursor++];
            const curBook = booksRef.current.find((b) => b.id === targetBookId);
            if (!curBook) return;

            const segMap = new Map(curBook.segments.map((s) => [s.id, s]));
            const segs = batchRec.segmentIds
              .map((id) => segMap.get(id))
              .filter((s): s is Segment => s !== undefined)
              .filter((s) => !isSegmentReadyAndComplete(s));

            if (segs.length === 0) {
              finishedCount += 1;
              continue;
            }

            setQueueProgressLabel(phaseText(finishedCount, totalQueueCount, batchRec.chapterIndex));
            try {
              await executeBatchViaServerForBook(
                targetBookId,
                segs,
                batchRec.batchId,
                controller.signal
              );
            } catch (err) {
              if (controller.signal.aborted) return;
              // Record error but continue processing other batches so partial failure never loses the book
              setBatchError(
                err instanceof Error
                  ? `تعذر جزء من الدفعة (${batchRec.orderIndex}): ${err.message}`
                  : 'تعذر جزء من إحدى الدفعات.'
              );
            } finally {
              finishedCount += 1;
              setQueueProgressLabel(phaseText(finishedCount, totalQueueCount, batchRec.chapterIndex));
            }
          }
        };

        await Promise.all(
          Array.from({ length: Math.min(concurrency, items.length) }, () => worker())
        );
      };

      // Phase 1: Prioritize Chapter 1 so reader starts reading right away
      await runWithBoundedConcurrency(
        ch1Batches,
        2,
        (done, total) =>
          `جارٍ تجهيز الفصل الأول للقراءة الفورية (${done}/${total} دفعة)...`
      );

      // Phase 2: Continue remaining chapters automatically in background
      if (!controller.signal.aborted && laterBatches.length > 0) {
        await runWithBoundedConcurrency(
          laterBatches,
          2,
          (done, total, chIdx) =>
            `الفصل الأول جاهز للقراءة · جارٍ استكمال الفصل ${chIdx} في الخلفية (${done}/${total} دفعة)`
        );
      }
    } finally {
      if (queueAbortRef.current === controller) {
        queueAbortRef.current = null;
      }
      setIsBatchProcessing(false);
      setTranslatingBookId(null);
      setQueueProgressLabel(null);
    }
  };

  const handlePauseQueue = () => {
    queueAbortRef.current?.abort();
    setIsBatchProcessing(false);
    setTranslatingBookId(null);
    setQueueProgressLabel(null);
  };

  const handleProcessNextBatch = async () => {
    const batches = prepareIncrementalBatches(
      activeBook.segments,
      activeBook.lastProcessedOrder,
      4600,
      10,
      true
    );
    const nextBatch = batches[0];
    if (!nextBatch) return;

    setIsBatchProcessing(true);
    setBatchError(null);
    try {
      await executeBatchViaServerForBook(activeBook.id, nextBatch.segments);
    } catch (err) {
      setBatchError(
        err instanceof Error ? err.message : 'تعذرت معالجة الدفعة.'
      );
    } finally {
      setIsBatchProcessing(false);
    }
  };

  const handleProcessChapterPending = async (chapterPending: Segment[]) => {
    const pending = chapterPending.filter((s) => !isSegmentReadyAndComplete(s));
    if (pending.length === 0) return;

    const batches = prepareIncrementalBatches(pending, 0, 4600, 10);
    setIsBatchProcessing(true);
    setTranslatingBookId(activeBook.id);
    setBatchError(null);

    try {
      let cursor = 0;
      const runWorker = async () => {
        while (cursor < batches.length) {
          const b = batches[cursor++];
          setQueueProgressLabel(
            `ترجمة الفصل الحالي (${Math.min(cursor, batches.length)}/${batches.length} دفعة)...`
          );
          await executeBatchViaServerForBook(activeBook.id, b.segments);
        }
      };
      await Promise.all(
        Array.from({ length: Math.min(2, batches.length) }, () => runWorker())
      );
    } catch (err) {
      setBatchError(
        err instanceof Error ? err.message : 'تعذرت ترجمة دفعة من الفصل.'
      );
    } finally {
      setIsBatchProcessing(false);
      setTranslatingBookId(null);
      setQueueProgressLabel(null);
    }
  };

  const handleReprocessSingle = async (segmentId: string) => {
    const seg = activeBook.segments.find((s) => s.id === segmentId);
    if (!seg) return;
    setProcessingSegmentId(segmentId);
    setBatchError(null);
    try {
      await executeBatchViaServerForBook(activeBook.id, [seg]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذرت إعادة الفحص.';
      setBatchError(msg);
      updateActiveBook((b) => ({
        ...b,
        segments: b.segments.map((s) =>
          s.id === segmentId
            ? {
                ...s,
                workflowStatus: 'failed',
                translationStatus: 'failed',
                processingStatus: s.translatedText ? s.processingStatus : 'failed',
                processingError: msg,
                errorMessage: msg,
              }
            : s
        ),
      }));
    } finally {
      setProcessingSegmentId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#FBF9F5] text-[#1C1917] dark:bg-[#121110] dark:text-[#EAE5DC]">
      <TopBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenImport={() => setIsImportOpen(true)}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === 'library' && (
          <LibraryView
            books={books}
            activeBookId={activeBook.id}
            translatingBookId={translatingBookId}
            onContinueReading={(bookId) => {
              setActiveBookId(bookId);
              handleSelectTab('reader');
            }}
            onOpenAtlasForBook={(bookId) => {
              setActiveBookId(bookId);
              handleSelectTab('atlas');
            }}
            onStartOrResumeBookTranslation={(bookId, retryFailedOnly) => {
              void runBookTranslationQueue(bookId, retryFailedOnly);
            }}
            onOpenImport={() => setIsImportOpen(true)}
            onDeleteBook={handleDeleteBook}
          />
        )}

        {activeTab === 'reader' && (
          <BookReaderView
            book={activeBook}
            knowledge={knowledge}
            currentChapterIndex={activeChapterIndex}
            onSelectChapter={handleSelectChapter}
            preferences={readerPrefs}
            highlightedSegmentId={highlightedSegmentId}
            onOpenSettings={() => {
              setIsAssistantOpen(false);
              setIsSettingsOpen(true);
            }}
            onOpenAssistant={() => {
              setIsSettingsOpen(false);
              setIsAssistantOpen(true);
            }}
            onInspectCharacter={(id) =>
              setInspectedEntity({ kind: 'character', id })
            }
            onInspectPlace={(id) =>
              setInspectedEntity({ kind: 'place', id })
            }
            onOpenParagraphDetail={(seg) => setDetailSegmentId(seg.id)}
            onProcessChapterPending={handleProcessChapterPending}
            onStartBookBackgroundQueue={() => void runBookTranslationQueue(activeBook.id, false)}
            onPauseBackgroundQueue={handlePauseQueue}
            onRetryFailedSegments={() => void runBookTranslationQueue(activeBook.id, true)}
            queueProgressLabel={queueProgressLabel}
            isBatchProcessing={isBatchProcessing}
            batchError={batchError}
          />
        )}

        {activeTab === 'atlas' && (
          <GeographicalAtlasView
            bookTitle={activeBook.title}
            mapImageUrl={activeBook.mapImageUrl}
            mapTitle={activeBook.mapTitle}
            hasReliableMap={activeBook.hasReliableMap}
            knowledge={knowledge}
            selectedPlaceId={selectedAtlasPlaceId}
            onSelectPlace={(id) => setSelectedAtlasPlaceId(id)}
            onInspectPlaceDrawer={(id) =>
              setInspectedEntity({ kind: 'place', id })
            }
            onJumpToSegment={handleJumpToSegment}
            onReturnToReader={() => handleSelectTab('reader')}
            onUploadCustomMap={handleUploadCustomMap}
          />
        )}

        {activeTab === 'memory' && (
          <BookMemoryView
            knowledge={knowledge}
            onInspectCharacter={(id) => setInspectedEntity({ kind: 'character', id })}
            onInspectPlace={(id) => setInspectedEntity({ kind: 'place', id })}
            onJumpToSegment={handleJumpToSegment}
            onAddGlossaryTerm={handleAddGlossaryTerm}
          />
        )}

        {activeTab === 'lab' && (
          <EngineAndTestsLabView
            book={activeBook}
            allowPaidModels={allowPaidModels}
            onToggleAllowPaid={setAllowPaidModels}
            onProcessNextBatch={handleProcessNextBatch}
            onStartBookBackgroundQueue={() => void runBookTranslationQueue(activeBook.id, false)}
            onRetryFailedBatches={() => void runBookTranslationQueue(activeBook.id, true)}
            isBatchProcessing={isBatchProcessing}
            batchError={batchError}
          />
        )}
      </main>

      {/* Unified Reading & Translation Settings Drawer */}
      <ReadingSettingsPanel
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        preferences={readerPrefs}
        onUpdatePreferences={(patch) =>
          setReaderPrefs((prev) => ({ ...prev, ...patch }))
        }
        styleSettings={activeBook.styleSettings}
        onStyleChange={handleStyleChange}
        onToggleColloquial={handleToggleColloquial}
        checkpointOrder={activeBook.checkpointOrder}
        totalSegments={activeBook.segments.length}
        onSetCheckpoint={handleSetCheckpoint}
        darkMode={darkMode}
        onToggleDarkMode={setDarkMode}
      />

      {/* Spoiler-Free Grounded Literary Assistant */}
      <LiteraryAssistantDrawer
        isOpen={isAssistantOpen}
        onClose={() => setIsAssistantOpen(false)}
        book={activeBook}
        knowledge={knowledge}
        currentChapterTitle={activeChapterTitle}
        allowPaidModels={allowPaidModels}
        onOpenPassage={(segId) => {
          setIsAssistantOpen(false);
          handleJumpToSegment(segId);
        }}
      />

      {/* On-Demand Original Source + Manual Edit + 5-Stage Pipeline Inspector */}
      <ParagraphDetailModal
        segment={detailSegment}
        isAtCheckpoint={detailSegment?.order === activeBook.checkpointOrder}
        characters={knowledge.characters}
        places={knowledge.places}
        onClose={() => setDetailSegmentId(null)}
        onSetCheckpoint={handleSetCheckpoint}
        onInspectCharacter={(id) => setInspectedEntity({ kind: 'character', id })}
        onInspectPlace={(id) => setInspectedEntity({ kind: 'place', id })}
        onSaveManualEdit={handleSaveManualEdit}
        onAcceptSuggestedFix={handleAcceptSuggestedFix}
        onReprocessSingle={handleReprocessSingle}
        isProcessingThis={processingSegmentId === detailSegment?.id}
      />

      {/* Long-Press / Click Entity Inspector Drawer (Checkpoint-Bounded) */}
      <EntityInspectorDrawer
        entity={inspectedEntity}
        checkpointOrder={knowledge.checkpointOrder}
        characters={knowledge.characters}
        places={knowledge.places}
        events={knowledge.events}
        onClose={() => setInspectedEntity(null)}
        onJumpToSegment={handleJumpToSegment}
        onOpenAtlasForPlace={(placeId) => {
          setInspectedEntity(null);
          setSelectedAtlasPlaceId(placeId);
          handleSelectTab('atlas');
        }}
      />

      {/* Multi-Format Import Modal with Live % Upload Counter */}
      <ImportBookModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImportBook={handleImportBook}
      />
    </div>
  );
}
