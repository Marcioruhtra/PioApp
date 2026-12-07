import {
  ClubActivity,
  Member,
  MemberDocumentationStatus,
  MemberPortalRequest,
  RoleType,
  UserAccount,
  ViceSecretaryAuthorizationRequest,
  ViceTreasurerDelegationConfig,
} from '../types';
import { formatDateAO } from '../utils/date';
import { formatKz } from '../utils/currency';

export const VICE_SECRETARY_OPERATION_LABELS: Record<
  ViceSecretaryAuthorizationRequest['operationType'],
  string
> = {
  registo_membro: 'Registo de Novo Membro',
  edicao_membro: 'Alteração na Ficha do Membro',
  situacao_documental_membro: 'Definição de Situação Documental',
  marcacao_atividade: 'Marcação de Atividade',
  edicao_atividade: 'Alteração de Atividade',
  analise_pedido_atualizacao: 'Análise de Pedido de Atualização',
};

export function canUserAuthorizeViceSecretaryOp(role?: RoleType | null): boolean {
  return role === 'secretario';
}

export function canUserManageViceMinutePermission(role?: RoleType | null): boolean {
  return role === 'secretario';
}

export function canUserManageViceTreasurerDelegation(role?: RoleType | null): boolean {
  return role === 'tesoureiro';
}

export function resolveViceTreasurerDelegationConfig(
  config?: ViceTreasurerDelegationConfig | null
): ViceTreasurerDelegationConfig {
  return {
    allowAnalyzeReportedReceipts: Boolean(config?.allowAnalyzeReportedReceipts),
    allowRegularizeQuotas: Boolean(config?.allowRegularizeQuotas),
    updatedAt: config?.updatedAt,
    updatedByUserId: config?.updatedByUserId,
    updatedByName: config?.updatedByName,
  };
}

export function generateViceAuthorizationId(
  existing: ViceSecretaryAuthorizationRequest[] = [],
  nowMs: number = Date.now()
): string {
  const base = `VSA-${nowMs.toString().slice(-6)}`;
  let candidate = `${base}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
  while (existing.some((item) => item.id === candidate)) {
    candidate = `${base}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  }
  return candidate;
}

export function buildViceMemberRegistrationAuthorization(params: {
  actor: Pick<UserAccount, 'id' | 'name' | 'role'>;
  memberData: Omit<Member, 'id' | 'createdAt' | 'updatedAt'>;
  manualNumber: string;
  existing: ViceSecretaryAuthorizationRequest[];
  nowISO: string;
}): ViceSecretaryAuthorizationRequest {
  const { actor, memberData, manualNumber, existing, nowISO } = params;
  return {
    id: generateViceAuthorizationId(existing),
    operationType: 'registo_membro',
    title: `Registo de Membro: ${memberData.fullName}`,
    description: `O Vice-Secretário (${actor.name}) executou o registo do membro ${memberData.fullName} (Matrícula: ${manualNumber}) e aguarda autorização obrigatória do Secretário.`,
    requestedByUserId: actor.id,
    requestedByName: actor.name,
    requestedByRole: actor.role,
    requestedAt: nowISO,
    status: 'pendente',
    targetMemberName: memberData.fullName,
    payload: {
      memberData: {
        ...memberData,
        manualNumber,
      },
    },
    changesSummary: [
      { label: 'Nome Completo', afterValue: memberData.fullName },
      { label: 'Matrícula', afterValue: manualNumber },
      { label: 'B.I.', afterValue: memberData.identityCardNumber || '—' },
      { label: 'Categoria', afterValue: memberData.category },
      { label: 'Equipa', afterValue: memberData.unitOrTeam || 'Sem equipa' },
      { label: 'Telefone', afterValue: memberData.phone || '—' },
    ],
  };
}

const MEMBER_FIELD_LABELS: Record<string, string> = {
  manualNumber: 'Nº Matrícula',
  fullName: 'Nome Completo',
  birthDate: 'Data de Nascimento',
  gender: 'Género',
  identityCardNumber: 'Nº B.I.',
  identityCardExpiryDate: 'Validade do B.I.',
  phone: 'Telefone',
  email: 'E-mail',
  address: 'Município/Bairro',
  category: 'Categoria',
  unitOrTeam: 'Equipa',
  guardianName: 'Encarregado',
  guardianPhone: 'Tel. Encarregado',
  bloodType: 'Grupo Sanguíneo',
  allergiesOrMedicalNotes: 'Notas Médicas/Alergias',
  professionalCourse: 'Curso Profissional',
  investitureDate: 'Data de Investidura',
  status: 'Estado',
};

export function buildViceMemberUpdateAuthorization(params: {
  actor: Pick<UserAccount, 'id' | 'name' | 'role'>;
  targetMember: Member;
  updates: Partial<Member>;
  existing: ViceSecretaryAuthorizationRequest[];
  nowISO: string;
}): ViceSecretaryAuthorizationRequest {
  const { actor, targetMember, updates, existing, nowISO } = params;
  const changesSummary: Array<{ label: string; beforeValue?: string; afterValue: string }> = [];

  for (const [key, nextRaw] of Object.entries(updates)) {
    if (
      key === 'biDocumentBase64' ||
      key === 'photoDocumentBase64' ||
      key === 'photoUrl' ||
      key === 'attachedDocuments' ||
      key === 'updatedAt'
    ) {
      continue;
    }
    if (key === 'emergencyContact' && nextRaw && typeof nextRaw === 'object') {
      const prevEc = targetMember.emergencyContact;
      const nextEc = nextRaw as Member['emergencyContact'];
      if ((prevEc?.name || '') !== (nextEc?.name || '')) {
        changesSummary.push({
          label: 'Contacto de Emergência (Nome)',
          beforeValue: prevEc?.name || '—',
          afterValue: nextEc?.name || '—',
        });
      }
      if ((prevEc?.phone || '') !== (nextEc?.phone || '')) {
        changesSummary.push({
          label: 'Contacto de Emergência (Tel.)',
          beforeValue: prevEc?.phone || '—',
          afterValue: nextEc?.phone || '—',
        });
      }
      continue;
    }
    const prevVal = String((targetMember as unknown as Record<string, unknown>)[key] ?? '');
    const nextVal = String(nextRaw ?? '');
    if (prevVal !== nextVal) {
      changesSummary.push({
        label: MEMBER_FIELD_LABELS[key] || key,
        beforeValue: prevVal || '—',
        afterValue: nextVal || '—',
      });
    }
  }

  if (updates.biDocumentFileName && updates.biDocumentFileName !== targetMember.biDocumentFileName) {
    changesSummary.push({
      label: 'Anexo B.I.',
      beforeValue: targetMember.biDocumentFileName || '—',
      afterValue: updates.biDocumentFileName,
    });
  }
  if (updates.photoDocumentFileName && updates.photoDocumentFileName !== targetMember.photoDocumentFileName) {
    changesSummary.push({
      label: 'Anexo Fotografia',
      beforeValue: targetMember.photoDocumentFileName || '—',
      afterValue: updates.photoDocumentFileName,
    });
  }
  if (Array.isArray(updates.attachedDocuments)) {
    const prevCount = targetMember.attachedDocuments?.length || 0;
    const nextCount = updates.attachedDocuments.length;
    if (prevCount !== nextCount) {
      changesSummary.push({
        label: 'Documentos Anexados',
        beforeValue: `${prevCount} ficheiro(s)`,
        afterValue: `${nextCount} ficheiro(s)`,
      });
    }
  }

  return {
    id: generateViceAuthorizationId(existing),
    operationType: 'edicao_membro',
    title: `Alteração de Ficha: ${targetMember.fullName}`,
    description: `O Vice-Secretário (${actor.name}) submeteu alterações na ficha de ${targetMember.fullName} (${targetMember.manualNumber}) para autorização obrigatória do Secretário.`,
    requestedByUserId: actor.id,
    requestedByName: actor.name,
    requestedByRole: actor.role,
    requestedAt: nowISO,
    status: 'pendente',
    targetMemberId: targetMember.id,
    targetMemberName: targetMember.fullName,
    payload: {
      memberId: targetMember.id,
      updates,
    },
    changesSummary:
      changesSummary.length > 0
        ? changesSummary
        : [{ label: 'Atualização Cadastral', afterValue: 'Alteração de ficha submetida' }],
  };
}

export function buildViceDocStatusAuthorization(params: {
  actor: Pick<UserAccount, 'id' | 'name' | 'role'>;
  targetMember: Member;
  documentationStatus: MemberDocumentationStatus;
  missingDocumentsNote?: string;
  existing: ViceSecretaryAuthorizationRequest[];
  nowISO: string;
}): ViceSecretaryAuthorizationRequest {
  const { actor, targetMember, documentationStatus, missingDocumentsNote, existing, nowISO } = params;
  const label =
    documentationStatus === 'regularizado'
      ? 'Regularizado'
      : `Falta de Documento (${(missingDocumentsNote || '').trim()})`;
  return {
    id: generateViceAuthorizationId(existing),
    operationType: 'situacao_documental_membro',
    title: `Situação Documental: ${targetMember.fullName}`,
    description: `O Vice-Secretário (${actor.name}) propôs definir a situação documental de ${targetMember.fullName} como "${label}".`,
    requestedByUserId: actor.id,
    requestedByName: actor.name,
    requestedByRole: actor.role,
    requestedAt: nowISO,
    status: 'pendente',
    targetMemberId: targetMember.id,
    targetMemberName: targetMember.fullName,
    payload: {
      memberId: targetMember.id,
      documentationStatus,
      missingDocumentsNote,
    },
    changesSummary: [
      {
        label: 'Situação Documental',
        beforeValue: targetMember.documentationStatus || 'Não definida',
        afterValue: label,
      },
    ],
  };
}

export function buildViceActivityAuthorization(params: {
  actor: Pick<UserAccount, 'id' | 'name' | 'role'>;
  mode: 'create' | 'update';
  activityData: Record<string, unknown>;
  targetActivity?: ClubActivity;
  existing: ViceSecretaryAuthorizationRequest[];
  nowISO: string;
}): ViceSecretaryAuthorizationRequest {
  const { actor, mode, activityData, targetActivity, existing, nowISO } = params;
  const titleStr = String(activityData.title || targetActivity?.title || 'Atividade');
  const startStr = String(activityData.startDate || targetActivity?.startDate || '');
  const locationStr = String(activityData.location || targetActivity?.location || '');
  const costCents = Number(activityData.costEstimatedInCents || 0);

  return {
    id: generateViceAuthorizationId(existing),
    operationType: mode === 'create' ? 'marcacao_atividade' : 'edicao_atividade',
    title: `${mode === 'create' ? 'Marcação de Atividade' : 'Alteração de Atividade'}: ${titleStr}`,
    description: `O Vice-Secretário (${actor.name}) ${
      mode === 'create' ? 'marcou a atividade' : 'alterou a atividade'
    } "${titleStr}" (${startStr ? formatDateAO(startStr) : '—'}) e aguarda autorização obrigatória do Secretário.`,
    requestedByUserId: actor.id,
    requestedByName: actor.name,
    requestedByRole: actor.role,
    requestedAt: nowISO,
    status: 'pendente',
    targetActivityId: targetActivity?.id,
    payload: {
      activityId: targetActivity?.id,
      activityData,
    },
    changesSummary: [
      { label: 'Título', beforeValue: targetActivity?.title, afterValue: titleStr },
      { label: 'Local', beforeValue: targetActivity?.location, afterValue: locationStr || '—' },
      {
        label: 'Data de Início',
        beforeValue: targetActivity?.startDate ? formatDateAO(targetActivity.startDate) : undefined,
        afterValue: startStr ? formatDateAO(startStr) : '—',
      },
      ...(costCents > 0
        ? [{ label: 'Orçamento Estimado', afterValue: formatKz(costCents) }]
        : []),
    ],
  };
}

export function buildViceRequestReviewAuthorization(params: {
  actor: Pick<UserAccount, 'id' | 'name' | 'role'>;
  request: MemberPortalRequest;
  proposedStatus: MemberPortalRequest['status'];
  responseNotes: string;
  applyChanges: boolean;
  markDocumentationRegularized?: boolean;
  existing: ViceSecretaryAuthorizationRequest[];
  nowISO: string;
}): ViceSecretaryAuthorizationRequest {
  const {
    actor,
    request,
    proposedStatus,
    responseNotes,
    applyChanges,
    markDocumentationRegularized,
    existing,
    nowISO,
  } = params;
  const decisionLabel =
    proposedStatus === 'aprovado'
      ? applyChanges
        ? 'Aprovar e Aplicar na Ficha'
        : 'Aprovar'
      : proposedStatus === 'concluido'
      ? 'Concluir'
      : proposedStatus === 'rejeitado'
      ? 'Rejeitar'
      : 'Marcar em Análise';

  const summaryItems: Array<{ label: string; beforeValue?: string; afterValue: string }> = [
    { label: 'Pedido', afterValue: `${request.id} · ${request.subject}` },
    { label: 'Parecer do Vice-Secretário', beforeValue: request.status, afterValue: decisionLabel },
    { label: 'Notas / Resposta', afterValue: responseNotes || '—' },
  ];
  if (markDocumentationRegularized) {
    summaryItems.push({
      label: 'Regularização Documental',
      afterValue: 'Marcar documentação do membro como Regularizado',
    });
  }

  return {
    id: generateViceAuthorizationId(existing),
    operationType: 'analise_pedido_atualizacao',
    title: `Análise de Pedido (${request.id}): ${request.memberName}`,
    description: `O Vice-Secretário (${actor.name}) analisou o pedido "${request.subject}" de ${request.memberName} com parecer "${decisionLabel}" e aguarda autorização obrigatória do Secretário.`,
    requestedByUserId: actor.id,
    requestedByName: actor.name,
    requestedByRole: actor.role,
    requestedAt: nowISO,
    status: 'pendente',
    targetMemberId: request.memberId,
    targetMemberName: request.memberName,
    targetRequestId: request.id,
    payload: {
      requestId: request.id,
      status: proposedStatus,
      responseNotes,
      applyChanges,
      markDocumentationRegularized: Boolean(markDocumentationRegularized),
    },
    changesSummary: summaryItems,
  };
}
