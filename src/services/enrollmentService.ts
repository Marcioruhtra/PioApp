/**
 * Serviço de Gestão de Solicitações de Inscrição de Novos Membros
 * Permite que candidatos/membros preencham a ficha oficial de inscrição diretamente no sistema
 * e que responsáveis autorizados na Grelha de Permissões (ex.: Secretário) autorizem ou recusem.
 */

import {
  AttachmentQualityStatus,
  AuditLogEntry,
  ClubSettings,
  CombinedQuotaSettlementDetail,
  DeletionRequest,
  EnrollmentDocumentDeliveryMethod,
  EnrollmentDocumentRequestMode,
  EnrollmentEditScope,
  EnrollmentFeeReport,
  EnrollmentRequestedDocItem,
  EnrollmentScheduleConfig,
  EnrollmentStatus,
  EnrollmentCompletionCertificate,
  EnrollmentCompletionCertificateType,
  FeeDefinition,
  Member,
  MemberAttachedDocument,
  MemberCategory,
  MemberDocumentationStatus,
  MemberEnrollmentRequest,
  MemberQuotaExemption,
  MemberReconfirmationReviewRequest,
  MemberStatus,
  ModuleName,
  PaymentMethod,
  PaymentProofReport,
  PaymentReceipt,
  PermissionAction,
  QuotaDebtWaiver,
  QuotaPaymentAgreement,
  ReconfirmationFieldChange,
  ReentryFinancialMode,
  RoleType,
  TreasuryAccount,
  UserAccount,
} from '../types';
import {
  arePhonesEquivalent,
  buildWhatsAppHref,
  normalizePhoneForComparison,
} from '../utils/phone';
import {
  calculateAgeYears,
  evaluateIdentityCardValidity,
  formatDateAO,
  formatDateTimeAO,
  generateManualNumber,
  getAngolaCurrentYear,
  getNowAngolaTimeString,
  getNowISOString,
  getTodayISODate,
  parseAngolaDateTime,
} from '../utils/date';
import { formatKz } from '../utils/currency';
import { isMemberNumberUnique, findPotentialDuplicateMember } from './storageService';
import { sanitizeMemberIntegrity } from './memberIntegrityService';
import {
  getMemberTeamLabel,
  isInstitutionalAccountRecord,
  isPendingMemberAccountConfirmation,
  reconcileUsersAndMembers,
  syncMemberChangesToUsers,
} from './accountSyncService';
import { hasExportEnrollmentReconfListsPermission } from './permissionService';
import {
  calculateMemberQuotaSummary,
  DEFAULT_QUOTA_FEE_ID,
  resolveDefaultInflowAccount,
  resolveFeeTargetAccountDetail,
  resolveQuotaConfig,
  summarizeQuotaAgreement,
} from './quotaService';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface MemberRegistrationFormData {
  manualNumber: string;
  fullName: string;
  birthDate: string;
  gender: 'M' | 'F';
  identityCardNumber: string;
  identityCardExpiryDate: string;
  phone: string;
  email: string;
  address: string;
  category: MemberCategory;
  unitOrTeam: string;
  guardianName: string;
  guardianPhone: string;
  emergencyName?: string;
  emergencyRelationship?: string;
  emergencyPhone?: string;
  bloodType: string;
  allergiesOrMedicalNotes: string;
  investitureDate: string;
  professionalCourse: string;
  joinedDate: string;
  documentDeliveryMethod?: EnrollmentDocumentDeliveryMethod | '';
  biDocumentFileName?: string;
  biDocumentBase64?: string;
  biQualityStatus?: AttachmentQualityStatus;
  biQualityNote?: string;
  photoDocumentFileName?: string;
  photoDocumentBase64?: string;
  photoQualityStatus?: AttachmentQualityStatus;
  photoQualityNote?: string;
  enrollmentFeePaymentMode?: 'pagar_agora' | 'numerario_presencial' | 'pagar_depois';
  enrollmentFeeDefinitionId?: string;
  enrollmentFeeTitle?: string;
  enrollmentFeeAmountInCents?: number;
  enrollmentFeePaymentMethod?: PaymentMethod;
  enrollmentFeeReferenceCode?: string;
  enrollmentFeePaymentDate?: string;
  enrollmentFeeAccountId?: string;
  enrollmentFeeAccountName?: string;
  enrollmentFeeAttachmentFileName?: string;
  enrollmentFeeAttachmentBase64?: string;
  enrollmentFeeAttachmentQualityStatus?: AttachmentQualityStatus;
  enrollmentFeeAttachmentQualityNote?: string;
  enrollmentFeeNotes?: string;
  enrollmentFeeLinkedProofId?: string;
  includeOverdueQuotasInPayment?: boolean;
  overdueQuotasAmountInCents?: number;
  overdueQuotasPeriodsCount?: number;
  overdueQuotasFeeDefinitionId?: string;
  overdueQuotasFeeTitle?: string;
  overdueQuotasPeriodLabel?: string;
  acceptedCommitment?: boolean;
  commitmentType?: 'adolescente' | 'adulto';
}

export const PERSONAL_COMMITMENT_TEXTS = {
  adolescente: {
    type: 'adolescente' as const,
    heading: 'COMPROMISSO PESSOAL · Para Adolescentes (Menores de 18 anos)',
    shortLabel: 'Para Adolescentes (Menor de 18 anos)',
    text: 'Estou feliz em participar do clube dos Embaixadores, e assumo o compromisso de participar das reuniões, actividades, saídas e outras actividades que forem realizadas. Em tudo o que fizer vou demonstrar alegria, e partilhar a mensgem do Advento a todo o mundo em minha geração.',
  },
  adulto: {
    type: 'adulto' as const,
    heading: 'COMPROMISSO PESSOAL · Para Adultos (Maiores ou iguais a 18 anos)',
    shortLabel: 'Para Adultos (Maior de 18 anos)',
    text: 'Estou feliz em participar do clube dos Embaixadores, e assumo o compromisso de participar das reuniões, actividades, saídas e outras actividades que forem realizadas. Em tudo o que fizer vou demonstrar alegria, e partilhar a mensgem do Advento a todo o mundo em minha geração. Como adulto, eu entendo que o Clube de Embaixadores é um programa que inclui muitas oportunidades para o serviço do Mestre, aventura, recreação e crescimento pessoal. Estou disposto(a) a participar do clube fazendo a minha contribuição física, mental e espiritual disponibilizando os meus recursos financeiros, tempo, intelectual e físicos, e participar activamente das actividades e reuniões. Assumo a responsabilidade por incidentes ou acidentes que possam ocorrer durante as actividades.',
  },
};

export function resolveMemberCommitmentType(
  birthDate?: string,
  explicitType?: 'adolescente' | 'adulto'
): 'adolescente' | 'adulto' {
  if (explicitType === 'adolescente' || explicitType === 'adulto') {
    return explicitType;
  }
  const age = calculateAgeYears(birthDate || '');
  if (age !== null && age >= 18) {
    return 'adulto';
  }
  return 'adolescente';
}

export function resolveMemberCommitmentDetails(
  birthDate?: string,
  explicitType?: 'adolescente' | 'adulto'
) {
  const type = resolveMemberCommitmentType(birthDate, explicitType);
  return PERSONAL_COMMITMENT_TEXTS[type];
}

export const ENROLLMENT_PAYMENT_METHOD_OPTIONS: Array<{ value: PaymentMethod; label: string }> = [
  { value: 'transferencia_bancaria', label: 'Transferência Bancária' },
  { value: 'deposito_bancario', label: 'Depósito' },
  { value: 'multicaixa_express', label: 'Multicaixa Express' },
];

export function normalizeEnrollmentPaymentMethod(method?: string): PaymentMethod {
  if (method === 'transferencia_bancaria' || method === 'transferencia') {
    return 'transferencia_bancaria';
  }
  if (method === 'deposito_bancario' || method === 'deposito') {
    return 'deposito_bancario';
  }
  if (method === 'multicaixa_express' || method === 'multicaixa') {
    return 'multicaixa_express';
  }
  return 'transferencia_bancaria';
}

export function isAllowedEnrollmentPaymentMethod(method?: string): boolean {
  return (
    method === 'transferencia_bancaria' ||
    method === 'transferencia' ||
    method === 'deposito_bancario' ||
    method === 'deposito' ||
    method === 'multicaixa_express' ||
    method === 'multicaixa'
  );
}

export interface EnrollmentValidationOptions {
  enrollmentConfig?: EnrollmentScheduleConfig;
  requireEnrollmentFeeCheck?: boolean;
  skipGuardianCheck?: boolean;
  skipCommitmentCheck?: boolean;
  skipBiExpiryCheck?: boolean;
  skipMedicalCheck?: boolean;
}

export function generateNextMemberId(members: Member[]): string {
  let maxSeq = 0;
  for (const m of members) {
    const match = String(m.id || '').match(/^CDA-MEM-(\d+)$/);
    if (match) {
      const seq = parseInt(match[1], 10);
      if (seq > maxSeq) maxSeq = seq;
    }
  }
  const nextSeq = Math.max(maxSeq + 1, members.length + 1);
  return `CDA-MEM-${nextSeq.toString().padStart(3, '0')}`;
}

export function generateNextEnrollmentProtocol(
  year: number,
  existingRequests: MemberEnrollmentRequest[]
): string {
  const pattern = new RegExp(`^INS-${year}-(\\d+)$`);
  let maxSeq = 0;
  for (const req of existingRequests) {
    const match = String(req.protocolNumber || req.id || '').match(pattern);
    if (match) {
      const seq = parseInt(match[1], 10);
      if (seq > maxSeq) maxSeq = seq;
    }
  }
  return `INS-${year}-${(maxSeq + 1).toString().padStart(4, '0')}`;
}

/**
 * Valida todos os campos obrigatórios do formulário de inscrição e registo de membro.
 * Regra institucional:
 * - Cada membro é responsável por si próprio; nenhum campo de Encarregado é exigido (nem para menores).
 * - Todos os campos visíveis obrigatórios devem ser preenchidos, EXCEPTO "Grupo Sanguíneo" (bloodType), "Curso Profissional / Área Académica" (professionalCourse) e Contactos de Emergência opcionais.
 * - Em modo "self_enrollment" (inscrição no clube), os campos "Nº de Matrícula" (preenchimento automático final), "Equipa" e "Data Pretendida de Admissão" não são preenchidos pelo candidato.
 * - Em modo "secretary" (registo de membro) com categoria "aspirante", "Data de Admissão" não aparece e fica isenta.
 * - Para categorias "embaixador" e "lider", "Data Oficial de Investidura" é obrigatória.
 */
export function validateRegistrationFields(
  data: MemberRegistrationFormData,
  mode: 'secretary' | 'self_enrollment' = 'self_enrollment',
  options?: EnrollmentValidationOptions
): { valid: boolean; error?: string; resolvedManualNumber?: string } {
  const cleanName = (data.fullName || '').trim();
  const cleanBI = (data.identityCardNumber || '').trim().toUpperCase();
  const cleanBiExpiry = (data.identityCardExpiryDate || '').trim();
  const cleanBirth = (data.birthDate || '').trim();
  const cleanPhone = (data.phone || '').trim();
  const cleanEmail = (data.email || '').trim().toLowerCase();
  const cleanAddress = (data.address || '').trim();
  const cleanUnit = (data.unitOrTeam || '').trim();
  const cleanJoined = (data.joinedDate || '').trim();
  const cleanInvestiture = (data.investitureDate || '').trim();
  const cleanMedical = (data.allergiesOrMedicalNotes || '').trim();

  const manualNum =
    (data.manualNumber || '').trim() || generateManualNumber(cleanBI, cleanBirth);

  if (mode === 'secretary' && !manualNum) {
    return { valid: false, error: 'O Número de Matrícula é obrigatório (ex: EBX-0410105).' };
  }
  if (!manualNum) {
    return { valid: false, error: 'O Número de Matrícula é obrigatório (ex: EBX-0410105).' };
  }
  if (cleanName.length < 3) {
    return { valid: false, error: 'O Nome Completo é obrigatório (mínimo 3 caracteres).' };
  }
  if (!cleanBirth) {
    return { valid: false, error: 'A Data de Nascimento é obrigatória.' };
  }
  if (data.gender !== 'M' && data.gender !== 'F') {
    return { valid: false, error: 'O Sexo é obrigatório.' };
  }
  if (!cleanBI) {
    return { valid: false, error: 'O Número do B.I. (Angola) é obrigatório.' };
  }
  if (!cleanBiExpiry && !options?.skipBiExpiryCheck) {
    return { valid: false, error: 'A Data de Validade do B.I. é obrigatória.' };
  }
  if (!cleanPhone) {
    return { valid: false, error: 'O Telefone Principal é obrigatório.' };
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { valid: false, error: 'Informe um endereço de E-mail válido.' };
  }
  if (!cleanAddress) {
    return { valid: false, error: 'O Município / Bairro é obrigatório.' };
  }
  if (!data.category) {
    return { valid: false, error: 'A Categoria do membro é obrigatória.' };
  }
  if (mode === 'secretary' && !cleanUnit) {
    return { valid: false, error: 'A Equipa é obrigatória no registo pela Secretaria.' };
  }

  if (mode === 'secretary' && data.category !== 'aspirante' && !cleanJoined) {
    return {
      valid: false,
      error: 'A Data de Admissão é obrigatória.',
    };
  }

  if (!data.acceptedCommitment && !options?.skipCommitmentCheck) {
    return {
      valid: false,
      error: 'É obrigatório ler e aceitar o Termo de Compromisso Pessoal (Adolescente ou Adulto) para prosseguir.',
    };
  }

  if ((data.category === 'embaixador' || data.category === 'lider') && !cleanInvestiture) {
    return {
      valid: false,
      error: `A Data Oficial de Investidura é obrigatória para a categoria ${data.category === 'lider' ? 'Líder' : 'Embaixador'}.`,
    };
  }

  if (!cleanMedical && !options?.skipMedicalCheck) {
    return {
      valid: false,
      error: 'O campo de Alergias ou Cuidados Médicos é obrigatório (caso não possua, indique "Nenhuma").',
    };
  }

  if (mode === 'self_enrollment') {
    if (data.documentDeliveryMethod !== 'anexar_digital' && data.documentDeliveryMethod !== 'presencial') {
      return {
        valid: false,
        error: 'Indique se vai anexar os documentos (B.I. e Fotografia) ou entregá-los de forma presencial.',
      };
    }

    if (data.documentDeliveryMethod === 'anexar_digital') {
      const hasBiDoc = Boolean((data.biDocumentBase64 || '').trim() && (data.biDocumentFileName || '').trim());
      const hasPhotoDoc = Boolean((data.photoDocumentBase64 || '').trim() && (data.photoDocumentFileName || '').trim());
      if (!hasBiDoc && !hasPhotoDoc) {
        return {
          valid: false,
          error: 'Anexe o seu PDF, imagem ou outro documento contendo o B.I. e a Fotografia.',
        };
      }
      if (!hasBiDoc) {
        return {
          valid: false,
          error: 'Anexe o ficheiro do Bilhete de Identidade (ou um PDF/documento único contendo o B.I. e a Fotografia).',
        };
      }
      if (data.biQualityStatus === 'rejeitado') {
        return {
          valid: false,
          error:
            data.biQualityNote ||
            'O ficheiro do B.I. foi reprovado na validação prévia de qualidade. Substitua por um ficheiro legível.',
        };
      }
      if (hasPhotoDoc && data.photoQualityStatus === 'rejeitado') {
        return {
          valid: false,
          error:
            data.photoQualityNote ||
            'A fotografia anexada foi reprovada na validação prévia de qualidade. Substitua por uma foto mais nítida.',
        };
      }
    }

    const feeCfg = options?.enrollmentConfig;
    const hasOverdueQuotasSettlement = Boolean(
      data.includeOverdueQuotasInPayment && Math.round(data.overdueQuotasAmountInCents || 0) > 0
    );
    const quotaSettlementAmount = hasOverdueQuotasSettlement
      ? Math.round(data.overdueQuotasAmountInCents || 0)
      : 0;
    const isBaseFeeActive = Boolean(
      feeCfg?.enrollmentFeeEnabled && options?.requireEnrollmentFeeCheck !== false
    );

    if (isBaseFeeActive && feeCfg) {
      const paymentMode =
        data.enrollmentFeePaymentMode ||
        (feeCfg.enrollmentFeeRequired || hasOverdueQuotasSettlement ? 'pagar_agora' : undefined);

      if (
        (feeCfg.enrollmentFeeRequired || hasOverdueQuotasSettlement) &&
        paymentMode !== 'pagar_agora' &&
        paymentMode !== 'numerario_presencial'
      ) {
        return {
          valid: false,
          error: hasOverdueQuotasSettlement
            ? 'Para liquidar as quotas em atraso em conjunto na reconfirmação, selecione pagar agora com comprovativo ou entregar em numerário na Tesouraria.'
            : 'Neste período, a Taxa de Inscrição é obrigatória: escolha pagar agora com comprovativo ou marque que vai entregar em numerário na Tesouraria.',
        };
      }

      if (
        !feeCfg.enrollmentFeeRequired &&
        !hasOverdueQuotasSettlement &&
        paymentMode !== 'pagar_agora' &&
        paymentMode !== 'numerario_presencial' &&
        paymentMode !== 'pagar_depois'
      ) {
        return {
          valid: false,
          error:
            'Indique se deseja pagar a Taxa de Inscrição agora (com envio de comprovativo) ou regularizar depois junto da Tesouraria.',
        };
      }

      const baseAmount =
        typeof data.enrollmentFeeAmountInCents === 'number' && data.enrollmentFeeAmountInCents > 0
          ? data.enrollmentFeeAmountInCents
          : feeCfg.enrollmentFeeAmountInCents || 0;
      const totalAmount = baseAmount + quotaSettlementAmount;

      if (paymentMode === 'numerario_presencial') {
        if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
          return {
            valid: false,
            error: 'Informe um valor válido superior a 0 Kz para o pagamento.',
          };
        }
      }

      if (paymentMode === 'pagar_agora') {
        if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
          return {
            valid: false,
            error: 'Informe um valor válido superior a 0 Kz para o pagamento.',
          };
        }
        if (!data.enrollmentFeePaymentMethod || !isAllowedEnrollmentPaymentMethod(data.enrollmentFeePaymentMethod)) {
          return {
            valid: false,
            error: 'Selecione um método de pagamento válido (Transferência Bancária, Depósito ou Multicaixa Express).',
          };
        }

        if (!(data.enrollmentFeePaymentDate || '').trim()) {
          return {
            valid: false,
            error: 'Informe a data em que efetuou o pagamento.',
          };
        }
        const hasProofAttachment = Boolean(
          (data.enrollmentFeeAttachmentBase64 || '').trim() &&
            (data.enrollmentFeeAttachmentFileName || '').trim()
        );
        if (!hasProofAttachment) {
          return {
            valid: false,
            error: hasOverdueQuotasSettlement
              ? 'Anexe o comprovativo único do pagamento conjunto para validação pela Tesouraria.'
              : 'Anexe o comprovativo de pagamento da Taxa de Inscrição para validação pela Tesouraria.',
          };
        }
        if (data.enrollmentFeeAttachmentQualityStatus === 'rejeitado') {
          return {
            valid: false,
            error:
              data.enrollmentFeeAttachmentQualityNote ||
              'O comprovativo anexado foi reprovado na verificação de qualidade. Substitua por um ficheiro legível.',
          };
        }
      }
    } else if (hasOverdueQuotasSettlement) {
      const paymentMode = data.enrollmentFeePaymentMode || 'pagar_agora';
      if (paymentMode !== 'pagar_agora' && paymentMode !== 'numerario_presencial') {
        return {
          valid: false,
          error:
            'Para liquidar as quotas em atraso na reconfirmação, selecione pagar agora com comprovativo ou entrega em numerário na Tesouraria.',
        };
      }
      if (paymentMode === 'pagar_agora') {
        if (!data.enrollmentFeePaymentMethod || !isAllowedEnrollmentPaymentMethod(data.enrollmentFeePaymentMethod)) {
          return {
            valid: false,
            error: 'Selecione um método de pagamento válido (Transferência Bancária, Depósito ou Multicaixa Express).',
          };
        }
        if (!(data.enrollmentFeePaymentDate || '').trim()) {
          return {
            valid: false,
            error: 'Informe a data em que efetuou o pagamento das quotas.',
          };
        }
        const hasProofAttachment = Boolean(
          (data.enrollmentFeeAttachmentBase64 || '').trim() &&
            (data.enrollmentFeeAttachmentFileName || '').trim()
        );
        if (!hasProofAttachment) {
          return {
            valid: false,
            error: 'Anexe o comprovativo de pagamento das quotas em atraso para validação pela Tesouraria.',
          };
        }
        if (data.enrollmentFeeAttachmentQualityStatus === 'rejeitado') {
          return {
            valid: false,
            error:
              data.enrollmentFeeAttachmentQualityNote ||
              'O comprovativo anexado foi reprovado na verificação de qualidade. Substitua por um ficheiro legível.',
          };
        }
      }
    }
  }

  return { valid: true, resolvedManualNumber: manualNum };
}

export function normalizeIdentityCardNumber(bi?: string): string {
  return String(bi || '').replace(/[\s.-]+/g, '').trim().toUpperCase();
}

/**
 * Compara o nº de Bilhete de Identidade usado na inscrição com todos os nºs de B.I.
 * dos membros já registados e dos já inscritos (pendentes, em análise ou validados/aprovados).
 */
export function findDuplicateEnrollmentByBI(
  identityCardNumber: string,
  existingMembers: Member[],
  existingRequests: MemberEnrollmentRequest[]
):
  | { duplicate: false }
  | { duplicate: true; source: 'member'; member: Member; error: string }
  | { duplicate: true; source: 'request'; request: MemberEnrollmentRequest; error: string } {
  const cleanBI = normalizeIdentityCardNumber(identityCardNumber);
  if (!cleanBI) {
    return { duplicate: false };
  }

  // 1. Comparar com todos os membros já registados no cadastro
  const existingMemberWithBI = existingMembers.find(
    (m) => normalizeIdentityCardNumber(m.identityCardNumber) === cleanBI
  );
  if (existingMemberWithBI) {
    return {
      duplicate: true,
      source: 'member',
      member: existingMemberWithBI,
      error: `Inscrição não aceite: O nº de Bilhete de Identidade "${identityCardNumber.trim().toUpperCase()}" já pertence a um membro registado (${existingMemberWithBI.fullName} · Matrícula: ${existingMemberWithBI.manualNumber}). Inscrições duplicadas com o mesmo B.I. não são permitidas.`,
    };
  }

  // 2. Comparar com todos os inscritos / solicitações submetidas ou validadas (exclui recusadas e fichas já eliminadas)
  const existingRequestWithBI = existingRequests.find(
    (r) =>
      !r.memberDeletedAt &&
      (r.status === 'pendente' ||
        r.status === 'em_analise' ||
        r.status === 'aguardando_tesouraria' ||
        r.status === 'aguardando_diretor' ||
        r.status === 'aprovado') &&
      normalizeIdentityCardNumber(r.identityCardNumber) === cleanBI
  );
  if (existingRequestWithBI) {
    const statusDesc =
      existingRequestWithBI.status === 'aprovado'
        ? 'já inscrito e validado no clube'
        : existingRequestWithBI.status === 'aguardando_tesouraria'
        ? 'aprovado pela Secretaria e a aguardar validação da Tesouraria'
        : existingRequestWithBI.status === 'aguardando_diretor'
        ? 'a aguardar decisão definitiva do Diretor'
        : existingRequestWithBI.status === 'em_analise'
        ? 'com inscrição em análise pela Secretaria'
        : 'com solicitação de inscrição pendente';
    return {
      duplicate: true,
      source: 'request',
      request: existingRequestWithBI,
      error: `Inscrição não aceite: O nº de Bilhete de Identidade "${identityCardNumber.trim().toUpperCase()}" já consta ${statusDesc} (Protocolo: ${existingRequestWithBI.protocolNumber} · ${existingRequestWithBI.fullName}). Inscrições duplas com o mesmo B.I. não são permitidas.`,
    };
  }

  return { duplicate: false };
}

export function validateEnrollmentSubmission(
  data: MemberRegistrationFormData,
  existingMembers: Member[],
  existingRequests: MemberEnrollmentRequest[],
  options?: EnrollmentValidationOptions
): { valid: boolean; error?: string; resolvedManualNumber?: string } {
  const fieldsCheck = validateRegistrationFields(data, 'self_enrollment', options);
  if (!fieldsCheck.valid || !fieldsCheck.resolvedManualNumber) {
    return fieldsCheck;
  }

  const manualNum = fieldsCheck.resolvedManualNumber;
  const cleanName = data.fullName.trim();
  const cleanBI = normalizeIdentityCardNumber(data.identityCardNumber);
  const cleanBirth = data.birthDate.trim();
  const cleanPhone = data.phone.trim();
  const cleanEmail = data.email.trim().toLowerCase();

  // Comparação prioritária de B.I. contra todos os membros registados e inscritos
  const biCheck = findDuplicateEnrollmentByBI(data.identityCardNumber, existingMembers, existingRequests);
  if (biCheck.duplicate) {
    return {
      valid: false,
      error: biCheck.error,
    };
  }

  if (!isMemberNumberUnique(manualNum, existingMembers)) {
    return {
      valid: false,
      error: `O número de matrícula "${manualNum}" já pertence a um membro registado no clube.`,
    };
  }

  const dupMember = findPotentialDuplicateMember(
    cleanBI,
    cleanName,
    cleanBirth,
    existingMembers,
    cleanEmail || undefined,
    cleanPhone
  );
  if (dupMember) {
    return {
      valid: false,
      error: `Já existe um membro registado com estes dados (${dupMember.fullName} · Nº ${dupMember.manualNumber}). Caso precise de atualização, contacte a Secretaria.`,
    };
  }

  const enrolledOrPendingRequests = existingRequests.filter(
    (r) =>
      !r.memberDeletedAt &&
      (r.status === 'pendente' ||
        r.status === 'em_analise' ||
        r.status === 'aguardando_tesouraria' ||
        r.status === 'aguardando_diretor' ||
        r.status === 'aprovado')
  );
  const dupRequest = enrolledOrPendingRequests.find((r) => {
    const rBI = normalizeIdentityCardNumber(r.identityCardNumber);
    const rName = String(r.fullName || '').trim().toLowerCase();
    const rManual = String(r.manualNumber || '').trim().toLowerCase();
    const rEmail = String(r.email || '').trim().toLowerCase();

    if (rBI && rBI === cleanBI) return true;
    if (rManual && rManual === manualNum.toLowerCase()) return true;
    if (rName === cleanName.toLowerCase() && r.birthDate === cleanBirth) return true;
    if (cleanEmail && rEmail && rEmail === cleanEmail) return true;
    if (arePhonesEquivalent(cleanPhone, r.phone)) return true;
    return false;
  });

  if (dupRequest) {
    const faseTexto =
      dupRequest.status === 'aprovado'
        ? 'já validada no clube'
        : dupRequest.status === 'aguardando_tesouraria'
        ? 'aprovada pela Secretaria e a aguardar validação da Tesouraria'
        : dupRequest.status === 'aguardando_diretor'
        ? 'a aguardar decisão definitiva do Diretor'
        : dupRequest.status === 'em_analise'
        ? 'em análise pela Secretaria'
        : 'pendente de visualização';
    return {
      valid: false,
      error: `Já existe uma inscrição ${faseTexto} para estes dados (Protocolo: ${dupRequest.protocolNumber}). Inscrições duplicadas não são aceites.`,
    };
  }

  return { valid: true, resolvedManualNumber: manualNum };
}

export function isEnrollmentInProgressStatus(status?: EnrollmentStatus): boolean {
  return (
    status === 'pendente' ||
    status === 'em_analise' ||
    status === 'aguardando_tesouraria' ||
    status === 'aguardando_diretor'
  );
}

export function findLinkedEnrollmentPaymentProof(
  req: Pick<MemberEnrollmentRequest, 'protocolNumber' | 'enrollmentFeeReported'>,
  paymentProofs: PaymentProofReport[]
): PaymentProofReport | undefined {
  const linkedProofId = req.enrollmentFeeReported?.linkedProofId;
  const proto = String(req.protocolNumber || '').trim();
  return (
    (linkedProofId ? paymentProofs.find((p) => p.id === linkedProofId) : undefined) ||
    paymentProofs.find(
      (p) =>
        p.enrollmentProtocol === proto ||
        p.memberId === proto ||
        p.memberId === `INS-${proto}`
    )
  );
}

export function getEnrollmentPhaseInfo(status: MemberEnrollmentRequest['status']): {
  phaseNumber: 1 | 2 | 3;
  label: string;
  shortLabel: string;
  description: string;
} {
  switch (status) {
    case 'pendente':
      return {
        phaseNumber: 1,
        label: 'Pendente',
        shortLabel: 'Pendente',
        description: 'Inscrição submetida, aguardando a visualização da Secretaria.',
      };
    case 'em_analise':
      return {
        phaseNumber: 2,
        label: 'Em análise',
        shortLabel: 'Em análise',
        description: 'A inscrição está a ser analisada pela Secretaria para decidir se é válida ou não.',
      };
    case 'aguardando_tesouraria':
      return {
        phaseNumber: 2,
        label: 'Aguardando Tesouraria',
        shortLabel: 'Aguard. Tesouraria',
        description:
          'Ficha aprovada pela Secretaria. Como a taxa de inscrição é obrigatória, aguarda a validação do comprovativo pela Tesouraria.',
      };
    case 'aguardando_diretor':
      return {
        phaseNumber: 2,
        label: 'Aguardando Decisão do Diretor',
        shortLabel: 'Decisão Diretor',
        description:
          'O comprovativo de pagamento da taxa foi recusado pela Tesouraria. A inscrição aguarda decisão definitiva do Diretor do Clube.',
      };
    case 'aprovado':
      return {
        phaseNumber: 3,
        label: 'Inscrição validada',
        shortLabel: 'Inscrição validada',
        description: 'Inscrição validada oficialmente. O candidato já consta como membro ativo do clube.',
      };
    case 'rejeitado':
      return {
        phaseNumber: 3,
        label: 'Inscrição Recusada',
        shortLabel: 'Inscrição Recusada',
        description: 'Inscrição recusada após análise. Consulte abaixo o motivo e o responsável pela decisão.',
      };
  }
}

export function startEnrollmentReview(
  req: MemberEnrollmentRequest,
  reviewer: Pick<UserAccount, 'id' | 'name' | 'role'>
): MemberEnrollmentRequest {
  if (req.status !== 'pendente') return req;
  return {
    ...req,
    status: 'em_analise',
    underReviewStartedByUserId: reviewer.id,
    underReviewStartedByName: reviewer.name,
    underReviewStartedByRole: reviewer.role as RoleType,
    underReviewStartedAt: getNowISOString(),
  };
}

export const ENROLLMENT_DOC_ITEM_LABELS: Record<EnrollmentRequestedDocItem, string> = {
  bi: 'Bilhete de Identidade (B.I.)',
  foto: 'Fotografia tipo passe',
  outros: 'Outro documento solicitado',
};

export const ENROLLMENT_DOC_REQUEST_MODE_LABELS: Record<EnrollmentDocumentRequestMode, string> = {
  digital: 'Anexar Digitalmente no Sistema',
  presencial: 'Entrega Presencial na Secretaria',
  ambos: 'Digital no Sistema ou Presencial na Secretaria',
};

export function formatRequestedDocumentsSummary(items?: EnrollmentRequestedDocItem[]): string {
  if (!Array.isArray(items) || items.length === 0) return 'Documentos da inscrição';
  return items.map((item) => ENROLLMENT_DOC_ITEM_LABELS[item] || item).join(', ');
}

export function applyEnrollmentDocumentRequest(
  req: MemberEnrollmentRequest,
  params: {
    requestedDocuments: EnrollmentRequestedDocItem[];
    mode: EnrollmentDocumentRequestMode;
    note?: string;
  },
  reviewer: Pick<UserAccount, 'id' | 'name' | 'role'>
): { success: boolean; request?: MemberEnrollmentRequest; error?: string } {
  if (req.status !== 'pendente' && req.status !== 'em_analise') {
    return {
      success: false,
      error: 'Apenas inscrições pendentes ou em análise podem receber pedidos de entrega de documentos.',
    };
  }

  const validItems: EnrollmentRequestedDocItem[] = ['bi', 'foto', 'outros'];
  const uniqueDocs = Array.from(
    new Set((params.requestedDocuments || []).filter((item): item is EnrollmentRequestedDocItem => validItems.includes(item)))
  );
  if (uniqueDocs.length === 0) {
    return {
      success: false,
      error: 'Selecione pelo menos um documento para solicitar ao candidato.',
    };
  }

  const mode: EnrollmentDocumentRequestMode =
    params.mode === 'digital' || params.mode === 'presencial' || params.mode === 'ambos'
      ? params.mode
      : 'ambos';
  const cleanNote = (params.note || '').trim();

  if (uniqueDocs.includes('outros') && cleanNote.length < 3) {
    return {
      success: false,
      error: 'Quando selecionar "Outro documento", especifique nas instruções qual documento o candidato deve entregar.',
    };
  }

  const now = getNowISOString();
  const updated: MemberEnrollmentRequest = {
    ...req,
    status: req.status === 'pendente' ? 'em_analise' : req.status,
    underReviewStartedByUserId: req.underReviewStartedByUserId || reviewer.id,
    underReviewStartedByName: req.underReviewStartedByName || reviewer.name,
    underReviewStartedByRole: req.underReviewStartedByRole || (reviewer.role as RoleType),
    underReviewStartedAt: req.underReviewStartedAt || now,
    documentRequestStatus: 'solicitado',
    documentRequestMode: mode,
    requestedDocuments: uniqueDocs,
    documentRequestNote: cleanNote || undefined,
    documentRequestedAt: now,
    documentRequestedByUserId: reviewer.id,
    documentRequestedByName: reviewer.name,
    documentRequestedByRole: reviewer.role as RoleType,
    documentDeliveredAt: undefined,
  };

  return { success: true, request: updated };
}

export function applyCandidateDocumentDelivery(
  req: MemberEnrollmentRequest,
  submission: {
    biDocumentFileName?: string;
    biDocumentBase64?: string;
    biQualityStatus?: AttachmentQualityStatus;
    biQualityNote?: string;
    photoDocumentFileName?: string;
    photoDocumentBase64?: string;
    photoQualityStatus?: AttachmentQualityStatus;
    photoQualityNote?: string;
    extraRequestedDocumentTitle?: string;
    extraRequestedDocumentFileName?: string;
    extraRequestedDocumentBase64?: string;
  }
): { success: boolean; request?: MemberEnrollmentRequest; error?: string } {
  if (req.status !== 'pendente' && req.status !== 'em_analise') {
    return {
      success: false,
      error: 'Esta inscrição já foi encerrada e não aceita novos envios de documentos.',
    };
  }

  if (req.documentRequestStatus !== 'solicitado' && req.documentRequestStatus !== 'enviado_digital') {
    return {
      success: false,
      error: 'Não existe uma solicitação ativa de entrega de documentos para esta inscrição.',
    };
  }

  if (req.documentRequestMode === 'presencial') {
    return {
      success: false,
      error: 'A Secretaria solicitou a entrega presencial destes documentos na sede do clube.',
    };
  }

  const requested = req.requestedDocuments && req.requestedDocuments.length > 0
    ? req.requestedDocuments
    : (['bi', 'foto'] as EnrollmentRequestedDocItem[]);

  const cleanBiBase64 = (submission.biDocumentBase64 || '').trim();
  const cleanBiName = (submission.biDocumentFileName || '').trim();
  const cleanPhotoBase64 = (submission.photoDocumentBase64 || '').trim();
  const cleanPhotoName = (submission.photoDocumentFileName || '').trim();
  const cleanExtraBase64 = (submission.extraRequestedDocumentBase64 || '').trim();
  const cleanExtraName = (submission.extraRequestedDocumentFileName || '').trim();
  const cleanExtraTitle = (submission.extraRequestedDocumentTitle || '').trim();

  if (requested.includes('bi') && (!cleanBiBase64 || !cleanBiName)) {
    return {
      success: false,
      error: 'Anexe o ficheiro do Bilhete de Identidade (B.I.) solicitado pela Secretaria.',
    };
  }

  if (requested.includes('foto') && (!cleanPhotoBase64 || !cleanPhotoName)) {
    return {
      success: false,
      error: 'Anexe a Fotografia tipo passe solicitada pela Secretaria.',
    };
  }

  if (requested.includes('outros') && (!cleanExtraBase64 || !cleanExtraName)) {
    return {
      success: false,
      error: 'Anexe o documento adicional solicitado pela Secretaria.',
    };
  }

  const now = getNowISOString();
  const updated: MemberEnrollmentRequest = {
    ...req,
    documentDeliveryMethod: 'anexar_digital',
    documentRequestStatus: 'enviado_digital',
    documentDeliveredAt: now,
    biDocumentBase64: cleanBiBase64 || req.biDocumentBase64,
    biDocumentFileName: cleanBiName || req.biDocumentFileName,
    biQualityStatus: cleanBiBase64
      ? submission.biQualityStatus || req.biQualityStatus
      : req.biQualityStatus,
    biQualityNote: cleanBiBase64
      ? (submission.biQualityNote || '').trim() || req.biQualityNote
      : req.biQualityNote,
    photoDocumentBase64: cleanPhotoBase64 || req.photoDocumentBase64,
    photoDocumentFileName: cleanPhotoName || req.photoDocumentFileName,
    photoQualityStatus: cleanPhotoBase64
      ? submission.photoQualityStatus || req.photoQualityStatus
      : req.photoQualityStatus,
    photoQualityNote: cleanPhotoBase64
      ? (submission.photoQualityNote || '').trim() || req.photoQualityNote
      : req.photoQualityNote,
    extraRequestedDocumentBase64: cleanExtraBase64 || req.extraRequestedDocumentBase64,
    extraRequestedDocumentFileName: cleanExtraName || req.extraRequestedDocumentFileName,
    extraRequestedDocumentTitle:
      cleanExtraTitle ||
      req.extraRequestedDocumentTitle ||
      (cleanExtraBase64 ? req.documentRequestNote || 'Documento Adicional' : undefined),
  };

  return { success: true, request: updated };
}

export function confirmEnrollmentDocumentsDelivered(
  req: MemberEnrollmentRequest,
  reviewer: Pick<UserAccount, 'id' | 'name' | 'role'>
): { success: boolean; request?: MemberEnrollmentRequest; error?: string } {
  if (req.status !== 'pendente' && req.status !== 'em_analise') {
    return {
      success: false,
      error: 'Apenas inscrições pendentes ou em análise podem confirmar a receção de documentos.',
    };
  }
  if (!req.documentRequestStatus) {
    return {
      success: false,
      error: 'Não há solicitação de documentos ativa nesta inscrição.',
    };
  }

  const now = getNowISOString();
  return {
    success: true,
    request: {
      ...req,
      status: req.status === 'pendente' ? 'em_analise' : req.status,
      underReviewStartedByUserId: req.underReviewStartedByUserId || reviewer.id,
      underReviewStartedByName: req.underReviewStartedByName || reviewer.name,
      underReviewStartedByRole: req.underReviewStartedByRole || (reviewer.role as RoleType),
      underReviewStartedAt: req.underReviewStartedAt || now,
      documentRequestStatus: 'entregue',
      documentDeliveredAt: req.documentDeliveredAt || now,
    },
  };
}

export function cancelEnrollmentDocumentRequest(
  req: MemberEnrollmentRequest
): { success: boolean; request?: MemberEnrollmentRequest; error?: string } {
  if (req.status !== 'pendente' && req.status !== 'em_analise') {
    return {
      success: false,
      error: 'Apenas inscrições pendentes ou em análise podem cancelar uma solicitação de documentos.',
    };
  }
  if (!req.documentRequestStatus) {
    return {
      success: false,
      error: 'Não existe solicitação de entrega de documentos para cancelar.',
    };
  }

  return {
    success: true,
    request: {
      ...req,
      documentRequestStatus: undefined,
      documentRequestMode: undefined,
      requestedDocuments: undefined,
      documentRequestNote: undefined,
      documentRequestedAt: undefined,
      documentRequestedByUserId: undefined,
      documentRequestedByName: undefined,
      documentRequestedByRole: undefined,
      documentDeliveredAt: undefined,
    },
  };
}

function buildEnrollmentFeeReportFromData(
  data: MemberRegistrationFormData,
  fallbackFee?: EnrollmentFeeReport
): EnrollmentFeeReport | undefined {
  if (
    data.enrollmentFeePaymentMode !== 'pagar_agora' &&
    data.enrollmentFeePaymentMode !== 'numerario_presencial'
  ) {
    return undefined;
  }
  const amount =
    typeof data.enrollmentFeeAmountInCents === 'number' && data.enrollmentFeeAmountInCents > 0
      ? Math.round(data.enrollmentFeeAmountInCents)
      : fallbackFee?.amountInCents || 0;

  if (data.enrollmentFeePaymentMode === 'numerario_presencial') {
    if (amount <= 0) {
      return undefined;
    }
    return {
      feeDefinitionId:
        (data.enrollmentFeeDefinitionId || '').trim() ||
        fallbackFee?.feeDefinitionId ||
        'FEE-INSCRICAO',
      feeTitle:
        (data.enrollmentFeeTitle || '').trim() || fallbackFee?.feeTitle || 'Taxa de Inscrição',
      amountInCents: amount,
      paymentMethod: 'numerario',
      referenceCode: 'NUMERARIO-PRESENCIAL',
      paymentDate:
        (data.enrollmentFeePaymentDate || '').trim() ||
        fallbackFee?.paymentDate ||
        getTodayISODate(),
      accountId: (data.enrollmentFeeAccountId || '').trim() || fallbackFee?.accountId,
      accountName: (data.enrollmentFeeAccountName || '').trim() || fallbackFee?.accountName,
      notes:
        (data.enrollmentFeeNotes || '').trim() ||
        'Entrega presencial em numerário declarada no ato da inscrição — aguarda verificação e confirmação de recebimento pelo Tesoureiro.',
      linkedProofId: (data.enrollmentFeeLinkedProofId || '').trim() || undefined,
    };
  }

  const attachmentBase64 =
    (data.enrollmentFeeAttachmentBase64 || '').trim() || fallbackFee?.attachmentBase64;
  const attachmentFileName =
    (data.enrollmentFeeAttachmentFileName || '').trim() || fallbackFee?.attachmentFileName;

  if (amount <= 0 && !attachmentBase64) {
    return undefined;
  }

  return {
    feeDefinitionId:
      (data.enrollmentFeeDefinitionId || '').trim() ||
      fallbackFee?.feeDefinitionId ||
      'FEE-INSCRICAO',
    feeTitle:
      (data.enrollmentFeeTitle || '').trim() || fallbackFee?.feeTitle || 'Taxa de Inscrição',
    amountInCents: amount,
    paymentMethod: normalizeEnrollmentPaymentMethod(data.enrollmentFeePaymentMethod || fallbackFee?.paymentMethod),
    referenceCode: fallbackFee?.referenceCode || 'N/A',
    paymentDate:
      (data.enrollmentFeePaymentDate || '').trim() ||
      fallbackFee?.paymentDate ||
      getTodayISODate(),
    accountId: (data.enrollmentFeeAccountId || '').trim() || fallbackFee?.accountId,
    accountName: (data.enrollmentFeeAccountName || '').trim() || fallbackFee?.accountName,
    attachmentFileName,
    attachmentBase64,
    attachmentQualityStatus:
      data.enrollmentFeeAttachmentQualityStatus || fallbackFee?.attachmentQualityStatus,
    attachmentQualityNote:
      (data.enrollmentFeeAttachmentQualityNote || '').trim() ||
      fallbackFee?.attachmentQualityNote,
    notes: (data.enrollmentFeeNotes || '').trim() || fallbackFee?.notes,
    linkedProofId:
      (data.enrollmentFeeLinkedProofId || '').trim() || fallbackFee?.linkedProofId,
  };
}

export function buildEnrollmentRequest(
  data: MemberRegistrationFormData,
  resolvedManualNumber: string,
  currentYear: number,
  existingRequests: MemberEnrollmentRequest[],
  submittedByUserId?: string
): MemberEnrollmentRequest {
  const protocol = generateNextEnrollmentProtocol(currentYear, existingRequests);
  const now = getNowISOString();
  const cleanName = data.fullName.trim();
  const cleanPhone = data.phone.trim();
  const feeReport = buildEnrollmentFeeReportFromData(data);

  return {
    id: protocol,
    protocolNumber: protocol,
    manualNumber: resolvedManualNumber,
    fullName: cleanName,
    birthDate: data.birthDate,
    gender: data.gender,
    identityCardNumber: normalizeIdentityCardNumber(data.identityCardNumber),
    identityCardExpiryDate: (data.identityCardExpiryDate || '').trim() || undefined,
    phone: cleanPhone,
    email: data.email.trim(),
    address: data.address.trim(),
    category: data.category,
    // Na inscrição direta no clube, candidatos não escolhem equipa (definida na autorização pela Secretaria)
    unitOrTeam: undefined,
    emergencyContact: {
      name: (data.emergencyName || '').trim() || cleanName,
      relationship: (data.emergencyRelationship || '').trim() || 'Contacto Próprio',
      phone: (data.emergencyPhone || '').trim() || cleanPhone,
      phoneVerified: false,
    },
    bloodType: (data.bloodType || '').trim() || undefined,
    allergiesOrMedicalNotes: data.allergiesOrMedicalNotes.trim(),
    investitureDate:
      data.category === 'embaixador' || data.category === 'lider'
        ? (data.investitureDate || '').trim() || undefined
        : undefined,
    professionalCourse: (data.professionalCourse || '').trim() || undefined,
    acceptedCommitment: Boolean(data.acceptedCommitment),
    commitmentType: resolveMemberCommitmentType(data.birthDate, data.commitmentType),
    commitmentAcceptedAt: now,
    joinedDate: undefined,
    documentDeliveryMethod:
      data.documentDeliveryMethod === 'anexar_digital' ? 'anexar_digital' : 'presencial',
    biDocumentFileName:
      data.documentDeliveryMethod === 'anexar_digital'
        ? (data.biDocumentFileName || '').trim() || undefined
        : undefined,
    biDocumentBase64:
      data.documentDeliveryMethod === 'anexar_digital'
        ? (data.biDocumentBase64 || '').trim() || undefined
        : undefined,
    biQualityStatus:
      data.documentDeliveryMethod === 'anexar_digital' ? data.biQualityStatus : undefined,
    biQualityNote:
      data.documentDeliveryMethod === 'anexar_digital'
        ? (data.biQualityNote || '').trim() || undefined
        : undefined,
    photoDocumentFileName:
      data.documentDeliveryMethod === 'anexar_digital'
        ? (data.photoDocumentFileName || '').trim() || undefined
        : undefined,
    photoDocumentBase64:
      data.documentDeliveryMethod === 'anexar_digital'
        ? (data.photoDocumentBase64 || '').trim() || undefined
        : undefined,
    photoQualityStatus:
      data.documentDeliveryMethod === 'anexar_digital' ? data.photoQualityStatus : undefined,
    photoQualityNote:
      data.documentDeliveryMethod === 'anexar_digital'
        ? (data.photoQualityNote || '').trim() || undefined
        : undefined,
    enrollmentFeePaymentMode: data.enrollmentFeePaymentMode,
    enrollmentFeeReported: feeReport,
    status: 'pendente',
    submittedAt: now,
    submittedByUserId,
  };
}

export function resolveMemberDocumentationStatus(
  member?: Pick<Member, 'documentationStatus'>
): MemberDocumentationStatus {
  return member?.documentationStatus === 'falta_documento' ? 'falta_documento' : 'regularizado';
}

export function buildApprovedMemberFromEnrollment(
  req: MemberEnrollmentRequest,
  existingMembers: Member[],
  currentYear: number,
  overrides?: {
    manualNumber?: string;
    category?: MemberCategory;
    unitOrTeam?: string;
    documentationStatus?: MemberDocumentationStatus;
    missingDocumentsNote?: string;
    updatedByName?: string;
    updatedByRole?: RoleType;
  }
): { success: boolean; member?: Member; error?: string } {
  const finalManualNumber = (overrides?.manualNumber ?? req.manualNumber).trim();
  const finalCategory = overrides?.category ?? req.category;
  const finalUnit =
    overrides?.unitOrTeam !== undefined ? overrides.unitOrTeam.trim() || undefined : req.unitOrTeam;

  if (!finalManualNumber) {
    return { success: false, error: 'O Número de Matrícula do membro é obrigatório.' };
  }

  if (!isMemberNumberUnique(finalManualNumber, existingMembers)) {
    return {
      success: false,
      error: `O número de matrícula "${finalManualNumber}" já existe no cadastro de membros.`,
    };
  }

  const dup = findPotentialDuplicateMember(
    req.identityCardNumber,
    req.fullName,
    req.birthDate,
    existingMembers,
    req.email,
    req.phone
  );
  if (dup) {
    return {
      success: false,
      error: `Detetado membro já existente com os mesmos dados (${dup.fullName} · ID: ${dup.id}).`,
    };
  }

  const now = getNowISOString();
  const newId = generateNextMemberId(existingMembers);

  const hasPendingRequestedDocs = req.documentRequestStatus === 'solicitado';
  const hasCompletedRequestedDocs =
    req.documentRequestStatus === 'enviado_digital' || req.documentRequestStatus === 'entregue';

  const defaultDocStatus: MemberDocumentationStatus =
    overrides?.documentationStatus ??
    (hasPendingRequestedDocs
      ? 'falta_documento'
      : !hasCompletedRequestedDocs && req.documentDeliveryMethod === 'presencial'
      ? 'falta_documento'
      : 'regularizado');
  const resolvedMissingNote =
    defaultDocStatus === 'falta_documento'
      ? (overrides?.missingDocumentsNote || '').trim() ||
        (hasPendingRequestedDocs
          ? (req.documentRequestNote || '').trim() ||
            `Entrega pendente: ${formatRequestedDocumentsSummary(req.requestedDocuments)}`
          : 'Entrega presencial de documentos (B.I. e Fotografia) pendente na Secretaria')
      : undefined;

  const extraDocAttachments: MemberAttachedDocument[] =
    req.extraRequestedDocumentBase64 && req.extraRequestedDocumentFileName
      ? [
          {
            id: `DOC-INS-${Date.now()}`,
            title: (
              req.extraRequestedDocumentTitle ||
              req.documentRequestNote ||
              'Documento Adicional da Inscrição'
            )
              .trim()
              .slice(0, 80),
            fileName: req.extraRequestedDocumentFileName,
            base64: req.extraRequestedDocumentBase64,
            uploadedAt: req.documentDeliveredAt || now,
            uploadedByName: req.fullName,
          },
        ]
      : [];

  const rawMember: Member = {
    id: newId,
    manualNumber: finalManualNumber,
    fullName: req.fullName,
    birthDate: req.birthDate,
    gender: req.gender,
    identityCardNumber: req.identityCardNumber,
    identityCardExpiryDate: (req.identityCardExpiryDate || '').trim() || undefined,
    phone: req.phone,
    email: req.email,
    address: req.address,
    category: finalCategory,
    unitOrTeam: finalUnit,
    emergencyContact: req.emergencyContact,
    bloodType: (req.bloodType || '').trim() || undefined,
    allergiesOrMedicalNotes: req.allergiesOrMedicalNotes,
    joinedDate: req.joinedDate || getTodayISODate(),
    annualRenewalYear: currentYear,
    status: 'ativo',
    investitureDate:
      finalCategory === 'embaixador' || finalCategory === 'lider' ? req.investitureDate : undefined,
    professionalCourse: req.professionalCourse,
    photoUrl: req.photoDocumentBase64?.startsWith('data:image/') ? req.photoDocumentBase64 : undefined,
    biDocumentFileName: req.biDocumentFileName,
    biDocumentBase64: req.biDocumentBase64,
    photoDocumentFileName: req.photoDocumentFileName,
    photoDocumentBase64: req.photoDocumentBase64,
    ...(extraDocAttachments.length > 0 ? { attachedDocuments: extraDocAttachments } : {}),
    documentationStatus: defaultDocStatus,
    missingDocumentsNote: resolvedMissingNote,
    documentationUpdatedAt: overrides?.updatedByName ? now : req.reviewedAt || now,
    documentationUpdatedByName: overrides?.updatedByName || req.reviewedByName,
    documentationUpdatedByRole: overrides?.updatedByRole || req.reviewedByRole,
    enrollmentProtocol: req.protocolNumber,
    acceptedCommitment: req.acceptedCommitment,
    commitmentType: req.commitmentType,
    commitmentAcceptedAt: req.commitmentAcceptedAt || now,
    createdAt: now,
    updatedAt: now,
  };

  const { sanitized } = sanitizeMemberIntegrity(rawMember);
  return { success: true, member: sanitized };
}

/**
 * Elimina definitivamente as fichas/solicitações de inscrição associadas a um membro eliminado,
 * garantindo que não permaneçam no histórico de inscrições nem impeçam uma nova inscrição ou registo futuro.
 */
export function removeEnrollmentRequestsForDeletedMember(
  enrollmentRequests: MemberEnrollmentRequest[] | undefined,
  deletedMember: Pick<
    Member,
    'id' | 'manualNumber' | 'identityCardNumber' | 'enrollmentProtocol' | 'email' | 'fullName' | 'birthDate'
  >
): {
  updatedEnrollmentRequests: MemberEnrollmentRequest[];
  removedRequests: MemberEnrollmentRequest[];
} {
  if (!Array.isArray(enrollmentRequests) || enrollmentRequests.length === 0) {
    return { updatedEnrollmentRequests: [], removedRequests: [] };
  }

  const cleanDeletedId = String(deletedMember.id || '').trim();
  const cleanDeletedProtocol = String(deletedMember.enrollmentProtocol || '').trim();
  const cleanDeletedBI = normalizeIdentityCardNumber(deletedMember.identityCardNumber);
  const cleanDeletedManual = String(deletedMember.manualNumber || '').trim().toLowerCase();
  const cleanDeletedEmail = String(deletedMember.email || '').trim().toLowerCase();
  const cleanDeletedName = String(deletedMember.fullName || '').trim().toLowerCase();
  const cleanDeletedBirth = String(deletedMember.birthDate || '').trim();

  const updatedEnrollmentRequests: MemberEnrollmentRequest[] = [];
  const removedRequests: MemberEnrollmentRequest[] = [];

  for (const req of enrollmentRequests) {
    if (!req) continue;

    const matchesCreatedId = Boolean(cleanDeletedId && req.createdMemberId === cleanDeletedId);
    const matchesProtocol = Boolean(cleanDeletedProtocol && req.protocolNumber === cleanDeletedProtocol);
    const matchesBI = Boolean(
      cleanDeletedBI && normalizeIdentityCardNumber(req.identityCardNumber) === cleanDeletedBI
    );
    const matchesManual = Boolean(
      cleanDeletedManual && String(req.manualNumber || '').trim().toLowerCase() === cleanDeletedManual
    );
    const matchesEmail = Boolean(
      cleanDeletedEmail && String(req.email || '').trim().toLowerCase() === cleanDeletedEmail
    );
    const matchesNameAndBirth = Boolean(
      cleanDeletedName &&
        cleanDeletedBirth &&
        String(req.fullName || '').trim().toLowerCase() === cleanDeletedName &&
        String(req.birthDate || '').trim() === cleanDeletedBirth
    );

    if (
      matchesCreatedId ||
      matchesProtocol ||
      matchesBI ||
      matchesManual ||
      matchesEmail ||
      matchesNameAndBirth
    ) {
      removedRequests.push(req);
    } else {
      updatedEnrollmentRequests.push(req);
    }
  }

  return { updatedEnrollmentRequests, removedRequests };
}

/**
 * Assinala nas solicitações de inscrição associadas que a respetiva ficha de membro
 * foi definitivamente eliminada, impedindo que futuras reconciliações na nuvem a recriem.
 */
export function markDeletedMemberInEnrollments(
  enrollmentRequests: MemberEnrollmentRequest[] | undefined,
  deletedMember: Pick<Member, 'id' | 'manualNumber' | 'identityCardNumber' | 'enrollmentProtocol'>,
  actor: Pick<UserAccount, 'id' | 'name'>,
  deletedAt: string = getNowISOString()
): MemberEnrollmentRequest[] {
  if (!Array.isArray(enrollmentRequests) || enrollmentRequests.length === 0) {
    return [];
  }

  const cleanDeletedId = String(deletedMember.id || '').trim();
  const cleanDeletedProtocol = String(deletedMember.enrollmentProtocol || '').trim();
  const cleanDeletedBI = normalizeIdentityCardNumber(deletedMember.identityCardNumber);
  const cleanDeletedManual = String(deletedMember.manualNumber || '').trim().toLowerCase();

  return enrollmentRequests.map((req) => {
    if (!req) return req;
    const matchesCreatedId = Boolean(cleanDeletedId && req.createdMemberId === cleanDeletedId);
    const matchesProtocol = Boolean(cleanDeletedProtocol && req.protocolNumber === cleanDeletedProtocol);
    const matchesApprovedIdentity =
      req.status === 'aprovado' &&
      !req.memberDeletedAt &&
      ((Boolean(cleanDeletedBI) && normalizeIdentityCardNumber(req.identityCardNumber) === cleanDeletedBI) ||
        (Boolean(cleanDeletedManual) && String(req.manualNumber || '').trim().toLowerCase() === cleanDeletedManual));

    if (!matchesCreatedId && !matchesProtocol && !matchesApprovedIdentity) {
      return req;
    }

    return {
      ...req,
      memberDeletedAt: deletedAt,
      memberDeletedByUserId: actor.id,
      memberDeletedByName: actor.name,
    };
  });
}

/**
 * Reconcilia automaticamente todas as inscrições já validadas/aceites ("aprovado")
 * garantindo que estejam registadas na Secretaria ("Fichas de Membros") sem duplicação
 * e NUNCA ressuscitando fichas que já foram eliminadas (diretamente ou por autorização).
 */
export function reconcileApprovedEnrollmentsWithMembers(
  members: Member[],
  enrollmentRequests: MemberEnrollmentRequest[],
  currentYear: number,
  deletionRequests: DeletionRequest[] = [],
  auditLogs: AuditLogEntry[] = []
): {
  members: Member[];
  enrollmentRequests: MemberEnrollmentRequest[];
  autoRegisteredCount: number;
  hasChanges: boolean;
} {
  if (!Array.isArray(enrollmentRequests) || enrollmentRequests.length === 0) {
    return {
      members,
      enrollmentRequests: [],
      autoRegisteredCount: 0,
      hasChanges: false,
    };
  }

  const executedDeletions = (deletionRequests || []).filter(
    (d) => d.status === 'executado' && d.operationType === 'eliminacao'
  );

  const deletionAuditEntries = (auditLogs || []).filter(
    (a) => a && (a.action === 'ELIMINACAO_MEMBRO' || a.action === 'ELIMINACAO_MEMBRO_EXECUTADA')
  );

  let nextMembers = [...members];
  let autoRegisteredCount = 0;
  let hasChanges = false;

  const nextRequests = enrollmentRequests.map((req) => {
    if (!req || req.status !== 'aprovado') return req;

    // Nunca ressuscita uma inscrição cuja ficha de membro já foi assinalada como eliminada
    if (req.memberDeletedAt) {
      return req;
    }

    const reqRefTime = String(req.reviewedAt || req.submittedAt || '');
    const cleanReqBI = normalizeIdentityCardNumber(req.identityCardNumber);
    const cleanReqManual = String(req.manualNumber || '').trim().toLowerCase();

    const matchedMember = nextMembers.find(
      (m) =>
        (req.createdMemberId && m.id === req.createdMemberId) ||
        (cleanReqBI && normalizeIdentityCardNumber(m.identityCardNumber) === cleanReqBI) ||
        (cleanReqManual && String(m.manualNumber || '').trim().toLowerCase() === cleanReqManual)
    );

    if (matchedMember) {
      if (req.createdMemberId !== matchedMember.id) {
        hasChanges = true;
        return { ...req, createdMemberId: matchedMember.id };
      }
      return req;
    }

    // Se a inscrição já tinha criado previamente uma ficha (createdMemberId preenchido)
    // e essa ficha deixou de existir em `members`, significa que o membro foi eliminado — nunca recriar.
    if (req.createdMemberId && req.createdMemberId.trim()) {
      return req;
    }

    // Verifica pedidos formais de eliminação executados após esta aprovação
    const deletedInDeletionRequests = executedDeletions.some((d) => {
      const delTime = String(d.executedAt || d.decidedAt || d.requestedAt || '');
      if (reqRefTime && delTime && delTime < reqRefTime) {
        return false;
      }
      const delManual = String(d.targetMemberManualNumber || '').trim().toLowerCase();
      return Boolean(cleanReqManual && delManual && delManual === cleanReqManual);
    });
    if (deletedInDeletionRequests) {
      return req;
    }

    // Salvaguarda adicional para dados legados: verifica auditoria de eliminação posterior à aprovação
    const reqNameLower = String(req.fullName || '').trim().toLowerCase();
    const deletedInAuditAfterApproval = deletionAuditEntries.some((entry) => {
      if (reqRefTime && entry.timestamp && entry.timestamp < reqRefTime) {
        return false;
      }
      const entityNameLower = String(entry.entityName || '').trim().toLowerCase();
      return Boolean(reqNameLower && entityNameLower && entityNameLower === reqNameLower);
    });
    if (deletedInAuditAfterApproval) {
      return req;
    }

    let candidateManual = (req.manualNumber || '').trim() || generateManualNumber(req.identityCardNumber, req.birthDate);
    if (!isMemberNumberUnique(candidateManual, nextMembers)) {
      let suffix = 2;
      while (!isMemberNumberUnique(`${candidateManual}-${suffix}`, nextMembers)) {
        suffix++;
      }
      candidateManual = `${candidateManual}-${suffix}`;
    }

    const built = buildApprovedMemberFromEnrollment(req, nextMembers, currentYear, {
      manualNumber: candidateManual,
    });
    if (built.success && built.member) {
      nextMembers = [built.member, ...nextMembers];
      autoRegisteredCount++;
      hasChanges = true;
      return {
        ...req,
        createdMemberId: built.member.id,
        manualNumber: built.member.manualNumber,
      };
    }

    return req;
  });

  return {
    members: nextMembers,
    enrollmentRequests: nextRequests,
    autoRegisteredCount,
    hasChanges,
  };
}

export function markEnrollmentReviewed(
  req: MemberEnrollmentRequest,
  status: 'aprovado' | 'rejeitado',
  reviewer: Pick<UserAccount, 'id' | 'name' | 'role'>,
  options?: {
    reason?: string;
    createdMemberId?: string;
    manualNumber?: string;
    category?: MemberCategory;
    unitOrTeam?: string;
  }
): MemberEnrollmentRequest {
  return {
    ...req,
    manualNumber: options?.manualNumber ?? req.manualNumber,
    category: options?.category ?? req.category,
    unitOrTeam: options?.unitOrTeam !== undefined ? options.unitOrTeam || undefined : req.unitOrTeam,
    status,
    underReviewStartedByUserId: req.underReviewStartedByUserId || reviewer.id,
    underReviewStartedByName: req.underReviewStartedByName || reviewer.name,
    underReviewStartedByRole: req.underReviewStartedByRole || (reviewer.role as RoleType),
    underReviewStartedAt: req.underReviewStartedAt || getNowISOString(),
    reviewedByUserId: reviewer.id,
    reviewedByName: reviewer.name,
    reviewedByRole: reviewer.role as RoleType,
    reviewedAt: getNowISOString(),
    decisionReason: options?.reason?.trim() || undefined,
    createdMemberId: options?.createdMemberId,
  };
}

export function lookupEnrollmentStatusByIdentity(
  requests: MemberEnrollmentRequest[],
  identityCardOrManualNumber: string,
  birthDate: string
): MemberEnrollmentRequest | undefined {
  const rawIdentifier = String(identityCardOrManualNumber || '').trim();
  const cleanBI = normalizeIdentityCardNumber(rawIdentifier);
  const cleanUpper = rawIdentifier.toUpperCase();
  const cleanBirth = (birthDate || '').trim();
  if ((!cleanBI && !cleanUpper) || !cleanBirth) return undefined;

  const matches = requests.filter((r) => {
    if (!r || String(r.birthDate || '').trim() !== cleanBirth) return false;
    const rBI = normalizeIdentityCardNumber(r.identityCardNumber);
    const rManual = String(r.manualNumber || '').trim().toUpperCase();
    const rProtocol = String(r.protocolNumber || '').trim().toUpperCase();
    return (
      (Boolean(cleanBI) && rBI === cleanBI) ||
      (Boolean(cleanUpper) && (rManual === cleanUpper || rProtocol === cleanUpper))
    );
  });
  if (matches.length === 0) return undefined;

  return [...matches].sort((a, b) =>
    String(b.submittedAt || '').localeCompare(String(a.submittedAt || ''))
  )[0];
}

export interface UnifiedEnrollmentLookupResult {
  kind: 'registered_member' | 'enrollment_request';
  member?: Member;
  request?: MemberEnrollmentRequest;
  documentationStatus?: MemberDocumentationStatus;
  missingDocumentsNote?: string;
}

/**
 * Consulta unificada do Estado de Inscrição e Situação Documental:
 * - Para membros já registados (inscrição validada automaticamente ou registo direto da Secretaria),
 *   mostra o estado oficial de registo e se está Regularizado ou em Falta de Documento.
 * - Para candidatos com inscrição em curso ou recusada, mostra as 3 fases da solicitação.
 */
export function lookupMemberOrEnrollmentStatus(
  members: Member[],
  requests: MemberEnrollmentRequest[],
  identityCardOrManualNumber: string,
  birthDate: string
): UnifiedEnrollmentLookupResult | undefined {
  const rawIdentifier = String(identityCardOrManualNumber || '').trim();
  const cleanBI = normalizeIdentityCardNumber(rawIdentifier);
  const cleanManual = rawIdentifier.toUpperCase();
  const cleanBirth = (birthDate || '').trim();
  if (!cleanBI || !cleanBirth) return undefined;

  const matchedRequest = lookupEnrollmentStatusByIdentity(requests || [], rawIdentifier, cleanBirth);

  const matchedMember = (members || []).find((m) => {
    if (!m) return false;
    const sameBirth = String(m.birthDate || '').trim() === cleanBirth;
    if (!sameBirth) return false;
    const mBI = normalizeIdentityCardNumber(m.identityCardNumber);
    const mManual = String(m.manualNumber || '').trim().toUpperCase();
    return (mBI && mBI === cleanBI) || (mManual && mManual === cleanManual);
  });

  if (matchedMember) {
    return {
      kind: 'registered_member',
      member: matchedMember,
      request: matchedRequest,
      documentationStatus: resolveMemberDocumentationStatus(matchedMember),
      missingDocumentsNote: matchedMember.missingDocumentsNote,
    };
  }

  if (matchedRequest) {
    return {
      kind: 'enrollment_request',
      request: matchedRequest,
    };
  }

  return undefined;
}

export function getLocalTodayDateString(now: Date = new Date()): string {
  return getTodayISODate(now);
}

export function getLocalCurrentTimeString(now: Date = new Date()): string {
  return getNowAngolaTimeString(now);
}

export function parseEnrollmentLocalDateTime(
  dateStr?: string,
  timeStr?: string,
  defaultTime: string = '00:00',
  defaultSeconds: number = 0
): Date | null {
  return parseAngolaDateTime(dateStr, timeStr, defaultTime, defaultSeconds);
}

export function formatScheduleDateTimeLabel(
  dateStr?: string,
  timeStr?: string,
  fallbackTime: string = '00:00'
): string {
  const cleanDate = String(dateStr || '').trim();
  if (!cleanDate) return '-';
  const parts = cleanDate.split('-');
  const formattedDate = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : cleanDate;
  const formattedTime = String(timeStr || '').trim() || fallbackTime;
  return `${formattedDate} às ${formattedTime}`;
}

export function validateEnrollmentScheduleInput(
  input: {
    openDate?: string;
    openTime?: string;
    closeDate?: string;
    closeTime?: string;
  },
  now: Date = new Date()
): {
  valid: boolean;
  error?: string;
  normalized?: {
    openDate?: string;
    openTime?: string;
    closeDate?: string;
    closeTime?: string;
  };
} {
  const cleanOpenDate = String(input.openDate || '').trim();
  const cleanOpenTime = String(input.openTime || '').trim();
  const cleanCloseDate = String(input.closeDate || '').trim();
  const cleanCloseTime = String(input.closeTime || '').trim();

  if (cleanOpenTime && !cleanOpenDate) {
    return { valid: false, error: 'Indique a data de abertura para o horário de abertura estipulado.' };
  }
  if (cleanCloseTime && !cleanCloseDate) {
    return { valid: false, error: 'Indique a data de encerramento para o horário de encerramento estipulado.' };
  }

  let openAt: Date | null = null;
  let closeAt: Date | null = null;

  if (cleanOpenDate) {
    openAt = parseEnrollmentLocalDateTime(cleanOpenDate, cleanOpenTime || '00:00', '00:00', 0);
    if (!openAt) {
      return { valid: false, error: 'Data ou horário de abertura inválido.' };
    }
  }

  if (cleanCloseDate) {
    closeAt = parseEnrollmentLocalDateTime(
      cleanCloseDate,
      cleanCloseTime || '23:59',
      '23:59',
      cleanCloseTime ? 0 : 59
    );
    if (!closeAt) {
      return { valid: false, error: 'Data ou horário de encerramento inválido.' };
    }
    if (closeAt.getTime() <= now.getTime()) {
      return {
        valid: false,
        error: 'A data e o horário de encerramento estipulados devem ser futuros.',
      };
    }
  }

  if (openAt && closeAt && closeAt.getTime() <= openAt.getTime()) {
    return {
      valid: false,
      error: 'A data e o horário de encerramento devem ser posteriores à abertura.',
    };
  }

  return {
    valid: true,
    normalized: {
      openDate: cleanOpenDate || undefined,
      openTime: cleanOpenDate ? cleanOpenTime || '00:00' : undefined,
      closeDate: cleanCloseDate || undefined,
      closeTime: cleanCloseDate ? cleanCloseTime || '23:59' : undefined,
    },
  };
}

export interface EnrollmentAvailabilityStatus {
  isCurrentlyOpen: boolean;
  isPeriodOpen: boolean;
  isEnrollmentsOpen: boolean;
  status: 'abertas' | 'agendadas' | 'encerradas';
  statusLabel: string;
  reasonLabel: string;
  openLabel?: string;
  closeLabel?: string;
  enableEnrollments: boolean;
  enableReconfirmation: boolean;
  isReconfirmationOpen: boolean;
  periodId?: string;
  finalizedAt?: string;
  finalizationSummary?: EnrollmentScheduleConfig['finalizationSummary'];
}

export function evaluateEnrollmentAvailability(
  config?: EnrollmentScheduleConfig,
  now: Date = new Date()
): EnrollmentAvailabilityStatus {
  if (!config) {
    return {
      isCurrentlyOpen: true,
      isPeriodOpen: true,
      isEnrollmentsOpen: true,
      status: 'abertas',
      statusLabel: 'Inscrições Abertas',
      reasonLabel: 'As inscrições no clube estão atualmente abertas.',
      enableEnrollments: true,
      enableReconfirmation: false,
      isReconfirmationOpen: false,
    };
  }

  const enableReconfirmation = Boolean(config.enableReconfirmation);
  const enableEnrollments =
    config.enableEnrollments !== undefined ? Boolean(config.enableEnrollments) : true;

  const periodLabel =
    enableEnrollments && enableReconfirmation
      ? 'Inscrições e Reconfirmação'
      : enableReconfirmation
      ? 'Reconfirmação de Dados'
      : 'Inscrições';

  const openSubjectLabel =
    enableEnrollments && enableReconfirmation
      ? 'inscrições e reconfirmações'
      : enableReconfirmation
      ? 'reconfirmações de dados'
      : 'inscrições';

  const openLabel = config.openDate
    ? formatScheduleDateTimeLabel(config.openDate, config.openTime, '00:00')
    : undefined;
  const closeLabel = config.closeDate
    ? formatScheduleDateTimeLabel(config.closeDate, config.closeTime, '23:59')
    : undefined;

  if (!config.isOpen || (!enableEnrollments && !enableReconfirmation)) {
    return {
      isCurrentlyOpen: false,
      isPeriodOpen: false,
      isEnrollmentsOpen: false,
      status: 'encerradas',
      statusLabel:
        enableReconfirmation && !enableEnrollments
          ? 'Reconfirmação Encerrada'
          : `${periodLabel} Encerradas`,
      reasonLabel: `As ${openSubjectLabel} foram encerradas pela Direção do Clube.`,
      openLabel,
      closeLabel,
      enableEnrollments,
      enableReconfirmation,
      isReconfirmationOpen: false,
      periodId: config.periodId,
      finalizedAt: config.finalizedAt,
      finalizationSummary: config.finalizationSummary,
    };
  }

  const openAt = config.openDate
    ? parseEnrollmentLocalDateTime(config.openDate, config.openTime, '00:00', 0)
    : null;
  const closeAt = config.closeDate
    ? parseEnrollmentLocalDateTime(
        config.closeDate,
        config.closeTime,
        '23:59',
        config.closeTime ? 0 : 59
      )
    : null;

  if (openAt && now.getTime() < openAt.getTime()) {
    const futureVerb = enableReconfirmation && !enableEnrollments ? 'abrirá' : 'abrirão';
    const closeVerb = enableReconfirmation && !enableEnrollments ? 'encerra' : 'encerram';
    return {
      isCurrentlyOpen: false,
      isPeriodOpen: false,
      isEnrollmentsOpen: false,
      status: 'agendadas',
      statusLabel: 'Abertura Agendada',
      reasonLabel: `${periodLabel} ${futureVerb} em ${openLabel}${closeLabel ? ` e ${closeVerb} em ${closeLabel}` : ''}.`,
      openLabel,
      closeLabel,
      enableEnrollments,
      enableReconfirmation,
      isReconfirmationOpen: false,
      periodId: config.periodId,
      finalizedAt: config.finalizedAt,
      finalizationSummary: config.finalizationSummary,
    };
  }

  if (closeAt && now.getTime() >= closeAt.getTime()) {
    return {
      isCurrentlyOpen: false,
      isPeriodOpen: false,
      isEnrollmentsOpen: false,
      status: 'encerradas',
      statusLabel:
        enableReconfirmation && !enableEnrollments
          ? 'Reconfirmação Encerrada'
          : `${periodLabel} Encerradas`,
      reasonLabel: `O período estipulado de ${openSubjectLabel} encerrou em ${closeLabel}.`,
      openLabel,
      closeLabel,
      enableEnrollments,
      enableReconfirmation,
      isReconfirmationOpen: false,
      periodId: config.periodId,
      finalizedAt: config.finalizedAt,
      finalizationSummary: config.finalizationSummary,
    };
  }

  const openStatusLabel =
    enableEnrollments && enableReconfirmation
      ? 'Inscrições e Reconfirmação Abertas'
      : enableReconfirmation
      ? 'Reconfirmação Aberta'
      : 'Inscrições Abertas';

  const openReasonLabel = closeLabel
    ? enableReconfirmation && !enableEnrollments
      ? `Reconfirmação de dados aberta até ${closeLabel} (novas inscrições encerradas).`
      : `${periodLabel} abertas até ${closeLabel}.`
    : enableReconfirmation && !enableEnrollments
    ? 'Apenas a reconfirmação de dados dos membros está aberta (novas inscrições permanecem encerradas).'
    : `As ${openSubjectLabel} no clube estão atualmente abertas.`;

  return {
    isCurrentlyOpen: enableEnrollments,
    isPeriodOpen: true,
    isEnrollmentsOpen: enableEnrollments,
    status: 'abertas',
    statusLabel: openStatusLabel,
    reasonLabel: openReasonLabel,
    openLabel,
    closeLabel,
    enableEnrollments,
    enableReconfirmation,
    isReconfirmationOpen: enableReconfirmation,
    periodId: config.periodId,
    finalizedAt: config.finalizedAt,
    finalizationSummary: config.finalizationSummary,
  };
}

export interface MemberReconfirmationInput {
  fullName: string;
  birthDate: string;
  gender: 'M' | 'F';
  identityCardNumber: string;
  identityCardExpiryDate: string;
  phone: string;
  email: string;
  address: string;
  guardianName?: string;
  guardianPhone?: string;
  emergencyName?: string;
  emergencyRelationship?: string;
  emergencyPhone?: string;
  bloodType?: string;
  allergiesOrMedicalNotes: string;
  investitureDate?: string;
  professionalCourse?: string;
  biDocumentFileName?: string;
  biDocumentBase64?: string;
  photoDocumentFileName?: string;
  photoDocumentBase64?: string;
  newAttachedDocuments?: Array<{
    title: string;
    fileName: string;
    base64: string;
  }>;
  acceptedCommitment?: boolean;
  commitmentType?: 'adolescente' | 'adulto';
  enrollmentFeePaymentMode?: 'pagar_agora' | 'numerario_presencial' | 'pagar_depois';
  enrollmentFeeDefinitionId?: string;
  enrollmentFeeTitle?: string;
  enrollmentFeeAmountInCents?: number;
  enrollmentFeePaymentMethod?: PaymentMethod;
  enrollmentFeePaymentDate?: string;
  enrollmentFeeAccountId?: string;
  enrollmentFeeAccountName?: string;
  enrollmentFeeAttachmentFileName?: string;
  enrollmentFeeAttachmentBase64?: string;
  enrollmentFeeAttachmentQualityStatus?: AttachmentQualityStatus;
  enrollmentFeeAttachmentQualityNote?: string;
  enrollmentFeeNotes?: string;
  includeOverdueQuotasInPayment?: boolean;
  overdueQuotasAmountInCents?: number;
  overdueQuotasPeriodsCount?: number;
  overdueQuotasFeeDefinitionId?: string;
  overdueQuotasFeeTitle?: string;
  overdueQuotasPeriodLabel?: string;
}

export function isMemberBlockedByReconfirmationFee(
  member?: Pick<
    Member,
    'reconfirmationFeePeriodId' | 'reconfirmationFeeStatus' | 'reconfirmationTreasuryConditionStatus'
  > | null,
  enrollmentConfig?: EnrollmentScheduleConfig
): {
  blocked: boolean;
  status?: Member['reconfirmationFeeStatus'];
  treasuryConditionStatus?: Member['reconfirmationTreasuryConditionStatus'];
} {
  if (!member) {
    return { blocked: false };
  }

  if (
    enrollmentConfig?.requireQuotaRegularizationOnReconfirmation &&
    member.reconfirmationTreasuryConditionStatus === 'aguardando_tesouraria'
  ) {
    return {
      blocked: true,
      status: member.reconfirmationFeeStatus,
      treasuryConditionStatus: 'aguardando_tesouraria',
    };
  }

  if (
    !enrollmentConfig?.enrollmentFeeEnabled ||
    !enrollmentConfig?.enrollmentFeeRequired
  ) {
    return { blocked: false, treasuryConditionStatus: member.reconfirmationTreasuryConditionStatus };
  }

  const activePeriodId = String(enrollmentConfig.periodId || '').trim();
  const memberFeePeriodId = String(member.reconfirmationFeePeriodId || '').trim();
  if (activePeriodId && memberFeePeriodId && memberFeePeriodId !== activePeriodId) {
    return { blocked: false };
  }
  if (activePeriodId && !memberFeePeriodId) {
    return { blocked: false };
  }

  const status = member.reconfirmationFeeStatus;
  if (
    status === 'pendente_tesouraria' ||
    status === 'recusado_tesouraria' ||
    status === 'aguardando_reenvio'
  ) {
    return { blocked: true, status, treasuryConditionStatus: member.reconfirmationTreasuryConditionStatus };
  }

  return { blocked: false, status, treasuryConditionStatus: member.reconfirmationTreasuryConditionStatus };
}

export type TripartiteSemaphoreColor = 'green' | 'amber' | 'red';

export interface TripartitePillarState {
  color: TripartiteSemaphoreColor;
  label: string;
  detail: string;
}

export interface MemberTripartiteSemaphoreResult {
  overallColor: TripartiteSemaphoreColor;
  overallLabel: string;
  secretaria: TripartitePillarState;
  tesouraria: TripartitePillarState;
  membro: TripartitePillarState;
  balanceDueInCents: number;
  creditInCents: number;
  totalExemptionDiscountInCents: number;
  hasActiveExemption: boolean;
  activeAgreement?: QuotaPaymentAgreement;
  proposedAgreement?: QuotaPaymentAgreement;
  hasPendingTreasuryProof: boolean;
  requiresTreasuryConditioning: boolean;
  canProceedWithoutExtraPayment: boolean;
  isAwaitingTreasuryValidation: boolean;
}

export function evaluateMemberTripartiteSemaphore(params: {
  member: Member;
  settings?: Partial<ClubSettings>;
  fees?: FeeDefinition[];
  receipts?: PaymentReceipt[];
  quotaWaivers?: QuotaDebtWaiver[];
  quotaExemptions?: MemberQuotaExemption[];
  quotaAgreements?: QuotaPaymentAgreement[];
  paymentProofs?: PaymentProofReport[];
  reconfirmationRequests?: MemberReconfirmationReviewRequest[];
  todayISO?: string;
}): MemberTripartiteSemaphoreResult {
  const {
    member,
    settings,
    fees = [],
    receipts = [],
    quotaWaivers = [],
    quotaExemptions = [],
    quotaAgreements = [],
    paymentProofs = [],
    reconfirmationRequests = [],
  } = params;
  const todayISO = params.todayISO || getTodayISODate();
  const enrollmentConfig = settings?.enrollmentConfig;
  const activePeriodId = enrollmentConfig?.periodId;

  // Pilar 1: Secretaria & Documentação
  const biEval = evaluateIdentityCardValidity(member.identityCardExpiryDate);
  const pendingReview = reconfirmationRequests.find(
    (r) => r.memberId === member.id && r.status === 'pendente'
  );
  const missingDoc = member.documentationStatus === 'falta_documento';

  let secretaria: TripartitePillarState;
  if (biEval.isExpired || missingDoc) {
    secretaria = {
      color: 'red',
      label: biEval.isExpired ? 'B.I. Expirado' : 'Documento em Falta',
      detail: biEval.isExpired
        ? 'Bilhete de Identidade caducado. Requer renovação antes de validar.'
        : member.missingDocumentsNote || 'Ficha marcada como Falta de Documento na Secretaria.',
    };
  } else if (biEval.isExpiringSoon || pendingReview) {
    secretaria = {
      color: 'amber',
      label: pendingReview ? 'Alteração em Análise' : 'B.I. a Expirar',
      detail: pendingReview
        ? `Pedido ${pendingReview.id} aguarda conferência da Secretaria.`
        : `Validade do B.I. expira em ${biEval.daysRemaining ?? 30} dias.`,
    };
  } else {
    secretaria = {
      color: 'green',
      label: 'Documentação Regular',
      detail: 'Identificação e dossiê documental válidos na Secretaria.',
    };
  }

  // Pilar 2: Tesouraria & Quotas
  const quotaConfig = resolveQuotaConfig(settings, fees);
  const quotaSummary = calculateMemberQuotaSummary(
    member,
    quotaConfig,
    fees,
    receipts,
    todayISO,
    quotaWaivers,
    quotaExemptions
  );

  const memberAgreements = quotaAgreements.filter(
    (ag) => ag && (ag.memberId === member.id || ag.memberManualNumber === member.manualNumber)
  );
  const activeAgreement = memberAgreements.find((ag) => ag.status === 'ativo');
  const proposedAgreement = memberAgreements.find((ag) => ag.status === 'proposto');
  const activeAgSummary = activeAgreement ? summarizeQuotaAgreement(activeAgreement, todayISO) : null;
  const hasPendingTreasuryProof = paymentProofs.some(
    (p) =>
      p &&
      p.status === 'submetido' &&
      (p.memberId === member.id || p.memberId === member.manualNumber)
  );
  const isConditionBlockedFee =
    member.reconfirmationFeeStatus === 'recusado_tesouraria' ||
    member.reconfirmationFeeStatus === 'aguardando_reenvio';

  let tesouraria: TripartitePillarState;
  if (member.reconfirmationTreasuryConditionStatus === 'dispensado_diretor') {
    tesouraria = {
      color: 'green',
      label: 'Dispensado pela Direção',
      detail:
        member.reconfirmationTreasuryConditionReason ||
        'Condicionante financeira dispensada pela Direção.',
    };
  } else if (isConditionBlockedFee) {
    tesouraria = {
      color: 'red',
      label: 'Comprovativo Recusado',
      detail:
        member.reconfirmationFeeRejectionReason ||
        'Pagamento recusado pela Tesouraria. Reenvie ou aguarde decisão da Direção.',
    };
  } else if (member.reconfirmationTreasuryConditionStatus === 'aguardando_tesouraria') {
    tesouraria = {
      color: 'amber',
      label: 'Aguarda Tesouraria',
      detail:
        quotaSummary.balanceDueInCents > 0
          ? `Reconfirmação condicionada à confirmação de ${formatKz(quotaSummary.balanceDueInCents)} ou acordo ativo.`
          : 'Aguarda validação final do comprovativo na Tesouraria.',
    };
  } else if (quotaSummary.balanceDueInCents === 0) {
    if (quotaSummary.activeExemption && quotaSummary.totalExemptionDiscountInCents > 0) {
      tesouraria = {
        color: 'green',
        label: 'Bolsa / Isenção Ativa',
        detail: `Cobertura vigente (${formatKz(quotaSummary.totalExemptionDiscountInCents)} isentos/descontados).`,
      };
    } else if (quotaSummary.creditInCents > 0) {
      tesouraria = {
        color: 'green',
        label: 'Crédito Antecipado',
        detail: `Saldo a favor de ${formatKz(quotaSummary.creditInCents)} na Tesouraria.`,
      };
    } else {
      tesouraria = {
        color: 'green',
        label: 'Quotas Regulares',
        detail: 'Sem dívidas de quotas vencidas na Tesouraria.',
      };
    }
  } else if (activeAgreement && activeAgSummary && !activeAgSummary.isOverdue) {
    tesouraria = {
      color: 'amber',
      label: 'Em Acordo Ativo',
      detail: `Acordo ${activeAgreement.id} em dia (${activeAgSummary.paidCount}/${activeAgSummary.totalCount} parcelas pagas).`,
    };
  } else if (hasPendingTreasuryProof || proposedAgreement) {
    tesouraria = {
      color: 'amber',
      label: proposedAgreement ? 'Acordo Proposto' : 'Comprovativo Enviado',
      detail: proposedAgreement
        ? `Proposta ${proposedAgreement.id} aguarda aprovação do Tesoureiro.`
        : 'Comprovativo submetido aguarda conferência na Tesouraria.',
    };
  } else if (activeAgreement && activeAgSummary?.isOverdue) {
    tesouraria = {
      color: 'red',
      label: 'Acordo com Atraso',
      detail: `${activeAgSummary.overdueCount} parcela(s) vencida(s) (${formatKz(activeAgSummary.overdueAmountInCents)}).`,
    };
  } else {
    tesouraria = {
      color: 'red',
      label: `Em Atraso (${formatKz(quotaSummary.balanceDueInCents)})`,
      detail: `${quotaSummary.remainingPeriods} período(s) em atraso na Tesouraria.`,
    };
  }

  // Pilar 3: Gestão de Membros & Reconfirmação
  const isAlreadyReconfirmed = Boolean(
    activePeriodId && member.lastReconfirmedPeriodId === activePeriodId
  );
  let membro: TripartitePillarState;
  if (member.status === 'transferido' || (member.status === 'arquivado' && !isAutoArchivedForNonReconfirmation(member))) {
    membro = {
      color: 'red',
      label: member.status === 'transferido' ? 'Transferido' : 'Arquivado',
      detail: member.archiveReason || 'Ficha indisponível no estado atual.',
    };
  } else if (isAlreadyReconfirmed && member.status === 'ativo') {
    membro = {
      color: 'green',
      label: 'Ativo e Reconfirmado',
      detail: 'Permanência confirmada no período atual.',
    };
  } else if (member.status === 'ativo') {
    membro = {
      color: enrollmentConfig?.isOpen && enrollmentConfig?.enableReconfirmation ? 'amber' : 'green',
      label:
        enrollmentConfig?.isOpen && enrollmentConfig?.enableReconfirmation
          ? 'Aguarda Reconfirmação'
          : 'Membro Ativo',
      detail:
        enrollmentConfig?.isOpen && enrollmentConfig?.enableReconfirmation
          ? 'Período aberto para confirmação anual de dados.'
          : 'Ficha ativa na Gestão de Membros.',
    };
  } else {
    membro = {
      color: 'amber',
      label: isAutoArchivedForNonReconfirmation(member) ? 'Não Reconfirmado' : 'Inativo',
      detail: 'Pode regularizar permanência caso o período esteja aberto.',
    };
  }

  const isConditionedMode = Boolean(enrollmentConfig?.requireQuotaRegularizationOnReconfirmation);
  const coveredByActiveAgreement = Boolean(
    activeAgreement && activeAgSummary && !activeAgSummary.isOverdue
  );
  const canProceedWithoutExtraPayment =
    !isConditionedMode ||
    quotaSummary.balanceDueInCents === 0 ||
    coveredByActiveAgreement ||
    Boolean(proposedAgreement) ||
    hasPendingTreasuryProof ||
    member.reconfirmationTreasuryConditionStatus === 'dispensado_diretor';

  const requiresTreasuryConditioning = Boolean(
    isConditionedMode &&
      quotaSummary.balanceDueInCents > 0 &&
      !coveredByActiveAgreement &&
      member.reconfirmationTreasuryConditionStatus !== 'dispensado_diretor'
  );

  const isAwaitingTreasuryValidation = Boolean(
    member.reconfirmationTreasuryConditionStatus === 'aguardando_tesouraria' ||
      (isConditionedMode && (hasPendingTreasuryProof || Boolean(proposedAgreement)))
  );

  let overallColor: TripartiteSemaphoreColor = 'green';
  let overallLabel = 'Apto (Semáforo Verde)';

  if (secretaria.color === 'red' || tesouraria.color === 'red' || membro.color === 'red') {
    overallColor =
      requiresTreasuryConditioning && secretaria.color !== 'red' && membro.color !== 'red'
        ? 'red'
        : 'red';
    overallLabel =
      tesouraria.color === 'red' && isConditionedMode
        ? 'Condicionado à Regularização Financeira'
        : 'Com Pendência Bloqueante';
  } else if (secretaria.color === 'amber' || tesouraria.color === 'amber' || membro.color === 'amber') {
    overallColor = 'amber';
    overallLabel =
      member.reconfirmationTreasuryConditionStatus === 'aguardando_tesouraria'
        ? 'Condicionada à Tesouraria'
        : 'Em Verificação / Regularização';
  }

  return {
    overallColor,
    overallLabel,
    secretaria,
    tesouraria,
    membro,
    balanceDueInCents: quotaSummary.balanceDueInCents,
    creditInCents: quotaSummary.creditInCents,
    totalExemptionDiscountInCents: quotaSummary.totalExemptionDiscountInCents,
    hasActiveExemption: Boolean(quotaSummary.activeExemption),
    activeAgreement,
    proposedAgreement,
    hasPendingTreasuryProof,
    requiresTreasuryConditioning,
    canProceedWithoutExtraPayment,
    isAwaitingTreasuryValidation,
  };
}

export function validateReconfirmationFeeInput(params: {
  data: MemberReconfirmationInput;
  member: Member;
  enrollmentConfig?: EnrollmentScheduleConfig;
}): {
  valid: boolean;
  skipFeePayment?: boolean;
  requiresTreasuryValidation: boolean;
  resolvedMode?: 'pagar_agora' | 'numerario_presencial' | 'pagar_depois';
  error?: string;
} {
  const { data, member, enrollmentConfig } = params;
  const periodId = String(enrollmentConfig?.periodId || '').trim();
  const alreadySettledThisPeriod = Boolean(
    (!periodId || member.reconfirmationFeePeriodId === periodId) &&
      (member.reconfirmationFeeStatus === 'confirmado' ||
        member.reconfirmationFeeStatus === 'isento_diretor')
  );
  const feeActiveAndUnpaid = Boolean(
    enrollmentConfig?.enrollmentFeeEnabled && !alreadySettledThisPeriod
  );
  const hasOverdueQuotasSettlement = Boolean(
    data.includeOverdueQuotasInPayment && Math.round(data.overdueQuotasAmountInCents || 0) > 0
  );

  if (!feeActiveAndUnpaid && !hasOverdueQuotasSettlement) {
    return { valid: true, skipFeePayment: true, requiresTreasuryValidation: false };
  }

  const baseFeeAmount = feeActiveAndUnpaid
    ? Math.round(
        data.enrollmentFeeAmountInCents || enrollmentConfig?.enrollmentFeeAmountInCents || 0
      )
    : 0;
  const quotaAmount = hasOverdueQuotasSettlement
    ? Math.round(data.overdueQuotasAmountInCents || 0)
    : 0;
  const totalAmount = baseFeeAmount + quotaAmount;
  const mode = data.enrollmentFeePaymentMode;

  if (feeActiveAndUnpaid && enrollmentConfig?.enrollmentFeeRequired) {
    if (mode !== 'pagar_agora' && mode !== 'numerario_presencial') {
      return {
        valid: false,
        requiresTreasuryValidation: false,
        error:
          'A taxa de inscrição é obrigatória no ato da reconfirmação. Selecione «Pagar agora e anexar comprovativo» ou «Entregar em Numerário na Tesouraria».',
      };
    }
  }

  if (hasOverdueQuotasSettlement && mode === 'pagar_depois') {
    return {
      valid: false,
      requiresTreasuryValidation: false,
      error:
        'Para liquidar as quotas em atraso em conjunto na reconfirmação, selecione «Pagar agora com comprovativo» ou «Entregar em Numerário na Tesouraria».',
    };
  }

  const effectiveMode: 'pagar_agora' | 'numerario_presencial' | 'pagar_depois' =
    mode === 'pagar_agora' || mode === 'numerario_presencial'
      ? mode
      : 'pagar_depois';

  if (effectiveMode === 'pagar_agora') {
    if (totalAmount <= 0) {
      return {
        valid: false,
        requiresTreasuryValidation: false,
        error: 'O montante do pagamento para reconfirmação não está configurado corretamente.',
      };
    }
    const cleanAttachment = String(data.enrollmentFeeAttachmentBase64 || '').trim();
    const cleanFileName = String(data.enrollmentFeeAttachmentFileName || '').trim();
    if (!cleanAttachment || !cleanFileName) {
      return {
        valid: false,
        requiresTreasuryValidation: false,
        error: hasOverdueQuotasSettlement
          ? 'Anexe o comprovativo único do pagamento conjunto para concluir a reconfirmação.'
          : 'Anexe o comprovativo de pagamento da taxa de inscrição para concluir a reconfirmação.',
      };
    }
    return {
      valid: true,
      requiresTreasuryValidation: true,
      resolvedMode: 'pagar_agora',
    };
  }

  if (effectiveMode === 'numerario_presencial') {
    if (totalAmount <= 0) {
      return {
        valid: false,
        requiresTreasuryValidation: false,
        error: 'O montante da entrega em numerário na reconfirmação não está configurado corretamente.',
      };
    }
    return {
      valid: true,
      requiresTreasuryValidation: true,
      resolvedMode: 'numerario_presencial',
    };
  }

  return {
    valid: true,
    requiresTreasuryValidation: false,
    resolvedMode: 'pagar_depois',
  };
}

export function buildReconfirmationFeeProofReport(params: {
  member: Member;
  periodId?: string;
  feeInput: MemberReconfirmationInput;
  enrollmentConfig?: EnrollmentScheduleConfig;
  accounts: TreasuryAccount[];
  fees?: FeeDefinition[];
  settings?: Partial<ClubSettings>;
  nowISO?: string;
  resubmittedFromProofId?: string;
}): PaymentProofReport | null {
  const {
    member,
    periodId,
    feeInput,
    enrollmentConfig,
    accounts,
    fees = [],
    settings,
    nowISO,
    resubmittedFromProofId,
  } = params;
  const mode = feeInput.enrollmentFeePaymentMode;
  const isCashDelivery = mode === 'numerario_presencial';
  if (mode !== 'pagar_agora' && !isCashDelivery) {
    return null;
  }

  const resolvedPeriodId = periodId || enrollmentConfig?.periodId || '';
  const alreadySettledThisPeriod = Boolean(
    (!resolvedPeriodId || member.reconfirmationFeePeriodId === resolvedPeriodId) &&
      (member.reconfirmationFeeStatus === 'confirmado' ||
        member.reconfirmationFeeStatus === 'isento_diretor')
  );
  const includeBaseFee = Boolean(enrollmentConfig?.enrollmentFeeEnabled && !alreadySettledThisPeriod);
  const baseFeeAmountInCents = includeBaseFee
    ? Math.round(
        feeInput.enrollmentFeeAmountInCents || enrollmentConfig?.enrollmentFeeAmountInCents || 0
      )
    : 0;

  const includeQuotas = Boolean(
    feeInput.includeOverdueQuotasInPayment && Math.round(feeInput.overdueQuotasAmountInCents || 0) > 0
  );
  const quotaAmountInCents = includeQuotas
    ? Math.round(feeInput.overdueQuotasAmountInCents || 0)
    : 0;

  const totalAmountInCents = baseFeeAmountInCents + quotaAmountInCents;
  if (totalAmountInCents <= 0) {
    return null;
  }

  const now = nowISO || getNowISOString();
  const proofId = `PRF-REC-${Date.now().toString().slice(-6)}-${Math.random()
    .toString(36)
    .slice(2, 5)
    .toUpperCase()}`;

  const resolvedFeeId =
    feeInput.enrollmentFeeDefinitionId ||
    enrollmentConfig?.enrollmentFeeDefinitionId ||
    'FEE-INSCRICAO';
  const resolvedFeeTitle =
    feeInput.enrollmentFeeTitle ||
    enrollmentConfig?.enrollmentFeeTitle ||
    'Taxa de Inscrição (Reconfirmação)';

  const activeQuotaCfg = resolveQuotaConfig(settings, fees);
  const resolvedQuotaFeeId =
    feeInput.overdueQuotasFeeDefinitionId ||
    activeQuotaCfg.activeQuotaFeeId ||
    DEFAULT_QUOTA_FEE_ID;
  const matchedQuotaFee = fees.find((f) => f.id === resolvedQuotaFeeId);
  const resolvedQuotaTitle =
    feeInput.overdueQuotasFeeTitle ||
    matchedQuotaFee?.title ||
    'Quota Institucional';
  const quotaPeriodsCount = Math.max(1, Math.round(feeInput.overdueQuotasPeriodsCount || 1));
  const quotaPeriodLabel =
    feeInput.overdueQuotasPeriodLabel ||
    `Liquidação Conjunta (${quotaPeriodsCount} ${activeQuotaCfg.frequency === 'mensal' ? 'mês/meses' : 'domingo(s)'})`;

  const primaryRubricId = baseFeeAmountInCents > 0 ? resolvedFeeId : resolvedQuotaFeeId;
  const rubricResolution = resolveFeeTargetAccountDetail({
    feeDefinitionId: primaryRubricId,
    fees,
    accounts,
    settings,
    paymentMethod: isCashDelivery
      ? 'numerario'
      : normalizeEnrollmentPaymentMethod(feeInput.enrollmentFeePaymentMethod),
  });

  const cashAccount = isCashDelivery
    ? accounts.find(
        (a) =>
          a.active &&
          (a.type === 'caixa' || /caixa|numer[aá]rio|dinheiro/i.test(a.name))
      )
    : undefined;

  const preferredAccountId =
    feeInput.enrollmentFeeAccountId || enrollmentConfig?.enrollmentFeeAccountId;
  const selectedAccount =
    (rubricResolution.isLinkedToRubric ? rubricResolution.account : undefined) ||
    cashAccount ||
    (preferredAccountId && accounts.find((a) => a.id === preferredAccountId)) ||
    resolveDefaultInflowAccount(
      accounts,
      settings,
      isCashDelivery ? 'numerario' : undefined
    ) ||
    accounts.find((a) => a.active) ||
    accounts[0];

  const expiresDate = new Date();
  expiresDate.setDate(expiresDate.getDate() + 14);

  const memberTag = (member.manualNumber || member.id).replace(/[^A-Za-z0-9]/g, '').slice(-6);
  const cleanRef = isCashDelivery
    ? `NUM-REC-${memberTag || '001'}`
    : `REC-${memberTag || '001'}`;

  const combinedQuotaSettlement: CombinedQuotaSettlementDetail | undefined = includeQuotas
    ? {
        includeOverdueQuotas: true,
        baseFeeAmountInCents,
        baseFeeDefinitionId: resolvedFeeId,
        baseFeeTitle: resolvedFeeTitle,
        quotaFeeDefinitionId: resolvedQuotaFeeId,
        quotaFeeTitle: resolvedQuotaTitle,
        quotaAmountInCents,
        quotaPeriodsCount,
        quotaPeriodLabel,
      }
    : undefined;

  const combinedFeeTitle = includeQuotas
    ? baseFeeAmountInCents > 0
      ? `${resolvedFeeTitle} + Quotas em Atraso (${quotaPeriodsCount})`
      : `Quotas em Atraso (${quotaPeriodsCount} ${activeQuotaCfg.frequency === 'mensal' ? 'mês(es)' : 'domingo(s)'})`
    : resolvedFeeTitle;

  const defaultNotes = includeQuotas
    ? baseFeeAmountInCents > 0
      ? `${isCashDelivery ? 'Entrega presencial em numerário declarada' : 'Liquidação conjunta submetida'} na reconfirmação (${member.manualNumber || member.id}): Taxa (${(baseFeeAmountInCents / 100).toFixed(2)} Kz) + Quotas em atraso (${quotaPeriodsCount} período(s) · ${(quotaAmountInCents / 100).toFixed(2)} Kz).`
      : `${isCashDelivery ? 'Entrega presencial em numerário declarada' : 'Pagamento de quotas em atraso submetido'} na reconfirmação (${member.manualNumber || member.id}): ${quotaPeriodsCount} período(s).`
    : isCashDelivery
    ? `Entrega presencial em numerário declarada na reconfirmação (${member.manualNumber || member.id}). Aguarda verificação e confirmação de entrega pelo Tesoureiro.`
    : `Taxa submetida no ato da reconfirmação de dados (${member.manualNumber || member.id}).`;

  return {
    id: proofId,
    memberId: member.id,
    memberName: member.fullName,
    feeDefinitionId: primaryRubricId,
    feeTitle: combinedFeeTitle,
    amountInCents: totalAmountInCents,
    paymentMethod: isCashDelivery
      ? 'numerario'
      : normalizeEnrollmentPaymentMethod(feeInput.enrollmentFeePaymentMethod),
    referenceCode: cleanRef,
    paymentDate: feeInput.enrollmentFeePaymentDate || getTodayISODate(),
    attachmentFileName: isCashDelivery
      ? ''
      : feeInput.enrollmentFeeAttachmentFileName || `comprovativo-reconfirmacao-${member.manualNumber || member.id}.png`,
    ...(!isCashDelivery && feeInput.enrollmentFeeAttachmentBase64
      ? { attachmentBase64: feeInput.enrollmentFeeAttachmentBase64 }
      : {}),
    expiresAt: expiresDate.toISOString(),
    accountId: selectedAccount?.id || preferredAccountId || '',
    accountName:
      selectedAccount?.name ||
      feeInput.enrollmentFeeAccountName ||
      enrollmentConfig?.enrollmentFeeAccountName ||
      'Conta Geral',
    isVerifiedByTreasurer: false,
    status: 'submetido',
    isReconfirmationFee: true,
    ...(resolvedPeriodId ? { reconfirmationPeriodId: resolvedPeriodId } : {}),
    ...(combinedQuotaSettlement ? { combinedQuotaSettlement } : {}),
    ...(resubmittedFromProofId ? { resubmittedFromProofId } : {}),
    notes: (feeInput.enrollmentFeeNotes || '').trim() || defaultNotes,
    createdAt: now,
  };
}

export const AUTO_ARCHIVE_NO_RECONFIRMATION_REASON =
  'Não efetuou a reconfirmação obrigatória de dados no período estipulado';

export function isAutoArchivedForNonReconfirmation(
  member?: Pick<Member, 'status' | 'archiveReason'> | null
): boolean {
  if (!member || member.status !== 'arquivado') return false;
  return String(member.archiveReason || '').trim() === AUTO_ARCHIVE_NO_RECONFIRMATION_REASON;
}

export interface MemberReconfirmationPeriodLock {
  isLocked: boolean;
  reason?: 'already_reconfirmed' | 'pending_review';
  message?: string;
  pendingReviewRequest?: MemberReconfirmationReviewRequest;
}

/**
 * Verifica se o membro já realizou a reconfirmação neste período aberto
 * (concluída ou com alteração em análise pela Secretaria).
 * Regra: só é permitida 1 reconfirmação por membro em cada período aberto.
 */
export function evaluateMemberReconfirmationPeriodLock(params: {
  member?: Member | null;
  enrollmentConfig?: EnrollmentScheduleConfig;
  reconfirmationRequests?: MemberReconfirmationReviewRequest[];
}): MemberReconfirmationPeriodLock {
  const { member, enrollmentConfig, reconfirmationRequests = [] } = params;
  if (!member) {
    return { isLocked: false };
  }

  const periodId = enrollmentConfig?.periodId;
  const openedAt = enrollmentConfig?.openedAt;

  const matchesCurrentPeriod = (candidatePeriodId?: string, timestamp?: string): boolean => {
    if (periodId) {
      if (candidatePeriodId) return candidatePeriodId === periodId;
      return Boolean(openedAt && timestamp && timestamp >= openedAt);
    }
    return Boolean(openedAt && timestamp && timestamp >= openedAt);
  };

  const validatedReviewThisPeriod = reconfirmationRequests.find(
    (r) =>
      r.memberId === member.id &&
      r.status === 'validado' &&
      matchesCurrentPeriod(r.periodId, r.reviewedAt || r.submittedAt)
  );

  const alreadyReconfirmed =
    (Boolean(periodId) && member.lastReconfirmedPeriodId === periodId) ||
    (!periodId && Boolean(openedAt && member.lastReconfirmedAt && member.lastReconfirmedAt >= openedAt)) ||
    Boolean(validatedReviewThisPeriod);

  if (alreadyReconfirmed) {
    const completedAtLabel = member.lastReconfirmedAt
      ? ` em ${formatDateTimeAO(member.lastReconfirmedAt)}`
      : '';
    return {
      isLocked: true,
      reason: 'already_reconfirmed',
      message: `Já realizou a sua reconfirmação neste período${completedAtLabel}. Só é permitida uma reconfirmação por período aberto.`,
    };
  }

  const pendingReview = reconfirmationRequests.find(
    (r) =>
      r.memberId === member.id &&
      r.status === 'pendente' &&
      (periodId
        ? !r.periodId || r.periodId === periodId
        : !openedAt || !r.submittedAt || r.submittedAt >= openedAt)
  );

  if (pendingReview) {
    return {
      isLocked: true,
      reason: 'pending_review',
      pendingReviewRequest: pendingReview,
      message: `Já submeteu a sua reconfirmação neste período (${pendingReview.id}), que se encontra em análise na Secretaria. Só é permitida uma reconfirmação por período aberto.`,
    };
  }

  return { isLocked: false };
}

export function findMemberForReconfirmation(
  members: Member[],
  identityCardOrManualNumber: string,
  birthDate: string,
  options?: {
    enrollmentConfig?: EnrollmentScheduleConfig;
    reconfirmationRequests?: MemberReconfirmationReviewRequest[];
  }
):
  | { found: true; member: Member }
  | {
      found: false;
      archived?: boolean;
      alreadyReconfirmed?: boolean;
      lockReason?: 'already_reconfirmed' | 'pending_review';
      error: string;
    } {
  const rawIdentifier = String(identityCardOrManualNumber || '').trim();
  const cleanBI = normalizeIdentityCardNumber(rawIdentifier);
  const cleanManual = rawIdentifier.toUpperCase();
  const cleanBirth = String(birthDate || '').trim();

  if (!cleanBI || !cleanBirth) {
    return {
      found: false,
      error: 'Informe o Número do B.I. (ou Nº de Matrícula) e a Data de Nascimento para localizar o seu registo.',
    };
  }

  const matched = (members || []).find((m) => {
    if (!m) return false;
    if (String(m.birthDate || '').trim() !== cleanBirth) return false;
    const mBI = normalizeIdentityCardNumber(m.identityCardNumber);
    const mManual = String(m.manualNumber || '').trim().toUpperCase();
    return (Boolean(mBI) && mBI === cleanBI) || (Boolean(mManual) && mManual === cleanManual);
  });

  if (!matched) {
    return {
      found: false,
      error: 'Nenhum membro registado foi encontrado com este B.I./Matrícula e Data de Nascimento.',
    };
  }

  if (matched.status === 'arquivado' && !isAutoArchivedForNonReconfirmation(matched)) {
    return {
      found: false,
      archived: true,
      error: 'A sua ficha de membro encontra-se arquivada. Contacte a Secretaria ou a Direção para regularização antes de reconfirmar.',
    };
  }

  if (matched.status === 'transferido') {
    return {
      found: false,
      error: 'A sua ficha encontra-se com estado Transferido e não está elegível para reconfirmação.',
    };
  }

  if (options?.enrollmentConfig || options?.reconfirmationRequests) {
    const lock = evaluateMemberReconfirmationPeriodLock({
      member: matched,
      enrollmentConfig: options.enrollmentConfig,
      reconfirmationRequests: options.reconfirmationRequests,
    });
    if (lock.isLocked) {
      return {
        found: false,
        alreadyReconfirmed: true,
        lockReason: lock.reason,
        error:
          lock.message ||
          'Já realizou a sua reconfirmação neste período. Só é permitida uma reconfirmação por período aberto.',
      };
    }
  }

  return { found: true, member: matched };
}

export interface QuickReconfirmationEligibility {
  canQuickReconfirm: boolean;
  blockType?: 'status_blocked' | 'expired_bi' | 'incomplete_data';
  reason?: string;
  missingFields: string[];
  isBiExpired: boolean;
  isBiExpiringSoon: boolean;
  biExpiryLabel?: string;
}

/**
 * Avalia se o membro pode usar a Reconfirmação em 1 Clique ("Os meus dados continuam iguais").
 * Bloqueia se o B.I. estiver caducado, se o estado da ficha não for elegível ou se houver
 * algum campo obrigatório em falta na ficha atual.
 */
export function evaluateQuickReconfirmationEligibility(
  member: Member,
  referenceDate?: Date
): QuickReconfirmationEligibility {
  const biValidity = evaluateIdentityCardValidity(member.identityCardExpiryDate, referenceDate);
  const isAutoArchived = isAutoArchivedForNonReconfirmation(member);

  if (member.status === 'transferido' || (member.status === 'arquivado' && !isAutoArchived)) {
    return {
      canQuickReconfirm: false,
      blockType: 'status_blocked',
      reason:
        member.status === 'transferido'
          ? 'A ficha encontra-se Transferida e não está elegível para reconfirmação.'
          : 'A ficha encontra-se arquivada manualmente. Contacte a Secretaria para regularização.',
      missingFields: [],
      isBiExpired: biValidity.isExpired,
      isBiExpiringSoon: biValidity.isExpiringSoon,
      biExpiryLabel: biValidity.label,
    };
  }

  const missingFields: string[] = [];
  if (normStr(member.fullName).length < 3) missingFields.push('Nome Completo');
  if (!normStr(member.birthDate)) missingFields.push('Data de Nascimento');
  if (member.gender !== 'M' && member.gender !== 'F') missingFields.push('Sexo');
  if (!normalizeIdentityCardNumber(member.identityCardNumber)) missingFields.push('Número do B.I.');
  if (!normStr(member.identityCardExpiryDate)) missingFields.push('Validade do B.I.');
  if (!normStr(member.phone)) missingFields.push('Telefone Principal');
  const cleanEmail = normStr(member.email).toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    missingFields.push('E-mail válido');
  }
  if (!normStr(member.address)) missingFields.push('Município / Bairro');
  if (!normStr(member.allergiesOrMedicalNotes)) missingFields.push('Alergias / Cuidados Médicos');
  if (
    (member.category === 'embaixador' || member.category === 'lider') &&
    !normStr(member.investitureDate)
  ) {
    missingFields.push('Data Oficial de Investidura');
  }

  if (biValidity.isExpired) {
    return {
      canQuickReconfirm: false,
      blockType: 'expired_bi',
      reason: `O seu Bilhete de Identidade expirou em ${formatDateAO(member.identityCardExpiryDate)}. Clique em «Preciso atualizar algum dado» para atualizar a validade e o documento do B.I. antes de reconfirmar.`,
      missingFields,
      isBiExpired: true,
      isBiExpiringSoon: false,
      biExpiryLabel: biValidity.label,
    };
  }

  if (missingFields.length > 0) {
    return {
      canQuickReconfirm: false,
      blockType: 'incomplete_data',
      reason: `Existem dados obrigatórios em falta ou incompletos na sua ficha (${missingFields.join(', ')}). Clique em «Preciso atualizar algum dado» para completar antes de concluir.`,
      missingFields,
      isBiExpired: false,
      isBiExpiringSoon: biValidity.isExpiringSoon,
      biExpiryLabel: biValidity.label,
    };
  }

  return {
    canQuickReconfirm: true,
    missingFields: [],
    isBiExpired: false,
    isBiExpiringSoon: biValidity.isExpiringSoon,
    biExpiryLabel: biValidity.label,
  };
}

/**
 * Constrói o payload idêntico à ficha atual do membro para reconfirmação imediata em 1 clique
 * (sem alterações cadastrais), garantindo zero diferenças em detectReconfirmationDataChanges.
 */
export function buildQuickUnchangedReconfirmationInput(member: Member): MemberReconfirmationInput {
  return {
    fullName: member.fullName || '',
    birthDate: member.birthDate || '',
    gender: member.gender === 'F' ? 'F' : 'M',
    identityCardNumber: member.identityCardNumber || '',
    identityCardExpiryDate: member.identityCardExpiryDate || '',
    phone: member.phone || '',
    email: member.email || '',
    address: member.address || '',
    guardianName: member.guardianName || '',
    guardianPhone: member.guardianPhone || '',
    emergencyName: member.emergencyContact?.name || '',
    emergencyRelationship: member.emergencyContact?.relationship || '',
    emergencyPhone: member.emergencyContact?.phone || '',
    bloodType: member.bloodType || '',
    allergiesOrMedicalNotes: member.allergiesOrMedicalNotes || '',
    investitureDate: member.investitureDate || '',
    professionalCourse: member.professionalCourse || '',
    biDocumentFileName: member.biDocumentFileName,
    biDocumentBase64: member.biDocumentBase64,
    photoDocumentFileName: member.photoDocumentFileName,
    photoDocumentBase64: member.photoDocumentBase64,
    newAttachedDocuments: [],
    acceptedCommitment: member.acceptedCommitment,
    commitmentType: member.commitmentType,
  };
}

export function applyMemberReconfirmation(params: {
  member: Member;
  existingMembers: Member[];
  data: MemberReconfirmationInput;
  periodId?: string;
  users: UserAccount[];
  nowISO?: string;
  deferUserActivation?: boolean;
}): {
  success: boolean;
  error?: string;
  updatedMember?: Member;
  updatedUsers?: UserAccount[];
} {
  const { member, existingMembers, data, periodId, users, deferUserActivation } = params;
  const nowISO = params.nowISO || getNowISOString();

  const isAutoArchived = isAutoArchivedForNonReconfirmation(member);
  if (!member || member.status === 'transferido' || (member.status === 'arquivado' && !isAutoArchived)) {
    return {
      success: false,
      error: 'Apenas membros registados ativos, inativos ou arquivados automaticamente por falta de reconfirmação podem realizar reconfirmação.',
    };
  }

  const cleanName = (data.fullName || '').trim();
  const cleanBirth = (data.birthDate || '').trim();
  const cleanBI = normalizeIdentityCardNumber(data.identityCardNumber);
  const cleanBiExpiry = (data.identityCardExpiryDate || '').trim();
  const cleanPhone = (data.phone || '').trim();
  const cleanEmail = (data.email || '').trim().toLowerCase();
  const cleanAddress = (data.address || '').trim();
  const cleanMedical = (data.allergiesOrMedicalNotes || '').trim();
  const cleanInvestiture = (data.investitureDate || '').trim();

  if (cleanName.length < 3) {
    return { success: false, error: 'O Nome Completo é obrigatório (mínimo 3 caracteres).' };
  }
  if (!cleanBirth) {
    return { success: false, error: 'A Data de Nascimento é obrigatória.' };
  }
  if (data.gender !== 'M' && data.gender !== 'F') {
    return { success: false, error: 'O Sexo é obrigatório.' };
  }
  if (!cleanBI) {
    return { success: false, error: 'O Número do B.I. é obrigatório.' };
  }
  if (!cleanBiExpiry) {
    return { success: false, error: 'A Data de Validade do B.I. é obrigatória.' };
  }
  if (!cleanPhone) {
    return { success: false, error: 'O Telefone Principal é obrigatório.' };
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { success: false, error: 'Informe um endereço de E-mail válido.' };
  }
  if (!cleanAddress) {
    return { success: false, error: 'O Município / Bairro é obrigatório.' };
  }
  if (!cleanMedical) {
    return {
      success: false,
      error: 'O campo de Alergias ou Cuidados Médicos é obrigatório (caso não possua, indique "Nenhuma").',
    };
  }
  if ((member.category === 'embaixador' || member.category === 'lider') && !cleanInvestiture) {
    return {
      success: false,
      error: `A Data Oficial de Investidura é obrigatória para a categoria ${member.category === 'lider' ? 'Líder' : 'Embaixador'}.`,
    };
  }

  // Garante unicidade do B.I. entre outros membros existentes
  const duplicateBI = (existingMembers || []).find(
    (other) => other.id !== member.id && normalizeIdentityCardNumber(other.identityCardNumber) === cleanBI
  );
  if (duplicateBI) {
    return {
      success: false,
      error: `O B.I. "${cleanBI}" já está associado a outro membro (${duplicateBI.fullName}).`,
    };
  }

  const nextBiBase64 = (data.biDocumentBase64 || '').trim() || member.biDocumentBase64;
  const nextBiFileName = (data.biDocumentBase64 || '').trim()
    ? (data.biDocumentFileName || '').trim() || member.biDocumentFileName
    : member.biDocumentFileName;

  const nextPhotoBase64 = (data.photoDocumentBase64 || '').trim() || member.photoDocumentBase64;
  const nextPhotoFileName = (data.photoDocumentBase64 || '').trim()
    ? (data.photoDocumentFileName || '').trim() || member.photoDocumentFileName
    : member.photoDocumentFileName;

  const nextPhotoUrl = (data.photoDocumentBase64 || '').trim().startsWith('data:image/')
    ? (data.photoDocumentBase64 || '').trim()
    : member.photoUrl || (nextPhotoBase64?.startsWith('data:image/') ? nextPhotoBase64 : undefined);

  const appendedAttachments: MemberAttachedDocument[] = (data.newAttachedDocuments || [])
    .filter((docItem) => Boolean(docItem?.base64?.trim() && docItem?.fileName?.trim()))
    .map((docItem, idx) => ({
      id: `DOC-REC-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      title: (docItem.title || '').trim() || docItem.fileName.trim(),
      fileName: docItem.fileName.trim(),
      base64: docItem.base64.trim(),
      uploadedAt: nowISO,
      uploadedByName: cleanName,
    }));

  const mergedAttachments: MemberAttachedDocument[] | undefined =
    appendedAttachments.length > 0 || (member.attachedDocuments && member.attachedDocuments.length > 0)
      ? [...(member.attachedDocuments || []), ...appendedAttachments]
      : undefined;

  const currentYear = getAngolaCurrentYear(new Date(nowISO));
  const isAlreadyReconfirmedThisPeriod = Boolean(periodId && member.lastReconfirmedPeriodId === periodId);

  const mergedMember: Member = {
    ...member,
    fullName: cleanName,
    birthDate: cleanBirth,
    gender: data.gender,
    identityCardNumber: cleanBI,
    identityCardExpiryDate: cleanBiExpiry || undefined,
    phone: cleanPhone,
    email: cleanEmail,
    address: cleanAddress,
    emergencyContact: {
      name: (data.emergencyName || '').trim() || member.emergencyContact?.name || cleanName,
      relationship:
        (data.emergencyRelationship || '').trim() ||
        member.emergencyContact?.relationship ||
        'Contacto Próprio',
      phone: (data.emergencyPhone || '').trim() || member.emergencyContact?.phone || cleanPhone,
      phoneVerified: member.emergencyContact?.phoneVerified || false,
    },
    bloodType: (data.bloodType || '').trim() || undefined,
    allergiesOrMedicalNotes: cleanMedical,
    professionalCourse: (data.professionalCourse || '').trim() || undefined,
    investitureDate:
      member.category === 'embaixador' || member.category === 'lider'
        ? cleanInvestiture || undefined
        : member.investitureDate,
    biDocumentFileName: nextBiFileName,
    biDocumentBase64: nextBiBase64,
    photoDocumentFileName: nextPhotoFileName,
    photoDocumentBase64: nextPhotoBase64,
    photoUrl: nextPhotoUrl,
    attachedDocuments: mergedAttachments,
    status: deferUserActivation
      ? member.status === 'arquivado'
        ? 'arquivado'
        : 'inativo'
      : 'ativo',
    archiveReason: deferUserActivation ? member.archiveReason : undefined,
    archivedAt: deferUserActivation ? member.archivedAt : undefined,
    annualRenewalYear: Math.max(member.annualRenewalYear || 0, Number.isFinite(currentYear) ? currentYear : 2026),
    lastReconfirmedPeriodId: periodId || member.lastReconfirmedPeriodId,
    lastReconfirmedAt: nowISO,
    reconfirmationCount: (member.reconfirmationCount || 0) + (isAlreadyReconfirmedThisPeriod ? 0 : 1),
    acceptedCommitment: data.acceptedCommitment ?? member.acceptedCommitment,
    commitmentType: data.commitmentType ?? member.commitmentType ?? resolveMemberCommitmentType(cleanBirth),
    commitmentAcceptedAt:
      member.commitmentAcceptedAt ?? (data.acceptedCommitment ? nowISO : undefined),
    updatedAt: nowISO,
  };

  const { sanitized } = sanitizeMemberIntegrity(mergedMember);
  const syncedUsers = syncMemberChangesToUsers(sanitized, users || [], member);
  const updatedUsers = syncedUsers.map((u) => {
    if (
      u.linkedMemberId === sanitized.id &&
      !isPendingMemberAccountConfirmation(u) &&
      u.accountApprovalStatus !== 'rejeitada'
    ) {
      if (deferUserActivation) {
        return { ...u, active: false };
      }
      const { deactivatedByArchive: _removed, ...rest } = u;
      return { ...rest, active: true };
    }
    return u;
  });

  return {
    success: true,
    updatedMember: sanitized,
    updatedUsers,
  };
}

export function isValidMemberFichaForActiveStatus(member: Member | undefined | null): boolean {
  if (!member) return false;
  return (
    String(member.id || '').trim().length > 0 &&
    String(member.manualNumber || '').trim().length > 0 &&
    String(member.fullName || '').trim().length >= 2 &&
    String(member.identityCardNumber || '').trim().length > 0 &&
    String(member.birthDate || '').trim().length > 0
  );
}

export interface PeriodFinalizationResult {
  hasChanges: boolean;
  members: Member[];
  config?: EnrollmentScheduleConfig;
  summary?: {
    activatedCount: number;
    archivedCount: number;
    keptActiveCount: number;
    exemptedCount: number;
  };
}

/**
 * Liquidação automática após o fim do período de inscrições e reconfirmação:
 * - Mantém ou define como 'ativo':
 *   1) Membros com ficha válida que passaram na inscrição neste período; ou
 *   2) Membros registados que realizaram a reconfirmação de dados neste período.
 * - Define como 'inativo':
 *   Membros registados (ativos/inativos) com ficha anterior que NÃO realizaram a reconfirmação no período.
 * - Preserva membros 'arquivado' e 'transferido' sem alteração.
 */
export function finalizeEndedEnrollmentPeriod(params: {
  members: Member[];
  enrollmentRequests?: MemberEnrollmentRequest[];
  config?: EnrollmentScheduleConfig;
  now?: Date;
}): PeriodFinalizationResult {
  const { members, enrollmentRequests = [], config } = params;
  const now = params.now || new Date();

  if (!config || !config.enableReconfirmation || !config.periodId) {
    return { hasChanges: false, members, config };
  }

  if (config.finalizedPeriodId === config.periodId) {
    return { hasChanges: false, members, config };
  }

  const availability = evaluateEnrollmentAvailability(config, now);
  if (availability.status !== 'encerradas') {
    return { hasChanges: false, members, config };
  }

  const nowISO = now.toISOString();
  const openedAtMs = config.openedAt ? Date.parse(config.openedAt) : NaN;

  const approvedInPeriodMemberIds = new Set<string>();
  const approvedInPeriodProtocols = new Set<string>();

  for (const req of enrollmentRequests) {
    if (!req || req.status !== 'aprovado' || req.memberDeletedAt) continue;
    const reviewedMs = req.reviewedAt ? Date.parse(req.reviewedAt) : NaN;
    if (Number.isFinite(openedAtMs) && Number.isFinite(reviewedMs) && reviewedMs >= openedAtMs) {
      if (req.createdMemberId) approvedInPeriodMemberIds.add(req.createdMemberId);
      if (req.protocolNumber) approvedInPeriodProtocols.add(req.protocolNumber);
    }
  }

  let activatedCount = 0;
  let archivedCount = 0;
  let keptActiveCount = 0;
  let exemptedCount = 0;

  const nextMembers = (members || []).map((m) => {
    if (m.status === 'arquivado' || m.status === 'transferido') {
      exemptedCount++;
      return m;
    }

    const validFicha = isValidMemberFichaForActiveStatus(m);
    const createdMs = m.createdAt ? Date.parse(m.createdAt) : NaN;
    const enrolledInThisPeriod =
      m.enrolledPeriodId === config.periodId ||
      approvedInPeriodMemberIds.has(m.id) ||
      (Boolean(m.enrollmentProtocol) && approvedInPeriodProtocols.has(m.enrollmentProtocol!)) ||
      (Number.isFinite(openedAtMs) && Number.isFinite(createdMs) && createdMs >= openedAtMs);

    const reconfirmedInThisPeriod = m.lastReconfirmedPeriodId === config.periodId;
    const blockedByReconfirmationFee = isMemberBlockedByReconfirmationFee(m, config).blocked;

    if (blockedByReconfirmationFee) {
      exemptedCount++;
      return m;
    }

    if (validFicha && (reconfirmedInThisPeriod || enrolledInThisPeriod)) {
      if (m.status !== 'ativo') {
        activatedCount++;
        return { ...m, status: 'ativo' as const, updatedAt: nowISO };
      }
      keptActiveCount++;
      return m;
    }

    archivedCount++;
    return {
      ...m,
      status: 'arquivado' as const,
      archiveReason: AUTO_ARCHIVE_NO_RECONFIRMATION_REASON,
      archivedAt: nowISO,
      updatedAt: nowISO,
    };
  });

  const summary = {
    activatedCount,
    archivedCount,
    keptActiveCount,
    exemptedCount,
  };

  const nextConfig: EnrollmentScheduleConfig = {
    ...config,
    isOpen: false,
    finalizedPeriodId: config.periodId,
    finalizedAt: nowISO,
    finalizationSummary: summary,
  };

  return {
    hasChanges: true,
    members: nextMembers,
    config: nextConfig,
    summary,
  };
}

export function buildResubmittedEnrollmentRequest(
  rejectedReq: MemberEnrollmentRequest,
  data: MemberRegistrationFormData,
  resolvedManualNumber: string,
  currentYear: number,
  existingRequests: MemberEnrollmentRequest[],
  submittedByUserId?: string,
  options?: { resubmittedAfterClose?: boolean }
): MemberEnrollmentRequest {
  const newProtocol = generateNextEnrollmentProtocol(currentYear, existingRequests);
  const now = getNowISOString();
  const cleanName = data.fullName.trim();
  const cleanPhone = data.phone.trim();

  const hasNewBiDoc = Boolean((data.biDocumentBase64 || '').trim() && (data.biDocumentFileName || '').trim());
  const hasNewPhotoDoc = Boolean((data.photoDocumentBase64 || '').trim() && (data.photoDocumentFileName || '').trim());
  const feeReport = buildEnrollmentFeeReportFromData(data, rejectedReq.enrollmentFeeReported);

  return {
    id: newProtocol,
    protocolNumber: newProtocol,
    manualNumber: resolvedManualNumber,
    fullName: cleanName,
    birthDate: data.birthDate,
    gender: data.gender,
    identityCardNumber: normalizeIdentityCardNumber(data.identityCardNumber),
    identityCardExpiryDate: (data.identityCardExpiryDate || '').trim() || undefined,
    phone: cleanPhone,
    email: data.email.trim(),
    address: data.address.trim(),
    category: data.category,
    unitOrTeam: undefined,
    emergencyContact: {
      name: (data.emergencyName || '').trim() || cleanName,
      relationship: (data.emergencyRelationship || '').trim() || 'Contacto Próprio',
      phone: (data.emergencyPhone || '').trim() || cleanPhone,
      phoneVerified: false,
    },
    bloodType: (data.bloodType || '').trim() || undefined,
    allergiesOrMedicalNotes: data.allergiesOrMedicalNotes.trim(),
    investitureDate:
      data.category === 'embaixador' || data.category === 'lider'
        ? (data.investitureDate || '').trim() || undefined
        : undefined,
    professionalCourse: (data.professionalCourse || '').trim() || undefined,
    acceptedCommitment: Boolean(data.acceptedCommitment ?? rejectedReq.acceptedCommitment),
    commitmentType: resolveMemberCommitmentType(
      data.birthDate,
      data.commitmentType ?? rejectedReq.commitmentType
    ),
    commitmentAcceptedAt: data.acceptedCommitment
      ? now
      : rejectedReq.commitmentAcceptedAt,
    joinedDate: undefined,
    documentDeliveryMethod:
      data.documentDeliveryMethod === 'anexar_digital' ? 'anexar_digital' : 'presencial',
    biDocumentFileName:
      data.documentDeliveryMethod === 'anexar_digital'
        ? hasNewBiDoc
          ? data.biDocumentFileName!.trim()
          : rejectedReq.biDocumentFileName
        : undefined,
    biDocumentBase64:
      data.documentDeliveryMethod === 'anexar_digital'
        ? hasNewBiDoc
          ? data.biDocumentBase64!.trim()
          : rejectedReq.biDocumentBase64
        : undefined,
    biQualityStatus:
      data.documentDeliveryMethod === 'anexar_digital'
        ? hasNewBiDoc
          ? data.biQualityStatus
          : rejectedReq.biQualityStatus
        : undefined,
    biQualityNote:
      data.documentDeliveryMethod === 'anexar_digital'
        ? hasNewBiDoc
          ? (data.biQualityNote || '').trim() || undefined
          : rejectedReq.biQualityNote
        : undefined,
    photoDocumentFileName:
      data.documentDeliveryMethod === 'anexar_digital'
        ? hasNewPhotoDoc
          ? data.photoDocumentFileName!.trim()
          : rejectedReq.photoDocumentFileName
        : undefined,
    photoDocumentBase64:
      data.documentDeliveryMethod === 'anexar_digital'
        ? hasNewPhotoDoc
          ? data.photoDocumentBase64!.trim()
          : rejectedReq.photoDocumentBase64
        : undefined,
    photoQualityStatus:
      data.documentDeliveryMethod === 'anexar_digital'
        ? hasNewPhotoDoc
          ? data.photoQualityStatus
          : rejectedReq.photoQualityStatus
        : undefined,
    photoQualityNote:
      data.documentDeliveryMethod === 'anexar_digital'
        ? hasNewPhotoDoc
          ? (data.photoQualityNote || '').trim() || undefined
          : rejectedReq.photoQualityNote
        : undefined,
    enrollmentFeePaymentMode:
      data.enrollmentFeePaymentMode ?? rejectedReq.enrollmentFeePaymentMode,
    enrollmentFeeReported: feeReport,
    resubmittedFromProtocol: rejectedReq.protocolNumber,
    ...(options?.resubmittedAfterClose ? { resubmittedAfterClose: true } : {}),
    status: 'pendente',
    submittedAt: now,
    submittedByUserId: submittedByUserId || rejectedReq.submittedByUserId,
  };
}

/**
 * Retorna os membros registados elegíveis (ativos ou inativos) que ainda não realizaram
 * a reconfirmação de dados no período identificado em `enrollmentConfig.periodId`.
 */
export function getPendingReconfirmationMembers(
  members: Member[],
  enrollmentConfig?: EnrollmentScheduleConfig
): Member[] {
  const periodId = enrollmentConfig?.periodId;
  if (!periodId) return [];

  return (members || [])
    .filter(
      (m) =>
        (m.status === 'ativo' || m.status === 'inativo' || isAutoArchivedForNonReconfirmation(m)) &&
        m.lastReconfirmedPeriodId !== periodId &&
        m.enrolledPeriodId !== periodId
    )
    .sort((a, b) => String(a.fullName || '').localeCompare(String(b.fullName || ''), 'pt'));
}

export type EnrollmentReconfirmationExportType =
  | 'inscritos'
  | 'reconfirmados'
  | 'nao_reconfirmados';

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const sanitized = raw.replace(/\r?\n|\r/g, ' ').trim();
  return `"${sanitized.replace(/"/g, '""')}"`;
}

function buildCsvContent(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [
    headers.map(escapeCsvCell).join(';'),
    ...rows.map((row) => row.map(escapeCsvCell).join(';')),
  ];
  return `\uFEFF${lines.join('\n')}`;
}

function formatGenderLabel(gender?: 'M' | 'F'): string {
  return gender === 'F' ? 'Feminino' : 'Masculino';
}

function formatCategoryLabel(category?: MemberCategory): string {
  if (category === 'lider') return 'Líder';
  if (category === 'embaixador') return 'Embaixador';
  return 'Aspirante';
}

function formatEnrollmentStatusLabel(status: MemberEnrollmentRequest['status']): string {
  if (status === 'aprovado') return 'Inscrição validada';
  if (status === 'aguardando_tesouraria') return 'Aguardando Tesouraria';
  if (status === 'aguardando_diretor') return 'Aguardando Decisão do Diretor';
  if (status === 'em_analise') return 'Em análise';
  if (status === 'rejeitado') return 'Inscrição recusada';
  return 'Pendente';
}

/**
 * Retorna os registos de membros/candidatos que submeteram inscrição (ordenados alfabeticamente).
 */
export function getEnrolledMembersForExport(
  enrollmentRequests: MemberEnrollmentRequest[]
): MemberEnrollmentRequest[] {
  return (enrollmentRequests || [])
    .filter((req) => Boolean(req && !req.memberDeletedAt))
    .slice()
    .sort((a, b) => String(a.fullName || '').localeCompare(String(b.fullName || ''), 'pt'));
}

/**
 * Retorna os membros registados que concluíram a reconfirmação de dados no período corrente/último
 * (ou todos os que já possuam registo de reconfirmação caso não haja periodId configurado).
 */
export function getReconfirmedMembersForExport(
  members: Member[],
  enrollmentConfig?: EnrollmentScheduleConfig
): Member[] {
  const periodId = enrollmentConfig?.periodId;
  return (members || [])
    .filter((m) => {
      if (!m || m.status === 'transferido') return false;
      if (periodId) {
        return m.lastReconfirmedPeriodId === periodId;
      }
      return Boolean(m.lastReconfirmedAt) || (m.reconfirmationCount || 0) > 0;
    })
    .slice()
    .sort((a, b) => String(a.fullName || '').localeCompare(String(b.fullName || ''), 'pt'));
}

/**
 * Retorna os membros registados que NÃO efetuaram reconfirmação no período corrente/último:
 * - Durante o período: membros elegíveis (ativos ou inativos) ainda pendentes;
 * - Após encerramento/liquidação do período: inclui também membros arquivados por falta de reconfirmação.
 */
export function getNonReconfirmedMembersForExport(
  members: Member[],
  enrollmentConfig?: EnrollmentScheduleConfig
): Member[] {
  const periodId = enrollmentConfig?.periodId;
  if (!periodId) return [];

  const isPeriodFinalized = enrollmentConfig?.finalizedPeriodId === periodId;
  const openedAtMs = enrollmentConfig?.openedAt ? Date.parse(enrollmentConfig.openedAt) : NaN;

  return (members || [])
    .filter((m) => {
      if (!m) return false;
      if (m.lastReconfirmedPeriodId === periodId || m.enrolledPeriodId === periodId) {
        return false;
      }
      if (m.status === 'ativo' || m.status === 'inativo') {
        return true;
      }
      if (
        isPeriodFinalized &&
        m.status === 'arquivado' &&
        m.archiveReason === AUTO_ARCHIVE_NO_RECONFIRMATION_REASON
      ) {
        const archivedMs = m.archivedAt ? Date.parse(m.archivedAt) : NaN;
        if (Number.isFinite(openedAtMs) && Number.isFinite(archivedMs)) {
          return archivedMs >= openedAtMs;
        }
        return true;
      }
      return false;
    })
    .slice()
    .sort((a, b) => String(a.fullName || '').localeCompare(String(b.fullName || ''), 'pt'));
}

export interface EnrollmentReconfirmationExportResult {
  success: boolean;
  error?: string;
  filename?: string;
  csvContent?: string;
  rowsCount?: number;
  listLabel?: string;
}

/**
 * Gera o conteúdo CSV oficial das listas de Inscrição, Reconfirmação ou Não Reconfirmados,
 * validando estritamente a permissão EXPORT_ENROLLMENT_RECONF_LISTS na Grelha de Permissões.
 */
export function buildEnrollmentAndReconfirmationCsv(params: {
  listType: EnrollmentReconfirmationExportType;
  actorRole: RoleType;
  permissionsMatrix?: Record<RoleType, Record<ModuleName, PermissionAction[]>>;
  enrollmentRequests?: MemberEnrollmentRequest[];
  members?: Member[];
  enrollmentConfig?: EnrollmentScheduleConfig;
  users?: UserAccount[];
  currentYear?: number;
  now?: Date;
}): EnrollmentReconfirmationExportResult {
  const {
    listType,
    actorRole,
    permissionsMatrix,
    enrollmentRequests = [],
    members = [],
    enrollmentConfig,
    users = [],
  } = params;
  const now = params.now || new Date();
  const yearTag = params.currentYear || getAngolaCurrentYear(now);

  if (!hasExportEnrollmentReconfListsPermission(actorRole, permissionsMatrix)) {
    return {
      success: false,
      error:
        'Sem permissão na Grelha de Permissões (Baixar Listas de Inscrição e Reconfirmação) atribuída pelo Administrador.',
    };
  }

  if (listType === 'inscritos') {
    const list = getEnrolledMembersForExport(enrollmentRequests);
    const headers = [
      'Protocolo',
      'Estado_Inscricao',
      'Matricula_Proposta',
      'Nome_Completo',
      'Categoria',
      'Equipa',
      'Sexo',
      'Data_Nascimento',
      'Numero_BI',
      'Validade_BI',
      'Estado_BI',
      'Telefone',
      'Email',
      'Municipio_Bairro',
      'Contacto_Emergencia',
      'Telefone_Emergencia',
      'Entrega_Documentos',
      'Data_Submissao',
      'Data_Analise',
    ];

    const rows = list.map((req) => {
      const biStatus = evaluateIdentityCardValidity(req.identityCardExpiryDate, now);
      return [
        req.protocolNumber,
        formatEnrollmentStatusLabel(req.status),
        req.manualNumber || '',
        req.fullName,
        formatCategoryLabel(req.category),
        req.unitOrTeam || '',
        formatGenderLabel(req.gender),
        formatDateAO(req.birthDate),
        req.identityCardNumber,
        req.identityCardExpiryDate ? formatDateAO(req.identityCardExpiryDate) : 'Não informada',
        biStatus.label,
        req.phone,
        req.email,
        req.address,
        req.emergencyContact?.name || '',
        req.emergencyContact?.phone || '',
        req.documentDeliveryMethod === 'anexar_digital' ? 'Anexado no Sistema' : 'Presencial na Secretaria',
        req.submittedAt ? formatDateTimeAO(req.submittedAt) : '',
        req.reviewedAt ? formatDateTimeAO(req.reviewedAt) : '',
      ];
    });

    return {
      success: true,
      filename: `Lista_Inscritos_${yearTag}.csv`,
      csvContent: buildCsvContent(headers, rows),
      rowsCount: list.length,
      listLabel: 'Lista dos que fizeram Inscrição',
    };
  }

  if (listType === 'reconfirmados') {
    const list = getReconfirmedMembersForExport(members, enrollmentConfig);
    const headers = [
      'Matricula',
      'Nome_Completo',
      'Estado_Membro',
      'Categoria',
      'Equipa',
      'Sexo',
      'Data_Nascimento',
      'Numero_BI',
      'Validade_BI',
      'Estado_BI',
      'Telefone',
      'Email',
      'Municipio_Bairro',
      'Contacto_Emergencia',
      'Telefone_Emergencia',
      'Data_Reconfirmacao',
      'Total_Reconfirmacoes',
      'Estado_Documentacao',
    ];

    const rows = list.map((m) => {
      const biStatus = evaluateIdentityCardValidity(m.identityCardExpiryDate, now);
      return [
        m.manualNumber,
        m.fullName,
        m.status === 'ativo' ? 'Ativo' : m.status === 'inativo' ? 'Inativo' : m.status,
        formatCategoryLabel(m.category),
        getMemberTeamLabel(m, users),
        formatGenderLabel(m.gender),
        formatDateAO(m.birthDate),
        m.identityCardNumber,
        m.identityCardExpiryDate ? formatDateAO(m.identityCardExpiryDate) : 'Não informada',
        biStatus.label,
        m.phone,
        m.email || '',
        m.address,
        m.emergencyContact?.name || '',
        m.emergencyContact?.phone || '',
        m.lastReconfirmedAt ? formatDateTimeAO(m.lastReconfirmedAt) : '',
        m.reconfirmationCount || 1,
        resolveMemberDocumentationStatus(m) === 'regularizado' ? 'Regularizada' : 'Falta Documento',
      ];
    });

    return {
      success: true,
      filename: `Lista_Reconfirmados_${yearTag}.csv`,
      csvContent: buildCsvContent(headers, rows),
      rowsCount: list.length,
      listLabel: 'Lista dos que fizeram Reconfirmação',
    };
  }

  if (listType === 'nao_reconfirmados') {
    const list = getNonReconfirmedMembersForExport(members, enrollmentConfig);
    const headers = [
      'Matricula',
      'Nome_Completo',
      'Estado_Atual',
      'Categoria',
      'Equipa',
      'Sexo',
      'Data_Nascimento',
      'Numero_BI',
      'Validade_BI',
      'Estado_BI',
      'Telefone',
      'Email',
      'Municipio_Bairro',
      'Contacto_Emergencia',
      'Telefone_Emergencia',
      'Ultima_Reconfirmacao',
      'Observacao',
    ];

    const rows = list.map((m) => {
      const biStatus = evaluateIdentityCardValidity(m.identityCardExpiryDate, now);
      const statusText =
        m.status === 'arquivado'
          ? 'Arquivado (Sem Reconfirmação)'
          : m.status === 'ativo'
          ? 'Ativo (Pendente)'
          : 'Inativo (Pendente)';
      return [
        m.manualNumber,
        m.fullName,
        statusText,
        formatCategoryLabel(m.category),
        getMemberTeamLabel(m, users),
        formatGenderLabel(m.gender),
        formatDateAO(m.birthDate),
        m.identityCardNumber,
        m.identityCardExpiryDate ? formatDateAO(m.identityCardExpiryDate) : 'Não informada',
        biStatus.label,
        m.phone,
        m.email || '',
        m.address,
        m.emergencyContact?.name || '',
        m.emergencyContact?.phone || '',
        m.lastReconfirmedAt ? formatDateTimeAO(m.lastReconfirmedAt) : 'Nunca reconfirmou',
        m.status === 'arquivado' ? m.archiveReason || '' : 'Aguarda reconfirmação de dados',
      ];
    });

    return {
      success: true,
      filename: `Lista_Nao_Reconfirmados_${yearTag}.csv`,
      csvContent: buildCsvContent(headers, rows),
      rowsCount: list.length,
      listLabel: 'Lista dos que não fizeram Reconfirmação',
    };
  }

  return {
    success: false,
    error: 'Tipo de lista inválido para exportação.',
  };
}

export interface EnrollmentReconfirmationPdfResult {
  success: boolean;
  error?: string;
  filename?: string;
  pdfBytes?: ArrayBuffer;
  rowsCount?: number;
  listLabel?: string;
}

function toPdfSafeText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/\r?\n|\r/g, ' ')
    .replace(/[—–]/g, '-')
    .replace(/·/g, '/')
    .replace(/[«»]/g, '"')
    .trim();
}

/**
 * Gera um relatório oficial em PDF (A4 Horizontal) com a lista de Inscrição, Reconfirmação
 * ou Não Reconfirmados, validando estritamente a permissão EXPORT_ENROLLMENT_RECONF_LISTS.
 */
export function buildEnrollmentAndReconfirmationPdf(params: {
  listType: EnrollmentReconfirmationExportType;
  actorRole: RoleType;
  actorName?: string;
  clubName?: string;
  permissionsMatrix?: Record<RoleType, Record<ModuleName, PermissionAction[]>>;
  enrollmentRequests?: MemberEnrollmentRequest[];
  members?: Member[];
  enrollmentConfig?: EnrollmentScheduleConfig;
  users?: UserAccount[];
  currentYear?: number;
  now?: Date;
}): EnrollmentReconfirmationPdfResult {
  const {
    listType,
    actorRole,
    actorName = 'Secretaria',
    clubName = "Clube de Embaixadores Pioneiros D'Alvorada",
    permissionsMatrix,
    enrollmentRequests = [],
    members = [],
    enrollmentConfig,
    users = [],
  } = params;
  const now = params.now || new Date();
  const yearTag = params.currentYear || getAngolaCurrentYear(now);

  if (!hasExportEnrollmentReconfListsPermission(actorRole, permissionsMatrix)) {
    return {
      success: false,
      error:
        'Sem permissão na Grelha de Permissões (Baixar Listas em PDF de Inscrição e Reconfirmação) atribuída pelo Administrador.',
    };
  }

  let listLabel = '';
  let documentTitle = '';
  let filename = '';
  let headers: string[] = [];
  let rows: string[][] = [];

  if (listType === 'inscritos') {
    const list = getEnrolledMembersForExport(enrollmentRequests);
    listLabel = 'Lista dos que fizeram Inscrição';
    documentTitle = 'LISTA OFICIAL DOS QUE FIZERAM INSCRIÇÃO';
    filename = `Lista_Inscritos_${yearTag}.pdf`;
    headers = [
      '#',
      'Protocolo',
      'Estado',
      'Matrícula',
      'Nome Completo',
      'Categoria',
      'B.I. / Validade',
      'Telefone',
      'E-mail',
      'Submissão',
    ];
    rows = list.map((req, idx) => {
      const biStatus = evaluateIdentityCardValidity(req.identityCardExpiryDate, now);
      const biExpiryText = req.identityCardExpiryDate
        ? `${formatDateAO(req.identityCardExpiryDate)} (${biStatus.isExpired ? 'Expirado' : 'Válido'})`
        : 'Validade não inf.';
      return [
        String(idx + 1),
        toPdfSafeText(req.protocolNumber),
        toPdfSafeText(formatEnrollmentStatusLabel(req.status)),
        toPdfSafeText(req.manualNumber || '-'),
        toPdfSafeText(req.fullName),
        toPdfSafeText(formatCategoryLabel(req.category)),
        toPdfSafeText(`${req.identityCardNumber} / ${biExpiryText}`),
        toPdfSafeText(req.phone),
        toPdfSafeText(req.email),
        toPdfSafeText(req.submittedAt ? formatDateTimeAO(req.submittedAt) : '-'),
      ];
    });
  } else if (listType === 'reconfirmados') {
    const list = getReconfirmedMembersForExport(members, enrollmentConfig);
    listLabel = 'Lista dos que fizeram Reconfirmação';
    documentTitle = 'LISTA OFICIAL DOS QUE FIZERAM RECONFIRMAÇÃO';
    filename = `Lista_Reconfirmados_${yearTag}.pdf`;
    headers = [
      '#',
      'Matrícula',
      'Nome Completo',
      'Estado',
      'Categoria',
      'Equipa',
      'B.I. / Validade',
      'Telefone',
      'Data Reconfirmação',
    ];
    rows = list.map((m, idx) => {
      const biStatus = evaluateIdentityCardValidity(m.identityCardExpiryDate, now);
      const biExpiryText = m.identityCardExpiryDate
        ? `${formatDateAO(m.identityCardExpiryDate)} (${biStatus.isExpired ? 'Expirado' : 'Válido'})`
        : 'Validade não inf.';
      return [
        String(idx + 1),
        toPdfSafeText(m.manualNumber),
        toPdfSafeText(m.fullName),
        toPdfSafeText(m.status === 'ativo' ? 'Ativo' : m.status === 'inativo' ? 'Inativo' : m.status),
        toPdfSafeText(formatCategoryLabel(m.category)),
        toPdfSafeText(getMemberTeamLabel(m, users)),
        toPdfSafeText(`${m.identityCardNumber} / ${biExpiryText}`),
        toPdfSafeText(m.phone),
        toPdfSafeText(m.lastReconfirmedAt ? formatDateTimeAO(m.lastReconfirmedAt) : '-'),
      ];
    });
  } else if (listType === 'nao_reconfirmados') {
    const list = getNonReconfirmedMembersForExport(members, enrollmentConfig);
    listLabel = 'Lista dos que não fizeram Reconfirmação';
    documentTitle = 'LISTA OFICIAL DOS QUE NÃO FIZERAM RECONFIRMAÇÃO';
    filename = `Lista_Nao_Reconfirmados_${yearTag}.pdf`;
    headers = [
      '#',
      'Matrícula',
      'Nome Completo',
      'Estado Atual',
      'Categoria',
      'Equipa',
      'B.I. / Validade',
      'Telefone',
      'Observação',
    ];
    rows = list.map((m, idx) => {
      const biStatus = evaluateIdentityCardValidity(m.identityCardExpiryDate, now);
      const biExpiryText = m.identityCardExpiryDate
        ? `${formatDateAO(m.identityCardExpiryDate)} (${biStatus.isExpired ? 'Expirado' : 'Válido'})`
        : 'Validade não inf.';
      const statusText =
        m.status === 'arquivado'
          ? 'Arquivado (Sem Reconf.)'
          : m.status === 'ativo'
          ? 'Ativo (Pendente)'
          : 'Inativo (Pendente)';
      return [
        String(idx + 1),
        toPdfSafeText(m.manualNumber),
        toPdfSafeText(m.fullName),
        toPdfSafeText(statusText),
        toPdfSafeText(formatCategoryLabel(m.category)),
        toPdfSafeText(getMemberTeamLabel(m, users)),
        toPdfSafeText(`${m.identityCardNumber} / ${biExpiryText}`),
        toPdfSafeText(m.phone),
        toPdfSafeText(m.status === 'arquivado' ? m.archiveReason || 'Sem reconfirmação' : 'Aguarda reconfirmação'),
      ];
    });
  } else {
    return {
      success: false,
      error: 'Tipo de lista inválido para exportação em PDF.',
    };
  }

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Faixa de cabeçalho institucional
  doc.setFillColor(30, 58, 138);
  doc.rect(0, 0, pageWidth, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(toPdfSafeText(clubName).toUpperCase(), 14, 10);

  doc.setFontSize(10);
  doc.text(toPdfSafeText(documentTitle), 14, 17.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    toPdfSafeText(`Ano: ${yearTag}  |  Total: ${rows.length} registo(s)`),
    pageWidth - 14,
    10,
    { align: 'right' }
  );
  doc.text(
    toPdfSafeText(`Emitido em: ${formatDateTimeAO(now.toISOString())}  |  Por: ${actorName}`),
    pageWidth - 14,
    17.5,
    { align: 'right' }
  );

  autoTable(doc, {
    head: [headers],
    body: rows,
    startY: 29,
    margin: { top: 29, right: 10, bottom: 16, left: 10 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [30, 58, 138],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
    },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        toPdfSafeText(`Secretaria Institucional - ${clubName}`),
        10,
        pageHeight - 7
      );
      doc.text(
        toPdfSafeText(`Página ${data.pageNumber} de ${pageCount}`),
        pageWidth - 10,
        pageHeight - 7,
        { align: 'right' }
      );
    },
  });

  const pdfBytes = doc.output('arraybuffer');

  return {
    success: true,
    filename,
    pdfBytes,
    rowsCount: rows.length,
    listLabel,
  };
}

export function prepareReconciledLoginSnapshot(params: {
  users: UserAccount[];
  members: Member[];
  enrollmentRequests?: MemberEnrollmentRequest[];
  deletionRequests?: DeletionRequest[];
  auditLogs?: AuditLogEntry[];
  enrollmentConfig?: EnrollmentScheduleConfig;
  currentYear?: number;
  now?: Date;
}): {
  users: UserAccount[];
  members: Member[];
  enrollmentConfig?: EnrollmentScheduleConfig;
} {
  const {
    users,
    members,
    enrollmentRequests = [],
    deletionRequests = [],
    auditLogs = [],
    enrollmentConfig,
    currentYear = getAngolaCurrentYear(),
    now = new Date(),
  } = params;

  const reconciledEnrollments = reconcileApprovedEnrollmentsWithMembers(
    members || [],
    enrollmentRequests,
    currentYear,
    deletionRequests,
    auditLogs
  );
  const reconciled = reconcileUsersAndMembers(users || [], reconciledEnrollments.members);
  const finalized = finalizeEndedEnrollmentPeriod({
    members: reconciled.members,
    enrollmentRequests: reconciledEnrollments.enrollmentRequests,
    config: enrollmentConfig,
    now,
  });

  if (!finalized.hasChanges) {
    return {
      users: reconciled.users,
      members: reconciled.members,
      enrollmentConfig,
    };
  }

  const postFinalized = reconcileUsersAndMembers(reconciled.users, finalized.members);
  return {
    users: postFinalized.users,
    members: finalized.members,
    enrollmentConfig: finalized.config || enrollmentConfig,
  };
}

export function getAccountLoginBlockReason(params: {
  user: UserAccount;
  resolvedMember?: Member;
  enrollmentConfig?: EnrollmentScheduleConfig;
  now?: Date;
  genericErrorMessage?: string;
}): string | null {
  const {
    user,
    resolvedMember,
    enrollmentConfig,
    now = new Date(),
    genericErrorMessage = 'Não foi possível iniciar sessão. Verifique as credenciais ou contacte o administrador.',
  } = params;

  const isTechOrSafeguard =
    isInstitutionalAccountRecord(user) ||
    user.role === 'admin_tecnico' ||
    user.id === 'INST-001' ||
    user.id === 'USR-ADMIN';

  if (isTechOrSafeguard) {
    return user.active === false ? genericErrorMessage : null;
  }

  const availability = evaluateEnrollmentAvailability(enrollmentConfig, now);
  const isReconfCurrentlyOpen = availability.isReconfirmationOpen;
  const reconfFeeBlock = isMemberBlockedByReconfirmationFee(resolvedMember, enrollmentConfig);

  if (reconfFeeBlock.blocked) {
    if (reconfFeeBlock.status === 'recusado_tesouraria') {
      return 'O seu comprovativo da taxa de reconfirmação foi recusado pela Tesouraria. O acesso ao sistema está suspenso enquanto o Diretor decide se solicita reenvio/pagamento presencial ou dispensa o pagamento. Consulte a aba "Consulta de estado de inscrição".';
    }
    if (reconfFeeBlock.status === 'aguardando_reenvio') {
      return 'O Diretor solicitou o reenvio do comprovativo ou pagamento presencial ao Tesoureiro para a taxa de reconfirmação. Regularize na aba "Consulta de estado de inscrição" (nesta tela de login) para liberar o seu acesso.';
    }
    return resolvedMember?.reconfirmationFeePaymentMode === 'numerario_presencial'
      ? 'A sua entrega presencial em numerário da taxa de reconfirmação ainda aguarda confirmação de recepção pelo Tesoureiro. O acesso às credenciais será liberado automaticamente após aprovação da Tesouraria.'
      : 'O seu comprovativo de pagamento da taxa de reconfirmação aguarda verificação e aprovação do Tesoureiro. O acesso às credenciais será liberado automaticamente após confirmação.';
  }

  if (user.active === false) {
    if (isPendingMemberAccountConfirmation(user)) {
      return 'A sua conta de login foi criada e aguarda confirmação do Diretor para ser ativada.';
    }
    if (isAutoArchivedForNonReconfirmation(resolvedMember)) {
      return isReconfCurrentlyOpen
        ? 'A sua ficha foi arquivada automaticamente por falta de reconfirmação no período anterior. Como a reconfirmação está aberta, utilize "Fazer Reconfirmação de Dados" ou "Consultar estado de inscrição" abaixo para reativar a sua conta.'
        : 'A sua ficha encontra-se arquivada automaticamente por falta de reconfirmação no período indicado e não está ativa. Consulte o estado da sua inscrição abaixo ou aguarde um novo período de reconfirmação.';
    }
    if (user.deactivatedByArchive || resolvedMember?.status === 'arquivado') {
      return 'A sua ficha de membro encontra-se arquivada e a sua conta de login foi desativada. Contacte a Direção ou Secretaria.';
    }
    if (
      isReconfCurrentlyOpen &&
      user.role !== 'diretor' &&
      user.role !== 'secretario' &&
      resolvedMember?.lastReconfirmedPeriodId !== enrollmentConfig?.periodId
    ) {
      return 'O período de reconfirmação de dados está aberto e a sua conta encontra-se temporariamente desativada até concluir a reconfirmação. Utilize "Fazer Reconfirmação de Dados" abaixo para atualizar a sua ficha e reativar a sua conta.';
    }
    return genericErrorMessage;
  }

  if (resolvedMember?.status === 'arquivado') {
    if (isAutoArchivedForNonReconfirmation(resolvedMember)) {
      return isReconfCurrentlyOpen
        ? 'A sua ficha foi arquivada automaticamente por falta de reconfirmação no período anterior. Como a reconfirmação está aberta, utilize "Fazer Reconfirmação de Dados" ou "Consultar estado de inscrição" abaixo para reativar a sua conta.'
        : 'A sua ficha encontra-se arquivada automaticamente por falta de reconfirmação no período indicado e não está ativa. Consulte o estado da sua inscrição abaixo ou aguarde um novo período de reconfirmação.';
    }
    return 'A sua ficha de membro encontra-se arquivada e a sua conta de login foi desativada. Contacte a Direção ou Secretaria.';
  }

  return null;
}

export const ENROLLMENT_EDIT_SCOPE_LABELS: Record<EnrollmentEditScope, string> = {
  identificacao: 'Identificação Pessoal (Nome, Nascimento, Sexo, B.I. e Validade)',
  contactos: 'Contactos e Residência (Telefone, E-mail e Bairro)',
  encarregado_emergencia: 'Contacto de Emergência e Segurança',
  categoria_saude: 'Categoria, Curso, Investidura, Grupo Sanguíneo e Alergias',
  documentos: 'Documentos Anexados (B.I. e Fotografia)',
};

export const ALL_ENROLLMENT_EDIT_SCOPES: EnrollmentEditScope[] = [
  'identificacao',
  'contactos',
  'encarregado_emergencia',
  'categoria_saude',
  'documentos',
];

export function toggleEnrollmentCandidateEdit(
  req: MemberEnrollmentRequest,
  options: {
    allow: boolean;
    allowedScopes?: EnrollmentEditScope[];
    note?: string;
  },
  reviewer: Pick<UserAccount, 'id' | 'name' | 'role'>,
  nowISO?: string
): { success: boolean; request?: MemberEnrollmentRequest; error?: string } {
  if (req.status !== 'pendente' && req.status !== 'em_analise') {
    return {
      success: false,
      error: 'Apenas inscrições pendentes ou em análise podem autorizar ou bloquear alteração de dados pelo candidato.',
    };
  }

  const now = nowISO || getNowISOString();
  const cleanNote = (options.note || '').trim();
  const sanitizedScopes = Array.isArray(options.allowedScopes)
    ? Array.from(
        new Set(
          options.allowedScopes.filter((s): s is EnrollmentEditScope =>
            ALL_ENROLLMENT_EDIT_SCOPES.includes(s)
          )
        )
      )
    : undefined;

  if (options.allow) {
    return {
      success: true,
      request: {
        ...req,
        status: req.status === 'pendente' ? 'em_analise' : req.status,
        underReviewStartedByUserId: req.underReviewStartedByUserId || reviewer.id,
        underReviewStartedByName: req.underReviewStartedByName || reviewer.name,
        underReviewStartedByRole: req.underReviewStartedByRole || (reviewer.role as RoleType),
        underReviewStartedAt: req.underReviewStartedAt || now,
        allowCandidateEdit: true,
        candidateEditAllowedScopes:
          sanitizedScopes && sanitizedScopes.length > 0 ? sanitizedScopes : ALL_ENROLLMENT_EDIT_SCOPES,
        candidateEditNote: cleanNote || undefined,
        candidateEditAllowedAt: now,
        candidateEditAllowedByUserId: reviewer.id,
        candidateEditAllowedByName: reviewer.name,
        candidateEditAllowedByRole: reviewer.role as RoleType,
      },
    };
  }

  return {
    success: true,
    request: {
      ...req,
      allowCandidateEdit: false,
      candidateEditAllowedScopes: undefined,
      candidateEditNote: undefined,
    },
  };
}

export function applyCandidateEnrollmentUpdate(
  req: MemberEnrollmentRequest,
  rawSubmission: MemberRegistrationFormData,
  existingMembers: Member[],
  existingRequests: MemberEnrollmentRequest[],
  nowISO?: string
): { success: boolean; request?: MemberEnrollmentRequest; error?: string } {
  if (req.status !== 'pendente' && req.status !== 'em_analise') {
    return {
      success: false,
      error: 'Esta solicitação de inscrição já foi finalizada e não permite alterações.',
    };
  }

  if (!req.allowCandidateEdit) {
    return {
      success: false,
      error: 'A alteração de dados ainda não foi autorizada pelo responsável pela análise da inscrição.',
    };
  }

  const allowedScopes =
    Array.isArray(req.candidateEditAllowedScopes) && req.candidateEditAllowedScopes.length > 0
      ? req.candidateEditAllowedScopes
      : ALL_ENROLLMENT_EDIT_SCOPES;
  const canEdit = (scope: EnrollmentEditScope) => allowedScopes.includes(scope);

  // Preserva campos cujas secções não foram autorizadas pelo responsável
  const mergedSubmission: MemberRegistrationFormData = {
    manualNumber: req.manualNumber,
    fullName: canEdit('identificacao') ? rawSubmission.fullName : req.fullName,
    birthDate: canEdit('identificacao') ? rawSubmission.birthDate : req.birthDate,
    gender: canEdit('identificacao') ? rawSubmission.gender : req.gender,
    identityCardNumber: canEdit('identificacao')
      ? rawSubmission.identityCardNumber
      : req.identityCardNumber,
    identityCardExpiryDate: canEdit('identificacao')
      ? rawSubmission.identityCardExpiryDate
      : req.identityCardExpiryDate || '',
    phone: canEdit('contactos') ? rawSubmission.phone : req.phone,
    email: canEdit('contactos') ? rawSubmission.email : req.email || '',
    address: canEdit('contactos') ? rawSubmission.address : req.address,
    category: canEdit('categoria_saude') ? rawSubmission.category : req.category,
    unitOrTeam: req.unitOrTeam || '',
    guardianName: canEdit('encarregado_emergencia')
      ? rawSubmission.guardianName
      : req.guardianName || '',
    guardianPhone: canEdit('encarregado_emergencia')
      ? rawSubmission.guardianPhone
      : req.guardianPhone || '',
    emergencyName: canEdit('encarregado_emergencia')
      ? rawSubmission.emergencyName
      : req.emergencyContact?.name || '',
    emergencyRelationship: canEdit('encarregado_emergencia')
      ? rawSubmission.emergencyRelationship
      : req.emergencyContact?.relationship || '',
    emergencyPhone: canEdit('encarregado_emergencia')
      ? rawSubmission.emergencyPhone
      : req.emergencyContact?.phone || '',
    bloodType: canEdit('categoria_saude') ? rawSubmission.bloodType : req.bloodType || '',
    allergiesOrMedicalNotes: canEdit('categoria_saude')
      ? rawSubmission.allergiesOrMedicalNotes
      : req.allergiesOrMedicalNotes || '',
    investitureDate: canEdit('categoria_saude')
      ? rawSubmission.investitureDate
      : req.investitureDate || '',
    professionalCourse: canEdit('categoria_saude')
      ? rawSubmission.professionalCourse
      : req.professionalCourse || '',
    joinedDate: req.joinedDate || '',
    documentDeliveryMethod: canEdit('documentos')
      ? rawSubmission.documentDeliveryMethod
      : req.documentDeliveryMethod || 'presencial',
    biDocumentFileName: canEdit('documentos')
      ? rawSubmission.biDocumentFileName
      : req.biDocumentFileName,
    biDocumentBase64: canEdit('documentos') ? rawSubmission.biDocumentBase64 : req.biDocumentBase64,
    biQualityStatus: canEdit('documentos') ? rawSubmission.biQualityStatus : req.biQualityStatus,
    biQualityNote: canEdit('documentos') ? rawSubmission.biQualityNote : req.biQualityNote,
    photoDocumentFileName: canEdit('documentos')
      ? rawSubmission.photoDocumentFileName
      : req.photoDocumentFileName,
    photoDocumentBase64: canEdit('documentos')
      ? rawSubmission.photoDocumentBase64
      : req.photoDocumentBase64,
    photoQualityStatus: canEdit('documentos')
      ? rawSubmission.photoQualityStatus
      : req.photoQualityStatus,
    photoQualityNote: canEdit('documentos')
      ? rawSubmission.photoQualityNote
      : req.photoQualityNote,
    acceptedCommitment: rawSubmission.acceptedCommitment ?? req.acceptedCommitment,
    commitmentType: resolveMemberCommitmentType(
      canEdit('identificacao') ? rawSubmission.birthDate : req.birthDate,
      rawSubmission.commitmentType ?? req.commitmentType
    ),
  };

  const fieldsCheck = validateRegistrationFields(mergedSubmission, 'self_enrollment', {
    requireEnrollmentFeeCheck: false,
    skipGuardianCheck: !canEdit('encarregado_emergencia'),
    skipCommitmentCheck: req.acceptedCommitment !== undefined,
    skipBiExpiryCheck: !canEdit('identificacao') && !mergedSubmission.identityCardExpiryDate,
    skipMedicalCheck: !canEdit('categoria_saude') && !mergedSubmission.allergiesOrMedicalNotes,
  });
  if (!fieldsCheck.valid || !fieldsCheck.resolvedManualNumber) {
    return {
      success: false,
      error: fieldsCheck.error || 'Preencha corretamente todos os campos obrigatórios.',
    };
  }

  const cleanBI = normalizeIdentityCardNumber(mergedSubmission.identityCardNumber);
  const resolvedManualNumber = fieldsCheck.resolvedManualNumber;

  const filteredMembers = (existingMembers || []).filter((m) => m.id !== req.createdMemberId);
  const filteredRequests = (existingRequests || []).filter((r) => r.id !== req.id);

  const biCheck = findDuplicateEnrollmentByBI(
    mergedSubmission.identityCardNumber,
    filteredMembers,
    filteredRequests
  );
  if (biCheck.duplicate) {
    return { success: false, error: biCheck.error };
  }

  if (!isMemberNumberUnique(resolvedManualNumber, filteredMembers)) {
    return {
      success: false,
      error: `O número de matrícula "${resolvedManualNumber}" já pertence a outro membro registado.`,
    };
  }

  const now = nowISO || getNowISOString();
  const cleanName = mergedSubmission.fullName.trim();
  const cleanPhone = mergedSubmission.phone.trim();

  const updatedRequest: MemberEnrollmentRequest = {
    ...req,
    manualNumber: resolvedManualNumber,
    fullName: cleanName,
    birthDate: mergedSubmission.birthDate,
    gender: mergedSubmission.gender,
    identityCardNumber: cleanBI,
    identityCardExpiryDate: (mergedSubmission.identityCardExpiryDate || '').trim() || undefined,
    phone: cleanPhone,
    email: mergedSubmission.email.trim(),
    address: mergedSubmission.address.trim(),
    category: mergedSubmission.category,
    emergencyContact: {
      name: (mergedSubmission.emergencyName || '').trim() || cleanName,
      relationship: (mergedSubmission.emergencyRelationship || '').trim() || 'Contacto Próprio',
      phone: (mergedSubmission.emergencyPhone || '').trim() || cleanPhone,
      phoneVerified: req.emergencyContact?.phoneVerified || false,
    },
    bloodType: (mergedSubmission.bloodType || '').trim() || undefined,
    allergiesOrMedicalNotes: mergedSubmission.allergiesOrMedicalNotes.trim(),
    investitureDate:
      mergedSubmission.category === 'embaixador' || mergedSubmission.category === 'lider'
        ? (mergedSubmission.investitureDate || '').trim() || undefined
        : undefined,
    professionalCourse: (mergedSubmission.professionalCourse || '').trim() || undefined,
    documentDeliveryMethod:
      mergedSubmission.documentDeliveryMethod === 'anexar_digital' ? 'anexar_digital' : 'presencial',
    biDocumentFileName:
      mergedSubmission.documentDeliveryMethod === 'anexar_digital'
        ? (mergedSubmission.biDocumentFileName || '').trim() || undefined
        : undefined,
    biDocumentBase64:
      mergedSubmission.documentDeliveryMethod === 'anexar_digital'
        ? (mergedSubmission.biDocumentBase64 || '').trim() || undefined
        : undefined,
    biQualityStatus:
      mergedSubmission.documentDeliveryMethod === 'anexar_digital'
        ? mergedSubmission.biQualityStatus
        : undefined,
    biQualityNote:
      mergedSubmission.documentDeliveryMethod === 'anexar_digital'
        ? (mergedSubmission.biQualityNote || '').trim() || undefined
        : undefined,
    photoDocumentFileName:
      mergedSubmission.documentDeliveryMethod === 'anexar_digital'
        ? (mergedSubmission.photoDocumentFileName || '').trim() || undefined
        : undefined,
    photoDocumentBase64:
      mergedSubmission.documentDeliveryMethod === 'anexar_digital'
        ? (mergedSubmission.photoDocumentBase64 || '').trim() || undefined
        : undefined,
    photoQualityStatus:
      mergedSubmission.documentDeliveryMethod === 'anexar_digital'
        ? mergedSubmission.photoQualityStatus
        : undefined,
    photoQualityNote:
      mergedSubmission.documentDeliveryMethod === 'anexar_digital'
        ? (mergedSubmission.photoQualityNote || '').trim() || undefined
        : undefined,
    acceptedCommitment: Boolean(mergedSubmission.acceptedCommitment),
    commitmentType: mergedSubmission.commitmentType,
    commitmentAcceptedAt: req.commitmentAcceptedAt || now,
    status: 'em_analise',
    allowCandidateEdit: false,
    candidateEditAllowedScopes: undefined,
    candidateEditNote: undefined,
    candidateEditedAt: now,
  };

  return { success: true, request: updatedRequest };
}

/**
 * Gera o registo de comprovativo de pagamento na Tesouraria quando o candidato submete a
 * Taxa de Inscrição integrada no ato da inscrição.
 */
export function buildEnrollmentFeeProofReport(params: {
  request: MemberEnrollmentRequest;
  accounts: TreasuryAccount[];
  fees?: FeeDefinition[];
  settings?: Partial<ClubSettings>;
  nowISO?: string;
  resubmittedFromProofId?: string;
}): { proof: PaymentProofReport; updatedRequest: MemberEnrollmentRequest } | null {
  const { request, accounts, fees = [], settings, nowISO, resubmittedFromProofId } = params;
  const reported = request.enrollmentFeeReported;
  const isCashDelivery = request.enrollmentFeePaymentMode === 'numerario_presencial';
  if (
    (request.enrollmentFeePaymentMode !== 'pagar_agora' && !isCashDelivery) ||
    !reported ||
    reported.amountInCents <= 0
  ) {
    return null;
  }

  const now = nowISO || getNowISOString();
  const proofId = `PRF-INS-${Date.now().toString().slice(-6)}-${Math.random()
    .toString(36)
    .slice(2, 5)
    .toUpperCase()}`;

  const resolvedFeeId =
    reported.feeDefinitionId ||
    settings?.enrollmentConfig?.enrollmentFeeDefinitionId ||
    'FEE-INSCRICAO';
  const rubricResolution = resolveFeeTargetAccountDetail({
    feeDefinitionId: resolvedFeeId,
    fees,
    accounts,
    settings,
    paymentMethod: isCashDelivery
      ? 'numerario'
      : reported.paymentMethod || 'transferencia_bancaria',
  });

  const cashAccount = isCashDelivery
    ? accounts.find(
        (a) =>
          a.active &&
          (a.type === 'caixa' || /caixa|numer[aá]rio|dinheiro/i.test(a.name))
      )
    : undefined;

  const selectedAccount =
    (rubricResolution.isLinkedToRubric ? rubricResolution.account : undefined) ||
    cashAccount ||
    (reported.accountId && accounts.find((a) => a.id === reported.accountId)) ||
    resolveDefaultInflowAccount(
      accounts,
      settings,
      isCashDelivery ? 'numerario' : undefined
    ) ||
    accounts.find((a) => a.active) ||
    accounts[0];

  const expiresDate = new Date();
  expiresDate.setDate(expiresDate.getDate() + 14);

  const cleanRef = isCashDelivery
    ? `NUM-${request.protocolNumber.slice(-6)}`
    : (reported.referenceCode || '').trim() || `INS-${request.protocolNumber.slice(-6)}`;

  const proof: PaymentProofReport = {
    id: proofId,
    memberId: request.protocolNumber,
    memberName: request.fullName,
    enrollmentProtocol: request.protocolNumber,
    feeDefinitionId: reported.feeDefinitionId || 'FEE-INSCRICAO',
    feeTitle: reported.feeTitle || 'Taxa de Inscrição',
    amountInCents: Math.round(reported.amountInCents),
    paymentMethod: isCashDelivery ? 'numerario' : reported.paymentMethod || 'transferencia_bancaria',
    referenceCode: cleanRef,
    paymentDate: reported.paymentDate || getTodayISODate(),
    attachmentFileName: isCashDelivery
      ? ''
      : reported.attachmentFileName || `comprovativo-${request.protocolNumber}.png`,
    ...(!isCashDelivery && reported.attachmentBase64
      ? { attachmentBase64: reported.attachmentBase64 }
      : {}),
    expiresAt: expiresDate.toISOString(),
    accountId: selectedAccount?.id || reported.accountId || '',
    accountName: selectedAccount?.name || reported.accountName || 'Conta Geral',
    isVerifiedByTreasurer: false,
    status: 'submetido',
    ...(resubmittedFromProofId ? { resubmittedFromProofId } : {}),
    notes:
      (reported.notes || '').trim() ||
      (isCashDelivery
        ? `Entrega presencial em numerário declarada no ato da inscrição (${request.protocolNumber}). Aguarda verificação e confirmação de entrega pelo Tesoureiro.`
        : `Taxa de inscrição submetida no ato da inscrição (${request.protocolNumber}).`),
    createdAt: now,
  };

  const updatedRequest: MemberEnrollmentRequest = {
    ...request,
    enrollmentFeeReported: {
      ...reported,
      accountId: proof.accountId,
      accountName: proof.accountName,
      referenceCode: proof.referenceCode,
      linkedProofId: proof.id,
    },
  };

  return { proof, updatedRequest };
}

/**
 * Ao validar/aprovar a inscrição, vincula definitivamente os comprovativos e recibos já
 * associados ao protocolo da inscrição ao novo ID oficial do Membro criado.
 */
export function relinkEnrollmentPaymentRecordsOnApproval(params: {
  protocolNumber: string;
  linkedProofId?: string;
  createdMember: Pick<Member, 'id' | 'fullName'>;
  paymentProofs: PaymentProofReport[];
  receipts: PaymentReceipt[];
}): { paymentProofs: PaymentProofReport[]; receipts: PaymentReceipt[] } {
  const { protocolNumber, linkedProofId, createdMember, paymentProofs, receipts } = params;
  const normalizedProto = String(protocolNumber || '').trim();
  const normalizedProofId = String(linkedProofId || '').trim();

  const nextProofs = (paymentProofs || []).map((p) => {
    const matches =
      (normalizedProofId && p.id === normalizedProofId) ||
      (normalizedProto && (p.enrollmentProtocol === normalizedProto || p.memberId === normalizedProto));
    if (!matches) return p;
    return {
      ...p,
      memberId: createdMember.id,
      memberName: createdMember.fullName,
      enrollmentProtocol: p.enrollmentProtocol || normalizedProto,
    };
  });

  const nextReceipts = (receipts || []).map((r) => {
    if (normalizedProto && r.memberId === normalizedProto) {
      return {
        ...r,
        memberId: createdMember.id,
        memberName: createdMember.fullName,
      };
    }
    return r;
  });

  return {
    paymentProofs: nextProofs,
    receipts: nextReceipts,
  };
}

function normStr(val?: string | null): string {
  return String(val || '').trim();
}

export function detectReconfirmationDataChanges(
  member: Member,
  data: MemberReconfirmationInput
): ReconfirmationFieldChange[] {
  const changes: ReconfirmationFieldChange[] = [];

  const compare = (field: string, label: string, beforeRaw?: string | null, afterRaw?: string | null) => {
    const before = normStr(beforeRaw);
    const after = normStr(afterRaw);
    if (before !== after) {
      changes.push({
        field,
        label,
        beforeValue: before || '—',
        afterValue: after || '—',
      });
    }
  };

  compare('fullName', 'Nome Completo', member.fullName, data.fullName);
  compare('birthDate', 'Data de Nascimento', member.birthDate, data.birthDate);
  compare(
    'gender',
    'Sexo',
    member.gender === 'F' ? 'Feminino' : 'Masculino',
    data.gender === 'F' ? 'Feminino' : 'Masculino'
  );
  compare(
    'identityCardNumber',
    'Número do B.I.',
    normalizeIdentityCardNumber(member.identityCardNumber),
    normalizeIdentityCardNumber(data.identityCardNumber)
  );
  compare('identityCardExpiryDate', 'Validade do B.I.', member.identityCardExpiryDate, data.identityCardExpiryDate);
  compare('phone', 'Telefone Principal', member.phone, data.phone);
  compare('email', 'E-mail', (member.email || '').toLowerCase(), (data.email || '').toLowerCase());
  compare('address', 'Município / Bairro', member.address, data.address);
  compare('emergencyName', 'Contacto de Emergência', member.emergencyContact?.name, data.emergencyName);
  compare('emergencyRelationship', 'Parentesco de Emergência', member.emergencyContact?.relationship, data.emergencyRelationship);
  compare('emergencyPhone', 'Telefone de Emergência', member.emergencyContact?.phone, data.emergencyPhone);
  compare('bloodType', 'Grupo Sanguíneo', member.bloodType, data.bloodType);
  compare('allergiesOrMedicalNotes', 'Alergias / Cuidados Médicos', member.allergiesOrMedicalNotes, data.allergiesOrMedicalNotes);
  compare('professionalCourse', 'Curso Profissional / Área Académica', member.professionalCourse, data.professionalCourse);

  if (member.category === 'embaixador' || member.category === 'lider') {
    compare('investitureDate', 'Data Oficial de Investidura', member.investitureDate, data.investitureDate);
  }

  const nextBiBase64 = normStr(data.biDocumentBase64);
  if (nextBiBase64 && nextBiBase64 !== normStr(member.biDocumentBase64)) {
    changes.push({
      field: 'biDocument',
      label: 'Anexo do B.I.',
      beforeValue: normStr(member.biDocumentFileName) || 'Sem anexo anterior',
      afterValue: normStr(data.biDocumentFileName) || 'Novo ficheiro anexado',
    });
  }

  const nextPhotoBase64 = normStr(data.photoDocumentBase64);
  if (nextPhotoBase64 && nextPhotoBase64 !== normStr(member.photoDocumentBase64)) {
    changes.push({
      field: 'photoDocument',
      label: 'Anexo da Fotografia',
      beforeValue: normStr(member.photoDocumentFileName) || 'Sem anexo anterior',
      afterValue: normStr(data.photoDocumentFileName) || 'Nova fotografia anexada',
    });
  }

  const newExtras = (data.newAttachedDocuments || []).filter(
    (docItem) => Boolean(docItem?.base64?.trim() && docItem?.fileName?.trim())
  );
  if (newExtras.length > 0) {
    changes.push({
      field: 'newAttachedDocuments',
      label: 'Documentos Adicionais Anexados',
      beforeValue: `${(member.attachedDocuments || []).length} documento(s) existente(s)`,
      afterValue: `+${newExtras.length} novo(s): ${newExtras.map((d) => d.fileName.trim()).join(', ')}`,
    });
  }

  return changes;
}

export function generateNextReconfirmationReviewId(
  year: number,
  existingRequests: MemberReconfirmationReviewRequest[]
): string {
  const pattern = new RegExp(`^REC-REV-${year}-(\\d+)$`);
  let maxSeq = 0;
  for (const req of existingRequests) {
    const match = String(req?.id || '').match(pattern);
    if (match) {
      const seq = parseInt(match[1], 10);
      if (seq > maxSeq) maxSeq = seq;
    }
  }
  return `REC-REV-${year}-${(maxSeq + 1).toString().padStart(4, '0')}`;
}

export function buildReconfirmationReviewRequest(params: {
  member: Member;
  data: MemberReconfirmationInput;
  existingMembers: Member[];
  existingRequests: MemberReconfirmationReviewRequest[];
  periodId?: string;
  nowISO?: string;
}): {
  success: boolean;
  error?: string;
  reviewRequest?: MemberReconfirmationReviewRequest;
} {
  const { member, data, existingMembers, existingRequests, periodId } = params;
  const nowISO = params.nowISO || getNowISOString();

  // Valida todos os campos obrigatórios e unicidade de BI antes de colocar na fila da Secretaria
  const preCheck = applyMemberReconfirmation({
    member,
    existingMembers,
    data,
    periodId,
    users: [],
    nowISO,
  });
  if (!preCheck.success) {
    return {
      success: false,
      error: preCheck.error || 'Dados de reconfirmação inválidos.',
    };
  }

  const changedFields = detectReconfirmationDataChanges(member, data);
  if (changedFields.length === 0) {
    return {
      success: false,
      error: 'Não foram detetadas alterações de dados nesta reconfirmação.',
    };
  }

  const year = getAngolaCurrentYear(new Date(nowISO));
  const newId = generateNextReconfirmationReviewId(year, existingRequests || []);

  const {
    enrollmentFeeAttachmentBase64: _omitFeeBase64,
    enrollmentFeePaymentMode,
    ...cleanProposedData
  } = data;

  const reviewRequest: MemberReconfirmationReviewRequest = {
    id: newId,
    memberId: member.id,
    memberManualNumber: member.manualNumber,
    memberName: member.fullName,
    memberCategory: member.category,
    periodId,
    status: 'pendente',
    submittedAt: nowISO,
    changedFields,
    ...(enrollmentFeePaymentMode ? { enrollmentFeePaymentMode } : {}),
    previousSnapshot: {
      fullName: member.fullName,
      birthDate: member.birthDate,
      gender: member.gender,
      identityCardNumber: member.identityCardNumber,
      identityCardExpiryDate: member.identityCardExpiryDate,
      phone: member.phone,
      email: member.email,
      address: member.address,
      guardianName: member.guardianName,
      guardianPhone: member.guardianPhone,
      emergencyName: member.emergencyContact?.name,
      emergencyRelationship: member.emergencyContact?.relationship,
      emergencyPhone: member.emergencyContact?.phone,
      bloodType: member.bloodType,
      allergiesOrMedicalNotes: member.allergiesOrMedicalNotes,
      investitureDate: member.investitureDate,
      professionalCourse: member.professionalCourse,
      biDocumentFileName: member.biDocumentFileName,
      photoDocumentFileName: member.photoDocumentFileName,
    },
    proposedData: {
      ...cleanProposedData,
      identityCardNumber: normalizeIdentityCardNumber(data.identityCardNumber),
      email: (data.email || '').trim().toLowerCase(),
    },
  };

  return { success: true, reviewRequest };
}

export function approveReconfirmationReviewRequest(params: {
  request: MemberReconfirmationReviewRequest;
  members: Member[];
  users: UserAccount[];
  reviewer: Pick<UserAccount, 'id' | 'name' | 'role'>;
  reason?: string;
  nowISO?: string;
  enrollmentConfig?: EnrollmentScheduleConfig;
}): {
  success: boolean;
  error?: string;
  updatedRequest?: MemberReconfirmationReviewRequest;
  updatedMember?: Member;
  updatedUsers?: UserAccount[];
} {
  const { request, members, users, reviewer, reason, enrollmentConfig } = params;
  const nowISO = params.nowISO || getNowISOString();

  if (request.status !== 'pendente') {
    return {
      success: false,
      error: 'Esta solicitação de reconfirmação já foi analisada anteriormente.',
    };
  }

  const targetMember = (members || []).find((m) => m.id === request.memberId);
  if (!targetMember) {
    return {
      success: false,
      error: 'Membro associado à reconfirmação não encontrado na Secretaria.',
    };
  }

  const feeStillBlocked = isMemberBlockedByReconfirmationFee(targetMember, enrollmentConfig).blocked;

  const applied = applyMemberReconfirmation({
    member: targetMember,
    existingMembers: members,
    data: request.proposedData,
    periodId: request.periodId,
    users,
    nowISO,
    deferUserActivation: feeStillBlocked,
  });

  if (!applied.success || !applied.updatedMember) {
    return {
      success: false,
      error: applied.error || 'Não foi possível validar e aplicar os dados alterados.',
    };
  }

  const updatedRequest: MemberReconfirmationReviewRequest = {
    ...request,
    status: 'validado',
    reviewedByUserId: reviewer.id,
    reviewedByName: reviewer.name,
    reviewedByRole: reviewer.role as RoleType,
    reviewedAt: nowISO,
    decisionReason: (reason || '').trim() || undefined,
  };

  return {
    success: true,
    updatedRequest,
    updatedMember: applied.updatedMember,
    updatedUsers: applied.updatedUsers || users,
  };
}

export function rejectReconfirmationReviewRequest(params: {
  request: MemberReconfirmationReviewRequest;
  reviewer: Pick<UserAccount, 'id' | 'name' | 'role'>;
  reason: string;
  nowISO?: string;
}): {
  success: boolean;
  error?: string;
  updatedRequest?: MemberReconfirmationReviewRequest;
} {
  const { request, reviewer, reason } = params;
  const nowISO = params.nowISO || getNowISOString();

  if (request.status !== 'pendente') {
    return {
      success: false,
      error: 'Esta solicitação de reconfirmação já foi analisada anteriormente.',
    };
  }

  const cleanReason = (reason || '').trim();
  if (cleanReason.length < 3) {
    return {
      success: false,
      error: 'Indique a justificação da rejeição pela Secretaria (mínimo 3 caracteres).',
    };
  }

  const updatedRequest: MemberReconfirmationReviewRequest = {
    ...request,
    status: 'rejeitado',
    reviewedByUserId: reviewer.id,
    reviewedByName: reviewer.name,
    reviewedByRole: reviewer.role as RoleType,
    reviewedAt: nowISO,
    decisionReason: cleanReason,
  };

  return {
    success: true,
    updatedRequest,
  };
}

export interface ReentryFinancialMemory {
  memberId: string;
  manualNumber: string;
  previousStatus: MemberStatus;
  wasAutoArchivedForNonReconfirmation: boolean;
  archivedAt?: string;
  archiveReason?: string;
  balanceDueInCents: number;
  creditInCents: number;
  totalPaidHistoricalInCents: number;
  totalWaivedHistoricalInCents: number;
  totalExemptionDiscountInCents: number;
  activeOrProposedAgreementsCount: number;
  activeExemptionsCount: number;
  hasFinancialPending: boolean;
  suggestedMode: ReentryFinancialMode;
}

export interface ReentryFinancialContext {
  settings?: Partial<ClubSettings>;
  fees?: FeeDefinition[];
  receipts?: PaymentReceipt[];
  quotaWaivers?: QuotaDebtWaiver[];
  quotaExemptions?: MemberQuotaExemption[];
  quotaAgreements?: QuotaPaymentAgreement[];
  todayISO?: string;
}

export function inspectReentryFinancialMemory(
  member: Member,
  context: ReentryFinancialContext = {}
): ReentryFinancialMemory {
  const quotaConfig = resolveQuotaConfig(context.settings, context.fees || []);
  const summary = calculateMemberQuotaSummary(
    member,
    quotaConfig,
    context.fees || [],
    context.receipts || [],
    context.todayISO || getTodayISODate(),
    context.quotaWaivers || [],
    context.quotaExemptions || []
  );
  const activeOrProposedAgreementsCount = (context.quotaAgreements || []).filter(
    (ag) =>
      ag &&
      (ag.memberId === member.id || ag.memberManualNumber === member.manualNumber) &&
      (ag.status === 'ativo' || ag.status === 'proposto')
  ).length;
  const activeExemptionsCount = (context.quotaExemptions || []).filter(
    (ex) =>
      ex &&
      ex.status === 'ativa' &&
      (ex.memberId === member.id || ex.memberManualNumber === member.manualNumber)
  ).length;

  const hasFinancialPending = summary.balanceDueInCents > 0;
  const suggestedMode: ReentryFinancialMode =
    hasFinancialPending && activeOrProposedAgreementsCount === 0
      ? 'criar_acordo'
      : 'preservar_saldo';

  return {
    memberId: member.id,
    manualNumber: member.manualNumber,
    previousStatus: member.status,
    wasAutoArchivedForNonReconfirmation: isAutoArchivedForNonReconfirmation(member),
    archivedAt: member.archivedAt,
    archiveReason: member.archiveReason,
    balanceDueInCents: summary.balanceDueInCents,
    creditInCents: summary.creditInCents,
    totalPaidHistoricalInCents: summary.totalPaidInCents,
    totalWaivedHistoricalInCents: summary.totalWaivedInCents,
    totalExemptionDiscountInCents: summary.totalExemptionDiscountInCents,
    activeOrProposedAgreementsCount,
    activeExemptionsCount,
    hasFinancialPending,
    suggestedMode,
  };
}

export interface EnrollmentDuplicateMemberMatch {
  member: Member;
  matchReasons: string[];
  isReentryCandidate: boolean;
  isAutoArchivedReconfirmation: boolean;
  financialMemory?: ReentryFinancialMemory;
}

export interface EnrollmentDuplicateRequestMatch {
  request: MemberEnrollmentRequest;
  matchReasons: string[];
}

export interface EnrollmentDuplicateInspectionResult {
  hasAnyMatch: boolean;
  hasActiveMemberConflict: boolean;
  hasReentryCandidate: boolean;
  hasOtherRequestConflict: boolean;
  memberMatches: EnrollmentDuplicateMemberMatch[];
  requestMatches: EnrollmentDuplicateRequestMatch[];
}

function normalizeNameComparable(name?: string): string {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Cruza uma solicitação de inscrição com toda a base de Membros (ativos, inativos, arquivados, transferidos)
 * e com outras solicitações de inscrição, identificando possíveis duplicados, reingressos e a respectiva
 * memória financeira preservada na Tesouraria.
 */
export function detectEnrollmentDuplicatesAndReentry(
  req: MemberEnrollmentRequest,
  members: Member[],
  allRequests: MemberEnrollmentRequest[],
  financialContext?: ReentryFinancialContext
): EnrollmentDuplicateInspectionResult {
  const cleanBI = normalizeIdentityCardNumber(req.identityCardNumber);
  const cleanEmail = String(req.email || '').trim().toLowerCase();
  const cleanName = normalizeNameComparable(req.fullName);
  const cleanBirth = String(req.birthDate || '').trim();

  const memberMatches: EnrollmentDuplicateMemberMatch[] = [];

  for (const m of members || []) {
    if (!m) continue;
    const reasons: string[] = [];
    const mBI = normalizeIdentityCardNumber(m.identityCardNumber);
    const mEmail = String(m.email || '').trim().toLowerCase();
    const mName = normalizeNameComparable(m.fullName);
    const mBirth = String(m.birthDate || '').trim();

    if (cleanBI && mBI && cleanBI === mBI) {
      reasons.push('Mesmo Nº de B.I.');
    }
    if (arePhonesEquivalent(req.phone, m.phone)) {
      reasons.push('Mesmo Telefone');
    }
    if (cleanEmail && mEmail && cleanEmail === mEmail) {
      reasons.push('Mesmo E-mail');
    }
    if (cleanName && cleanBirth && mName && mBirth && cleanName === mName && cleanBirth === mBirth) {
      reasons.push('Mesmo Nome e Data de Nascimento');
    }

    if (reasons.length > 0) {
      const isAutoArchived = isAutoArchivedForNonReconfirmation(m);
      const isReentryCandidate =
        m.status === 'arquivado' || m.status === 'inativo' || m.status === 'transferido';
      const financialMemory = financialContext
        ? inspectReentryFinancialMemory(m, financialContext)
        : undefined;
      memberMatches.push({
        member: m,
        matchReasons: reasons,
        isReentryCandidate,
        isAutoArchivedReconfirmation: isAutoArchived,
        ...(financialMemory ? { financialMemory } : {}),
      });
    }
  }

  const requestMatches: EnrollmentDuplicateRequestMatch[] = [];
  for (const other of allRequests || []) {
    if (!other || other.id === req.id || other.memberDeletedAt) continue;
    const reasons: string[] = [];
    const oBI = normalizeIdentityCardNumber(other.identityCardNumber);
    const oEmail = String(other.email || '').trim().toLowerCase();
    const oName = normalizeNameComparable(other.fullName);
    const oBirth = String(other.birthDate || '').trim();

    if (cleanBI && oBI && cleanBI === oBI) {
      reasons.push('Mesmo Nº de B.I.');
    }
    if (arePhonesEquivalent(req.phone, other.phone)) {
      reasons.push('Mesmo Telefone');
    }
    if (cleanEmail && oEmail && cleanEmail === oEmail) {
      reasons.push('Mesmo E-mail');
    }
    if (cleanName && cleanBirth && oName && oBirth && cleanName === oName && cleanBirth === oBirth) {
      reasons.push('Mesmo Nome e Data de Nascimento');
    }

    if (reasons.length > 0) {
      requestMatches.push({
        request: other,
        matchReasons: reasons,
      });
    }
  }

  const hasActiveMemberConflict = memberMatches.some((mm) => mm.member.status === 'ativo');
  const hasReentryCandidate = memberMatches.some((mm) => mm.isReentryCandidate);
  const hasOtherRequestConflict = requestMatches.some(
    (rm) =>
      rm.request.status === 'pendente' ||
      rm.request.status === 'em_analise' ||
      rm.request.status === 'aguardando_tesouraria' ||
      rm.request.status === 'aguardando_diretor' ||
      rm.request.status === 'aprovado'
  );

  return {
    hasAnyMatch: memberMatches.length > 0 || requestMatches.length > 0,
    hasActiveMemberConflict,
    hasReentryCandidate,
    hasOtherRequestConflict,
    memberMatches,
    requestMatches,
  };
}

/**
 * Reabilita/reativa uma ficha existente (arquivada, inativa ou transferida) a partir de uma
 * solicitação de inscrição de reingresso, preservando matrícula e histórico financeiro.
 */
export function buildReactivatedMemberFromEnrollment(
  req: MemberEnrollmentRequest,
  existingMember: Member,
  currentYear: number,
  overrides?: {
    category?: MemberCategory;
    unitOrTeam?: string;
    documentationStatus?: MemberDocumentationStatus;
    missingDocumentsNote?: string;
    updatedByName?: string;
    updatedByRole?: RoleType;
    activePeriodId?: string;
  }
): { success: boolean; member?: Member; error?: string } {
  if (existingMember.status === 'ativo') {
    return {
      success: false,
      error: `O membro "${existingMember.fullName}" (${existingMember.manualNumber}) já se encontra Ativo nas Fichas de Membros.`,
    };
  }

  const now = getNowISOString();
  const finalCategory = overrides?.category ?? req.category ?? existingMember.category;
  const finalUnit =
    overrides?.unitOrTeam !== undefined
      ? overrides.unitOrTeam.trim() || undefined
      : req.unitOrTeam || existingMember.unitOrTeam;

  const hasPendingRequestedDocs = req.documentRequestStatus === 'solicitado';
  const hasCompletedRequestedDocs =
    req.documentRequestStatus === 'enviado_digital' || req.documentRequestStatus === 'entregue';

  const defaultDocStatus: MemberDocumentationStatus =
    overrides?.documentationStatus ??
    (hasPendingRequestedDocs
      ? 'falta_documento'
      : !hasCompletedRequestedDocs &&
        req.documentDeliveryMethod === 'presencial' &&
        !existingMember.biDocumentBase64
      ? 'falta_documento'
      : 'regularizado');

  const resolvedMissingNote =
    defaultDocStatus === 'falta_documento'
      ? (overrides?.missingDocumentsNote || '').trim() ||
        'Documentação pendente na reativação da ficha'
      : undefined;

  const existingExtras = existingMember.attachedDocuments || [];
  const extraDocAttachments: MemberAttachedDocument[] =
    req.extraRequestedDocumentBase64 && req.extraRequestedDocumentFileName
      ? [
          ...existingExtras,
          {
            id: `DOC-REING-${Date.now()}`,
            title: (
              req.extraRequestedDocumentTitle ||
              req.documentRequestNote ||
              'Documento de Reingresso'
            )
              .trim()
              .slice(0, 80),
            fileName: req.extraRequestedDocumentFileName,
            base64: req.extraRequestedDocumentBase64,
            uploadedAt: req.documentDeliveredAt || now,
            uploadedByName: req.fullName,
          },
        ]
      : existingExtras;

  const nextMember: Member = {
    ...existingMember,
    fullName: req.fullName || existingMember.fullName,
    birthDate: req.birthDate || existingMember.birthDate,
    gender: req.gender || existingMember.gender,
    identityCardNumber: req.identityCardNumber || existingMember.identityCardNumber,
    identityCardExpiryDate:
      (req.identityCardExpiryDate || '').trim() || existingMember.identityCardExpiryDate,
    phone: req.phone || existingMember.phone,
    email: req.email || existingMember.email,
    address: req.address || existingMember.address,
    category: finalCategory,
    unitOrTeam: finalUnit,
    emergencyContact: req.emergencyContact || existingMember.emergencyContact,
    bloodType: (req.bloodType || '').trim() || existingMember.bloodType,
    allergiesOrMedicalNotes:
      (req.allergiesOrMedicalNotes || '').trim() || existingMember.allergiesOrMedicalNotes,
    professionalCourse:
      (req.professionalCourse || '').trim() || existingMember.professionalCourse,
    investitureDate:
      finalCategory === 'embaixador' || finalCategory === 'lider'
        ? req.investitureDate || existingMember.investitureDate
        : existingMember.investitureDate,
    annualRenewalYear: currentYear,
    acceptedCommitment: req.acceptedCommitment ?? existingMember.acceptedCommitment,
    commitmentType: req.commitmentType ?? existingMember.commitmentType,
    commitmentAcceptedAt: req.commitmentAcceptedAt ?? existingMember.commitmentAcceptedAt ?? now,
    status: 'ativo',
    archiveReason: undefined,
    archivedAt: undefined,
    biDocumentFileName: req.biDocumentFileName || existingMember.biDocumentFileName,
    biDocumentBase64: req.biDocumentBase64 || existingMember.biDocumentBase64,
    photoDocumentFileName: req.photoDocumentFileName || existingMember.photoDocumentFileName,
    photoDocumentBase64: req.photoDocumentBase64 || existingMember.photoDocumentBase64,
    photoUrl:
      (req.photoDocumentBase64?.startsWith('data:image/')
        ? req.photoDocumentBase64
        : undefined) || existingMember.photoUrl,
    ...(extraDocAttachments.length > 0 ? { attachedDocuments: extraDocAttachments } : {}),
    documentationStatus: defaultDocStatus,
    missingDocumentsNote: resolvedMissingNote,
    documentationUpdatedAt: now,
    documentationUpdatedByName: overrides?.updatedByName || existingMember.documentationUpdatedByName,
    documentationUpdatedByRole: overrides?.updatedByRole || existingMember.documentationUpdatedByRole,
    enrollmentProtocol: req.protocolNumber,
    ...(overrides?.activePeriodId ? { lastReconfirmedPeriodId: overrides.activePeriodId, lastReconfirmedAt: now } : {}),
    updatedAt: now,
  };

  const { sanitized } = sanitizeMemberIntegrity(nextMember);
  return { success: true, member: sanitized };
}

/**
 * Reabre uma solicitação de inscrição recusada, retornando-a para a fase 'em_analise'
 * mantendo o protocolo original.
 */
export function reopenRejectedEnrollment(
  req: MemberEnrollmentRequest,
  reviewer: Pick<UserAccount, 'id' | 'name' | 'role'>,
  reason?: string,
  nowISO?: string
): { success: boolean; request?: MemberEnrollmentRequest; error?: string } {
  if (req.status !== 'rejeitado') {
    return {
      success: false,
      error: 'Apenas solicitações com estado Inscrição Recusada podem ser reabertas para análise.',
    };
  }

  const now = nowISO || getNowISOString();
  const cleanReason = (reason || '').trim();

  return {
    success: true,
    request: {
      ...req,
      status: 'em_analise',
      reopenedAt: now,
      reopenedByUserId: reviewer.id,
      reopenedByName: reviewer.name,
      reopenedByRole: reviewer.role as RoleType,
      reopenReason: cleanReason || undefined,
      underReviewStartedByUserId: reviewer.id,
      underReviewStartedByName: reviewer.name,
      underReviewStartedByRole: reviewer.role as RoleType,
      underReviewStartedAt: now,
      reviewedByUserId: undefined,
      reviewedByName: undefined,
      reviewedByRole: undefined,
      reviewedAt: undefined,
      decisionReason: undefined,
      secretaryApprovedByUserId: undefined,
      secretaryApprovedByName: undefined,
      secretaryApprovedByRole: undefined,
      secretaryApprovedAt: undefined,
      secretaryApprovalData: undefined,
      treasuryValidationStatus: undefined,
      treasuryValidatedAt: undefined,
      treasuryValidatedByUserId: undefined,
      treasuryValidatedByName: undefined,
      treasuryRejectionReason: undefined,
      directorDecision: undefined,
      directorDecisionByUserId: undefined,
      directorDecisionByName: undefined,
      directorDecisionByRole: undefined,
      directorDecisionAt: undefined,
      directorDecisionReason: undefined,
      reviewMessage: cleanReason
        ? `Inscrição reaberta para reanálise pela Secretaria: ${cleanReason}`
        : req.reviewMessage || 'Inscrição reaberta para reanálise pela Secretaria.',
    },
  };
}

export function generateNextCompletionCertificateNumber(
  existingCertificates: EnrollmentCompletionCertificate[],
  year: number
): string {
  const prefix = `CMP-${year}-`;
  const pattern = new RegExp(`^CMP-${year}-(\\d+)$`);
  let maxSeq = 0;
  for (const cert of existingCertificates || []) {
    const match = String(cert?.certificateNumber || cert?.id || '').match(pattern);
    if (match) {
      const seq = parseInt(match[1], 10);
      if (seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function buildEnrollmentCompletionCertificate(params: {
  type: EnrollmentCompletionCertificateType;
  member: Member;
  existingCertificates: EnrollmentCompletionCertificate[];
  year: number;
  enrollmentProtocol?: string;
  reconfirmationPeriodId?: string;
  reconfirmationPeriodLabel?: string;
  reconfirmationReviewId?: string;
  feeReceiptNumbers?: string[];
  feePaidAmountInCents?: number;
  isFeeExemptByDirector?: boolean;
  issuedAt?: string;
  validatedBy?: {
    id?: string;
    name?: string;
    role?: RoleType;
  };
  notes?: string;
}): EnrollmentCompletionCertificate {
  const issuedAt = params.issuedAt || getNowISOString();
  const certNumber = generateNextCompletionCertificateNumber(
    params.existingCertificates || [],
    params.year
  );
  const title =
    params.type === 'inscricao'
      ? 'Comprovativo de Inscrição Bem-Sucedida'
      : 'Comprovativo de Reconfirmação Bem-Sucedida';

  const cleanReceipts = (params.feeReceiptNumbers || []).filter(Boolean);

  return {
    id: certNumber,
    certificateNumber: certNumber,
    type: params.type,
    title,
    memberId: params.member.id,
    memberName: params.member.fullName,
    memberManualNumber: params.member.manualNumber,
    identityCardNumber: params.member.identityCardNumber,
    ...(params.member.birthDate ? { birthDate: params.member.birthDate } : {}),
    ...(params.member.gender ? { gender: params.member.gender } : {}),
    category: params.member.category,
    ...(params.member.unitOrTeam ? { unitOrTeam: params.member.unitOrTeam } : {}),
    ...(params.enrollmentProtocol || params.member.enrollmentProtocol
      ? { enrollmentProtocol: params.enrollmentProtocol || params.member.enrollmentProtocol }
      : {}),
    ...(params.reconfirmationPeriodId ? { reconfirmationPeriodId: params.reconfirmationPeriodId } : {}),
    ...(params.reconfirmationPeriodLabel
      ? { reconfirmationPeriodLabel: params.reconfirmationPeriodLabel }
      : {}),
    ...(params.reconfirmationReviewId ? { reconfirmationReviewId: params.reconfirmationReviewId } : {}),
    ...(cleanReceipts.length > 0 ? { feeReceiptNumbers: cleanReceipts } : {}),
    ...(typeof params.feePaidAmountInCents === 'number' && params.feePaidAmountInCents > 0
      ? { feePaidAmountInCents: params.feePaidAmountInCents }
      : {}),
    ...(params.isFeeExemptByDirector ? { isFeeExemptByDirector: true } : {}),
    issuedAt,
    ...(params.validatedBy?.id ? { validatedByUserId: params.validatedBy.id } : {}),
    ...(params.validatedBy?.name ? { validatedByName: params.validatedBy.name } : {}),
    ...(params.validatedBy?.role ? { validatedByRole: params.validatedBy.role } : {}),
    ...(params.notes ? { notes: params.notes } : {}),
  };
}

export function upsertEnrollmentCompletionCertificate(
  existingCertificates: EnrollmentCompletionCertificate[],
  nextCert: EnrollmentCompletionCertificate
): EnrollmentCompletionCertificate[] {
  const list = Array.isArray(existingCertificates) ? existingCertificates : [];
  const sameScopeIdx = list.findIndex((c) => {
    if (!c || c.type !== nextCert.type) return false;
    if (nextCert.type === 'inscricao') {
      if (nextCert.enrollmentProtocol && c.enrollmentProtocol) {
        return c.enrollmentProtocol === nextCert.enrollmentProtocol;
      }
      return c.memberId === nextCert.memberId && !c.enrollmentProtocol && !nextCert.enrollmentProtocol;
    }
    // reconfirmacao
    if (c.memberId !== nextCert.memberId) return false;
    if (nextCert.reconfirmationPeriodId && c.reconfirmationPeriodId) {
      return c.reconfirmationPeriodId === nextCert.reconfirmationPeriodId;
    }
    if (nextCert.reconfirmationReviewId && c.reconfirmationReviewId) {
      return c.reconfirmationReviewId === nextCert.reconfirmationReviewId;
    }
    return String(c.issuedAt || '').slice(0, 10) === String(nextCert.issuedAt || '').slice(0, 10);
  });

  if (sameScopeIdx === -1) {
    return [nextCert, ...list];
  }

  const prev = list[sameScopeIdx];
  const mergedReceipts = Array.from(
    new Set([...(prev.feeReceiptNumbers || []), ...(nextCert.feeReceiptNumbers || [])])
  );
  const updated: EnrollmentCompletionCertificate = {
    ...prev,
    ...nextCert,
    id: prev.id,
    certificateNumber: prev.certificateNumber,
    ...(mergedReceipts.length > 0 ? { feeReceiptNumbers: mergedReceipts } : {}),
    feePaidAmountInCents: nextCert.feePaidAmountInCents ?? prev.feePaidAmountInCents,
    isFeeExemptByDirector: nextCert.isFeeExemptByDirector || prev.isFeeExemptByDirector,
  };

  return list.map((item, idx) => (idx === sameScopeIdx ? updated : item));
}

export type EnrollmentIdentityPrecheckKind =
  | 'active_enrollment'
  | 'active_member'
  | 'inactive_member';

export interface EnrollmentIdentityPrecheckMatch {
  kind: EnrollmentIdentityPrecheckKind;
  label: string;
  status?: string;
  protocolNumber?: string;
  memberName?: string;
  memberManualNumber?: string;
  memberId?: string;
}

export interface EnrollmentIdentityPrecheckResult {
  biMatch: EnrollmentIdentityPrecheckMatch | null;
  phoneMatch: EnrollmentIdentityPrecheckMatch | null;
}

const ENROLLMENT_STATUS_SHORT_LABELS: Record<EnrollmentStatus, string> = {
  pendente: 'Pendente (aguardando análise)',
  em_analise: 'Em análise pela Secretaria',
  aguardando_tesouraria: 'Aguardando confirmação da Tesouraria',
  aguardando_diretor: 'Aguardando decisão do Diretor',
  aprovado: 'Aprovada e concluída',
  rejeitado: 'Rejeitada',
};

/**
 * Instant, privacy-safe pre-check for duplicate B.I. or phone numbers while
 * filling the enrollment form.
 * When `includePrivateDetails` is false (public self-enrollment), personal names
 * and member IDs are omitted from the returned label/fields.
 */
export function precheckEnrollmentIdentityMatch(params: {
  identityCardNumber?: string;
  phone?: string;
  members?: Member[];
  enrollmentRequests?: MemberEnrollmentRequest[];
  ignoreProtocolNumber?: string;
  includePrivateDetails?: boolean;
}): EnrollmentIdentityPrecheckResult {
  const {
    identityCardNumber,
    phone,
    members = [],
    enrollmentRequests = [],
    ignoreProtocolNumber,
    includePrivateDetails = false,
  } = params;

  const cleanIgnoreProto = String(ignoreProtocolNumber || '').trim().toUpperCase();
  const normBI = normalizeIdentityCardNumber(identityCardNumber);
  const normPhone = normalizePhoneForComparison(phone);

  let biMatch: EnrollmentIdentityPrecheckMatch | null = null;
  let phoneMatch: EnrollmentIdentityPrecheckMatch | null = null;

  const eligibleRequests = enrollmentRequests.filter((r) => {
    if (!r || r.status === 'rejeitado' || r.status === 'aprovado') return false;
    if (cleanIgnoreProto && String(r.protocolNumber || '').trim().toUpperCase() === cleanIgnoreProto) {
      return false;
    }
    return true;
  });

  if (normBI.length >= 6) {
    const reqMatch = eligibleRequests.find(
      (r) => normalizeIdentityCardNumber(r.identityCardNumber) === normBI
    );
    if (reqMatch) {
      const statusLabel = ENROLLMENT_STATUS_SHORT_LABELS[reqMatch.status] || reqMatch.status;
      biMatch = {
        kind: 'active_enrollment',
        status: reqMatch.status,
        ...(includePrivateDetails
          ? {
              protocolNumber: reqMatch.protocolNumber,
              memberName: reqMatch.fullName,
              memberManualNumber: reqMatch.manualNumber,
              label: `Já existe uma inscrição em curso: ${reqMatch.fullName} (${reqMatch.protocolNumber} · ${statusLabel}).`,
            }
          : {
              label: `Já existe uma solicitação de inscrição em curso com este B.I. (${statusLabel}). Consulte o estado antes de submeter novamente.`,
            }),
      };
    } else {
      const memberMatch = members.find(
        (m) => m && normalizeIdentityCardNumber(m.identityCardNumber) === normBI
      );
      if (memberMatch) {
        const isActive = memberMatch.status === 'ativo';
        biMatch = {
          kind: isActive ? 'active_member' : 'inactive_member',
          status: memberMatch.status,
          ...(includePrivateDetails
            ? {
                memberId: memberMatch.id,
                memberName: memberMatch.fullName,
                memberManualNumber: memberMatch.manualNumber,
                label: isActive
                  ? `Membro já ativo: ${memberMatch.fullName} (Nº ${memberMatch.manualNumber}).`
                  : `Registo anterior (${memberMatch.status}): ${memberMatch.fullName} (Nº ${memberMatch.manualNumber}) — poderá ser reativado como reingresso.`,
              }
            : {
                label: isActive
                  ? 'Este B.I. já pertence a um membro ativo. Utilize o separador Reconfirmação Anual ou contacte a Secretaria.'
                  : 'Identificámos um registo anterior com este B.I. Ao submeter, a Secretaria avaliará como pedido de reingresso.',
              }),
        };
      }
    }
  }

  if (normPhone.length >= 6) {
    const reqPhoneMatch = eligibleRequests.find((r) => arePhonesEquivalent(r.phone, phone));
    if (reqPhoneMatch) {
      const statusLabel =
        ENROLLMENT_STATUS_SHORT_LABELS[reqPhoneMatch.status] || reqPhoneMatch.status;
      phoneMatch = {
        kind: 'active_enrollment',
        status: reqPhoneMatch.status,
        ...(includePrivateDetails
          ? {
              protocolNumber: reqPhoneMatch.protocolNumber,
              memberName: reqPhoneMatch.fullName,
              memberManualNumber: reqPhoneMatch.manualNumber,
              label: `Telefone já usado em inscrição em curso: ${reqPhoneMatch.fullName} (${reqPhoneMatch.protocolNumber}).`,
            }
          : {
              label: `Este telefone já consta numa solicitação de inscrição em curso (${statusLabel}).`,
            }),
      };
    } else {
      const memberPhoneMatch = members.find((m) => m && arePhonesEquivalent(m.phone, phone));
      if (memberPhoneMatch) {
        const isActive = memberPhoneMatch.status === 'ativo';
        phoneMatch = {
          kind: isActive ? 'active_member' : 'inactive_member',
          status: memberPhoneMatch.status,
          ...(includePrivateDetails
            ? {
                memberId: memberPhoneMatch.id,
                memberName: memberPhoneMatch.fullName,
                memberManualNumber: memberPhoneMatch.manualNumber,
                label: isActive
                  ? `Telefone associado a membro ativo: ${memberPhoneMatch.fullName} (Nº ${memberPhoneMatch.manualNumber}).`
                  : `Telefone associado a registo anterior (${memberPhoneMatch.status}): ${memberPhoneMatch.fullName} (Nº ${memberPhoneMatch.manualNumber}).`,
              }
            : {
                label: isActive
                  ? 'Este telefone já está associado a um membro ativo do clube. Se for o mesmo número familiar, pode prosseguir.'
                  : 'Este telefone esteve associado a um registo anterior no clube.',
              }),
        };
      }
    }
  }

  return { biMatch, phoneMatch };
}

export const DEFAULT_PROTOCOL_WHATSAPP_TEMPLATE = [
  '*{clube}*',
  'Olá, {nome}!',
  '',
  'Dados da sua solicitação de inscrição:',
  'Protocolo: *{protocolo}*',
  'Matrícula prevista: *{matricula}*',
  'Estado atual: {estado}',
  '',
  'Consulte o estado em:',
  '{link}',
].join('\n');

export const PROTOCOL_WHATSAPP_PLACEHOLDERS = [
  { token: '{clube}', label: 'Nome do Clube' },
  { token: '{nome}', label: 'Nome do Candidato' },
  { token: '{protocolo}', label: 'Nº Protocolo' },
  { token: '{matricula}', label: 'Matrícula' },
  { token: '{estado}', label: 'Estado Atual' },
  { token: '{link}', label: 'Link de Consulta' },
] as const;

export function formatProtocolWhatsAppTemplate(
  template: string | undefined,
  params: {
    clubName?: string;
    fullName: string;
    protocolNumber: string;
    manualNumber?: string;
    status?: EnrollmentStatus;
    lookupUrl?: string;
  }
): string {
  const club = params.clubName?.trim() || "Clube de Embaixadores Pioneiros D'Alvorada";
  const statusLabel = params.status
    ? ENROLLMENT_STATUS_SHORT_LABELS[params.status] || params.status
    : 'Registada';
  const raw = template && template.trim() ? template : DEFAULT_PROTOCOL_WHATSAPP_TEMPLATE;

  const replacedLines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => {
      if (line.includes('{link}') && !params.lookupUrl?.trim()) return false;
      if (line.includes('{matricula}') && !params.manualNumber?.trim()) return false;
      return true;
    })
    .map((line) =>
      line
        .replace(/\{clube\}/g, club)
        .replace(/\{nome\}/g, params.fullName)
        .replace(/\{protocolo\}/g, params.protocolNumber)
        .replace(/\{matricula\}/g, params.manualNumber?.trim() || '')
        .replace(/\{estado\}/g, statusLabel)
        .replace(/\{link\}/g, params.lookupUrl?.trim() || '')
    );

  // Clean trailing label line if {link} was removed (e.g. "Consulte o estado em:")
  const cleanedLines = replacedLines.filter((line, idx) => {
    const trimmed = line.trim();
    if (!params.lookupUrl?.trim() && /consulte o estado em:?$/i.test(trimmed)) {
      const nextLine = replacedLines[idx + 1]?.trim();
      if (!nextLine) return false;
    }
    return true;
  });

  return cleanedLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function buildEnrollmentProtocolWhatsAppMessage(params: {
  clubName?: string;
  fullName: string;
  protocolNumber: string;
  manualNumber?: string;
  status?: EnrollmentStatus;
  lookupUrl?: string;
  template?: string;
}): string {
  return formatProtocolWhatsAppTemplate(params.template, params);
}

export function buildEnrollmentProtocolWhatsAppHref(params: {
  phone?: string;
  clubName?: string;
  fullName: string;
  protocolNumber: string;
  manualNumber?: string;
  status?: EnrollmentStatus;
  lookupUrl?: string;
  template?: string;
}): string | null {
  return buildWhatsAppHref(
    params.phone,
    buildEnrollmentProtocolWhatsAppMessage(params)
  );
}

export function buildEnrollmentCertificateWhatsAppMessage(params: {
  clubName?: string;
  memberName: string;
  certificateNumber: string;
  certificateType: EnrollmentCompletionCertificateType;
  memberManualNumber?: string;
  enrollmentProtocol?: string;
  statusLabel?: string;
  lookupUrl?: string;
}): string {
  const club = params.clubName?.trim() || "Clube de Embaixadores Pioneiros D'Alvorada";
  const docLabel =
    params.certificateType === 'inscricao'
      ? 'Comprovativo de Inscrição'
      : 'Comprovativo de Reconfirmação';
  const lines = [
    `*${club}*`,
    `Olá, ${params.memberName}!`,
    '',
    `O seu *${docLabel}* está disponível no sistema oficial.`,
    `Nº do Comprovativo: *${params.certificateNumber}*`,
    ...(params.enrollmentProtocol ? [`Protocolo: *${params.enrollmentProtocol}*`] : []),
    ...(params.memberManualNumber ? [`Matrícula: *${params.memberManualNumber}*`] : []),
    ...(params.statusLabel ? [`Estado: ${params.statusLabel}`] : []),
  ];
  if (params.lookupUrl?.trim()) {
    lines.push('', `Consulte ou baixe em:\n${params.lookupUrl.trim()}`);
  }
  return lines.join('\n');
}

export function buildEnrollmentCertificateWhatsAppHref(params: {
  phone?: string;
  clubName?: string;
  memberName: string;
  certificateNumber: string;
  certificateType: EnrollmentCompletionCertificateType;
  memberManualNumber?: string;
  enrollmentProtocol?: string;
  statusLabel?: string;
  lookupUrl?: string;
}): string | null {
  return buildWhatsAppHref(
    params.phone,
    buildEnrollmentCertificateWhatsAppMessage(params)
  );
}





