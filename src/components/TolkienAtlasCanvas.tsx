import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  THIRD_AGE_PARCHMENT_PATCHES,
  TOLKIEN_ERAS,
  TOLKIEN_FEATURE_PATHS,
  TOLKIEN_REGIONAL_INSETS,
} from '../data/tolkienAtlasData';
import {
  declutterPlacesByCollision,
  getSuggestedZoomForTier,
  ZOOM_TIER_META,
} from '../engine/tolkienAtlasEngine';
import type {
  TolkienEraId,
  TolkienPlace,
  TolkienRegionalInset,
} from '../types/tolkienAtlas';
import { TolkienHistoricalMapSvg } from './TolkienHistoricalMapSvg';

interface TolkienAtlasCanvasProps {
  era: TolkienEraId;
  filteredPlaces: TolkienPlace[];
  selectedPlaceId: string | null;
  onSelectPlace: (place: TolkienPlace) => void;
  focusRequest: {
    x: number;
    y: number;
    zoom: number;
    nonce: number;
  } | null;
  onZoomChangeExternal?: (zoom: number) => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 5.4;

function clampZoom(z: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(z.toFixed(2))));
}

function clampPan(
  panX: number,
  panY: number,
  zoom: number,
  width: number,
  height: number
): { x: number; y: number } {
  if (zoom <= 1.001 || width <= 0 || height <= 0) {
    return { x: 0, y: 0 };
  }
  const minX = width * (1 - zoom);
  const minY = height * (1 - zoom);
  return {
    x: Math.max(minX, Math.min(0, panX)),
    y: Math.max(minY, Math.min(0, panY)),
  };
}

export const TolkienAtlasCanvas: React.FC<TolkienAtlasCanvasProps> = ({
  era,
  filteredPlaces,
  selectedPlaceId,
  onSelectPlace,
  focusRequest,
  onZoomChangeExternal,
}) => {
  const eraMeta = TOLKIEN_ERAS[era];
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [size, setSize] = useState({ width: 1000, height: 425 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [activeInset, setActiveInset] = useState<TolkienRegionalInset | null>(null);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    panX: number;
    panY: number;
    moved: boolean;
  } | null>(null);
  const pinchStartRef = useRef<{
    dist: number;
    zoom: number;
    centerX: number;
    centerY: number;
    panX: number;
    panY: number;
  } | null>(null);

  // Measure canvas container accurately for collision culling & clamping
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const obs = new ResizeObserver(updateSize);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Reset zoom/pan cleanly when switching historical era
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setActiveInset(null);
    setImgFailed(false);
    onZoomChangeExternal?.(1);
  }, [era]);

  // Honor external focus requests (e.g., clicking a place from sidebar or jumping to a region)
  useEffect(() => {
    if (!focusRequest) return;
    const targetZoom = clampZoom(focusRequest.zoom);
    const px = (focusRequest.x / 100) * size.width;
    const py = (focusRequest.y / 100) * size.height;
    const rawPanX = size.width / 2 - px * targetZoom;
    const rawPanY = size.height / 2 - py * targetZoom;
    const clamped = clampPan(rawPanX, rawPanY, targetZoom, size.width, size.height);
    setZoom(targetZoom);
    setPan(clamped);
    onZoomChangeExternal?.(targetZoom);
  }, [focusRequest?.nonce]);

  const applyZoomAtPoint = (nextZoomRaw: number, clientX?: number, clientY?: number) => {
    const el = containerRef.current;
    const nextZoom = clampZoom(nextZoomRaw);
    if (!el || nextZoom === zoom) return;

    const rect = el.getBoundingClientRect();
    const anchorX =
      clientX !== undefined ? clientX - rect.left : size.width / 2;
    const anchorY =
      clientY !== undefined ? clientY - rect.top : size.height / 2;

    const worldX = (anchorX - pan.x) / zoom;
    const worldY = (anchorY - pan.y) / zoom;

    const rawX = anchorX - worldX * nextZoom;
    const rawY = anchorY - worldY * nextZoom;
    const clamped = clampPan(rawX, rawY, nextZoom, size.width, size.height);

    setZoom(nextZoom);
    setPan(clamped);
    onZoomChangeExternal?.(nextZoom);
  };

  // Non-passive wheel zoom so page doesn't scroll while zooming the atlas
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 0.85;
      applyZoomAtPoint(zoom * factor, e.clientX, e.clientY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoom, pan, size]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Allow buttons inside HUD/markers to process clicks normally without starting drag prematurely
    if ((e.target as HTMLElement).closest('button')) return;

    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 1) {
      setIsDragging(true);
      dragStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        panX: pan.x,
        panY: pan.y,
        moved: false,
      };
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRef.current = {
        dist: Math.max(10, dist),
        zoom,
        centerX: (pts[0].x + pts[1].x) / 2,
        centerY: (pts[0].y + pts[1].y) / 2,
        panX: pan.x,
        panY: pan.y,
      };
      dragStartRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const ratio = dist / pinchStartRef.current.dist;
      const nextZoom = clampZoom(pinchStartRef.current.zoom * ratio);
      const rect = containerRef.current?.getBoundingClientRect();
      const anchorX = rect
        ? pinchStartRef.current.centerX - rect.left
        : size.width / 2;
      const anchorY = rect
        ? pinchStartRef.current.centerY - rect.top
        : size.height / 2;
      const worldX =
        (anchorX - pinchStartRef.current.panX) / pinchStartRef.current.zoom;
      const worldY =
        (anchorY - pinchStartRef.current.panY) / pinchStartRef.current.zoom;
      const clamped = clampPan(
        anchorX - worldX * nextZoom,
        anchorY - worldY * nextZoom,
        nextZoom,
        size.width,
        size.height
      );
      setZoom(nextZoom);
      setPan(clamped);
      onZoomChangeExternal?.(nextZoom);
      return;
    }

    if (dragStartRef.current) {
      const dx = e.clientX - dragStartRef.current.clientX;
      const dy = e.clientY - dragStartRef.current.clientY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        dragStartRef.current.moved = true;
      }
      const clamped = clampPan(
        dragStartRef.current.panX + dx,
        dragStartRef.current.panY + dy,
        zoom,
        size.width,
        size.height
      );
      setPan(clamped);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) {
      setIsDragging(false);
      dragStartRef.current = null;
      pinchStartRef.current = null;
    }
  };

  const decluttered = useMemo(
    () =>
      declutterPlacesByCollision({
        places: filteredPlaces,
        zoom,
        canvasWidth: size.width,
        canvasHeight: size.height,
        selectedId: selectedPlaceId,
        hoveredId,
      }),
    [filteredPlaces, zoom, size.width, size.height, selectedPlaceId, hoveredId]
  );

  const visibleFeatures = useMemo(
    () =>
      TOLKIEN_FEATURE_PATHS.filter(
        (f) => f.era === era && f.minZoomTier <= decluttered.currentTier
      ),
    [era, decluttered.currentTier]
  );

  const eraInsets = useMemo(
    () => TOLKIEN_REGIONAL_INSETS.filter((ins) => ins.era === era),
    [era]
  );

  const tierMeta = ZOOM_TIER_META[decluttered.currentTier];

  const handleOpenInset = (inset: TolkienRegionalInset) => {
    setActiveInset(inset);
    const targetZoom = clampZoom(inset.focusZoom);
    const px = (inset.focusCenter[0] / 100) * size.width;
    const py = (inset.focusCenter[1] / 100) * size.height;
    const clamped = clampPan(
      size.width / 2 - px * targetZoom,
      size.height / 2 - py * targetZoom,
      targetZoom,
      size.width,
      size.height
    );
    setZoom(targetZoom);
    setPan(clamped);
    onZoomChangeExternal?.(targetZoom);
  };

  return (
    <div className="space-y-3" data-testid="tolkien-atlas-canvas-wrapper">
      {/* Top Zoom Tier, Quick-Step Controls & Regional Inset Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-[#D6CEBE] bg-[#F7F1E3] px-3 py-2 text-xs sm:px-4 sm:py-2.5 dark:border-[#3A352D] dark:bg-[#1B1915]">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <span
            data-testid="atlas-zoom-tier-badge"
            className="inline-flex items-center gap-1.5 rounded border border-[#B99E6B] bg-[#EFE4CA] px-2 py-1 font-semibold text-[#3B2A18] dark:border-[#6B5B3E] dark:bg-[#2A2419] dark:text-[#F2DEC0]"
          >
            <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              المستوى {decluttered.currentTier}: {tierMeta.labelAr} ({zoom.toFixed(1)}×)
            </span>
          </span>

          {/* Zoom Tier Quick-Step Controls moved cleanly out of the map canvas */}
          <div
            dir="rtl"
            className="flex items-center gap-0.5 rounded border border-[#CBB893] bg-white/80 p-0.5 text-[11px] dark:border-[#3D3529] dark:bg-[#141210]"
          >
            {([1, 2, 3, 4] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => applyZoomAtPoint(getSuggestedZoomForTier(tier))}
                data-testid={`atlas-tier-btn-${tier}`}
                className={`rounded px-2 py-0.5 font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  decluttered.currentTier === tier
                    ? 'bg-[#7C2D12] text-white'
                    : 'text-[#3B2A18] hover:bg-[#EADBB8] dark:text-[#E7D8BD] dark:hover:bg-[#2B2419]'
                }`}
              >
                {ZOOM_TIER_META[tier].labelAr}
              </button>
            ))}
          </div>

          <span className="text-[#57534E] dark:text-[#A8A29E]">
            ظاهر: <strong className="text-[#1C1917] dark:text-[#F5F2EB]">{decluttered.visiblePlaces.length}</strong>
            {decluttered.suppressedByZoomCount > 0 && (
              <span> · مخفي حتى التكبير: {decluttered.suppressedByZoomCount}</span>
            )}
          </span>
        </div>

        {/* Regional Detail Shortcuts (dedicated detailed regional views for crowded zones) */}
        {eraInsets.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#6E5738] dark:text-[#C5B08A]">
              عرض إقليمي مفصّل:
            </span>
            {eraInsets.map((ins) => (
              <button
                key={ins.id}
                type="button"
                onClick={() => handleOpenInset(ins)}
                data-testid={`inset-btn-${ins.id}`}
                className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  activeInset?.id === ins.id
                    ? 'border-[#7C2D12] bg-[#7C2D12] text-white'
                    : 'border-[#CBB893] bg-white/80 text-[#3B2A18] hover:bg-[#EFE4CA] dark:border-[#3D3529] dark:bg-[#141210] dark:text-[#E7D8BD]'
                }`}
              >
                {ins.titleAr}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Active Regional Inset Banner */}
      {activeInset && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#B99E6B] bg-[#EFE4CA]/70 px-3.5 py-2 text-xs text-[#3B2A18] dark:border-[#5D4C32] dark:bg-[#231E15] dark:text-[#EAE0CE]">
          <div>
            <strong>عرض تفصيلي لمنطقة {activeInset.titleAr}:</strong>{' '}
            <span className="opacity-90">{activeInset.description}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveInset(null);
              setZoom(1);
              setPan({ x: 0, y: 0 });
              onZoomChangeExternal?.(1);
            }}
            className="rounded border border-[#8C6D3F] px-2.5 py-1 text-[11px] font-semibold hover:bg-white/60 cursor-pointer"
          >
            العودة للعرض العالمي الكامل
          </button>
        </div>
      )}

      {/* Interactive Pan/Zoom Parchment Map Viewport */}
      <div
        ref={containerRef}
        data-testid="tolkien-map-viewport"
        dir="ltr"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          aspectRatio: `${eraMeta.mapAspect}`,
          touchAction: 'none',
        }}
        className={`relative w-full min-h-[180px] sm:min-h-[300px] overflow-hidden rounded-lg border-2 border-[#B99E6B] bg-[#D8C79E] shadow-md select-none dark:border-[#4A4031] ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* Transformed Map World Stage */}
        <div
          style={{
            width: size.width,
            height: size.height,
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: '0 0',
            transition: isDragging ? 'none' : 'transform 160ms ease-out',
          }}
          className="relative"
        >
          {/* Layer 1: Base Map Artwork */}
          {era === 'third_age' && eraMeta.baseImageUrl && !imgFailed ? (
            <img
              src={eraMeta.baseImageUrl}
              alt={eraMeta.titleAr}
              draggable={false}
              onError={() => setImgFailed(true)}
              className="pointer-events-none block h-full w-full object-fill"
            />
          ) : (
            <TolkienHistoricalMapSvg
              era={era === 'third_age' ? 'second_age_numenor' : era}
              zoom={zoom}
            />
          )}

          {/* Layer 2: Seamless Parchment Correction Patches on Third Age Map */}
          {era === 'third_age' && (
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              <defs>
                <filter id="patch-soft-edge" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="0.55" />
                </filter>
              </defs>
              {THIRD_AGE_PARCHMENT_PATCHES.map((patch) => (
                <g key={patch.id}>
                  <rect
                    x={patch.x}
                    y={patch.y}
                    width={patch.width}
                    height={patch.height}
                    rx={patch.borderRadius ?? 2}
                    fill={patch.fill}
                    fillOpacity={patch.opacity ?? 0.92}
                    filter="url(#patch-soft-edge)"
                  />
                </g>
              ))}
            </svg>
          )}

          {/* Subtle Sea Cartouche Frame over the masked misplaced Third-Age Númenor corner */}
          {era === 'third_age' && (
            <div
              dir="rtl"
              style={{ left: '5%', top: '66%', width: '19.5%', height: '27%' }}
              className="pointer-events-none absolute flex flex-col items-center justify-end rounded-md border border-dashed border-[#8C6D3F]/40 bg-[#E6D6AE]/45 px-2 py-1.5 text-center"
            >
              <Compass
                className="mb-1 h-4 w-4 text-[#5C4426]/70"
                aria-hidden="true"
              />
              <p className="text-[7px] leading-tight text-[#5C4426]/85 sm:text-[8px]">
                نومينور معزولة في طبقة العصر الثاني
              </p>
            </div>
          )}

          {/* Layer 3: Progressive Zoom Rivers, Roads & Local Topographic Details */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            {/* Subtle Local Contour Grid when zoomed into Local/Micro Tiers */}
            {decluttered.currentTier >= 3 && (
              <g stroke="#6E5738" strokeOpacity="0.14" strokeWidth={0.14 / Math.sqrt(zoom)}>
                {[20, 40, 60, 80].map((v) => (
                  <React.Fragment key={v}>
                    <line x1={v} y1="0" x2={v} y2="100" strokeDasharray="0.8 0.8" />
                    <line x1="0" y1={v} x2="100" y2={v} strokeDasharray="0.8 0.8" />
                  </React.Fragment>
                ))}
              </g>
            )}

            {visibleFeatures.map((feat) => {
              const pts = feat.points.map(([px, py]) => `${px},${py}`).join(' ');
              if (feat.kind === 'river') {
                return (
                  <polyline
                    key={feat.id}
                    points={pts}
                    fill="none"
                    stroke="#2B5B78"
                    strokeOpacity={decluttered.currentTier >= 2 ? 0.72 : 0.42}
                    strokeWidth={Math.max(0.18, 0.42 / Math.sqrt(zoom))}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                );
              }
              return (
                <polyline
                  key={feat.id}
                  points={pts}
                  fill="none"
                  stroke="#6D3F1A"
                  strokeOpacity={0.78}
                  strokeWidth={Math.max(0.16, 0.34 / Math.sqrt(zoom))}
                  strokeDasharray="0.75 0.55"
                  strokeLinecap="round"
                />
              );
            })}
          </svg>

          {/* Layer 4: Progressive Anti-Overlap Interactive Location Pins & Labels */}
          {decluttered.visiblePlaces.map((place) => {
            const isSelected = place.id === selectedPlaceId;
            const isApprox = place.certainty === 'approximate';
            const isBroadTier1 =
              place.minZoomTier === 1 &&
              (place.category === 'region' ||
                place.category === 'kingdom' ||
                place.category === 'sea_bay' ||
                place.category === 'mountain' ||
                place.category === 'forest');

            const isSubtleWatermark =
              decluttered.currentTier >= 3 &&
              place.minZoomTier === 1 &&
              (place.category === 'region' ||
                place.category === 'kingdom' ||
                place.category === 'sea_bay');

            // Keep markers visually constant-sized as the map scales up!
            const invScale = 1 / zoom;

            return (
              <button
                key={place.id}
                type="button"
                data-testid={`tolkien-place-${place.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPlace(place);
                }}
                onMouseEnter={() => setHoveredId(place.id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === place.id ? null : prev))}
                style={{
                  left: `${place.x}%`,
                  top: `${place.y}%`,
                  transform: `translate(-50%, -50%) scale(${invScale})`,
                }}
                aria-label={`${place.nameAr} (${place.nameEn})`}
                className={`group absolute flex flex-col items-center focus:outline-none cursor-pointer ${
                  isSelected ? 'z-30' : isBroadTier1 ? 'z-10' : 'z-20'
                }`}
              >
                {isBroadTier1 ? (
                  /* World-View Major Region / Kingdom / Mountain / Sea Typographic Label */
                  <span
                    dir="rtl"
                    className={`rounded border px-2 py-0.5 font-editorial-ar font-bold tracking-wide transition-all whitespace-nowrap ${
                      isSubtleWatermark
                        ? 'border-transparent bg-transparent text-xs text-[#2E1F10]/45'
                        : isSelected
                        ? 'border-[#7C2D12] bg-[#FAF2DE] text-xs text-[#7C2D12] shadow-md'
                        : place.category === 'sea_bay'
                        ? 'border-[#3D5E6D]/35 bg-[#E3D9BD]/85 text-[11px] italic text-[#1E3F4D] shadow-sm hover:border-[#1E3F4D]'
                        : 'border-[#8C6D3F]/50 bg-[#F6ECD2]/88 text-xs text-[#2B1D0F] shadow-sm hover:border-[#7C2D12] hover:bg-[#FAF2DE]'
                    }`}
                  >
                    {place.nameAr}
                    {isApprox && !isSubtleWatermark && (
                      <span className="mr-1 text-[10px] font-normal text-[#9A3412]">
                        (~)
                      </span>
                    )}
                  </span>
                ) : (
                  /* City, Town, Fortress, Pass, Landmark Interactive Pin */
                  <div className="flex flex-col items-center gap-0.5">
                    <span
                      className={`flex h-4 w-4 items-center justify-center transition-transform group-hover:scale-125 ${
                        isSelected ? 'scale-125 ring-2 ring-[#7C2D12]/40' : ''
                      } ${
                        isApprox
                          ? 'rounded-full border-2 border-dashed border-[#9A3412] bg-[#FFF7ED]'
                          : place.category === 'city'
                          ? 'rotate-45 rounded-[2px] border border-[#FBF9F5] bg-[#7C2D12] shadow'
                          : 'rounded-sm border border-[#FBF9F5] bg-[#2D4A68] shadow'
                      }`}
                    />
                    <span
                      dir="rtl"
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-none whitespace-nowrap shadow-sm transition-colors ${
                        isSelected
                          ? 'border-[#7C2D12] bg-[#7C2D12] text-white'
                          : isApprox
                          ? 'border-dashed border-[#9A3412]/70 bg-[#FFF8F0]/95 text-[#7C2D12]'
                          : 'border-[#9B8258]/70 bg-[#FBF6E8]/95 text-[#22170D] group-hover:border-[#7C2D12]'
                      }`}
                    >
                      {place.nameAr}
                      {isApprox ? ' (تقريبي)' : ''}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Floating Zoom & Reset Controls */}
        <div
          dir="rtl"
          className="absolute bottom-2.5 right-2.5 z-30 flex items-center gap-1 rounded-md border border-[#9B8258] bg-[#FBF6E8]/95 p-1 shadow-md dark:border-[#4B4030] dark:bg-[#191612]/95"
        >
          <button
            type="button"
            onClick={() => applyZoomAtPoint(zoom * 1.35)}
            disabled={zoom >= MAX_ZOOM}
            aria-label="تكبير الخريطة"
            data-testid="atlas-zoom-in-btn"
            className="rounded p-1.5 text-[#2B1D0F] hover:bg-[#EADBB8] disabled:opacity-40 dark:text-[#F2DEC0] dark:hover:bg-[#2B2419] cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => applyZoomAtPoint(zoom / 1.35)}
            disabled={zoom <= MIN_ZOOM}
            aria-label="تصغير الخريطة"
            data-testid="atlas-zoom-out-btn"
            className="rounded p-1.5 text-[#2B1D0F] hover:bg-[#EADBB8] disabled:opacity-40 dark:text-[#F2DEC0] dark:hover:bg-[#2B2419] cursor-pointer"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveInset(null);
              setZoom(1);
              setPan({ x: 0, y: 0 });
              onZoomChangeExternal?.(1);
            }}
            aria-label="إعادة ضبط العرض العالمي"
            data-testid="atlas-zoom-reset-btn"
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-[#2B1D0F] hover:bg-[#EADBB8] dark:text-[#F2DEC0] dark:hover:bg-[#2B2419] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>1×</span>
          </button>
        </div>
      </div>

      {/* Helper & Pan/Pinch Guidance Footer Strip (outside map canvas) */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E5738] dark:text-[#A8A29E]">
        <span className="inline-flex items-center gap-1.5">
          <Maximize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>اسحب للتحريك · عجلة الفأرة أو اللمس للتكبير التلقائي</span>
        </span>
        {selectedPlaceId && (
          <span className="inline-flex items-center gap-1.5">
            <Crosshair className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {decluttered.suppressedByOverlapCount > 0
                ? `تم إخفاء ${decluttered.suppressedByOverlapCount} موقعًا مؤقتًا لمنع التداخل — قرّب لإظهارها`
                : tierMeta.description}
            </span>
          </span>
        )}
      </div>
    </div>
  );
};
