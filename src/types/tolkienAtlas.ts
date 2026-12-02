export type TolkienEraId =
  | 'third_age'
  | 'second_age_numenor'
  | 'first_age_beleriand'
  | 'aman_valinor';

export type TolkienWorkId = 'all' | 'hobbit' | 'lotr' | 'silmarillion';

export type TolkienPlaceCategory =
  | 'region'
  | 'kingdom'
  | 'city'
  | 'town_village'
  | 'fortress_ruin'
  | 'mountain'
  | 'pass'
  | 'forest'
  | 'river_lake'
  | 'sea_bay'
  | 'landmark';

export const TOLKIEN_CATEGORY_LABELS: Record<TolkienPlaceCategory, string> = {
  region: 'إقليم أو منطقة كبرى',
  kingdom: 'مملكة أو أرض تاريخية',
  city: 'مدينة رئيسية أو عاصمة',
  town_village: 'بلدة أو قرية',
  fortress_ruin: 'قلعة أو حصن أو أطلال',
  mountain: 'جبل أو سلسلة جبلية',
  pass: 'ممر أو معبر',
  forest: 'غابة',
  river_lake: 'نهر أو بحيرة',
  sea_bay: 'بحر أو خليج',
  landmark: 'معلم أو موقع أحداث',
};

export const TOLKIEN_WORK_LABELS: Record<TolkienWorkId, string> = {
  all: 'جميع الأعمال',
  hobbit: 'الهوبيت (The Hobbit)',
  lotr: 'سيد الخواتم (The Lord of the Rings)',
  silmarillion: 'السيلماريليون (The Silmarillion)',
};

export interface TolkienEraMeta {
  id: TolkienEraId;
  titleAr: string;
  titleEn: string;
  eraLabel: string;
  subtitle: string;
  historicalNote: string;
  mapAspect: number;
  baseImageUrl?: string;
}

export interface TolkienPlace {
  id: string;
  era: TolkienEraId;
  nameAr: string;
  nameEn: string;
  elvishName?: string;
  category: TolkienPlaceCategory;
  works: Exclude<TolkienWorkId, 'all'>[];
  /** 1 = World View (always major), 2 = Regional, 3 = Local, 4 = Micro detail */
  minZoomTier: 1 | 2 | 3 | 4;
  /** Higher priority wins anti-overlap collision culling at tighter zoom levels */
  priority: number;
  /** Percentage 0..100 on the corresponding era canvas */
  x: number;
  y: number;
  certainty: 'confirmed' | 'approximate';
  accuracyNote: string;
  regionLabel: string;
  description: string;
  keyEvents: string[];
  notableCharacters: string[];
  sourceReference: string;
  regionInsetId?: string;
}

export interface TolkienFeaturePath {
  id: string;
  era: TolkienEraId;
  kind: 'river' | 'road' | 'mountain_ridge' | 'border';
  nameAr: string;
  nameEn: string;
  minZoomTier: 1 | 2 | 3 | 4;
  /** Polyline points in 0..100 percentage coordinates */
  points: [number, number][];
}

export interface TolkienParchmentPatch {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  borderRadius?: number;
  opacity?: number;
  captionAr?: string;
  captionEn?: string;
}

export interface TolkienRegionalInset {
  id: string;
  era: TolkienEraId;
  titleAr: string;
  titleEn: string;
  description: string;
  /** Viewport bounds in 0..100 coordinates on the main era map */
  bounds: {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
  };
  focusZoom: number;
  focusCenter: [number, number];
}
