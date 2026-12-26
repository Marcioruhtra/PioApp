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
