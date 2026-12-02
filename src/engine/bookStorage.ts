import { FLAGSHIP_BOOK } from '../data/flagshipBook';
import type { BookDocument, ReaderPreferences } from '../types/midad';

const DB_NAME = 'midad_books_db';
const DB_VERSION = 1;
const STORE_NAME = 'books';

const LEGACY_STORAGE_KEYS = ['midad_library_v3', 'midad_library_v2'];
const ACTIVE_BOOK_KEY = 'midad_active_book_v3';
const THEME_KEY = 'midad_theme_v2';
const PREFS_KEY = 'midad_reader_prefs_v1';

export const DEFAULT_READER_PREFS: ReaderPreferences = {
  displayMode: 'translation',
  fontSize: 20,
  lineHeight: 1.95,
  pageWidth: 'medium',
  paperTheme: 'alabaster',
  showGentleSpeakerCue: true,
};

function openBooksDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function loadBooksFromLocalStorageFallback(): BookDocument[] | null {
  if (typeof localStorage === 'undefined') return null;
  for (const key of LEGACY_STORAGE_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as BookDocument[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // ignore corrupted localStorage entry
    }
  }
  return null;
}

/**
 * Persists a lightweight snapshot to localStorage (omitting huge rawSourceText if needed)
 * so tiny metadata stays accessible, while IndexedDB holds the 100% full lossless BookDocuments.
 */
function writeLocalStorageBestEffort(books: BookDocument[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LEGACY_STORAGE_KEYS[0], JSON.stringify(books));
  } catch {
    try {
      const compact = books.map((b) => ({
        ...b,
        rawSourceText: undefined,
      }));
      localStorage.setItem(LEGACY_STORAGE_KEYS[0], JSON.stringify(compact));
    } catch {
      // Ignore quota exceeded on localStorage; IndexedDB handles large books
    }
  }
}

export async function loadBooksFromStorage(): Promise<BookDocument[]> {
  if (typeof indexedDB !== 'undefined') {
    try {
      const db = await openBooksDb();
      const stored = await new Promise<BookDocument[]>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as BookDocument[]) ?? []);
        req.onerror = () => reject(req.error);
      });
      db.close();

      if (stored.length > 0) {
        return stored;
      }

      // Migrate legacy localStorage books cleanly into IndexedDB on first load
      const legacy = loadBooksFromLocalStorageFallback();
      if (legacy && legacy.length > 0) {
        await saveBooksToStorage(legacy);
        return legacy;
      }
    } catch {
      // Fallback to localStorage below
    }
  }

  return loadBooksFromLocalStorageFallback() ?? [FLAGSHIP_BOOK];
}

export async function saveBooksToStorage(books: BookDocument[]): Promise<void> {
  writeLocalStorageBestEffort(books);

  if (typeof indexedDB === 'undefined') return;

  try {
    const db = await openBooksDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      for (const book of books) {
        store.put(book);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Best-effort fallback already written to localStorage
  }
}

export function loadSavedBooksSync(): BookDocument[] {
  return loadBooksFromLocalStorageFallback() ?? [FLAGSHIP_BOOK];
}

export function loadActiveBookIdSync(fallbackList: BookDocument[]): string {
  try {
    if (typeof localStorage !== 'undefined') {
      const savedId = localStorage.getItem(ACTIVE_BOOK_KEY);
      if (savedId && fallbackList.some((b) => b.id === savedId)) return savedId;
    }
  } catch {
    // ignore
  }
  return fallbackList[0]?.id ?? FLAGSHIP_BOOK.id;
}

export function saveActiveBookIdSync(id: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ACTIVE_BOOK_KEY, id);
    }
  } catch {
    // ignore
  }
}

export function loadReaderPrefsSync(): ReaderPreferences {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) {
        return {
          ...DEFAULT_READER_PREFS,
          ...(JSON.parse(raw) as Partial<ReaderPreferences>),
        };
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_READER_PREFS;
}

export function saveReaderPrefsSync(prefs: ReaderPreferences): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    }
  } catch {
    // ignore
  }
}

export function loadDarkModeSync(): boolean {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(THEME_KEY) === 'dark';
    }
  } catch {
    // ignore
  }
  return false;
}

export function saveDarkModeSync(dark: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    }
  } catch {
    // ignore
  }
}
