import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  setDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';
import { EbookFileType } from '../types';

// 450 KiB de bytes brutos -> exactamente 614.400 caracteres Base64 (< 700.000 limite nas regras e < 1 MiB do Firestore)
export const CHUNK_RAW_BYTES = 450 * 1024;
export const MAX_FIRESTORE_BOOK_BYTES = 45_000_000;
export const MAX_CHUNKS = 100;

export const STARTER_SAMPLE_IDS = new Set([
  'financas-mocambique',
  'negocios-maputo',
  'cozinha-mocambicana',
]);

export interface EbookFileManifest {
  ebookId: string;
  filePath: string;
  fileType: EbookFileType;
  mimeType: 'application/pdf' | 'application/epub+zip';
  totalBytes: number;
  chunkCount: number;
  uploadedBy: string;
  updatedAt: string;
}

export function formatChunkId(index: number): string {
  return `chunk_${String(index).padStart(4, '0')}`;
}

export function uint8ToBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  const sliceSize = 0x8000;
  for (let i = 0; i < bytes.length; i += sliceSize) {
    const slice = bytes.subarray(i, Math.min(i + sliceSize, bytes.length));
    parts.push(String.fromCharCode(...slice));
  }
  const binary = parts.join('');
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

export function base64ToUint8(base64: string): Uint8Array {
  if (typeof atob === 'function') {
    const binary = atob(base64);
    const len = binary.length;
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  return new Uint8Array(Buffer.from(base64, 'base64'));
}

export function splitBytesIntoBase64Chunks(bytes: Uint8Array): string[] {
  if (bytes.byteLength === 0) {
    throw new Error('O ficheiro está vazio.');
  }
  if (bytes.byteLength > MAX_FIRESTORE_BOOK_BYTES) {
    throw new Error(
      'O ficheiro excede o limite de 45 MB suportado na nuvem Pagefy. Comprime ligeiramente o PDF antes de enviar.'
    );
  }
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.byteLength; offset += CHUNK_RAW_BYTES) {
    const slice = bytes.subarray(
      offset,
      Math.min(offset + CHUNK_RAW_BYTES, bytes.byteLength)
    );
    chunks.push(uint8ToBase64(slice));
  }
  if (chunks.length > MAX_CHUNKS) {
    throw new Error('O ficheiro excede o número máximo de partes permitidas (100).');
  }
  return chunks;
}

export function assembleChunksToUint8(
  chunks: string[],
  expectedTotalBytes?: number
): Uint8Array {
  const decoded = chunks.map((chunk) => base64ToUint8(chunk));
  const computedTotal = decoded.reduce((acc, part) => acc + part.byteLength, 0);
  const out = new Uint8Array(expectedTotalBytes || computedTotal);
  let offset = 0;
  for (const part of decoded) {
    if (offset + part.byteLength > out.byteLength) {
      throw new Error('Dados corrompidos ao reconstruir o e-book.');
    }
    out.set(part, offset);
    offset += part.byteLength;
  }
  if (expectedTotalBytes && offset !== expectedTotalBytes) {
    throw new Error('Tamanho final do ficheiro não corresponde ao manifesto.');
  }
  return out;
}

export async function uploadEbookBinaryToFirestore(params: {
  ebookId: string;
  filePath: string;
  fileType: EbookFileType;
  mimeType: 'application/pdf' | 'application/epub+zip';
  bytes: Uint8Array;
  uploadedBy: string;
  onProgress?: (pct: number) => void;
}): Promise<EbookFileManifest> {
  const { ebookId, filePath, fileType, mimeType, bytes, uploadedBy, onProgress } = params;

  if (!uploadedBy) {
    throw new Error('Sessão do administrador necessária para enviar o ficheiro.');
  }

  const base64Chunks = splitBytesIntoBase64Chunks(bytes);
  const manifestRef = doc(db, 'ebookFiles', ebookId);

  let previousChunkCount = 0;
  try {
    const prevSnap = await getDocFromServer(manifestRef).catch(() => getDoc(manifestRef));
    if (prevSnap.exists()) {
      previousChunkCount = Number((prevSnap.data() as EbookFileManifest).chunkCount || 0);
    }
  } catch {
    previousChunkCount = 0;
  }

  onProgress?.(10);

  const batchConcurrency = 4;
  let completed = 0;
  for (let start = 0; start < base64Chunks.length; start += batchConcurrency) {
    const slice = base64Chunks.slice(start, start + batchConcurrency);
    try {
      await Promise.all(
        slice.map((data, idx) => {
          const index = start + idx;
          const chunkId = formatChunkId(index);
          return setDoc(doc(db, 'ebookFiles', ebookId, 'chunks', chunkId), {
            ebookId,
            index,
            data,
          });
        })
      );
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `ebookFiles/${ebookId}/chunks`
      );
    }
    completed += slice.length;
    const pct = Math.min(92, 10 + Math.round((completed / base64Chunks.length) * 82));
    onProgress?.(pct);
  }

  const manifest: EbookFileManifest = {
    ebookId,
    filePath,
    fileType,
    mimeType,
    totalBytes: bytes.byteLength,
    chunkCount: base64Chunks.length,
    uploadedBy,
    updatedAt: new Date().toISOString(),
  };

  try {
    await setDoc(manifestRef, manifest);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `ebookFiles/${ebookId}`);
  }

  if (previousChunkCount > base64Chunks.length) {
    for (let i = base64Chunks.length; i < previousChunkCount; i += 1) {
      await deleteDoc(doc(db, 'ebookFiles', ebookId, 'chunks', formatChunkId(i))).catch(
        () => undefined
      );
    }
  }

  onProgress?.(100);
  return manifest;
}

export async function downloadEbookBinaryFromFirestore(
  ebookId: string,
  onProgress?: (pct: number) => void
): Promise<{
  bytes: Uint8Array;
  mimeType: 'application/pdf' | 'application/epub+zip';
  filePath: string;
} | null> {
  const manifestRef = doc(db, 'ebookFiles', ebookId);
  const manifestSnap = await getDocFromServer(manifestRef).catch(() =>
    getDoc(manifestRef)
  );
  if (!manifestSnap.exists()) {
    return null;
  }

  const manifest = manifestSnap.data() as EbookFileManifest;
  const chunkCount = Number(manifest.chunkCount || 0);
  if (chunkCount <= 0 || chunkCount > MAX_CHUNKS) {
    return null;
  }

  const chunks: string[] = new Array<string>(chunkCount);
  const batchConcurrency = 6;
  let loaded = 0;

  for (let start = 0; start < chunkCount; start += batchConcurrency) {
    const end = Math.min(chunkCount, start + batchConcurrency);
    const indices = Array.from({ length: end - start }, (_, k) => start + k);
    const snaps = await Promise.all(
      indices.map((index) => {
        const refDoc = doc(db, 'ebookFiles', ebookId, 'chunks', formatChunkId(index));
        return getDocFromServer(refDoc).catch(() => getDoc(refDoc));
      })
    );
    for (let k = 0; k < snaps.length; k += 1) {
      const snap = snaps[k];
      if (!snap.exists()) {
        throw new Error('Parte do ficheiro do e-book em falta na base de dados.');
      }
      const data = snap.data() as { data?: string };
      if (!data?.data) {
        throw new Error('Conteúdo de parte do e-book inválido.');
      }
      chunks[indices[k]] = data.data;
    }
    loaded += indices.length;
    onProgress?.(Math.round((loaded / chunkCount) * 100));
  }

  const bytes = assembleChunksToUint8(chunks, manifest.totalBytes);
  return {
    bytes,
    mimeType:
      manifest.mimeType === 'application/epub+zip'
        ? 'application/epub+zip'
        : 'application/pdf',
    filePath: manifest.filePath,
  };
}

export async function fetchCloudSyncedEbookIds(): Promise<Set<string>> {
  try {
    const snap = await getDocsFromServer(collection(db, 'ebookFiles')).catch(() =>
      getDocs(collection(db, 'ebookFiles'))
    );
    return new Set(snap.docs.map((d) => d.id));
  } catch {
    return new Set();
  }
}
