import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  Globe2,
  Map as MapIcon,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { FilteredBookKnowledge } from '../engine/spoilerGuard';
import { TolkienAtlasView } from './TolkienAtlasView';

interface GeographicalAtlasViewProps {
  bookTitle: string;
  mapImageUrl?: string;
  mapTitle?: string;
  hasReliableMap: boolean;
  knowledge: FilteredBookKnowledge;
  selectedPlaceId: string | null;
  onSelectPlace: (placeId: string) => void;
  onInspectPlaceDrawer: (placeId: string) => void;
  onJumpToSegment: (segmentId: string) => void;
  onReturnToReader: () => void;
  onUploadCustomMap: (dataUrl: string, title: string) => void;
}

export const GeographicalAtlasView: React.FC<GeographicalAtlasViewProps> = ({
  bookTitle,
  mapImageUrl,
  mapTitle,
  hasReliableMap,
  knowledge,
  selectedPlaceId,
  onSelectPlace,
  onInspectPlaceDrawer,
  onJumpToSegment,
  onReturnToReader,
  onUploadCustomMap,
}) => {
  const [atlasDomain, setAtlasDomain] = useState<'tolkien' | 'book'>('tolkien');
  const [viewMode, setViewMode] = useState<'illustrated' | 'schematic'>(
    hasReliableMap && mapImageUrl ? 'illustrated' : 'schematic'
  );
  const [showSidebar, setShowSidebar] = useState(true);
  const [imgFailed, setImgFailed] = useState(false);
  const longPressTimer = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleLongPress = (placeId: string) => {
    if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
    longPressTimer.current = window.setTimeout(() => {
      onInspectPlaceDrawer(placeId);
      longPressTimer.current = null;
    }, 450);
  };

  const cancelLongPress = () => {
    if (longPressTimer.current) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const handleMapUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadCustomMap(reader.result, file.name);
        setImgFailed(false);
        setViewMode('illustrated');
      }
    };
    reader.readAsDataURL(file);
  };

  const mappedPlaces = knowledge.places.filter((p) => p.mapPosition);
  const selectedPlace =
    knowledge.places.find((p) => p.id === selectedPlaceId) ??
    knowledge.places[0] ??
    null;

  const selectedPlaceEvents = selectedPlace
    ? knowledge.events.filter((e) => e.placeId === selectedPlace.id)
    : [];

  return (
    <div className="space-y-5" data-testid="geographical-atlas">
      {/* Atlas Domain Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#D6CEBE] bg-[#F3EFE7] px-4 py-2.5 dark:border-[#3A352D] dark:bg-[#1B1915]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="atlas-domain-tolkien-btn"
            onClick={() => setAtlasDomain('tolkien')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              atlasDomain === 'tolkien'
                ? 'bg-[#7C2D12] text-white shadow-sm'
                : 'bg-white text-[#2B1D0F] hover:bg-[#EFE4CA] dark:bg-[#121110] dark:text-[#EAE5DC]'
            }`}
          >
            <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>أطلس عالم تولكين التفاعلي (الأرض الوسطى والعصور)</span>
          </button>
          <button
            type="button"
            data-testid="atlas-domain-book-btn"
            onClick={() => setAtlasDomain('book')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              atlasDomain === 'book'
                ? 'bg-[#1E3A8A] text-white shadow-sm'
                : 'bg-white text-[#2B1D0F] hover:bg-[#EFE4CA] dark:bg-[#121110] dark:text-[#EAE5DC]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>أطلس الكتاب المقروء ({bookTitle})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onReturnToReader}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#EFE4CA] dark:border-[#3A352D] dark:bg-[#121110] dark:text-[#F5F2EB] cursor-pointer"
        >
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span>العودة للقارئ الأدبي</span>
        </button>
      </div>

      {atlasDomain === 'tolkien' ? (
        <TolkienAtlasView />
      ) : (
        <>
          {/* Book Atlas Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4DDD0] pb-4 dark:border-[#2E2A24]">
            <div>
              <h1 className="font-editorial-ar text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                الأطلس الجغرافي للكتاب — {bookTitle}
              </h1>
              <p className="mt-1 text-xs text-[#57534E] dark:text-[#A8A29E]">
                يعرض فقط المواقع ومسارات التنقل التي ظهرت حتى موضع القراءة (#{knowledge.checkpointOrder}).
              </p>
            </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center rounded-md border border-[#D6CEBE] bg-[#F3EFE7] p-1 dark:border-[#3A352D] dark:bg-[#1E1C18]">
            <button
              type="button"
              onClick={() => setViewMode('illustrated')}
              disabled={!mapImageUrl}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                viewMode === 'illustrated'
                  ? 'bg-white text-[#1C1917] shadow-sm dark:bg-[#121110] dark:text-[#F5F2EB]'
                  : 'text-[#57534E] dark:text-[#A8A29E]'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>الخريطة الأصلية</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('schematic')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'schematic'
                  ? 'bg-white text-[#1C1917] shadow-sm dark:bg-[#121110] dark:text-[#F5F2EB]'
                  : 'text-[#57534E] dark:text-[#A8A29E]'
              }`}
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>التصور التخطيطي</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowSidebar((v) => !v)}
            data-testid="atlas-toggle-sidebar-btn"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7] dark:border-[#3A352D] dark:bg-[#181613] dark:text-[#F5F2EB] cursor-pointer"
          >
            {showSidebar ? (
              <>
                <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
                <span>إخفاء القائمة الجانبية</span>
              </>
            ) : (
              <>
                <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>إظهار قائمة الأماكن</span>
              </>
            )}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleMapUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7] dark:border-[#3A352D] dark:bg-[#181613] dark:text-[#F5F2EB] cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>إرفاق خريطة</span>
          </button>

          <button
            type="button"
            onClick={onReturnToReader}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1E3A8A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#172D6B] cursor-pointer"
          >
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>العودة لموضع القراءة (#{knowledge.checkpointOrder})</span>
          </button>
        </div>
      </div>

      {/* Legend & Spoiler Guard Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#E4DDD0] bg-[#F7F4EE] px-4 py-2 text-xs dark:border-[#2E2A24] dark:bg-[#181613]">
        <div className="flex flex-wrap items-center gap-5">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#14532D] dark:text-[#86EFAC]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>أماكن محجوبة بعد موضع القراءة: {knowledge.hiddenCounts.places}</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-sm bg-[#1E3A8A]" aria-hidden="true" />
            <span>موقع مؤكد</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-full border-2 border-dashed border-[#9A3412]" aria-hidden="true" />
            <span>موقع تقريبي / غير مؤكد</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-0.5 w-5 bg-[#854D0E]" aria-hidden="true" />
            <span>مسار حركة موثق</span>
          </span>
        </div>
        <span className="text-[#78716C] dark:text-[#A8A29E]">
          انقر لاختيار المكان أو اضغط مطولًا لفتح ملفه الكامل
        </span>
      </div>

      {/* Main Layout: Dominant Map Canvas + Collapsible Places Sidebar */}
      <div
        className={`grid gap-6 ${
          showSidebar ? 'lg:grid-cols-[1fr_320px]' : 'grid-cols-1'
        }`}
      >
        <div className="space-y-5">
          {viewMode === 'illustrated' && mapImageUrl && !imgFailed ? (
            <div className="relative overflow-hidden rounded-lg border border-[#D6CEBE] bg-[#EBE6DF] dark:border-[#3A352D] dark:bg-[#1C1A17]">
              <img
                src={mapImageUrl}
                alt={mapTitle || 'خريطة الكتاب الأصلية'}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="block w-full h-auto max-h-[640px] object-cover"
              />

              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full"
                aria-hidden="true"
              >
                {knowledge.movements.map((mov) => {
                  const from = mappedPlaces.find((p) => p.id === mov.fromPlaceId);
                  const to = mappedPlaces.find((p) => p.id === mov.toPlaceId);
                  if (!from?.mapPosition || !to?.mapPosition) return null;
                  return (
                    <line
                      key={mov.id}
                      x1={from.mapPosition.x}
                      y1={from.mapPosition.y}
                      x2={to.mapPosition.x}
                      y2={to.mapPosition.y}
                      stroke="#854D0E"
                      strokeWidth="0.65"
                      strokeDasharray="1.8 1.2"
                    />
                  );
                })}
              </svg>

              {mappedPlaces.map((pl) => {
                const pos = pl.mapPosition!;
                const isConfirmed = pos.certainty === 'confirmed';
                const isSelected = selectedPlace?.id === pl.id;
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => onSelectPlace(pl.id)}
                    onPointerDown={() => handleLongPress(pl.id)}
                    onPointerUp={cancelLongPress}
                    onPointerLeave={cancelLongPress}
                    style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 transition-transform hover:scale-105 cursor-pointer ${
                      isSelected ? 'scale-110 z-20' : 'z-10'
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 items-center justify-center shadow-md ${
                        isConfirmed
                          ? 'rounded-md bg-[#1E3A8A] text-white'
                          : 'rounded-full border-2 border-dashed border-[#9A3412] bg-[#FBF9F5] text-[#9A3412]'
                      }`}
                    >
                      <MapPin className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="rounded bg-[#1C1917]/85 px-2 py-0.5 text-[11px] font-medium text-white whitespace-nowrap shadow">
                      {pl.name} ({isConfirmed ? 'مؤكد' : 'تقريبي'})
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-lg border border-[#D6CEBE] bg-[#F7F4EE] p-6 dark:border-[#3A352D] dark:bg-[#181613]">
              <p className="mb-4 text-xs text-[#57534E] dark:text-[#A8A29E]">
                تمثيل تخطيطي للعلاقات المكانية المستخرجة من النص دون اختلاق إحداثيات دقيقة غير موثقة:
              </p>
              {knowledge.places.length > 0 ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {knowledge.places.map((pl) => {
                    const isConfirmed = pl.mapPosition?.certainty === 'confirmed';
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => onSelectPlace(pl.id)}
                        onPointerDown={() => handleLongPress(pl.id)}
                        onPointerUp={cancelLongPress}
                        onPointerLeave={cancelLongPress}
                        className={`text-right rounded-lg p-4 transition-colors cursor-pointer ${
                          isConfirmed
                            ? 'border border-[#1E3A8A]/40 bg-white dark:bg-[#121110]'
                            : 'border border-dashed border-[#9A3412]/50 bg-[#FBF9F5] dark:bg-[#141210]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-editorial-ar text-lg font-bold">
                            {pl.name}
                          </span>
                          <span className="text-xs font-medium">
                            {isConfirmed ? 'مؤكد' : 'تقريبي / غير مؤكد'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#78716C] dark:text-[#A8A29E]">
                          {pl.region} · {pl.siteType}
                        </p>
                        {pl.geographicRelations[0] && (
                          <p className="mt-2 text-xs text-[#44403C] dark:text-[#D6D3D1]">
                            {pl.geographicRelations[0].relation}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-[#78716C] dark:text-[#A8A29E]">
                  لم تُكتشف أماكن جغرافية موثقة حتى موضع القراءة الحالي (#{knowledge.checkpointOrder}).
                </p>
              )}
            </div>
          )}

          {/* Selected Place Detail Strip below Map */}
          {selectedPlace && (
            <section
              data-testid="atlas-selected-place-card"
              className="rounded-lg border border-[#E4DDD0] bg-white p-5 dark:border-[#2E2A24] dark:bg-[#181613]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4DDD0] pb-3 dark:border-[#2E2A24]">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-editorial-ar text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                      {selectedPlace.name}
                    </h2>
                    <span className="text-xs text-[#78716C] dark:text-[#A8A29E]">
                      {selectedPlace.siteType} · {selectedPlace.region} ·{' '}
                      {selectedPlace.mapPosition?.certainty === 'confirmed'
                        ? 'موقع مؤكد'
                        : 'موقع تقريبي'}
                    </span>
                  </div>
                  {selectedPlace.mapPosition?.basisNote && (
                    <p className="mt-1 text-xs text-[#57534E] dark:text-[#A8A29E]">
                      أساس التموضع: {selectedPlace.mapPosition.basisNote}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onInspectPlaceDrawer(selectedPlace.id)}
                  className="rounded border border-[#D6CEBE] px-3 py-1.5 text-xs font-medium text-[#1E3A8A] hover:bg-[#F3EFE7] dark:border-[#3A352D] dark:text-[#93C5FD] cursor-pointer"
                >
                  فتح الملف الكامل للمكان
                </button>
              </div>

              <div className="mt-4 grid gap-5 md:grid-cols-3 text-xs">
                <div className="space-y-1.5">
                  <h3 className="font-semibold text-[#78716C] dark:text-[#A8A29E]">
                    الوصف والمعلومات الموثقة
                  </h3>
                  {selectedPlace.descriptions.length > 0 ? (
                    selectedPlace.descriptions.map((d, i) => (
                      <p key={i} className="leading-relaxed text-[#1C1917] dark:text-[#EAE5DC]">
                        {d.text}
                      </p>
                    ))
                  ) : (
                    <p className="text-[#78716C]">لا يوجد وصف تفصيلي حتى الآن.</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <h3 className="font-semibold text-[#78716C] dark:text-[#A8A29E]">
                    الشخصيات والأحداث المرتبطة ({selectedPlaceEvents.length})
                  </h3>
                  {selectedPlace.charactersArrived.length > 0 && (
                    <p className="text-[#1C1917] dark:text-[#EAE5DC]">
                      الشخصيات:{' '}
                      {selectedPlace.charactersArrived
                        .map((c) => c.characterName)
                        .join('، ')}
                    </p>
                  )}
                  {selectedPlaceEvents.map((evt) => (
                    <p key={evt.id} className="text-[#57534E] dark:text-[#A8A29E]">
                      • {evt.title}
                    </p>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <h3 className="font-semibold text-[#78716C] dark:text-[#A8A29E]">
                    المقاطع التي ذكرته
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {selectedPlace.sourceRefs.map((ref, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onJumpToSegment(ref.segmentId)}
                        className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1 font-medium text-[#1E3A8A] hover:bg-[#EBE6DF] dark:border-[#3A352D] dark:bg-[#121110] dark:text-[#93C5FD] cursor-pointer"
                      >
                        <BookOpen className="h-3 w-3" aria-hidden="true" />
                        <span>فتح المقطع #{ref.order}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Collapsible Sidebar */}
        {showSidebar && (
          <div className="space-y-5" data-testid="atlas-sidebar">
            <div className="rounded-lg border border-[#E4DDD0] bg-white/80 p-4 dark:border-[#2E2A24] dark:bg-[#181613]">
              <h2 className="font-editorial-ar text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                الأماكن المكتشفة ({knowledge.places.length})
              </h2>
              <ul className="mt-3 space-y-2">
                {knowledge.places.map((pl) => (
                  <li key={pl.id}>
                    <button
                      type="button"
                      onClick={() => onSelectPlace(pl.id)}
                      onPointerDown={() => handleLongPress(pl.id)}
                      onPointerUp={cancelLongPress}
                      onPointerLeave={cancelLongPress}
                      className={`w-full rounded border p-2.5 text-right text-xs transition-colors cursor-pointer ${
                        selectedPlace?.id === pl.id
                          ? 'border-[#1E3A8A] bg-[#F3EFE7] dark:border-[#93C5FD] dark:bg-[#1E1C18]'
                          : 'border-[#E4DDD0] hover:bg-[#F7F4EE] dark:border-[#2E2A24] dark:hover:bg-[#1F1C18]'
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span>{pl.name}</span>
                        <span className="text-[#78716C] dark:text-[#A8A29E]">
                          {pl.mapPosition?.certainty === 'confirmed' ? 'مؤكد' : 'تقريبي'}
                        </span>
                      </div>
                      <p className="mt-1 text-[#57534E] dark:text-[#A8A29E]">
                        {pl.region} · أول ظهور #{pl.firstAppearanceOrder}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-lg border border-[#E4DDD0] bg-white/80 p-4 dark:border-[#2E2A24] dark:bg-[#181613]">
              <h2 className="font-editorial-ar text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                مسارات التنقل الموثقة ({knowledge.movements.length})
              </h2>
              {knowledge.movements.length > 0 ? (
                <ul className="mt-3 space-y-2.5 text-xs">
                  {knowledge.movements.map((mov) => {
                    const fromName =
                      knowledge.places.find((p) => p.id === mov.fromPlaceId)?.name ??
                      mov.fromPlaceId;
                    const toName =
                      knowledge.places.find((p) => p.id === mov.toPlaceId)?.name ??
                      mov.toPlaceId;
                    return (
                      <li
                        key={mov.id}
                        className="rounded border border-[#E4DDD0] p-2.5 dark:border-[#2E2A24]"
                      >
                        <p className="font-semibold text-[#1C1917] dark:text-[#EAE5DC]">
                          {mov.characterName}: {fromName} ← {toName}
                        </p>
                        <button
                          type="button"
                          onClick={() => onJumpToSegment(mov.sourceSegmentId)}
                          className="mt-1 text-[#1E3A8A] hover:underline dark:text-[#93C5FD] cursor-pointer"
                        >
                          الانتقال إلى الدليل النصي
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-[#78716C] dark:text-[#A8A29E]">
                  لم تتحرك الشخصيات بين مواقع مختلفة حتى موضع القراءة الحالي (#{knowledge.checkpointOrder}).
                </p>
              )}
            </div>
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
};
