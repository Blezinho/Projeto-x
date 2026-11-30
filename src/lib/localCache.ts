import { Bookmark, Ebook, Entitlement, Order, ReadingProgress, UserProfile } from '../types';

const KEYS = {
  ebooks: 'pagefy_cache_ebooks_v1',
  profile: (uid: string) => `pagefy_cache_profile_v1_${uid}`,
  entitlements: (uid: string) => `pagefy_cache_entitlements_v1_${uid}`,
  progress: (uid: string) => `pagefy_cache_progress_v1_${uid}`,
  bookmarks: (uid: string, ebookId: string) =>
    `pagefy_cache_bookmarks_v1_${uid}_${ebookId}`,
  orders: (uid: string) => `pagefy_cache_orders_v1_${uid}`,
  sessionHint: 'pagefy_has_session_hint_v1',
};

export function getSessionHint(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(KEYS.sessionHint) === '1';
  } catch {
    return false;
  }
}

export function setSessionHint(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (active) {
      window.localStorage.setItem(KEYS.sessionHint, '1');
    } else {
      window.localStorage.removeItem(KEYS.sessionHint);
    }
  } catch {
    // Ignora caso localStorage esteja indisponível
  }
}

function readJson<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignora caso localStorage esteja cheio ou bloqueado em modo privado
  }
}

export function getCachedEbooks(): Ebook[] {
  const list = readJson<Ebook[]>(KEYS.ebooks);
  return Array.isArray(list) ? list : [];
}

export function setCachedEbooks(ebooks: Ebook[]): void {
  writeJson(KEYS.ebooks, ebooks);
}

export function getCachedUserProfile(uid: string): UserProfile | null {
  return readJson<UserProfile>(KEYS.profile(uid));
}

export function setCachedUserProfile(uid: string, profile: UserProfile): void {
  writeJson(KEYS.profile(uid), profile);
}

export function getCachedEntitlements(uid: string): Entitlement[] {
  const list = readJson<Entitlement[]>(KEYS.entitlements(uid));
  return Array.isArray(list) ? list : [];
}

export function setCachedEntitlements(uid: string, entitlements: Entitlement[]): void {
  writeJson(KEYS.entitlements(uid), entitlements);
}

export function getCachedReadingProgressMap(
  uid: string
): Record<string, ReadingProgress> {
  const map = readJson<Record<string, ReadingProgress>>(KEYS.progress(uid));
  return map && typeof map === 'object' ? map : {};
}

export function setCachedReadingProgressMap(
  uid: string,
  map: Record<string, ReadingProgress>
): void {
  writeJson(KEYS.progress(uid), map);
}

export function upsertCachedReadingProgress(
  uid: string,
  progress: ReadingProgress
): void {
  const map = getCachedReadingProgressMap(uid);
  map[progress.ebookId] = progress;
  setCachedReadingProgressMap(uid, map);
}

export function getCachedBookmarks(uid: string, ebookId: string): Bookmark[] {
  const list = readJson<Bookmark[]>(KEYS.bookmarks(uid, ebookId));
  return Array.isArray(list) ? list : [];
}

export function setCachedBookmarks(
  uid: string,
  ebookId: string,
  bookmarks: Bookmark[]
): void {
  writeJson(KEYS.bookmarks(uid, ebookId), bookmarks);
}

export function getCachedOrders(uid: string): Order[] {
  const list = readJson<Order[]>(KEYS.orders(uid));
  return Array.isArray(list) ? list : [];
}

export function setCachedOrders(uid: string, orders: Order[]): void {
  writeJson(KEYS.orders(uid), orders);
}

// Cache binário local em IndexedDB v2 para evitar leitura de ficheiros simulados antigos
const IDB_NAME = 'pagefy_local_books_v2';
const LEGACY_IDB_NAME = 'pagefy_local_books_v1';
const IDB_STORE = 'book_binaries';

interface StoredBookRecord {
  key: string;
  buffer: ArrayBuffer;
  mimeType: string;
  savedAt: number;
}

function openBooksDb(dbName = IDB_NAME): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(dbName, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function buildBinaryKeys(keys: { ebookId?: string; filePath?: string }): string[] {
  const list: string[] = [];
  if (keys.filePath?.trim()) list.push(`path:${keys.filePath.trim()}`);
  if (keys.ebookId?.trim()) list.push(`ebook:${keys.ebookId.trim()}`);
  return list;
}

export async function saveBookBinaryToCache(
  keys: { ebookId?: string; filePath?: string },
  buffer: ArrayBuffer,
  mimeType: string
): Promise<void> {
  const keyList = buildBinaryKeys(keys);
  if (keyList.length === 0 || !buffer.byteLength) return;

  const idb = await openBooksDb(IDB_NAME);
  if (!idb) return;

  const savedAt = Date.now();
  await Promise.all(
    keyList.map(
      (key) =>
        new Promise<void>((resolve) => {
          try {
            const tx = idb.transaction(IDB_STORE, 'readwrite');
            const store = tx.objectStore(IDB_STORE);
            store.put({
              key,
              buffer: buffer.slice(0),
              mimeType,
              savedAt,
            } satisfies StoredBookRecord);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
          } catch {
            resolve();
          }
        })
    )
  );
}

async function readBinaryFromDb(
  dbName: string,
  keys: { ebookId?: string; filePath?: string }
): Promise<{ buffer: ArrayBuffer; mimeType: string; savedAt: number } | null> {
  const keyList = buildBinaryKeys(keys);
  if (keyList.length === 0) return null;

  const idb = await openBooksDb(dbName);
  if (!idb) return null;

  for (const key of keyList) {
    const found = await new Promise<StoredBookRecord | null>((resolve) => {
      try {
        const tx = idb.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const req = store.get(key);
        req.onsuccess = () => resolve((req.result as StoredBookRecord) || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (found?.buffer && found.buffer.byteLength > 0) {
      return {
        buffer: found.buffer,
        mimeType: found.mimeType,
        savedAt: found.savedAt,
      };
    }
  }
  return null;
}

export async function getBookBinaryFromCache(keys: {
  ebookId?: string;
  filePath?: string;
}): Promise<{ buffer: ArrayBuffer; mimeType: string; savedAt: number } | null> {
  return readBinaryFromDb(IDB_NAME, keys);
}

export async function getLegacyBookBinaryFromCache(keys: {
  ebookId?: string;
  filePath?: string;
}): Promise<{ buffer: ArrayBuffer; mimeType: string; savedAt: number } | null> {
  return readBinaryFromDb(LEGACY_IDB_NAME, keys);
}

