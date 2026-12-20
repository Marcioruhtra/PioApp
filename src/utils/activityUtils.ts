import {
  ActivityRsvpRecord,
  ActivityStage,
  ClubActivity,
  Member,
  ModuleName,
  PermissionAction,
  RoleType,
  UserAccount,
} from '../types';
import { hasPermission } from '../services/permissionService';
import { findLinkedUserAccountsForMember } from '../services/accountSyncService';
import { getTodayISODate } from './date';

export const ACTIVITY_TYPE_LABELS: Record<ClubActivity['type'], string> = {
  actividade_regular: 'Actividade Regular',
  modulos_medalhas: 'Módulos e Medalhas (para estudo de Módulos e Medalhas)',
  acampamento: 'Acampamento',
  actividades_espirituais: 'Actividades Espirituais',
  actividades_sociais: 'Actividades Sociais',
  actividades_recreativa: 'Actividades Recreativa',
  programa_sabado: 'Programa de Sábado',
  reuniao_comissao: 'Reunião da Comissão',
};

export const ACTIVITY_STAGE_LABELS: Record<ActivityStage, string> = {
  preparacao: 'Preparação',
  execucao: 'Execução',
  realizado: 'Realizado',
};

export const ACTIVITY_TYPE_COLORS: Record<
  ClubActivity['type'],
  { pill: string; badge: string; border: string }
> = {
  actividade_regular: {
    pill: 'bg-blue-100 text-blue-900 border-blue-200 hover:bg-blue-200',
    badge: 'bg-blue-100 text-blue-900 border-blue-200',
    border: 'border-l-blue-700',
  },
  modulos_medalhas: {
    pill: 'bg-indigo-100 text-indigo-900 border-indigo-200 hover:bg-indigo-200',
    badge: 'bg-indigo-100 text-indigo-900 border-indigo-200',
    border: 'border-l-indigo-700',
  },
  acampamento: {
    pill: 'bg-emerald-100 text-emerald-900 border-emerald-200 hover:bg-emerald-200',
    badge: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    border: 'border-l-emerald-700',
  },
  actividades_espirituais: {
    pill: 'bg-amber-100 text-amber-900 border-amber-200 hover:bg-amber-200',
    badge: 'bg-amber-100 text-amber-900 border-amber-200',
    border: 'border-l-amber-600',
  },
  actividades_sociais: {
    pill: 'bg-cyan-100 text-cyan-900 border-cyan-200 hover:bg-cyan-200',
    badge: 'bg-cyan-100 text-cyan-900 border-cyan-200',
    border: 'border-l-cyan-700',
  },
  actividades_recreativa: {
    pill: 'bg-orange-100 text-orange-900 border-orange-200 hover:bg-orange-200',
    badge: 'bg-orange-100 text-orange-900 border-orange-200',
    border: 'border-l-orange-600',
  },
  programa_sabado: {
    pill: 'bg-teal-100 text-teal-900 border-teal-200 hover:bg-teal-200',
    badge: 'bg-teal-100 text-teal-900 border-teal-200',
    border: 'border-l-teal-700',
  },
  reuniao_comissao: {
    pill: 'bg-purple-100 text-purple-900 border-purple-200 hover:bg-purple-200',
    badge: 'bg-purple-100 text-purple-900 border-purple-200',
    border: 'border-l-purple-700',
  },
};

export function normalizeActivityType(rawType?: string | null): ClubActivity['type'] {
  if (!rawType) return 'actividade_regular';
  if (rawType in ACTIVITY_TYPE_LABELS) {
    return rawType as ClubActivity['type'];
  }
  switch (rawType) {
    case 'reuniao_regular':
      return 'actividade_regular';
    case 'formacao':
      return 'modulos_medalhas';
    case 'social':
      return 'actividades_sociais';
    case 'civica':
      return 'actividades_recreativa';
    case 'diretoria':
      return 'reuniao_comissao';
    default:
      return 'actividade_regular';
  }
}

export function getActivityTypeLabel(type: ClubActivity['type'] | string): string {
  const normalized = normalizeActivityType(type);
  return ACTIVITY_TYPE_LABELS[normalized] || String(type).replace('_', ' ');
}

export function normalizeActivityStage(rawStage?: string | null): ActivityStage {
  switch (rawStage) {
    case 'execucao':
      return 'execucao';
    case 'realizado':
    case 'relatorio':
    case 'encerrado':
      return 'realizado';
    case 'preparacao':
    case 'planeamento':
    case 'aprovacao':
    default:
      return 'preparacao';
  }
}

export function getActivityStageLabel(stage: ActivityStage | string): string {
  const normalized = normalizeActivityStage(stage);
  return ACTIVITY_STAGE_LABELS[normalized] || stage;
}

/**
 * Regra institucional: Atas oficiais só podem ser redigidas quando o tipo de atividade
 * for "Reunião da Comissão" (`type === 'reuniao_comissao'`).
 */
export function canActivityHaveMinute(type?: ClubActivity['type'] | string | null): boolean {
  if (!type) return false;
  return normalizeActivityType(type) === 'reuniao_comissao';
}

/**
 * Devolve apenas atividades que exigem ata ("Reunião da Comissão"), já saíram
 * da fase de preparação e ainda não têm ata redigida.
 */
export function getActivitiesRequiringMinute(activities: ClubActivity[]): ClubActivity[] {
  return activities.filter(
    (act) => canActivityHaveMinute(act.type) && normalizeActivityStage(act.stage) !== 'preparacao' && !act.minute
  );
}

/**
 * Apenas o Diretor (ou Administrador Técnico / papel com permissão explícita APPROVE em atividades)
 * pode autorizar ou revogar a visualização de atividades no Portal do Membro.
 */
export function canManageActivityPortalVisibility(
  role: RoleType,
  permissionsMatrix?: Record<RoleType, Record<ModuleName, PermissionAction[]>>
): boolean {
  if (role === 'diretor' || role === 'admin_tecnico') return true;
  if (permissionsMatrix?.[role] && Array.isArray(permissionsMatrix[role].activities)) {
    return permissionsMatrix[role].activities.includes('APPROVE');
  }
  return hasPermission(role, 'activities', 'APPROVE');
}

export const COMMISSION_AUTOMATIC_ROLES: readonly RoleType[] = [
  'diretor',
  'diretor_associado',
  'secretario',
  'diretor_musica',
  'capelao',
  'tesoureiro',
  'instrutor',
];

/**
 * Apenas Secretária, Diretor (ou Administrador Técnico) podem selecionar participantes
 * adicionais para atividades do tipo "Reunião da Comissão".
 */
export function canManageCommissionParticipants(role?: RoleType | null): boolean {
  return role === 'secretario' || role === 'diretor' || role === 'admin_tecnico';
}

/**
 * Devolve o cargo automático da Comissão associado a um membro (caso a sua conta de utilizador
 * possua um dos cargos automáticos: Diretor, Diretor-associado, Secretário, Diretor de Música,
 * Capelão, Tesoureiro ou Instrutor).
 */
export function getAutomaticCommissionRoleForMember(
  member: Pick<Member, 'id' | 'manualNumber' | 'email'>,
  users: UserAccount[]
): RoleType | null {
  const linkedAccounts = findLinkedUserAccountsForMember(users || [], member);
  const activeMatch = linkedAccounts.find(
    (u) => u.active !== false && COMMISSION_AUTOMATIC_ROLES.includes(u.role)
  );
  if (activeMatch) return activeMatch.role;
  const anyMatch = linkedAccounts.find((u) => COMMISSION_AUTOMATIC_ROLES.includes(u.role));
  return anyMatch ? anyMatch.role : null;
}

/**
 * Verifica se um membro/utilizador está autorizado a participar numa atividade
 * "Reunião da Comissão" (quer por cargo automático da comissão, quer por seleção
 * explícita da Secretária ou do Diretor em `commissionParticipantIds`).
 */
export function isMemberSelectedForCommission(
  member: Pick<Member, 'id' | 'manualNumber' | 'email'> | null | undefined,
  user: Pick<UserAccount, 'id' | 'role' | 'email' | 'linkedMemberId' | 'active'> | null | undefined,
  activity: Pick<ClubActivity, 'type' | 'commissionParticipantIds'>,
  allUsers: UserAccount[] = []
): boolean {
  if (normalizeActivityType(activity.type) !== 'reuniao_comissao') {
    return true;
  }

  if (user && user.active !== false && COMMISSION_AUTOMATIC_ROLES.includes(user.role)) {
    return true;
  }

  if (member && getAutomaticCommissionRoleForMember(member, allUsers) !== null) {
    return true;
  }

  const selectedIds = Array.isArray(activity.commissionParticipantIds)
    ? activity.commissionParticipantIds
    : [];

  if (member && selectedIds.includes(member.id)) {
    return true;
  }

  if (user) {
    if (selectedIds.includes(user.id)) return true;
    if (user.linkedMemberId && selectedIds.includes(user.linkedMemberId)) return true;
  }

  return false;
}

/**
 * Devolve os membros ativos elegíveis para participação/chamada numa atividade:
 * - Para "Reunião da Comissão": apenas cargos automáticos e membros selecionados pela Secretária/Diretor.
 * - Para restantes atividades: todos os membros ativos.
 */
export function getEligibleCommissionMembers(
  activity: Pick<ClubActivity, 'type' | 'commissionParticipantIds'>,
  members: Member[],
  users: UserAccount[]
): Member[] {
  const active = (members || []).filter((m) => m.status === 'ativo');
  if (normalizeActivityType(activity.type) !== 'reuniao_comissao') {
    return active;
  }
  return active.filter((m) => isMemberSelectedForCommission(m, null, activity, users));
}

/**
 * Resolve os IDs iniciais/efetivos de membros com cargo automático da comissão
 * para persistência ou apresentação em Reuniões da Comissão.
 */
export function resolveAutomaticCommissionMemberIds(
  members: Member[],
  users: UserAccount[]
): string[] {
  return (members || [])
    .filter((m) => m.status === 'ativo' && getAutomaticCommissionRoleForMember(m, users) !== null)
    .map((m) => m.id);
}

/**
 * Devolve apenas atividades explicitamente autorizadas pelo Diretor (ou Reuniões da Comissão
 * em que o membro está selecionado) para visualização no Portal do Membro, ordenadas por data.
 */
export function getMemberPortalVisibleActivities(
  activities: ClubActivity[],
  viewerContext?: {
    member?: Pick<Member, 'id' | 'manualNumber' | 'email'> | null;
    user?: Pick<UserAccount, 'id' | 'role' | 'email' | 'linkedMemberId' | 'active'> | null;
    users?: UserAccount[];
  }
): ClubActivity[] {
  return (activities || [])
    .filter((act) => {
      if (!viewerContext) {
        return act.visibleInMemberPortal === true;
      }
      if (normalizeActivityType(act.type) === 'reuniao_comissao') {
        if (act.visibleInMemberPortal === false) return false;
        return isMemberSelectedForCommission(
          viewerContext.member,
          viewerContext.user,
          act,
          viewerContext.users || []
        );
      }
      return act.visibleInMemberPortal === true;
    })
    .slice()
    .sort((a, b) => getActivityDateOnly(a.startDate).localeCompare(getActivityDateOnly(b.startDate)));
}

/**
 * Devolve as Reuniões da Comissão futuras/em curso que devem aparecer automaticamente
 * em "Destaque" no Portal do Membro para o utilizador/membro autenticado.
 */
export function getMemberPortalHighlightedCommissionMeetings(
  activities: ClubActivity[],
  viewerContext: {
    member?: Pick<Member, 'id' | 'manualNumber' | 'email'> | null;
    user?: Pick<UserAccount, 'id' | 'role' | 'email' | 'linkedMemberId' | 'active'> | null;
    users?: UserAccount[];
  },
  referenceDateISO: string = getTodayISODate()
): ClubActivity[] {
  return getMemberPortalVisibleActivities(activities, viewerContext).filter((act) => {
    if (normalizeActivityType(act.type) !== 'reuniao_comissao') return false;
    if (normalizeActivityStage(act.stage) === 'realizado') return false;
    const refDate = getActivityDateOnly(act.endDate) || getActivityDateOnly(act.startDate);
    return !refDate || refDate >= referenceDateISO;
  });
}

/**
 * Extrai AAAA-MM-DD de uma data ISO ou timestamp.
 */
export function getActivityDateOnly(dateValue?: string | null): string {
  if (!dateValue) return '';
  const str = String(dateValue).trim();
  const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(str);
  if (isNaN(parsed.getTime())) return '';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Verifica se uma atividade ocorre numa determinada data AAAA-MM-DD (suporta eventos multi-dia).
 */
export function doesActivityOccurOnDate(activity: Pick<ClubActivity, 'startDate' | 'endDate'>, isoDate: string): boolean {
  const start = getActivityDateOnly(activity.startDate);
  if (!start || !isoDate) return false;
  const end = getActivityDateOnly(activity.endDate) || start;
  const normalizedEnd = end >= start ? end : start;
  return isoDate >= start && isoDate <= normalizedEnd;
}

/**
 * Formata o horário de uma atividade a partir de startTime/endTime ou do componente horário ISO.
 */
export function getActivityTimeRangeLabel(
  activity: Pick<ClubActivity, 'startDate' | 'endDate' | 'startTime' | 'endTime'>
): string | null {
  const extractTime = (iso?: string): string | null => {
    if (!iso || !iso.includes('T')) return null;
    const match = iso.match(/T(\d{2}:\d{2})/);
    if (!match) return null;
    return match[1] === '00:00' ? null : match[1];
  };

  const startT = activity.startTime?.trim() || extractTime(activity.startDate);
  const endT = activity.endTime?.trim() || extractTime(activity.endDate);
  if (startT && endT) return `${startT} – ${endT}`;
  if (startT) return startT;
  return null;
}

/**
 * Procura a ata da Reunião da Comissão imediatamente anterior à atividade atual.
 */
export function getPreviousCommissionMinute(
  activities: ClubActivity[],
  currentActivityId?: string
): { activityId: string; activityTitle: string; minute: NonNullable<ClubActivity['minute']> } | null {
  const candidates = (activities || [])
    .filter(
      (act) =>
        act.id !== currentActivityId &&
        canActivityHaveMinute(act.type) &&
        Boolean(act.minute)
    )
    .sort((a, b) => {
      const dateA = getActivityDateOnly(a.minute?.date || a.startDate);
      const dateB = getActivityDateOnly(b.minute?.date || b.startDate);
      return dateB.localeCompare(dateA);
    });

  if (candidates.length === 0 || !candidates[0].minute) return null;
  return {
    activityId: candidates[0].id,
    activityTitle: candidates[0].title,
    minute: candidates[0].minute,
  };
}

/**
 * Converte texto de deliberações em títulos limpos para geração de tarefas operacionais.
 */
export function parseDeliberationsToTaskDrafts(deliberationsText: string): string[] {
  if (!deliberationsText) return [];
  return deliberationsText
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]+|\d+[.)])\s*/, '').trim())
    .filter((line) => line.length >= 4);
}

/**
 * Resume respostas de confirmação de presença (RSVP) do Portal do Membro.
 */
export function formatRsvpSummary(rsvps?: ActivityRsvpRecord[]): {
  vou: number;
  talvez: number;
  nao_posso: number;
  total: number;
} {
  const list = Array.isArray(rsvps) ? rsvps : [];
  let vou = 0;
  let talvez = 0;
  let nao_posso = 0;
  for (const r of list) {
    if (r.status === 'vou') vou++;
    else if (r.status === 'talvez') talvez++;
    else if (r.status === 'nao_posso') nao_posso++;
  }
  return { vou, talvez, nao_posso, total: list.length };
}

/**
 * Gera conteúdo RFC 5545 (.ics) válido para importação em qualquer calendário (Google, Apple, Outlook).
 */
export function buildActivityICS(
  activity: Pick<
    ClubActivity,
    'id' | 'title' | 'department' | 'location' | 'startDate' | 'endDate' | 'startTime' | 'endTime' | 'description'
  >,
  clubName: string = "Clube de Embaixadores Pioneiros D'Alvorada"
): string {
  const escapeICS = (val: string) =>
    String(val || '')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');

  const startDateOnly = getActivityDateOnly(activity.startDate) || getTodayISODate();
  const endDateOnly = getActivityDateOnly(activity.endDate) || startDateOnly;
  const timeRange = getActivityTimeRangeLabel(activity);
  const startTimeParts = (activity.startTime || (timeRange ? timeRange.split('–')[0].trim() : '') || '08:30').split(':');
  const endTimeParts = (activity.endTime || (timeRange && timeRange.includes('–') ? timeRange.split('–')[1].trim() : '') || '12:00').split(':');

  const toICSDateTime = (dateISO: string, hh: string, mm: string) => {
    const cleanDate = dateISO.replace(/-/g, '');
    const h = (hh || '08').padStart(2, '0');
    const m = (mm || '00').padStart(2, '0');
    return `${cleanDate}T${h}${m}00`;
  };

  const dtStart = toICSDateTime(startDateOnly, startTimeParts[0], startTimeParts[1]);
  const dtEnd = toICSDateTime(
    endDateOnly >= startDateOnly ? endDateOnly : startDateOnly,
    endTimeParts[0],
    endTimeParts[1]
  );
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const descriptionParts = [
    activity.description?.trim(),
    `Departamento: ${activity.department || 'Geral'}`,
    `Organização: ${clubName}`,
  ].filter(Boolean);

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PioApp//Gestao Clube DAlvorada//PT',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${activity.id}@clubedalvorada.ao`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeICS(activity.title)}`,
    `LOCATION:${escapeICS(activity.location || clubName)}`,
    `DESCRIPTION:${escapeICS(descriptionParts.join('\n'))}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function downloadActivityICS(
  activity: Pick<
    ClubActivity,
    'id' | 'title' | 'department' | 'location' | 'startDate' | 'endDate' | 'startTime' | 'endTime' | 'description'
  >,
  clubName?: string
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const icsContent = buildActivityICS(activity, clubName);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeSlug = (activity.title || 'atividade')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  link.href = url;
  link.download = `${safeSlug || 'atividade'}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Calcula a participação agregada real de uma equipa considerando exclusivamente
 * atividades que já possuem lista de presenças registada (evita que atividades futuras
 * ou em planeamento sem chamada distorçam a percentagem da equipa).
 */
export function calculateTeamAttendanceStats(
  teamMemberIds: Set<string>,
  activities: ClubActivity[]
): {
  recordedActivitiesCount: number;
  totalSlots: number;
  totalPresent: number;
  participationPct: number;
} {
  const recordedActivities = activities.filter(
    (act) => Array.isArray(act.attendees) && act.attendees.length > 0
  );
  const totalSlots = teamMemberIds.size * recordedActivities.length;
  let totalPresent = 0;

  if (totalSlots > 0) {
    recordedActivities.forEach((act) => {
      act.attendees.forEach((att) => {
        if (att.present && teamMemberIds.has(att.memberId)) {
          totalPresent++;
        }
      });
    });
  }

  const participationPct =
    totalSlots > 0 ? Math.round((totalPresent / totalSlots) * 100) : 0;

  return {
    recordedActivitiesCount: recordedActivities.length,
    totalSlots,
    totalPresent,
    participationPct,
  };
}

/**
 * Aplica atualização de presença em lote para vários membros numa atividade específica,
 * preservando registos de membros fora do lote e notas existentes quando não sobrescritas.
 */
export function applyBatchAttendanceToActivities(
  activities: ClubActivity[],
  activityId: string,
  memberIds: string[],
  present: boolean,
  notes?: string,
  justified?: boolean
): ClubActivity[] {
  const uniqueIds = Array.from(new Set(memberIds.filter(Boolean)));
  if (uniqueIds.length === 0) return activities;
  const targetSet = new Set(uniqueIds);

  return activities.map((act) => {
    if (act.id !== activityId) return act;
    const preserved = (act.attendees || []).filter((att) => !targetSet.has(att.memberId));
    const existingById = new Map((act.attendees || []).map((att) => [att.memberId, att]));
    const updatedEntries = uniqueIds.map((memberId) => {
      const prev = existingById.get(memberId);
      const nextJustified = present
        ? false
        : justified !== undefined
        ? justified
        : prev?.justified;
      return {
        memberId,
        present,
        ...(nextJustified ? { justified: true } : {}),
        notes: notes !== undefined ? notes : prev?.notes,
      };
    });
    return {
      ...act,
      attendees: [...preserved, ...updatedEntries],
    };
  });
}

export function formatTaskStatusLabel(status: ClubActivity['tasks'][number]['status']): string {
  switch (status) {
    case 'pendente':
      return 'Pendente';
    case 'em_progresso':
      return 'Em Progresso';
    case 'concluido':
      return 'Concluído';
    default:
      return status;
  }
}

