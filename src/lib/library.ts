import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';
import {
  getCachedBookmarks,
  getCachedEntitlements,
  getCachedReadingProgressMap,
  setCachedBookmarks,
  setCachedEntitlements,
  setCachedReadingProgressMap,
  upsertCachedReadingProgress,
} from './localCache';
import { Bookmark, Entitlement, ReadingProgress } from '../types';

export function subscribeUserActiveEntitlements(
  userId: string,
  onData: (entitlements: Entitlement[]) => void
): () => void {
  const cached = getCachedEntitlements(userId).filter((e) => e.status === 'active');
  if (cached.length > 0) {
    onData(cached);
  }

  const q = query(
    collection(db, 'entitlements'),
    where('userId', '==', userId),
    where('status', '==', 'active')
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Entitlement, 'id'>),
      }));
      setCachedEntitlements(userId, list);
      onData(list);
    },
    (error) => {
      console.warn('A usar acessos em cache local:', error.message);
      onData(getCachedEntitlements(userId).filter((e) => e.status === 'active'));
    }
  );
}

export function subscribeUserEntitlements(
  userId: string,
  onData: (entitlements: Entitlement[]) => void
): () => void {
  const cached = getCachedEntitlements(userId);
  if (cached.length > 0) {
    onData(cached);
  }

  const q = query(
    collection(db, 'entitlements'),
    where('userId', '==', userId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Entitlement, 'id'>),
      }));
      setCachedEntitlements(userId, list);
      onData(list);
    },
    (error) => {
      console.warn('A usar acessos em cache local:', error.message);
      onData(getCachedEntitlements(userId));
    }
  );
}

export function subscribeUserReadingProgress(
  userId: string,
  onData: (progressMap: Record<string, ReadingProgress>) => void
): () => void {
  const cached = getCachedReadingProgressMap(userId);
  if (Object.keys(cached).length > 0) {
    onData(cached);
  }

  const q = query(
    collection(db, 'readingProgress'),
    where('userId', '==', userId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const localMap = getCachedReadingProgressMap(userId);
      const map: Record<string, ReadingProgress> = { ...localMap };
      snap.docs.forEach((d) => {
        const data = d.data() as Omit<ReadingProgress, 'id'>;
        const remote: ReadingProgress = { id: d.id, ...data };
        const local = map[data.ebookId];
        if (
          !local ||
          new Date(remote.updatedAt).getTime() >= new Date(local.updatedAt).getTime()
        ) {
          map[data.ebookId] = remote;
        }
      });
      setCachedReadingProgressMap(userId, map);
      onData(map);
    },
    (error) => {
      console.warn('A usar progresso em cache local:', error.message);
      onData(getCachedReadingProgressMap(userId));
    }
  );
}

export async function fetchReadingProgress(
  userId: string,
  ebookId: string
): Promise<ReadingProgress | null> {
  const id = `${userId}_${ebookId}`;
  const local = getCachedReadingProgressMap(userId)[ebookId] || null;
  try {
    const snap = await getDoc(doc(db, 'readingProgress', id));
    if (!snap.exists()) return local;
    const remote: ReadingProgress = {
      id: snap.id,
      ...(snap.data() as Omit<ReadingProgress, 'id'>),
    };
    if (
      local &&
      new Date(local.updatedAt).getTime() > new Date(remote.updatedAt).getTime()
    ) {
      return local;
    }
    upsertCachedReadingProgress(userId, remote);
    return remote;
  } catch {
    return local;
  }
}

export async function saveReadingProgress(params: {
  userId: string;
  ebookId: string;
  position: string;
  percent: number;
}): Promise<void> {
  const id = `${params.userId}_${params.ebookId}`;
  const payload: Omit<ReadingProgress, 'id'> = {
    userId: params.userId,
    ebookId: params.ebookId,
    position: params.position.slice(0, 500),
    percent: Math.max(0, Math.min(100, Math.round(params.percent))),
    updatedAt: new Date().toISOString(),
  };
  upsertCachedReadingProgress(params.userId, { id, ...payload });
  try {
    await setDoc(doc(db, 'readingProgress', id), payload);
  } catch (error) {
    console.warn('Progresso guardado localmente; sincronização pendente:', error);
  }
}

export function subscribeEbookBookmarks(
  userId: string,
  ebookId: string,
  onData: (bookmarks: Bookmark[]) => void
): () => void {
  const cached = getCachedBookmarks(userId, ebookId);
  if (cached.length > 0) {
    onData(cached);
  }

  const q = query(
    collection(db, 'bookmarks'),
    where('userId', '==', userId),
    where('ebookId', '==', ebookId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Bookmark, 'id'>) }))
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      setCachedBookmarks(userId, ebookId, list);
      onData(list);
    },
    (error) => {
      console.warn('A usar marcadores em cache local:', error.message);
      onData(getCachedBookmarks(userId, ebookId));
    }
  );
}

export async function addBookmark(params: {
  userId: string;
  ebookId: string;
  position: string;
  label: string;
}): Promise<void> {
  const refDoc = doc(collection(db, 'bookmarks'));
  const payload: Omit<Bookmark, 'id'> = {
    userId: params.userId,
    ebookId: params.ebookId,
    position: params.position.slice(0, 500),
    label: params.label.trim().slice(0, 140) || 'Marcador',
    createdAt: new Date().toISOString(),
  };
  const next = [{ id: refDoc.id, ...payload }, ...getCachedBookmarks(params.userId, params.ebookId)];
  setCachedBookmarks(params.userId, params.ebookId, next);
  try {
    await setDoc(refDoc, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `bookmarks/${refDoc.id}`);
  }
}

export async function deleteBookmark(bookmarkId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'bookmarks', bookmarkId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `bookmarks/${bookmarkId}`);
  }
}
