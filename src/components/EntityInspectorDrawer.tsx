import React from 'react';
import { ExternalLink, MapPin, ShieldCheck, User, X } from 'lucide-react';
import type { FilteredCharacterView } from '../engine/spoilerGuard';
import type { EventRecord, PlaceRecord } from '../types/midad';

export type InspectedEntity =
  | { kind: 'character'; id: string }
  | { kind: 'place'; id: string }
  | null;

interface EntityInspectorDrawerProps {
  entity: InspectedEntity;
  checkpointOrder: number;
  characters: FilteredCharacterView[];
  places: PlaceRecord[];
  events: EventRecord[];
  onClose: () => void;
  onJumpToSegment: (segmentId: string) => void;
  onOpenAtlasForPlace: (placeId: string) => void;
}

export const EntityInspectorDrawer: React.FC<EntityInspectorDrawerProps> = ({
  entity,
  checkpointOrder,
  characters,
  places,
  events,
  onClose,
  onJumpToSegment,
  onOpenAtlasForPlace,
}) => {
  if (!entity) return null;

  const character =
    entity.kind === 'character'
      ? characters.find((c) => c.id === entity.id)
      : undefined;
  const place =
    entity.kind === 'place' ? places.find((p) => p.id === entity.id) : undefined;

  return (
    <aside
      aria-label="بطاقة الفحص التفاعلية"
      data-testid="entity-inspector-drawer"
      className="fixed inset-y-0 left-0 z-40 w-full max-w-md overflow-y-auto border-r border-[#E4DDD0] bg-[#FBF9F5] p-6 shadow-xl dark:border-[#2E2A24] dark:bg-[#141210]"
    >
      <div className="flex items-start justify-between gap-4 border-b border-[#E4DDD0] pb-4 dark:border-[#2E2A24]">
        <div className="flex items-center gap-2.5">
          {entity.kind === 'character' ? (
            <User className="h-5 w-5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
          ) : (
            <MapPin className="h-5 w-5 text-[#854D0E] dark:text-[#FBBF24]" aria-hidden="true" />
          )}
          <div>
            <h2 className="font-editorial-ar text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
              {character?.name ?? place?.name ?? 'معلومة مقيدة بنقطة القراءة'}
            </h2>
            {(character?.originalName || place?.originalName) && (
              <p className="font-editorial-en text-xs text-[#78716C] dark:text-[#A8A29E]">
                {character?.originalName ?? place?.originalName}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق بطاقة الفحص"
          className="rounded-md p-1.5 text-[#57534E] hover:bg-[#EBE6DF] dark:text-[#A8A29E] dark:hover:bg-[#24211D] cursor-pointer"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Spoiler Guard Banner */}
      <div className="mt-4 flex items-center gap-2 rounded-md border border-[#14532D]/25 bg-[#F0FDF4]/60 px-3 py-2 text-xs text-[#14532D] dark:border-[#86EFAC]/25 dark:bg-[#14261B] dark:text-[#86EFAC]">
        <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          نطاق الحماية الزمنية: يعرض فقط ما انكشف حتى المقطع #{checkpointOrder}.
        </span>
      </div>

      {!character && !place && (
        <div className="mt-6 rounded-md border border-[#E4DDD0] p-4 text-sm text-[#57534E] dark:border-[#2E2A24] dark:text-[#A8A29E]">
          لم ينكشف هذا الكيان بعد عند نقطة القراءة الحالية (#{checkpointOrder}). تقدّم في القراءة للوصول إلى موضعه في النص.
        </div>
      )}

      {character && (
        <div className="mt-5 space-y-6 text-sm">
          <section>
            <h3 className="text-xs font-semibold text-[#78716C] dark:text-[#A8A29E]">
              التعريف حتى موضع القراءة
            </h3>
            <p className="mt-1.5 leading-relaxed text-[#1C1917] dark:text-[#EAE5DC]">
              {character.identitySummary}
            </p>
          </section>

          <section>
            <h3 className="text-xs font-semibold text-[#78716C] dark:text-[#A8A29E]">
              الصفات الموثقة بالنص
            </h3>
            {character.traits.length > 0 ? (
              <ul className="mt-2 space-y-2">
                {character.traits.map((t, idx) => (
                  <li
                    key={idx}
                    className="rounded border border-[#E4DDD0] bg-white/70 p-2.5 dark:border-[#2E2A24] dark:bg-[#1A1815]"
                  >
                    <p>{t.trait}</p>
                    <button
                      type="button"
                      onClick={() => onJumpToSegment(t.sourceSegmentId)}
                      className="mt-1 inline-flex items-center gap-1 text-xs text-[#1E3A8A] hover:underline dark:text-[#93C5FD] cursor-pointer"
                    >
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      <span>المصدر: {t.sourceSegmentId}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-xs text-[#78716C] dark:text-[#A8A29E]">
                لم تتوفر معلومات كافية عن الصفات حتى موضع القراءة الحالي.
              </p>
            )}
          </section>

          <section>
            <h3 className="text-xs font-semibold text-[#78716C] dark:text-[#A8A29E]">
              الملف الأسلوبي للشخصية (من كلامها المتاح فقط)
            </h3>
            {character.derivedStyleProfile ? (
              <dl className="mt-2 space-y-1.5 rounded border border-[#E4DDD0] bg-white/70 p-3 text-xs dark:border-[#2E2A24] dark:bg-[#1A1815]">
                <div>
                  <dt className="inline font-semibold">نبرة الحديث: </dt>
                  <dd className="inline">{character.derivedStyleProfile.toneOfSpeech}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold">طول الجمل وبنيتها: </dt>
                  <dd className="inline">{character.derivedStyleProfile.sentenceLength}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold">مستوى الرسمية: </dt>
                  <dd className="inline">{character.derivedStyleProfile.formalityLevel}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold">التعبير الانفعالي: </dt>
                  <dd className="inline">{character.derivedStyleProfile.emotionalExpression}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold">المفردات المعتادة: </dt>
                  <dd className="inline">
                    {character.derivedStyleProfile.habitualVocabulary.join('، ') || '—'}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="mt-1.5 text-xs text-[#78716C] dark:text-[#A8A29E]">
                لم تتحدث الشخصية بعد حتى موضع القراءة الحالي.
              </p>
            )}
          </section>

          <section>
            <h3 className="text-xs font-semibold text-[#78716C] dark:text-[#A8A29E]">
              العلاقات المعروفة حاليًا
            </h3>
            {character.relationships.length > 0 ? (
              <ul className="mt-2 space-y-2">
                {character.relationships.map((r, idx) => (
                  <li
                    key={idx}
                    className="rounded border border-[#E4DDD0] bg-white/70 p-2.5 dark:border-[#2E2A24] dark:bg-[#1A1815]"
                  >
                    <p className="font-medium">{r.targetName}</p>
                    <p className="text-xs text-[#57534E] dark:text-[#D6D3D1]">{r.relation}</p>
                    <button
                      type="button"
                      onClick={() => onJumpToSegment(r.sourceSegmentId)}
                      className="mt-1 inline-flex items-center gap-1 text-xs text-[#1E3A8A] hover:underline dark:text-[#93C5FD] cursor-pointer"
                    >
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      <span>الدليل النصي ({r.sourceSegmentId})</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-xs text-[#78716C] dark:text-[#A8A29E]">
                لم تتوفر علاقات موثقة لهذه الشخصية حتى موضع القراءة الحالي.
              </p>
            )}
          </section>

          <section>
            <h3 className="text-xs font-semibold text-[#78716C] dark:text-[#A8A29E]">
              سجل الأفعال والأحداث بالترتيب
            </h3>
            {character.actions.length > 0 ? (
              <ol className="mt-2 space-y-2">
                {character.actions.map((act, idx) => (
                  <li
                    key={idx}
                    className="rounded border border-[#E4DDD0] bg-white/70 p-2.5 dark:border-[#2E2A24] dark:bg-[#1A1815]"
                  >
                    <div className="flex items-center justify-between text-xs text-[#78716C] dark:text-[#A8A29E]">
                      <span>الموضع #{act.order}</span>
                      {act.placeName && <span>{act.placeName}</span>}
                    </div>
                    <p className="mt-1">{act.description}</p>
                    <button
                      type="button"
                      onClick={() => onJumpToSegment(act.sourceSegmentId)}
                      className="mt-1 inline-flex items-center gap-1 text-xs text-[#1E3A8A] hover:underline dark:text-[#93C5FD] cursor-pointer"
                    >
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      <span>الانتقال إلى المقطع الداعم</span>
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-1.5 text-xs text-[#78716C] dark:text-[#A8A29E]">
                لا توجد أفعال مسجلة حتى الآن.
              </p>
            )}
          </section>
        </div>
      )}

      {place && (
        <div className="mt-5 space-y-6 text-sm">
          <section className="space-y-1">
            <p className="text-xs text-[#78716C] dark:text-[#A8A29E]">
              {place.siteType} · {place.region}
            </p>
            {place.descriptions.map((d, idx) => (
              <div key={idx} className="rounded border border-[#E4DDD0] bg-white/70 p-3 dark:border-[#2E2A24] dark:bg-[#1A1815]">
                <p>{d.text}</p>
                <button
                  type="button"
                  onClick={() => onJumpToSegment(d.sourceSegmentId)}
                  className="mt-1 inline-flex items-center gap-1 text-xs text-[#1E3A8A] hover:underline dark:text-[#93C5FD] cursor-pointer"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  <span>المصدر ({d.sourceSegmentId})</span>
                </button>
              </div>
            ))}
          </section>

          <section>
            <h3 className="text-xs font-semibold text-[#78716C] dark:text-[#A8A29E]">
              الشخصيات التي وصلت إليه حتى الآن
            </h3>
            {place.charactersArrived.length > 0 ? (
              <ul className="mt-2 space-y-1.5">
                {place.charactersArrived.map((ca, idx) => (
                  <li key={idx} className="flex items-center justify-between rounded border border-[#E4DDD0] px-3 py-2 text-xs dark:border-[#2E2A24]">
                    <span className="font-medium">{ca.characterName}</span>
                    <button
                      type="button"
                      onClick={() => onJumpToSegment(ca.sourceSegmentId)}
                      className="text-[#1E3A8A] hover:underline dark:text-[#93C5FD] cursor-pointer"
                    >
                      المقطع #{ca.revealOrder}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-xs text-[#78716C] dark:text-[#A8A29E]">
                لم تصل أي شخصية إلى هذا الموقع حتى موضع القراءة الحالي.
              </p>
            )}
          </section>

          <section>
            <h3 className="text-xs font-semibold text-[#78716C] dark:text-[#A8A29E]">
              الأحداث التي وقعت فيه حتى الآن
            </h3>
            {(() => {
              const placeEvents = events.filter((e) => e.placeId === place.id);
              return placeEvents.length > 0 ? (
                <ul className="mt-2 space-y-2">
                  {placeEvents.map((evt) => (
                    <li key={evt.id} className="rounded border border-[#E4DDD0] p-2.5 text-xs dark:border-[#2E2A24]">
                      <p className="font-semibold">{evt.title}</p>
                      <p className="mt-1 text-[#57534E] dark:text-[#D6D3D1]">{evt.description}</p>
                      <button
                        type="button"
                        onClick={() => onJumpToSegment(evt.sourceSegmentId)}
                        className="mt-1 text-[#1E3A8A] hover:underline dark:text-[#93C5FD] cursor-pointer"
                      >
                        المصدر: {evt.sourceSegmentId}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-xs text-[#78716C] dark:text-[#A8A29E]">
                  لم تُسجل أحداث في هذا المكان حتى موضع القراءة الحالي.
                </p>
              );
            })()}
          </section>

          {place.mapPosition && (
            <button
              type="button"
              onClick={() => onOpenAtlasForPlace(place.id)}
              className="w-full rounded-md bg-[#1E3A8A] px-4 py-2 text-xs font-medium text-white hover:bg-[#172D6B] cursor-pointer"
            >
              عرض الموقع على الأطلس الجغرافي ({place.mapPosition.certainty === 'confirmed' ? 'موقع مؤكد' : 'موقع تقريبي'})
            </button>
          )}
        </div>
      )}
    </aside>
  );
};
