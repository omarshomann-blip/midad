import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Compass,
  Crosshair,
  Layers,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Users,
} from 'lucide-react';
import { TOLKIEN_ERAS, TOLKIEN_PLACES } from '../data/tolkienAtlasData';
import {
  filterTolkienPlacesByEraAndWork,
  getSuggestedZoomForTier,
  getZoomTier,
  ZOOM_TIER_META,
} from '../engine/tolkienAtlasEngine';
import {
  TOLKIEN_CATEGORY_LABELS,
  TOLKIEN_WORK_LABELS,
  type TolkienEraId,
  type TolkienPlace,
  type TolkienPlaceCategory,
  type TolkienWorkId,
} from '../types/tolkienAtlas';
import { TolkienAtlasCanvas } from './TolkienAtlasCanvas';

const ERA_ORDER: TolkienEraId[] = [
  'third_age',
  'second_age_numenor',
  'first_age_beleriand',
  'aman_valinor',
];

const WORK_ORDER: TolkienWorkId[] = ['all', 'hobbit', 'lotr', 'silmarillion'];

export const TolkienAtlasView: React.FC = () => {
  const [era, setEra] = useState<TolkienEraId>('third_age');
  const [workFilter, setWorkFilter] = useState<TolkienWorkId>('all');
  const [categoryFilter, setCategoryFilter] = useState<TolkienPlaceCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSidebar, setShowSidebar] = useState(true);
  const [currentZoom, setCurrentZoom] = useState(1);

  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>('ta-the-shire');
  const [focusRequest, setFocusRequest] = useState<{
    x: number;
    y: number;
    zoom: number;
    nonce: number;
  } | null>(null);

  const eraMeta = TOLKIEN_ERAS[era];

  const filteredPlaces = useMemo(
    () =>
      filterTolkienPlacesByEraAndWork({
        places: TOLKIEN_PLACES,
        era,
        workFilter,
        categoryFilter,
        searchQuery,
      }),
    [era, workFilter, categoryFilter, searchQuery]
  );

  const selectedPlace = useMemo(
    () =>
      filteredPlaces.find((p) => p.id === selectedPlaceId) ??
      filteredPlaces[0] ??
      null,
    [filteredPlaces, selectedPlaceId]
  );

  const handleSelectEra = (nextEra: TolkienEraId) => {
    setEra(nextEra);
    setSearchQuery('');
    setCategoryFilter('all');
    // Keep sensible default work filter per era
    if (nextEra === 'first_age_beleriand' || nextEra === 'aman_valinor') {
      setWorkFilter('silmarillion');
    } else if (nextEra === 'third_age' && workFilter === 'silmarillion') {
      setWorkFilter('all');
    } else if (nextEra === 'second_age_numenor') {
      setWorkFilter('all');
    }
    const firstInEra = TOLKIEN_PLACES.find((p) => p.era === nextEra);
    setSelectedPlaceId(firstInEra?.id ?? null);
    setFocusRequest(null);
  };

  const handleFocusPlace = (place: TolkienPlace, targetZoom?: number) => {
    setSelectedPlaceId(place.id);
    const desiredZoom =
      targetZoom ?? Math.max(getSuggestedZoomForTier(place.minZoomTier), 2.8);
    setFocusRequest({
      x: place.x,
      y: place.y,
      zoom: desiredZoom,
      nonce: Date.now(),
    });
  };

  const activeTier = getZoomTier(currentZoom);

  return (
    <div className="space-y-3 sm:space-y-5" data-testid="tolkien-atlas-view">
      {/* Header & Era Layer Switcher */}
      <div className="flex flex-col gap-2.5 sm:gap-4 border-b border-[#E4DDD0] pb-3 sm:pb-4 dark:border-[#2E2A24]">
        <div className="flex flex-wrap items-start justify-between gap-2.5 sm:gap-4">
          <div className="min-w-0">
            <h1 className="font-editorial-ar text-lg sm:text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
              أطلس عالم تولكين التفاعلي — {eraMeta.titleAr}
            </h1>
            <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-[#57534E] dark:text-[#A8A29E] line-clamp-2 sm:line-clamp-none">
              {eraMeta.historicalNote}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowSidebar((v) => !v)}
            data-testid="tolkien-toggle-sidebar-btn"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white px-2.5 py-1 sm:px-3 sm:py-1.5 text-[11px] sm:text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7] dark:border-[#3A352D] dark:bg-[#181613] dark:text-[#F5F2EB] shrink-0 cursor-pointer"
          >
            {showSidebar ? (
              <>
                <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
                <span>إخفاء فهرس الأماكن</span>
              </>
            ) : (
              <>
                <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>إظهار فهرس الأماكن ({filteredPlaces.length})</span>
              </>
            )}
          </button>
        </div>

        {/* Historical Era / Separate Maps Selector */}
        <div
          role="tablist"
          aria-label="طبقات العصور التاريخية في عالم تولكين"
          className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 sm:pb-0"
        >
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E5738] dark:text-[#C5B08A] shrink-0">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>الخرائط التاريخية المستقلة:</span>
          </span>
          {ERA_ORDER.map((eraId) => {
            const meta = TOLKIEN_ERAS[eraId];
            const isActive = era === eraId;
            return (
              <button
                key={eraId}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`era-tab-${eraId}`}
                onClick={() => handleSelectEra(eraId)}
                className={`rounded-md border px-2.5 py-1 sm:px-3 sm:py-1.5 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-[#7C2D12] bg-[#7C2D12] text-white shadow-sm'
                    : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#2B1D0F] hover:bg-[#EFE4CA] dark:border-[#3A352D] dark:bg-[#181613] dark:text-[#EAE5DC] dark:hover:bg-[#24201A]'
                }`}
              >
                {meta.titleAr}
              </button>
            );
          })}
        </div>

        {/* Literary Works & Search Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 rounded-lg border border-[#E4DDD0] bg-[#F7F4EE] px-3 py-2 sm:px-4 sm:py-2.5 text-xs dark:border-[#2E2A24] dark:bg-[#181613]">
          <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 sm:gap-2 overflow-x-auto">
            <span className="font-semibold text-[#57534E] dark:text-[#A8A29E] whitespace-nowrap shrink-0">
              العمل:
            </span>
            {WORK_ORDER.map((wId) => (
              <button
                key={wId}
                type="button"
                data-testid={`work-filter-${wId}`}
                onClick={() => setWorkFilter(wId)}
                className={`rounded border px-2 py-0.5 sm:px-2.5 sm:py-1 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  workFilter === wId
                    ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                    : 'border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#EFE4CA] dark:border-[#3A352D] dark:bg-[#121110] dark:text-[#EAE5DC]'
                }`}
              >
                {TOLKIEN_WORK_LABELS[wId]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-[10px] sm:text-[11px] text-[#57534E] dark:text-[#A8A29E]">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rotate-45 bg-[#7C2D12]" aria-hidden="true" />
              <span>مؤكد</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full border-2 border-dashed border-[#9A3412]"
                aria-hidden="true"
              />
              <span>تقريبي</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-[#2B5B78]" aria-hidden="true" />
              <span>أنهار</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-0.5 w-4 border-b border-dashed border-[#6D3F1A]"
                aria-hidden="true"
              />
              <span>طرق تاريخية</span>
            </span>
          </div>
        </div>
      </div>

      {/* Main Layout: Dominant Map Canvas + Collapsible Places Index */}
      <div
        className={`grid gap-6 ${
          showSidebar ? 'lg:grid-cols-[1fr_340px]' : 'grid-cols-1'
        }`}
      >
        <div className="space-y-5 min-w-0">
          <TolkienAtlasCanvas
            era={era}
            filteredPlaces={filteredPlaces}
            selectedPlaceId={selectedPlace?.id ?? null}
            onSelectPlace={(pl) => setSelectedPlaceId(pl.id)}
            focusRequest={focusRequest}
            onZoomChangeExternal={setCurrentZoom}
          />

          {/* Selected Location Archival Inspector Card */}
          {selectedPlace && (
            <section
              data-testid="tolkien-selected-place-card"
              className="rounded-lg border border-[#D6CEBE] bg-white p-5 shadow-sm dark:border-[#2E2A24] dark:bg-[#181613]"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4DDD0] pb-4 dark:border-[#2E2A24]">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-editorial-ar text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                      {selectedPlace.nameAr}
                    </h2>
                    <span className="font-editorial-en text-sm text-[#6E5738] dark:text-[#C5B08A]">
                      {selectedPlace.nameEn}
                      {selectedPlace.elvishName ? ` · ${selectedPlace.elvishName}` : ''}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#57534E] dark:text-[#A8A29E]">
                    <span>{TOLKIEN_CATEGORY_LABELS[selectedPlace.category]}</span>
                    <span>·</span>
                    <span>{selectedPlace.regionLabel}</span>
                    <span>·</span>
                    {selectedPlace.certainty === 'confirmed' ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#14532D] dark:text-[#86EFAC]">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>موقع مؤكد في خرائط تولكين</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#9A3412] dark:text-[#FDBA74]">
                        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>موقع تقريبي</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleFocusPlace(selectedPlace)}
                    data-testid="tolkien-focus-selected-btn"
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#7C2D12] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#61220D] cursor-pointer"
                  >
                    <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>تركيز وتكبير على الموقع</span>
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-5 md:grid-cols-3 text-xs">
                <div className="space-y-2">
                  <h3 className="font-semibold text-[#6E5738] dark:text-[#C5B08A]">
                    الوصف الجغرافي والتاريخي
                  </h3>
                  <p className="leading-relaxed text-[#1C1917] dark:text-[#EAE5DC]">
                    {selectedPlace.description}
                  </p>
                  <p className="rounded border border-[#E4DDD0] bg-[#FBF9F5] p-2 text-[11px] text-[#57534E] dark:border-[#2E2A24] dark:bg-[#121110] dark:text-[#A8A29E]">
                    <strong>الدقة والمصدر:</strong> {selectedPlace.accuracyNote} (
                    {selectedPlace.sourceReference})
                  </p>
                </div>

                <div className="space-y-2">
                  <h3 className="inline-flex items-center gap-1.5 font-semibold text-[#6E5738] dark:text-[#C5B08A]">
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>أبرز الأحداث المرتبطة</span>
                  </h3>
                  <ul className="space-y-1.5 text-[#1C1917] dark:text-[#EAE5DC]">
                    {selectedPlace.keyEvents.map((evt, idx) => (
                      <li key={idx} className="leading-relaxed">
                        • {evt}
                      </li>
                    ))}
                  </ul>
                  <p className="pt-1 text-[11px] text-[#78716C] dark:text-[#A8A29E]">
                    الأعمال:{' '}
                    {selectedPlace.works.map((w) => TOLKIEN_WORK_LABELS[w]).join(' · ')}
                  </p>
                </div>

                <div className="space-y-2">
                  <h3 className="inline-flex items-center gap-1.5 font-semibold text-[#6E5738] dark:text-[#C5B08A]">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>الشخصيات المرتبطة ومستوى التكبير</span>
                  </h3>
                  {selectedPlace.notableCharacters.length > 0 ? (
                    <p className="leading-relaxed text-[#1C1917] dark:text-[#EAE5DC]">
                      {selectedPlace.notableCharacters.join('، ')}
                    </p>
                  ) : (
                    <p className="text-[#78716C] dark:text-[#A8A29E]">
                      معلم جغرافي رئيسي عام.
                    </p>
                  )}
                  <p className="text-[11px] text-[#57534E] dark:text-[#A8A29E]">
                    يظهر تلقائيًا بدءًا من المستوى {selectedPlace.minZoomTier} (
                    {ZOOM_TIER_META[selectedPlace.minZoomTier].labelAr}).
                  </p>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Collapsible Search & Places Sidebar */}
        {showSidebar && (
          <aside
            data-testid="tolkien-atlas-sidebar"
            className="space-y-4 rounded-lg border border-[#D6CEBE] bg-white/90 p-4 dark:border-[#2E2A24] dark:bg-[#181613]"
          >
            <div>
              <h2 className="font-editorial-ar text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                فهرس المواقع ({filteredPlaces.length})
              </h2>
              <p className="mt-0.5 text-[11px] text-[#57534E] dark:text-[#A8A29E]">
                اختر أي موقع للتركيز والتكبير التلقائي عليه حسب مستواه الجغرافي.
              </p>
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute right-2.5 top-2.5 h-3.5 w-3.5 text-[#78716C]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث بالعربية أو الإنجليزية..."
                aria-label="البحث في مواقع أطلس تولكين"
                data-testid="tolkien-search-input"
                className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] py-1.5 pr-8 pl-2.5 text-xs text-[#1C1917] focus:border-[#7C2D12] focus:outline-none dark:border-[#3A352D] dark:bg-[#121110] dark:text-[#F5F2EB]"
              />
            </div>

            <div>
              <label
                htmlFor="tolkien-category-select"
                className="block text-[11px] font-semibold text-[#57534E] dark:text-[#A8A29E]"
              >
                نوع المعلم
              </label>
              <select
                id="tolkien-category-select"
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as TolkienPlaceCategory | 'all')
                }
                className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 text-xs text-[#1C1917] dark:border-[#3A352D] dark:bg-[#121110] dark:text-[#F5F2EB]"
              >
                <option value="all">جميع التصنيفات</option>
                {Object.entries(TOLKIEN_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <ul className="max-h-[540px] space-y-2 overflow-y-auto pl-1">
              {filteredPlaces.map((pl) => {
                const isSelected = selectedPlace?.id === pl.id;
                const isRevealedAtCurrentZoom = pl.minZoomTier <= activeTier;
                return (
                  <li key={pl.id}>
                    <button
                      type="button"
                      onClick={() => handleFocusPlace(pl)}
                      className={`w-full rounded border p-2.5 text-right text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-[#7C2D12] bg-[#FBF4E4] dark:border-[#FBBF24] dark:bg-[#262017]'
                          : 'border-[#E4DDD0] hover:bg-[#F7F4EE] dark:border-[#2E2A24] dark:hover:bg-[#1F1C18]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                          <MapPin
                            className={`h-3 w-3 shrink-0 ${
                              pl.certainty === 'confirmed'
                                ? 'text-[#7C2D12]'
                                : 'text-[#D97706]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>{pl.nameAr}</span>
                        </span>
                        <span className="text-[10px] text-[#78716C] dark:text-[#A8A29E]">
                          م{pl.minZoomTier}
                          {pl.certainty === 'approximate' ? ' · تقريبي' : ''}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[#57534E] dark:text-[#A8A29E]">
                        <span className="font-editorial-en truncate">{pl.nameEn}</span>
                        {!isRevealedAtCurrentZoom && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-[#1E3A8A] dark:text-[#93C5FD]">
                            <Compass className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>اضغط للتكبير</span>
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
              {filteredPlaces.length === 0 && (
                <li className="rounded border border-dashed border-[#D6CEBE] p-4 text-center text-xs text-[#78716C]">
                  لا توجد مواقع مطابقة للتصفية الحالية في هذه الطبقة التاريخية.
                </li>
              )}
            </ul>
          </aside>
        )}
      </div>
    </div>
  );
};
