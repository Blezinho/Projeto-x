import { useEffect, useState } from 'react';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { STARTER_EBOOKS } from '../data/seedCatalog';
import { db } from '../lib/firebase';
import { getCachedEbooks, setCachedEbooks } from '../lib/localCache';
import { Ebook } from '../types';

export function usePublishedEbooks() {
  const initialCached = getCachedEbooks();
  const [ebooks, setEbooks] = useState<Ebook[]>(initialCached);
  const [loading, setLoading] = useState(initialCached.length === 0);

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
        setCachedEbooks(list);
        setLoading(false);
      },
      (error) => {
        console.warn('Catálogo carregado a partir da cache local:', error.message);
        const cached = getCachedEbooks();
        if (cached.length > 0) {
          setEbooks(cached);
        } else {
          setEbooks(STARTER_EBOOKS);
        }
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  return { ebooks, loading };
}

export function getCachedEbookById(ebookId: string): Ebook | null {
  const cached = getCachedEbooks().find((b) => b.id === ebookId);
  if (cached) return cached;
  const starter = STARTER_EBOOKS.find((b) => b.id === ebookId);
  return starter || null;
}

export async function fetchEbookById(ebookId: string): Promise<Ebook | null> {
  try {
    const snap = await getDoc(doc(db, 'ebooks', ebookId));
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Omit<Ebook, 'id'>) };
    }
  } catch (error) {
    console.warn('A ler metadados da cache local:', error);
  }

  return getCachedEbookById(ebookId);
}
