import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';
import { Ebook, Entitlement, Refund, Review } from '../types';

export function subscribeUserRefunds(
  userId: string,
  onData: (refunds: Refund[]) => void
): () => void {
  const q = query(collection(db, 'refunds'), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Refund, 'id'>) }))
        .sort(
          (a, b) =>
            new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
        );
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'refunds')
  );
}

export function subscribeAllRefunds(onData: (refunds: Refund[]) => void): () => void {
  return onSnapshot(
    collection(db, 'refunds'),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Refund, 'id'>) }))
        .sort(
          (a, b) =>
            new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
        );
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'refunds')
  );
}

export async function createRefundRequest(params: {
  orderId: string;
  userId: string;
  ebookId: string;
  reason: string;
}): Promise<void> {
  const entSnap = await getDoc(
    doc(db, 'entitlements', `${params.userId}_${params.ebookId}`)
  );
  if (!entSnap.exists()) {
    throw new Error('Não existe acesso registado para este pedido.');
  }
  const ent = entSnap.data() as Omit<Entitlement, 'id'>;
  if (Date.now() > new Date(ent.guaranteeEndsAt).getTime()) {
    throw new Error('O prazo de garantia de 7 dias já terminou para este título.');
  }

  const refDoc = doc(collection(db, 'refunds'));
  const payload: Omit<Refund, 'id'> = {
    orderId: params.orderId,
    userId: params.userId,
    ebookId: params.ebookId,
    requestedAt: new Date().toISOString(),
    ...(params.reason.trim() ? { reason: params.reason.trim().slice(0, 800) } : {}),
    status: 'pending',
  };

  try {
    await setDoc(refDoc, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `refunds/${refDoc.id}`);
  }
}

export async function confirmRefundByAdmin(params: {
  refund: Refund;
  refundReference: string;
  adminEmail: string;
}): Promise<void> {
  if (!params.refundReference.trim()) {
    throw new Error('Indica a referência do reembolso efectuado.');
  }
  if (params.refund.status === 'completed') {
    throw new Error('Este reembolso já foi confirmado.');
  }

  const now = new Date().toISOString();
  const batch = writeBatch(db);

  // 1. Marcar reembolso concluído
  batch.update(doc(db, 'refunds', params.refund.id), {
    status: 'completed',
    refundReference: params.refundReference.trim().slice(0, 120),
    completedAt: now,
  });

  // 2. Marcar pedido como Reembolsado (mantendo no histórico)
  const orderRef = doc(db, 'orders', params.refund.orderId);
  const orderSnap = await getDoc(orderRef);
  if (orderSnap.exists()) {
    batch.update(orderRef, { status: 'refunded' });
  }

  // 3. Revogar acesso na biblioteca
  const entId = `${params.refund.userId}_${params.refund.ebookId}`;
  const entRef = doc(db, 'entitlements', entId);
  const entSnap = await getDoc(entRef);
  if (entSnap.exists()) {
    const ent = entSnap.data() as Omit<Entitlement, 'id'>;
    batch.update(entRef, {
      status: 'revoked',
      history: [
        ...ent.history,
        {
          action: 'revoked',
          reason: `Reembolso confirmado (Ref: ${params.refundReference.trim()})`,
          date: now,
          adminEmail: params.adminEmail,
        },
      ].slice(-50),
    });
  }

  // 4. Ocultar avaliação do cliente reembolsado e recalcular contagens do e-book
  const revId = `${params.refund.userId}_${params.refund.ebookId}`;
  const revRef = doc(db, 'reviews', revId);
  const revSnap = await getDoc(revRef);
  if (revSnap.exists()) {
    batch.update(revRef, { hidden: true, updatedAt: now });
  }

  const ebookRef = doc(db, 'ebooks', params.refund.ebookId);
  const ebookSnap = await getDoc(ebookRef);
  if (ebookSnap.exists()) {
    const ebookData = ebookSnap.data() as Omit<Ebook, 'id'>;
    const newSales = Math.max(0, (ebookData.salesCount || 0) - 1);

    const allRevsSnap = await getDocs(
      query(
        collection(db, 'reviews'),
        where('ebookId', '==', params.refund.ebookId),
        where('hidden', '==', false)
      )
    );
    const remainingRevs = allRevsSnap.docs
      .filter((d) => d.id !== revId)
      .map((d) => d.data() as Omit<Review, 'id'>);

    const ratingCount = remainingRevs.length;
    const ratingAvg =
      ratingCount > 0
        ? Number(
            (
              remainingRevs.reduce((acc, r) => acc + r.rating, 0) / ratingCount
            ).toFixed(2)
          )
        : 0;

    batch.update(ebookRef, {
      salesCount: newSales,
      ratingAvg,
      ratingCount,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `refunds/${params.refund.id}`);
  }
}

export async function rejectRefundByAdmin(refundId: string): Promise<void> {
  const now = new Date().toISOString();
  try {
    await setDoc(
      doc(db, 'refunds', refundId),
      { status: 'rejected', completedAt: now },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `refunds/${refundId}`);
  }
}
