/**
 * Utilitários puros de Sincronização em Tempo Real (Multi-dispositivo e Multi-aba)
 * Garantem ordem monotónica de versões, bloqueio de sobrescrita por estado vazio,
 * deteção precisa de alterações reais na nuvem e filtragem de ecos locais.
 */

import { ClubDatabaseState } from './storageService';

export const CLOUD_STATE_KEYS: (keyof ClubDatabaseState)[] = [
  'users',
  'members',
  'fees',
  'accounts',
  'receipts',
  'expenses',
  'accountTransfers',
  'monthlyClosings',
  'activities',
  'classes',
  'specialties',
  'trainingProgress',
  'documents',
  'circulars',
  'paymentProofs',
  'auditLogs',
  'notifications',
  'deletionRequests',
  'chaplaincyRequests',
  'suggestions',
  'messages',
  'associateDirectives',
  'teamEvaluations',
  'quotaWaivers',
  'quotaExemptions',
  'quotaAgreements',
  'temporaryLeaves',
  'musicItems',
  'enrollmentRequests',
  'reconfirmationRequests',
  'enrollmentCertificates',
  'viceSecretaryAuthorizations',
  'requests',
  'teamChatMessages',
  'teamTasks',
  'teamNotes',
  'teamAwards',
  'juniorTrainingGrants',
  'settings',
];

/**
 * Gera um carimbo temporal ISO estritamente crescente (monotónico) face ao último conhecido,
 * evitando colisões no mesmo milissegundo em atualizações rápidas multi-dispositivo.
 */
export function getNextMonotonicSyncTimestamp(
  lastKnownIso?: string,
  nowMs: number = Date.now()
): string {
  const parsedLast = lastKnownIso ? Date.parse(lastKnownIso) : NaN;
  const safeLastMs = Number.isFinite(parsedLast) ? parsedLast : 0;
  const nextMs = Math.max(nowMs, safeLastMs + 1);
  return new Date(nextMs).toISOString();
}

/**
 * Compara apenas os campos sincronizados na nuvem, ignorando alterações locais exclusivas de `currentUser`.
 * Evita que logins ou trocas de perfil local disparem reescritas desnecessárias no Firestore.
 */
export function hasCloudPayloadChanged(
  prevState: ClubDatabaseState | null | undefined,
  nextState: ClubDatabaseState
): boolean {
  if (!prevState) return true;
  for (const key of CLOUD_STATE_KEYS) {
    if (prevState[key] !== nextState[key]) {
      return true;
    }
  }
  return false;
}

/**
 * Impede que um dispositivo em arranque lento envie o estado-casca vazio por cima dos dados reais da nuvem.
 */
export function isSafeCloudWritePayload(
  state: ClubDatabaseState,
  cloudConfirmedEmpty: boolean = false
): boolean {
  if (cloudConfirmedEmpty) return true;
  const hasUsers = Array.isArray(state.users) && state.users.length > 0;
  const hasMembers = Array.isArray(state.members) && state.members.length > 0;
  const hasLogs = Array.isArray(state.auditLogs) && state.auditLogs.length > 0;
  const hasEnrollments = Array.isArray(state.enrollmentRequests) && state.enrollmentRequests.length > 0;
  const hasMusic = Array.isArray(state.musicItems) && state.musicItems.length > 0;
  return hasUsers || hasMembers || hasLogs || hasEnrollments || hasMusic;
}

/**
 * Determina se um snapshot recebido deve ser ignorado por ser eco local pendente ou versão já aplicada.
 */
export function shouldSkipIncomingSnapshot(params: {
  remoteUpdatedAt?: string;
  lastRemoteUpdatedAt?: string;
  lastPushedUpdatedAt?: string;
  hasPendingWrites?: boolean;
}): boolean {
  if (params.hasPendingWrites) return true;
  const remote = (params.remoteUpdatedAt || '').trim();
  if (!remote) return false;
  return remote === params.lastRemoteUpdatedAt || remote === params.lastPushedUpdatedAt;
}

/**
 * Calcula o atraso de reconexão automática do listener em tempo real (backoff exponencial com limite).
 */
export function getReconnectDelayMs(attempt: number): number {
  const safeAttempt = Math.max(0, attempt);
  return Math.min(15000, 1500 * Math.pow(2, safeAttempt));
}

export const FIRESTORE_MAX_SAFE_PAYLOAD_BYTES = 980_000;

export function estimateJsonByteSize(value: unknown): number {
  const serialized = JSON.stringify(value) || '';
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(serialized).length;
  }
  return serialized.length * 2;
}

export function getFirestoreWriteCooldownMs(attempt: number): number {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  return Math.min(300_000, 30_000 * Math.pow(2, safeAttempt - 1));
}

export interface DifferentialCloudUpdateResult {
  mode: 'noop' | 'update' | 'set';
  payload: Record<string, unknown>;
  changedKeys: string[];
}

/**
 * Calcula o conjunto mínimo de campos alterados para enviar ao Firestore via updateDoc,
 * evitando reenviar o documento monolítico inteiro (fotos/PDFs/anexos) quando apenas 1 ou 2 secções mudaram.
 */
export function computeDifferentialCloudUpdate(params: {
  nextPayload: Record<string, unknown>;
  lastConfirmedFields: Record<string, unknown> | null | undefined;
  canUsePartialUpdate: boolean;
}): DifferentialCloudUpdateResult {
  const { nextPayload, lastConfirmedFields, canUsePartialUpdate } = params;

  if (!lastConfirmedFields || !canUsePartialUpdate) {
    return {
      mode: 'set',
      payload: nextPayload,
      changedKeys: Object.keys(nextPayload).filter((k) => k !== 'updatedAt'),
    };
  }

  const changedKeys: string[] = [];
  const diffPayload: Record<string, unknown> = {};
  let hasRemovedTopLevelKey = false;

  for (const key of CLOUD_STATE_KEYS) {
    const nextVal = nextPayload[key as string];
    const prevVal = lastConfirmedFields[key as string];

    const nextJson = nextVal === undefined ? undefined : JSON.stringify(nextVal);
    const prevJson = prevVal === undefined ? undefined : JSON.stringify(prevVal);

    if (nextJson !== prevJson) {
      if (nextVal === undefined) {
        hasRemovedTopLevelKey = true;
      } else {
        diffPayload[key as string] = nextVal;
      }
      changedKeys.push(key as string);
    }
  }

  if (changedKeys.length === 0) {
    return {
      mode: 'noop',
      payload: {},
      changedKeys: [],
    };
  }

  if (hasRemovedTopLevelKey || changedKeys.length >= CLOUD_STATE_KEYS.length) {
    return {
      mode: 'set',
      payload: nextPayload,
      changedKeys,
    };
  }

  if (nextPayload.updatedAt !== undefined) {
    diffPayload.updatedAt = nextPayload.updatedAt;
  }

  return {
    mode: 'update',
    payload: diffPayload,
    changedKeys,
  };
}

function stableJson(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  try {
    return JSON.stringify(value);
  } catch {
    return undefined;
  }
}

function getRecordTimestampMs(item: unknown): number {
  if (!item || typeof item !== 'object') return 0;
  const rec = item as Record<string, unknown>;
  const candidates = [
    rec.updatedAt,
    rec.reviewedAt,
    rec.decidedAt,
    rec.respondedAt,
    rec.resolvedAt,
    rec.paidAt,
    rec.issuedAt,
    rec.timestamp,
    rec.createdAt,
  ];
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim()) {
      const ms = Date.parse(val);
      if (Number.isFinite(ms)) return ms;
    }
  }
  return 0;
}

/**
 * Lista os módulos (`CLOUD_STATE_KEYS`) localmente alterados face à última fotografia confirmada na nuvem.
 */
export function getDirtyCloudKeys(
  localState: Record<string, unknown> | null | undefined,
  baseConfirmedFields: Record<string, unknown> | null | undefined
): string[] {
  if (!localState || !baseConfirmedFields) return [];
  const dirty: string[] = [];
  for (const key of CLOUD_STATE_KEYS) {
    const k = key as string;
    if (stableJson(localState[k]) !== stableJson(baseConfirmedFields[k])) {
      dirty.push(k);
    }
  }
  return dirty;
}

function mergeArrayById(
  baseArr: unknown[],
  localArr: unknown[],
  remoteArr: unknown[]
): unknown[] {
  const isIdentifiableArray = [...localArr, ...remoteArr, ...baseArr].every(
    (item) => item && typeof item === 'object' && typeof (item as Record<string, unknown>).id === 'string'
  );
  if (!isIdentifiableArray) {
    return localArr;
  }

  const baseById = new Map<string, string | undefined>();
  for (const item of baseArr) {
    const id = (item as Record<string, unknown>).id as string;
    baseById.set(id, stableJson(item));
  }

  const localById = new Map<string, unknown>();
  for (const item of localArr) {
    localById.set((item as Record<string, unknown>).id as string, item);
  }

  const remoteById = new Map<string, unknown>();
  for (const item of remoteArr) {
    remoteById.set((item as Record<string, unknown>).id as string, item);
  }

  const orderedIds: string[] = [];
  const seen = new Set<string>();
  const pushId = (id: string) => {
    if (!seen.has(id)) {
      seen.add(id);
      orderedIds.push(id);
    }
  };
  for (const item of localArr) pushId((item as Record<string, unknown>).id as string);
  for (const item of remoteArr) pushId((item as Record<string, unknown>).id as string);

  const merged: unknown[] = [];
  for (const id of orderedIds) {
    const hasLocal = localById.has(id);
    const hasRemote = remoteById.has(id);
    const hadBase = baseById.has(id);
    const baseJson = baseById.get(id);

    if (hasLocal && !hasRemote) {
      // Criado localmente (ou apagado remotamente sem ter sido alterado localmente)
      const localJson = stableJson(localById.get(id));
      if (!hadBase || localJson !== baseJson) {
        merged.push(localById.get(id));
      }
      continue;
    }

    if (!hasLocal && hasRemote) {
      // Criado remotamente (ou apagado localmente sem ter sido alterado remotamente)
      const remoteJson = stableJson(remoteById.get(id));
      if (!hadBase || remoteJson !== baseJson) {
        merged.push(remoteById.get(id));
      }
      continue;
    }

    // Existe em ambos
    const localItem = localById.get(id);
    const remoteItem = remoteById.get(id);
    const localJson = stableJson(localItem);
    const remoteJson = stableJson(remoteItem);

    if (localJson === remoteJson) {
      merged.push(localItem);
      continue;
    }

    const localChanged = localJson !== baseJson;
    const remoteChanged = remoteJson !== baseJson;

    if (localChanged && !remoteChanged) {
      merged.push(localItem);
    } else if (!localChanged && remoteChanged) {
      merged.push(remoteItem);
    } else {
      // Ambos alteraram o mesmo registo: prevalece o carimbo temporal mais recente (empate -> local)
      const localTs = getRecordTimestampMs(localItem);
      const remoteTs = getRecordTimestampMs(remoteItem);
      merged.push(remoteTs > localTs ? remoteItem : localItem);
    }
  }

  return merged;
}

export interface ConcurrentMergeResult {
  mergedState: Record<string, unknown>;
  adoptedRemoteKeys: string[];
  keptLocalDirtyKeys: string[];
  mergedConflictKeys: string[];
}

/**
 * Fusão 3-vias por módulo (`CLOUD_STATE_KEYS`) entre alterações locais pendentes e estado remoto mais recente.
 * Garante que uma edição na Tesouraria e outra na Secretaria em paralelo nunca se sobrescrevam.
 */
export function mergeConcurrentCloudState(params: {
  localState: Record<string, unknown>;
  remoteState: Record<string, unknown>;
  baseConfirmedFields: Record<string, unknown> | null | undefined;
}): ConcurrentMergeResult {
  const { localState, remoteState, baseConfirmedFields } = params;
  const mergedState: Record<string, unknown> = { ...remoteState, ...localState };
  const adoptedRemoteKeys: string[] = [];
  const keptLocalDirtyKeys: string[] = [];
  const mergedConflictKeys: string[] = [];

  for (const key of CLOUD_STATE_KEYS) {
    const k = key as string;
    const baseVal = baseConfirmedFields ? baseConfirmedFields[k] : undefined;
    const localVal = localState[k];
    const remoteVal = remoteState[k];

    const baseJson = stableJson(baseVal);
    const localJson = stableJson(localVal);
    const remoteJson = stableJson(remoteVal);

    if (localJson === remoteJson) {
      mergedState[k] = remoteVal;
      continue;
    }

    const localChanged = baseConfirmedFields ? localJson !== baseJson : true;
    const remoteChanged = baseConfirmedFields ? remoteJson !== baseJson : false;

    if (!localChanged && remoteChanged) {
      // Apenas outro dispositivo alterou este módulo: adota imediatamente a versão da nuvem
      mergedState[k] = remoteVal;
      adoptedRemoteKeys.push(k);
    } else if (localChanged && !remoteChanged) {
      // Apenas este dispositivo alterou este módulo: mantém alteração local para envio
      mergedState[k] = localVal;
      keptLocalDirtyKeys.push(k);
    } else if (
      Array.isArray(localVal) &&
      Array.isArray(remoteVal)
    ) {
      // Ambos alteraram a mesma lista (ex: auditoria, notificações, recibos, membros): funde por `id`
      const baseArr = Array.isArray(baseVal) ? baseVal : [];
      mergedState[k] = mergeArrayById(baseArr, localVal, remoteVal);
      mergedConflictKeys.push(k);
      keptLocalDirtyKeys.push(k);
    } else {
      // Conflito em objeto escalar (ex: settings): compara updatedAt ou mantém local em fila
      const localTs = getRecordTimestampMs(localState);
      const remoteTs = getRecordTimestampMs(remoteState);
      if (remoteTs > localTs && !localChanged) {
        mergedState[k] = remoteVal;
        adoptedRemoteKeys.push(k);
      } else {
        mergedState[k] = localVal;
        keptLocalDirtyKeys.push(k);
        mergedConflictKeys.push(k);
      }
    }
  }

  return {
    mergedState,
    adoptedRemoteKeys,
    keptLocalDirtyKeys,
    mergedConflictKeys,
  };
}
