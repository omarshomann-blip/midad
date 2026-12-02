import test from 'node:test';
import assert from 'node:assert/strict';
import { TOLKIEN_PLACES } from '../data/tolkienAtlasData';
import {
  declutterPlacesByCollision,
  filterTolkienPlacesByEraAndWork,
  getZoomTier,
} from './tolkienAtlasEngine';

test('World View (zoom 1.0) renders only Tier 1 major locations and hides villages/micro sites', () => {
  const thirdAge = filterTolkienPlacesByEraAndWork({
    places: TOLKIEN_PLACES,
    era: 'third_age',
    workFilter: 'all',
  });

  const result = declutterPlacesByCollision({
    places: thirdAge,
    zoom: 1,
    canvasWidth: 1200,
    canvasHeight: 510,
  });

  assert.equal(result.currentTier, 1);
  assert.ok(result.visiblePlaces.length >= 12);
  assert.ok(
    result.visiblePlaces.every((p) => p.minZoomTier === 1),
    'World View must only show minZoomTier === 1 places'
  );
  assert.ok(result.suppressedByZoomCount > 15);
  assert.ok(
    !result.visiblePlaces.some((p) => p.id === 'ta-hobbiton' || p.id === 'ta-cirith-ungol')
  );
});

test('Zooming in progressively unlocks Tier 2, Tier 3, and Tier 4 places', () => {
  const thirdAge = filterTolkienPlacesByEraAndWork({
    places: TOLKIEN_PLACES,
    era: 'third_age',
    workFilter: 'all',
  });

  assert.equal(getZoomTier(1.0), 1);
  assert.equal(getZoomTier(2.0), 2);
  assert.equal(getZoomTier(3.0), 3);
  assert.equal(getZoomTier(4.2), 4);

  const tier2 = declutterPlacesByCollision({
    places: thirdAge,
    zoom: 2.0,
    canvasWidth: 1200,
    canvasHeight: 510,
  });
  assert.ok(tier2.visiblePlaces.some((p) => p.id === 'ta-bree'));
  assert.ok(!tier2.visiblePlaces.some((p) => p.id === 'ta-bywater'));

  const tier4 = declutterPlacesByCollision({
    places: thirdAge,
    zoom: 4.4,
    canvasWidth: 1200,
    canvasHeight: 510,
  });
  assert.ok(tier4.visiblePlaces.some((p) => p.id === 'ta-bywater'));
  assert.ok(tier4.visiblePlaces.some((p) => p.id === 'ta-doors-of-durin'));
});

test('Historical era separation isolates Númenor, Beleriand, and Aman from Third Age Middle-earth', () => {
  const thirdAge = filterTolkienPlacesByEraAndWork({
    places: TOLKIEN_PLACES,
    era: 'third_age',
    workFilter: 'all',
  });
  assert.ok(!thirdAge.some((p) => p.id.startsWith('num-')));
  assert.ok(!thirdAge.some((p) => p.id.startsWith('bel-')));
  assert.ok(!thirdAge.some((p) => p.id.startsWith('aman-')));

  const numenor = filterTolkienPlacesByEraAndWork({
    places: TOLKIEN_PLACES,
    era: 'second_age_numenor',
    workFilter: 'all',
  });
  assert.ok(numenor.some((p) => p.id === 'num-meneltarma'));
  assert.ok(numenor.some((p) => p.id === 'num-armenelos'));

  const beleriand = filterTolkienPlacesByEraAndWork({
    places: TOLKIEN_PLACES,
    era: 'first_age_beleriand',
    workFilter: 'silmarillion',
  });
  assert.ok(beleriand.some((p) => p.id === 'bel-gondolin'));
  assert.ok(beleriand.some((p) => p.id === 'bel-doriath'));

  const aman = filterTolkienPlacesByEraAndWork({
    places: TOLKIEN_PLACES,
    era: 'aman_valinor',
    workFilter: 'silmarillion',
  });
  assert.ok(aman.some((p) => p.id === 'aman-taniquetil'));
  assert.ok(aman.some((p) => p.id === 'aman-valmar'));
});

test('Anti-overlap decluttering suppresses colliding labels when zoomed out and reveals them on zoom', () => {
  const crowded = [
    TOLKIEN_PLACES.find((p) => p.id === 'ta-erebor')!,
    TOLKIEN_PLACES.find((p) => p.id === 'ta-dale')!,
  ].map((p) => ({ ...p, minZoomTier: 1 as const }));

  const zoomedOut = declutterPlacesByCollision({
    places: crowded,
    zoom: 1,
    canvasWidth: 900,
    canvasHeight: 380,
  });
  assert.equal(zoomedOut.visiblePlaces.length, 1);
  assert.equal(zoomedOut.suppressedByOverlapCount, 1);

  const zoomedIn = declutterPlacesByCollision({
    places: crowded,
    zoom: 4.5,
    canvasWidth: 900,
    canvasHeight: 380,
  });
  assert.equal(zoomedIn.visiblePlaces.length, 2);
  assert.equal(zoomedIn.suppressedByOverlapCount, 0);
});

test('Approximate locations carry explicit approximate certainty flags and accuracy notes', () => {
  const approxPlaces = TOLKIEN_PLACES.filter((p) => p.certainty === 'approximate');
  assert.ok(approxPlaces.length >= 6);
  for (const p of approxPlaces) {
    assert.ok(p.accuracyNote.includes('تقريبي') || p.accuracyNote.includes('تقريبية') || p.accuracyNote.includes('سر'));
  }
});
