import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Building2,
  CreditCard,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  Lock,
  Paperclip,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  EnrollmentDocumentDeliveryMethod,
  EnrollmentEditScope,
  EnrollmentScheduleConfig,
  FeeDefinition,
  Member,
  MemberCategory,
  MemberEnrollmentRequest,
  PaymentMethod,
  TreasuryAccount,
} from '../../types';
import {
  calculateAgeYears,
  evaluateIdentityCardValidity,
  formatDateAO,
  generateManualNumber,
  getTodayISODate,
} from '../../utils/date';
import { formatKz } from '../../utils/currency';
import { downloadDocumentFile, processProofFile } from '../../utils/fileUpload';
import {
  analyzeFileQuality,
  AttachmentQualityReport,
} from '../../utils/attachmentQuality';
import {
  AttachmentQualityBadge,
  StoredQualityPill,
} from '../common/AttachmentQualityBadge';
import { DocumentViewerModal, ViewingDocumentPayload } from '../common/DocumentViewerModal';
import { PhonePrefixInput } from '../common/PhonePrefixInput';
import {
  ALL_ENROLLMENT_EDIT_SCOPES,
  ENROLLMENT_EDIT_SCOPE_LABELS,
  ENROLLMENT_PAYMENT_METHOD_OPTIONS,
  MemberRegistrationFormData,
  normalizeEnrollmentPaymentMethod,
  PERSONAL_COMMITMENT_TEXTS,
  precheckEnrollmentIdentityMatch,
  resolveMemberCommitmentType,
  validateRegistrationFields,
} from '../../services/enrollmentService';
import { resolveFeeTargetAccountDetail } from '../../services/quotaService';

interface UnitOption {
  id: string;
  name: string;
  leaderUserId?: string;
  active: boolean;
}

interface MemberRegistrationFormProps {
  mode: 'secretary' | 'self_enrollment';
  units: UnitOption[];
  onSubmit: (
    data: MemberRegistrationFormData
  ) =>
    | Promise<{ success: boolean; error?: string }>
    | { success: boolean; error?: string };
  onCancel: () => void;
  initialCategory?: MemberCategory;
  initialData?: Partial<MemberRegistrationFormData>;
  isResubmission?: boolean;
  allowedEditScopes?: EnrollmentEditScope[];
  candidateEditNote?: string;
  submitLabel?: string;
  enrollmentFeeConfig?: EnrollmentScheduleConfig;
  accounts?: TreasuryAccount[];
  fees?: FeeDefinition[];
  hideEnrollmentFeeSection?: boolean;
  overdueQuotasInfo?: {
    amountInCents: number;
    periodsCount: number;
    frequency: 'domingo' | 'mensal';
    feeDefinitionId: string;
    feeTitle: string;
    periodLabel: string;
    targetAccountName?: string;
  };
  existingMembers?: Member[];
  existingEnrollmentRequests?: MemberEnrollmentRequest[];
  ignoreProtocolNumber?: string;
  onOpenStatusLookup?: () => void;
}

const createEmptyFormData = (
  defaultCategory: MemberCategory,
  mode: 'secretary' | 'self_enrollment',
  enrollmentFeeConfig?: EnrollmentScheduleConfig,
  accounts?: TreasuryAccount[],
  fees?: FeeDefinition[]
): MemberRegistrationFormData => {
  const targetDetail = resolveFeeTargetAccountDetail({
    feeDefinitionId: enrollmentFeeConfig?.enrollmentFeeDefinitionId,
    fees,
    accounts,
    fallbackAccountId: enrollmentFeeConfig?.enrollmentFeeAccountId,
  });
  const defaultAccount =
    targetDetail.account ||
    (enrollmentFeeConfig?.enrollmentFeeAccountId &&
      accounts?.find((a) => a.id === enrollmentFeeConfig.enrollmentFeeAccountId)) ||
    accounts?.find((a) => a.active) ||
    accounts?.[0];

  return {
    manualNumber: '',
    fullName: '',
    birthDate: '',
    gender: 'M',
    identityCardNumber: '',
    identityCardExpiryDate: '',
    phone: '',
    email: '',
    address: '',
    category: defaultCategory,
    unitOrTeam: '',
    guardianName: '',
    guardianPhone: '',
    emergencyName: '',
    emergencyRelationship: '',
    emergencyPhone: '',
    bloodType: '',
    allergiesOrMedicalNotes: '',
    investitureDate: '',
    professionalCourse: '',
    joinedDate:
      mode === 'secretary' && defaultCategory !== 'aspirante'
        ? getTodayISODate()
        : '',
    documentDeliveryMethod: mode === 'self_enrollment' ? '' : 'presencial',
    biDocumentFileName: '',
    biDocumentBase64: '',
    biQualityStatus: undefined,
    biQualityNote: undefined,
    photoDocumentFileName: '',
    photoDocumentBase64: '',
    photoQualityStatus: undefined,
    photoQualityNote: undefined,
    enrollmentFeePaymentMode: enrollmentFeeConfig?.enrollmentFeeEnabled
      ? enrollmentFeeConfig.enrollmentFeeRequired
        ? 'pagar_agora'
        : undefined
      : undefined,
    enrollmentFeeDefinitionId:
      enrollmentFeeConfig?.enrollmentFeeDefinitionId || 'FEE-INSCRICAO',
    enrollmentFeeTitle:
      enrollmentFeeConfig?.enrollmentFeeTitle || 'Taxa de Inscrição',
    enrollmentFeeAmountInCents: enrollmentFeeConfig?.enrollmentFeeAmountInCents || 0,
    enrollmentFeePaymentMethod: 'transferencia_bancaria',
    enrollmentFeePaymentDate: getTodayISODate(),
    enrollmentFeeAccountId:
      defaultAccount?.id || enrollmentFeeConfig?.enrollmentFeeAccountId || '',
    enrollmentFeeAccountName:
      defaultAccount?.name || enrollmentFeeConfig?.enrollmentFeeAccountName || '',
    enrollmentFeeAttachmentFileName: '',
    enrollmentFeeAttachmentBase64: '',
    enrollmentFeeAttachmentQualityStatus: undefined,
    enrollmentFeeAttachmentQualityNote: undefined,
    enrollmentFeeNotes: '',
    enrollmentFeeLinkedProofId: '',
    acceptedCommitment: false,
    commitmentType: undefined,
  };
};

export const MemberRegistrationForm: React.FC<MemberRegistrationFormProps> = ({
  mode,
  units,
  onSubmit,
  onCancel,
  initialCategory,
  initialData,
  isResubmission = false,
  allowedEditScopes,
  candidateEditNote,
  submitLabel,
  enrollmentFeeConfig,
  accounts = [],
  fees: _fees = [],
  hideEnrollmentFeeSection = false,
  overdueQuotasInfo,
  existingMembers,
  existingEnrollmentRequests,
  ignoreProtocolNumber,
  onOpenStatusLookup,
}) => {
  const defaultCategory: MemberCategory =
    initialCategory ||
    initialData?.category ||
    (mode === 'self_enrollment' ? 'aspirante' : 'embaixador');

  const isScopedEdit = Array.isArray(allowedEditScopes) && allowedEditScopes.length > 0;
  const activeScopes = isScopedEdit ? allowedEditScopes : ALL_ENROLLMENT_EDIT_SCOPES;
  const canEditScope = (scope: EnrollmentEditScope) => activeScopes.includes(scope);

  const canEditIdentificacao = canEditScope('identificacao');
  const canEditContactos = canEditScope('contactos');
  const canEditEmergencia = canEditScope('encarregado_emergencia');
  const canEditCategoriaSaude = canEditScope('categoria_saude');
  const canEditDocumentos = canEditScope('documentos');

  const enrollmentFeeTargetDetail = resolveFeeTargetAccountDetail({
    feeDefinitionId: enrollmentFeeConfig?.enrollmentFeeDefinitionId,
    fees: _fees,
    accounts,
    fallbackAccountId: enrollmentFeeConfig?.enrollmentFeeAccountId,
  });

  const [formData, setFormData] = useState<MemberRegistrationFormData>(() => {
    const empty = createEmptyFormData(defaultCategory, mode, enrollmentFeeConfig, accounts, _fees);
    if (!initialData) return empty;
    return {
      ...empty,
      ...initialData,
      category: initialData.category || empty.category,
      gender: initialData.gender || empty.gender,
      documentDeliveryMethod:
        initialData.documentDeliveryMethod || empty.documentDeliveryMethod,
      enrollmentFeePaymentMode:
        initialData.enrollmentFeePaymentMode ?? empty.enrollmentFeePaymentMode,
      enrollmentFeeDefinitionId:
        initialData.enrollmentFeeDefinitionId || empty.enrollmentFeeDefinitionId,
      enrollmentFeeTitle:
        initialData.enrollmentFeeTitle || empty.enrollmentFeeTitle,
      enrollmentFeeAmountInCents:
        initialData.enrollmentFeeAmountInCents || empty.enrollmentFeeAmountInCents,
      enrollmentFeeAccountId:
        initialData.enrollmentFeeAccountId || empty.enrollmentFeeAccountId,
      enrollmentFeeAccountName:
        initialData.enrollmentFeeAccountName || empty.enrollmentFeeAccountName,
      enrollmentFeePaymentMethod:
        initialData.enrollmentFeePaymentMode === 'numerario_presencial'
          ? 'numerario'
          : normalizeEnrollmentPaymentMethod(
              initialData.enrollmentFeePaymentMethod || empty.enrollmentFeePaymentMethod
            ),
      enrollmentFeePaymentDate:
        initialData.enrollmentFeePaymentDate || empty.enrollmentFeePaymentDate,
    };
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isProcessingAttachment, setIsProcessingAttachment] = useState<
    'bi' | 'photo' | 'fee' | null
  >(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [feeAttachmentError, setFeeAttachmentError] = useState<string | null>(null);
  const [biQualityReport, setBiQualityReport] = useState<AttachmentQualityReport | null>(null);
  const [photoQualityReport, setPhotoQualityReport] = useState<AttachmentQualityReport | null>(null);
  const [feeProofQualityReport, setFeeProofQualityReport] = useState<AttachmentQualityReport | null>(null);
  const [previewDoc, setPreviewDoc] = useState<ViewingDocumentPayload | null>(null);

  const biValidity = evaluateIdentityCardValidity(formData.identityCardExpiryDate);
  const identityPrecheck = useMemo(
    () =>
      precheckEnrollmentIdentityMatch({
        identityCardNumber: formData.identityCardNumber,
        phone: formData.phone,
        members: existingMembers,
        enrollmentRequests: existingEnrollmentRequests,
        ignoreProtocolNumber,
        includePrivateDetails: mode === 'secretary',
      }),
    [
      formData.identityCardNumber,
      formData.phone,
      existingMembers,
      existingEnrollmentRequests,
      ignoreProtocolNumber,
      mode,
    ]
  );
  const candidateAge = calculateAgeYears(formData.birthDate);
  const isMinorCandidate = candidateAge !== null && candidateAge < 18;
  const hasOverdueQuotasOption =
    mode === 'self_enrollment' &&
    Boolean(overdueQuotasInfo && overdueQuotasInfo.amountInCents > 0);
  const isBaseFeeVisible =
    mode === 'self_enrollment' &&
    Boolean(enrollmentFeeConfig?.enrollmentFeeEnabled) &&
    !hideEnrollmentFeeSection;
  const showIntegratedFeeSection = isBaseFeeVisible || hasOverdueQuotasOption;
  const isOverdueQuotasIncluded = Boolean(
    hasOverdueQuotasOption && formData.includeOverdueQuotasInPayment
  );
  const baseFeeAmountInCents = isBaseFeeVisible
    ? formData.enrollmentFeeAmountInCents ||
      enrollmentFeeConfig?.enrollmentFeeAmountInCents ||
      0
    : 0;
  const combinedPaymentTotalInCents =
    baseFeeAmountInCents +
    (isOverdueQuotasIncluded && overdueQuotasInfo ? overdueQuotasInfo.amountInCents : 0);
  const showPaymentControls = isBaseFeeVisible || isOverdueQuotasIncluded;
  const isPaymentChoiceMandatory = Boolean(
    (isBaseFeeVisible && enrollmentFeeConfig?.enrollmentFeeRequired) ||
      isOverdueQuotasIncluded
  );

  const handleRegBirthDateChange = (dateVal: string) => {
    const autoNumber = generateManualNumber(formData.identityCardNumber, dateVal);
    const prevType = formData.birthDate
      ? resolveMemberCommitmentType(formData.birthDate, formData.commitmentType)
      : undefined;
    const nextType = dateVal ? resolveMemberCommitmentType(dateVal) : undefined;
    setFormData((prev) => ({
      ...prev,
      birthDate: dateVal,
      manualNumber: autoNumber,
      commitmentType: nextType,
      acceptedCommitment:
        prevType && nextType && prevType === nextType ? prev.acceptedCommitment : false,
    }));
  };

  const handleRegBIChange = (biVal: string) => {
    const autoNumber = generateManualNumber(biVal, formData.birthDate);
    setFormData((prev) => ({
      ...prev,
      identityCardNumber: biVal,
      manualNumber: autoNumber,
    }));
  };

  const handleCategoryChange = (nextCategory: MemberCategory) => {
    setFormData((prev) => ({
      ...prev,
      category: nextCategory,
      investitureDate: nextCategory === 'aspirante' ? '' : prev.investitureDate,
      joinedDate:
        mode === 'secretary' && nextCategory !== 'aspirante'
          ? prev.joinedDate || getTodayISODate()
          : '',
    }));
  };

  const handleAttachmentUpload = async (
    target: 'bi' | 'photo' | 'fee',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (target === 'fee') {
      setFeeAttachmentError(null);
    } else {
      setAttachmentError(null);
    }
    setFormError(null);
    setIsProcessingAttachment(target);
    try {
      const slot =
        target === 'bi' ? 'bi' : target === 'photo' ? 'foto' : 'comprovativo';
      const qualityReport = await analyzeFileQuality(file, slot);

      if (target === 'bi') {
        setBiQualityReport(qualityReport);
      } else if (target === 'photo') {
        setPhotoQualityReport(qualityReport);
      } else {
        setFeeProofQualityReport(qualityReport);
      }

      if (qualityReport.status === 'rejeitado') {
        const msg =
          qualityReport.blockingReason ||
          qualityReport.summaryMessage ||
          'O ficheiro selecionado não atingiu os requisitos mínimos de legibilidade.';
        if (target === 'fee') {
          setFeeAttachmentError(msg);
          setFormData((prev) => ({
            ...prev,
            enrollmentFeeAttachmentFileName: '',
            enrollmentFeeAttachmentBase64: '',
            enrollmentFeeAttachmentQualityStatus: 'rejeitado',
            enrollmentFeeAttachmentQualityNote: msg,
          }));
        } else {
          setAttachmentError(msg);
          if (target === 'bi') {
            setFormData((prev) => ({
              ...prev,
              biDocumentFileName: '',
              biDocumentBase64: '',
              biQualityStatus: 'rejeitado',
              biQualityNote: msg,
            }));
          } else {
            setFormData((prev) => ({
              ...prev,
              photoDocumentFileName: '',
              photoDocumentBase64: '',
              photoQualityStatus: 'rejeitado',
              photoQualityNote: msg,
            }));
          }
        }
        e.target.value = '';
        return;
      }

      const processed = await processProofFile(file);
      if (target === 'bi') {
        setFormData((prev) => ({
          ...prev,
          biDocumentFileName: processed.fileName,
          biDocumentBase64: processed.base64,
          biQualityStatus: qualityReport.status,
          biQualityNote: qualityReport.summaryMessage,
        }));
      } else if (target === 'photo') {
        setFormData((prev) => ({
          ...prev,
          photoDocumentFileName: processed.fileName,
          photoDocumentBase64: processed.base64,
          photoQualityStatus: qualityReport.status,
          photoQualityNote: qualityReport.summaryMessage,
        }));
      } else {
        setFormData((prev) => ({
          ...prev,
          enrollmentFeeAttachmentFileName: processed.fileName,
          enrollmentFeeAttachmentBase64: processed.base64,
          enrollmentFeeAttachmentQualityStatus: qualityReport.status,
          enrollmentFeeAttachmentQualityNote: qualityReport.summaryMessage,
        }));
      }
    } catch (err: any) {
      const message = err?.message || 'Erro ao processar o ficheiro selecionado.';
      if (target === 'fee') {
        setFeeAttachmentError(message);
      } else {
        setAttachmentError(message);
      }
      e.target.value = '';
    } finally {
      setIsProcessingAttachment(null);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const autoManualNumber = generateManualNumber(
      formData.identityCardNumber,
      formData.birthDate
    );

    const resolvedFeeAccount =
      accounts.find((a) => a.id === formData.enrollmentFeeAccountId) ||
      accounts.find((a) => a.active) ||
      accounts[0];

    const normalizedPayload: MemberRegistrationFormData = {
      ...formData,
      manualNumber:
        mode === 'secretary'
          ? formData.manualNumber || autoManualNumber
          : autoManualNumber,
      unitOrTeam: mode === 'secretary' ? formData.unitOrTeam : '',
      joinedDate:
        mode === 'secretary' && formData.category !== 'aspirante'
          ? formData.joinedDate
          : '',
      investitureDate:
        formData.category === 'embaixador' || formData.category === 'lider'
          ? formData.investitureDate
          : '',
      enrollmentFeeAmountInCents: isBaseFeeVisible
        ? formData.enrollmentFeeAmountInCents ||
          enrollmentFeeConfig?.enrollmentFeeAmountInCents ||
          0
        : 0,
      includeOverdueQuotasInPayment: isOverdueQuotasIncluded,
      overdueQuotasAmountInCents:
        isOverdueQuotasIncluded && overdueQuotasInfo
          ? overdueQuotasInfo.amountInCents
          : undefined,
      overdueQuotasPeriodsCount:
        isOverdueQuotasIncluded && overdueQuotasInfo
          ? overdueQuotasInfo.periodsCount
          : undefined,
      overdueQuotasFeeDefinitionId:
        isOverdueQuotasIncluded && overdueQuotasInfo
          ? overdueQuotasInfo.feeDefinitionId
          : undefined,
      overdueQuotasFeeTitle:
        isOverdueQuotasIncluded && overdueQuotasInfo
          ? overdueQuotasInfo.feeTitle
          : undefined,
      overdueQuotasPeriodLabel:
        isOverdueQuotasIncluded && overdueQuotasInfo
          ? overdueQuotasInfo.periodLabel
          : undefined,
      enrollmentFeeAccountId:
        formData.enrollmentFeeAccountId || resolvedFeeAccount?.id || '',
      enrollmentFeeAccountName:
        resolvedFeeAccount?.name ||
        formData.enrollmentFeeAccountName ||
        enrollmentFeeConfig?.enrollmentFeeAccountName ||
        '',
      enrollmentFeePaymentMethod:
        formData.enrollmentFeePaymentMode === 'numerario_presencial'
          ? 'numerario'
          : normalizeEnrollmentPaymentMethod(formData.enrollmentFeePaymentMethod),
      commitmentType: resolveMemberCommitmentType(formData.birthDate),
    };

    const validation = validateRegistrationFields(normalizedPayload, mode, {
      enrollmentConfig: isBaseFeeVisible ? enrollmentFeeConfig : undefined,
      requireEnrollmentFeeCheck: isBaseFeeVisible,
    });
    if (!validation.valid) {
      setFormError(validation.error || 'Preencha todos os campos obrigatórios.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await onSubmit(normalizedPayload);
      if (result.success) {
        setFormData(
          createEmptyFormData(defaultCategory, mode, enrollmentFeeConfig, accounts)
        );
        setBiQualityReport(null);
        setPhotoQualityReport(null);
        setFeeProofQualityReport(null);
      } else {
        setFormError(
          result.error ||
            (mode === 'self_enrollment'
              ? 'Erro ao submeter solicitação de inscrição.'
              : 'Erro ao registar membro.')
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputBaseClass =
    'w-full p-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:ring-1 focus:ring-blue-900 dark:focus:ring-blue-400 disabled:opacity-60 disabled:bg-slate-100 dark:disabled:bg-slate-900 disabled:cursor-not-allowed';

  return (
    <form onSubmit={handleFormSubmit} className="space-y-6">
      {isResubmission && (
        <div className="p-3.5 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-lg text-xs text-blue-950 dark:text-blue-200 space-y-1">
          <div className="font-bold flex items-center gap-1.5">
            <RefreshCw className="w-4 h-4 text-blue-800 dark:text-blue-400" />
            <span>Refazer Inscrição · Reutilizar Dados e Atualizar Uploads</span>
          </div>
          <p>
            Os seus dados anteriores foram carregados automaticamente. Pode alterá-los e, se desejar, substituir os documentos anexados (B.I. e Fotografia) antes de submeter novamente para a Secretaria.
          </p>
        </div>
      )}

      {isScopedEdit && (
        <div className="p-3.5 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-lg text-xs text-indigo-950 dark:text-indigo-200 space-y-1.5">
          <div className="font-bold flex items-center gap-1.5">
            <Lock className="w-4 h-4 text-indigo-800 dark:text-indigo-400" />
            <span>Edição Controlada pela Secretaria · Campos Autorizados</span>
          </div>
          <p>
            Apenas as secções autorizadas pelo responsável pela análise podem ser alteradas agora:{' '}
            <strong>
              {activeScopes.map((s) => ENROLLMENT_EDIT_SCOPE_LABELS[s]).join(' · ')}
            </strong>.
          </p>
          {candidateEditNote && (
            <p className="pt-1 border-t border-indigo-200 dark:border-indigo-800">
              <strong>Orientação da Secretaria:</strong> "{candidateEditNote}"
            </p>
          )}
        </div>
      )}

      {formError && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 rounded-lg text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <span>{formError}</span>
        </div>
      )}

      {/* SECÇÃO 1: IDENTIFICAÇÃO CIVIL */}
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Identificação Civil & Matrícula
          </h4>
          {isScopedEdit && !canEditIdentificacao && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
              <Lock className="w-3 h-3" />
              Protegido pela Secretaria
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          {mode === 'secretary' && (
            <div>
              <div className="flex items-center justify-between gap-1 mb-1">
                <label className="block text-slate-700 dark:text-slate-200 font-semibold">
                  Nº de Matrícula <span className="text-rose-500">*</span>
                </label>
                <span className="text-[10px] text-blue-900 dark:text-blue-300 font-mono font-bold bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 rounded border border-blue-200 dark:border-blue-800">
                  Automático: EBX-XXXMMAA
                </span>
              </div>
              <input
                type="text"
                placeholder="Gerado automático (EBX-XXXMMAA)"
                value={formData.manualNumber}
                readOnly
                disabled
                className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded font-mono font-bold bg-slate-100 dark:bg-slate-900 text-blue-900 dark:text-blue-300 cursor-not-allowed"
                required
              />
            </div>
          )}

          <div className={mode === 'secretary' ? 'sm:col-span-2' : 'sm:col-span-3'}>
            <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
              Nome Completo <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="Nome completo de registo civil"
              value={formData.fullName}
              onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
              disabled={!canEditIdentificacao}
              className={inputBaseClass}
              required
            />
          </div>

          <div>
            <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
              Data de Nascimento <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              value={formData.birthDate}
              onChange={(e) => handleRegBirthDateChange(e.target.value)}
              disabled={!canEditIdentificacao}
              className={inputBaseClass}
              required
            />
          </div>

          <div>
            <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
              Género <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.gender}
              onChange={(e) =>
                setFormData({ ...formData, gender: e.target.value as 'M' | 'F' })
              }
              disabled={!canEditIdentificacao}
              className={inputBaseClass}
              required
            >
              <option value="M">Masculino</option>
              <option value="F">Feminino</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
              Bilhete de Identidade (B.I.) <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="007849312LA041"
              value={formData.identityCardNumber}
              onChange={(e) => handleRegBIChange(e.target.value)}
              disabled={!canEditIdentificacao}
              className={`${inputBaseClass} font-mono uppercase`}
              required
            />
            {identityPrecheck.biMatch && (
              <div
                className={`mt-1.5 p-2 rounded-lg border text-[11px] leading-snug flex items-start gap-1.5 ${
                  identityPrecheck.biMatch.kind === 'inactive_member'
                    ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200'
                    : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold">{identityPrecheck.biMatch.label}</p>
                  {onOpenStatusLookup &&
                    (identityPrecheck.biMatch.kind === 'active_enrollment' ||
                      identityPrecheck.biMatch.kind === 'active_member') && (
                      <button
                        type="button"
                        onClick={onOpenStatusLookup}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/90 dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-bold text-[10px] hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors cursor-pointer"
                      >
                        <Search className="w-3 h-3" />
                        <span>Consultar Estado</span>
                      </button>
                    )}
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
              Validade do B.I. <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              value={formData.identityCardExpiryDate}
              onChange={(e) =>
                setFormData({ ...formData, identityCardExpiryDate: e.target.value })
              }
              disabled={!canEditIdentificacao}
              className={`w-full p-2 border rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-1 focus:ring-blue-900 dark:focus:ring-blue-400 disabled:opacity-60 disabled:bg-slate-100 dark:disabled:bg-slate-900 disabled:cursor-not-allowed ${
                biValidity.isExpired
                  ? 'border-rose-400 dark:border-rose-700'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
              required
            />
            {biValidity.isExpired && (
              <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>B.I. Expirado ({formatDateAO(formData.identityCardExpiryDate)})</span>
              </p>
            )}
            {biValidity.isExpiringSoon && (
              <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 mt-1">
                {biValidity.label}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* SECÇÃO 2: CONTACTOS & RESIDÊNCIA */}
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Contactos & Residência
          </h4>
          {isScopedEdit && !canEditContactos && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
              <Lock className="w-3 h-3" />
              Protegido pela Secretaria
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
              Telefone Principal <span className="text-rose-500">*</span>
            </label>
            <PhonePrefixInput
              value={formData.phone || ''}
              onChange={(phone) => setFormData({ ...formData, phone })}
              disabled={!canEditContactos}
              required
              placeholder="9XX XXX XXX"
              ariaLabelPrefix="Telefone Principal"
              selectClassName="w-28 px-2 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-emerald-500"
              inputClassName="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-emerald-500"
            />
            {identityPrecheck.phoneMatch && (
              <div
                className={`mt-1.5 p-2 rounded-lg border text-[11px] leading-snug flex items-start gap-1.5 ${
                  identityPrecheck.phoneMatch.kind === 'inactive_member'
                    ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200'
                    : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <p className="font-semibold">{identityPrecheck.phoneMatch.label}</p>
              </div>
            )}
          </div>

          <div>
            <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
              E-mail <span className="text-rose-500">*</span>
            </label>
            <input
              type="email"
              placeholder="exemplo@dominio.ao"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              disabled={!canEditContactos}
              className={inputBaseClass}
              required
            />
          </div>

          <div>
            <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
              Município / Bairro <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="Ex: Talatona, Benfica"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              disabled={!canEditContactos}
              className={inputBaseClass}
              required
            />
          </div>
        </div>
      </div>

      {/* SECÇÃO 3: ENQUADRAMENTO INSTITUCIONAL */}
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Categoria & Enquadramento no Clube
          </h4>
          {isScopedEdit && !canEditCategoriaSaude && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
              <Lock className="w-3 h-3" />
              Protegido pela Secretaria
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
              Categoria <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.category}
              onChange={(e) => handleCategoryChange(e.target.value as MemberCategory)}
              disabled={!canEditCategoriaSaude}
              className={inputBaseClass}
              required
            >
              <option value="embaixador">Embaixador</option>
              <option value="lider">Líder</option>
              <option value="aspirante">Aspirante</option>
            </select>
          </div>

          {mode === 'secretary' && (
            <div>
              <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
                Equipa <span className="text-rose-500">*</span>
              </label>
              {units.length > 0 ? (
                <select
                  value={formData.unitOrTeam}
                  onChange={(e) => setFormData({ ...formData, unitOrTeam: e.target.value })}
                  disabled={!canEditCategoriaSaude}
                  className={inputBaseClass}
                  required
                >
                  <option value="">Selecione a equipa...</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.name}>
                      {u.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  placeholder="Nome da Equipa (ex: Águias)"
                  value={formData.unitOrTeam}
                  onChange={(e) => setFormData({ ...formData, unitOrTeam: e.target.value })}
                  disabled={!canEditCategoriaSaude}
                  className={inputBaseClass}
                  required
                />
              )}
            </div>
          )}

          {mode === 'secretary' && formData.category !== 'aspirante' && (
            <div>
              <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
                Data de Admissão <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={formData.joinedDate}
                onChange={(e) => setFormData({ ...formData, joinedDate: e.target.value })}
                disabled={!canEditCategoriaSaude}
                className={inputBaseClass}
                required
              />
            </div>
          )}

          {(formData.category === 'embaixador' || formData.category === 'lider') && (
            <div className="sm:col-span-3 bg-amber-50/70 dark:bg-amber-950/30 p-3 rounded-lg border border-amber-200 dark:border-amber-800/60">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-amber-900 dark:text-amber-200 font-bold">
                  Data Oficial de Investidura ({formData.category === 'lider' ? 'Líder' : 'Embaixador'}){' '}
                  <span className="text-rose-500">*</span>
                </label>
                <span className="text-[10px] text-amber-800 dark:text-amber-300 font-medium">
                  Exibida no Cartão Digital
                </span>
              </div>
              <input
                type="date"
                value={formData.investitureDate}
                onChange={(e) =>
                  setFormData({ ...formData, investitureDate: e.target.value })
                }
                disabled={!canEditCategoriaSaude}
                className="w-full p-2 border border-amber-300 dark:border-amber-700 rounded focus:ring-1 focus:ring-amber-500 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold disabled:opacity-60 disabled:bg-slate-100 dark:disabled:bg-slate-900 disabled:cursor-not-allowed"
                required
              />
            </div>
          )}

          <div className="sm:col-span-3">
            <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
              Curso Profissional / Área Académica{' '}
              <span className="text-slate-400 dark:text-slate-500 font-normal">(Opcional)</span>
            </label>
            <input
              type="text"
              placeholder="Ex: Informática de Gestão, Enfermagem, Mecânica..."
              value={formData.professionalCourse}
              onChange={(e) =>
                setFormData({ ...formData, professionalCourse: e.target.value })
              }
              disabled={!canEditCategoriaSaude}
              className={inputBaseClass}
            />
          </div>
        </div>
      </div>

      {/* SECÇÃO 4: CONTACTO DE EMERGÊNCIA & RESPONSABILIDADE PRÓPRIA */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Contacto de Emergência & Responsabilidade Própria
            </h4>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-normal">
              (Opcional · Cada membro é responsável por si)
            </span>
          </div>
          {isScopedEdit && !canEditEmergencia && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
              <Lock className="w-3 h-3" />
              Protegido pela Secretaria
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
              Nome do Contacto de Emergência{' '}
              <span className="text-slate-400 dark:text-slate-500 font-normal">(Opcional)</span>
            </label>
            <input
              type="text"
              placeholder="Nome de familiar ou contacto alternativo"
              value={formData.emergencyName || ''}
              onChange={(e) =>
                setFormData({ ...formData, emergencyName: e.target.value })
              }
              disabled={!canEditEmergencia}
              className={inputBaseClass}
            />
          </div>

          <div>
            <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
              Telefone de Emergência{' '}
              <span className="text-slate-400 dark:text-slate-500 font-normal">(Opcional)</span>
            </label>
            <PhonePrefixInput
              value={formData.emergencyPhone || ''}
              onChange={(emergencyPhone) =>
                setFormData({ ...formData, emergencyPhone })
              }
              disabled={!canEditEmergencia}
              required={false}
              placeholder="9XX XXX XXX"
              ariaLabelPrefix="Telefone de Emergência"
              selectClassName="w-28 px-2 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-emerald-500"
              inputClassName="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>
      </div>

      {/* SECÇÃO 5: SAÚDE & ALERGIAS */}
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Saúde & Cuidados Médicos
          </h4>
          {isScopedEdit && !canEditCategoriaSaude && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
              <Lock className="w-3 h-3" />
              Protegido pela Secretaria
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
              Grupo Sanguíneo{' '}
              <span className="text-slate-400 dark:text-slate-500 font-normal">(Opcional)</span>
            </label>
            <select
              value={formData.bloodType}
              onChange={(e) => setFormData({ ...formData, bloodType: e.target.value })}
              disabled={!canEditCategoriaSaude}
              className={inputBaseClass}
            >
              <option value="">Não informado (Opcional)</option>
              {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bt) => (
                <option key={bt} value={bt}>
                  {bt}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
              Alergias / Cuidados Médicos <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="Ex: Nenhuma alergia conhecida, ou indicar alergias/cuidados médicos"
              value={formData.allergiesOrMedicalNotes}
              onChange={(e) =>
                setFormData({ ...formData, allergiesOrMedicalNotes: e.target.value })
              }
              disabled={!canEditCategoriaSaude}
              className={inputBaseClass}
              required
            />
          </div>
        </div>
      </div>

      {/* SECÇÃO 6: COMPROMISSO PESSOAL (TERMO DE INSCRIÇÃO) */}
      <div className="space-y-3">
        <div className="border-b border-slate-100 dark:border-slate-800 pb-1">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Termo de Compromisso Pessoal
          </h4>
        </div>

        {!formData.birthDate ? (
          <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-900 dark:text-amber-200">
            Por favor, preencha a <strong>Data de Nascimento</strong> na Secção 1 para visualizar o Compromisso Pessoal aplicável (Adolescente ou Adulto).
          </div>
        ) : isMinorCandidate ? (
          <div className="p-4 rounded-xl border-2 border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-slate-800/80 space-y-3 text-xs">
            <div className="font-black text-blue-950 dark:text-blue-200 uppercase tracking-wide">
              {PERSONAL_COMMITMENT_TEXTS.adolescente.heading}
            </div>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed italic bg-white dark:bg-slate-900 p-3 rounded-lg border border-blue-100 dark:border-slate-800">
              &ldquo;{PERSONAL_COMMITMENT_TEXTS.adolescente.text}&rdquo;
            </p>
            <label className="flex items-start gap-2.5 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={Boolean(formData.acceptedCommitment)}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    acceptedCommitment: e.target.checked,
                    commitmentType: 'adolescente',
                  })
                }
                className="w-4 h-4 mt-0.5 rounded border-slate-300 text-blue-900 focus:ring-blue-900 cursor-pointer"
                required
              />
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Li e aceito os termos do Compromisso Pessoal para Adolescentes <span className="text-rose-500">*</span>
              </span>
            </label>
          </div>
        ) : (
          <div className="p-4 rounded-xl border-2 border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-slate-800/80 space-y-3 text-xs">
            <div className="font-black text-indigo-950 dark:text-indigo-200 uppercase tracking-wide">
              {PERSONAL_COMMITMENT_TEXTS.adulto.heading}
            </div>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed italic bg-white dark:bg-slate-900 p-3 rounded-lg border border-indigo-100 dark:border-slate-800">
              &ldquo;{PERSONAL_COMMITMENT_TEXTS.adulto.text}&rdquo;
            </p>
            <label className="flex items-start gap-2.5 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={Boolean(formData.acceptedCommitment)}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    acceptedCommitment: e.target.checked,
                    commitmentType: 'adulto',
                  })
                }
                className="w-4 h-4 mt-0.5 rounded border-slate-300 text-blue-900 focus:ring-blue-900 cursor-pointer"
                required
              />
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Li e aceito os termos do Compromisso Pessoal para Adultos <span className="text-rose-500">*</span>
              </span>
            </label>
          </div>
        )}
      </div>

      {/* SECÇÃO 7: DOCUMENTAÇÃO ANEXADA */}
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Documentação (B.I. e Fotografia)
          </h4>
          {isScopedEdit && !canEditDocumentos && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
              <Lock className="w-3 h-3" />
              Protegido pela Secretaria
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="sm:col-span-3 space-y-3">
            {mode === 'self_enrollment' && (
              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
                  Forma de Entrega dos Documentos <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formData.documentDeliveryMethod || ''}
                  onChange={(e) => {
                    const nextMethod = e.target.value as
                      | EnrollmentDocumentDeliveryMethod
                      | '';
                    setAttachmentError(null);
                    setFormData((prev) => ({
                      ...prev,
                      documentDeliveryMethod: nextMethod,
                      ...(nextMethod !== 'anexar_digital'
                        ? {
                            biDocumentFileName: '',
                            biDocumentBase64: '',
                            photoDocumentFileName: '',
                            photoDocumentBase64: '',
                          }
                        : {}),
                    }));
                  }}
                  disabled={!canEditDocumentos}
                  className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-1 focus:ring-blue-900 dark:focus:ring-blue-400 bg-white dark:bg-slate-800 font-medium text-slate-800 dark:text-white disabled:opacity-60 disabled:bg-slate-100 dark:disabled:bg-slate-900 disabled:cursor-not-allowed"
                  required
                >
                  <option value="">Selecione uma opção de entrega...</option>
                  <option value="anexar_digital">
                    Vou anexar os documentos agora (PDF, Imagem ou Documento)
                  </option>
                  <option value="presencial">
                    Entregarei de forma presencial na Secretaria do Clube
                  </option>
                </select>
              </div>
            )}

            {(mode === 'secretary' ||
              formData.documentDeliveryMethod === 'anexar_digital') && (
              <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-slate-800/80 space-y-3">
                <div className="flex items-start gap-2 text-blue-950 dark:text-blue-200">
                  <Paperclip className="w-4 h-4 shrink-0 mt-0.5 text-blue-800 dark:text-blue-400" />
                  <p className="text-[11px] leading-relaxed">
                    {mode === 'self_enrollment' ? (
                      <>
                        <strong>Anexar Documentos (B.I. e Fotografia):</strong> Pode enviar um{' '}
                        <strong>PDF ou outro documento</strong> único com o B.I. e a Fotografia juntos, ou anexar o B.I. e a Fotografia em ficheiros separados (PDF, JPG, PNG, Word/DOCX, etc.).
                      </>
                    ) : (
                      <>
                        <strong>Anexar Documentos na Ficha (Opcional):</strong> Pode anexar já o Bilhete de Identidade e/ou Fotografia do membro, ou anexar posteriormente diretamente na ficha cadastral.
                      </>
                    )}
                  </p>
                </div>

                {attachmentError && (
                  <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 rounded-lg text-[11px] flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                    <span>{attachmentError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Anexo 1: B.I. */}
                  <div className="p-3 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2">
                    <label className="block font-semibold text-slate-800 dark:text-slate-200 text-[11px]">
                      {mode === 'self_enrollment' ? (
                        <>
                          Anexo do B.I. ou PDF Único (B.I. + Fotografia){' '}
                          <span className="text-rose-500">*</span>
                        </>
                      ) : (
                        <>
                          Bilhete de Identidade / Documento{' '}
                          <span className="text-slate-400 dark:text-slate-500 font-normal">
                            (Opcional)
                          </span>
                        </>
                      )}
                    </label>
                    {formData.biDocumentBase64 ? (
                      <div className="flex items-center justify-between gap-1.5 p-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded text-[11px] text-emerald-900 dark:text-emerald-200">
                        <span className="flex items-center gap-1.5 truncate font-medium min-w-0">
                          <FileText className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                          <span className="truncate">{formData.biDocumentFileName}</span>
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewDoc({
                                title: 'Documento de Identificação (B.I.)',
                                fileName: formData.biDocumentFileName || 'documento-bi',
                                base64: formData.biDocumentBase64 || '',
                              })
                            }
                            className="p-1 text-blue-800 hover:text-blue-950 dark:text-blue-300 dark:hover:text-blue-100"
                            title="Visualizar ficheiro"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadDocumentFile(
                                formData.biDocumentBase64 || '',
                                formData.biDocumentFileName || 'documento-bi'
                              )
                            }
                            className="p-1 text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"
                            title="Baixar ficheiro"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          {canEditDocumentos && (
                            <button
                              type="button"
                              onClick={() =>
                                setFormData((prev) => ({
                                  ...prev,
                                  biDocumentFileName: '',
                                  biDocumentBase64: '',
                                }))
                              }
                              className="p-1 text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-300"
                              title="Remover ficheiro"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <label
                        className={`flex flex-col items-center justify-center p-3 border border-dashed border-slate-300 dark:border-slate-600 rounded-lg text-center gap-1 ${
                          canEditDocumentos
                            ? 'hover:bg-slate-50 dark:hover:bg-slate-700/50 cursor-pointer'
                            : 'opacity-60 cursor-not-allowed bg-slate-100 dark:bg-slate-900'
                        }`}
                      >
                        {isProcessingAttachment === 'bi' ? (
                          <Loader2 className="w-4 h-4 animate-spin text-blue-800 dark:text-blue-400" />
                        ) : (
                          <Upload className="w-4 h-4 text-blue-800 dark:text-blue-400" />
                        )}
                        <span className="text-[11px] font-semibold text-blue-900 dark:text-blue-300">
                          {isProcessingAttachment === 'bi'
                            ? 'A processar ficheiro...'
                            : canEditDocumentos
                            ? 'Selecionar PDF, Documento ou Imagem'
                            : 'Anexo protegido pela Secretaria'}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          PDF, JPG, PNG, DOC/DOCX
                        </span>
                        <input
                          type="file"
                          accept=".pdf,image/*,.doc,.docx,.odt,.rtf,.txt"
                          onChange={(e) => handleAttachmentUpload('bi', e)}
                          disabled={!canEditDocumentos}
                          className="hidden"
                        />
                      </label>
                    )}

                    {biQualityReport ? (
                      <AttachmentQualityBadge report={biQualityReport} />
                    ) : (
                      formData.biQualityStatus && (
                        <StoredQualityPill
                          status={formData.biQualityStatus}
                          note={formData.biQualityNote}
                          label="Verificação anterior"
                        />
                      )
                    )}
                  </div>

                  {/* Anexo 2: Fotografia */}
                  <div className="p-3 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2">
                    <label className="block font-semibold text-slate-800 dark:text-slate-200 text-[11px]">
                      Anexo da Fotografia{' '}
                      <span className="text-slate-400 dark:text-slate-500 font-normal">
                        {mode === 'self_enrollment'
                          ? '(separada ou adicional)'
                          : '(Opcional)'}
                      </span>
                    </label>
                    {formData.photoDocumentBase64 ? (
                      <div className="flex items-center justify-between gap-1.5 p-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded text-[11px] text-emerald-900 dark:text-emerald-200">
                        <span className="flex items-center gap-1.5 truncate font-medium min-w-0">
                          {formData.photoDocumentBase64.startsWith('data:image/') ? (
                            <img
                              src={formData.photoDocumentBase64}
                              alt="Fotografia"
                              className="w-6 h-6 rounded object-cover border border-emerald-300 dark:border-emerald-700 shrink-0"
                            />
                          ) : (
                            <ImageIcon className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                          )}
                          <span className="truncate">{formData.photoDocumentFileName}</span>
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewDoc({
                                title: 'Fotografia Anexada',
                                fileName: formData.photoDocumentFileName || 'fotografia',
                                base64: formData.photoDocumentBase64 || '',
                              })
                            }
                            className="p-1 text-blue-800 hover:text-blue-950 dark:text-blue-300 dark:hover:text-blue-100"
                            title="Visualizar fotografia"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadDocumentFile(
                                formData.photoDocumentBase64 || '',
                                formData.photoDocumentFileName || 'fotografia'
                              )
                            }
                            className="p-1 text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"
                            title="Baixar fotografia"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          {canEditDocumentos && (
                            <button
                              type="button"
                              onClick={() => {
                                setPhotoQualityReport(null);
                                setFormData((prev) => ({
                                  ...prev,
                                  photoDocumentFileName: '',
                                  photoDocumentBase64: '',
                                  photoQualityStatus: undefined,
                                  photoQualityNote: undefined,
                                }));
                              }}
                              className="p-1 text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-300"
                              title="Remover fotografia"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <label
                        className={`flex flex-col items-center justify-center p-3 border border-dashed border-slate-300 dark:border-slate-600 rounded-lg text-center gap-1 ${
                          canEditDocumentos
                            ? 'hover:bg-slate-50 dark:hover:bg-slate-700/50 cursor-pointer'
                            : 'opacity-60 cursor-not-allowed bg-slate-100 dark:bg-slate-900'
                        }`}
                      >
                        {isProcessingAttachment === 'photo' ? (
                          <Loader2 className="w-4 h-4 animate-spin text-blue-800 dark:text-blue-400" />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-blue-800 dark:text-blue-400" />
                        )}
                        <span className="text-[11px] font-semibold text-blue-900 dark:text-blue-300">
                          {isProcessingAttachment === 'photo'
                            ? 'A analisar qualidade...'
                            : canEditDocumentos
                            ? 'Anexar Fotografia (Imagem ou PDF)'
                            : 'Fotografia protegida pela Secretaria'}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          {mode === 'self_enrollment'
                            ? 'Opcional se já incluída no documento ao lado'
                            : 'Opcional — exibe também no Cartão Digital'}
                        </span>
                        <input
                          type="file"
                          accept="image/*,.pdf,.doc,.docx,.odt,.rtf,.txt"
                          onChange={(e) => handleAttachmentUpload('photo', e)}
                          disabled={!canEditDocumentos}
                          className="hidden"
                        />
                      </label>
                    )}

                    {photoQualityReport ? (
                      <AttachmentQualityBadge report={photoQualityReport} />
                    ) : (
                      formData.photoQualityStatus && (
                        <StoredQualityPill
                          status={formData.photoQualityStatus}
                          note={formData.photoQualityNote}
                          label="Verificação anterior"
                        />
                      )
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SECÇÃO 7: TAXA DE INSCRIÇÃO / LIQUIDAÇÃO CONJUNTA COM QUOTAS */}
      {showIntegratedFeeSection && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-1">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Banknote className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>
                {isBaseFeeVisible
                  ? isOverdueQuotasIncluded
                    ? 'Liquidação Conjunta: Taxa de Reconfirmação + Quotas em Atraso'
                    : 'Taxa de Inscrição (Integração com Tesouraria)'
                  : 'Liquidação de Quotas em Atraso na Reconfirmação'}
              </span>
            </h4>
            {isBaseFeeVisible && enrollmentFeeConfig && (
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                  enrollmentFeeConfig.enrollmentFeeRequired
                    ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-700'
                    : 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-700'
                }`}
              >
                {enrollmentFeeConfig.enrollmentFeeRequired
                  ? 'Pagamento Obrigatório no Ato'
                  : 'Opcional no Ato (Ou Regularizar Depois)'}
              </span>
            )}
          </div>

          <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-slate-800/70 space-y-3.5 text-xs">
            {hasOverdueQuotasOption && overdueQuotasInfo && (
              <label
                className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                  isOverdueQuotasIncluded
                    ? 'bg-blue-50/90 dark:bg-blue-950/40 border-blue-400 dark:border-blue-700'
                    : 'bg-white dark:bg-slate-900/70 border-amber-300 dark:border-amber-700 hover:bg-amber-50/40 dark:hover:bg-slate-800'
                }`}
              >
                <input
                  type="checkbox"
                  checked={isOverdueQuotasIncluded}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setFormData((prev) => ({
                      ...prev,
                      includeOverdueQuotasInPayment: checked,
                      enrollmentFeePaymentMode: checked
                        ? prev.enrollmentFeePaymentMode === 'pagar_agora' ||
                          prev.enrollmentFeePaymentMode === 'numerario_presencial'
                          ? prev.enrollmentFeePaymentMode
                          : 'pagar_agora'
                        : isBaseFeeVisible
                        ? prev.enrollmentFeePaymentMode
                        : undefined,
                    }));
                  }}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-900 focus:ring-blue-900 cursor-pointer"
                />
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {isBaseFeeVisible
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
                      ? ` Alocação automática para: ${overdueQuotasInfo.targetAccountName}.`
                      : ''}
                  </p>
                </div>
              </label>
            )}

            {showPaymentControls && (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 bg-white dark:bg-slate-900/70 p-3 rounded-lg border border-emerald-200 dark:border-emerald-800/50">
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                      {isBaseFeeVisible && isOverdueQuotasIncluded
                        ? 'Total Conjunto (Taxa + Quotas em Atraso)'
                        : isBaseFeeVisible
                        ? formData.enrollmentFeeTitle ||
                          enrollmentFeeConfig?.enrollmentFeeTitle ||
                          'Taxa de Inscrição'
                        : `${overdueQuotasInfo?.feeTitle || 'Quotas em Atraso'} (${
                            overdueQuotasInfo?.periodsCount || 1
                          } período(s))`}
                    </div>
                    <div className="text-lg font-black text-emerald-800 dark:text-emerald-300 font-mono">
                      {formatKz(combinedPaymentTotalInCents)}
                    </div>
                    {isBaseFeeVisible && isOverdueQuotasIncluded && overdueQuotasInfo && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        Taxa Base: <strong>{formatKz(baseFeeAmountInCents)}</strong> + Quotas (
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

                {isPaymentChoiceMandatory ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setFormData((prev) => ({
                          ...prev,
                          enrollmentFeePaymentMode: 'pagar_agora',
                          enrollmentFeePaymentMethod: normalizeEnrollmentPaymentMethod(
                            prev.enrollmentFeePaymentMethod
                          ),
                        }))
                      }
                      className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                        formData.enrollmentFeePaymentMode === 'pagar_agora'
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
                        setFeeProofQualityReport(null);
                        setFormData((prev) => ({
                          ...prev,
                          enrollmentFeePaymentMode: 'numerario_presencial',
                          enrollmentFeePaymentMethod: 'numerario',
                          enrollmentFeeAttachmentBase64: '',
                          enrollmentFeeAttachmentFileName: '',
                          enrollmentFeeAttachmentQualityStatus: undefined,
                          enrollmentFeeAttachmentQualityNote: undefined,
                        }));
                      }}
                      className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                        formData.enrollmentFeePaymentMode === 'numerario_presencial'
                          ? 'border-amber-600 bg-amber-50 dark:bg-amber-900/30 text-amber-950 dark:text-amber-200 ring-1 ring-amber-500'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-amber-400'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        <Banknote className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                        <span>Entregar em Numerário na Tesouraria</span>
                      </div>
                      <p className="text-[11px] opacity-80 mt-0.5">
                        Marque se vai entregar o valor em dinheiro vivo; ficará pendente de confirmação presencial pelo Tesoureiro.
                      </p>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setFormData((prev) => ({
                          ...prev,
                          enrollmentFeePaymentMode: 'pagar_agora',
                          enrollmentFeePaymentMethod: normalizeEnrollmentPaymentMethod(
                            prev.enrollmentFeePaymentMethod
                          ),
                        }))
                      }
                      className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                        formData.enrollmentFeePaymentMode === 'pagar_agora'
                          ? 'border-emerald-600 bg-emerald-100/70 dark:bg-emerald-900/30 text-emerald-950 dark:text-emerald-200 ring-1 ring-emerald-500'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-emerald-400'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        <span>Pagar agora e enviar comprovativo</span>
                      </div>
                      <p className="text-[11px] opacity-80 mt-0.5">
                        O comprovativo segue diretamente para a fila de conferência da Tesouraria.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setFeeAttachmentError(null);
                        setFeeProofQualityReport(null);
                        setFormData((prev) => ({
                          ...prev,
                          enrollmentFeePaymentMode: 'pagar_depois',
                        }));
                      }}
                      className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                        formData.enrollmentFeePaymentMode === 'pagar_depois'
                          ? 'border-blue-700 bg-blue-50 dark:bg-blue-900/30 text-blue-950 dark:text-blue-200 ring-1 ring-blue-600'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        <Banknote className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                        <span>Regularizar depois na Tesouraria</span>
                      </div>
                      <p className="text-[11px] opacity-80 mt-0.5">
                        Conclua a inscrição agora e pague a taxa presencialmente ou no Portal após aprovação.
                      </p>
                    </button>
                  </div>
                )}

                {formData.enrollmentFeePaymentMode === 'numerario_presencial' && (
                  <div className="p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-lg space-y-3 text-amber-950 dark:text-amber-200">
                    <div className="flex items-start gap-2">
                      <Banknote className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-1 text-[11px] leading-relaxed">
                        <div className="font-bold text-amber-900 dark:text-amber-100">
                          Entrega em Numerário (Pendente de Confirmação Presencial)
                        </div>
                        <p>
                          Ao marcar esta opção, declara que vai entregar{' '}
                          <strong>{formatKz(combinedPaymentTotalInCents)}</strong> em dinheiro vivo diretamente ao Tesoureiro. O registo segue para a fila de conferência da Tesouraria.
                        </p>
                        <p className="font-semibold">
                          Se a Secretaria validar a sua ficha antes de o Tesoureiro confirmar o recebimento presencialmente, o processo aguardará a confirmação da Tesouraria para ser concluído.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
                          Data Prevista de Entrega
                        </label>
                        <input
                          type="date"
                          value={formData.enrollmentFeePaymentDate || getTodayISODate()}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              enrollmentFeePaymentDate: e.target.value,
                            })
                          }
                          className={inputBaseClass}
                        />
                      </div>
                      <div>
                        <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
                          Observação para a Tesouraria (Opcional)
                        </label>
                        <input
                          type="text"
                          placeholder="Ex: Entregarei em mão na reunião de sábado"
                          value={formData.enrollmentFeeNotes || ''}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              enrollmentFeeNotes: e.target.value,
                            })
                          }
                          className={inputBaseClass}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {formData.enrollmentFeePaymentMode === 'pagar_agora' && (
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
                      value={normalizeEnrollmentPaymentMethod(formData.enrollmentFeePaymentMethod)}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          enrollmentFeePaymentMethod: e.target.value as PaymentMethod,
                        })
                      }
                      className={inputBaseClass}
                      required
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
                      value={formData.enrollmentFeePaymentDate || getTodayISODate()}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          enrollmentFeePaymentDate: e.target.value,
                        })
                      }
                      className={inputBaseClass}
                      required
                    />
                  </div>
                </div>

                {accounts.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
                        Conta de Destino
                      </label>
                      {!isBaseFeeVisible &&
                      isOverdueQuotasIncluded &&
                      overdueQuotasInfo?.targetAccountName ? (
                        <div className="p-2 border border-blue-200 dark:border-blue-800 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 text-xs text-blue-950 dark:text-blue-200">
                          <div className="font-bold">{overdueQuotasInfo.targetAccountName}</div>
                          <div className="text-[10px] opacity-80">
                            Conta vinculada automaticamente à rubrica das quotas pela Tesouraria.
                          </div>
                        </div>
                      ) : isBaseFeeVisible &&
                        enrollmentFeeTargetDetail.isLinkedToRubric &&
                        enrollmentFeeTargetDetail.account ? (
                        <div className="p-2 border border-blue-200 dark:border-blue-800 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 text-xs text-blue-950 dark:text-blue-200">
                          <div className="font-bold">
                            {enrollmentFeeTargetDetail.account.name}
                            {enrollmentFeeTargetDetail.account.accountNumber
                              ? ` (${enrollmentFeeTargetDetail.account.accountNumber})`
                              : ''}
                          </div>
                          <div className="text-[10px] opacity-80">
                            Conta vinculada automaticamente à rubrica pela Tesouraria.
                          </div>
                        </div>
                      ) : (
                        <select
                          value={formData.enrollmentFeeAccountId || ''}
                          onChange={(e) => {
                            const acc = accounts.find((a) => a.id === e.target.value);
                            setFormData({
                              ...formData,
                              enrollmentFeeAccountId: e.target.value,
                              enrollmentFeeAccountName: acc?.name || '',
                            });
                          }}
                          className={inputBaseClass}
                        >
                          {accounts
                            .filter((a) => a.active)
                            .map((acc) => (
                              <option key={acc.id} value={acc.id}>
                                {acc.name}
                                {acc.accountNumber ? ` (${acc.accountNumber})` : ''}
                              </option>
                            ))}
                        </select>
                      )}
                    </div>

                    <div>
                      <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
                        Observação (Opcional)
                      </label>
                      <input
                        type="text"
                        placeholder="Ex: Pago via Multicaixa Express"
                        value={formData.enrollmentFeeNotes || ''}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            enrollmentFeeNotes: e.target.value,
                          })
                        }
                        className={inputBaseClass}
                      />
                    </div>
                  </div>
                )}

                <div className="p-3 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2">
                  <label className="block font-semibold text-slate-800 dark:text-slate-200 text-[11px]">
                    Comprovativo do Pagamento da Taxa <span className="text-rose-500">*</span>
                  </label>
                  {formData.enrollmentFeeAttachmentBase64 ? (
                    <div className="flex items-center justify-between gap-1.5 p-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded text-[11px] text-emerald-900 dark:text-emerald-200">
                      <span className="flex items-center gap-1.5 truncate font-medium min-w-0">
                        <FileText className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                        <span className="truncate">
                          {formData.enrollmentFeeAttachmentFileName}
                        </span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDoc({
                              title: 'Comprovativo da Taxa de Inscrição',
                              fileName:
                                formData.enrollmentFeeAttachmentFileName ||
                                'comprovativo-taxa',
                              base64: formData.enrollmentFeeAttachmentBase64 || '',
                            })
                          }
                          className="p-1 text-blue-800 hover:text-blue-950 dark:text-blue-300 dark:hover:text-blue-100"
                          title="Visualizar comprovativo"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadDocumentFile(
                              formData.enrollmentFeeAttachmentBase64 || '',
                              formData.enrollmentFeeAttachmentFileName ||
                                'comprovativo-taxa'
                            )
                          }
                          className="p-1 text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"
                          title="Baixar comprovativo"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFeeProofQualityReport(null);
                            setFormData((prev) => ({
                              ...prev,
                              enrollmentFeeAttachmentFileName: '',
                              enrollmentFeeAttachmentBase64: '',
                              enrollmentFeeAttachmentQualityStatus: undefined,
                              enrollmentFeeAttachmentQualityNote: undefined,
                            }));
                          }}
                          className="p-1 text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-300"
                          title="Remover comprovativo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center p-3 border border-dashed border-emerald-300 dark:border-emerald-700 rounded-lg text-center gap-1 hover:bg-emerald-50/40 dark:hover:bg-slate-700/50 cursor-pointer">
                      {isProcessingAttachment === 'fee' ? (
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-700 dark:text-emerald-400" />
                      ) : (
                        <Upload className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                      )}
                      <span className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-300">
                        {isProcessingAttachment === 'fee'
                          ? 'A verificar legibilidade do comprovativo...'
                          : 'Anexar Comprovativo Bancário / Talão (PDF ou Imagem)'}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        PDF, JPG, PNG · Validação prévia automática de legibilidade
                      </span>
                      <input
                        type="file"
                        accept=".pdf,image/*"
                        onChange={(e) => handleAttachmentUpload('fee', e)}
                        className="hidden"
                      />
                    </label>
                  )}

                  {feeProofQualityReport ? (
                    <AttachmentQualityBadge report={feeProofQualityReport} />
                  ) : (
                    formData.enrollmentFeeAttachmentQualityStatus && (
                      <StoredQualityPill
                        status={formData.enrollmentFeeAttachmentQualityStatus}
                        note={formData.enrollmentFeeAttachmentQualityNote}
                        label="Comprovativo"
                      />
                    )
                  )}
                </div>
              </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      <DocumentViewerModal
        documentItem={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />

      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={isSubmitting || isProcessingAttachment !== null}
          className="px-5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-sm disabled:opacity-50"
        >
          {isSubmitting
            ? mode === 'self_enrollment'
              ? 'A submeter inscrição...'
              : 'A registar...'
            : submitLabel
            ? submitLabel
            : mode === 'self_enrollment'
            ? 'Submeter Solicitação de Inscrição'
            : 'Concluir Registo Oficial'}
        </button>
      </div>
    </form>
  );
};
