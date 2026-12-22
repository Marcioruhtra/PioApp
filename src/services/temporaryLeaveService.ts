import {
  Member,
  MemberQuotaExemption,
  MemberTemporaryLeave,
  ModuleName,
  PermissionAction,
  RoleType,
  TemporaryLeaveCategory,
  TemporaryLeaveStatus,
  UserAccount,
} from '../types';
import { getTodayISODate } from '../utils/date';
import { hasManageQuotaExemptionsPermission } from './quotaService';
import { hasPermission, ROLE_PERMISSIONS_MATRIX } from './permissionService';

export const TEMPORARY_LEAVE_CATEGORY_LABELS: Record<TemporaryLeaveCategory, string> = {
  viagem: 'Viagem',
  estudo: 'Estudos / Formação',
  saude: 'Saúde / Recuperação',
  trabalho: 'Trabalho / Missão',
  familiar: 'Assunto Familiar',
  outro: 'Outro Motivo',
};

export const TEMPORARY_LEAVE_STATUS_LABELS: Record<TemporaryLeaveStatus, string> = {
  pendente_secretaria: 'Aguardando Secretaria',
  pendente_tesouraria: 'Aguardando Tesouraria',
  aprovada: 'Aprovada',
  rejeitada: 'Rejeitada',
  encerrada: 'Encerrada (Regresso)',
  cancelada: 'Cancelada',
};

export function hasRequestTemporaryLeavePermission(
  role: RoleType,
  permissionsMatrix?: Record<RoleType, Record<ModuleName, PermissionAction[]>>
): boolean {
  if (
    role === 'admin_tecnico' ||
    role === 'diretor' ||
    role === 'secretario' ||
    role === 'vice_secretario'
  ) {
    return true;
  }
  if (permissionsMatrix && permissionsMatrix[role] && Array.isArray(permissionsMatrix[role].members)) {
    return (
      permissionsMatrix[role].members.includes('EDIT') ||
      permissionsMatrix[role].members.includes('CREATE')
    );
  }
  return (
    hasPermission(role, 'members', 'EDIT') ||
    Boolean(ROLE_PERMISSIONS_MATRIX[role]?.members?.includes('EDIT'))
  );
}

export function hasApproveTemporaryLeavePermission(
  role: RoleType,
  permissionsMatrix?: Record<RoleType, Record<ModuleName, PermissionAction[]>>
): boolean {
  return hasManageQuotaExemptionsPermission(role, permissionsMatrix);
}

export function doesLeaveBelongToMember(
  leave: MemberTemporaryLeave,
  member: Member
): boolean {
  if (!leave || !member) return false;
  if (leave.memberId && leave.memberId === member.id) return true;
  if (member.manualNumber && leave.memberManualNumber === member.manualNumber) return true;
  if (member.manualNumber && leave.memberId === member.manualNumber) return true;
  return false;
}

export function isLeaveActiveOnDate(
  leave: MemberTemporaryLeave,
  referenceDateStr: string = getTodayISODate()
): boolean {
  if (!leave || leave.status !== 'aprovada') return false;
  const ref = referenceDateStr.slice(0, 10);
  const start = (leave.startDate || '').slice(0, 10);
  const end = (leave.endDate || '').slice(0, 10);
  if (!start || !end) return false;
  return start <= ref && ref <= end;
}

export function getActiveLeaveForMember(
  leaves: MemberTemporaryLeave[] | undefined,
  member: Member | null | undefined,
  referenceDateStr: string = getTodayISODate()
): MemberTemporaryLeave | null {
  if (!member || !Array.isArray(leaves) || leaves.length === 0) return null;
  return (
    leaves.find(
      (leave) => doesLeaveBelongToMember(leave, member) && isLeaveActiveOnDate(leave, referenceDateStr)
    ) || null
  );
}

export function getPendingLeavesForMember(
  leaves: MemberTemporaryLeave[] | undefined,
  member: Member | null | undefined
): MemberTemporaryLeave[] {
  if (!member || !Array.isArray(leaves) || leaves.length === 0) return [];
  return leaves.filter(
    (leave) =>
      doesLeaveBelongToMember(leave, member) &&
      (leave.status === 'pendente_secretaria' || leave.status === 'pendente_tesouraria')
  );
}

export function getPendingTemporaryLeavesCount(
  leaves: MemberTemporaryLeave[] | undefined
): number {
  if (!Array.isArray(leaves)) return 0;
  return leaves.filter((leave) => leave && leave.status === 'pendente_tesouraria').length;
}

export function getPendingSecretariatLeavesCount(
  leaves: MemberTemporaryLeave[] | undefined
): number {
  if (!Array.isArray(leaves)) return 0;
  return leaves.filter((leave) => leave && leave.status === 'pendente_secretaria').length;
}

function addDaysToISODate(dateStr: string, days: number): string {
  const clean = String(dateStr || '').slice(0, 10);
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return clean;
  const [y, m, d] = parts;
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Devolve as licenças temporárias aprovadas cujo regresso previsto ocorre entre
 * referenceDateStr (inclusive) e referenceDateStr + withinDays (inclusive).
 */
export function getExpiringTemporaryLeaves(
  leaves: MemberTemporaryLeave[] | undefined,
  referenceDateStr: string = getTodayISODate(),
  withinDays: number = 7
): MemberTemporaryLeave[] {
  if (!Array.isArray(leaves) || leaves.length === 0) return [];
  const ref = String(referenceDateStr || '').slice(0, 10);
  const limit = addDaysToISODate(ref, Math.max(0, withinDays));
  return leaves
    .filter((leave) => {
      if (!leave || leave.status !== 'aprovada') return false;
      const end = String(leave.endDate || '').slice(0, 10);
      if (!end) return false;
      return end >= ref && end <= limit;
    })
    .sort((a, b) => a.endDate.localeCompare(b.endDate));
}

export function hasOverlappingTemporaryLeave(
  leaves: MemberTemporaryLeave[] | undefined,
  member: Member,
  startDate: string,
  endDate: string,
  ignoreLeaveId?: string
): MemberTemporaryLeave | null {
  if (!Array.isArray(leaves)) return null;
  const cleanStart = startDate.slice(0, 10);
  const cleanEnd = endDate.slice(0, 10);
  return (
    leaves.find((leave) => {
      if (!leave || leave.id === ignoreLeaveId) return false;
      if (!doesLeaveBelongToMember(leave, member)) return false;
      if (
        leave.status !== 'pendente_secretaria' &&
        leave.status !== 'pendente_tesouraria' &&
        leave.status !== 'aprovada'
      ) {
        return false;
      }
      const otherStart = (leave.startDate || '').slice(0, 10);
      const otherEnd = (leave.endDate || '').slice(0, 10);
      if (!otherStart || !otherEnd) return false;
      return cleanStart <= otherEnd && otherStart <= cleanEnd;
    }) || null
  );
}

export function buildExemptionFromApprovedLeave(params: {
  leave: MemberTemporaryLeave;
  exemptionId: string;
  reviewer: Pick<UserAccount, 'id' | 'name' | 'role'>;
  nowISO: string;
}): MemberQuotaExemption {
  const { leave, exemptionId, reviewer, nowISO } = params;
  const categoryLabel = TEMPORARY_LEAVE_CATEGORY_LABELS[leave.category] || leave.category;
  return {
    id: exemptionId,
    memberId: leave.memberId,
    memberName: leave.memberName,
    memberManualNumber: leave.memberManualNumber,
    kind: 'isencao_total',
    sponsorOrProgram: `Licença Temporária (${categoryLabel})`,
    startDate: leave.startDate,
    endDate: leave.endDate,
    reason: `Pausa automática de quotas por licença temporária (${leave.id}): ${leave.reason}`,
    linkedLeaveId: leave.id,
    notes: `Solicitada por ${leave.requestedByName} (${leave.requestedByRole}) e aprovada por ${reviewer.name}.`,
    status: 'ativa',
    createdByUserId: reviewer.id,
    createdByName: reviewer.name,
    createdByRole: reviewer.role,
    createdAt: nowISO,
    updatedAt: nowISO,
  };
}
