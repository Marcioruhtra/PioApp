import { doc, getDoc, getDocFromServer, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

export const CLOUD_BLOB_PREFIX = 'cloud-blob://';
const MAX_INLINE_BLOB_CHARS = 24_000;
const MAX_INLINE_AVATAR_CHARS = 60_000;
const BLOB_CHUNK_CHARS = 650_000;

const memoryBlobCache = new Map<string, string>();
const confirmedUploadedBlobIds = new Set<string>();
const inflightBlobUploads = new Map<string, Promise<string>>();
const inflightBlobFetches = new Map<string, Promise<string>>();

export function isCloudBlobRef(val?: string | null): boolean {
  return typeof val === 'string' && val.startsWith(CLOUD_BLOB_PREFIX);
}

export function extractCloudBlobId(ref: string): string {
  return ref.slice(CLOUD_BLOB_PREFIX.length).trim();
}

export function getCachedCloudBlobSync(refOrDataUrl?: string | null): string | undefined {
  if (!refOrDataUrl) return undefined;
  if (!isCloudBlobRef(refOrDataUrl)) return refOrDataUrl;
  return memoryBlobCache.get(refOrDataUrl);
}

export function registerLocalCloudBlobPreview(ref: string, dataUrl: string): void {
  if (isCloudBlobRef(ref) && dataUrl.startsWith('data:')) {
    memoryBlobCache.set(ref, dataUrl);
  }
}

export function isLikelyImageAttachment(val?: string | null, fileName?: string): boolean {
  if (typeof val !== 'string' || !val.trim()) return false;
  if (val.startsWith('data:image/')) return true;
  if (isCloudBlobRef(val)) {
    const cached = memoryBlobCache.get(val);
    if (cached) return cached.startsWith('data:image/');
    const lowerName = String(fileName || '').trim().toLowerCase();
    if (!lowerName) return true;
    return !lowerName.endsWith('.pdf') && !/\.(doc|docx|odt|rtf|txt)$/i.test(lowerName);
  }
  return false;
}

function hashStringFNV(str: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function buildBlobIdFromDataUrl(dataUrl: string): string {
  const h1 = hashStringFNV(dataUrl, 2166136261).toString(36);
  const h2 = hashStringFNV(dataUrl, 3735928559).toString(36);
  const lenTag = dataUrl.length.toString(36);
  return `blob_${h1}_${h2}_${lenTag}`;
}

export async function uploadDataUrlToCloudBlob(dataUrl: string): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith('data:')) {
    return dataUrl;
  }
  if (!db || !(db as any).app) {
    return dataUrl;
  }

  const blobId = buildBlobIdFromDataUrl(dataUrl);
  const ref = `${CLOUD_BLOB_PREFIX}${blobId}`;
  memoryBlobCache.set(ref, dataUrl);

  if (confirmedUploadedBlobIds.has(blobId)) {
    return ref;
  }

  const existingInflight = inflightBlobUploads.get(blobId);
  if (existingInflight) {
    return existingInflight;
  }

  const uploadPromise = (async () => {
    try {
      const chunks: string[] = [];
      for (let offset = 0; offset < dataUrl.length; offset += BLOB_CHUNK_CHARS) {
        chunks.push(dataUrl.slice(offset, offset + BLOB_CHUNK_CHARS));
      }

      const updatedAt = new Date().toISOString();

      // Para ficheiros grandes (>650KB em base64), grava primeiro os blocos adicionais
      for (let i = 1; i < chunks.length; i++) {
        await setDoc(doc(db, 'club_data', `${blobId}_c${i}`), {
          kind: 'cloud_blob_chunk',
          parentBlobId: blobId,
          chunkIndex: i,
          dataUrl: chunks[i],
          updatedAt,
        });
      }

      await setDoc(doc(db, 'club_data', blobId), {
        kind: 'cloud_blob',
        chunksCount: chunks.length,
        dataUrl: chunks[0],
        totalLength: dataUrl.length,
        updatedAt,
      });

      confirmedUploadedBlobIds.add(blobId);
      return ref;
    } finally {
      inflightBlobUploads.delete(blobId);
    }
  })();

  inflightBlobUploads.set(blobId, uploadPromise);
  return uploadPromise;
}

export async function resolveCloudBlobDataUrl(refOrDataUrl?: string | null): Promise<string> {
  if (!refOrDataUrl) return '';
  if (!isCloudBlobRef(refOrDataUrl)) return refOrDataUrl;

  const cached = memoryBlobCache.get(refOrDataUrl);
  if (cached) return cached;

  const existingFetch = inflightBlobFetches.get(refOrDataUrl);
  if (existingFetch) return existingFetch;

  const fetchPromise = (async () => {
    try {
      if (!db || !(db as any).app) return '';
      const blobId = extractCloudBlobId(refOrDataUrl);
      if (!blobId) return '';

      const rootRef = doc(db, 'club_data', blobId);
      let snap = await getDoc(rootRef).catch(() => null);
      if (!snap || !snap.exists()) {
        snap = await getDocFromServer(rootRef).catch(() => null);
      }
      if (!snap || !snap.exists()) return '';

      const data = snap.data() as {
        chunksCount?: number;
        dataUrl?: string;
      };
      if (!data?.dataUrl) return '';

      const chunksCount = Number(data.chunksCount || 1);
      if (chunksCount <= 1) {
        memoryBlobCache.set(refOrDataUrl, data.dataUrl);
        return data.dataUrl;
      }

      const extraChunks = await Promise.all(
        Array.from({ length: chunksCount - 1 }, async (_, idx) => {
          const chunkIdx = idx + 1;
          const chunkRef = doc(db, 'club_data', `${blobId}_c${chunkIdx}`);
          let cSnap = await getDoc(chunkRef).catch(() => null);
          if (!cSnap || !cSnap.exists()) {
            cSnap = await getDocFromServer(chunkRef).catch(() => null);
          }
          const cData = cSnap?.data() as { dataUrl?: string } | undefined;
          return cData?.dataUrl || '';
        })
      );

      const fullDataUrl = [data.dataUrl, ...extraChunks].join('');
      if (fullDataUrl.startsWith('data:')) {
        memoryBlobCache.set(refOrDataUrl, fullDataUrl);
      }
      return fullDataUrl;
    } finally {
      inflightBlobFetches.delete(refOrDataUrl);
    }
  })();

  inflightBlobFetches.set(refOrDataUrl, fetchPromise);
  return fetchPromise;
}

function collectBlobTarget(
  dataUrl: unknown,
  threshold: number,
  applyReplacement: (ref: string) => void,
  tasks: Array<{ dataUrl: string; apply: (ref: string) => void }>
): void {
  if (typeof dataUrl !== 'string') return;
  if (!dataUrl.startsWith('data:')) return;
  if (dataUrl.length <= threshold) return;
  tasks.push({ dataUrl, apply: applyReplacement });
}

export async function offloadLargeBlobsFromCloudState(
  serializedPayload: Record<string, unknown>
): Promise<{
  success: boolean;
  payload: Record<string, unknown>;
  offloadedCount: number;
  queuedOffline?: boolean;
  code?: string;
  error?: string;
}> {
  if (!db || !(db as any).app) {
    return { success: true, payload: serializedPayload, offloadedCount: 0 };
  }

  let clonedPayload: Record<string, unknown>;
  try {
    clonedPayload = JSON.parse(JSON.stringify(serializedPayload)) as Record<string, unknown>;
  } catch {
    return {
      success: false,
      payload: serializedPayload,
      offloadedCount: 0,
      error: 'Erro interno ao preparar anexos para sincronização.',
    };
  }

  const tasks: Array<{ dataUrl: string; apply: (ref: string) => void }> = [];

  if (Array.isArray(clonedPayload.members)) {
    for (const m of clonedPayload.members as Array<Record<string, any>>) {
      if (!m || typeof m !== 'object') continue;
      collectBlobTarget(m.biDocumentBase64, MAX_INLINE_BLOB_CHARS, (ref) => {
        m.biDocumentBase64 = ref;
      }, tasks);
      collectBlobTarget(m.photoDocumentBase64, MAX_INLINE_BLOB_CHARS, (ref) => {
        m.photoDocumentBase64 = ref;
      }, tasks);
      collectBlobTarget(m.photoUrl, MAX_INLINE_AVATAR_CHARS, (ref) => {
        m.photoUrl = ref;
      }, tasks);
      if (Array.isArray(m.attachedDocuments)) {
        for (const docItem of m.attachedDocuments) {
          if (!docItem || typeof docItem !== 'object') continue;
          collectBlobTarget(docItem.base64, MAX_INLINE_BLOB_CHARS, (ref) => {
            docItem.base64 = ref;
          }, tasks);
        }
      }
    }
  }

  if (Array.isArray(clonedPayload.enrollmentRequests)) {
    for (const req of clonedPayload.enrollmentRequests as Array<Record<string, any>>) {
      if (!req || typeof req !== 'object') continue;
      collectBlobTarget(req.biDocumentBase64, MAX_INLINE_BLOB_CHARS, (ref) => {
        req.biDocumentBase64 = ref;
      }, tasks);
      collectBlobTarget(req.photoDocumentBase64, MAX_INLINE_BLOB_CHARS, (ref) => {
        req.photoDocumentBase64 = ref;
      }, tasks);
      collectBlobTarget(req.extraRequestedDocumentBase64, MAX_INLINE_BLOB_CHARS, (ref) => {
        req.extraRequestedDocumentBase64 = ref;
      }, tasks);
      if (req.enrollmentFeeReported && typeof req.enrollmentFeeReported === 'object') {
        collectBlobTarget(req.enrollmentFeeReported.attachmentBase64, MAX_INLINE_BLOB_CHARS, (ref) => {
          req.enrollmentFeeReported.attachmentBase64 = ref;
        }, tasks);
      }
    }
  }

  if (Array.isArray(clonedPayload.reconfirmationRequests)) {
    for (const rev of clonedPayload.reconfirmationRequests as Array<Record<string, any>>) {
      if (!rev || typeof rev !== 'object') continue;
      const proposed = rev.proposedData;
      if (!proposed || typeof proposed !== 'object') continue;
      collectBlobTarget(proposed.biDocumentBase64, MAX_INLINE_BLOB_CHARS, (ref) => {
        proposed.biDocumentBase64 = ref;
      }, tasks);
      collectBlobTarget(proposed.photoDocumentBase64, MAX_INLINE_BLOB_CHARS, (ref) => {
        proposed.photoDocumentBase64 = ref;
      }, tasks);
      collectBlobTarget(proposed.enrollmentFeeAttachmentBase64, MAX_INLINE_BLOB_CHARS, (ref) => {
        proposed.enrollmentFeeAttachmentBase64 = ref;
      }, tasks);
      if (Array.isArray(proposed.newAttachedDocuments)) {
        for (const extra of proposed.newAttachedDocuments) {
          if (!extra || typeof extra !== 'object') continue;
          collectBlobTarget(extra.base64, MAX_INLINE_BLOB_CHARS, (ref) => {
            extra.base64 = ref;
          }, tasks);
        }
      }
    }
  }

  if (Array.isArray(clonedPayload.paymentProofs)) {
    for (const proof of clonedPayload.paymentProofs as Array<Record<string, any>>) {
      if (!proof || typeof proof !== 'object') continue;
      collectBlobTarget(proof.attachmentBase64, MAX_INLINE_BLOB_CHARS, (ref) => {
        proof.attachmentBase64 = ref;
      }, tasks);
    }
  }

  if (Array.isArray(clonedPayload.requests)) {
    for (const r of clonedPayload.requests as Array<Record<string, any>>) {
      if (!r || typeof r !== 'object') continue;
      collectBlobTarget(r.attachmentBase64, MAX_INLINE_BLOB_CHARS, (ref) => {
        r.attachmentBase64 = ref;
      }, tasks);
    }
  }

  if (Array.isArray(clonedPayload.expenses)) {
    for (const exp of clonedPayload.expenses as Array<Record<string, any>>) {
      if (!exp || typeof exp !== 'object') continue;
      collectBlobTarget(exp.invoiceBase64, MAX_INLINE_BLOB_CHARS, (ref) => {
        exp.invoiceBase64 = ref;
      }, tasks);
      collectBlobTarget(exp.paymentProofBase64, MAX_INLINE_BLOB_CHARS, (ref) => {
        exp.paymentProofBase64 = ref;
      }, tasks);
    }
  }

  if (Array.isArray(clonedPayload.messages)) {
    for (const msg of clonedPayload.messages as Array<Record<string, any>>) {
      if (!msg || typeof msg !== 'object') continue;
      if (Array.isArray(msg.attachments)) {
        for (const att of msg.attachments) {
          if (!att || typeof att !== 'object') continue;
          collectBlobTarget(att.base64, MAX_INLINE_BLOB_CHARS, (ref) => {
            att.base64 = ref;
          }, tasks);
        }
      }
    }
  }

  if (Array.isArray(clonedPayload.teamChatMessages)) {
    for (const msg of clonedPayload.teamChatMessages as Array<Record<string, any>>) {
      if (!msg || typeof msg !== 'object') continue;
      collectBlobTarget(msg.attachmentBase64, MAX_INLINE_BLOB_CHARS, (ref) => {
        msg.attachmentBase64 = ref;
      }, tasks);
      if (Array.isArray(msg.attachments)) {
        for (const att of msg.attachments) {
          if (!att || typeof att !== 'object') continue;
          collectBlobTarget(att.base64, MAX_INLINE_BLOB_CHARS, (ref) => {
            att.base64 = ref;
          }, tasks);
        }
      }
    }
  }

  if (Array.isArray(clonedPayload.chaplaincyRequests)) {
    for (const item of clonedPayload.chaplaincyRequests as Array<Record<string, any>>) {
      if (!item || typeof item !== 'object') continue;
      collectBlobTarget(item.attachmentBase64, MAX_INLINE_BLOB_CHARS, (ref) => {
        item.attachmentBase64 = ref;
      }, tasks);
    }
  }

  if (clonedPayload.settings && typeof clonedPayload.settings === 'object') {
    const settingsObj = clonedPayload.settings as Record<string, any>;
    collectBlobTarget(settingsObj.logoUrl, MAX_INLINE_AVATAR_CHARS, (ref) => {
      settingsObj.logoUrl = ref;
    }, tasks);
  }

  if (tasks.length === 0) {
    return { success: true, payload: clonedPayload, offloadedCount: 0 };
  }

  try {
    // Deduplica uploads por conteúdo idêntico e envia em lotes pequenos
    const uniqueDataUrls = Array.from(new Set(tasks.map((t) => t.dataUrl)));
    const refByDataUrl = new Map<string, string>();
    const BATCH_SIZE = 4;

    for (let i = 0; i < uniqueDataUrls.length; i += BATCH_SIZE) {
      const slice = uniqueDataUrls.slice(i, i + BATCH_SIZE);
      const refs = await Promise.all(slice.map((d) => uploadDataUrlToCloudBlob(d)));
      slice.forEach((d, idx) => {
        refByDataUrl.set(d, refs[idx]);
      });
    }

    for (const task of tasks) {
      const ref = refByDataUrl.get(task.dataUrl);
      if (ref) {
        task.apply(ref);
      }
    }

    return {
      success: true,
      payload: clonedPayload,
      offloadedCount: tasks.length,
    };
  } catch (err: any) {
    const errCode = String(err?.code || '');
    const errMsg = String(err?.message || err || '');
    const isOfflineOrQuota =
      errCode === 'unavailable' ||
      errCode === 'resource-exhausted' ||
      errMsg.includes('the client is offline') ||
      errMsg.includes('Quota');

    return {
      success: false,
      payload: serializedPayload,
      offloadedCount: 0,
      queuedOffline: isOfflineOrQuota,
      code: errCode || 'blob-upload-error',
      error: isOfflineOrQuota
        ? 'Ligação ou cota do Firestore temporariamente indisponível ao enviar os documentos anexados.'
        : 'Não foi possível enviar os documentos anexados para a nuvem. Verifique os ficheiros e tente novamente.',
    };
  }
}
