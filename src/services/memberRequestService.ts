import {
  Member,
  MemberAttachedDocument,
  MemberPortalAttachmentTargetType,
  MemberPortalRequest,
  MemberPortalRequestSubtype,
  RoleType,
} from '../types';

export const REQUEST_SUBTYPE_LABELS: Record<MemberPortalRequestSubtype, string> = {
  atualizacao_cadastral: 'Atualização Cadastral',
  regularizacao_documental: 'Regularização Documental',
  renovacao_bi: 'Renovação / Atualização de B.I.',
};

export const ATTACHMENT_TARGET_LABELS: Record<MemberPortalAttachmentTargetType, string> = {
  bi: 'Cópia do Bilhete de Identidade (B.I.)',
  foto: 'Fotografia Tipo Passe / Cartão Digital',
  outro_documento: 'Outro Documento Anexo na Ficha',
};

/**
 * Retorna os IDs de pedidos rejeitados que já foram substituídos por um reenvio posterior.
 */
export function getReplacedPortalRequestIds(
  requests: MemberPortalRequest[] = [],
  memberId?: string | null
): Set<string> {
  const replaced = new Set<string>();
  for (const req of requests || []) {
    if (!req) continue;
    if (memberId && req.memberId !== memberId) continue;
    if (req.resubmittedFromRequestId) {
      replaced.add(req.resubmittedFromRequestId);
    }
  }
  return replaced;
}

/**
 * Lista pedidos de atualização/regularização rejeitados pela Secretaria
 * que ainda não tiveram um reenvio corrigido posterior.
 */
export function getUnresolvedRejectedPortalRequests(
  requests: MemberPortalRequest[] = [],
  memberId?: string | null
): MemberPortalRequest[] {
  if (!memberId) return [];
  const memberRequests = (requests || []).filter(
    (r) => r && r.memberId === memberId && r.category === 'atualizacao_dados'
  );
  const replacedIds = getReplacedPortalRequestIds(memberRequests, memberId);
  return memberRequests
    .filter((r) => r.status === 'rejeitado' && !replacedIds.has(r.id))
    .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
}

/**
 * Indica se um pedido possui conteúdo aplicável automaticamente na ficha oficial do membro
 * (campos de texto propostos, anexo direcionado para a ficha, ou pedido de regularização documental).
 */
export function hasApplicablePortalRequestChanges(req?: MemberPortalRequest | null): boolean {
  if (!req) return false;
  const hasProposedFields = Boolean(
    req.proposedChanges &&
      Object.values(req.proposedChanges).some((v) => typeof v === 'string' && v.trim().length > 0)
  );
  const hasAttachment = Boolean(req.attachmentBase64);
  return hasProposedFields || hasAttachment;
}

/**
 * Aplica de forma segura e determinística as alterações cadastrais, o anexo direcionado
 * (B.I., Foto Oficial/Cartão Digital, ou Documento Anexo) e/ou a regularização documental
 * na ficha oficial do membro, sem introduzir propriedades com valor `undefined`.
 */
export function applyPortalRequestToMember(params: {
  member: Member;
  request: MemberPortalRequest;
  applyChanges: boolean;
  markDocumentationRegularized?: boolean;
  reviewer: { id?: string; name: string; role: RoleType };
  nowISO: string;
}): { updatedMember: Member; appliedChanges: string[] } {
  const { member, request, applyChanges, markDocumentationRegularized, reviewer, nowISO } = params;
  const appliedChanges: string[] = [];
  const nextMember: Member = {
    ...member,
    emergencyContact: {
      name: member.emergencyContact?.name || '',
      relationship: member.emergencyContact?.relationship || 'Familiar',
      phone: member.emergencyContact?.phone || '',
      ...(member.emergencyContact?.phoneVerified !== undefined
        ? { phoneVerified: member.emergencyContact.phoneVerified }
        : {}),
    },
    updatedAt: nowISO,
  };

  if (applyChanges) {
    const changes = request.proposedChanges;
    if (changes) {
      if (changes.phone) {
        nextMember.phone = changes.phone;
        appliedChanges.push('Telefone');
      }
      if (changes.address) {
        nextMember.address = changes.address;
        appliedChanges.push('Morada');
      }
      if (changes.email !== undefined && changes.email.trim()) {
        nextMember.email = changes.email.trim();
        appliedChanges.push('E-mail');
      }
      if (changes.guardianName !== undefined && changes.guardianName.trim()) {
        nextMember.guardianName = changes.guardianName.trim();
        appliedChanges.push('Encarregado de Educação');
      }
      if (changes.guardianPhone !== undefined && changes.guardianPhone.trim()) {
        nextMember.guardianPhone = changes.guardianPhone.trim();
        appliedChanges.push('Telefone do Encarregado');
      }
      if (changes.identityCardNumber) {
        nextMember.identityCardNumber = changes.identityCardNumber;
        appliedChanges.push('Nº do B.I.');
      }
      if (changes.identityCardExpiryDate !== undefined && changes.identityCardExpiryDate.trim()) {
        nextMember.identityCardExpiryDate = changes.identityCardExpiryDate.trim();
        appliedChanges.push('Validade do B.I.');
      }
      if (changes.emergencyContactName) {
        nextMember.emergencyContact.name = changes.emergencyContactName;
        appliedChanges.push('Nome de Emergência');
      }
      if (changes.emergencyContactPhone) {
        nextMember.emergencyContact.phone = changes.emergencyContactPhone;
        appliedChanges.push('Telefone de Emergência');
      }
    }

    if (request.attachmentBase64) {
      const targetType: MemberPortalAttachmentTargetType =
        request.attachmentTargetType ||
        (request.requestSubtype === 'renovacao_bi' ? 'bi' : 'outro_documento');
      const fileName = (request.attachmentFileName || `Anexo_${request.id}`).trim();

      if (targetType === 'bi') {
        nextMember.biDocumentBase64 = request.attachmentBase64;
        nextMember.biDocumentFileName = fileName;
        appliedChanges.push('Cópia digital do B.I.');
      } else if (targetType === 'foto') {
        nextMember.photoDocumentBase64 = request.attachmentBase64;
        nextMember.photoDocumentFileName = fileName;
        if (request.attachmentBase64.startsWith('data:image/')) {
          nextMember.photoUrl = request.attachmentBase64;
        }
        appliedChanges.push('Fotografia oficial / Cartão Digital');
      } else {
        const docId = `DOC-${request.id}`;
        const existingDocs = Array.isArray(nextMember.attachedDocuments)
          ? [...nextMember.attachedDocuments]
          : [];
        if (!existingDocs.some((d) => d.id === docId)) {
          const docTitle =
            (request.attachmentDocumentTitle || '').trim() ||
            (request.subject || '').trim() ||
            fileName;
          const newDoc: MemberAttachedDocument = {
            id: docId,
            title: docTitle,
            fileName,
            base64: request.attachmentBase64,
            uploadedAt: nowISO,
            uploadedByName: request.memberName,
          };
          nextMember.attachedDocuments = [newDoc, ...existingDocs];
          appliedChanges.push(`Anexo adicionado (${docTitle})`);
        }
      }
    }
  }

  if (markDocumentationRegularized) {
    nextMember.documentationStatus = 'regularizado';
    delete nextMember.missingDocumentsNote;
    nextMember.documentationUpdatedAt = nowISO;
    nextMember.documentationUpdatedByName = reviewer.name;
    nextMember.documentationUpdatedByRole = reviewer.role;
    appliedChanges.push('Situação documental regularizada');
  }

  return {
    updatedMember: nextMember,
    appliedChanges,
  };
}
