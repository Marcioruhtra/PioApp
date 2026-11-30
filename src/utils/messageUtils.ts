import { Member, MemberCategory, Message } from '../types';

export interface MessageTargetingCriteria {
  recipientType: Message['recipientType'];
  recipientId?: string;
  recipientIds?: string[];
  recipientUnitNames?: string[];
  recipientCategories?: MemberCategory[];
  targetStatusFilter?: 'todos' | 'ativo' | 'inativo';
}

export interface MessageReadMemberEntry {
  member: Member;
  confirmedAt?: string;
}

export interface MessageReadStats {
  totalRecipients: number;
  readCount: number;
  unreadCount: number;
  readRatePct: number;
  readMembers: MessageReadMemberEntry[];
  unreadMembers: Member[];
}

function matchesStatusFilter(
  member: Member,
  filter: 'todos' | 'ativo' | 'inativo' = 'ativo'
): boolean {
  if (member.status === 'arquivado' || member.status === 'transferido') {
    return false;
  }
  if (filter === 'ativo') return member.status === 'ativo';
  if (filter === 'inativo') return member.status === 'inativo';
  return true;
}

/**
 * Resolve a lista exata e sem duplicados de membros destinatários para um envio de mensagem.
 */
export function resolveMessageRecipients(
  criteria: MessageTargetingCriteria,
  members: Member[]
): Member[] {
  const statusFilter = criteria.targetStatusFilter || 'ativo';
  const eligible = (members || []).filter((m) => Boolean(m));

  if (criteria.recipientType === 'member') {
    const idSet = new Set<string>([
      ...(criteria.recipientId ? [criteria.recipientId] : []),
      ...(criteria.recipientIds || []),
    ]);
    return eligible.filter((m) => idSet.has(m.id));
  }

  if (criteria.recipientType === 'all') {
    return eligible.filter((m) => matchesStatusFilter(m, statusFilter));
  }

  if (criteria.recipientType === 'unit') {
    const unitNames = new Set(
      [
        ...(criteria.recipientId ? [criteria.recipientId] : []),
        ...(criteria.recipientUnitNames || []),
      ]
        .map((u) => u.trim().toLowerCase())
        .filter(Boolean)
    );
    return eligible.filter(
      (m) =>
        matchesStatusFilter(m, statusFilter) &&
        Boolean(m.unitOrTeam) &&
        unitNames.has(m.unitOrTeam!.trim().toLowerCase())
    );
  }

  if (criteria.recipientType === 'category') {
    const categories = new Set(
      [
        ...(criteria.recipientId ? [criteria.recipientId] : []),
        ...(criteria.recipientCategories || []),
      ]
        .map((c) => String(c).trim().toLowerCase())
        .filter(Boolean)
    );
    return eligible.filter(
      (m) =>
        matchesStatusFilter(m, statusFilter) &&
        categories.has(String(m.category).trim().toLowerCase())
    );
  }

  // Seleção Avançada ('custom'): união de membros individuais + equipas + categorias selecionadas
  const explicitIds = new Set((criteria.recipientIds || []).filter(Boolean));
  const unitSet = new Set(
    (criteria.recipientUnitNames || []).map((u) => u.trim().toLowerCase()).filter(Boolean)
  );
  const categorySet = new Set(
    (criteria.recipientCategories || []).map((c) => String(c).trim().toLowerCase()).filter(Boolean)
  );

  return eligible.filter((m) => {
    if (explicitIds.has(m.id)) return true;
    if (!matchesStatusFilter(m, statusFilter)) return false;
    if (m.unitOrTeam && unitSet.has(m.unitOrTeam.trim().toLowerCase())) return true;
    if (categorySet.has(String(m.category).trim().toLowerCase())) return true;
    return false;
  });
}

export function buildMessageRecipientSummary(
  criteria: MessageTargetingCriteria,
  resolvedMembers: Member[]
): string {
  if (criteria.recipientType === 'all') {
    return `Todo o Clube (${resolvedMembers.length})`;
  }
  if (criteria.recipientType === 'member') {
    if (resolvedMembers.length === 1) {
      return `Membro: ${resolvedMembers[0].fullName}`;
    }
    return `${resolvedMembers.length} membro(s)`;
  }
  if (criteria.recipientType === 'unit') {
    const units = Array.from(
      new Set([
        ...(criteria.recipientUnitNames || []),
        ...(criteria.recipientId ? [criteria.recipientId] : []),
      ].filter(Boolean))
    );
    return units.length > 0 ? `Equipa(s): ${units.join(', ')}` : `Equipas (${resolvedMembers.length})`;
  }
  if (criteria.recipientType === 'category') {
    const cats = Array.from(
      new Set([
        ...(criteria.recipientCategories || []),
        ...(criteria.recipientId ? [criteria.recipientId] : []),
      ].filter(Boolean))
    );
    return cats.length > 0
      ? `Categoria(s): ${cats.map((c) => String(c).toUpperCase()).join(', ')}`
      : `Categorias (${resolvedMembers.length})`;
  }

  const parts: string[] = [];
  if (criteria.recipientUnitNames && criteria.recipientUnitNames.length > 0) {
    parts.push(`${criteria.recipientUnitNames.length} equipa(s)`);
  }
  if (criteria.recipientCategories && criteria.recipientCategories.length > 0) {
    parts.push(`${criteria.recipientCategories.length} categoria(s)`);
  }
  if (criteria.recipientIds && criteria.recipientIds.length > 0) {
    parts.push(`${criteria.recipientIds.length} selecionado(s)`);
  }
  const detail = parts.length > 0 ? parts.join(' + ') : 'Seleção avançada';
  return `${detail} · ${resolvedMembers.length} dest.`;
}

export function isMemberMessageRecipient(message: Message, member: Member): boolean {
  if (!message || !member) return false;

  if (Array.isArray(message.resolvedRecipientMemberIds) && message.resolvedRecipientMemberIds.length > 0) {
    return message.resolvedRecipientMemberIds.includes(member.id);
  }

  if (message.recipientType === 'all') {
    return matchesStatusFilter(member, message.targetStatusFilter || 'todos');
  }
  if (message.recipientType === 'member') {
    return (
      message.recipientId === member.id ||
      Boolean(message.recipientIds && message.recipientIds.includes(member.id))
    );
  }
  if (message.recipientType === 'unit') {
    if (!member.unitOrTeam) return false;
    const mUnit = member.unitOrTeam.trim().toLowerCase();
    if (message.recipientId && message.recipientId.trim().toLowerCase() === mUnit) return true;
    return Boolean(
      message.recipientUnitNames?.some((u) => u.trim().toLowerCase() === mUnit)
    );
  }
  if (message.recipientType === 'category') {
    const mCat = String(member.category).trim().toLowerCase();
    if (message.recipientId && message.recipientId.trim().toLowerCase() === mCat) return true;
    return Boolean(
      message.recipientCategories?.some((c) => String(c).trim().toLowerCase() === mCat)
    );
  }

  // 'custom' sem snapshot explícito
  if (message.recipientIds?.includes(member.id)) return true;
  if (
    member.unitOrTeam &&
    message.recipientUnitNames?.some(
      (u) => u.trim().toLowerCase() === member.unitOrTeam!.trim().toLowerCase()
    )
  ) {
    return true;
  }
  if (
    message.recipientCategories?.some(
      (c) => String(c).trim().toLowerCase() === String(member.category).trim().toLowerCase()
    )
  ) {
    return true;
  }
  return false;
}

export function hasMemberConfirmedRead(message: Message, memberId: string): boolean {
  if (!message || !memberId) return false;
  if (message.readReceipts && Boolean(message.readReceipts[memberId])) return true;
  return Boolean(message.readBy && message.readBy.includes(memberId));
}

export function getMemberReadConfirmedAt(message: Message, memberId: string): string | undefined {
  return message.readReceipts?.[memberId];
}

export function computeMessageReadStats(message: Message, members: Member[]): MessageReadStats {
  const memberById = new Map((members || []).map((m) => [m.id, m]));

  let targetMembers: Member[] = [];
  if (Array.isArray(message.resolvedRecipientMemberIds) && message.resolvedRecipientMemberIds.length > 0) {
    targetMembers = message.resolvedRecipientMemberIds
      .map((id) => memberById.get(id))
      .filter((m): m is Member => Boolean(m));
  } else {
    targetMembers = resolveMessageRecipients(
      {
        recipientType: message.recipientType,
        recipientId: message.recipientId,
        recipientIds: message.recipientIds,
        recipientUnitNames: message.recipientUnitNames,
        recipientCategories: message.recipientCategories,
        targetStatusFilter: message.targetStatusFilter || 'todos',
      },
      members
    );
  }

  const readMembers: MessageReadMemberEntry[] = [];
  const unreadMembers: Member[] = [];

  for (const m of targetMembers) {
    if (hasMemberConfirmedRead(message, m.id)) {
      readMembers.push({
        member: m,
        confirmedAt: getMemberReadConfirmedAt(message, m.id),
      });
    } else {
      unreadMembers.push(m);
    }
  }

  readMembers.sort((a, b) =>
    (b.confirmedAt || '').localeCompare(a.confirmedAt || '') ||
    a.member.fullName.localeCompare(b.member.fullName, 'pt')
  );
  unreadMembers.sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt'));

  const totalRecipients = targetMembers.length;
  const readCount = readMembers.length;
  const unreadCount = unreadMembers.length;
  const readRatePct = totalRecipients > 0 ? Math.round((readCount / totalRecipients) * 100) : 0;

  return {
    totalRecipients,
    readCount,
    unreadCount,
    readRatePct,
    readMembers,
    unreadMembers,
  };
}
