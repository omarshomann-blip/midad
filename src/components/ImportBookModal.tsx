import React, { useState } from 'react';
import { AlertTriangle, FileText, Loader2, Upload, X } from 'lucide-react';
import {
  buildExtractionIntegrityReport,
  INCOMPLETE_EXTRACTION_WARNING,
} from '../engine/extractionIntegrity';
import { segmentLiteraryText } from '../engine/segmentation';
import { buildBookBatchPlan, runChapterCompletenessTest } from '../engine/translationGuards';
import type {
  BookDocument,
  ExtractionIntegrityReport,
  TranslationStyle,
} from '../types/midad';

interface ImportBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportBook: (book: BookDocument) => void;
}

const ACCEPTED_FORMATS = '.pdf,.epub,.docx,.html,.htm,.rtf,.txt,.md';
const TEXTAREA_PREVIEW_LIMIT = 80_000;

interface ExtractApiResponse {
  text?: string;
  format?: ExtractionIntegrityReport['format'];
  title?: string;
  author?: string;
  pageOrChapterCount?: number;
  integrityReport?: ExtractionIntegrityReport;
  error?: string;
}

export const ImportBookModal: React.FC<ImportBookModalProps> = ({
  isOpen,
  onClose,
  onImportBook,
}) => {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [rawText, setRawText] = useState('');
  const [sourceFormat, setSourceFormat] = useState<ExtractionIntegrityReport['format']>('paste');
  const [serverIntegrity, setServerIntegrity] = useState<ExtractionIntegrityReport | null>(null);
  const [style, setStyle] = useState<TranslationStyle>('balanced');
  const [isExtracting, setIsExtracting] = useState(false);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [uploadPhaseLabel, setUploadPhaseLabel] = useState<string>('');
  const [extractSummary, setExtractSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const isLargeRawText = rawText.length > TEXTAREA_PREVIEW_LIMIT;

  const uploadWithProgress = (file: File): Promise<ExtractApiResponse> => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/books/extract');

      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable && event.total > 0) {
          const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
          setUploadPercent(pct);
          setUploadPhaseLabel(
            pct < 100
              ? `جارٍ رفع الملف... ${pct}%`
              : 'تم رفع الملف بنسبة 100% — جارٍ استخراج النص والتحقق من الاكتمال...'
          );
        }
      });

      xhr.upload.addEventListener('load', () => {
        setUploadPercent(100);
        setUploadPhaseLabel('تم رفع الملف بنسبة 100% — جارٍ استخراج النص والتحقق من الاكتمال...');
      });

      xhr.addEventListener('load', () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}') as ExtractApiResponse;
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(parsed);
          } else {
            reject(new Error(parsed.error || 'تعذر استخراج النص من الملف.'));
          }
        } catch {
          reject(new Error('تعذرت قراءة استجابة الخادم أثناء استخراج الملف.'));
        }
      });

      xhr.addEventListener('error', () => {
        reject(new Error('انقطع الاتصال بالخادم أثناء رفع الملف.'));
      });

      const formData = new FormData();
      formData.append('file', file);
      xhr.send(formData);
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setExtractSummary(null);
    setServerIntegrity(null);
    setUploadPercent(0);
    setUploadPhaseLabel('بدء قراءة الملف... 0%');

    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const fallbackTitle = file.name.replace(/\.[^.]+$/, '');

    // Fast path for plain text / markdown with FileReader progress
    if (ext === 'txt' || ext === 'md') {
      if (!title.trim()) setTitle(fallbackTitle);
      setSourceFormat('txt');
      const reader = new FileReader();
      reader.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          const pct = Math.min(100, Math.round((ev.loaded / ev.total) * 100));
          setUploadPercent(pct);
          setUploadPhaseLabel(`جارٍ تحميل الملف... ${pct}%`);
        }
      };
      reader.onload = () => {
        setUploadPercent(100);
        setUploadPhaseLabel('اكتمل التحميل 100%');
        if (typeof reader.result === 'string') {
          const text = reader.result;
          setRawText(text);
          const segs = segmentLiteraryText({ rawText: text, style });
          const report = buildExtractionIntegrityReport({
            format: 'txt',
            sourceText: text,
            segments: segs,
          });
          setServerIntegrity(report);
          setExtractSummary(
            `تم استخراج ${report.extractedWordCount.toLocaleString()} كلمة (${report.detectedChapterCount} فصل · ${report.paragraphCount} فقرة).`
          );
        }
      };
      reader.onerror = () => {
        setUploadPercent(null);
        setError('تعذرت قراءة الملف النصي.');
      };
      reader.readAsText(file);
      return;
    }

    // Multi-format extraction (PDF, EPUB, DOCX, HTML, RTF) via XHR upload progress + server extractor
    setIsExtracting(true);
    try {
      const data = await uploadWithProgress(file);
      if (!data.text) {
        throw new Error(data.error || 'تعذر استخراج النص من الملف.');
      }

      if (!title.trim()) {
        setTitle(data.title || fallbackTitle);
      }
      if (!author.trim() && data.author) {
        setAuthor(data.author);
      }
      setRawText(data.text);
      const fmt = data.format ?? 'txt';
      setSourceFormat(fmt);

      const report =
        data.integrityReport ??
        buildExtractionIntegrityReport({
          format: fmt,
          sourceText: data.text,
          segments: segmentLiteraryText({ rawText: data.text, style }),
        });
      setServerIntegrity(report);

      const unitLabel =
        fmt === 'pdf'
          ? `${data.pageOrChapterCount ?? report.expectedPagesOrFiles ?? 1} صفحة`
          : fmt === 'epub'
            ? `${data.pageOrChapterCount ?? report.expectedPagesOrFiles ?? 1} قسم`
            : `${report.detectedChapterCount} فصل`;

      setUploadPercent(100);
      setUploadPhaseLabel('اكتمل الرفع 100% والتحقق من الاستخراج');
      setExtractSummary(
        `صيغة ${fmt.toUpperCase()} (${unitLabel}) · ${report.extractedWordCount.toLocaleString()} كلمة · ${report.paragraphCount} فقرة.`
      );
    } catch (err) {
      setUploadPercent(null);
      setUploadPhaseLabel('');
      setError(
        err instanceof Error
          ? err.message
          : 'حدث خطأ أثناء قراءة الملف.'
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim() || !rawText.trim()) {
      setError('يرجى إدخال عنوان العمل والنص الأصلي أو رفع ملف الكتاب.');
      return;
    }

    const segments = segmentLiteraryText({
      rawText,
      chapterTitle: 'الفصل الأول',
      chapterIndex: 1,
      style,
    });

    const computedIntegrity = buildExtractionIntegrityReport({
      format: sourceFormat,
      sourceText: rawText,
      segments,
      expectedPagesOrFiles: serverIntegrity?.expectedPagesOrFiles,
      extractedPagesOrFiles: serverIntegrity?.extractedPagesOrFiles,
      failedPagesOrFiles: serverIntegrity?.failedPagesOrFiles,
      emptyPagesOrFiles: serverIntegrity?.emptyPagesOrFiles,
      extractionTimeMs: serverIntegrity?.extractionTimeMs,
    });

    const chapterIndexes = Array.from(new Set(segments.map((s) => s.chapterIndex))).sort(
      (a, b) => a - b
    );
    const chapterReports: BookDocument['chapterReports'] = {};
    for (const chIdx of chapterIndexes) {
      chapterReports[chIdx] = runChapterCompletenessTest(
        segments.filter((s) => s.chapterIndex === chIdx)
      );
    }

    const bookId = `book-${Date.now()}`;
    const batches = buildBookBatchPlan({ id: bookId, segments });

    const newBook: BookDocument = {
      id: bookId,
      title: title.trim(),
      originalTitle: title.trim(),
      author: author.trim() || 'مؤلف غير محدد',
      sourceLanguage: 'Multi-Format Source',
      targetLanguage: 'Arabic',
      sourceFormat,
      rawSourceText: rawText,
      sourceFileAvailable: true,
      extractionIntegrity: computedIntegrity,
      batches,
      chapterReports,
      hasReliableMap: false,
      segments,
      memory: {
        characters: [],
        places: [],
        events: [],
        glossary: [],
        movements: [],
      },
      checkpointOrder: 1,
      lastProcessedOrder: 0,
      currentChapterIndex: segments[0]?.chapterIndex ?? 1,
      styleSettings: {
        style,
        allowColloquial: false,
      },
    };

    onImportBook(newBook);
    setTitle('');
    setAuthor('');
    setRawText('');
    setSourceFormat('paste');
    setServerIntegrity(null);
    setUploadPercent(null);
    setUploadPhaseLabel('');
    setExtractSummary(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg border border-[#D6CEBE] bg-[#FBF9F5] p-6 shadow-xl dark:border-[#3A352D] dark:bg-[#181613]">
        <div className="flex items-center justify-between border-b border-[#E4DDD0] pb-3 dark:border-[#2E2A24]">
          <div>
            <h2
              id="import-modal-title"
              className="font-editorial-ar text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]"
            >
              استيراد كتاب أو فصل أدبي (جميع الصيغ)
            </h2>
            <p className="mt-0.5 text-xs text-[#78716C] dark:text-[#A8A29E]">
              يدعم PDF · EPUB · DOCX · HTML · RTF · TXT · MD مع التحقق الكامل من سلامة الاستخراج
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الاستيراد"
            className="rounded p-1 text-[#57534E] hover:bg-[#EBE6DF] dark:text-[#A8A29E] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="import-book-title" className="block text-xs font-medium mb-1">
                عنوان الكتاب أو الفصل
              </label>
              <input
                id="import-book-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: رسائل الساحل الشمالي"
                className="w-full rounded border border-[#D6CEBE] bg-white px-3 py-2 text-sm dark:border-[#3A352D] dark:bg-[#121110]"
              />
            </div>
            <div>
              <label htmlFor="import-book-author" className="block text-xs font-medium mb-1">
                المؤلف (اختياري)
              </label>
              <input
                id="import-book-author"
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="اسم الكاتب"
                className="w-full rounded border border-[#D6CEBE] bg-white px-3 py-2 text-sm dark:border-[#3A352D] dark:bg-[#121110]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <label htmlFor="import-style-select" className="block text-xs font-medium mb-1">
                أسلوب الترجمة الافتراضي
              </label>
              <select
                id="import-style-select"
                value={style}
                onChange={(e) => setStyle(e.target.value as TranslationStyle)}
                className="rounded border border-[#D6CEBE] bg-white px-3 py-1.5 text-xs font-medium dark:border-[#3A352D] dark:bg-[#121110]"
              >
                <option value="balanced">أدبي متوازن</option>
                <option value="elevated">أدبي رفيع</option>
                <option value="simplified">أدبي مبسط</option>
                <option value="faithful">أقرب إلى الأصل</option>
              </select>
            </div>

            <label className="inline-flex items-center gap-2 rounded border border-[#1E3A8A]/40 bg-white px-3.5 py-2 text-xs font-medium text-[#1E3A8A] hover:bg-[#F3EFE7] dark:border-[#93C5FD]/30 dark:bg-[#121110] dark:text-[#93C5FD] cursor-pointer">
              {isExtracting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {isExtracting
                  ? 'جارٍ الرفع والاستخراج...'
                  : 'رفع كتاب (PDF / EPUB / DOCX / TXT / HTML)'}
              </span>
              <input
                data-testid="book-file-input"
                type="file"
                accept={ACCEPTED_FORMATS}
                disabled={isExtracting}
                onChange={(e) => void handleFileUpload(e)}
                className="hidden"
              />
            </label>
          </div>

          {/* Live Upload Progress Percentage Bar */}
          {uploadPercent !== null && (
            <div
              data-testid="upload-progress-box"
              className="space-y-1.5 rounded border border-[#D6CEBE] bg-white p-3 text-xs dark:border-[#3A352D] dark:bg-[#121110]"
            >
              <div className="flex items-center justify-between">
                <span className="font-medium text-[#1C1917] dark:text-[#EAE5DC]">
                  {uploadPhaseLabel}
                </span>
                <span
                  data-testid="upload-progress-percent"
                  className="font-mono-num font-bold text-[#1E3A8A] dark:text-[#93C5FD]"
                >
                  {uploadPercent}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={uploadPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="نسبة رفع الملف"
                className="h-2 w-full overflow-hidden rounded-full bg-[#EBE6DF] dark:bg-[#2E2A24]"
              >
                <div
                  className="h-full bg-[#1E3A8A] transition-all duration-150 dark:bg-[#60A5FA]"
                  style={{ width: `${uploadPercent}%` }}
                />
              </div>
            </div>
          )}

          {extractSummary && (
            <div className="flex items-center gap-2 rounded border border-[#14532D]/30 bg-[#F0FDF4]/70 px-3 py-2 text-xs text-[#14532D] dark:border-[#86EFAC]/25 dark:bg-[#14261B] dark:text-[#86EFAC]">
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{extractSummary}</span>
            </div>
          )}

          {serverIntegrity && serverIntegrity.integrityStatus === 'warning_incomplete' && (
            <div
              data-testid="extraction-integrity-warning"
              className="rounded border border-[#B45309]/40 bg-[#FFFBEB] px-3 py-2.5 text-xs text-[#92400E] dark:border-[#F59E0B]/30 dark:bg-[#291E0E] dark:text-[#FCD34D]"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    {serverIntegrity.warningMessage || INCOMPLETE_EXTRACTION_WARNING}
                  </p>
                  {serverIntegrity.potentialGaps.length > 0 && (
                    <ul className="mt-1 list-disc pr-4 space-y-0.5">
                      {serverIntegrity.potentialGaps.map((g, i) => (
                        <li key={i}>{g}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="import-raw-text" className="block text-xs font-medium mb-1">
              النص الأصلي المستخرج (محفوظ بالكامل 100% دون اختصار)
            </label>
            {isLargeRawText ? (
              <div className="space-y-2 rounded border border-[#D6CEBE] bg-white p-3 text-xs dark:border-[#3A352D] dark:bg-[#121110]">
                <p className="font-medium text-[#14532D] dark:text-[#86EFAC]">
                  تم حفظ النص الكامل في الذاكرة بنجاح ({rawText.length.toLocaleString()} حرف).
                  يُعرض مقتطف من البداية والنهاية للحفاظ على سرعة المتصفح:
                </p>
                <div className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded bg-[#FBF9F5] p-2.5 text-xs dark:bg-[#181613]" dir="auto">
                  {rawText.slice(0, 1200)}
                  {'\n\n... [النص الكامل محفوظ في الذاكرة] ...\n\n'}
                  {rawText.slice(-800)}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRawText('');
                    setServerIntegrity(null);
                    setExtractSummary(null);
                  }}
                  className="text-xs underline text-[#9A3412] dark:text-[#FCA5A5] cursor-pointer"
                >
                  تفريغ النص لإلصاق نص جديد
                </button>
              </div>
            ) : (
              <textarea
                id="import-raw-text"
                required
                rows={8}
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  setSourceFormat('paste');
                  setServerIntegrity(null);
                }}
                dir="auto"
                placeholder="ارفع ملف PDF / EPUB / DOCX / TXT أو الصق النص الأدبي هنا..."
                className="w-full rounded border border-[#D6CEBE] bg-white p-3 text-sm leading-relaxed dark:border-[#3A352D] dark:bg-[#121110]"
              />
            )}
          </div>

          {error && (
            <p className="text-xs font-medium text-[#9A3412] dark:text-[#FCA5A5]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#D6CEBE] px-4 py-2 text-xs font-medium text-[#57534E] dark:border-[#3A352D] dark:text-[#D6D3D1] cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isExtracting}
              className="rounded bg-[#1E3A8A] px-5 py-2 text-xs font-medium text-white hover:bg-[#172D6B] disabled:opacity-50 cursor-pointer"
            >
              تقسيم واستيراد للمكتبة
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
