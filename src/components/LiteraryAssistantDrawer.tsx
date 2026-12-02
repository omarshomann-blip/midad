import React, { useState } from 'react';
import { BookOpen, Loader2, Send, ShieldCheck, Sparkles, X } from 'lucide-react';
import type { FilteredBookKnowledge } from '../engine/spoilerGuard';
import type { AssistantMessage, AssistantReply, BookDocument } from '../types/midad';

interface LiteraryAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  book: BookDocument;
  knowledge: FilteredBookKnowledge;
  currentChapterTitle: string;
  allowPaidModels: boolean;
  onOpenPassage: (segmentId: string) => void;
}

export const LiteraryAssistantDrawer: React.FC<LiteraryAssistantDrawerProps> = ({
  isOpen,
  onClose,
  book,
  knowledge,
  currentChapterTitle,
  allowPaidModels,
  onOpenPassage,
}) => {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const suggestedQuestions = [
    knowledge.characters[0]
      ? `ماذا نعرف عن ${knowledge.characters[0].name} حتى الآن؟`
      : 'من الشخصيات التي ظهرت حتى الآن؟',
    'ما الحدث الأبرز في الفصل الحالي؟',
    knowledge.glossary[0]
      ? `ما معنى «${knowledge.glossary[0].approvedArabic}» في سياق الرواية؟`
      : 'هل توجد مصطلحات أو تلميحات مهمة هنا؟',
  ];

  const askQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || isLoading) return;

    setError(null);
    const userMsg: AssistantMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const visibleSegs = knowledge.segments.filter(
        (s) => s.order <= knowledge.checkpointOrder
      );

      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          bookTitle: book.title,
          author: book.author,
          currentChapterTitle,
          checkpointOrder: knowledge.checkpointOrder,
          visibleSegments: visibleSegs.map((s) => ({
            id: s.id,
            order: s.order,
            chapterTitle: s.chapterTitle,
            originalText: s.originalText,
            translatedText: s.translatedText,
            speakerName: s.speaker?.speakerName,
          })),
          visibleCharacters: knowledge.characters.map((c) => ({
            name: c.name,
            originalName: c.originalName,
            identitySummary: c.identitySummary,
            traits: c.traits.map((t) => t.trait),
          })),
          visiblePlaces: knowledge.places.map((p) => ({
            name: p.name,
            originalName: p.originalName,
            region: p.region,
            descriptions: p.descriptions.map((d) => d.text),
          })),
          visibleEvents: knowledge.events.map((e) => ({
            title: e.title,
            description: e.description,
            sourceSegmentId: e.sourceSegmentId,
          })),
          glossary: knowledge.glossary.map((g) => ({
            originalTerm: g.originalTerm,
            approvedArabic: g.approvedArabic,
            documentedDefinition: g.documentedDefinition,
          })),
          allowPaidModels,
        }),
      });

      const data = (await res.json()) as AssistantReply & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'تعذر الحصول على إجابة من المساعد الأدبي.');
      }

      const assistantMsg: AssistantMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        text: data.answer,
        basis: data.basis,
        citations: data.citations,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'حدث خطأ أثناء استشارة المساعد الأدبي.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const renderBasisLabel = (basis?: AssistantMessage['basis']) => {
    if (basis === 'from_text') {
      return (
        <span className="text-[11px] font-semibold text-[#14532D] dark:text-[#86EFAC]">
          من النص
        </span>
      );
    }
    if (basis === 'inference') {
      return (
        <span className="text-[11px] font-semibold text-[#854D0E] dark:text-[#FBBF24]">
          استنتاج من النص
        </span>
      );
    }
    return (
      <span className="text-[11px] font-semibold text-[#57534E] dark:text-[#A8A29E]">
        غير متاح في النص حتى هذا الموضع
      </span>
    );
  };

  return (
    <aside
      role="dialog"
      aria-label="المساعد الأدبي"
      data-testid="literary-assistant-drawer"
      className="fixed inset-y-0 left-0 z-40 flex w-full max-w-md flex-col border-r border-[#E4DDD0] bg-[#FBF9F5] shadow-2xl dark:border-[#2E2A24] dark:bg-[#141210]"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#E4DDD0] px-5 py-4 dark:border-[#2E2A24]">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
          <div>
            <h2 className="font-editorial-ar text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
              المساعد الأدبي
            </h2>
            <p className="text-[11px] text-[#78716C] dark:text-[#A8A29E]">
              يجيب من الكتاب فقط دون حرق الأحداث القادمة
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-md border border-[#D6CEBE] px-2.5 py-1 text-xs font-medium text-[#44403C] hover:bg-[#EBE6DF] dark:border-[#3A352D] dark:text-[#D6D3D1] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          <span>العودة للقراءة</span>
        </button>
      </div>

      {/* Checkpoint Grounding Strip */}
      <div className="flex items-center justify-between border-b border-[#E4DDD0]/70 bg-[#F7F4EE] px-5 py-2 text-[11px] text-[#14532D] dark:border-[#2E2A24] dark:bg-[#181613] dark:text-[#86EFAC]">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>نطاق المعرفة المقيد: حتى الموضع #{knowledge.checkpointOrder}</span>
        </span>
        <span className="text-[#78716C] dark:text-[#A8A29E] truncate max-w-[160px]">
          {currentChapterTitle}
        </span>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {messages.length === 0 && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
              اسأل عن أي شخصية أو حدث أو كلمة غامضة في «{book.title}». يعتمد المساعد حصرًا على ما وصلتَ إليه في القراءة ويُظهر مصدر الإجابة.
            </p>
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-[#78716C] dark:text-[#A8A29E]">
                أسئلة مقترحة:
              </p>
              {suggestedQuestions.map((q, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => void askQuestion(q)}
                  className="block w-full rounded-md border border-[#E4DDD0] bg-white px-3 py-2 text-right text-xs text-[#1C1917] hover:border-[#1E3A8A] dark:border-[#2E2A24] dark:bg-[#181613] dark:text-[#EAE5DC] cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-lg p-3.5 text-sm leading-relaxed ${
              msg.role === 'user'
                ? 'bg-[#1E3A8A]/8 text-[#1C1917] dark:bg-[#93C5FD]/12 dark:text-[#F5F2EB]'
                : 'border border-[#E4DDD0] bg-white text-[#1C1917] dark:border-[#2E2A24] dark:bg-[#181613] dark:text-[#EAE5DC]'
            }`}
          >
            {msg.role === 'assistant' && (
              <div className="mb-1.5 flex items-center justify-between">
                {renderBasisLabel(msg.basis)}
              </div>
            )}

            <p className="whitespace-pre-line">{msg.text}</p>

            {msg.citations && msg.citations.length > 0 && (
              <div className="mt-3 space-y-1.5 border-t border-[#E4DDD0]/70 pt-2.5 dark:border-[#2E2A24]">
                {msg.citations.map((cit, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onOpenPassage(cit.segmentId)}
                    className="flex w-full items-start gap-2 rounded bg-[#F7F4EE] p-2 text-right text-xs hover:bg-[#EBE6DF] dark:bg-[#121110] dark:hover:bg-[#1F1C18] cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold text-[#1E3A8A] dark:text-[#93C5FD]">
                        من النص — فتح المقطع الأصلي (#{cit.order})
                      </span>
                      <p className="mt-0.5 truncate text-[11px] text-[#57534E] dark:text-[#A8A29E]" dir="auto">
                        {cit.quote}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        {isLoading && (
          <div className="flex items-center gap-2 text-xs text-[#57534E] dark:text-[#A8A29E]">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>يفحص المساعد المقاطع المقروءة للتحقق من الإجابة...</span>
          </div>
        )}

        {error && (
          <div className="rounded-md border border-[#9A3412]/40 bg-[#FEF2F2] p-3 text-xs text-[#9A3412] dark:border-[#FDBA74]/30 dark:bg-[#291813] dark:text-[#FDBA74]">
            {error}
          </div>
        )}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void askQuestion(input);
        }}
        className="border-t border-[#E4DDD0] p-4 dark:border-[#2E2A24]"
      >
        <div className="flex items-center gap-2">
          <label htmlFor="assistant-question-input" className="sr-only">
            اسأل المساعد الأدبي
          </label>
          <input
            id="assistant-question-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="اسأل عن شخصية أو حدث أو كلمة..."
            className="flex-1 rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-sm text-[#1C1917] dark:border-[#3A352D] dark:bg-[#181613] dark:text-[#F5F2EB]"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            aria-label="إرسال السؤال"
            className="rounded-md bg-[#1E3A8A] p-2.5 text-white hover:bg-[#172D6B] disabled:opacity-50 cursor-pointer"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </form>
    </aside>
  );
};
