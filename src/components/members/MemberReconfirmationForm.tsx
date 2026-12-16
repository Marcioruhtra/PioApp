import React, { useState } from 'react';
import { AttachmentQualityStatus, Member, PaymentMethod } from '../../types';
import {
  buildQuickUnchangedReconfirmationInput,
  ENROLLMENT_PAYMENT_METHOD_OPTIONS,
  evaluateMemberReconfirmationPeriodLock,
  evaluateMemberTripartiteSemaphore,
  evaluateQuickReconfirmationEligibility,
  isAutoArchivedForNonReconfirmation,
  MemberReconfirmationInput,
  MemberRegistrationFormData,
  normalizeEnrollmentPaymentMethod,
} from '../../services/enrollmentService';
import { useClub } from '../../context/ClubContext';
import { MemberRegistrationForm } from './MemberRegistrationForm';
import {
  calculateMemberQuotaSummary,
  DEFAULT_QUOTA_FEE_ID,
  QUOTA_EXEMPTION_KIND_LABELS,
  resolveFeeTargetAccountDetail,
  resolveQuotaConfig,
} from '../../services/quotaService';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit3,
  FileCheck,
  FileText,
  HeartPulse,
  Loader2,
  MapPin,
  Phone,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  Zap,
} from 'lucide-react';
import {
  evaluateIdentityCardValidity,
  formatDateAO,
  formatDateTimeAO,
  getTodayISODate,
} from '../../utils/date';
import { formatKz } from '../../utils/currency';
import { processProofFile } from '../../utils/fileUpload';
import { analyzeFileQuality, AttachmentQualityReport } from '../../utils/attachmentQuality';
import { AttachmentQualityBadge } from '../common/AttachmentQualityBadge';

interface MemberReconfirmationFormProps {
  member: Member;
  currentPeriodId?: string;
  onSubmit: (
    data: MemberReconfirmationInput
  ) => Promise<{ success: boolean; error?: string }> | { success: boolean; error?: string };
  onCancel: () => void;
}

const CATEGORY_LABELS: Record<Member['category'], string> = {
  embaixador: 'Embaixador',
  lider: 'Líder',
  aspirante: 'Aspirante',
};

export const MemberReconfirmationForm: React.FC<MemberReconfirmationFormProps> = ({
  member,
  currentPeriodId,
  onSubmit,
  onCancel,
}) => {
  const { state } = useClub();
  const [viewMode, setViewMode] = useState<'summary' | 'edit'>('summary');
  const [isQuickSubmitting, setIsQuickSubmitting] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);

  const enrollmentFeeConfig = state.settings.enrollmentConfig;
  const activeAccounts = (state.accounts || []).filter((a) => a.active);
  const feeTargetDetail = resolveFeeTargetAccountDetail({
    feeDefinitionId: enrollmentFeeConfig?.enrollmentFeeDefinitionId,
    fees: state.fees,
    accounts: state.accounts,
    settings: state.settings,
    fallbackAccountId: enrollmentFeeConfig?.enrollmentFeeAccountId,
  });
  const defaultAccount =
    feeTargetDetail.account ||
    (enrollmentFeeConfig?.enrollmentFeeAccountId &&
      activeAccounts.find((a) => a.id === enrollmentFeeConfig.enrollmentFeeAccountId)) ||
    activeAccounts[0];

  const isFeeEnabled = Boolean(enrollmentFeeConfig?.enrollmentFeeEnabled);
  const isFeeRequired = Boolean(isFeeEnabled && enrollmentFeeConfig?.enrollmentFeeRequired);
  const alreadyFeeSettledThisPeriod = Boolean(
    isFeeEnabled &&
      (!currentPeriodId || member.reconfirmationFeePeriodId === currentPeriodId) &&
      (member.reconfirmationFeeStatus === 'confirmado' ||
        member.reconfirmationFeeStatus === 'isento_diretor')
  );
  const showFeeInSummary = isFeeEnabled && !alreadyFeeSettledThisPeriod;

  const activeQuotaCfg = resolveQuotaConfig(state.settings, state.fees || []);
  const quotaFeeId = activeQuotaCfg.activeQuotaFeeId || DEFAULT_QUOTA_FEE_ID;
  const quotaFeeDef = (state.fees || []).find((f) => f.id === quotaFeeId);
  const quotaSummary = calculateMemberQuotaSummary(
    member,
    activeQuotaCfg,
    state.fees || [],
    state.receipts || [],
    getTodayISODate(),
    state.quotaWaivers || [],
    state.quotaExemptions || []
  );
  const tripartiteSemaphore = evaluateMemberTripartiteSemaphore({
    member,
    settings: state.settings,
    fees: state.fees || [],
    receipts: state.receipts || [],
    quotaWaivers: state.quotaWaivers || [],
    quotaExemptions: state.quotaExemptions || [],
    quotaAgreements: state.quotaAgreements || [],
    paymentProofs: state.paymentProofs || [],
    reconfirmationRequests: state.reconfirmationRequests || [],
    todayISO: getTodayISODate(),
  });
  const hasOverdueQuotas = quotaSummary.balanceDueInCents > 0;
  const quotaTargetAccountDetail = resolveFeeTargetAccountDetail({
    feeDefinitionId: quotaFeeId,
    fees: state.fees,
    accounts: state.accounts,
    settings: state.settings,
  });
  const overdueQuotasPeriodsCount = Math.max(1, quotaSummary.remainingPeriods || 1);
  const overdueQuotasFeeTitle = quotaFeeDef?.title || 'Quota Institucional';
  const overdueQuotasPeriodLabel = `Quotas em Atraso (${overdueQuotasPeriodsCount} ${
    quotaSummary.frequency === 'mensal' ? 'mês/meses' : 'domingo(s)'
  })`;
  const overdueQuotasInfo = hasOverdueQuotas
    ? {
        amountInCents: quotaSummary.balanceDueInCents,
        periodsCount: overdueQuotasPeriodsCount,
        frequency: quotaSummary.frequency,
        feeDefinitionId: quotaFeeId,
        feeTitle: overdueQuotasFeeTitle,
        periodLabel: overdueQuotasPeriodLabel,
        targetAccountName: quotaTargetAccountDetail.account?.name,
      }
    : undefined;

  const [includeOverdueQuotas, setIncludeOverdueQuotas] = useState(false);
  const isCombinedQuotaSelected = Boolean(hasOverdueQuotas && includeOverdueQuotas);
  const showSummaryPaymentSection = showFeeInSummary || hasOverdueQuotas;
  const showSummaryPaymentControls = showFeeInSummary || isCombinedQuotaSelected;
  const isSummaryPaymentMandatory = Boolean(
    (showFeeInSummary && isFeeRequired) || isCombinedQuotaSelected
  );
  const summaryBaseFeeInCents = showFeeInSummary
    ? enrollmentFeeConfig?.enrollmentFeeAmountInCents || 0
    : 0;
  const summaryTotalPaymentInCents =
    summaryBaseFeeInCents +
    (isCombinedQuotaSelected ? quotaSummary.balanceDueInCents : 0);

  const [feeMode, setFeeMode] = useState<'pagar_agora' | 'numerario_presencial' | 'pagar_depois'>(
    'pagar_agora'
  );
  const [feeMethod, setFeeMethod] = useState<PaymentMethod>('transferencia_bancaria');
  const [feeDate, setFeeDate] = useState<string>(getTodayISODate());
  const [feeAccountId, setFeeAccountId] = useState<string>(defaultAccount?.id || '');
  const [feeAccountName, setFeeAccountName] = useState<string>(defaultAccount?.name || '');
  const [feeAttachmentFileName, setFeeAttachmentFileName] = useState<string>('');
  const [feeAttachmentBase64, setFeeAttachmentBase64] = useState<string>('');
  const [feeAttachmentQualityStatus, setFeeAttachmentQualityStatus] = useState<
    AttachmentQualityStatus | undefined
  >(undefined);
  const [feeAttachmentQualityNote, setFeeAttachmentQualityNote] = useState<string | undefined>(
    undefined
  );
  const [feeQualityReport, setFeeQualityReport] = useState<AttachmentQualityReport | null>(null);
  const [isProcessingFeeAttachment, setIsProcessingFeeAttachment] = useState(false);
  const [feeAttachmentError, setFeeAttachmentError] = useState<string | null>(null);
  const [feeNotes, setFeeNotes] = useState<string>('');

  const effectiveEnrollmentConfig =
    currentPeriodId && !state.settings.enrollmentConfig?.periodId
      ? {
          isOpen: true,
          ...(state.settings.enrollmentConfig || {}),
          periodId: currentPeriodId,
        }
      : state.settings.enrollmentConfig;
  const reconfirmationLock = evaluateMemberReconfirmationPeriodLock({
    member,
    enrollmentConfig: effectiveEnrollmentConfig,
    reconfirmationRequests: state.reconfirmationRequests,
  });
  const alreadyReconfirmedThisPeriod =
    reconfirmationLock.isLocked && reconfirmationLock.reason === 'already_reconfirmed';
  const biValidity = evaluateIdentityCardValidity(member.identityCardExpiryDate);
  const eligibility = evaluateQuickReconfirmationEligibility(member);

  const pendingReviewRequest = reconfirmationLock.pendingReviewRequest;

  const initialData: Partial<MemberRegistrationFormData> = {
    manualNumber: member.manualNumber,
    fullName: member.fullName,
    birthDate: member.birthDate,
    gender: member.gender,
    identityCardNumber: member.identityCardNumber,
    identityCardExpiryDate: member.identityCardExpiryDate || '',
    phone: member.phone,
    email: member.email,
    address: member.address,
    category: member.category,
    unitOrTeam: member.unitOrTeam,
    guardianName: member.guardianName,
    guardianPhone: member.guardianPhone,
    emergencyName: member.emergencyContact?.name,
    emergencyRelationship: member.emergencyContact?.relationship,
    emergencyPhone: member.emergencyContact?.phone,
    bloodType: member.bloodType,
    allergiesOrMedicalNotes: member.allergiesOrMedicalNotes,
    investitureDate: member.investitureDate,
    professionalCourse: member.professionalCourse,
    joinedDate: member.joinedDate,
    biDocumentFileName: member.biDocumentFileName,
    biDocumentBase64: member.biDocumentBase64,
    photoDocumentFileName: member.photoDocumentFileName,
    photoDocumentBase64: member.photoDocumentBase64,
    documentDeliveryMethod: 'anexar_digital',
    acceptedCommitment: member.acceptedCommitment,
    commitmentType: member.commitmentType,
  };

  const handleSummaryFeeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFeeAttachmentError(null);
    setIsProcessingFeeAttachment(true);
    try {
      const quality = await analyzeFileQuality(file, 'comprovativo');
      setFeeQualityReport(quality);
      if (quality.status === 'rejeitado') {
        setFeeAttachmentError(
          quality.blockingReason ||
            quality.summaryMessage ||
            'O ficheiro do comprovativo não tem legibilidade suficiente.'
        );
        setFeeAttachmentFileName('');
        setFeeAttachmentBase64('');
        setFeeAttachmentQualityStatus('rejeitado');
        setFeeAttachmentQualityNote(quality.summaryMessage);
        return;
      }
      const processed = await processProofFile(file);
      setFeeAttachmentFileName(processed.fileName || file.name);
      setFeeAttachmentBase64(processed.base64);
      setFeeAttachmentQualityStatus(quality.status);
      setFeeAttachmentQualityNote(quality.summaryMessage);
    } catch (err: any) {
      setFeeAttachmentError(err?.message || 'Erro ao processar o ficheiro do comprovativo.');
    } finally {
      setIsProcessingFeeAttachment(false);
    }
  };

  const handleQuickConfirm = async () => {
    if (reconfirmationLock.isLocked) {
      setQuickError(
        reconfirmationLock.message ||
          'Já realizou a sua reconfirmação neste período. Só é permitida uma reconfirmação por período aberto.'
      );
      return;
    }
    if (!eligibility.canQuickReconfirm || isQuickSubmitting) return;
    setQuickError(null);

    if (tripartiteSemaphore.requiresTreasuryConditioning && !isCombinedQuotaSelected) {
      setQuickError(
        `Reconfirmação condicionada pela Tesouraria: possui saldo em aberto (${formatKz(
          tripartiteSemaphore.balanceDueInCents
        )}) sem acordo parcelado ativo. Marque a liquidação conjunta das quotas em atraso ou regularize antes via Portal/Tesouraria.`
      );
      return;
    }

    if (showSummaryPaymentControls) {
      if (isSummaryPaymentMandatory && feeMode !== 'pagar_agora' && feeMode !== 'numerario_presencial') {
        setQuickError(
          isCombinedQuotaSelected
            ? 'Para liquidar as quotas em atraso em conjunto, selecione pagamento com comprovativo ou entrega em numerário na Tesouraria.'
            : 'A taxa de inscrição é obrigatória no ato da reconfirmação. Escolha pagamento digital com comprovativo ou entrega em numerário na Tesouraria.'
        );
        return;
      }
      if (feeMode === 'pagar_agora' && (!feeAttachmentBase64 || !feeAttachmentFileName)) {
        setQuickError(
          isCombinedQuotaSelected
            ? 'Anexe o comprovativo único do pagamento para concluir a reconfirmação.'
            : 'Anexe o comprovativo de pagamento da taxa de inscrição para concluir a reconfirmação.'
        );
        return;
      }
    }

    setIsQuickSubmitting(true);
    try {
      const basePayload = buildQuickUnchangedReconfirmationInput(member);
      const effectiveAccount = showFeeInSummary
        ? defaultAccount
        : quotaTargetAccountDetail.account || defaultAccount;
      const payload: MemberReconfirmationInput = showSummaryPaymentControls
        ? {
            ...basePayload,
            enrollmentFeePaymentMode: feeMode,
            enrollmentFeeDefinitionId: enrollmentFeeConfig?.enrollmentFeeDefinitionId,
            enrollmentFeeTitle:
              enrollmentFeeConfig?.enrollmentFeeTitle || 'Taxa de Inscrição (Reconfirmação)',
            enrollmentFeeAmountInCents: summaryBaseFeeInCents,
            includeOverdueQuotasInPayment: isCombinedQuotaSelected,
            overdueQuotasAmountInCents:
              isCombinedQuotaSelected && overdueQuotasInfo
                ? overdueQuotasInfo.amountInCents
                : undefined,
            overdueQuotasPeriodsCount:
              isCombinedQuotaSelected && overdueQuotasInfo
                ? overdueQuotasInfo.periodsCount
                : undefined,
            overdueQuotasFeeDefinitionId:
              isCombinedQuotaSelected && overdueQuotasInfo
                ? overdueQuotasInfo.feeDefinitionId
                : undefined,
            overdueQuotasFeeTitle:
              isCombinedQuotaSelected && overdueQuotasInfo
                ? overdueQuotasInfo.feeTitle
                : undefined,
            overdueQuotasPeriodLabel:
              isCombinedQuotaSelected && overdueQuotasInfo
                ? overdueQuotasInfo.periodLabel
                : undefined,
            enrollmentFeePaymentMethod:
              feeMode === 'numerario_presencial'
                ? 'numerario'
                : normalizeEnrollmentPaymentMethod(feeMethod),
            enrollmentFeePaymentDate: feeDate || getTodayISODate(),
            enrollmentFeeAccountId: showFeeInSummary
              ? feeAccountId || effectiveAccount?.id || ''
              : effectiveAccount?.id || feeAccountId || '',
            enrollmentFeeAccountName: showFeeInSummary
              ? feeAccountName || effectiveAccount?.name || ''
              : effectiveAccount?.name || feeAccountName || '',
            enrollmentFeeAttachmentFileName:
              feeMode === 'pagar_agora' ? feeAttachmentFileName : undefined,
            enrollmentFeeAttachmentBase64:
              feeMode === 'pagar_agora' ? feeAttachmentBase64 : undefined,
            enrollmentFeeAttachmentQualityStatus:
              feeMode === 'pagar_agora' ? feeAttachmentQualityStatus : undefined,
            enrollmentFeeAttachmentQualityNote:
              feeMode === 'pagar_agora' ? feeAttachmentQualityNote : undefined,
            enrollmentFeeNotes: feeNotes.trim() || undefined,
          }
        : basePayload;

      const res = await onSubmit(payload);
      if (!res.success) {
        setQuickError(
          res.error ||
            'Não foi possível concluir a reconfirmação rápida. Tente atualizar pelo formulário.'
        );
      }
    } catch (err: any) {
      setQuickError(err?.message || 'Erro inesperado ao submeter a reconfirmação em 1 clique.');
    } finally {
      setIsQuickSubmitting(false);
    }
  };

  const handleFormSubmit = async (data: MemberRegistrationFormData) => {
    if (reconfirmationLock.isLocked) {
      return {
        success: false,
        error:
          reconfirmationLock.message ||
          'Já realizou a sua reconfirmação neste período. Só é permitida uma reconfirmação por período aberto.',
      };
    }
    if (
      tripartiteSemaphore.requiresTreasuryConditioning &&
      !data.includeOverdueQuotasInPayment
    ) {
      return {
        success: false,
        error: `Reconfirmação condicionada pela Tesouraria: possui saldo de ${formatKz(
          tripartiteSemaphore.balanceDueInCents
        )} em aberto sem acordo parcelado ativo. Selecione a liquidação conjunta das quotas no pagamento ou regularize antes na Tesouraria.`,
      };
    }
    const reconfInput: MemberReconfirmationInput = {
      fullName: data.fullName,
      birthDate: data.birthDate,
      gender: data.gender,
      identityCardNumber: data.identityCardNumber,
      identityCardExpiryDate: data.identityCardExpiryDate,
      phone: data.phone,
      email: data.email,
      address: data.address,
      guardianName: data.guardianName,
      guardianPhone: data.guardianPhone,
      emergencyName: data.emergencyName,
      emergencyRelationship: data.emergencyRelationship,
      emergencyPhone: data.emergencyPhone,
      bloodType: data.bloodType,
      allergiesOrMedicalNotes: data.allergiesOrMedicalNotes,
      investitureDate: data.investitureDate,
      professionalCourse: data.professionalCourse,
      biDocumentFileName: data.biDocumentFileName,
      biDocumentBase64: data.biDocumentBase64,
      photoDocumentFileName: data.photoDocumentFileName,
      photoDocumentBase64: data.photoDocumentBase64,
      newAttachedDocuments: [],
      acceptedCommitment: data.acceptedCommitment,
      commitmentType: data.commitmentType,
      enrollmentFeePaymentMode: data.enrollmentFeePaymentMode,
      enrollmentFeeDefinitionId:
        data.enrollmentFeeDefinitionId || enrollmentFeeConfig?.enrollmentFeeDefinitionId,
      enrollmentFeeTitle:
        data.enrollmentFeeTitle ||
        enrollmentFeeConfig?.enrollmentFeeTitle ||
        'Taxa de Inscrição (Reconfirmação)',
      enrollmentFeeAmountInCents: showFeeInSummary
        ? data.enrollmentFeeAmountInCents || enrollmentFeeConfig?.enrollmentFeeAmountInCents
        : 0,
      includeOverdueQuotasInPayment: data.includeOverdueQuotasInPayment,
      overdueQuotasAmountInCents: data.overdueQuotasAmountInCents,
      overdueQuotasPeriodsCount: data.overdueQuotasPeriodsCount,
      overdueQuotasFeeDefinitionId: data.overdueQuotasFeeDefinitionId,
      overdueQuotasFeeTitle: data.overdueQuotasFeeTitle,
      overdueQuotasPeriodLabel: data.overdueQuotasPeriodLabel,
      enrollmentFeePaymentMethod: data.enrollmentFeePaymentMethod,
      enrollmentFeePaymentDate: data.enrollmentFeePaymentDate,
      enrollmentFeeAccountId: data.enrollmentFeeAccountId,
      enrollmentFeeAccountName: data.enrollmentFeeAccountName,
      enrollmentFeeAttachmentFileName: data.enrollmentFeeAttachmentFileName,
      enrollmentFeeAttachmentBase64: data.enrollmentFeeAttachmentBase64,
      enrollmentFeeAttachmentQualityStatus: data.enrollmentFeeAttachmentQualityStatus,
      enrollmentFeeAttachmentQualityNote: data.enrollmentFeeAttachmentQualityNote,
      enrollmentFeeNotes: data.enrollmentFeeNotes,
    };
    return await onSubmit(reconfInput);
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho informativo oficial */}
      <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-900 dark:text-blue-300 block">
              Reconfirmação de Membro Registado
            </span>
            <h4 className="text-sm font-black text-slate-900 dark:text-white">{member.fullName}</h4>
            <p className="text-[11px] text-slate-700 dark:text-slate-300 mt-0.5">
              Matrícula: <strong className="font-mono">{member.manualNumber}</strong> · Categoria:{' '}
              <strong>{CATEGORY_LABELS[member.category]}</strong> · Equipa:{' '}
              <strong>{member.unitOrTeam?.trim() || 'Sem Equipa'}</strong>
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                member.status === 'ativo'
                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700'
                  : member.status === 'arquivado'
                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 border-rose-300 dark:border-rose-700'
                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700'
              }`}
            >
              Estado atual:{' '}
              {member.status === 'ativo'
                ? 'Ativo'
                : isAutoArchivedForNonReconfirmation(member)
                ? 'Não Ativo (Arquivado sem Reconfirmação)'
                : member.status === 'arquivado'
                ? 'Não Ativo (Arquivado)'
                : 'Não Ativo (Inativo)'}
            </span>
            {alreadyReconfirmedThisPeriod && member.lastReconfirmedAt && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-3 h-3" />
                <span>Reconfirmado em {formatDateTimeAO(member.lastReconfirmedAt)}</span>
              </span>
            )}
          </div>
        </div>
        <p className="text-[11px] text-blue-950/90 dark:text-blue-200/90 leading-relaxed">
          {isAutoArchivedForNonReconfirmation(member)
            ? 'A sua ficha encontra-se arquivada automaticamente por falta de reconfirmação no período anterior. Confirme os seus dados em 1 clique (se nada mudou) ou atualize o formulário para iniciar a reativação.'
            : viewMode === 'summary'
            ? 'Confira o resumo dos seus dados abaixo. Se tudo estiver correto, conclua a reconfirmação em 1 clique.'
            : 'Utilize o formulário oficial abaixo para atualizar apenas os dados ou documentos que mudaram.'}
        </p>
      </div>

      {reconfirmationLock.isLocked ? (
        <div className="space-y-4">
          <div
            className={`p-4 rounded-xl border text-xs space-y-2 ${
              reconfirmationLock.reason === 'pending_review'
                ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200'
                : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-200'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {reconfirmationLock.reason === 'pending_review' ? (
                <Clock className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <h5 className="text-sm font-black">
                  {reconfirmationLock.reason === 'pending_review'
                    ? `Reconfirmação em Análise pela Secretaria (${pendingReviewRequest?.id || ''})`
                    : 'Reconfirmação Já Concluída Neste Período'}
                </h5>
                <p className="text-xs leading-relaxed">
                  {reconfirmationLock.message ||
                    'Só é permitida uma reconfirmação por período aberto.'}
                </p>
                {reconfirmationLock.reason === 'pending_review' && pendingReviewRequest && (
                  <p className="text-[11px] opacity-90">
                    Submetida em <strong>{formatDateTimeAO(pendingReviewRequest.submittedAt)}</strong> com{' '}
                    <strong>{pendingReviewRequest.changedFields.length} alteração(ões)</strong>. Aguarde a validação da Secretaria.
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      ) : (
        <>
          {alreadyFeeSettledThisPeriod && (
            <div className="p-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-200 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">
                  {member.reconfirmationFeeStatus === 'isento_diretor'
                    ? 'Taxa de Inscrição na Reconfirmação Atenuada (Dispensada pelo Diretor):'
                    : 'Taxa de Inscrição na Reconfirmação Confirmada pela Tesouraria:'}
                </span>{' '}
                Já não é necessário efetuar novo pagamento da taxa neste período de reconfirmação.
              </div>
            </div>
          )}

          {biValidity.isExpired && (
            <div className="p-3 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">B.I. Expirado:</span> O seu Bilhete de Identidade expirou em{' '}
                <strong>{formatDateAO(member.identityCardExpiryDate)}</strong>. Atualize a data de validade e anexe o documento renovado se já tiver tratado.
              </div>
            </div>
          )}

          {!biValidity.isExpired && biValidity.isExpiringSoon && (
            <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Aviso Preventivo do B.I.:</span> O seu B.I. vence em{' '}
                <strong>{formatDateAO(member.identityCardExpiryDate)}</strong> ({biValidity.label}). Pode concluir a reconfirmação em 1 clique agora, mas lembre-se de atualizar a ficha assim que renovar o documento.
              </div>
            </div>
          )}

          {/* Semáforo Tripartido: Secretaria · Tesouraria · Membro */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-900 dark:text-blue-400 shrink-0" />
                <span>Semáforo Tripartido de Prontidão</span>
              </div>
              <span
                className={`text-[11px] font-bold ${
                  tripartiteSemaphore.overallColor === 'green'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : tripartiteSemaphore.overallColor === 'amber'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {tripartiteSemaphore.overallLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                { key: 'Secretaria', data: tripartiteSemaphore.secretaria },
                { key: 'Tesouraria', data: tripartiteSemaphore.tesouraria },
                { key: 'Membro', data: tripartiteSemaphore.membro },
              ].map((pillar) => (
                <div
                  key={pillar.key}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {pillar.key}
                    </span>
                    <span
                      className={`text-[10px] font-bold ${
                        pillar.data.color === 'green'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : pillar.data.color === 'amber'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {pillar.data.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                    {pillar.data.detail}
                  </p>
                </div>
              ))}
            </div>

            {quotaSummary.activeExemption && (
              <div className="text-[11px] text-blue-900 dark:text-blue-300 pt-1 border-t border-slate-100 dark:border-slate-800 tabular-nums">
                Benefício ativo ({QUOTA_EXEMPTION_KIND_LABELS[quotaSummary.activeExemption.kind]}): poupança de{' '}
                <strong>{formatKz(quotaSummary.totalExemptionDiscountInCents)}</strong> neste ciclo (vigente até{' '}
                {formatDateAO(quotaSummary.activeExemption.endDate)}).
              </div>
            )}

            {tripartiteSemaphore.requiresTreasuryConditioning && (
              <div className="p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/35 text-amber-950 dark:text-amber-200 text-[11px]">
                <strong>Regularização exigida neste período:</strong> Saldo de{' '}
                <strong className="tabular-nums">{formatKz(tripartiteSemaphore.balanceDueInCents)}</strong> em aberto. Para concluir a reconfirmação sem bloqueio, ative a liquidação conjunta das quotas em atraso abaixo ou formalize um acordo parcelado na Tesouraria.
              </div>
            )}
          </div>

          {viewMode === 'summary' ? (
        <div className="space-y-4">
          {/* Bloco do Cartão-Resumo Visual */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-4 text-xs shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <h5 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wide">
                    Reconfirmação em 1 Clique · Conferência de Dados
                  </h5>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Verifique os dados registados atualmente na sua ficha oficial
                  </p>
                </div>
              </div>
              {alreadyReconfirmedThisPeriod && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Já Reconfirmado</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Identificação & B.I. */}
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-900 dark:text-blue-300 uppercase tracking-wider">
                  <User className="w-3.5 h-3.5" />
                  <span>Identificação &amp; B.I.</span>
                </div>
                <div className="space-y-1 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Nome Completo:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">{member.fullName || '—'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Nascimento / Sexo:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">
                      {member.birthDate ? formatDateAO(member.birthDate) : '—'} ·{' '}
                      {member.gender === 'F' ? 'Feminino' : 'Masculino'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Nº do B.I.:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white text-right">
                      {member.identityCardNumber || '—'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Validade do B.I.:</span>
                    <span
                      className={`font-semibold text-right ${
                        biValidity.isExpired
                          ? 'text-rose-700 dark:text-rose-400 font-bold'
                          : biValidity.isExpiringSoon
                          ? 'text-amber-700 dark:text-amber-400 font-bold'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {member.identityCardExpiryDate ? formatDateAO(member.identityCardExpiryDate) : 'Não preenchida'}
                      {biValidity.isExpired
                        ? ' (Expirado)'
                        : biValidity.isExpiringSoon
                        ? ` (${biValidity.label})`
                        : member.identityCardExpiryDate
                        ? ' (Válido)'
                        : ''}
                    </span>
                  </div>
                </div>
              </div>

              {/* Contactos & Morada */}
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-900 dark:text-blue-300 uppercase tracking-wider">
                  <Phone className="w-3.5 h-3.5" />
                  <span>Contactos &amp; Morada</span>
                </div>
                <div className="space-y-1 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Telefone Principal:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">{member.phone || '—'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">E-mail:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right break-all">{member.email || '—'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1 shrink-0">
                      <MapPin className="w-3 h-3" />
                      <span>Município / Bairro:</span>
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">{member.address || '—'}</span>
                  </div>
                </div>
              </div>

              {/* Contacto de Emergência */}
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-900 dark:text-blue-300 uppercase tracking-wider">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Contacto de Emergência</span>
                </div>
                <div className="space-y-1 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Nome do Contacto:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">
                      {member.emergencyContact?.name?.trim() || member.fullName || 'Contacto Próprio'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Relação / Parentesco:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">
                      {member.emergencyContact?.relationship?.trim() || 'Contacto Próprio'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Tel. Emergência:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">
                      {member.emergencyContact?.phone?.trim() || member.phone || '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Saúde, Carreira & Documentos */}
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-900 dark:text-blue-300 uppercase tracking-wider">
                  <HeartPulse className="w-3.5 h-3.5" />
                  <span>Saúde, Carreira &amp; Documentos</span>
                </div>
                <div className="space-y-1 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Alergias / Cuidados:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">
                      {member.allergiesOrMedicalNotes?.trim() || '—'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Grupo Sanguíneo:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">
                      {member.bloodType?.trim() || 'Não informado'}
                    </span>
                  </div>
                  {(member.category === 'embaixador' || member.category === 'lider') && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Data de Investidura:</span>
                      <span className="font-semibold text-slate-900 dark:text-white text-right">
                        {member.investitureDate ? formatDateAO(member.investitureDate) : 'Não preenchida'}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2 pt-0.5 border-t border-slate-200/70 dark:border-slate-700/70">
                    <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <FileCheck className="w-3 h-3" />
                      <span>Documentos Digitais:</span>
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">
                      {member.biDocumentBase64 || member.photoDocumentBase64
                        ? `${member.biDocumentBase64 ? 'B.I. anexado' : 'Sem B.I. digital'} · ${
                            member.photoDocumentBase64 ? 'Foto anexada' : 'Sem foto digital'
                          }`
                        : 'Entregues / Registados na Secretaria'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* SECÇÃO DE TAXA E/OU LIQUIDAÇÃO CONJUNTA COM QUOTAS NA RECONFIRMAÇÃO (1 CLIQUE) */}
            {showSummaryPaymentSection && (
              <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-slate-800/70 space-y-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Banknote className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      {showFeeInSummary
                        ? isCombinedQuotaSelected
                          ? 'Liquidação Conjunta: Taxa de Reconfirmação + Quotas em Atraso'
                          : 'Taxa de Inscrição na Reconfirmação'
                        : 'Quotas em Atraso · Liquidação na Reconfirmação'}
                    </span>
                  </div>
                  {showFeeInSummary && enrollmentFeeConfig && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                        isFeeRequired
                          ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-700'
                          : 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-700'
                      }`}
                    >
                      {isFeeRequired
                        ? 'Pagamento Obrigatório no Ato (Libera Login após Tesouraria)'
                        : 'Opcional no Ato (Ou Regularizar Depois)'}
                    </span>
                  )}
                </div>

                {hasOverdueQuotas && overdueQuotasInfo && (
                  <label
                    className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                      isCombinedQuotaSelected
                        ? 'bg-blue-50/90 dark:bg-blue-950/40 border-blue-400 dark:border-blue-700'
                        : 'bg-white dark:bg-slate-900/70 border-amber-300 dark:border-amber-700 hover:bg-amber-50/40 dark:hover:bg-slate-800'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isCombinedQuotaSelected}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setIncludeOverdueQuotas(checked);
                        if (checked && feeMode === 'pagar_depois') {
                          setFeeMode('pagar_agora');
                        }
                      }}
                      className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-900 focus:ring-blue-900 cursor-pointer"
                    />
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {showFeeInSummary
                            ? 'Liquidar Quotas em Atraso em Conjunto (1 único comprovativo)'
                            : 'Liquidar Quotas em Atraso juntamente com a Reconfirmação'}
                        </span>
                        <span className="font-mono font-black text-amber-800 dark:text-amber-300">
                          +{formatKz(overdueQuotasInfo.amountInCents)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        Dívida detetada:{' '}
                        <strong>
                          {overdueQuotasInfo.periodsCount}{' '}
                          {overdueQuotasInfo.frequency === 'mensal' ? 'mês/meses' : 'domingo(s)'}
                        </strong>{' '}
                        em atraso ({overdueQuotasInfo.feeTitle}).
                        {overdueQuotasInfo.targetAccountName
                          ? ` Crédito alocado para: ${overdueQuotasInfo.targetAccountName}.`
                          : ''}
                      </p>
                    </div>
                  </label>
                )}

                {showSummaryPaymentControls && (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3 bg-white dark:bg-slate-900/70 p-3 rounded-lg border border-emerald-200 dark:border-emerald-800/50">
                      <div className="space-y-1">
                        <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                          {showFeeInSummary && isCombinedQuotaSelected
                            ? 'Total Conjunto a Liquidar'
                            : showFeeInSummary
                            ? enrollmentFeeConfig?.enrollmentFeeTitle || 'Taxa de Inscrição'
                            : `${overdueQuotasFeeTitle} (${overdueQuotasPeriodsCount} período(s))`}
                        </div>
                        <div className="text-lg font-black text-emerald-800 dark:text-emerald-300 font-mono">
                          {formatKz(summaryTotalPaymentInCents)}
                        </div>
                        {showFeeInSummary && isCombinedQuotaSelected && overdueQuotasInfo && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            Taxa Base: <strong>{formatKz(summaryBaseFeeInCents)}</strong> + Quotas (
                            {overdueQuotasInfo.periodsCount}{' '}
                            {overdueQuotasInfo.frequency === 'mensal' ? 'mês/meses' : 'domingo(s)'}):{' '}
                            <strong>{formatKz(overdueQuotasInfo.amountInCents)}</strong>
                          </div>
                        )}
                      </div>
                      {(enrollmentFeeConfig?.enrollmentFeeAccountName ||
                        enrollmentFeeConfig?.enrollmentFeeAccountNumber) && (
                        <div className="text-left sm:text-right">
                          <div className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                            <Building2 className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                            <span>{enrollmentFeeConfig.enrollmentFeeAccountName || 'Conta do Clube'}</span>
                          </div>
                          {enrollmentFeeConfig.enrollmentFeeAccountNumber && (
                            <div className="font-mono text-[11px] font-bold text-blue-900 dark:text-blue-300 mt-0.5">
                              {enrollmentFeeConfig.enrollmentFeeAccountNumber}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {enrollmentFeeConfig?.enrollmentFeeInstructions && (
                      <p className="text-[11px] text-slate-700 dark:text-slate-300 bg-white/80 dark:bg-slate-900/50 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 leading-relaxed">
                        <strong>Instruções da Tesouraria:</strong>{' '}
                        {enrollmentFeeConfig.enrollmentFeeInstructions}
                      </p>
                    )}

                    {showFeeInSummary && isFeeRequired && (
                      <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200 text-[11px]">
                        <strong>Atenção ao Login:</strong> Como a taxa é obrigatória neste período, o seu acesso ao sistema com as suas credenciais permanecerá bloqueado até que o Tesoureiro aprove o comprovativo ou confirme o recebimento em numerário (ou o Diretor dispense o pagamento).
                      </div>
                    )}

                    {isSummaryPaymentMandatory ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setFeeAttachmentError(null);
                            setFeeMode('pagar_agora');
                          }}
                          className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                            feeMode === 'pagar_agora'
                              ? 'border-emerald-600 bg-emerald-100/70 dark:bg-emerald-900/30 text-emerald-950 dark:text-emerald-200 ring-1 ring-emerald-500'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-emerald-400'
                          }`}
                        >
                          <div className="font-bold flex items-center gap-1.5">
                            <CreditCard className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                            <span>Pagar agora e anexar comprovativo</span>
                          </div>
                          <p className="text-[11px] opacity-80 mt-0.5">
                            Transferência Bancária, Depósito ou Multicaixa Express com envio de talão.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setFeeAttachmentError(null);
                            setFeeMode('numerario_presencial');
                          }}
                          className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                            feeMode === 'numerario_presencial'
                              ? 'border-amber-600 bg-amber-50 dark:bg-amber-900/30 text-amber-950 dark:text-amber-200 ring-1 ring-amber-500'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-amber-400'
                          }`}
                        >
                          <div className="font-bold flex items-center gap-1.5">
                            <Banknote className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                            <span>Entregar em Numerário na Tesouraria</span>
                          </div>
                          <p className="text-[11px] opacity-80 mt-0.5">
                            Ficará pendente de confirmação presencial de entrega pelo Tesoureiro.
                          </p>
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setFeeAttachmentError(null);
                            setFeeMode('pagar_agora');
                          }}
                          className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                            feeMode === 'pagar_agora'
                              ? 'border-emerald-600 bg-emerald-100/70 dark:bg-emerald-900/30 text-emerald-950 dark:text-emerald-200 ring-1 ring-emerald-500'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-emerald-400'
                          }`}
                        >
                          <div className="font-bold flex items-center gap-1.5">
                            <CreditCard className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                            <span>Pagar agora e enviar comprovativo</span>
                          </div>
                          <p className="text-[11px] opacity-80 mt-0.5">
                            Segue diretamente para conferência em Comprovativos Reportados.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setFeeAttachmentError(null);
                            setFeeMode('pagar_depois');
                          }}
                          className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                            feeMode === 'pagar_depois'
                              ? 'border-blue-700 bg-blue-50 dark:bg-blue-900/30 text-blue-950 dark:text-blue-200 ring-1 ring-blue-600'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                          }`}
                        >
                          <div className="font-bold flex items-center gap-1.5">
                            <Banknote className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                            <span>Regularizar depois na Tesouraria</span>
                          </div>
                          <p className="text-[11px] opacity-80 mt-0.5">
                            Conclua a reconfirmação agora e regularize a taxa posteriormente.
                          </p>
                        </button>
                      </div>
                    )}

                    {feeMode === 'numerario_presencial' && (
                      <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-lg space-y-2.5 text-amber-950 dark:text-amber-200">
                        <p className="text-[11px] leading-relaxed">
                          Ao marcar esta opção, declara que entregará{' '}
                          <strong>{formatKz(summaryTotalPaymentInCents)}</strong>{' '}
                          em numerário diretamente ao Tesoureiro. A entrega aguardará confirmação presencial pelo Tesoureiro.
                        </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Data Prevista de Entrega
                        </label>
                        <input
                          type="date"
                          value={feeDate}
                          onChange={(e) => setFeeDate(e.target.value)}
                          className="w-full p-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Observação para o Tesoureiro (Opcional)
                        </label>
                        <input
                          type="text"
                          placeholder="Ex: Entregarei na reunião de sábado"
                          value={feeNotes}
                          onChange={(e) => setFeeNotes(e.target.value)}
                          className="w-full p-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {feeMode === 'pagar_agora' && (
                  <div className="space-y-3 pt-1">
                    {feeAttachmentError && (
                      <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 rounded-lg text-[11px] flex items-center gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                        <span>{feeAttachmentError}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
                          Método de Pagamento <span className="text-rose-500">*</span>
                        </label>
                        <select
                          value={normalizeEnrollmentPaymentMethod(feeMethod)}
                          onChange={(e) => setFeeMethod(e.target.value as PaymentMethod)}
                          className="w-full p-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg"
                        >
                          {ENROLLMENT_PAYMENT_METHOD_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
                          Data do Pagamento <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="date"
                          value={feeDate}
                          onChange={(e) => setFeeDate(e.target.value)}
                          className="w-full p-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg"
                        />
                      </div>
                    </div>

                    {activeAccounts.length > 0 && (
                      <div>
                        <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
                          Conta de Destino
                        </label>
                        {!showFeeInSummary &&
                        isCombinedQuotaSelected &&
                        quotaTargetAccountDetail.isLinkedToRubric &&
                        quotaTargetAccountDetail.account ? (
                          <div className="p-2 border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 rounded-lg text-xs text-blue-950 dark:text-blue-200">
                            <div className="font-bold">{quotaTargetAccountDetail.account.name}</div>
                            <div className="text-[10px] opacity-80">
                              Vinculada automaticamente à rubrica das quotas.
                            </div>
                          </div>
                        ) : showFeeInSummary &&
                          feeTargetDetail.isLinkedToRubric &&
                          feeTargetDetail.account ? (
                          <div className="p-2 border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 rounded-lg text-xs text-blue-950 dark:text-blue-200">
                            <div className="font-bold">{feeTargetDetail.account.name}</div>
                            <div className="text-[10px] opacity-80">
                              Vinculada automaticamente à rubrica da taxa.
                            </div>
                          </div>
                        ) : (
                          <select
                            value={feeAccountId}
                            onChange={(e) => {
                              const acc = activeAccounts.find((a) => a.id === e.target.value);
                              setFeeAccountId(e.target.value);
                              setFeeAccountName(acc?.name || '');
                            }}
                            className="w-full p-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg"
                          >
                            {activeAccounts.map((acc) => (
                              <option key={acc.id} value={acc.id}>
                                {acc.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
                        Comprovativo de Pagamento (Imagem ou PDF) <span className="text-rose-500">*</span>
                      </label>
                      {feeAttachmentBase64 ? (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg text-[11px] text-emerald-900 dark:text-emerald-200">
                            <span className="flex items-center gap-1.5 truncate font-semibold">
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{feeAttachmentFileName}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setFeeAttachmentFileName('');
                                setFeeAttachmentBase64('');
                                setFeeAttachmentQualityStatus(undefined);
                                setFeeAttachmentQualityNote(undefined);
                                setFeeQualityReport(null);
                              }}
                              className="p-1 text-rose-600 hover:text-rose-800 dark:text-rose-400"
                              title="Remover comprovativo"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {feeQualityReport && <AttachmentQualityBadge report={feeQualityReport} />}
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center p-3 border border-dashed border-slate-300 dark:border-slate-600 rounded-lg text-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-700/50 cursor-pointer bg-white dark:bg-slate-900/50">
                          {isProcessingFeeAttachment ? (
                            <Loader2 className="w-4 h-4 animate-spin text-emerald-700 dark:text-emerald-400" />
                          ) : (
                            <Upload className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                          )}
                          <span className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-300">
                            {isProcessingFeeAttachment
                              ? 'A processar comprovativo...'
                              : isCombinedQuotaSelected
                              ? 'Anexar Comprovativo Único (PDF, JPG, PNG)'
                              : 'Anexar Comprovativo da Taxa (PDF, JPG, PNG)'}
                          </span>
                          <input
                            type="file"
                            accept=".pdf,image/*"
                            onChange={handleSummaryFeeUpload}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                )}
                  </>
                )}
              </div>
            )}

            {!eligibility.canQuickReconfirm && eligibility.reason && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200 text-[11px] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Reconfirmação em 1 Clique indisponível neste momento: </span>
                  {eligibility.reason}
                </div>
              </div>
            )}

            {quickError && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200 text-[11px] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
                <span>{quickError}</span>
              </div>
            )}

            {/* Botões de Decisão em 1 Clique */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={onCancel}
                disabled={isQuickSubmitting}
                className="px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setQuickError(null);
                    setViewMode('edit');
                  }}
                  disabled={isQuickSubmitting}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                    !eligibility.canQuickReconfirm
                      ? 'bg-blue-900 hover:bg-blue-800 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-800 text-blue-900 dark:text-blue-200 border border-blue-300 dark:border-blue-700 hover:bg-blue-50 dark:hover:bg-slate-700'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Preciso atualizar algum dado</span>
                </button>

                <button
                  type="button"
                  onClick={handleQuickConfirm}
                  disabled={!eligibility.canQuickReconfirm || isQuickSubmitting}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isQuickSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>A reconfirmar...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {showSummaryPaymentControls
                          ? feeMode === 'numerario_presencial'
                            ? isCombinedQuotaSelected
                              ? 'Confirmar Dados e Declarar Numerário Conjunto'
                              : 'Confirmar Dados e Declarar Numerário'
                            : feeMode === 'pagar_agora'
                            ? isCombinedQuotaSelected && showFeeInSummary
                              ? 'Confirmar Dados e Enviar Taxa + Quotas'
                              : isCombinedQuotaSelected
                              ? 'Confirmar Dados e Enviar Quotas'
                              : 'Confirmar Dados e Enviar Taxa'
                            : 'Sim, os meus dados continuam iguais'
                          : 'Sim, os meus dados continuam iguais'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setViewMode('summary')}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 dark:text-blue-300 hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar ao Resumo Rápido (1 Clique)</span>
            </button>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Alterações submetidas seguem para validação da Secretaria
            </span>
          </div>

          <MemberRegistrationForm
            mode="self_enrollment"
            units={state.settings.units || []}
            initialData={initialData}
            initialCategory={member.category}
            enrollmentFeeConfig={enrollmentFeeConfig}
            accounts={state.accounts || []}
            fees={state.fees || []}
            hideEnrollmentFeeSection={alreadyFeeSettledThisPeriod}
            overdueQuotasInfo={overdueQuotasInfo}
            onSubmit={handleFormSubmit}
            onCancel={onCancel}
            submitLabel="Submeter Reconfirmação Atualizada"
          />
        </div>
      )}
        </>
      )}
    </div>
  );
};

