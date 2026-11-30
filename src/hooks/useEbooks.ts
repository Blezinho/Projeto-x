import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import appletConfig from '../../firebase-applet-config.json';
import { db } from '../lib/firebase';
import { getCachedEbooks, setCachedEbooks } from '../lib/localCache';
import { Ebook } from '../types';

function sortNewestFirst(list: Ebook[]): Ebook[] {
  return [...list].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

interface RestValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
}

async function fetchPublishedEbooksViaRest(): Promise<Ebook[]> {
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID || appletConfig.projectId;
  const dbId =
    import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
    appletConfig.firestoreDatabaseId ||
    '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents:runQuery`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'ebooks' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'status' },
            op: 'EQUAL',
            value: { stringValue: 'published' },
          },
        },
      },
    }),
  });
  if (!res.ok) return [];
  const rows = (await res.json()) as Array<{
    document?: { name: string; fields?: Record<string, RestValue> };
  }>;

  const num = (v?: RestValue): number => {
    if (!v) return 0;
    if (typeof v.doubleValue === 'number') return v.doubleValue;
    if (v.integerValue !== undefined) return Number(v.integerValue) || 0;
    return 0;
  };

  const out: Ebook[] = [];
  for (const row of rows) {
    const d = row.document;
    if (!d?.fields) continue;
    const f = d.fields;
    const id = d.name.split('/').pop() || '';
    if (!id) continue;
    out.push({
      id,
      sellerId: f.sellerId?.stringValue,
      title: f.title?.stringValue || 'E-book Pagefy',
      author: f.author?.stringValue || 'Pagefy',
      description: f.description?.stringValue || '',
      niche: f.niche?.stringValue || 'Geral',
      price: num(f.price),
      currency: 'MZN',
      coverUrl: f.coverUrl?.stringValue || '',
      filePath: f.filePath?.stringValue || '',
      fileType: f.fileType?.stringValue === 'epub' ? 'epub' : 'pdf',
      status: 'published',
      salesCount: num(f.salesCount),
      ratingAvg: num(f.ratingAvg),
      ratingCount: num(f.ratingCount),
      pageCount: f.pageCount ? num(f.pageCount) : undefined,
      createdAt: f.createdAt?.stringValue || new Date().toISOString(),
    });
  }
  return sortNewestFirst(out);
}

export function usePublishedEbooks() {
  const initialCached = sortNewestFirst(getCachedEbooks());
  const [ebooks, setEbooks] = useState<Ebook[]>(initialCached);
  const [loading, setLoading] = useState(initialCached.length === 0);

  useEffect(() => {
    const q = query(collection(db, 'ebooks'), where('status', '==', 'published'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = sortNewestFirst(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Ebook, 'id'>),
          }))
        );
        setEbooks(list);
        setCachedEbooks(list);
        setLoading(false);
      },
      async (error) => {
        console.warn('A recuperar catálogo via consulta directa ao Firestore:', error.message);
        try {
          const restList = await fetchPublishedEbooksViaRest();
          if (restList.length > 0) {
            setEbooks(restList);
            setCachedEbooks(restList);
            setLoading(false);
            return;
          }
        } catch {
          // Segue para cache local real
        }
        const cached = sortNewestFirst(getCachedEbooks());
        setEbooks(cached);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  return { ebooks, loading };
}

export function getCachedEbookById(ebookId: string): Ebook | null {
  return getCachedEbooks().find((b) => b.id === ebookId) || null;
}

export async function fetchEbookById(ebookId: string): Promise<Ebook | null> {
  try {
    const refDoc = doc(db, 'ebooks', ebookId);
    const snap = await getDocFromServer(refDoc).catch(() => getDoc(refDoc));
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Omit<Ebook, 'id'>) };
    }
  } catch (error) {
    console.warn('A ler metadados da cache local:', error);
  }

  return getCachedEbookById(ebookId);
}
