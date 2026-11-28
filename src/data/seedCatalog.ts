import { collection, deleteDoc, doc, getDocs, limit, query, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import { Ebook } from '../types';

export const STARTER_EBOOKS: Ebook[] = [
  {
    id: 'financas-mocambique',
    title: 'Finanças Pessoais em Moçambique: Do Salário à Independência',
    author: 'Mateus Chissano',
    description:
      'Um guia directo e adaptado à realidade moçambicana para organizar o orçamento mensal em meticais, criar fundo de emergência, evitar armadilhas de crédito e construir património passo a passo.',
    niche: 'Finanças Pessoais',
    price: 450,
    currency: 'MZN',
    coverUrl: '/src/assets/images/cover_financas_mocambique_1795805012088.jpg',
    filePath: 'ebooks_files/financas-mocambique/financas-mocambique.pdf',
    fileType: 'pdf',
    status: 'published',
    salesCount: 42,
    ratingAvg: 4.8,
    ratingCount: 15,
    createdAt: '2026-10-12T09:00:00.000Z',
  },
  {
    id: 'negocios-maputo',
    title: 'Negócios Digitais em Maputo: Guia Prático para Empreendedores',
    author: 'Cláudia Mondlane',
    description:
      'Estratégias testadas para lançar, validar e escalar negócios digitais em Moçambique, desde vendas por WhatsApp e pagamentos via M-Pesa/e-Mola até fidelização de clientes em todo o país.',
    niche: 'Empreendedorismo',
    price: 650,
    currency: 'MZN',
    coverUrl: '/src/assets/images/cover_negocios_maputo_1795805012320.jpg',
    filePath: 'ebooks_files/negocios-maputo/negocios-maputo.epub',
    fileType: 'epub',
    status: 'published',
    salesCount: 68,
    ratingAvg: 4.9,
    ratingCount: 24,
    createdAt: '2026-11-04T14:30:00.000Z',
  },
  {
    id: 'cozinha-mocambicana',
    title: 'Cozinha Moçambicana Contemporânea: Sabores da Costa ao Planalto',
    author: 'Chef Armando Macamo',
    description:
      'Mais de 40 receitas ilustradas que celebram ingredientes locais — da matapa e caril de caranguejo ao frango à zambeziana — com técnicas modernas para preparar em casa com precisão.',
    niche: 'Gastronomia',
    price: 520,
    currency: 'MZN',
    coverUrl: '/src/assets/images/cover_cozinha_mocambicana_1795805013301.jpg',
    filePath: 'ebooks_files/cozinha-mocambicana/cozinha-mocambicana.epub',
    fileType: 'epub',
    status: 'published',
    salesCount: 31,
    ratingAvg: 4.7,
    ratingCount: 11,
    createdAt: '2026-11-18T11:15:00.000Z',
  },
];

const SEEDED_STORAGE_KEY = 'pagefy_initial_seeded_v1';

export async function seedStarterEbooksIfEmpty(
  force = false,
  sellerId?: string
): Promise<boolean> {
  if (!force && typeof window !== 'undefined' && window.localStorage.getItem(SEEDED_STORAGE_KEY)) {
    return false;
  }
  try {
    if (!force) {
      const snap = await getDocs(query(collection(db, 'ebooks'), limit(1)));
      if (!snap.empty) {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(SEEDED_STORAGE_KEY, '1');
        }
        return false;
      }
    }
    for (const book of STARTER_EBOOKS) {
      const { id, ...payload } = book;
      await setDoc(doc(db, 'ebooks', id), {
        ...payload,
        ...(sellerId ? { sellerId } : {}),
      });
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(SEEDED_STORAGE_KEY, '1');
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'ebooks');
  }
}

export async function draftStarterEbooks(): Promise<void> {
  try {
    for (const book of STARTER_EBOOKS) {
      await updateDoc(doc(db, 'ebooks', book.id), { status: 'draft' }).catch(() => undefined);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'ebooks');
  }
}

export async function removeStarterEbooks(): Promise<void> {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(SEEDED_STORAGE_KEY, '1');
    }
    for (const book of STARTER_EBOOKS) {
      await deleteDoc(doc(db, 'ebooks', book.id)).catch(() => undefined);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'ebooks');
  }
}
