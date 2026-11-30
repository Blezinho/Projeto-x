import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { ACTIVATION_LINK_HOURS, GUARANTEE_DAYS } from '../config';
import { db, storage } from './firebase';
import { uploadEbookBinaryToFirestore } from './ebookStorage';
import { handleFirestoreError, OperationType } from './firestoreError';
import { saveBookBinaryToCache } from './localCache';
import { generateOrderCode } from './whatsapp';
import {
  ActivationTokenDoc,
  Ebook,
  EbookFileType,
  EbookStatus,
  Entitlement,
  EntitlementHistoryEntry,
  normalizePhoneMZ,
  Order,
  PaymentMethod,
  Review,
  UserProfile,
} from '../types';

export function slugifyEbookId(title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || 'ebook'}-${suffix}`;
}

export function generateActivationToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `act_${hex}`;
}

export function addHoursIso(isoDate: string, hours: number): { iso: string; ts: Timestamp } {
  const d = new Date(isoDate);
  d.setHours(d.getHours() + hours);
  return { iso: d.toISOString(), ts: Timestamp.fromDate(d) };
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(isoDate);
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

let storageUnavailable = false;

export async function compressCoverToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();
    reader.onload = () => {
      img.onload = () => {
        const targetW = 480;
        const targetH = 720;
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Não foi possível processar a imagem.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        const scale = Math.max(targetW / img.width, targetH / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        const dx = (targetW - drawW) / 2;
        const dy = (targetH - drawH) / 2;
        ctx.drawImage(img, dx, dy, drawW, drawH);

        let quality = 0.82;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 270000 && quality > 0.35) {
          quality = Number((quality - 0.1).toFixed(2));
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Imagem inválida.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Falha ao ler a imagem.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadCoverWithFallback(
  ebookId: string,
  file: Blob,
  onProgress?: (pct: number) => void,
  fileNameHint?: string
): Promise<{ coverUrl: string; usedFallback: boolean; storageError?: string }> {
  if (storageUnavailable) {
    const fallbackUrl = await compressCoverToDataUrl(file);
    onProgress?.(100);
    return { coverUrl: fallbackUrl, usedFallback: true };
  }

  const hint = fileNameHint || (file instanceof File ? file.name : 'capa.jpg');
  const ext = hint.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
  const contentType =
    file.type || (ext === 'png' ? 'image/png' : 'image/jpeg');
  const storageRef = ref(storage, `covers/${ebookId}/${Date.now()}_capa.${ext}`);

  try {
    const url = await new Promise<string>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, file, { contentType });
      const timeout = setTimeout(() => {
        task.cancel();
        reject(new Error('Tempo limite excedido ao contactar o Firebase Storage.'));
      }, 2500);

      task.on(
        'state_changed',
        (snap) => {
          const pct = Math.round((snap.bytesTransferred / snap.totalBytes) * 100);
          onProgress?.(pct);
        },
        (err) => {
          clearTimeout(timeout);
          reject(err);
        },
        async () => {
          clearTimeout(timeout);
          try {
            const downloadUrl = await getDownloadURL(task.snapshot.ref);
            resolve(downloadUrl);
          } catch (e) {
            reject(e);
          }
        }
      );
    });
    return { coverUrl: url, usedFallback: false };
  } catch {
    storageUnavailable = true;
    const fallbackUrl = await compressCoverToDataUrl(file);
    onProgress?.(100);
    return {
      coverUrl: fallbackUrl,
      usedFallback: true,
    };
  }
}

export async function uploadPrivateEbookFile(
  ebookId: string,
  file: File,
  uploaderUid: string,
  onProgress?: (pct: number) => void
): Promise<{
  filePath: string;
  fileType: EbookFileType;
  firestoreSynced: boolean;
  storageUploaded: boolean;
}> {
  const lower = file.name.toLowerCase();
  const fileType: EbookFileType | null = lower.endsWith('.pdf')
    ? 'pdf'
    : lower.endsWith('.epub')
      ? 'epub'
      : null;

  if (!fileType) {
    throw new Error('Formato inválido. Carrega apenas ficheiros PDF ou EPUB.');
  }
  if (file.size === 0) {
    throw new Error('O ficheiro seleccionado está vazio.');
  }
  if (file.size > 45_000_000) {
    throw new Error(
      'O ficheiro excede o limite de 45 MB suportado no cofre privado da nuvem.'
    );
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `ebooks_files/${ebookId}/${Date.now()}_${safeName}`;
  const contentType: 'application/pdf' | 'application/epub+zip' =
    fileType === 'pdf' ? 'application/pdf' : 'application/epub+zip';

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // 1. Guarda na cache local IndexedDB v2 para leitura instantânea
  try {
    await saveBookBinaryToCache({ ebookId, filePath }, buffer, contentType);
  } catch {
    // Continua para envio obrigatório à base de dados
  }

  // 2. Persiste o binário real fragmentado no Firestore (/ebookFiles/{ebookId}/chunks)
  await uploadEbookBinaryToFirestore({
    ebookId,
    filePath,
    fileType,
    mimeType: contentType,
    bytes,
    uploadedBy: uploaderUid,
    onProgress,
  });

  // 3. Cópia opcional no Firebase Storage caso o bucket esteja provisionado
  let storageUploaded = false;
  if (!storageUnavailable) {
    try {
      const storageRef = ref(storage, filePath);
      await new Promise<void>((resolve, reject) => {
        const task = uploadBytesResumable(storageRef, file, { contentType });
        const timeout = setTimeout(() => {
          task.cancel();
          reject(new Error('Storage timeout'));
        }, 2500);

        task.on(
          'state_changed',
          () => undefined,
          (err) => {
            clearTimeout(timeout);
            reject(err);
          },
          () => {
            clearTimeout(timeout);
            resolve();
          }
        );
      });
      storageUploaded = true;
    } catch {
      storageUnavailable = true;
    }
  }

  onProgress?.(100);
  return { filePath, fileType, firestoreSynced: true, storageUploaded };
}

export function subscribeAllEbooks(onData: (ebooks: Ebook[]) => void): () => void {
  return onSnapshot(
    collection(db, 'ebooks'),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Ebook, 'id'>) }))
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'ebooks')
  );
}

export async function saveEbook(
  ebookId: string,
  payload: Omit<Ebook, 'id'>,
  isUpdate: boolean
): Promise<void> {
  const refDoc = doc(db, 'ebooks', ebookId);
  const cleanPayload = Object.fromEntries(
    Object.entries(payload).filter(([, value]) => value !== undefined)
  ) as Omit<Ebook, 'id'>;
  try {
    if (isUpdate) {
      await updateDoc(refDoc, cleanPayload);
    } else {
      await setDoc(refDoc, cleanPayload);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      `ebooks/${ebookId}`
    );
  }
}

export async function updateEbookStatus(
  ebookId: string,
  status: EbookStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'ebooks', ebookId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `ebooks/${ebookId}`);
  }
}

export async function deleteDraftEbook(ebookId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'ebooks', ebookId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `ebooks/${ebookId}`);
  }
}

export function subscribeAllOrders(onData: (orders: Order[]) => void): () => void {
  return onSnapshot(
    collection(db, 'orders'),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'orders')
  );
}

export function subscribeAllEntitlements(
  onData: (entitlements: Entitlement[]) => void
): () => void {
  return onSnapshot(
    collection(db, 'entitlements'),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Entitlement, 'id'>) }))
        .sort(
          (a, b) =>
            new Date(b.grantedAt).getTime() - new Date(a.grantedAt).getTime()
        );
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'entitlements')
  );
}

export function subscribeAllUsers(onData: (users: UserProfile[]) => void): () => void {
  return onSnapshot(
    collection(db, 'users'),
    (snap) => {
      const list = snap.docs.map((d) => ({
        uid: d.id,
        ...(d.data() as Omit<UserProfile, 'uid'>),
      }));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'users')
  );
}

export async function createWhatsAppOrderByAdmin(params: {
  ebook: Ebook;
  buyerPhone: string;
  agreedPrice: number;
}): Promise<Order> {
  const orderRef = doc(collection(db, 'orders'));
  const payload: Omit<Order, 'id'> = {
    code: generateOrderCode(),
    ebookId: params.ebook.id,
    ebookTitle: params.ebook.title,
    agreedPrice: params.agreedPrice,
    buyerPhone: normalizePhoneMZ(params.buyerPhone),
    origin: 'whatsapp_link',
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(orderRef, payload);
    return { id: orderRef.id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderRef.id}`);
  }
}

export async function confirmOrderPaymentByAdmin(params: {
  order: Order;
  method: PaymentMethod;
  amount: number;
  reference: string;
  adminEmail: string;
}): Promise<{ activationToken?: string; activationExpiresAt?: string }> {
  const orderRef = doc(db, 'orders', params.order.id);
  const freshSnap = await getDoc(orderRef);
  if (!freshSnap.exists()) {
    throw new Error('Pedido não encontrado.');
  }
  const freshOrder = freshSnap.data() as Omit<Order, 'id'>;
  if (freshOrder.status === 'confirmed') {
    throw new Error('Este pedido já foi confirmado anteriormente. O acesso não foi duplicado.');
  }
  if (freshOrder.status === 'cancelled' || freshOrder.status === 'refunded') {
    throw new Error('Não é possível confirmar um pedido cancelado ou reembolsado.');
  }

  const now = new Date().toISOString();
  const batch = writeBatch(db);

  let activationToken: string | undefined;
  let activationExpiresAt: string | undefined;

  const buyerUid = freshOrder.userId?.trim() || '';

  if (buyerUid) {
    // Fluxo A: comprador com conta — liberta acesso directo sem duplicar
    const entId = `${buyerUid}_${freshOrder.ebookId}`;
    const entRef = doc(db, 'entitlements', entId);
    const entSnap = await getDoc(entRef);

    const entry: EntitlementHistoryEntry = {
      action: 'granted',
      reason: `Pagamento confirmado (${params.method.toUpperCase()} Ref: ${params.reference.trim()})`,
      date: now,
      adminEmail: params.adminEmail,
    };

    if (!entSnap.exists()) {
      const newEnt: Omit<Entitlement, 'id'> = {
        userId: buyerUid,
        ebookId: freshOrder.ebookId,
        orderId: params.order.id,
        status: 'active',
        grantedAt: now,
        guaranteeEndsAt: addDaysIso(now, GUARANTEE_DAYS),
        history: [entry],
      };
      batch.set(entRef, newEnt);
    } else {
      const existingEnt = entSnap.data() as Omit<Entitlement, 'id'>;
      batch.update(entRef, {
        status: 'active',
        history: [...(existingEnt.history || []), entry].slice(-50),
      });
    }

    batch.update(orderRef, {
      status: 'confirmed',
      payment: {
        method: params.method,
        amount: params.amount,
        reference: params.reference.trim(),
        confirmedAt: now,
      },
    });
  } else {
    // Fluxo B: comprador sem conta — gera link de activação privado (48h)
    activationToken = generateActivationToken();
    const exp = addHoursIso(now, ACTIVATION_LINK_HOURS);
    activationExpiresAt = exp.iso;

    const tokenDoc: Omit<ActivationTokenDoc, 'id'> = {
      orderId: params.order.id,
      ebookId: freshOrder.ebookId,
      ebookTitle: freshOrder.ebookTitle,
      buyerPhone: normalizePhoneMZ(freshOrder.buyerPhone || ''),
      expiresAt: exp.iso,
      expiresAtTs: exp.ts,
      revoked: false,
      createdAt: now,
    };
    batch.set(doc(db, 'activationTokens', activationToken), tokenDoc);

    batch.update(orderRef, {
      status: 'confirmed',
      payment: {
        method: params.method,
        amount: params.amount,
        reference: params.reference.trim(),
        confirmedAt: now,
      },
      activationToken,
      activationExpiresAt,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${params.order.id}`);
  }

  // Incrementar contagem de vendas de forma isolada para nunca bloquear a libertação do acesso
  try {
    const ebookRef = doc(db, 'ebooks', freshOrder.ebookId);
    const ebookSnap = await getDoc(ebookRef);
    if (ebookSnap.exists()) {
      await updateDoc(ebookRef, { salesCount: increment(1) });
    }
  } catch (err) {
    console.warn('Contagem de vendas não actualizada automaticamente:', err);
  }

  return { activationToken, activationExpiresAt };
}

export async function regenerateActivationLinkByAdmin(
  order: Order
): Promise<{ token: string; expiresAt: string }> {
  if (!order.buyerPhone) {
    throw new Error('O pedido precisa de um telefone do comprador registado.');
  }
  const now = new Date().toISOString();
  const newToken = generateActivationToken();
  const exp = addHoursIso(now, ACTIVATION_LINK_HOURS);
  const batch = writeBatch(db);

  if (order.activationToken) {
    const oldRef = doc(db, 'activationTokens', order.activationToken);
    const oldSnap = await getDoc(oldRef);
    if (oldSnap.exists()) {
      batch.update(oldRef, { revoked: true });
    }
  }

  const newTokenDoc: Omit<ActivationTokenDoc, 'id'> = {
    orderId: order.id,
    ebookId: order.ebookId,
    ebookTitle: order.ebookTitle,
    buyerPhone: normalizePhoneMZ(order.buyerPhone),
    expiresAt: exp.iso,
    expiresAtTs: exp.ts,
    revoked: false,
    createdAt: now,
  };
  batch.set(doc(db, 'activationTokens', newToken), newTokenDoc);
  batch.update(doc(db, 'orders', order.id), {
    activationToken: newToken,
    activationExpiresAt: exp.iso,
  });

  try {
    await batch.commit();
    return { token: newToken, expiresAt: exp.iso };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${order.id}`);
  }
}

export async function invalidateActivationLinkByAdmin(order: Order): Promise<void> {
  const batch = writeBatch(db);
  if (order.activationToken) {
    const tokenRef = doc(db, 'activationTokens', order.activationToken);
    const tokenSnap = await getDoc(tokenRef);
    if (tokenSnap.exists()) {
      batch.update(tokenRef, { revoked: true });
    }
  }
  batch.update(doc(db, 'orders', order.id), {
    activationToken: '',
    activationExpiresAt: '',
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${order.id}`);
  }
}

export async function cancelOrderByAdmin(orderId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', orderId), { status: 'cancelled' });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function grantManualEntitlementByAdmin(params: {
  userId: string;
  ebookId: string;
  reason: string;
  adminEmail: string;
}): Promise<void> {
  const entId = `${params.userId}_${params.ebookId}`;
  const entRef = doc(db, 'entitlements', entId);
  const now = new Date().toISOString();
  const snap = await getDoc(entRef);

  try {
    if (!snap.exists()) {
      const payload: Omit<Entitlement, 'id'> = {
        userId: params.userId,
        ebookId: params.ebookId,
        orderId: `manual_${Date.now()}`,
        status: 'active',
        grantedAt: now,
        guaranteeEndsAt: addDaysIso(now, GUARANTEE_DAYS),
        history: [
          {
            action: 'granted',
            reason: params.reason.trim(),
            date: now,
            adminEmail: params.adminEmail,
          },
        ],
      };
      await setDoc(entRef, payload);
    } else {
      const existing = snap.data() as Omit<Entitlement, 'id'>;
      await updateDoc(entRef, {
        status: 'active',
        history: [
          ...existing.history,
          {
            action: 'restored',
            reason: params.reason.trim(),
            date: now,
            adminEmail: params.adminEmail,
          },
        ].slice(-50),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `entitlements/${entId}`);
  }
}

export async function revokeEntitlementByAdmin(params: {
  entitlement: Entitlement;
  reason: string;
  adminEmail: string;
}): Promise<void> {
  const entRef = doc(db, 'entitlements', params.entitlement.id);
  const now = new Date().toISOString();
  const entry: EntitlementHistoryEntry = {
    action: 'revoked',
    reason: params.reason.trim(),
    date: now,
    adminEmail: params.adminEmail,
  };
  try {
    await updateDoc(entRef, {
      status: 'revoked',
      history: [...params.entitlement.history, entry].slice(-50),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `entitlements/${params.entitlement.id}`
    );
  }
}

export async function restoreEntitlementByAdmin(params: {
  entitlement: Entitlement;
  reason: string;
  adminEmail: string;
}): Promise<void> {
  const entRef = doc(db, 'entitlements', params.entitlement.id);
  const now = new Date().toISOString();
  const entry: EntitlementHistoryEntry = {
    action: 'restored',
    reason: params.reason.trim(),
    date: now,
    adminEmail: params.adminEmail,
  };
  try {
    await updateDoc(entRef, {
      status: 'active',
      history: [...params.entitlement.history, entry].slice(-50),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `entitlements/${params.entitlement.id}`
    );
  }
}

export async function fetchActivationToken(
  token: string
): Promise<ActivationTokenDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'activationTokens', token));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<ActivationTokenDoc, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `activationTokens/${token}`);
  }
}

export async function claimActivationToken(params: {
  tokenDoc: ActivationTokenDoc;
  userId: string;
  confirmedPhone: string;
}): Promise<void> {
  const normalized = normalizePhoneMZ(params.confirmedPhone);
  if (!normalized || normalized !== params.tokenDoc.buyerPhone) {
    throw new Error(
      'O número de telemóvel indicado não corresponde ao registado neste pedido.'
    );
  }
  if (params.tokenDoc.revoked) {
    throw new Error('Este link de activação foi invalidado pelo administrador.');
  }
  if (params.tokenDoc.usedAt) {
    throw new Error('Este link de activação já foi utilizado anteriormente.');
  }
  if (new Date(params.tokenDoc.expiresAt).getTime() <= Date.now()) {
    throw new Error('Este link de activação expirou (prazo de 48 horas). Solicita um novo ao administrador.');
  }

  const now = new Date().toISOString();
  const entId = `${params.userId}_${params.tokenDoc.ebookId}`;
  const entSnap = await getDoc(doc(db, 'entitlements', entId));
  if (entSnap.exists()) {
    throw new Error('Já existe um acesso associado a esta conta para este e-book.');
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'activationTokens', params.tokenDoc.id), {
    usedAt: now,
    claimedByUid: params.userId,
    confirmedPhone: normalized,
  });

  batch.update(doc(db, 'orders', params.tokenDoc.orderId), {
    userId: params.userId,
    activationUsedAt: now,
  });

  const newEntitlement: Omit<Entitlement, 'id'> = {
    userId: params.userId,
    ebookId: params.tokenDoc.ebookId,
    orderId: params.tokenDoc.orderId,
    status: 'active',
    grantedAt: now,
    guaranteeEndsAt: addDaysIso(now, GUARANTEE_DAYS),
    history: [
      {
        action: 'granted',
        reason: 'Activação de compra WhatsApp via link único',
        date: now,
        adminEmail: 'sistema',
      },
    ],
  };
  batch.set(doc(db, 'entitlements', entId), newEntitlement);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `activationTokens/${params.tokenDoc.id}`
    );
  }
}

export function subscribeAllReviews(onData: (reviews: Review[]) => void): () => void {
  return onSnapshot(
    collection(db, 'reviews'),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) }))
        .sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'reviews')
  );
}

async function recomputeEbookRating(ebookId: string): Promise<void> {
  const ebookRef = doc(db, 'ebooks', ebookId);
  const ebookSnap = await getDoc(ebookRef);
  if (!ebookSnap.exists()) return;

  const visibleSnap = await getDocs(
    query(
      collection(db, 'reviews'),
      where('ebookId', '==', ebookId),
      where('hidden', '==', false)
    )
  );
  const list = visibleSnap.docs.map((d) => d.data() as Omit<Review, 'id'>);
  const ratingCount = list.length;
  const ratingAvg =
    ratingCount > 0
      ? Number(
          (list.reduce((acc, r) => acc + r.rating, 0) / ratingCount).toFixed(2)
        )
      : 0;
  await updateDoc(ebookRef, { ratingAvg, ratingCount });
}

export async function setReviewHiddenByAdmin(
  review: Review,
  hidden: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reviews', review.id), {
      hidden,
      updatedAt: new Date().toISOString(),
    });
    await recomputeEbookRating(review.ebookId);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reviews/${review.id}`);
  }
}

export async function deleteReviewByAdmin(review: Review): Promise<void> {
  try {
    await deleteDoc(doc(db, 'reviews', review.id));
    await recomputeEbookRating(review.ebookId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reviews/${review.id}`);
  }
}
