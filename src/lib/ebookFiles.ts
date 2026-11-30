import {
  doc,
  getDoc,
  getDocFromServer,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';
import { EbookFileType } from '../types';

// 450 KB por bloco -> ~614 KB em Base64 (bem abaixo do limite de 1 MB por documento no Firestore)
const CHUNK_RAW_BYTES = 450 * 1024;
export const MAX_FIRESTORE_VAULT_BYTES = 30 * 1024 * 1024; // 30 MB (~69 blocos, limite das regras <= 80)

export interface EbookFileMetaDoc {
  ebookId: string;
  filePath: string;
  fileType: EbookFileType;
  mimeType: string;
  totalBytes: number;
  chunkCount: number;
  updatedAt: string;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const sliceSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += sliceSize) {
    const chunk = bytes.subarray(i, i + sliceSize);
    parts.push(String.fromCharCode(...chunk));
  }
  return btoa(parts.join(''));
}

export function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function formatChunkId(index: number): string {
  return String(index).padStart(4, '0');
}

export async function uploadEbookBinaryToFirestoreVault(params: {
  ebookId: string;
  filePath: string;
  fileType: EbookFileType;
  mimeType: string;
  buffer: ArrayBuffer;
  onProgress?: (pct: number) => void;
}): Promise<void> {
  const totalBytes = params.buffer.byteLength;
  if (totalBytes <= 0) {
    throw new Error('O ficheiro do e-book está vazio.');
  }
  if (totalBytes > MAX_FIRESTORE_VAULT_BYTES) {
    throw new Error(
      'Este ficheiro ultrapassa 30 MB e o Firebase Storage não está activo neste projecto. Comprime o PDF para menos de 30 MB ou activa o Firebase Storage na consola.'
    );
  }

  const allBytes = new Uint8Array(params.buffer);
  const chunkCount = Math.ceil(totalBytes / CHUNK_RAW_BYTES);
  const updatedAt = new Date().toISOString();

  const metaRef = doc(db, 'ebookFiles', params.ebookId);
  const metaPayload: EbookFileMetaDoc = {
    ebookId: params.ebookId,
    filePath: params.filePath,
    fileType: params.fileType,
    mimeType: params.mimeType,
    totalBytes,
    chunkCount,
    updatedAt,
  };

  // Escreve em lotes de até 5 blocos por commit (< 3.5 MB por pedido, bem abaixo do limite de 10 MB)
  const BATCH_CHUNK_SIZE = 5;
  params.onProgress?.(10);

  for (let start = 0; start < chunkCount; start += BATCH_CHUNK_SIZE) {
    const end = Math.min(chunkCount, start + BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);

    if (start === 0) {
      batch.set(metaRef, metaPayload);
    }

    for (let idx = start; idx < end; idx += 1) {
      const byteStart = idx * CHUNK_RAW_BYTES;
      const byteEnd = Math.min(totalBytes, byteStart + CHUNK_RAW_BYTES);
      const slice = allBytes.subarray(byteStart, byteEnd);
      const chunkRef = doc(
        db,
        'ebookFiles',
        params.ebookId,
        'chunks',
        formatChunkId(idx)
      );
      batch.set(chunkRef, {
        ebookId: params.ebookId,
        index: idx,
        data: uint8ArrayToBase64(slice),
      });
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `ebookFiles/${params.ebookId}`
      );
    }

    const pct = Math.min(98, Math.round(10 + (end / chunkCount) * 88));
    params.onProgress?.(pct);
  }

  params.onProgress?.(100);
}

export async function checkEbookVaultExists(ebookId: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'ebookFiles', ebookId));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function downloadEbookBinaryFromFirestoreVault(
  ebookId: string
): Promise<{
  buffer: ArrayBuffer;
  mimeType: string;
  fileType: EbookFileType;
  filePath: string;
} | null> {
  const metaRef = doc(db, 'ebookFiles', ebookId);
  const metaSnap = await getDocFromServer(metaRef)
    .catch(() => getDoc(metaRef))
    .catch(() => null);

  if (!metaSnap?.exists()) {
    return null;
  }

  const meta = metaSnap.data() as EbookFileMetaDoc;
  if (!meta.chunkCount || meta.chunkCount < 1) {
    return null;
  }

  const parts: Uint8Array[] = new Array(meta.chunkCount);
  const PARALLEL = 6;

  for (let start = 0; start < meta.chunkCount; start += PARALLEL) {
    const end = Math.min(meta.chunkCount, start + PARALLEL);
    const indices = Array.from({ length: end - start }, (_, i) => start + i);
    const loaded = await Promise.all(
      indices.map(async (idx) => {
        const chunkRef = doc(
          db,
          'ebookFiles',
          ebookId,
          'chunks',
          formatChunkId(idx)
        );
        const snap = await getDocFromServer(chunkRef).catch(() => getDoc(chunkRef));
        if (!snap.exists()) {
          throw new Error(`Bloco ${idx + 1} do ficheiro em falta no Firestore.`);
        }
        const raw = (snap.data() as { data?: string }).data || '';
        return { idx, bytes: base64ToUint8Array(raw) };
      })
    );
    for (const item of loaded) {
      parts[item.idx] = item.bytes;
    }
  }

  const totalLen = parts.reduce((acc, p) => acc + p.byteLength, 0);
  const combined = new Uint8Array(totalLen);
  let offset = 0;
  for (const part of parts) {
    combined.set(part, offset);
    offset += part.byteLength;
  }

  return {
    buffer: combined.buffer,
    mimeType:
      meta.mimeType ||
      (meta.fileType === 'epub' ? 'application/epub+zip' : 'application/pdf'),
    fileType: meta.fileType === 'epub' ? 'epub' : 'pdf',
    filePath: meta.filePath,
  };
}
