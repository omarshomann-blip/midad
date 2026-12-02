import type {
  BookDocument,
  CharacterProfile,
  CharacterStyleProfile,
  EventRecord,
  GlossaryTerm,
  MovementTransition,
  PlaceRecord,
  Segment,
} from '../types/midad';

export interface FilteredCharacterView extends CharacterProfile {
  derivedStyleProfile: CharacterStyleProfile | null;
}

export interface FilteredBookKnowledge {
  checkpointOrder: number;
  segments: Segment[];
  characters: FilteredCharacterView[];
  places: PlaceRecord[];
  events: EventRecord[];
  glossary: GlossaryTerm[];
  movements: MovementTransition[];
  hiddenCounts: {
    characters: number;
    places: number;
    events: number;
    glossary: number;
    movements: number;
  };
}

function buildIncrementalStyleProfile(
  character: CharacterProfile,
  checkpointOrder: number
): CharacterStyleProfile | null {
  const obs = character.voiceObservations.filter(
    (o) => o.order <= checkpointOrder
  );
  if (obs.length === 0) return null;

  const vocabSet = new Set<string>();
  const tones = new Set<string>();
  const formalities = new Set<string>();
  const lengths = new Set<string>();
  const emotions = new Set<string>();
  const interlocutors = new Set<string>();

  for (const o of obs) {
    o.vocabulary.forEach((v) => vocabSet.add(v));
    if (o.tone) tones.add(o.tone);
    if (o.formality) formalities.add(o.formality);
    if (o.sentenceLength) lengths.add(o.sentenceLength);
    if (o.emotionNote) emotions.add(o.emotionNote);
    if (o.interlocutorNote) interlocutors.add(o.interlocutorNote);
  }

  return {
    sentenceStructure:
      obs[obs.length - 1]?.sentenceLength === 'قصيرة وحادة'
        ? 'جمل موجزة مقتضبة تميل إلى الإيقاع السريع.'
        : 'تراكيب متماسكة تتدرج وفق السياق الحواري.',
    habitualVocabulary: Array.from(vocabSet),
    formalityLevel: Array.from(formalities).join(' / ') || 'غير محدد بعد',
    sentenceLength: Array.from(lengths).join('، ') || 'غير محدد بعد',
    toneOfSpeech: Array.from(tones).join('، ') || 'غير محدد بعد',
    emotionalExpression:
      Array.from(emotions).join('؛ ') || 'لم تظهر انفعالات كافية بعد',
    interlocutorVariations:
      Array.from(interlocutors).join('؛ ') ||
      'لم يتضح تباين خطابه مع شخصيات متعددة بعد',
    sampleSegmentIds: obs.map((o) => o.sourceSegmentId),
  };
}

/**
 * Masks any segment speaker attribution or sub-segment speaker whose revealOrder
 * occurs strictly AFTER the reader's current Reading Checkpoint.
 * Never alters originalText or translatedText.
 */
export function maskSegmentSpoilers(
  segment: Segment,
  checkpointOrder: number
): Segment {
  let maskedSpeaker = segment.speaker;
  if (segment.speaker && segment.speaker.revealOrder > checkpointOrder) {
    maskedSpeaker = {
      ...segment.speaker,
      speakerId: null,
      speakerName: 'غير معروف (لم يُكشف بعد)',
      confidence: 'unknown',
      evidenceQuote:
        'هوية المتحدث محجوبة حتى وصولك إلى الدليل النصي عند الموضع ' +
        segment.speaker.revealOrder +
        '.',
    };
  }

  const maskedSubSegments = segment.subSegments?.map((sub) => {
    if (
      sub.speakerRevealOrder !== undefined &&
      sub.speakerRevealOrder > checkpointOrder
    ) {
      return {
        ...sub,
        speakerId: null,
        speakerName: 'غير معروف (لم يُكشف بعد)',
        speakerConfidence: 'unknown' as const,
      };
    }
    return sub;
  });

  // Hide future letter sender/recipient if revealed later
  let maskedLetter = segment.letterMeta;
  if (
    segment.letterMeta &&
    segment.letterMeta.revealOrder > checkpointOrder
  ) {
    maskedLetter = {
      ...segment.letterMeta,
      sender: 'مجهول (لم يُكشف بعد)',
    };
  }

  return {
    ...segment,
    speaker: maskedSpeaker,
    subSegments: maskedSubSegments,
    letterMeta: maskedLetter,
  };
}

/**
 * Deterministic Reading Checkpoint filter.
 * Ensures zero future characters, traits, relationships, places, events,
 * glossary occurrences, or atlas movements leak before checkpointOrder.
 */
export function filterBookAtCheckpoint(
  book: BookDocument,
  checkpointOrderOverride?: number
): FilteredBookKnowledge {
  const checkpoint = checkpointOrderOverride ?? book.checkpointOrder;

  const maskedSegments = book.segments.map((seg) =>
    maskSegmentSpoilers(seg, checkpoint)
  );

  const visibleCharacters: FilteredCharacterView[] = book.memory.characters
    .filter((c) => c.firstAppearanceOrder <= checkpoint)
    .map((c) => ({
      ...c,
      titles: c.titles.filter((t) => t.revealOrder <= checkpoint),
      traits: c.traits.filter((t) => t.revealOrder <= checkpoint),
      relationships: c.relationships.filter((r) => r.revealOrder <= checkpoint),
      actions: c.actions.filter((a) => a.order <= checkpoint),
      placesVisited: c.placesVisited.filter((p) => p.revealOrder <= checkpoint),
      voiceObservations: c.voiceObservations.filter((v) => v.order <= checkpoint),
      sourceRefs: c.sourceRefs.filter((ref) => ref.order <= checkpoint),
      derivedStyleProfile: buildIncrementalStyleProfile(c, checkpoint),
    }));

  const visibleEvents = book.memory.events
    .filter((e) => e.revealOrder <= checkpoint)
    .sort((a, b) => a.sequenceOrder - b.sequenceOrder);

  const visibleEventIds = new Set(visibleEvents.map((e) => e.id));

  const visiblePlaces: PlaceRecord[] = book.memory.places
    .filter((p) => p.firstAppearanceOrder <= checkpoint)
    .map((p) => ({
      ...p,
      descriptions: p.descriptions.filter((d) => d.revealOrder <= checkpoint),
      geographicRelations: p.geographicRelations.filter(
        (g) => g.revealOrder <= checkpoint
      ),
      charactersArrived: p.charactersArrived.filter(
        (c) => c.revealOrder <= checkpoint
      ),
      eventIds: p.eventIds.filter((eid) => visibleEventIds.has(eid)),
      sourceRefs: p.sourceRefs.filter((r) => r.order <= checkpoint),
    }));

  const visibleGlossary: GlossaryTerm[] = book.memory.glossary
    .filter((g) => g.firstAppearanceOrder <= checkpoint)
    .map((g) => ({
      ...g,
      occurrences: g.occurrences.filter((o) => o.order <= checkpoint),
    }));

  const visibleMovements = book.memory.movements.filter(
    (m) => m.revealOrder <= checkpoint
  );

  return {
    checkpointOrder: checkpoint,
    segments: maskedSegments,
    characters: visibleCharacters,
    places: visiblePlaces,
    events: visibleEvents,
    glossary: visibleGlossary,
    movements: visibleMovements,
    hiddenCounts: {
      characters: book.memory.characters.length - visibleCharacters.length,
      places: book.memory.places.length - visiblePlaces.length,
      events: book.memory.events.length - visibleEvents.length,
      glossary: book.memory.glossary.length - visibleGlossary.length,
      movements: book.memory.movements.length - visibleMovements.length,
    },
  };
}
