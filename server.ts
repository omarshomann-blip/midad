import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  askLiteraryAssistant,
  getProviderStatus,
  processLiteraryBatch,
  type AssistantInput,
  type ProcessBatchInput,
} from './server/aiRouter';
import { extractBookFromBuffer } from './server/bookExtractor';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '8mb' }));

  app.post('/api/books/extract', upload.single('file'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'لم يتم إرفاق أي ملف.' });
      }
      const extracted = await extractBookFromBuffer(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype
      );
      return res.json(extracted);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'تعذر استخراج النص من هذا الملف.';
      return res.status(422).json({ error: message });
    }
  });

  app.get('/api/ai/status', (req, res) => {
    const allowPaid = req.query.allowPaid === 'true';
    res.json(getProviderStatus(allowPaid));
  });

  app.post('/api/ai/process-batch', async (req, res) => {
    try {
      const body = req.body as Partial<ProcessBatchInput>;
      if (!body || !Array.isArray(body.segments) || body.segments.length === 0) {
        return res.status(400).json({
          error: 'يجب إرسال مصفوفة مقاطع غير فارغة للمعالجة.',
        });
      }
      if (!body.styleSettings || !body.styleSettings.style) {
        return res.status(400).json({
          error: 'إعدادات الأسلوب الأدبي مطلوبة.',
        });
      }

      const output = await processLiteraryBatch({
        bookTitle: typeof body.bookTitle === 'string' ? body.bookTitle : undefined,
        author: typeof body.author === 'string' ? body.author : undefined,
        chapterTitle:
          typeof body.chapterTitle === 'string' ? body.chapterTitle : undefined,
        segments: body.segments,
        precedingNeighborTexts: Array.isArray(body.precedingNeighborTexts)
          ? body.precedingNeighborTexts
          : [],
        followingLookaheadTexts: Array.isArray(body.followingLookaheadTexts)
          ? body.followingLookaheadTexts
          : [],
        styleSettings: body.styleSettings,
        glossary: Array.isArray(body.glossary) ? body.glossary : [],
        characterVoices: Array.isArray(body.characterVoices)
          ? body.characterVoices
          : [],
        priorContextSummary:
          typeof body.priorContextSummary === 'string'
            ? body.priorContextSummary
            : '',
        allowPaidModels: Boolean(body.allowPaidModels),
      });

      return res.json(output);
    } catch (err: unknown) {
      const statusCode =
        typeof (err as { statusCode?: unknown })?.statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : 500;
      const message =
        err instanceof Error
          ? err.message
          : 'حدث خطأ غير متوقع أثناء معالجة الدفعة.';
      return res.status(statusCode).json({ error: message });
    }
  });

  app.post('/api/ai/assistant', async (req, res) => {
    try {
      const body = req.body as Partial<AssistantInput>;
      if (!body || typeof body.question !== 'string' || !body.question.trim()) {
        return res.status(400).json({
          error: 'يرجى كتابة سؤال واضح للمساعد الأدبي.',
        });
      }
      if (!Array.isArray(body.visibleSegments)) {
        return res.status(400).json({
          error: 'بيانات المقاطع المتاحة مطلوبة للإجابة الموثقة.',
        });
      }

      const reply = await askLiteraryAssistant({
        question: body.question.trim(),
        bookTitle: typeof body.bookTitle === 'string' ? body.bookTitle : 'الكتاب الحالي',
        author: typeof body.author === 'string' ? body.author : '',
        currentChapterTitle:
          typeof body.currentChapterTitle === 'string' ? body.currentChapterTitle : '',
        checkpointOrder:
          typeof body.checkpointOrder === 'number' ? body.checkpointOrder : 1,
        visibleSegments: body.visibleSegments,
        visibleCharacters: Array.isArray(body.visibleCharacters)
          ? body.visibleCharacters
          : [],
        visiblePlaces: Array.isArray(body.visiblePlaces) ? body.visiblePlaces : [],
        visibleEvents: Array.isArray(body.visibleEvents) ? body.visibleEvents : [],
        glossary: Array.isArray(body.glossary) ? body.glossary : [],
        allowPaidModels: Boolean(body.allowPaidModels),
      });

      return res.json(reply);
    } catch (err: unknown) {
      const statusCode =
        typeof (err as { statusCode?: unknown })?.statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : 500;
      const message =
        err instanceof Error
          ? err.message
          : 'تعذر الحصول على رد من المساعد الأدبي.';
      return res.status(statusCode).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MIDĀD server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MIDĀD server:', err);
  process.exit(1);
});
