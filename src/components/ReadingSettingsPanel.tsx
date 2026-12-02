import React from 'react';
import { Moon, ShieldCheck, Sun, X } from 'lucide-react';
import {
  TRANSLATION_STYLE_LABELS,
  type ReaderDisplayMode,
  type ReaderPageWidth,
  type ReaderPaperTheme,
  type ReaderPreferences,
  type StyleSettings,
  type TranslationStyle,
} from '../types/midad';

interface ReadingSettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  preferences: ReaderPreferences;
  onUpdatePreferences: (patch: Partial<ReaderPreferences>) => void;
  styleSettings: StyleSettings;
  onStyleChange: (style: TranslationStyle) => void;
  onToggleColloquial: (allow: boolean) => void;
  checkpointOrder: number;
  totalSegments: number;
  onSetCheckpoint: (order: number) => void;
  darkMode: boolean;
  onToggleDarkMode: (dark: boolean) => void;
}

export const ReadingSettingsPanel: React.FC<ReadingSettingsPanelProps> = ({
  isOpen,
  onClose,
  preferences,
  onUpdatePreferences,
  styleSettings,
  onStyleChange,
  onToggleColloquial,
  checkpointOrder,
  totalSegments,
  onSetCheckpoint,
  darkMode,
  onToggleDarkMode,
}) => {
  if (!isOpen) return null;

  const displayOptions: { id: ReaderDisplayMode; label: string }[] = [
    { id: 'translation', label: 'عرض الترجمة (إخفاء الأصل)' },
    { id: 'bilingual', label: 'مقارنة الأصل بالترجمة' },
    { id: 'original', label: 'إظهار الأصل فقط' },
  ];

  const themeOptions: { id: ReaderPaperTheme; label: string; swatch: string }[] = [
    { id: 'alabaster', label: 'ورق عاجي', swatch: 'bg-[#FBF9F5] border-[#D6CEBE]' },
    { id: 'warm', label: 'رق دافئ', swatch: 'bg-[#F5EEDB] border-[#D5C7A9]' },
    { id: 'sage', label: 'هادئ للعين', swatch: 'bg-[#EEF2EB] border-[#C5D1BE]' },
    { id: 'night', label: 'قراءة ليلية', swatch: 'bg-[#171512] border-[#3A352D]' },
  ];

  const widthOptions: { id: ReaderPageWidth; label: string }[] = [
    { id: 'narrow', label: 'عمود ضيق' },
    { id: 'medium', label: 'مريح (قياسي)' },
    { id: 'wide', label: 'صفحة واسعة' },
  ];

  return (
    <aside
      role="dialog"
      aria-label="إعدادات القراءة والترجمة"
      data-testid="reading-settings-panel"
      className="fixed inset-y-0 left-0 z-40 w-full max-w-sm overflow-y-auto border-r border-[#E4DDD0] bg-[#FBF9F5] p-6 shadow-xl dark:border-[#2E2A24] dark:bg-[#141210]"
    >
      <div className="flex items-center justify-between border-b border-[#E4DDD0] pb-4 dark:border-[#2E2A24]">
        <h2 className="font-editorial-ar text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
          إعدادات القراءة والترجمة
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق إعدادات القراءة"
          className="rounded-md p-1.5 text-[#57534E] hover:bg-[#EBE6DF] dark:text-[#A8A29E] dark:hover:bg-[#24211D] cursor-pointer"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-5 space-y-6 text-xs">
        {/* Display Mode: Arabic / Bilingual / Original */}
        <section className="space-y-2">
          <h3 className="font-semibold text-[#1C1917] dark:text-[#EAE5DC]">
            وضع عرض النص
          </h3>
          <div className="grid gap-1.5">
            {displayOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`display-mode-${opt.id}`}
                onClick={() => onUpdatePreferences({ displayMode: opt.id })}
                className={`rounded-md border px-3 py-2 text-right font-medium transition-colors cursor-pointer ${
                  preferences.displayMode === opt.id
                    ? 'border-[#1E3A8A] bg-[#1E3A8A]/8 text-[#1E3A8A] dark:border-[#93C5FD] dark:bg-[#93C5FD]/10 dark:text-[#93C5FD]'
                    : 'border-[#E4DDD0] bg-white text-[#44403C] hover:bg-[#F7F4EE] dark:border-[#2E2A24] dark:bg-[#181613] dark:text-[#D6D3D1]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        {/* Paper Background & Night Mode */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-[#1C1917] dark:text-[#EAE5DC]">
              خلفية القراءة والوضع الليلي
            </h3>
            <button
              type="button"
              onClick={() => {
                const next = !darkMode;
                onToggleDarkMode(next);
                onUpdatePreferences({ paperTheme: next ? 'night' : 'alabaster' });
              }}
              className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] px-2.5 py-1 text-[11px] font-medium dark:border-[#3A352D] cursor-pointer"
            >
              {darkMode ? (
                <>
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>نهاري</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>ليلي</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {themeOptions.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  onUpdatePreferences({ paperTheme: t.id });
                  onToggleDarkMode(t.id === 'night');
                }}
                className={`flex items-center gap-2 rounded-md border px-2.5 py-2 text-right cursor-pointer ${
                  preferences.paperTheme === t.id
                    ? 'border-[#1E3A8A] font-semibold dark:border-[#93C5FD]'
                    : 'border-[#E4DDD0] dark:border-[#2E2A24]'
                }`}
              >
                <span className={`h-4 w-4 rounded-full border shrink-0 ${t.swatch}`} />
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Font Size, Line Spacing & Page Width */}
        <section className="space-y-4">
          <h3 className="font-semibold text-[#1C1917] dark:text-[#EAE5DC]">
            تنسيق الصفحة والخط
          </h3>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="reader-font-size">حجم الخط</label>
              <span className="font-mono-num">{preferences.fontSize}px</span>
            </div>
            <input
              id="reader-font-size"
              type="range"
              min={16}
              max={26}
              step={1}
              value={preferences.fontSize}
              onChange={(e) => onUpdatePreferences({ fontSize: Number(e.target.value) })}
              className="w-full accent-[#1E3A8A]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="reader-line-height">تباعد السطور</label>
              <span className="font-mono-num">{preferences.lineHeight.toFixed(2)}</span>
            </div>
            <input
              id="reader-line-height"
              type="range"
              min={1.65}
              max={2.25}
              step={0.05}
              value={preferences.lineHeight}
              onChange={(e) => onUpdatePreferences({ lineHeight: Number(e.target.value) })}
              className="w-full accent-[#1E3A8A]"
            />
          </div>

          <div>
            <span className="block mb-1.5">عرض الصفحة</span>
            <div className="grid grid-cols-3 gap-1.5">
              {widthOptions.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onUpdatePreferences({ pageWidth: w.id })}
                  className={`rounded border px-2 py-1.5 text-center cursor-pointer ${
                    preferences.pageWidth === w.id
                      ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                      : 'border-[#E4DDD0] bg-white text-[#44403C] dark:border-[#2E2A24] dark:bg-[#181613] dark:text-[#D6D3D1]'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer">
            <span>تمييز اسم المتحدث بلطف بجانب الحوار</span>
            <input
              type="checkbox"
              checked={preferences.showGentleSpeakerCue}
              onChange={(e) =>
                onUpdatePreferences({ showGentleSpeakerCue: e.target.checked })
              }
            />
          </label>
        </section>

        {/* Literary Translation Style */}
        <section className="space-y-2.5 border-t border-[#E4DDD0] pt-4 dark:border-[#2E2A24]">
          <h3 className="font-semibold text-[#1C1917] dark:text-[#EAE5DC]">
            مستوى الأسلوب الأدبي للترجمة
          </h3>
          <select
            aria-label="مستوى الأسلوب الأدبي"
            value={styleSettings.style}
            onChange={(e) => onStyleChange(e.target.value as TranslationStyle)}
            className="w-full rounded border border-[#D6CEBE] bg-white px-3 py-2 text-xs font-medium dark:border-[#3A352D] dark:bg-[#181613]"
          >
            {Object.entries(TRANSLATION_STYLE_LABELS).map(([k, info]) => (
              <option key={k} value={k}>
                {info.label} — {info.description}
              </option>
            ))}
          </select>

          <label className="flex items-center gap-2 text-[#57534E] dark:text-[#A8A29E] cursor-pointer">
            <input
              type="checkbox"
              checked={styleSettings.allowColloquial}
              onChange={(e) => onToggleColloquial(e.target.checked)}
            />
            <span>السماح باستخدام اللهجة العامية في الحوارات</span>
          </label>
        </section>

        {/* Reading Checkpoint (Anti-Spoiler) */}
        <section className="space-y-2 border-t border-[#E4DDD0] pt-4 dark:border-[#2E2A24]">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#14532D] dark:text-[#86EFAC]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>موضع القراءة (منع الحرق)</span>
            </span>
            <span className="font-mono-num font-semibold" data-testid="checkpoint-value">
              {checkpointOrder} / {totalSegments}
            </span>
          </div>
          <input
            aria-label="نقطة القراءة لمنع الحرق"
            data-testid="checkpoint-slider"
            type="range"
            min={1}
            max={Math.max(1, totalSegments)}
            value={checkpointOrder}
            onChange={(e) => onSetCheckpoint(Number(e.target.value))}
            className="w-full accent-[#14532D]"
          />
          <p className="text-[11px] text-[#78716C] dark:text-[#A8A29E]">
            لا يعرض المساعد الأدبي أو ملفات الشخصيات أو الأطلس أي معلومة بعد الموضع المحدد هنا.
          </p>
        </section>
      </div>
    </aside>
  );
};
