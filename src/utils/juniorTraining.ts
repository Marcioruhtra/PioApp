import {
  JuniorTrainingGrant,
  JuniorTrainingRoleType,
  Member,
  ModuleName,
  RoleType,
} from '../types';

export interface JuniorTrainingRoleMeta {
  roleType: JuniorTrainingRoleType;
  label: string;
  shortLabel: string;
  description: string;
  targetModule: ModuleName;
  adminOnlyAssign: boolean;
  accentClass: string;
}

export const ALL_JUNIOR_TRAINING_ROLES: JuniorTrainingRoleType[] = [
  'tesoureiro',
  'secretario',
  'diretor_associado',
  'diretor',
];

export const JUNIOR_TRAINING_ROLE_META: Record<JuniorTrainingRoleType, JuniorTrainingRoleMeta> = {
  tesoureiro: {
    roleType: 'tesoureiro',
    label: 'Tesoureiro Júnior',
    shortLabel: 'Tesoureiro Jr.',
    description: 'Prática supervisionada de recibos, quotas, caixa e análise de comprovativos sem alterar a contabilidade real.',
    targetModule: 'treasury',
    adminOnlyAssign: false,
    accentClass: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800',
  },
  secretario: {
    roleType: 'secretario',
    label: 'Secretário Júnior',
    shortLabel: 'Secretário Jr.',
    description: 'Treino de triagem documental, registo de membros, protocolo de inscrições e minutas de atas em ambiente seguro.',
    targetModule: 'members',
    adminOnlyAssign: false,
    accentClass: 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/40 dark:text-blue-200 dark:border-blue-800',
  },
  diretor_associado: {
    roleType: 'diretor_associado',
    label: 'Diretor-associado Júnior',
    shortLabel: 'Dir.-Assoc. Jr.',
    description: 'Simulação de diretivas operacionais, avaliação de equipas e acompanhamento de atividades e tarefas.',
    targetModule: 'associate_director',
    adminOnlyAssign: false,
    accentClass: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-200 dark:border-indigo-800',
  },
  diretor: {
    roleType: 'diretor',
    label: 'Diretor Júnior',
    shortLabel: 'Diretor Jr.',
    description: 'Formação executiva de decisões da Direção, aprovações estratégicas e supervisão geral (exclusivo do Administrador Técnico).',
    targetModule: 'dashboard',
    adminOnlyAssign: true,
    accentClass: 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800',
  },
};

export function canGrantJuniorRole(
  actorRole: RoleType | undefined | null,
  roleType: JuniorTrainingRoleType,
  hasAuditAdmin: boolean = false
): boolean {
  const isAdminActor = actorRole === 'admin_tecnico' || hasAuditAdmin;
  if (roleType === 'diretor') {
    return isAdminActor;
  }
  return isAdminActor || actorRole === 'diretor';
}

export function isJuniorGrantActive(
  grant: JuniorTrainingGrant | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!grant || !grant.active) return false;
  const expiresMs = Date.parse(grant.expiresAt);
  return Number.isFinite(expiresMs) && expiresMs > nowMs;
}

export function getActiveJuniorGrantsForUser(
  grants: JuniorTrainingGrant[] | undefined | null,
  userId: string | undefined | null,
  nowMs: number = Date.now()
): JuniorTrainingGrant[] {
  if (!Array.isArray(grants) || !userId) return [];
  return grants
    .filter((g) => g && g.userId === userId && isJuniorGrantActive(g, nowMs))
    .sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));
}

export function formatRemainingJuniorDuration(
  expiresAt: string,
  nowMs: number = Date.now()
): string {
  const expiresMs = Date.parse(expiresAt);
  if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
    return 'Expirado';
  }
  const diffMs = expiresMs - nowMs;
  const totalMinutes = Math.max(1, Math.floor(diffMs / 60000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${minutes} min`;
}

export function memberHasBiDocument(member: Member | null | undefined): boolean {
  return Boolean(member && typeof member.biDocumentBase64 === 'string' && member.biDocumentBase64.trim().length > 0);
}

export function memberHasPhotoDocument(member: Member | null | undefined): boolean {
  return Boolean(
    member &&
      ((typeof member.photoUrl === 'string' && member.photoUrl.trim().length > 0) ||
        (typeof member.photoDocumentBase64 === 'string' && member.photoDocumentBase64.trim().length > 0))
  );
}

export function paginateItemsForPrint<T>(items: T[], perPage: number): T[][] {
  const safeSize = Math.max(1, Math.floor(perPage));
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    pages.push(items.slice(i, i + safeSize));
  }
  return pages;
}

export const JUNIOR_MISSIONS_TOTAL_PER_ROLE = 5;
export const MAX_JUNIOR_RECENT_ACTIONS = 15;

export interface JuniorPerformanceUpdateInput {
  completedMissionId?: string;
  incrementDocuments?: number;
  actionEntry?: { action: string; detail: string; timestamp?: string };
  certificateIssued?: boolean;
  totalMissions?: number;
}

export function mergeJuniorTrainingPerformance(
  existing: JuniorTrainingGrant['performance'] | undefined,
  update: JuniorPerformanceUpdateInput,
  nowISO: string = new Date().toISOString()
): NonNullable<JuniorTrainingGrant['performance']> {
  const baseCompleted = Array.isArray(existing?.completedMissionIds)
    ? existing!.completedMissionIds.filter((id) => typeof id === 'string' && id.trim().length > 0)
    : [];
  const nextCompletedSet = new Set(baseCompleted);
  if (update.completedMissionId && update.completedMissionId.trim()) {
    nextCompletedSet.add(update.completedMissionId.trim());
  }
  const completedMissionIds = Array.from(nextCompletedSet);

  const documentsEmittedCount =
    Math.max(0, Number(existing?.documentsEmittedCount) || 0) +
    Math.max(0, Number(update.incrementDocuments) || 0);

  const prevActions = Array.isArray(existing?.recentActions) ? existing!.recentActions : [];
  let nextActions = prevActions;
  let actionsCount = Math.max(0, Number(existing?.actionsCount) || 0);

  if (update.actionEntry && update.actionEntry.action.trim()) {
    nextActions = [
      {
        action: update.actionEntry.action.trim().slice(0, 80),
        detail: (update.actionEntry.detail || '').trim().slice(0, 180),
        timestamp: update.actionEntry.timestamp || nowISO,
      },
      ...prevActions,
    ].slice(0, MAX_JUNIOR_RECENT_ACTIONS);
    actionsCount += 1;
  }

  const totalMissions = Math.max(1, update.totalMissions || JUNIOR_MISSIONS_TOTAL_PER_ROLE);
  const completedAllAt =
    existing?.completedAllAt ||
    (completedMissionIds.length >= totalMissions ? nowISO : undefined);
  const certificateIssuedAt =
    existing?.certificateIssuedAt || (update.certificateIssued ? nowISO : undefined);

  return {
    completedMissionIds,
    documentsEmittedCount,
    actionsCount,
    recentActions: nextActions,
    lastActivityAt: nowISO,
    ...(completedAllAt ? { completedAllAt } : {}),
    ...(certificateIssuedAt ? { certificateIssuedAt } : {}),
  };
}

export interface JuniorPerformanceSummary {
  completedMissionIds: string[];
  completedCount: number;
  totalMissions: number;
  percent: number;
  allDone: boolean;
  documentsEmittedCount: number;
  actionsCount: number;
  recentActions: Array<{ action: string; detail: string; timestamp: string }>;
  lastActivityAt?: string;
  completedAllAt?: string;
  certificateIssuedAt?: string;
  statusLabel: 'Não iniciado' | 'Em progresso' | 'Concluído';
}

export function getJuniorPerformanceSummary(
  grant: JuniorTrainingGrant | null | undefined,
  totalMissions: number = JUNIOR_MISSIONS_TOTAL_PER_ROLE
): JuniorPerformanceSummary {
  const perf = grant?.performance;
  const uniqueIds = Array.from(
    new Set(
      Array.isArray(perf?.completedMissionIds)
        ? perf!.completedMissionIds.filter((id) => typeof id === 'string' && id.trim().length > 0)
        : []
    )
  );
  const safeTotal = Math.max(1, totalMissions);
  const completedCount = Math.min(safeTotal, uniqueIds.length);
  const percent = Math.round((completedCount / safeTotal) * 100);
  const allDone = completedCount >= safeTotal;
  const documentsEmittedCount = Math.max(0, Number(perf?.documentsEmittedCount) || 0);
  const actionsCount = Math.max(0, Number(perf?.actionsCount) || 0);
  const recentActions = Array.isArray(perf?.recentActions) ? perf!.recentActions : [];
  const hasActivity = completedCount > 0 || actionsCount > 0 || documentsEmittedCount > 0;
  const statusLabel: JuniorPerformanceSummary['statusLabel'] = allDone
    ? 'Concluído'
    : hasActivity
    ? 'Em progresso'
    : 'Não iniciado';

  return {
    completedMissionIds: uniqueIds,
    completedCount,
    totalMissions: safeTotal,
    percent,
    allDone,
    documentsEmittedCount,
    actionsCount,
    recentActions,
    lastActivityAt: perf?.lastActivityAt,
    completedAllAt: perf?.completedAllAt,
    certificateIssuedAt: perf?.certificateIssuedAt,
    statusLabel,
  };
}
