import type {
  TolkienEraId,
  TolkienPlace,
  TolkienPlaceCategory,
  TolkienWorkId,
} from '../types/tolkienAtlas';

export type ZoomTier = 1 | 2 | 3 | 4;

export const ZOOM_TIER_META: Record<
  ZoomTier,
  { labelAr: string; labelEn: string; description: string }
> = {
  1: {
    labelAr: 'العرض الأساسي',
    labelEn: 'World View',
    description: 'المناطق الكبرى والممالك والجبال والبحار والمدن الرئيسية فقط دون ازدحام.',
  },
  2: {
    labelAr: 'العرض الإقليمي',
    labelEn: 'Regional View',
    description: 'تظهر الأقاليم الفرعية والأنهار والطرق القديمة والحصون الكبرى.',
  },
  3: {
    labelAr: 'العرض المحلي',
    labelEn: 'Local View',
    description: 'تظهر القرى والممرات الجبلية والغابات والأطلال والمعالم التاريخية.',
  },
  4: {
    labelAr: 'التفاصيل الدقيقة',
    labelEn: 'Micro Detail View',
    description: 'تظهر المعالم الدقيقة والمواقع السردية وأبواب الممرات وميادين المعارك.',
  },
};

export function getZoomTier(zoom: number): ZoomTier {
  if (zoom < 1.55) return 1;
  if (zoom < 2.5) return 2;
  if (zoom < 3.8) return 3;
  return 4;
}

export interface FilterTolkienParams {
  places: TolkienPlace[];
  era: TolkienEraId;
  workFilter: TolkienWorkId;
  categoryFilter?: TolkienPlaceCategory | 'all';
  searchQuery?: string;
}

export function filterTolkienPlacesByEraAndWork({
  places,
  era,
  workFilter,
  categoryFilter = 'all',
  searchQuery = '',
}: FilterTolkienParams): TolkienPlace[] {
  const q = searchQuery.trim().toLowerCase();

  return places.filter((p) => {
    if (p.era !== era) return false;
    if (workFilter !== 'all' && !p.works.includes(workFilter)) return false;
    if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
    if (q) {
      const hay = [
        p.nameAr,
        p.nameEn,
        p.elvishName ?? '',
        p.regionLabel,
        p.description,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

interface LabelRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function rectsOverlap(a: LabelRect, b: LabelRect, pad: number): boolean {
  return !(
    a.right + pad < b.left ||
    a.left - pad > b.right ||
    a.bottom + pad < b.top ||
    a.top - pad > b.bottom
  );
}

export interface DeclutterResult {
  visiblePlaces: TolkienPlace[];
  suppressedByZoomCount: number;
  suppressedByOverlapCount: number;
  currentTier: ZoomTier;
}

export interface DeclutterParams {
  places: TolkienPlace[];
  zoom: number;
  canvasWidth: number;
  canvasHeight: number;
  selectedId?: string | null;
  hoveredId?: string | null;
}

/**
 * Progressive zoom + screen-space bounding-box anti-overlap filter.
 * Ensures World View never crowds small towns/villages and labels never collide at any zoom level.
 */
export function declutterPlacesByCollision({
  places,
  zoom,
  canvasWidth,
  canvasHeight,
  selectedId = null,
  hoveredId = null,
}: DeclutterParams): DeclutterResult {
  const currentTier = getZoomTier(zoom);
  const safeW = Math.max(320, canvasWidth);
  const safeH = Math.max(200, canvasHeight);

  const tierEligible: TolkienPlace[] = [];
  let suppressedByZoomCount = 0;

  for (const p of places) {
    const isPinned = p.id === selectedId || p.id === hoveredId;
    if (p.minZoomTier <= currentTier || isPinned) {
      tierEligible.push(p);
    } else {
      suppressedByZoomCount += 1;
    }
  }

  // Sort pinned items first, then lower tier (major places first), then priority descending
  const sorted = [...tierEligible].sort((a, b) => {
    const aPinned = a.id === selectedId || a.id === hoveredId ? 1 : 0;
    const bPinned = b.id === selectedId || b.id === hoveredId ? 1 : 0;
    if (aPinned !== bPinned) return bPinned - aPinned;
    if (a.minZoomTier !== b.minZoomTier) return a.minZoomTier - b.minZoomTier;
    return b.priority - a.priority;
  });

  const acceptedRects: LabelRect[] = [];
  const visiblePlaces: TolkienPlace[] = [];
  let suppressedByOverlapCount = 0;

  for (const p of sorted) {
    const isPinned = p.id === selectedId || p.id === hoveredId;
    const isBroadWatermarkAtLocalZoom =
      currentTier >= 3 &&
      p.minZoomTier === 1 &&
      (p.category === 'region' || p.category === 'kingdom' || p.category === 'sea_bay');

    if (isBroadWatermarkAtLocalZoom) {
      visiblePlaces.push(p);
      continue;
    }

    const px = (p.x / 100) * safeW * zoom;
    const py = (p.y / 100) * safeH * zoom;

    const charCount = Math.min(18, p.nameAr.length);
    const estWidth =
      p.minZoomTier === 1
        ? Math.max(54, charCount * 5.0)
        : Math.max(58, charCount * 5.6);
    const estHeight = p.minZoomTier === 1 ? 22 : 24;

    const rect: LabelRect = {
      left: px - estWidth / 2,
      right: px + estWidth / 2,
      top: py - estHeight / 2,
      bottom: py + estHeight / 2,
    };

    const pad = currentTier === 1 ? 4 : 5;
    const collides = acceptedRects.some((existing) =>
      rectsOverlap(rect, existing, pad)
    );

    if (!collides || isPinned) {
      acceptedRects.push(rect);
      visiblePlaces.push(p);
    } else {
      suppressedByOverlapCount += 1;
    }
  }

  return {
    visiblePlaces,
    suppressedByZoomCount,
    suppressedByOverlapCount,
    currentTier,
  };
}

export function getSuggestedZoomForTier(tier: 1 | 2 | 3 | 4): number {
  switch (tier) {
    case 1:
      return 1;
    case 2:
      return 2.0;
    case 3:
      return 3.0;
    case 4:
      return 4.3;
  }
}
