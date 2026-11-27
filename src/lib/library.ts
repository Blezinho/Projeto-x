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
import { Bookmark, Entitlement, ReadingProgress } from '../types';

export function subscribeUserActiveEntitlements(
  userId: string,
  onData: (entitlements: Entitlement[]) => void
): () => void {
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
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'entitlements')
  );
}

export function subscribeUserEntitlements(
  userId: string,
  onData: (entitlements: Entitlement[]) => void
): () => void {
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
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'entitlements')
  );
}

export function subscribeUserReadingProgress(
  userId: string,
  onData: (progressMap: Record<string, ReadingProgress>) => void
): () => void {
  const q = query(
    collection(db, 'readingProgress'),
    where('userId', '==', userId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, ReadingProgress> = {};
      snap.docs.forEach((d) => {
        const data = d.data() as Omit<ReadingProgress, 'id'>;
        map[data.ebookId] = { id: d.id, ...data };
      });
      onData(map);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'readingProgress')
  );
}

export async function fetchReadingProgress(
  userId: string,
  ebookId: string
): Promise<ReadingProgress | null> {
  const id = `${userId}_${ebookId}`;
  try {
    const snap = await getDoc(doc(db, 'readingProgress', id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<ReadingProgress, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `readingProgress/${id}`);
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
  try {
    await setDoc(doc(db, 'readingProgress', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `readingProgress/${id}`);
  }
}

export function subscribeEbookBookmarks(
  userId: string,
  ebookId: string,
  onData: (bookmarks: Bookmark[]) => void
): () => void {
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
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'bookmarks')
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
