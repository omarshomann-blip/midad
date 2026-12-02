import React, { useState } from 'react';
import { BookOpen, ExternalLink, MapPin, Plus, ShieldCheck, User } from 'lucide-react';
import type { FilteredBookKnowledge } from '../engine/spoilerGuard';
import {
  GLOSSARY_CATEGORY_LABELS,
  type GlossaryCategory,
  type GlossaryTerm,
} from '../types/midad';

interface BookMemoryViewProps {
  knowledge: FilteredBookKnowledge;
  onInspectCharacter: (id: string) => void;
  onInspectPlace: (id: string) => void;
  onJumpToSegment: (segmentId: string) => void;
  onAddGlossaryTerm: (term: GlossaryTerm) => void;
}

type MemorySubTab = 'glossary' | 'characters' | 'places' | 'events';

export const BookMemoryView: React.FC<BookMemoryViewProps> = ({
  knowledge,
  onInspectCharacter,
  onInspectPlace,
  onJumpToSegment,
  onAddGlossaryTerm,
}) => {
  const [subTab, setSubTab] = useState<MemorySubTab>('glossary');
  const [showAddForm, setShowAddForm] = useState(false);
  const [origTerm, setOrigTerm] = useState('');
  const [arabTerm, setArabTerm] = useState('');
  const [pronunciation, setPronunciation] = useState('');
  const [category, setCategory] = useState<GlossaryCategory>('world_term');
  const [definition, setDefinition] = useState('');
  const [keepOriginal, setKeepOriginal] = useState(false);

  const handleAddTerm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!origTerm.trim() || !arabTerm.trim()) return;
    onAddGlossaryTerm({
      id: `term-custom-${Date.now()}`,
      originalTerm: origTerm.trim(),
      approvedArabic: arabTerm.trim(),
      pronunciation: pronunciation.trim() || undefined,
      category,
      documentedDefinition:
        definition.trim() || 'مصطلح مضاف إلى معجم الكتاب من المحرر.',
      firstAppearanceOrder: knowledge.checkpointOrder,
      occurrences: [],
      keepOriginalFictional: keepOriginal,
      literalTranslationPolicy: keepOriginal
        ? 'keep_original'
        : 'contextual_arabic',
    });
    setOrigTerm('');
    setArabTerm('');
    setPronunciation('');
    setDefinition('');
    setKeepOriginal(false);
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Header & Checkpoint Guard Notice */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4DDD0] pb-4 dark:border-[#2E2A24]">
        <div>
          <h1 className="font-editorial-ar text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
            معجم الكتاب وذاكرته المعرفية
          </h1>
          <p className="mt-1 text-sm text-[#57534E] dark:text-[#A8A29E]">
            كل معلومة هنا مستخرجة بأدلة نصية ومقيدة بنقطة القراءة الحالية (#{knowledge.checkpointOrder}).
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#14532D] dark:text-[#86EFAC]">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>
            محجوب لمنع الحرق: {knowledge.hiddenCounts.characters} شخصية ·{' '}
            {knowledge.hiddenCounts.places} مكان ·{' '}
            {knowledge.hiddenCounts.events} حدث
          </span>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E4DDD0] pb-3 dark:border-[#2E2A24]">
        {(
          [
            { id: 'glossary', label: `المعجم المركزي (${knowledge.glossary.length})` },
            { id: 'characters', label: `الشخصيات (${knowledge.characters.length})` },
            { id: 'places', label: `الأماكن (${knowledge.places.length})` },
            { id: 'events', label: `الخط الزمني للأحداث (${knowledge.events.length})` },
          ] as { id: MemorySubTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
              subTab === tab.id
                ? 'bg-[#1E3A8A] text-white dark:bg-[#2563EB]'
                : 'bg-[#F3EFE7] text-[#44403C] hover:bg-[#EBE6DF] dark:bg-[#1E1C18] dark:text-[#D6D3D1]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Glossary Tab */}
      {subTab === 'glossary' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7] dark:border-[#3A352D] dark:bg-[#1C1A17] dark:text-[#F5F2EB] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>إضافة مصطلح إلى المعجم</span>
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleAddTerm}
              className="grid gap-3 rounded-lg border border-[#D6CEBE] bg-white p-4 sm:grid-cols-2 dark:border-[#3A352D] dark:bg-[#181613]"
            >
              <div>
                <label className="block text-xs font-medium mb-1">الاسم الأصلي</label>
                <input
                  type="text"
                  required
                  value={origTerm}
                  onChange={(e) => setOrigTerm(e.target.value)}
                  placeholder="مثال: Aethelor"
                  className="w-full rounded border border-[#D6CEBE] px-3 py-1.5 text-sm dark:border-[#3A352D] dark:bg-[#121110]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">المقابل العربي المعتمد</label>
                <input
                  type="text"
                  required
                  value={arabTerm}
                  onChange={(e) => setArabTerm(e.target.value)}
                  placeholder="مثال: أثيلور"
                  className="w-full rounded border border-[#D6CEBE] px-3 py-1.5 text-sm dark:border-[#3A352D] dark:bg-[#121110]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">التصنيف</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as GlossaryCategory)}
                  className="w-full rounded border border-[#D6CEBE] px-3 py-1.5 text-sm dark:border-[#3A352D] dark:bg-[#121110]"
                >
                  {Object.entries(GLOSSARY_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">النطق (اختياري)</label>
                <input
                  type="text"
                  value={pronunciation}
                  onChange={(e) => setPronunciation(e.target.value)}
                  placeholder="مثال: أَثيلُور"
                  className="w-full rounded border border-[#D6CEBE] px-3 py-1.5 text-sm dark:border-[#3A352D] dark:bg-[#121110]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">التعريف الموثق من النص</label>
                <input
                  type="text"
                  value={definition}
                  onChange={(e) => setDefinition(e.target.value)}
                  className="w-full rounded border border-[#D6CEBE] px-3 py-1.5 text-sm dark:border-[#3A352D] dark:bg-[#121110]"
                />
              </div>
              <div className="sm:col-span-2 flex items-center justify-between">
                <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keepOriginal}
                    onChange={(e) => setKeepOriginal(e.target.checked)}
                  />
                  <span>كلمة بلغة خيالية (الاحتفاظ باللفظ الأصلي دون اختلاق معنى)</span>
                </label>
                <button
                  type="submit"
                  className="rounded bg-[#1E3A8A] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#172D6B] cursor-pointer"
                >
                  حفظ في المعجم
                </button>
              </div>
            </form>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {knowledge.glossary.map((term) => (
              <div
                key={term.id}
                className="rounded-lg border border-[#E4DDD0] bg-white/80 p-4 dark:border-[#2E2A24] dark:bg-[#181613]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-editorial-ar text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                      {term.approvedArabic}
                    </h3>
                    <p className="font-editorial-en text-xs text-[#57534E] dark:text-[#A8A29E]">
                      {term.originalTerm}
                      {term.pronunciation ? ` · النطق: ${term.pronunciation}` : ''}
                    </p>
                  </div>
                  <span className="text-xs text-[#1E3A8A] dark:text-[#93C5FD]">
                    {GLOSSARY_CATEGORY_LABELS[term.category]}
                  </span>
                </div>
                <p className="mt-2 text-sm text-[#44403C] dark:text-[#D6D3D1]">
                  {term.documentedDefinition}
                </p>
                {term.translatorNotes && (
                  <p className="mt-1.5 text-xs text-[#854D0E] dark:text-[#FBBF24]">
                    ملاحظة المترجم: {term.translatorNotes}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E4DDD0]/70 pt-2 text-xs text-[#78716C] dark:border-[#2E2A24] dark:text-[#A8A29E]">
                  <span>أول ظهور: #{term.firstAppearanceOrder}</span>
                  <span>·</span>
                  <span>التكرارات المتاحة ({term.occurrences.length}):</span>
                  {term.occurrences.map((occ, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onJumpToSegment(occ.segmentId)}
                      className="text-[#1E3A8A] hover:underline dark:text-[#93C5FD] cursor-pointer"
                    >
                      #{occ.order}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Characters Tab */}
      {subTab === 'characters' && (
        <div className="grid gap-4 md:grid-cols-2">
          {knowledge.characters.map((ch) => (
            <div
              key={ch.id}
              className="rounded-lg border border-[#E4DDD0] bg-white/80 p-5 dark:border-[#2E2A24] dark:bg-[#181613]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-editorial-ar text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                    {ch.name}
                  </h3>
                  <p className="font-editorial-en text-xs text-[#78716C] dark:text-[#A8A29E]">
                    {ch.originalName} · أول ظهور: المقطع #{ch.firstAppearanceOrder}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onInspectCharacter(ch.id)}
                  className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] px-2.5 py-1 text-xs font-medium text-[#1E3A8A] hover:bg-[#F3EFE7] dark:border-[#3A352D] dark:text-[#93C5FD] cursor-pointer"
                >
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>فتح الملف الكامل</span>
                </button>
              </div>
              <p className="mt-2.5 text-sm text-[#44403C] dark:text-[#D6D3D1]">
                {ch.identitySummary}
              </p>
              {ch.derivedStyleProfile && (
                <p className="mt-2 text-xs text-[#57534E] dark:text-[#A8A29E]">
                  أسلوب الحديث: {ch.derivedStyleProfile.toneOfSpeech} ·{' '}
                  {ch.derivedStyleProfile.sentenceLength}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-3 text-xs text-[#78716C] dark:text-[#A8A29E]">
                <span>الأفعال: {ch.actions.length}</span>
                <span>·</span>
                <span>العلاقات: {ch.relationships.length}</span>
                <span>·</span>
                <span>الأماكن: {ch.placesVisited.length}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Places Tab */}
      {subTab === 'places' && (
        <div className="grid gap-4 md:grid-cols-2">
          {knowledge.places.map((pl) => (
            <div
              key={pl.id}
              className="rounded-lg border border-[#E4DDD0] bg-white/80 p-5 dark:border-[#2E2A24] dark:bg-[#181613]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-editorial-ar text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                    {pl.name}
                  </h3>
                  <p className="text-xs text-[#78716C] dark:text-[#A8A29E]">
                    {pl.originalName} · {pl.siteType} · {pl.region}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onInspectPlace(pl.id)}
                  className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] px-2.5 py-1 text-xs font-medium text-[#854D0E] hover:bg-[#F3EFE7] dark:border-[#3A352D] dark:text-[#FBBF24] cursor-pointer"
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>تفاصيل المكان</span>
                </button>
              </div>
              {pl.descriptions[0] && (
                <p className="mt-2.5 text-sm text-[#44403C] dark:text-[#D6D3D1]">
                  {pl.descriptions[0].text}
                </p>
              )}
              {pl.mapPosition && (
                <p className="mt-2 text-xs text-[#57534E] dark:text-[#A8A29E]">
                  حالة الموقع الجغرافي:{' '}
                  {pl.mapPosition.certainty === 'confirmed'
                    ? 'موقع مؤكد على الخريطة'
                    : 'موقع تقريبي غير مؤكد'}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Events Timeline Tab */}
      {subTab === 'events' && (
        <ol className="space-y-3">
          {knowledge.events.map((evt) => (
            <li
              key={evt.id}
              className="rounded-lg border border-[#E4DDD0] bg-white/80 p-4 dark:border-[#2E2A24] dark:bg-[#181613]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-editorial-ar text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                  {evt.sequenceOrder}. {evt.title}
                </h3>
                <button
                  type="button"
                  onClick={() => onJumpToSegment(evt.sourceSegmentId)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A8A] hover:underline dark:text-[#93C5FD] cursor-pointer"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>المقطع الداعم ({evt.sourceSegmentId})</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
              <p className="mt-1.5 text-sm text-[#44403C] dark:text-[#D6D3D1]">
                {evt.description}
              </p>
              <div className="mt-2 flex flex-wrap gap-2 text-xs text-[#78716C] dark:text-[#A8A29E]">
                <span>الشخصيات: {evt.characterNames.join('، ')}</span>
                {evt.placeName && (
                  <>
                    <span>·</span>
                    <span>المكان: {evt.placeName}</span>
                  </>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};
