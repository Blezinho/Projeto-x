import { useEffect, useState } from 'react';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import { Ebook } from '../types';

export function usePublishedEbooks() {
  const [ebooks, setEbooks] = useState<Ebook[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'ebooks'), where('status', '==', 'published'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Ebook, 'id'>),
        }));
        setEbooks(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'ebooks');
      }
    );
    return () => unsub();
  }, []);

  return { ebooks, loading };
}

export async function fetchEbookById(ebookId: string): Promise<Ebook | null> {
  try {
    const snap = await getDoc(doc(db, 'ebooks', ebookId));
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Omit<Ebook, 'id'>) };
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `ebooks/${ebookId}`);
  }
}
