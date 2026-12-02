import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { runAcceptanceVerificationSuite } from '../engine/acceptanceSuite';
import { getBookChapterProgressList } from '../engine/batchQueue';
import { INCOMPLETE_EXTRACTION_WARNING } from '../engine/extractionIntegrity';
import type {
  AcceptanceTestResult,
  AILogEntry,
  AIProviderInfo,
  BookDocument,
} from '../types/midad';

interface EngineAndTestsLabViewProps {
  book: BookDocument;
  allowPaidModels: boolean;
  onToggleAllowPaid: (allow: boolean) => void;
  onProcessNextBatch: () => Promise<void>;
  onStartBookBackgroundQueue?: () => void;
  onRetryFailedBatches?: () => void;
  isBatchProcessing: boolean;
  batchError: string | null;
}

export const EngineAndTestsLabView: React.FC<EngineAndTestsLabViewProps> = ({
  book,
  allowPaidModels,
  onToggleAllowPaid,
  onProcessNextBatch,
  onStartBookBackgroundQueue,
  onRetryFailedBatches,
  isBatchProcessing,
  batchError,
}) => {
  const [providers, setProviders] = useState<AIProviderInfo[]>([]);
  const [logs, setLogs] = useState<AILogEntry[]>([]);
  const [keyConfigured, setKeyConfigured] = useState<boolean | null>(null);
  const [cacheSize, setCacheSize] = useState(0);
  const [testResults, setTestResults] = useState<AcceptanceTestResult[]>(() =>
    runAcceptanceVerificationSuite()
  );

  const fetchStatus = async () => {
    try {
      const res = await fetch(`/api/ai/status?allowPaid=${allowPaidModels}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        keyConfigured: boolean;
        providers: AIProviderInfo[];
        logs: AILogEntry[];
        cacheSize: number;
      };
      setKeyConfigured(data.keyConfigured);
      setProviders(data.providers);
      setLogs(data.logs);
      setCacheSize(data.cacheSize);
    } catch {
      // Leave status unreachable state cleanly
    }
  };

  useEffect(() => {
    void fetchStatus();
  }, [allowPaidModels, isBatchProcessing]);

  const handleRunSuite = () => {
    setTestResults(runAcceptanceVerificationSuite());
  };

  const passedCount = testResults.filter((t) => t.passed).length;
  const pendingCount = book.segments.filter(
    (s) =>
      s.type !== 'scene_break' &&
      (!s.translatedText?.trim() ||
        s.processingStatus === 'pending' ||
        s.processingStatus === 'failed')
  ).length;
  const batches = book.batches ?? [];
  const failedBatchesCount = batches.filter(
    (b) => b.status === 'Failed' || b.status === 'Needs Retry'
  ).length;
  const integrity = book.extractionIntegrity;
  const chaptersProgress = getBookChapterProgressList(book);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4DDD0] pb-4 dark:border-[#2E2A24]">
        <div>
          <h1 className="font-editorial-ar text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
            منظومة النماذج المتعددة ومختبر اختبارات القبول
          </h1>
          <p className="mt-1 text-sm text-[#57534E] dark:text-[#A8A29E]">
            توجيه المهام بين النماذج المجانية أولًا، مراقبة الدفعات وسلامة الاستخراج، واختبارات التحقق.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchStatus()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7] dark:border-[#3A352D] dark:bg-[#1C1A17] dark:text-[#F5F2EB] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>تحديث حالة الخادم</span>
          </button>

          {onRetryFailedBatches && failedBatchesCount > 0 && (
            <button
              type="button"
              onClick={onRetryFailedBatches}
              disabled={isBatchProcessing}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#9A3412]/40 bg-[#FEF2F2] px-3 py-1.5 text-xs font-medium text-[#9A3412] hover:bg-[#FEE2E2] disabled:opacity-50 dark:border-[#FCA5A5]/30 dark:bg-[#291813] dark:text-[#FCA5A5] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>إعادة الدفعات المتعثرة ({failedBatchesCount})</span>
            </button>
          )}

          {onStartBookBackgroundQueue && pendingCount > 0 && (
            <button
              type="button"
              onClick={onStartBookBackgroundQueue}
              disabled={isBatchProcessing}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#1E3A8A] px-3 py-1.5 text-xs font-medium text-[#1E3A8A] hover:bg-[#1E3A8A]/10 disabled:opacity-50 dark:border-[#93C5FD] dark:text-[#93C5FD] cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>ترجمة متدرجة (الفصل الأول ثم الخلفية)</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void onProcessNextBatch()}
            disabled={isBatchProcessing || pendingCount === 0}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1E3A8A] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#172D6B] disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {isBatchProcessing
                ? 'جارٍ المعالجة متعددة المراحل...'
                : pendingCount > 0
                  ? `معالجة الدفعة التالية (${pendingCount} فقرة متبقية)`
                  : 'اكتملت معالجة جميع مقاطع الكتاب'}
            </span>
          </button>
        </div>
      </div>

      {/* Real Server Error / Key Status Notice */}
      {keyConfigured === false && (
        <div className="flex items-start gap-3 rounded-lg border border-[#9A3412]/40 bg-[#FEF2F2] p-4 text-xs text-[#9A3412] dark:border-[#FDBA74]/30 dark:bg-[#291813] dark:text-[#FDBA74]">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              مفتاح Gemini غير متاح في متغيرات الخادم (Settings &gt; Secrets).
            </p>
            <p className="mt-1">
              وفق قواعد الصدق في مِداد، لا يعرض النظام أي ترجمة وهمية عند غياب النموذج. القراءة والتقسيم البنيوي واختبارات الحماية من الحرق تعمل محليًا بدقة، بينما تتطلب الترجمة الحية وجود GEMINI_API_KEY على الخادم.
            </p>
          </div>
        </div>
      )}

      {batchError && (
        <div className="flex items-start gap-3 rounded-lg border border-[#9A3412]/40 bg-[#FEF2F2] p-4 text-xs text-[#9A3412] dark:border-[#FDBA74]/30 dark:bg-[#291813] dark:text-[#FDBA74]">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold">تعذر إتمام دفعة المعالجة:</p>
            <p className="mt-1">{batchError}</p>
          </div>
        </div>
      )}

      {/* Extraction Integrity & Batch Queue Telemetry */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-[#E4DDD0] bg-white/80 p-5 text-xs dark:border-[#2E2A24] dark:bg-[#181613]">
          <h2 className="font-editorial-ar text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB]">
            تقرير سلامة استخراج الكتاب الحالي
          </h2>
          {integrity ? (
            <div className="mt-3 space-y-2 text-[#57534E] dark:text-[#A8A29E]">
              <div
                className={`flex items-start gap-2 rounded p-2.5 ${
                  integrity.integrityStatus === 'warning_incomplete'
                    ? 'bg-[#FFFBEB] text-[#92400E] dark:bg-[#291E0E] dark:text-[#FCD34D]'
                    : 'bg-[#F0FDF4]/80 text-[#14532D] dark:bg-[#14261B] dark:text-[#86EFAC]'
                }`}
              >
                {integrity.integrityStatus === 'warning_incomplete' ? (
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <span>
                  {integrity.integrityStatus === 'warning_incomplete'
                    ? integrity.warningMessage || INCOMPLETE_EXTRACTION_WARNING
                    : 'تم التحقق من اكتمال استخراج النص الأصلي وتطابق الحروف والبداية والنهاية والترتيب.'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1 font-mono-num">
                <div>كلمات المصدر: {integrity.sourceWordCount.toLocaleString()}</div>
                <div>كلمات المستخرج: {integrity.extractedWordCount.toLocaleString()}</div>
                <div>الفصول المكتشفة: {integrity.detectedChapterCount}</div>
                <div>الفقرات: {integrity.paragraphCount}</div>
                <div>العناوين: {integrity.detectedHeadingCount}</div>
                <div>الفقرات الفاشلة: {integrity.failedSegmentCount}</div>
              </div>
              {integrity.potentialGaps.length > 0 && (
                <ul className="list-disc pr-4 text-[#9A3412] dark:text-[#FCA5A5]">
                  {integrity.potentialGaps.map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <p className="mt-3 text-[#78716C] dark:text-[#A8A29E]">
              الكتاب الافتراضي المدمج — لم يتم استيراده من ملف خارجي.
            </p>
          )}
        </div>

        <div className="rounded-lg border border-[#E4DDD0] bg-white/80 p-5 text-xs dark:border-[#2E2A24] dark:bg-[#181613]">
          <h2 className="font-editorial-ar text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB]">
            حالة دفعات الكتاب واكتمال الفصول ({batches.length} دفعة)
          </h2>
          <div className="mt-3 max-h-44 overflow-y-auto space-y-1.5">
            {chaptersProgress.map((ch) => (
              <div
                key={ch.chapterIndex}
                className="flex items-center justify-between rounded border border-[#E4DDD0] px-2.5 py-1.5 dark:border-[#2E2A24]"
              >
                <span className="truncate font-medium">{ch.chapterTitle}</span>
                <span className="font-mono-num shrink-0">
                  {ch.translatedCount}/{ch.totalCount}{' '}
                  {ch.isComplete ? '✓' : ch.failedCount > 0 ? `(فشل ${ch.failedCount})` : ''}
                </span>
              </div>
            ))}
          </div>
          {batches.length > 0 && (
            <div className="mt-3 max-h-36 overflow-y-auto space-y-1 border-t border-[#E4DDD0] pt-2 dark:border-[#2E2A24]">
              {batches.slice(0, 20).map((b) => (
                <div
                  key={b.batchId}
                  className="flex items-center justify-between font-mono-num text-[11px]"
                >
                  <span>
                    دفعة #{b.orderIndex} (فصل {b.chapterIndex} · {b.segmentCount} فقرات)
                  </span>
                  <span>
                    {b.status}
                    {b.durationMs ? ` · ${b.durationMs}ms` : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Multi-Model AI Routing & Incremental Progress */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-[#E4DDD0] bg-white/80 p-5 dark:border-[#2E2A24] dark:bg-[#181613]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-editorial-ar text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB]">
              <Cpu className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
              <span>سجل النماذج وسياسة الأولوية المجانية</span>
            </h2>
            <span className="font-mono-num text-xs text-[#78716C] dark:text-[#A8A29E]">
              الذاكرة المؤقتة: {cacheSize} نتيجة
            </span>
          </div>

          <label className="mt-3 inline-flex items-center gap-2 text-xs text-[#57534E] dark:text-[#D6D3D1] cursor-pointer">
            <input
              type="checkbox"
              checked={allowPaidModels}
              onChange={(e) => onToggleAllowPaid(e.target.checked)}
            />
            <span>السماح بالتحويل إلى النماذج المدفوعة (معطل افتراضيًا لمنع أي طلب مدفوع)</span>
          </label>

          <div className="mt-4 space-y-2.5">
            {providers.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E4DDD0] p-3 text-xs dark:border-[#2E2A24]"
              >
                <div>
                  <p className="font-semibold text-[#1C1917] dark:text-[#EAE5DC]">
                    {p.name}
                  </p>
                  <p className="font-mono-num text-[#78716C] dark:text-[#A8A29E]">
                    {p.model} · الفئة: {p.tier === 'free' ? 'مجاني' : 'مدفوع'}
                  </p>
                </div>
                <span
                  className={`font-medium ${
                    p.enabled
                      ? 'text-[#14532D] dark:text-[#86EFAC]'
                      : 'text-[#9A3412] dark:text-[#FDBA74]'
                  }`}
                >
                  {p.enabled ? 'مفعل وجاهز' : p.blockedReason || 'غير مفعل'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Request Log */}
        <div className="rounded-lg border border-[#E4DDD0] bg-white/80 p-5 dark:border-[#2E2A24] dark:bg-[#181613]">
          <h2 className="font-editorial-ar text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB]">
            سجل طلبات التوجيه والنماذج ({logs.length})
          </h2>
          {logs.length > 0 ? (
            <div className="mt-3 max-h-72 overflow-y-auto space-y-2 text-xs">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="rounded border border-[#E4DDD0] p-2.5 dark:border-[#2E2A24]"
                >
                  <div className="flex items-center justify-between font-mono-num">
                    <span className="font-semibold">
                      {log.task} · {log.model}
                    </span>
                    <span>
                      {log.status} ({log.latencyMs}ms)
                    </span>
                  </div>
                  <p className="mt-1 text-[#57534E] dark:text-[#A8A29E]">{log.detail}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-xs text-[#78716C] dark:text-[#A8A29E]">
              لم تُرسل طلبات ذكاء اصطناعي حية في هذه الجلسة بعد.
            </p>
          )}
        </div>
      </section>

      {/* 13-Scenario Acceptance Test Suite */}
      <section className="rounded-lg border border-[#E4DDD0] bg-white/80 p-5 sm:p-6 dark:border-[#2E2A24] dark:bg-[#181613]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4DDD0] pb-4 dark:border-[#2E2A24]">
          <div>
            <h2 className="font-editorial-ar text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
              اختبارات القبول والجودة ({passedCount}/{testResults.length} ناجح)
            </h2>
            <p className="mt-1 text-xs text-[#57534E] dark:text-[#A8A29E]">
              تتحقق من حفظ النص الأصلي 100%، عدم التكرار، صحة الترتيب، إسناد المتحدث، الامتناع عن التخمين، بنية الشعر والرسائل، اتساق المعجم، ومنع الحرق.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunSuite}
            data-testid="run-acceptance-tests-btn"
            className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-4 py-2 text-xs font-medium text-white hover:bg-[#166534] cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>تشغيل جميع الاختبارات الـ 13</span>
          </button>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {testResults.map((res) => (
            <div
              key={res.id}
              data-testid={`acceptance-${res.id}`}
              className="rounded-md border border-[#E4DDD0] bg-[#FBF9F5] p-3.5 text-xs dark:border-[#2E2A24] dark:bg-[#141210]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                  {res.name}
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    res.passed
                      ? 'text-[#14532D] dark:text-[#86EFAC]'
                      : 'text-[#9A3412] dark:text-[#FCA5A5]'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{res.passed ? 'اجتاز' : 'فشل'}</span>
                </span>
              </div>
              <ul className="mt-2 space-y-1 text-[#57534E] dark:text-[#A8A29E]">
                {res.checks.map((chk, idx) => (
                  <li key={idx} className="flex items-start justify-between gap-2">
                    <span>
                      {chk.passed ? '✓' : '✗'} {chk.label}
                    </span>
                    <span className="font-mono-num text-[11px]">{chk.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
