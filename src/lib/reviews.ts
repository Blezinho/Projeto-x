import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';
import { Review } from '../types';

export async function fetchPublicReviewsForEbook(
  ebookId: string
): Promise<Review[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'reviews'),
        where('ebookId', '==', ebookId),
        where('hidden', '==', false)
      )
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) }))
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reviews');
  }
}

export async function fetchUserReviewForEbook(
  userId: string,
  ebookId: string
): Promise<Review | null> {
  const revId = `${userId}_${ebookId}`;
  try {
    const snap = await getDoc(doc(db, 'reviews', revId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Review, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `reviews/${revId}`);
  }
}

export async function upsertVerifiedReview(params: {
  userId: string;
  userName: string;
  ebookId: string;
  rating: number;
  comment: string;
}): Promise<{ ratingAvg: number; ratingCount: number }> {
  const revId = `${params.userId}_${params.ebookId}`;
  const revRef = doc(db, 'reviews', revId);
  const now = new Date().toISOString();

  const existing = await getDoc(revRef);
  try {
    if (!existing.exists()) {
      const payload: Omit<Review, 'id'> = {
        userId: params.userId,
        userName: params.userName.trim().slice(0, 120) || 'Leitor Pagefy',
        ebookId: params.ebookId,
        rating: Math.max(1, Math.min(5, Math.round(params.rating))),
        ...(params.comment.trim()
          ? { comment: params.comment.trim().slice(0, 1200) }
          : {}),
        verified: true,
        hidden: false,
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(revRef, payload);
    } else {
      await updateDoc(revRef, {
        userName: params.userName.trim().slice(0, 120) || 'Leitor Pagefy',
        rating: Math.max(1, Math.min(5, Math.round(params.rating))),
        comment: params.comment.trim().slice(0, 1200),
        updatedAt: now,
      });
    }

    // Recalcular média e total de avaliações visíveis
    const snap = await getDocs(
      query(
        collection(db, 'reviews'),
        where('ebookId', '==', params.ebookId),
        where('hidden', '==', false)
      )
    );
    const list = snap.docs.map((d) => d.data() as Omit<Review, 'id'>);
    const ratingCount = list.length;
    const ratingAvg =
      ratingCount > 0
        ? Number(
            (list.reduce((acc, r) => acc + r.rating, 0) / ratingCount).toFixed(2)
          )
        : 0;

    await updateDoc(doc(db, 'ebooks', params.ebookId), {
      ratingAvg,
      ratingCount,
    });

    return { ratingAvg, ratingCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `reviews/${revId}`);
  }
}
