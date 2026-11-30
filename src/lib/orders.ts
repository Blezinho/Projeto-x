import {
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';
import { getCachedOrders, setCachedOrders } from './localCache';
import { generateOrderCode } from './whatsapp';
import { Ebook, normalizePhoneMZ, Order } from '../types';

export async function createMarketplaceOrder(params: {
  userId: string;
  buyerPhone?: string;
  ebook: Ebook;
}): Promise<Order> {
  const orderRef = doc(collection(db, 'orders'));
  const code = generateOrderCode();
  const createdAt = new Date().toISOString();
  const normalizedPhone = params.buyerPhone
    ? normalizePhoneMZ(params.buyerPhone)
    : undefined;

  const payload: Omit<Order, 'id'> = {
    code,
    ebookId: params.ebook.id,
    ebookTitle: params.ebook.title,
    agreedPrice: params.ebook.price,
    userId: params.userId,
    ...(normalizedPhone ? { buyerPhone: normalizedPhone } : {}),
    origin: 'marketplace',
    status: 'pending',
    createdAt,
  };

  try {
    await setDoc(orderRef, payload);
    return { id: orderRef.id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderRef.id}`);
  }
}

export async function cancelPendingOrder(orderId: string): Promise<void> {
  const orderRef = doc(db, 'orders', orderId);
  try {
    await updateDoc(orderRef, { status: 'cancelled' });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export function subscribeUserOrders(
  userId: string,
  onData: (orders: Order[]) => void
): () => void {
  const cached = getCachedOrders(userId);
  if (cached.length > 0) {
    onData(cached);
  }

  const q = query(collection(db, 'orders'), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      setCachedOrders(userId, list);
      onData(list);
    },
    (error) => {
      console.warn('A usar pedidos em cache local:', error.message);
      onData(getCachedOrders(userId));
    }
  );
}
