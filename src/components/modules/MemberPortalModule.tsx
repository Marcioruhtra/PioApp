import React, { useState } from 'react';
import {
  UserCheck,
  Wallet,
  Calendar,
  GraduationCap,
  FileText,
  Upload,
  AlertTriangle,
  CheckCircle,
  Clock,
  Printer,
  Plus,
  Eye,
  MessageSquare,
  Key,
  ShieldCheck,
  Lock,
  Lightbulb,
  Send,
  Check,
  Search,
  Filter,
  Sparkles,
  User,
  Trash2,
  CheckCircle2,
  ShieldAlert,
  CreditCard,
  QrCode,
  Bell,
  RefreshCw,
  MapPin,
  Download,
  ChevronRight,
  XCircle,
  Paperclip,
  Edit3,
  Star,
  Banknote,
} from 'lucide-react';
import { useClub } from '../../context/ClubContext';
import { formatKz, parseKzToCents } from '../../utils/currency';
import { evaluateIdentityCardValidity, formatDateAO, formatDateTimeAO, getAngolaCurrentYear } from '../../utils/date';
import { Modal } from '../common/Modal';
import {
  PaymentMethod,
  OfficialDocument,
  PaymentProofReport,
  MemberSuggestion,
  SuggestionCategory,
  SuggestionStatus,
  MemberTrainingProgress,
  MemberPortalRequest,
  MemberPortalRequestSubtype,
  MemberPortalAttachmentTargetType,
  EnrollmentCompletionCertificate,
  QuotaAgreementFrequency,
  QuotaPaymentAgreement,
  TemporaryLeaveCategory,
} from '../../types';
import { PrintDocumentModal } from '../common/PrintDocumentModal';
import { ProofDocumentViewerModal } from '../common/ProofDocumentViewerModal';
import { DocumentViewerModal, ViewingDocumentPayload } from '../common/DocumentViewerModal';
import { MemberDigitalCardModal } from '../common/MemberDigitalCardModal';
import { Base64PdfFrame } from '../common/Base64PdfFrame';
import {
  downloadDocumentFile,
  formatAttachmentSize,
  getDocumentPreviewKind,
  processProofFile,
} from '../../utils/fileUpload';
import {
  getMemberReadConfirmedAt,
  hasMemberConfirmedRead,
  isMemberMessageRecipient,
} from '../../utils/messageUtils';
import { EnrollmentStatusCard } from '../members/EnrollmentStatusCard';
import { EnrollmentCertificatePrintModal } from '../members/EnrollmentCertificatePrintModal';
import { MemberReconfirmationForm } from '../members/MemberReconfirmationForm';
import {
  evaluateEnrollmentAvailability,
  evaluateMemberReconfirmationPeriodLock,
  evaluateMemberTripartiteSemaphore,
} from '../../services/enrollmentService';
import {
  DEFAULT_QUOTA_FEE_ID,
  QUOTA_AGREEMENT_FREQUENCY_LABELS,
  QUOTA_EXEMPTION_KIND_LABELS,
  buildQuickProofItemsForMember,
  calculateMemberQuotaSummary,
  findMatchingReceiptForProof,
  findMatchingReceiptsForProof,
  generateQuotaInstallmentSchedule,
  getActiveOrProposedAgreementForMember,
  getSelectableInstitutionalFees,
  getTodayISODate,
  getUnresolvedRejectedProofs,
  resolveFeeTargetAccountDetail,
  resolveQuotaConfig,
  summarizeQuotaAgreement,
} from '../../services/quotaService';
import {
  getActiveLeaveForMember,
  getPendingLeavesForMember,
  TEMPORARY_LEAVE_CATEGORY_LABELS,
} from '../../services/temporaryLeaveService';
import { getStrictLinkedMember, getMemberTeamLabel } from '../../services/accountSyncService';
import {
  ATTACHMENT_TARGET_LABELS,
  REQUEST_SUBTYPE_LABELS,
  getReplacedPortalRequestIds,
  getUnresolvedRejectedPortalRequests,
} from '../../services/memberRequestService';
import { ROLE_LABELS } from '../../services/permissionService';
import {
  downloadEnrollmentCompletionCertificatePdf,
  downloadMemberHistoricalPassportPdf,
  downloadOfficialReceiptPdf,
} from '../../utils/officialPdfDownload';
import { buildMemberDossierData } from '../../utils/memberDossier';
import {
  ACTIVITY_TYPE_COLORS,
  COMMISSION_AUTOMATIC_ROLES,
  downloadActivityICS,
  getActivityDateOnly,
  getActivityStageLabel,
  getActivityTimeRangeLabel,
  getActivityTypeLabel,
  getAutomaticCommissionRoleForMember,
  getMemberPortalHighlightedCommissionMeetings,
  getMemberPortalVisibleActivities,
  normalizeActivityType,
} from '../../utils/activityUtils';
import {
  buildMemberAttendanceHistory,
  computeTrainingProgressPct,
  resolveCatalogRequirementsForProgress,
} from '../../utils/associateTrainingUtils';

const SUGGESTION_CATEGORY_MAP: Record<SuggestionCategory, { label: string; badgeBg: string; text: string }> = {
  geral: { label: 'Geral', badgeBg: 'bg-slate-100 border-slate-300 text-slate-800', text: 'text-slate-800' },
  atividades: { label: 'Atividades & Acampamentos', badgeBg: 'bg-blue-100 border-blue-300 text-blue-900', text: 'text-blue-900' },
  lideranca: { label: 'Liderança & Reuniões', badgeBg: 'bg-amber-100 border-amber-300 text-amber-900', text: 'text-amber-900' },
  material_espaco: { label: 'Material & Espaço Físico', badgeBg: 'bg-emerald-100 border-emerald-300 text-emerald-900', text: 'text-emerald-900' },
  espiritual: { label: 'Espiritual & Social', badgeBg: 'bg-purple-100 border-purple-300 text-purple-900', text: 'text-purple-900' },
  organizacao: { label: 'Organização & Disciplina', badgeBg: 'bg-cyan-100 border-cyan-300 text-cyan-900', text: 'text-cyan-900' },
  outro: { label: 'Outro Assunto', badgeBg: 'bg-slate-100 border-slate-300 text-slate-800', text: 'text-slate-800' },
};

interface MemberPortalModuleProps {
  requestedTab?: { tab: string; ts: number } | null;
}

export const MemberPortalModule: React.FC<MemberPortalModuleProps> = ({ requestedTab }) => {
  const {
    state,
    currentUser,
    can,
    submitPaymentProof,
    createCircular,
    markCircularAsRead,
    selfResetPassword,
    requestPasswordReset,
    submitMemberSuggestion,
    markSuggestionAsViewed,
    respondToSuggestion,
    deleteSuggestion,
    markMessageAsRead,
    replyToMessage,
    submitMemberReconfirmation,
    submitPortalRequest,
    createQuotaAgreement,
    cancelQuotaAgreement,
    submitMemberTemporaryLeaveRequest,
  } = useClub();

  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [leaveCategory, setLeaveCategory] = useState<TemporaryLeaveCategory>('viagem');
  const [leaveStartDate, setLeaveStartDate] = useState(() => getTodayISODate());
  const [leaveEndDate, setLeaveEndDate] = useState(() => {
    const dt = new Date(`${getTodayISODate()}T12:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() + 30);
    return dt.toISOString().slice(0, 10);
  });
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveNotes, setLeaveNotes] = useState('');
  const [leavePauseQuotas, setLeavePauseQuotas] = useState(true);
  const [leaveAttachmentName, setLeaveAttachmentName] = useState('');
  const [leaveAttachmentBase64, setLeaveAttachmentBase64] = useState('');
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [leaveSuccessMsg, setLeaveSuccessMsg] = useState<string | null>(null);
  const [leaveUploading, setLeaveUploading] = useState(false);

  const [isProofModalOpen, setIsProofModalOpen] = useState(false);
  const [isDigitalCardOpen, setIsDigitalCardOpen] = useState(false);
  const [isReconfirmationModalOpen, setIsReconfirmationModalOpen] = useState(false);
  const enrollmentAvailability = evaluateEnrollmentAvailability(state.settings.enrollmentConfig);
  const [printedReceipt, setPrintedReceipt] = useState<OfficialDocument | null>(null);
  const [selectedProofToView, setSelectedProofToView] = useState<PaymentProofReport | null>(null);
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [fileUploadError, setFileUploadError] = useState<string | null>(null);
  const [suggestionToDelete, setSuggestionToDelete] = useState<{ id: string; subject: string } | null>(null);

  // Pedidos de atualização cadastral à Secretaria
  const [isUpdateRequestModalOpen, setIsUpdateRequestModalOpen] = useState(false);
  const [isProcessingUpdateFile, setIsProcessingUpdateFile] = useState(false);
  const [updateRequestError, setUpdateRequestError] = useState<string | null>(null);
  const [updateRequestFeedback, setUpdateRequestFeedback] = useState<string | null>(null);
  const [viewingPortalDoc, setViewingPortalDoc] = useState<{
    title: string;
    fileName: string;
    base64: string;
  } | null>(null);
  const [updateRequestForm, setUpdateRequestForm] = useState<{
    requestSubtype: MemberPortalRequestSubtype;
    subject: string;
    details: string;
    phone: string;
    address: string;
    email: string;
    identityCardNumber: string;
    identityCardExpiryDate: string;
    emergencyContactName: string;
    emergencyContactPhone: string;
    attachmentFileName: string;
    attachmentBase64: string;
    attachmentTargetType: MemberPortalAttachmentTargetType;
    attachmentDocumentTitle: string;
    markDocumentationRegularized: boolean;
    resubmittedFromRequestId: string;
  }>({
    requestSubtype: 'atualizacao_cadastral',
    subject: 'Atualização de Contactos / Morada',
    details: '',
    phone: '',
    address: '',
    email: '',
    identityCardNumber: '',
    identityCardExpiryDate: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    attachmentFileName: '',
    attachmentBase64: '',
    attachmentTargetType: 'outro_documento',
    attachmentDocumentTitle: '',
    markDocumentationRegularized: false,
    resubmittedFromRequestId: '',
  });
  const [resubmitSourceRequest, setResubmitSourceRequest] = useState<MemberPortalRequest | null>(null);

  // Membro estritamente vinculado ao utilizador autenticado (sem fallback para outros membros)
  const member = getStrictLinkedMember(currentUser, state.members);
  const memberId = member?.id || '';
  const reconfirmationLock = evaluateMemberReconfirmationPeriodLock({
    member,
    enrollmentConfig: state.settings.enrollmentConfig,
    reconfirmationRequests: state.reconfirmationRequests,
  });

  // Atividades autorizadas pelo Diretor e Reuniões da Comissão em que o membro está selecionado
  const todayISO = getTodayISODate();
  const portalViewerContext = {
    member,
    user: currentUser,
    users: state.users,
  };
  const portalActivities = getMemberPortalVisibleActivities(state.activities, portalViewerContext);
  const highlightedCommissionMeetings = member
    ? getMemberPortalHighlightedCommissionMeetings(state.activities, portalViewerContext, todayISO)
    : [];
  const upcomingPortalActivities = portalActivities.filter((a) => {
    const refDate = getActivityDateOnly(a.endDate) || getActivityDateOnly(a.startDate);
    return refDate >= todayISO && a.stage !== 'realizado';
  });
  const pastPortalActivities = portalActivities
    .filter((a) => {
      const refDate = getActivityDateOnly(a.endDate) || getActivityDateOnly(a.startDate);
      return refDate < todayISO || a.stage === 'realizado';
    })
    .slice()
    .reverse();

  const [selectedTrainingProgress, setSelectedTrainingProgress] = useState<MemberTrainingProgress | null>(null);
  const [attendanceStatusFilter, setAttendanceStatusFilter] = useState<'todos' | 'presente' | 'falta'>('todos');

  const attendanceHistory = buildMemberAttendanceHistory(state.activities || [], memberId);
  const myRecordedAttendances = attendanceHistory.entries;
  const myPresentCount = attendanceHistory.presentCount;
  const myAttendancePct = attendanceHistory.attendancePct;

  // Dados exclusivos do membro
  const myReceipts = state.receipts.filter((r) => r.memberId === member?.id);
  const myProofs = state.paymentProofs.filter((p) => p.memberId === member?.id);
  const myTraining = state.trainingProgress.filter((p) => p.memberId === member?.id);
  const myCirculars = (state.circulars || []).filter(c => c.targetRoles.includes(currentUser.role));

  const activeQuotaConfig = resolveQuotaConfig(state.settings, state.fees);
  const myQuotaSummary = member
    ? calculateMemberQuotaSummary(
        member,
        activeQuotaConfig,
        state.fees,
        state.receipts,
        getTodayISODate(),
        state.quotaWaivers || [],
        state.quotaExemptions || []
      )
    : null;
  const myTripartiteSemaphore = member
    ? evaluateMemberTripartiteSemaphore({
        member,
        settings: state.settings,
        fees: state.fees || [],
        receipts: state.receipts || [],
        quotaWaivers: state.quotaWaivers || [],
        quotaExemptions: state.quotaExemptions || [],
        quotaAgreements: state.quotaAgreements || [],
        paymentProofs: state.paymentProofs || [],
        reconfirmationRequests: state.reconfirmationRequests || [],
        todayISO,
      })
    : null;

  const myMessages = (state.messages || [])
    .filter((msg) => (member ? isMemberMessageRecipient(msg, member) : false))
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const unreadMessagesCount = member
    ? myMessages.filter((m) => !hasMemberConfirmedRead(m, member.id)).length
    : 0;
  const [replyInputMap, setReplyInputMap] = useState<Record<string, string>>({});
  const [replyFeedback, setReplyFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [viewingMessageAttachment, setViewingMessageAttachment] = useState<ViewingDocumentPayload | null>(null);


  const selectableInstitutionalFees = getSelectableInstitutionalFees(state.fees, state.settings);
  const unresolvedRejectedProofs = getUnresolvedRejectedProofs(myProofs, member?.id);
  const unresolvedRejectedPortalRequests = getUnresolvedRejectedPortalRequests(
    state.requests || [],
    member?.id
  );
  const replacedPortalRequestIds = getReplacedPortalRequestIds(state.requests || [], member?.id);
  const memberBiValidity = member
    ? evaluateIdentityCardValidity(member.identityCardExpiryDate)
    : null;
  const myAgreements = (state.quotaAgreements || [])
    .filter((ag) => ag.memberId === member?.id)
    .slice()
    .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
  const activeOrProposedAgreement = getActiveOrProposedAgreementForMember(
    state.quotaAgreements || [],
    member?.id
  );
  const [isAgreementProposalOpen, setIsAgreementProposalOpen] = useState(false);
  const [agreementProposalForm, setAgreementProposalForm] = useState<{
    installmentsCount: number;
    frequency: QuotaAgreementFrequency;
    firstDueDate: string;
    notes: string;
  }>({
    installmentsCount: 3,
    frequency: 'mensal',
    firstDueDate: getTodayISODate(),
    notes: '',
  });
  const [agreementProposalError, setAgreementProposalError] = useState<string | null>(null);
  const [cancellingAgreementId, setCancellingAgreementId] = useState<string | null>(null);
  const [agreementCancelReason, setAgreementCancelReason] = useState('');

  const quickProofOptions = buildQuickProofItemsForMember({
    memberQuotaSummary: myQuotaSummary,
    selectableFees: selectableInstitutionalFees,
    defaultQuotaFeeId: activeQuotaConfig.activeQuotaFeeId,
    quotaAgreements: state.quotaAgreements || [],
    todayISO,
  });

  const openSecretariatRequestModal = (opts?: {
    subtype?: MemberPortalRequestSubtype;
    resubmitRequest?: MemberPortalRequest;
  }) => {
    setUpdateRequestError(null);
    if (opts?.resubmitRequest) {
      const src = opts.resubmitRequest;
      setResubmitSourceRequest(src);
      setUpdateRequestForm({
        requestSubtype: src.requestSubtype || 'atualizacao_cadastral',
        subject: src.subject || 'Correção de Pedido à Secretaria',
        details: src.details || '',
        phone: src.proposedChanges?.phone || '',
        address: src.proposedChanges?.address || '',
        email: src.proposedChanges?.email || '',
        identityCardNumber: src.proposedChanges?.identityCardNumber || '',
        identityCardExpiryDate: src.proposedChanges?.identityCardExpiryDate || '',
        emergencyContactName: src.proposedChanges?.emergencyContactName || '',
        emergencyContactPhone: src.proposedChanges?.emergencyContactPhone || '',
        attachmentFileName: '',
        attachmentBase64: '',
        attachmentTargetType:
          src.attachmentTargetType ||
          (src.requestSubtype === 'renovacao_bi' ? 'bi' : 'outro_documento'),
        attachmentDocumentTitle: src.attachmentDocumentTitle || '',
        markDocumentationRegularized:
          src.markDocumentationRegularized ??
          Boolean(member?.documentationStatus === 'falta_documento' && src.requestSubtype === 'regularizacao_documental'),
        resubmittedFromRequestId: src.id,
      });
      setIsUpdateRequestModalOpen(true);
      return;
    }

    setResubmitSourceRequest(null);
    const subtype: MemberPortalRequestSubtype =
      opts?.subtype ||
      (member?.documentationStatus === 'falta_documento'
        ? 'regularizacao_documental'
        : memberBiValidity?.isExpired || memberBiValidity?.isExpiringSoon
        ? 'renovacao_bi'
        : 'atualizacao_cadastral');

    const defaultSubject =
      subtype === 'regularizacao_documental'
        ? 'Regularização Documental — Envio de Documento em Falta'
        : subtype === 'renovacao_bi'
        ? 'Renovação / Atualização de B.I.'
        : 'Atualização de Contactos / Morada';

    setUpdateRequestForm({
      requestSubtype: subtype,
      subject: defaultSubject,
      details:
        subtype === 'regularizacao_documental' && member?.missingDocumentsNote
          ? `Entrega referente à pendência indicada pela Secretaria: ${member.missingDocumentsNote}`
          : '',
      phone: '',
      address: '',
      email: '',
      identityCardNumber: subtype === 'renovacao_bi' ? member?.identityCardNumber || '' : '',
      identityCardExpiryDate: '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      attachmentFileName: '',
      attachmentBase64: '',
      attachmentTargetType: subtype === 'renovacao_bi' ? 'bi' : 'outro_documento',
      attachmentDocumentTitle:
        subtype === 'regularizacao_documental' && member?.missingDocumentsNote
          ? member.missingDocumentsNote
          : '',
      markDocumentationRegularized:
        subtype === 'regularizacao_documental' ||
        member?.documentationStatus === 'falta_documento',
      resubmittedFromRequestId: '',
    });
    setIsUpdateRequestModalOpen(true);
  };

  const resolveProofTargetAccount = (
    feeDefinitionId?: string,
    paymentMethod?: PaymentMethod,
    fallbackAccountId?: string
  ) =>
    resolveFeeTargetAccountDetail({
      feeDefinitionId,
      fees: state.fees,
      accounts: state.accounts,
      settings: state.settings,
      paymentMethod,
      fallbackAccountId,
    });

  // Formulário Comprovativo
  const initialProofFeeId = selectableInstitutionalFees[0]?.id || DEFAULT_QUOTA_FEE_ID;
  const [proofForm, setProofForm] = useState({
    feeDefinitionId: initialProofFeeId,
    amountStr: '2500',
    paymentMethod: 'multicaixa_express' as PaymentMethod,
    referenceCode: '',
    paymentDate: getTodayISODate(),
    fileName: '',
    base64: '',
    accountId:
      resolveProofTargetAccount(initialProofFeeId, 'multicaixa_express').account?.id ||
      state.accounts[0]?.id ||
      '',
    resubmittedFromProofId: '',
    quotaAgreementId: '',
    quotaInstallmentId: '',
    quotaInstallmentNumber: undefined as number | undefined,
    notes: '',
  });
  const [resubmitSourceProof, setResubmitSourceProof] = useState<PaymentProofReport | null>(null);

  const openProofModal = (opts?: {
    feeDefinitionId?: string;
    amountInCents?: number;
    resubmitProof?: PaymentProofReport;
    quotaAgreementId?: string;
    quotaInstallmentId?: string;
    quotaInstallmentNumber?: number;
    notes?: string;
  }) => {
    setProofSubmitError(null);
    setFileUploadError(null);

    if (opts?.resubmitProof) {
      const src = opts.resubmitProof;
      const srcFeeId =
        src.feeDefinitionId || selectableInstitutionalFees[0]?.id || DEFAULT_QUOTA_FEE_ID;
      const resolvedSrcAcc = resolveProofTargetAccount(
        srcFeeId,
        src.paymentMethod || 'multicaixa_express',
        src.accountId
      );
      setResubmitSourceProof(src);
      setProofForm({
        feeDefinitionId: srcFeeId,
        amountStr: String(Math.max(1, Math.round(src.amountInCents / 100))),
        paymentMethod: src.paymentMethod || 'multicaixa_express',
        referenceCode: src.referenceCode || '',
        paymentDate: getTodayISODate(),
        fileName: '',
        base64: '',
        accountId: resolvedSrcAcc.account?.id || src.accountId || state.accounts[0]?.id || '',
        resubmittedFromProofId: src.id,
        quotaAgreementId: src.quotaAgreementId || '',
        quotaInstallmentId: src.quotaInstallmentId || '',
        quotaInstallmentNumber: src.quotaInstallmentNumber,
        notes: src.notes || '',
      });
      setIsProofModalOpen(true);
      return;
    }

    setResubmitSourceProof(null);
    const defaultQuick = quickProofOptions[0];
    const targetFeeId =
      opts?.feeDefinitionId ||
      defaultQuick?.feeDefinitionId ||
      selectableInstitutionalFees[0]?.id ||
      DEFAULT_QUOTA_FEE_ID;
    const targetFee = selectableInstitutionalFees.find((f) => f.id === targetFeeId);
    const defaultAmountCents =
      typeof opts?.amountInCents === 'number' && opts.amountInCents > 0
        ? opts.amountInCents
        : defaultQuick && defaultQuick.feeDefinitionId === targetFeeId
        ? defaultQuick.amountInCents
        : targetFee?.amountInCents || activeQuotaConfig.amountInCents || 50000;
    const resolvedTargetAcc = resolveProofTargetAccount(
      targetFeeId,
      'multicaixa_express',
      targetFee?.accountId
    );
    const useQuickAgreement =
      !opts?.feeDefinitionId && !opts?.quotaAgreementId && defaultQuick?.quotaAgreementId;

    setProofForm({
      feeDefinitionId: targetFeeId,
      amountStr: String(Math.max(1, Math.round(defaultAmountCents / 100))),
      paymentMethod: 'multicaixa_express',
      referenceCode: '',
      paymentDate: getTodayISODate(),
      fileName: '',
      base64: '',
      accountId: resolvedTargetAcc.account?.id || state.accounts[0]?.id || '',
      resubmittedFromProofId: '',
      quotaAgreementId:
        opts?.quotaAgreementId || (useQuickAgreement ? defaultQuick?.quotaAgreementId || '' : ''),
      quotaInstallmentId:
        opts?.quotaInstallmentId || (useQuickAgreement ? defaultQuick?.quotaInstallmentId || '' : ''),
      quotaInstallmentNumber:
        opts?.quotaInstallmentNumber ??
        (useQuickAgreement ? defaultQuick?.quotaInstallmentNumber : undefined),
      notes: opts?.notes || '',
    });
    setIsProofModalOpen(true);
  };

  // Estados para Redefinição de Senha (1 vez a cada 2 meses)
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [passwordFeedback, setPasswordFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isRequestingAdminReset, setIsRequestingAdminReset] = useState(false);

  // Cálculo da janela de 2 meses (60 dias)
  const COOLDOWN_DAYS = 60;
  const lastChangedMs = currentUser.lastPasswordChangedAt
    ? new Date(currentUser.lastPasswordChangedAt).getTime()
    : null;
  const nowMs = Date.now();
  const elapsedDays = lastChangedMs ? (nowMs - lastChangedMs) / (1000 * 60 * 60 * 24) : 999;
  const isCooldownActive = elapsedDays < COOLDOWN_DAYS;
  const daysRemaining = isCooldownActive ? Math.ceil(COOLDOWN_DAYS - elapsedDays) : 0;
  const nextAllowedDate = lastChangedMs
    ? new Date(lastChangedMs + COOLDOWN_DAYS * 24 * 60 * 60 * 1000).toISOString()
    : null;

  const handleSelfPasswordResetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPasswordInput.length < 6) {
      setPasswordFeedback({ type: 'error', message: 'A palavra-passe deve conter pelo menos 6 caracteres.' });
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      setPasswordFeedback({ type: 'error', message: 'A confirmação de palavra-passe não coincide.' });
      return;
    }
    const res = selfResetPassword(newPasswordInput);
    if (res.success) {
      setPasswordFeedback({ type: 'success', message: 'Palavra-passe alterada com sucesso! A próxima alteração direta no portal estará disponível daqui a 2 meses.' });
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      setTimeout(() => {
        setIsPasswordModalOpen(false);
        setPasswordFeedback(null);
      }, 3500);
    } else {
      setPasswordFeedback({ type: 'error', message: res.error || 'Erro ao alterar palavra-passe.' });
    }
  };

  const handleFallbackSystemReset = () => {
    setIsRequestingAdminReset(true);
    const res = requestPasswordReset(currentUser.email);
    setIsRequestingAdminReset(false);
    if (res.success) {
      setPasswordFeedback({
        type: 'success',
        message: 'Pedido oficial enviado com sucesso! O Administrador Técnico foi notificado no módulo de Auditoria e fornecerá uma nova palavra-passe temporária.',
      });
    } else {
      setPasswordFeedback({ type: 'error', message: res.error || 'Erro ao enviar pedido ao Administrador.' });
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileUploadError(null);
    setIsProcessingFile(true);
    try {
      const processed = await processProofFile(file);
      setProofForm((prev) => ({
        ...prev,
        fileName: processed.fileName,
        base64: processed.base64,
      }));
    } catch (err: any) {
      setFileUploadError(err.message || 'Erro ao processar ficheiro.');
      e.target.value = '';
    } finally {
      setIsProcessingFile(false);
    }
  };

  const [proofSubmitError, setProofSubmitError] = useState<string | null>(null);
  const [portalActionSuccess, setPortalActionSuccess] = useState<string | null>(null);
  const [portalActionCertificate, setPortalActionCertificate] = useState<EnrollmentCompletionCertificate | null>(null);
  const [printingCertificate, setPrintingCertificate] =
    useState<EnrollmentCompletionCertificate | null>(null);

  const handleProofSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setProofSubmitError(null);
    const fee = selectableInstitutionalFees.find(f => f.id === proofForm.feeDefinitionId) || selectableInstitutionalFees[0];
    const res = submitPaymentProof({
      feeDefinitionId: fee?.id || proofForm.feeDefinitionId,
      feeTitle: fee?.title || 'Quota Regular (Cada Domingo)',
      amountInCents: parseKzToCents(proofForm.amountStr),
      paymentMethod: proofForm.paymentMethod,
      referenceCode: proofForm.referenceCode.trim(),
      paymentDate: proofForm.paymentDate,
      attachmentFileName: proofForm.fileName,
      attachmentBase64: proofForm.base64,
      accountId: proofForm.accountId,
      resubmittedFromProofId: proofForm.resubmittedFromProofId || undefined,
      quotaAgreementId: proofForm.quotaAgreementId || undefined,
      quotaInstallmentId: proofForm.quotaInstallmentId || undefined,
      quotaInstallmentNumber: proofForm.quotaInstallmentNumber,
      notes: proofForm.notes.trim() || undefined,
    });
    
    if (res.success) {
      setIsProofModalOpen(false);
      setResubmitSourceProof(null);
      setProofSubmitError(null);
      setPortalActionSuccess(
        proofForm.resubmittedFromProofId
          ? 'Comprovativo corrigido reenviado com sucesso! A Tesouraria foi notificada para nova conferência.'
          : 'Comprovativo submetido com sucesso! Aguarda conferência da Tesouraria.'
      );
      setTimeout(() => setPortalActionSuccess(null), 4000);
      const resetFeeId = selectableInstitutionalFees[0]?.id || DEFAULT_QUOTA_FEE_ID;
      const resetAcc = resolveProofTargetAccount(resetFeeId, 'multicaixa_express');
      setProofForm({
        feeDefinitionId: resetFeeId,
        amountStr: String(Math.max(1, Math.round((selectableInstitutionalFees[0]?.amountInCents || 50000) / 100))),
        paymentMethod: 'multicaixa_express',
        referenceCode: '',
        paymentDate: getTodayISODate(),
        fileName: '',
        base64: '',
        accountId: resetAcc.account?.id || state.accounts[0]?.id || '',
        resubmittedFromProofId: '',
        quotaAgreementId: '',
        quotaInstallmentId: '',
        quotaInstallmentNumber: undefined,
        notes: '',
      });
    } else {
      setProofSubmitError(res.error || 'Erro ao submeter comprovativo.');
    }
  };



  // Estados das Abas do Portal
  const [activePortalTab, setActivePortalTab] = useState<'geral' | 'agenda' | 'sugestoes' | 'mensagens'>('geral');
  const [agendaScopeFilter, setAgendaScopeFilter] = useState<'proximas' | 'anteriores'>('proximas');

  React.useEffect(() => {
    if (!requestedTab?.tab) return;
    if (
      requestedTab.tab === 'geral' ||
      requestedTab.tab === 'agenda' ||
      requestedTab.tab === 'sugestoes' ||
      requestedTab.tab === 'mensagens'
    ) {
      setActivePortalTab(requestedTab.tab);
    }
  }, [requestedTab]);

  React.useEffect(() => {
    if (activePortalTab === 'mensagens' && member) {
      myMessages.forEach((msg) => {
        // Mensagens que não exigem confirmação explícita são marcadas automaticamente ao abrir a caixa
        if (msg.requireReadConfirmation === false && !hasMemberConfirmedRead(msg, member.id)) {
          markMessageAsRead(msg.id, member.id);
        }
      });
    }
  }, [activePortalTab, member?.id, myMessages.length]);

  const [directorSuggestionTab, setDirectorSuggestionTab] = useState<'todos' | 'meus'>('todos');
  const isDirectorOrAdmin = currentUser.role === 'diretor' || currentUser.role === 'admin_tecnico';

  const [isSuggestionModalOpen, setIsSuggestionModalOpen] = useState(false);
  const [suggestionForm, setSuggestionForm] = useState<{
    category: SuggestionCategory;
    subject: string;
    content: string;
    isAnonymous: boolean;
  }>({
    category: 'geral',
    subject: '',
    content: '',
    isAnonymous: false,
  });
  const [isSubmittingSuggestion, setIsSubmittingSuggestion] = useState(false);
  const [suggestionFeedback, setSuggestionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Estados para Resposta do Diretor
  const [selectedSuggestionToReply, setSelectedSuggestionToReply] = useState<MemberSuggestion | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyAutoMarkViewed, setReplyAutoMarkViewed] = useState(true);
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);

  // Estado para Detalhes de Sugestão
  const [selectedSuggestionToView, setSelectedSuggestionToView] = useState<MemberSuggestion | null>(null);

  // Filtros
  const [suggestionStatusFilter, setSuggestionStatusFilter] = useState<string>('all');
  const [suggestionCategoryFilter, setSuggestionCategoryFilter] = useState<string>('all');
  const [suggestionSearch, setSuggestionSearch] = useState('');

  const allSuggestions = state.suggestions || [];
  
  // Sugestões exclusivas do próprio membro vinculado
  const mySuggestions = member
    ? allSuggestions.filter((s) => s.memberId === member.id)
    : [];

  // Sugestões para visualização do Diretor
  const directorSuggestions = allSuggestions.filter((s) => {
    if (suggestionStatusFilter !== 'all') {
      if (suggestionStatusFilter === 'pendente' && s.viewedByDirector) return false;
      if (suggestionStatusFilter === 'visualizado' && (!s.viewedByDirector || s.status === 'respondido')) return false;
      if (suggestionStatusFilter === 'respondido' && s.status !== 'respondido') return false;
    }
    if (suggestionCategoryFilter !== 'all' && s.category !== suggestionCategoryFilter) {
      return false;
    }
    if (suggestionSearch.trim()) {
      const q = suggestionSearch.toLowerCase();
      const matchSubject = s.subject.toLowerCase().includes(q);
      const matchContent = s.content.toLowerCase().includes(q);
      const matchAuthor = s.isAnonymous ? false : s.memberName.toLowerCase().includes(q);
      if (!matchSubject && !matchContent && !matchAuthor) return false;
    }
    return true;
  });

  const unviewedCount = allSuggestions.filter((s) => !s.viewedByDirector).length;
  const answeredCount = mySuggestions.filter((s) => s.status === 'respondido').length;

  const handleSuggestionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!suggestionForm.subject.trim() || !suggestionForm.content.trim()) {
      setSuggestionFeedback({ type: 'error', message: 'O assunto e a mensagem são obrigatórios.' });
      return;
    }
    setIsSubmittingSuggestion(true);
    setSuggestionFeedback(null);
    const res = submitMemberSuggestion({
      category: suggestionForm.category,
      subject: suggestionForm.subject,
      content: suggestionForm.content,
      isAnonymous: suggestionForm.isAnonymous,
    });
    setIsSubmittingSuggestion(false);
    if (res.success) {
      setSuggestionFeedback({
        type: 'success',
        message: 'A sua sugestão foi enviada confidencialmente à Direção! O Diretor poderá visualizá-la e responder diretamente.',
      });
      setSuggestionForm({
        category: 'geral',
        subject: '',
        content: '',
        isAnonymous: false,
      });
      setTimeout(() => {
        setIsSuggestionModalOpen(false);
        setSuggestionFeedback(null);
        setActivePortalTab('sugestoes');
      }, 1800);
    } else {
      setSuggestionFeedback({ type: 'error', message: res.error || 'Erro ao enviar sugestão.' });
    }
  };

  const handleDirectorReplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSuggestionToReply) return;
    setReplyError(null);
    setIsSubmittingReply(true);
    const res = respondToSuggestion(
      selectedSuggestionToReply.id,
      replyText,
      replyAutoMarkViewed
    );
    setIsSubmittingReply(false);
    if (res.success) {
      setSelectedSuggestionToReply(null);
      setReplyText('');
      setReplyError(null);
    } else {
      setReplyError(res.error || 'Erro ao gravar resposta.');
    }
  };

  const handleQuickMarkViewed = (suggestionId: string) => {
    markSuggestionAsViewed(suggestionId);
  };

  if (!member || !can('member_portal', 'VIEW')) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 max-w-xl mx-auto text-center space-y-3 shadow-xs">
        <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-base font-black text-slate-900 dark:text-white">
          Acesso Restrito ao Portal do Membro
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Esta conta de utilizador não está vinculada a nenhuma ficha de membro oficial. Apenas utilizadores vinculados a um membro têm acesso ao Portal do Membro, garantindo que cada pessoa visualize e interaja exclusivamente com os seus próprios dados e registos.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {portalActionSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs font-semibold flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{portalActionSuccess}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {portalActionCertificate && (
              <>
                <button
                  type="button"
                  onClick={() => setPrintingCertificate(portalActionCertificate)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-900 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir Comprovativo</span>
                </button>
                {portalActionCertificate.type !== 'inscricao' && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadEnrollmentCompletionCertificatePdf({
                        certificate: portalActionCertificate,
                        settings: state.settings,
                        member,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar Comprovativo ({portalActionCertificate.certificateNumber})</span>
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setPortalActionSuccess(null);
                setPortalActionCertificate(null);
              }}
              className="text-emerald-700 hover:text-emerald-950 font-bold ml-1 text-sm cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* Topo do Portal */}
      <div className="bg-slate-900 text-white p-6 rounded-xl border border-slate-800 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-widest text-blue-400 font-bold">
              Área Exclusiva do Membro · Clube de Embaixadores Pioneiros D'Alvorada
            </div>
            <h1 className="text-2xl font-black text-slate-100 mt-1">{member.fullName}</h1>
            <p className="text-xs text-slate-300 mt-0.5">
              Matrícula Oficial: <strong>{member.manualNumber}</strong> · Equipa: <strong>{getMemberTeamLabel(member, state.users)}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setIsDigitalCardOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-amber-300 bg-slate-800 hover:bg-slate-700 active:bg-slate-850 rounded-lg border border-amber-400/50 shadow-xs transition-colors cursor-pointer"
              title="Visualizar o meu Cartão Digital Oficial com QR Code"
            >
              <CreditCard className="w-3.5 h-3.5 text-amber-400" />
              <span>O Meu Cartão Digital</span>
            </button>
            <button
              onClick={() => setIsDigitalCardOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-blue-800 hover:bg-blue-700 rounded-lg border border-blue-900 shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Gerar PDF para impressão do cartão digital"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir Cartão (PDF)</span>
            </button>
            {member && (
              <button
                type="button"
                onClick={() => {
                  const myDossier = buildMemberDossierData(member, state, todayISO);
                  downloadMemberHistoricalPassportPdf({
                    member,
                    dossier: myDossier,
                    settings: state.settings,
                    users: state.users,
                    issuedByName: currentUser.name,
                    includeFinancial: true,
                    includeTraining: true,
                  });
                  setPortalActionSuccess('O seu Passaporte Histórico completo foi gerado em PDF.');
                  setTimeout(() => setPortalActionSuccess(null), 4000);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-100 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-600 shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Descarregar Passaporte Histórico / Dossiê Completo em PDF"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                <span>Passaporte (PDF)</span>
              </button>
            )}
            <button
              onClick={() => {
                setPasswordFeedback(null);
                setNewPasswordInput('');
                setConfirmPasswordInput('');
                setIsPasswordModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition-colors"
              title="Redefinir palavra-passe da conta (permitido 1 vez a cada 2 meses)"
            >
              <Key className="w-3.5 h-3.5 text-amber-400" />
              <span>Redefinir Senha</span>
            </button>
            <button
              onClick={() => openProofModal()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Reportar Pagamento</span>
            </button>
          </div>
        </div>
      </div>

      {/* Barra de Seleção de Abas do Portal */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5 rounded-xl shadow-xs">
        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            onClick={() => setActivePortalTab('geral')}
            className={`px-3 py-2 text-xs font-bold rounded-lg flex items-center gap-2 transition-colors cursor-pointer shrink-0 ${
              activePortalTab === 'geral'
                ? 'bg-blue-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Meu Painel Pessoal & Registos</span>
          </button>
          <button
            onClick={() => setActivePortalTab('agenda')}
            className={`px-3 py-2 text-xs font-bold rounded-lg flex items-center gap-2 transition-colors cursor-pointer shrink-0 ${
              activePortalTab === 'agenda'
                ? 'bg-blue-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Agenda do Clube</span>
            {upcomingPortalActivities.length > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-black bg-emerald-600 text-white rounded-full">
                {upcomingPortalActivities.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActivePortalTab('sugestoes')}
            className={`px-3 py-2 text-xs font-bold rounded-lg flex items-center gap-2 transition-colors cursor-pointer ${
              activePortalTab === 'sugestoes'
                ? 'bg-amber-500 text-amber-950 shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
            }`}
          >
            <Lightbulb className="w-4 h-4" />
            <span>
              {isDirectorOrAdmin ? 'Aba de Sugestões da Direção' : 'Sugestões à Direção (Confidencial)'}
            </span>
            {isDirectorOrAdmin && unviewedCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-black bg-rose-600 text-white rounded-full">
                {unviewedCount} {unviewedCount === 1 ? 'não lida' : 'não lidas'}
              </span>
            )}
            {!isDirectorOrAdmin && answeredCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-black bg-emerald-700 text-white rounded-full">
                {answeredCount} resp.
              </span>
            )}
          </button>
          <button
            onClick={() => setActivePortalTab('mensagens')}
            className={`px-3 py-2 text-xs font-bold rounded-lg flex items-center gap-2 transition-colors cursor-pointer ${
              activePortalTab === 'mensagens'
                ? 'bg-blue-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span>Mensagens e Avisos</span>
            {unreadMessagesCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-black bg-rose-600 text-white rounded-full">
                {unreadMessagesCount} {unreadMessagesCount === 1 ? 'nova' : 'novas'}
              </span>
            )}
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-[11px] text-slate-500">
          <Lock className="w-3.5 h-3.5 text-amber-600" />
          <span>Canal Seguro & Confidencial Diretor ↔ Membro</span>
        </div>
      </div>

      {activePortalTab === 'geral' && (() => {
        const biValidity = evaluateIdentityCardValidity(member.identityCardExpiryDate);
        return (
        <div className="space-y-6">
          {biValidity.isExpired && (
            <div className="bg-rose-50 border border-rose-300 p-4 rounded-xl text-xs text-rose-950 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 shrink-0 text-rose-700 mt-0.5" />
              <div>
                <span className="font-bold">Bilhete de Identidade (B.I.) Expirado: </span>
                O seu B.I. expirou em <strong>{formatDateAO(member.identityCardExpiryDate)}</strong>.{' '}
                {enrollmentAvailability.isReconfirmationOpen
                  ? 'Atualize os dados do seu B.I. através do botão «Fazer Reconfirmação de Dados» abaixo.'
                  : 'Apresente o seu B.I. renovado na Secretaria para atualização da ficha.'}
              </div>
            </div>
          )}

          {/* Destaque Automático: Reuniões da Comissão para Participantes Selecionados */}
          {highlightedCommissionMeetings.length > 0 && (
            <div className="bg-gradient-to-r from-amber-50 via-white to-blue-50 rounded-xl border-2 border-amber-300 shadow-xs p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-200 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-700 shrink-0">
                    <Star className="w-4 h-4 fill-amber-500 text-amber-600" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 text-[10px] font-black uppercase bg-amber-500 text-white rounded">
                        Em Destaque
                      </span>
                      <h2 className="text-xs font-black uppercase tracking-wider text-slate-900">
                        Reunião da Comissão ({highlightedCommissionMeetings.length})
                      </h2>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Convocatória automática e exclusiva para os membros selecionados para esta reunião.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActivePortalTab('agenda');
                    setAgendaScopeFilter('proximas');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-900 hover:underline cursor-pointer self-start sm:self-auto"
                >
                  <span>Abrir na Agenda</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {highlightedCommissionMeetings.map((act) => {
                  const tRange = getActivityTimeRangeLabel(act);
                  const endDateOnly = getActivityDateOnly(act.endDate);
                  const startDateOnly = getActivityDateOnly(act.startDate);
                  const hasDistinctEnd = Boolean(endDateOnly && endDateOnly !== startDateOnly);
                  const autoRole =
                    (COMMISSION_AUTOMATIC_ROLES.includes(currentUser.role) ? currentUser.role : null) ||
                    getAutomaticCommissionRoleForMember(member, state.users);

                  return (
                    <div
                      key={act.id}
                      className="p-4 rounded-xl bg-white border border-amber-200 shadow-2xs space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase bg-purple-100 text-purple-900 border border-purple-200 rounded">
                          <Star className="w-3 h-3 text-amber-600 fill-amber-500" />
                          <span>Reunião da Comissão</span>
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold rounded border ${
                            autoRole
                              ? 'bg-amber-50 text-amber-900 border-amber-200'
                              : 'bg-blue-50 text-blue-900 border-blue-200'
                          }`}
                        >
                          {autoRole
                            ? `Convocatória Automática · ${ROLE_LABELS[autoRole]?.label || autoRole}`
                            : 'Selecionado pela Secretaria/Direção'}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-sm font-black text-slate-900">{act.title}</h3>
                        <div className="text-[11px] text-slate-600 mt-1 flex items-center gap-2.5 flex-wrap">
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <Calendar className="w-3.5 h-3.5 text-blue-900" />
                            <span>
                              {formatDateAO(act.startDate)}
                              {hasDistinctEnd ? ` até ${formatDateAO(act.endDate)}` : ''}
                            </span>
                          </span>
                          {tRange && (
                            <span className="inline-flex items-center gap-1 font-semibold">
                              <Clock className="w-3.5 h-3.5 text-blue-900" />
                              <span>{tRange}</span>
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            <span>{act.location}</span>
                          </span>
                        </div>
                      </div>

                      {act.description && (
                        <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-100 rounded-lg p-2.5 line-clamp-2">
                          {act.description}
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[10px] font-bold uppercase text-blue-900 bg-blue-50 px-2 py-0.5 rounded">
                          Fase: {getActivityStageLabel(act.stage)}
                        </span>
                        <button
                          type="button"
                          onClick={() => downloadActivityICS(act, state.settings.clubName)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>Exportar .ics</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Situação Documental e Reconfirmação na Secretaria */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-blue-900" />
                <span>Situação Cadastral e Documental na Secretaria</span>
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                {member.status !== 'arquivado' && member.status !== 'transferido' && (
                  <button
                    type="button"
                    onClick={() => openSecretariatRequestModal({ subtype: 'atualizacao_cadastral' })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Pedir Atualização / Enviar Documento</span>
                  </button>
                )}
                {enrollmentAvailability.isReconfirmationOpen &&
                  member.status !== 'arquivado' &&
                  member.status !== 'transferido' &&
                  (reconfirmationLock.isLocked ? (
                    <div
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border rounded-lg whitespace-nowrap shrink-0 ${
                        reconfirmationLock.reason === 'pending_review'
                          ? 'text-amber-900 bg-amber-50 border-amber-200'
                          : 'text-emerald-900 bg-emerald-50 border-emerald-200'
                      }`}
                    >
                      {reconfirmationLock.reason === 'pending_review' ? (
                        <Clock className="w-3.5 h-3.5 text-amber-700" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                      )}
                      <span>
                        {reconfirmationLock.reason === 'pending_review'
                          ? 'Reconfirmação em Análise'
                          : 'Reconfirmação Concluída neste Período'}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsReconfirmationModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Fazer Reconfirmação de Dados</span>
                    </button>
                  ))}
              </div>
            </div>

            {myTripartiteSemaphore && (
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">Semáforo Tripartido do Membro</span>
                  <span
                    className={`text-[11px] font-bold ${
                      myTripartiteSemaphore.overallColor === 'green'
                        ? 'text-emerald-700'
                        : myTripartiteSemaphore.overallColor === 'amber'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {myTripartiteSemaphore.overallLabel}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                  <span>
                    Secretaria:{' '}
                    <strong className={myTripartiteSemaphore.secretaria.color === 'red' ? 'text-rose-700' : myTripartiteSemaphore.secretaria.color === 'amber' ? 'text-amber-700' : 'text-emerald-700'}>
                      {myTripartiteSemaphore.secretaria.label}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Tesouraria:{' '}
                    <strong className={myTripartiteSemaphore.tesouraria.color === 'red' ? 'text-rose-700' : myTripartiteSemaphore.tesouraria.color === 'amber' ? 'text-amber-700' : 'text-emerald-700'}>
                      {myTripartiteSemaphore.tesouraria.label}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Membro:{' '}
                    <strong className={myTripartiteSemaphore.membro.color === 'red' ? 'text-rose-700' : myTripartiteSemaphore.membro.color === 'amber' ? 'text-amber-700' : 'text-emerald-700'}>
                      {myTripartiteSemaphore.membro.label}
                    </strong>
                  </span>
                </div>
                {member.reconfirmationTreasuryConditionStatus === 'aguardando_tesouraria' && (
                  <p className="text-[11px] text-amber-800 font-medium pt-1 border-t border-slate-200">
                    A sua reconfirmação está condicionada à confirmação/regularização financeira na Tesouraria
                    {member.reconfirmationTreasuryConditionReason
                      ? ` (${member.reconfirmationTreasuryConditionReason})`
                      : ''}.
                  </p>
                )}
              </div>
            )}

            {updateRequestFeedback && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg text-xs flex items-center justify-between gap-2">
                <span>{updateRequestFeedback}</span>
                <button
                  type="button"
                  onClick={() => setUpdateRequestFeedback(null)}
                  className="font-bold text-emerald-800 hover:underline cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            )}

            {/* Alerta Direto: Documentação em Falta Assinalada pela Secretaria */}
            {member.documentationStatus === 'falta_documento' && (
              <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="font-black text-amber-950">
                      Documentação em Falta na Secretaria
                    </div>
                    <p className="text-[11px] text-amber-900">
                      {member.missingDocumentsNote?.trim()
                        ? `Solicitado pela Secretaria: ${member.missingDocumentsNote}`
                        : 'A Secretaria assinalou que faltam documentos na sua ficha oficial.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openSecretariatRequestModal({ subtype: 'regularizacao_documental' })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white font-bold rounded-lg transition-colors shrink-0 self-start sm:self-auto cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Enviar Documento(s) em Falta</span>
                </button>
              </div>
            )}

            {/* Alerta Direto: B.I. Expirado ou a Expirar em 30 dias */}
            {memberBiValidity && (memberBiValidity.isExpired || memberBiValidity.isExpiringSoon) && (
              <div
                className={`p-3.5 border rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  memberBiValidity.isExpired
                    ? 'bg-rose-50 border-rose-300 text-rose-950'
                    : 'bg-amber-50 border-amber-300 text-amber-950'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <ShieldAlert
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      memberBiValidity.isExpired ? 'text-rose-700' : 'text-amber-700'
                    }`}
                  />
                  <div className="space-y-0.5">
                    <div className="font-black">
                      {memberBiValidity.isExpired
                        ? 'Bilhete de Identidade Expirado'
                        : `Bilhete de Identidade a Expirar (${memberBiValidity.label})`}
                    </div>
                    <p className="text-[11px] opacity-90">
                      Validade registada na ficha:{' '}
                      <strong>{formatDateAO(member.identityCardExpiryDate) || '—'}</strong>.
                      Atualize a nova data de validade e anexe a cópia do B.I. renovado para a Secretaria.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openSecretariatRequestModal({ subtype: 'renovacao_bi' })}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-white font-bold rounded-lg transition-colors shrink-0 self-start sm:self-auto cursor-pointer ${
                    memberBiValidity.isExpired
                      ? 'bg-rose-700 hover:bg-rose-800'
                      : 'bg-amber-700 hover:bg-amber-800'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Atualizar B.I. Agora</span>
                </button>
              </div>
            )}

            {/* Alerta Direto: Pedidos à Secretaria Rejeitados Sem Reenvio */}
            {unresolvedRejectedPortalRequests.length > 0 && (
              <div className="p-3.5 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-950 space-y-2.5">
                <div className="flex items-start gap-2">
                  <XCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-black">
                      {unresolvedRejectedPortalRequests.length === 1
                        ? 'Pedido à Secretaria Devolvido / Rejeitado'
                        : `${unresolvedRejectedPortalRequests.length} Pedidos à Secretaria Devolvidos / Rejeitados`}
                    </div>
                    <p className="text-[11px] text-rose-900">
                      Consulte o motivo indicado pela Secretaria e reenvie o pedido corrigido em 1 clique.
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  {unresolvedRejectedPortalRequests.map((rejReq) => (
                    <div
                      key={rejReq.id}
                      className="p-2.5 bg-white border border-rose-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-bold text-slate-900">
                          <span className="font-mono text-[10px] text-slate-500 mr-1.5">{rejReq.id}</span>
                          {rejReq.subject}
                        </div>
                        <p className="text-[11px] text-rose-800">
                          <strong>Motivo da Secretaria:</strong>{' '}
                          {rejReq.responseNotes || 'Dados ou documento precisam de correção.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openSecretariatRequestModal({ resubmitRequest: rejReq })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-lg transition-colors shrink-0 self-start sm:self-auto cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Corrigir e Reenviar</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Extrato Financeiro Consolidado & Certificados Oficiais em PDF */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 flex items-center justify-center text-emerald-800 dark:text-emerald-300">
                    <Banknote className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                      Extrato Financeiro Consolidado & Certificados em PDF
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Histórico unificado de pagamentos, quotas, recibos oficiais e certificados emitidos pela Tesouraria.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800">
                    Total Pago: {formatKz(myReceipts.reduce((sum, r) => sum + (r.amountPaidInCents || 0), 0))}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Coluna 1: Recibos Oficiais da Tesouraria */}
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-blue-900 dark:text-blue-400" />
                    <span>Recibos Oficiais ({myReceipts.length})</span>
                  </div>
                  <div className="max-h-[220px] overflow-y-auto space-y-2 pr-1">
                    {myReceipts.length === 0 ? (
                      <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-center text-[11px] text-slate-500">
                        Nenhum recibo oficial emitido até ao momento.
                      </div>
                    ) : (
                      myReceipts.map((rec) => {
                        const receiptDoc: OfficialDocument = {
                          id: rec.id,
                          documentNumber: rec.receiptNumber,
                          documentType: 'recibo',
                          title: `Recibo Oficial - ${rec.memberName}`,
                          year: state.settings.currentYear || getAngolaCurrentYear(),
                          issuedToName: rec.memberName,
                          issuedToMemberId: member.manualNumber || rec.memberId,
                          issuedByUserId: rec.treasurerUserId,
                          issuedByName: rec.treasurerName,
                          issuedByRole: rec.treasurerRole,
                          issuedAt: rec.paidAt,
                          contentData: {
                            valor: formatKz(rec.amountPaidInCents),
                            mes: rec.periodLabel,
                            metodo: rec.paymentMethod,
                            memberId: member.manualNumber || rec.memberId,
                            rubrica: rec.feeTitle,
                          },
                          isCancelled: rec.isCancelled || false,
                          cancellationReason: rec.cancellationReason,
                        };
                        return (
                          <div
                            key={rec.id}
                            className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                                <span className="font-mono text-[10px] text-blue-900 dark:text-blue-300">
                                  {rec.receiptNumber}
                                </span>
                                <span className="truncate">{rec.feeTitle}</span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {rec.periodLabel} · <strong className="font-mono text-emerald-800 dark:text-emerald-300">{formatKz(rec.amountPaidInCents)}</strong>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                downloadOfficialReceiptPdf({
                                  receipt: rec,
                                  settings: state.settings,
                                  member,
                                  users: state.users,
                                })
                              }
                              className="px-2.5 py-1.5 bg-blue-900 hover:bg-blue-800 text-white text-[11px] font-bold rounded-lg inline-flex items-center gap-1 shrink-0 cursor-pointer"
                              title="Baixar Recibo Oficial em PDF"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>PDF</span>
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Coluna 2: Certificados de Inscrição e Reconfirmação */}
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    <span>Certificados & Comprovativos Oficiais</span>
                  </div>
                  <div className="max-h-[220px] overflow-y-auto space-y-2 pr-1">
                    {(() => {
                      const allMyCerts = (state.enrollmentCertificates || []).filter(
                        (c) => c && (c.memberId === member.id || c.memberManualNumber === member.manualNumber)
                      );
                      const hasValidReconfCert = allMyCerts.some((c) => c.type === 'reconfirmacao');
                      const filteredCerts = allMyCerts.filter((c) => {
                        if (hasValidReconfCert) return c.type === 'reconfirmacao';
                        return c.type === 'inscricao';
                      });

                      if (filteredCerts.length === 0) {
                        return (
                          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-center text-[11px] text-slate-500">
                            Nenhum comprovativo oficial disponível no momento.
                          </div>
                        );
                      }
                      return filteredCerts.map((cert) => (
                        <div
                          key={cert.id}
                          className="p-3 bg-emerald-50/50 dark:bg-slate-800/70 border border-emerald-200 dark:border-emerald-800/60 rounded-lg flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                              <span className="font-mono text-[10px] text-emerald-800 dark:text-emerald-300">
                                {cert.certificateNumber}
                              </span>
                              <span className="truncate">
                                {cert.type === 'inscricao' ? 'Comprovativo de Inscrição' : 'Comprovativo de Reconfirmação'}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              {cert.reconfirmationPeriodLabel || cert.reconfirmationPeriodId || 'Inscrição Oficial'} · Emitido em {formatDateAO(cert.issuedAt)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setPrintingCertificate(cert)}
                            className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold rounded-lg inline-flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
                            title="Ver e Imprimir Comprovativo Oficial"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Ver Comprovativo</span>
                          </button>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              </div>
            </div>

            <EnrollmentStatusCard
              registeredMember={member}
              reconfirmationInfo={{
                isReconfirmationOpen: enrollmentAvailability.isReconfirmationOpen,
                periodId: enrollmentAvailability.periodId,
                onStartReconfirmation: !reconfirmationLock.isLocked
                  ? () => setIsReconfirmationModalOpen(true)
                  : undefined,
              }}
            />

            {(() => {
              const myRequests = (state.requests || [])
                .filter((r) => r.memberId === member.id && r.category === 'atualizacao_dados')
                .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
              if (myRequests.length === 0) return null;

              const statusMap: Record<
                MemberPortalRequest['status'],
                { label: string; color: string }
              > = {
                pendente: { label: 'Pendente', color: 'text-amber-800' },
                em_analise: { label: 'Em Análise', color: 'text-blue-800' },
                aprovado: { label: 'Aprovado e Aplicado', color: 'text-emerald-800' },
                concluido: { label: 'Concluído', color: 'text-emerald-800' },
                rejeitado: { label: 'Rejeitado', color: 'text-rose-800' },
              };

              return (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Os Meus Pedidos de Atualização e Documentos à Secretaria ({myRequests.length})
                  </div>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {myRequests.slice(0, 8).map((req) => {
                      const st = statusMap[req.status] || statusMap.pendente;
                      const changedFields = req.proposedChanges
                        ? Object.keys(req.proposedChanges).filter((k) => Boolean((req.proposedChanges as Record<string, unknown>)[k]))
                        : [];
                      const isReplaced = replacedPortalRequestIds.has(req.id);
                      const isUnresolvedRejected = req.status === 'rejeitado' && !isReplaced;

                      return (
                        <div key={req.id} className="p-3 bg-slate-50/40 text-xs space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 font-bold text-slate-900">
                              <span className="font-mono text-[11px] text-slate-500">{req.id}</span>
                              <span>{req.subject}</span>
                              {req.requestSubtype && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-900 border border-blue-200">
                                  {REQUEST_SUBTYPE_LABELS[req.requestSubtype]}
                                </span>
                              )}
                              {req.resubmittedFromRequestId && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                                  Reenvio Corrigido
                                </span>
                              )}
                              {isReplaced && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                                  Substituído por novo envio
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[11px]">
                              <span className="text-slate-500">{formatDateAO(req.createdAt)}</span>
                              <span aria-hidden="true">·</span>
                              <span className={`font-bold ${st.color}`}>{st.label}</span>
                            </div>
                          </div>
                          <p className="text-slate-600">{req.details}</p>
                          {changedFields.length > 0 && (
                            <div className="text-[11px] text-slate-600">
                              Campos propostos:{' '}
                              <span className="font-semibold text-slate-800">{changedFields.join(', ')}</span>
                            </div>
                          )}
                          {req.attachmentBase64 && (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setViewingPortalDoc({
                                    title: `Anexo · ${req.subject}`,
                                    fileName: req.attachmentFileName || `Anexo_${req.id}`,
                                    base64: req.attachmentBase64!,
                                  })
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-900 hover:underline cursor-pointer"
                              >
                                <Paperclip className="w-3 h-3" />
                                <span>Ver Anexo ({req.attachmentFileName || 'Documento'})</span>
                              </button>
                              {req.attachmentTargetType && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                  Destino: {ATTACHMENT_TARGET_LABELS[req.attachmentTargetType]}
                                </span>
                              )}
                            </div>
                          )}
                          {req.responseNotes && (
                            <div
                              className={`p-2 border rounded-lg text-[11px] mt-1 ${
                                req.status === 'rejeitado'
                                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                                  : 'bg-white border-slate-200 text-slate-700'
                              }`}
                            >
                              <strong>Resposta da Secretaria:</strong> {req.responseNotes}
                              {req.assignedUserName && (
                                <span className="text-slate-500"> · por {req.assignedUserName}</span>
                              )}
                            </div>
                          )}
                          {Array.isArray(req.history) && req.history.length > 0 && (
                            <div className="pt-1 space-y-1 border-t border-slate-100">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Histórico de Tramitação
                              </div>
                              <div className="space-y-0.5">
                                {req.history.map((h, idx) => (
                                  <div
                                    key={`${req.id}-h-${idx}`}
                                    className="text-[10px] text-slate-600 flex flex-wrap items-center gap-1.5"
                                  >
                                    <span className="font-mono text-slate-400">
                                      {formatDateTimeAO(h.updatedAt)}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-bold text-slate-800">
                                      {statusMap[h.status]?.label || h.status}
                                    </span>
                                    <span className="text-slate-500">({h.updatedBy})</span>
                                    {h.note && <span className="text-slate-700">— {h.note}</span>}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          {isUnresolvedRejected && (
                            <div className="pt-1">
                              <button
                                type="button"
                                onClick={() => openSecretariatRequestModal({ resubmitRequest: req })}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>Corrigir e Reenviar à Secretaria</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Alerta Institucional de Pagamentos */}
          <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl text-xs text-amber-900 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0 text-amber-700 mt-0.5" />
            <div>
              <span className="font-bold">Aviso da Tesouraria: </span>
              A submissão de comprovativo de pagamento não constitui confirmação automática. A regularização
              da quota só é oficial após conferência bancária pelo Tesoureiro e emissão do respetivo recibo.
            </div>
          </div>

          {/* Alerta Direto: Comprovativos Rejeitados que Aguardam Reenvio Corrigido */}
          {unresolvedRejectedProofs.length > 0 && (
            <div className="bg-rose-50 border border-rose-300 p-4 rounded-xl text-xs text-rose-950 space-y-3">
              <div className="flex items-start gap-2.5">
                <XCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-black text-rose-950">
                    {unresolvedRejectedProofs.length === 1
                      ? 'Comprovativo Rejeitado pela Tesouraria'
                      : `${unresolvedRejectedProofs.length} Comprovativos Rejeitados pela Tesouraria`}
                  </h3>
                  <p className="text-[11px] text-rose-900 mt-0.5">
                    Consulte o motivo indicado pela Tesouraria e reenvie o comprovativo corrigido em 1 clique.
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                {unresolvedRejectedProofs.map((rej) => (
                  <div
                    key={rej.id}
                    className="p-3 rounded-lg bg-white border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900">{rej.feeTitle}</span>
                        <span className="font-black text-rose-800">{formatKz(rej.amountInCents)}</span>
                        <span className="text-[10px] font-mono text-slate-500">
                          {formatDateAO(rej.paymentDate)}
                        </span>
                      </div>
                      <p className="text-[11px] text-rose-800">
                        <strong>Motivo da Tesouraria:</strong>{' '}
                        {rej.rejectionReason || 'Comprovativo ilegível ou divergente.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openProofModal({ resubmitProof: rej })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-lg transition-colors shrink-0 self-start sm:self-auto cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Reenviar Comprovativo Corrigido</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Situação Pessoal das Quotas (Recalculada Automaticamente) */}
          {myQuotaSummary && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <Wallet className="w-4 h-4 text-blue-900" />
                    <span>Situação das Minhas Quotas</span>
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Valor definido pela Tesouraria/Direção: <strong>{formatKz(myQuotaSummary.unitQuotaInCents)}</strong> por{' '}
                    {myQuotaSummary.frequency === 'domingo' ? 'domingo' : 'mês'} · {myQuotaSummary.periodsCharged}{' '}
                    {myQuotaSummary.frequency === 'domingo'
                      ? myQuotaSummary.periodsCharged === 1
                        ? 'domingo cobrado'
                        : 'domingos cobrados'
                      : myQuotaSummary.periodsCharged === 1
                      ? 'mês cobrado'
                      : 'meses cobrados'}{' '}
                    desde {formatDateAO(myQuotaSummary.effectiveStartDate)}.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold uppercase border ${
                      myQuotaSummary.status === 'regularizado'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : myQuotaSummary.status === 'antecipado'
                        ? 'bg-blue-50 text-blue-800 border-blue-200'
                        : myQuotaSummary.status === 'parcial'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-rose-50 text-rose-800 border-rose-200'
                    }`}
                  >
                    {myQuotaSummary.status === 'regularizado'
                      ? 'Regularizado'
                      : myQuotaSummary.status === 'antecipado'
                      ? 'Antecipado'
                      : myQuotaSummary.status === 'parcial'
                      ? 'Pagamento Parcial'
                      : 'Em Atraso'}
                  </span>
                  {myQuotaSummary.balanceDueInCents > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        const targetFeeId =
                          activeQuotaConfig.activeQuotaFeeId ||
                          state.fees.find((f) => f.category === 'quota_diaria' || f.category === 'quota_mensal')?.id ||
                          state.fees[0]?.id ||
                          '';
                        openProofModal({
                          feeDefinitionId: targetFeeId,
                          amountInCents: myQuotaSummary.balanceDueInCents,
                        });
                      }}
                      className="px-3 py-1.5 text-[11px] font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs transition-colors cursor-pointer"
                    >
                      Enviar Comprovativo de Regularização
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openProofModal()}
                      className="px-3 py-1.5 text-[11px] font-bold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer"
                    >
                      Reportar Outra Taxa / Antecipado
                    </button>
                  )}
                </div>
              </div>

              {(() => {
                const activeLeave = getActiveLeaveForMember(
                  state.temporaryLeaves,
                  member,
                  getTodayISODate()
                );
                const pendingLeaves = getPendingLeavesForMember(state.temporaryLeaves, member);
                if (activeLeave) {
                  return (
                    <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <strong>Licença Temporária Ativa ({activeLeave.id})</strong> —{' '}
                        {TEMPORARY_LEAVE_CATEGORY_LABELS[activeLeave.category]} de{' '}
                        <span className="tabular-nums font-semibold">{formatDateAO(activeLeave.startDate)}</span> até{' '}
                        <span className="tabular-nums font-semibold">{formatDateAO(activeLeave.endDate)}</span>.
                        {activeLeave.linkedExemptionId
                          ? ' A cobrança de quotas está pausada automaticamente durante este período.'
                          : ''}
                      </div>
                    </div>
                  );
                }
                if (pendingLeaves.length > 0) {
                  const first = pendingLeaves[0];
                  return (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                      <strong>Licença Temporária em Análise ({first.id})</strong> —{' '}
                      {first.status === 'pendente_secretaria'
                        ? `Pedido submetido pelo Portal (${formatDateAO(first.startDate)} a ${formatDateAO(first.endDate)}). Aguarda validação inicial da Secretaria.`
                        : `Registada pela Secretaria (${formatDateAO(first.startDate)} a ${formatDateAO(first.endDate)}). Aguarda confirmação da Tesouraria para pausa automática de quotas.`}
                    </div>
                  );
                }
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-700">
                    <span>Vai ausentar-se por viagem, estudo, saúde ou trabalho? Pode solicitar licença temporária com pausa de quotas.</span>
                    <button
                      type="button"
                      onClick={() => {
                        setLeaveError(null);
                        setLeaveSuccessMsg(null);
                        setIsLeaveModalOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-bold cursor-pointer whitespace-nowrap"
                    >
                      Pedir Licença Temporária
                    </button>
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Total Devido no Ciclo</div>
                  <div className="text-base font-black text-slate-900 mt-0.5 tabular-nums">
                    {formatKz(myQuotaSummary.totalDueInCents)}
                  </div>
                  {myQuotaSummary.totalWaivedInCents > 0 && (
                    <div className="text-[10px] text-amber-800 mt-0.5 tabular-nums">
                      Dívida zerada: -{formatKz(myQuotaSummary.totalWaivedInCents)}
                    </div>
                  )}
                  {myQuotaSummary.totalExemptionDiscountInCents > 0 && myQuotaSummary.activeExemption && (
                    <div className="text-[10px] text-blue-800 mt-0.5 tabular-nums">
                      {QUOTA_EXEMPTION_KIND_LABELS[myQuotaSummary.activeExemption.kind]}: -{formatKz(myQuotaSummary.totalExemptionDiscountInCents)}
                    </div>
                  )}
                </div>
                <div className="p-3 bg-emerald-50/60 rounded-lg border border-emerald-200">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">Já Pago (Confirmado)</div>
                  <div className="text-base font-black text-emerald-800 mt-0.5 tabular-nums">
                    {formatKz(myQuotaSummary.totalPaidInCents)}
                  </div>
                </div>
                <div
                  className={`p-3 rounded-lg border ${
                    myQuotaSummary.balanceDueInCents > 0
                      ? 'bg-rose-50/70 border-rose-200'
                      : 'bg-blue-50/70 border-blue-200'
                  }`}
                >
                  <div className="text-[10px] font-bold uppercase text-slate-600">
                    {myQuotaSummary.creditInCents > 0 ? 'Crédito Antecipado' : 'Saldo em Dívida'}
                  </div>
                  <div
                    className={`text-base font-black mt-0.5 tabular-nums ${
                      myQuotaSummary.balanceDueInCents > 0
                        ? 'text-rose-700'
                        : myQuotaSummary.creditInCents > 0
                        ? 'text-blue-800'
                        : 'text-emerald-700'
                    }`}
                  >
                    {myQuotaSummary.creditInCents > 0
                      ? `+${formatKz(myQuotaSummary.creditInCents)}`
                      : formatKz(myQuotaSummary.balanceDueInCents)}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1">
                  <span>Progresso de Regularização</span>
                  <span className="font-bold text-slate-900 tabular-nums">{myQuotaSummary.progressPercent}%</span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      myQuotaSummary.status === 'regularizado' || myQuotaSummary.status === 'antecipado'
                        ? 'bg-emerald-600'
                        : myQuotaSummary.status === 'parcial'
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${myQuotaSummary.progressPercent}%` }}
                  />
                </div>
              </div>

              {/* Acordo de Pagamento Parcelado do Membro */}
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">
                      Acordo de Pagamento Parcelado
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Regularize dívidas acumuladas em parcelas programadas com aprovação da Tesouraria.
                    </p>
                  </div>
                  {myQuotaSummary.balanceDueInCents > 0 && !activeOrProposedAgreement && (
                    <button
                      type="button"
                      onClick={() => {
                        setAgreementProposalError(null);
                        setAgreementProposalForm({
                          installmentsCount: 3,
                          frequency: 'mensal',
                          firstDueDate: todayISO,
                          notes: '',
                        });
                        setIsAgreementProposalOpen(true);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Propor Acordo Parcelado
                    </button>
                  )}
                </div>

                {activeOrProposedAgreement && (() => {
                  const ag = activeOrProposedAgreement;
                  const agSummary = summarizeQuotaAgreement(ag, todayISO);
                  const quotaFeeId =
                    activeQuotaConfig.activeQuotaFeeId ||
                    selectableInstitutionalFees.find(
                      (f) => f.category === 'quota_diaria' || f.category === 'quota_mensal'
                    )?.id ||
                    selectableInstitutionalFees[0]?.id ||
                    DEFAULT_QUOTA_FEE_ID;

                  return (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 space-y-3 text-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900 flex flex-wrap items-center gap-x-2">
                            <span className="font-mono">{ag.id}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {ag.installmentsCount}x ({QUOTA_AGREEMENT_FREQUENCY_LABELS[ag.frequency]})
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{formatKz(ag.agreedTotalInCents)}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                            {ag.status === 'proposto'
                              ? 'Proposta enviada — aguardando aprovação da Tesouraria'
                              : `${agSummary.paidCount}/${agSummary.totalCount} parcelas liquidadas (${agSummary.progressPercent}%)${
                                  agSummary.isOverdue ? ` · ${agSummary.overdueCount} parcela(s) em atraso` : ''
                                }`}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-[11px] font-bold ${
                              ag.status === 'proposto'
                                ? 'text-amber-800'
                                : agSummary.isOverdue
                                ? 'text-rose-700'
                                : 'text-blue-900'
                            }`}
                          >
                            {ag.status === 'proposto'
                              ? 'Pendente de Aprovação'
                              : agSummary.isOverdue
                              ? 'Ativo · Em Atraso'
                              : 'Acordo Ativo'}
                          </span>
                          {ag.status === 'proposto' && cancellingAgreementId !== ag.id && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancellingAgreementId(ag.id);
                                setAgreementCancelReason('Proposta retirada pelo membro');
                              }}
                              className="px-2.5 py-1 text-[11px] font-semibold text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 rounded-md whitespace-nowrap cursor-pointer"
                            >
                              Retirar Proposta
                            </button>
                          )}
                        </div>
                      </div>

                      {cancellingAgreementId === ag.id && (
                        <div className="p-2.5 bg-white border border-rose-200 rounded-lg space-y-2">
                          <input
                            type="text"
                            value={agreementCancelReason}
                            onChange={(e) => setAgreementCancelReason(e.target.value)}
                            placeholder="Motivo do cancelamento..."
                            className="w-full p-2 border border-slate-200 rounded text-xs"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setCancellingAgreementId(null)}
                              className="px-2.5 py-1 text-[11px] text-slate-600 cursor-pointer"
                            >
                              Voltar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const res = cancelQuotaAgreement(
                                  ag.id,
                                  agreementCancelReason || 'Proposta retirada pelo membro'
                                );
                                if (res.success) {
                                  setCancellingAgreementId(null);
                                  setPortalActionSuccess('Proposta de acordo retirada.');
                                  setTimeout(() => setPortalActionSuccess(null), 4000);
                                }
                              }}
                              className="px-3 py-1 text-[11px] font-bold bg-rose-700 text-white rounded hover:bg-rose-800 cursor-pointer"
                            >
                              Confirmar Retirada
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white overflow-hidden">
                        {ag.installments.map((inst) => {
                          const isPaid = inst.status === 'pago';
                          const isInstOverdue =
                            !isPaid && ag.status === 'ativo' && inst.dueDate.slice(0, 10) < todayISO;
                          const pendingProofForInst = myProofs.find(
                            (p) =>
                              p.status === 'submetido' &&
                              p.quotaAgreementId === ag.id &&
                              (p.quotaInstallmentId === inst.id ||
                                p.quotaInstallmentNumber === inst.installmentNumber)
                          );

                          return (
                            <div
                              key={inst.id}
                              className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div className="flex flex-wrap items-center gap-x-2 text-slate-700 tabular-nums">
                                <span className="font-bold text-slate-900">
                                  Parcela {inst.installmentNumber}/{ag.installmentsCount}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>Vencimento: {formatDateAO(inst.dueDate)}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-bold text-slate-900">
                                  {formatKz(inst.paidAmountInCents ?? inst.amountInCents)}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {isPaid ? (
                                  <span className="text-[11px] font-bold text-emerald-700 tabular-nums">
                                    Pago em {formatDateAO(inst.paidAt || '')}
                                  </span>
                                ) : pendingProofForInst ? (
                                  <span className="text-[11px] font-semibold text-blue-800">
                                    Comprovativo em análise
                                  </span>
                                ) : (
                                  <>
                                    <span
                                      className={`text-[11px] font-semibold ${
                                        isInstOverdue ? 'text-rose-700' : 'text-slate-500'
                                      }`}
                                    >
                                      {isInstOverdue ? 'Em Atraso' : 'Pendente'}
                                    </span>
                                    {ag.status === 'ativo' && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openProofModal({
                                            feeDefinitionId: quotaFeeId,
                                            amountInCents: inst.amountInCents,
                                            quotaAgreementId: ag.id,
                                            quotaInstallmentId: inst.id,
                                            quotaInstallmentNumber: inst.installmentNumber,
                                            notes: `Parcela ${inst.installmentNumber}/${ag.installmentsCount} do acordo ${ag.id}`,
                                          })
                                        }
                                        className="px-2.5 py-1 text-[11px] font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-md whitespace-nowrap cursor-pointer"
                                      >
                                        Reportar Parcela
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {!activeOrProposedAgreement && myAgreements.length > 0 && (
                  <div className="space-y-1.5 text-[11px] text-slate-600">
                    {myAgreements.slice(0, 2).map((pastAg) => (
                      <div
                        key={pastAg.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/50"
                      >
                        <div className="tabular-nums">
                          <strong className="font-mono text-slate-800">{pastAg.id}</strong>
                          <span aria-hidden="true"> · </span>
                          <span>{pastAg.installmentsCount}x ({formatKz(pastAg.agreedTotalInCents)})</span>
                          {(pastAg.rejectionReason || pastAg.cancellationReason) && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="text-slate-500">
                                {pastAg.rejectionReason || pastAg.cancellationReason}
                              </span>
                            </>
                          )}
                        </div>
                        <span
                          className={`font-semibold ${
                            pastAg.status === 'concluido'
                              ? 'text-emerald-700'
                              : pastAg.status === 'rejeitado'
                              ? 'text-rose-700'
                              : 'text-slate-500'
                          }`}
                        >
                          {pastAg.status === 'concluido'
                            ? 'Concluído'
                            : pastAg.status === 'rejeitado'
                            ? 'Proposta Recusada'
                            : 'Cancelado'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Cartão Resumo: Próximas Atividades Autorizadas pelo Diretor */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-blue-900" />
                  <span>Próximas Atividades do Clube ({upcomingPortalActivities.length})</span>
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Atividades oficiais autorizadas pelo Diretor para consulta no Portal do Membro.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePortalTab('agenda')}
                className="inline-flex items-center gap-1 text-xs font-bold text-blue-900 hover:underline cursor-pointer self-start sm:self-auto"
              >
                <span>Ver Agenda Completa</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {upcomingPortalActivities.length === 0 ? (
              <p className="text-xs text-slate-500">
                Nenhuma atividade futura publicada pelo Diretor no momento.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {upcomingPortalActivities.slice(0, 3).map((act) => {
                  const tRange = getActivityTimeRangeLabel(act);
                  const isCommissionHighlight = normalizeActivityType(act.type) === 'reuniao_comissao';
                  return (
                    <div
                      key={act.id}
                      className={`p-3 rounded-lg border space-y-1.5 text-xs ${
                        isCommissionHighlight
                          ? 'border-amber-300 bg-amber-50/40'
                          : 'border-slate-200 bg-slate-50/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[10px] font-bold text-blue-900 uppercase">
                          {getActivityTypeLabel(act.type)}
                        </span>
                        {isCommissionHighlight && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-black uppercase bg-amber-500 text-white rounded">
                            <Star className="w-2.5 h-2.5 fill-white" />
                            <span>Destaque</span>
                          </span>
                        )}
                      </div>
                      <h3 className="font-bold text-slate-900 truncate">{act.title}</h3>
                      <p className="text-[11px] text-slate-600">
                        {formatDateAO(act.startDate)}
                        {tRange ? ` · ${tRange}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{act.location}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

      {/* Grid de Seções do Membro */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Bloco 1: Meus Recibos Oficiais */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-blue-900" />
              <span>Meus Recibos Emitidos ({myReceipts.length})</span>
            </h2>
          </div>

          <div className="divide-y divide-slate-100">
            {myReceipts.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">Nenhum recibo emitido até ao momento.</p>
            ) : (
              myReceipts.map((r) => (
                <div key={r.id} className="p-4 flex items-center justify-between hover:bg-slate-50 text-xs">
                  <div>
                    <span className="font-mono font-bold text-slate-900">{r.receiptNumber}</span>
                    <p className="text-slate-600 font-medium mt-0.5">{r.feeTitle}</p>
                    <p className="text-[10px] text-slate-400">{r.periodLabel} · {formatDateAO(r.paidAt)}</p>
                  </div>
                  <div className="text-right flex items-center gap-3">
                    <div>
                      <span className="font-black text-slate-900 block">{formatKz(r.amountPaidInCents)}</span>
                      <span className="text-[10px] font-bold uppercase text-emerald-700">Confirmado</span>
                    </div>
                    <button
                      onClick={() =>
                        setPrintedReceipt({
                          id: r.id,
                          documentNumber: r.receiptNumber,
                          documentType: 'recibo',
                          title: `Recibo Oficial - ${r.memberName}`,
                          year: state.settings.currentYear,
                          issuedToName: r.memberName,
                          issuedToMemberId: member?.manualNumber || r.memberId,
                          issuedByUserId: r.treasurerUserId,
                          issuedByName: r.treasurerName,
                          issuedByRole: r.treasurerRole,
                          issuedAt: r.paidAt,
                          contentData: {
                            valor: formatKz(r.amountPaidInCents),
                            mes: r.periodLabel,
                            metodo: r.paymentMethod,
                            memberId: member?.manualNumber || r.memberId,
                            rubrica: r.feeTitle,
                          },
                          isCancelled: r.isCancelled || false,
                        })
                      }
                      className="p-1.5 text-slate-500 hover:text-blue-900 rounded"
                      title="Imprimir Recibo"
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Bloco 2: Meus Módulos e Medalhas */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4 text-blue-900" />
              <span>Módulos e Medalhas em Curso ({myTraining.length})</span>
            </h2>
            {myTraining.length > 0 && (
              <span className="text-[10px] font-semibold text-slate-500">
                Clique para ver requisitos
              </span>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {myTraining.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">Nenhuma formação curricular em curso.</p>
            ) : (
              myTraining.map((tr) => {
                const pct = computeTrainingProgressPct(tr);
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => setSelectedTrainingProgress(tr)}
                    className="w-full text-left p-4 text-xs hover:bg-slate-50 transition-colors cursor-pointer block"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase text-slate-500 block">
                          {tr.type === 'classe' ? 'Módulo Oficial' : 'Medalha'}
                        </span>
                        <span className="font-bold text-slate-900 truncate block">{tr.targetTitle}</span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-bold text-blue-900 tabular-nums block">{pct}%</span>
                        <span className="text-[10px] text-slate-500 tabular-nums">
                          {tr.completedRequirements.length}/{tr.totalRequirements} reqs
                        </span>
                      </div>
                    </div>
                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden my-2">
                      <div className="bg-blue-900 h-full rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 gap-2">
                      <span className="truncate">Instrutor: {tr.instructorName}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={
                            tr.finalAuthorizedApproval
                              ? 'text-emerald-700 font-bold'
                              : pct >= 100
                              ? 'text-blue-900 font-semibold'
                              : 'text-amber-700'
                          }
                        >
                          {tr.finalAuthorizedApproval
                            ? 'Investidura Aprovada'
                            : pct >= 100
                            ? 'Pronto p/ Validação'
                            : 'Em Curso'}
                        </span>
                        <span className="font-semibold text-blue-900 inline-flex items-center gap-0.5">
                          <span>Ver Caderneta</span>
                          <ChevronRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Bloco 3: Circulares & Avisos Oficiais */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <Bell className="w-4 h-4 text-blue-900" />
              <span>Circulares & Avisos ({myCirculars.length})</span>
            </h2>
          </div>

          <div className="divide-y divide-slate-100 max-h-[400px] overflow-y-auto">
            {myCirculars.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-400 italic">Nenhum comunicado oficial pendente.</p>
            ) : (
              myCirculars.map((circular) => {
                const isRead = member && circular.readBy.includes(member.id);
                return (
                  <div key={circular.id} className={`p-4 transition-colors ${!isRead ? 'bg-blue-50/30' : ''}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 flex-1">
                        <div className="flex items-center gap-2">
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase border ${
                            circular.priority === 'urgente' ? 'bg-rose-100 text-rose-800 border-rose-200' :
                            circular.priority === 'alta' ? 'bg-amber-100 text-amber-800 border-amber-200' :
                            'bg-blue-100 text-blue-800 border-blue-200'
                          }`}>
                            {circular.priority}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {formatDateAO(circular.publishedAt)}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900">{circular.title}</h3>
                        <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap line-clamp-3">
                          {circular.content}
                        </p>
                      </div>
                      {!isRead ? (
                        <button
                          onClick={() => markCircularAsRead(circular.id)}
                          className="px-3 py-1.5 text-[10px] font-bold bg-blue-900 text-white rounded-lg hover:bg-blue-800 transition-all shadow-xs shrink-0"
                        >
                          Confirmar Leitura
                        </button>
                      ) : (
                        <div className="flex items-center gap-1 text-emerald-600 shrink-0">
                          <CheckCircle2 className="w-4 h-4" />
                          <span className="text-[10px] font-bold uppercase">Lido</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Bloco 4: Segurança da Conta & Palavra-passe (1 vez a cada 2 meses) */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <Key className="w-4 h-4 text-blue-900" />
              <span>Segurança da Conta & Credenciais</span>
            </h2>
            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
              isCooldownActive ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
            }`}>
              {isCooldownActive ? `Bloqueio (${daysRemaining}d)` : 'Disponível'}
            </span>
          </div>

          <div className="p-4 text-xs space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-bold text-slate-900">Redefinição no Portal do Membro</p>
                <p className="text-slate-500 text-[11px] mt-0.5">
                  Regra de segurança: cada utilizador pode redefinir a palavra-passe diretamente <strong>1 vez a cada 2 meses</strong>.
                </p>
              </div>
              <button
                onClick={() => {
                  setPasswordFeedback(null);
                  setNewPasswordInput('');
                  setConfirmPasswordInput('');
                  setIsPasswordModalOpen(true);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded shadow-xs shrink-0 transition-colors ${
                  isCooldownActive
                    ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
                    : 'bg-blue-900 hover:bg-blue-800 text-white'
                }`}
              >
                {isCooldownActive ? 'Ver Método do Sistema' : 'Redefinir Palavra-passe'}
              </button>
            </div>

            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-[11px] text-slate-600 space-y-1">
              <p>
                <span className="font-semibold text-slate-800">Última alteração: </span>
                {currentUser.lastPasswordChangedAt
                  ? formatDateAO(currentUser.lastPasswordChangedAt)
                  : currentUser.lastAdminPasswordResetAt
                    ? `Redefinida pelo Administrador em ${formatDateAO(currentUser.lastAdminPasswordResetAt)} (pronta para redefinição pessoal)`
                    : 'Nunca alterada diretamente no portal'}
              </p>
              {isCooldownActive && nextAllowedDate && (
                <p className="text-amber-800 font-medium">
                  Próxima alteração direta permitida em: <strong>{formatDateAO(nextAllowedDate)}</strong> (faltam {daysRemaining} dias).
                </p>
              )}
            </div>

            {currentUser.lastAdminPasswordResetAt && !currentUser.lastPasswordChangedAt && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg text-[11px] flex items-start gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                <p>
                  <strong>Redefinição liberada pelo Administrador:</strong> A sua palavra-passe foi redefinida pelo Administrador. Já pode definir livremente a sua nova palavra-passe pessoal aqui no Portal do Membro.
                </p>
              </div>
            )}

            {currentUser.passwordResetRequested && (
              <div className="p-2.5 bg-blue-50 border border-blue-200 text-blue-900 rounded-lg text-[11px] flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-blue-700 shrink-0 mt-0.5" />
                <p>
                  <strong>Solicitação pendente:</strong> O seu pedido de redefinição foi enviado ao Administrador. Assim que o Administrador concluir a redefinição, poderá definir a sua nova palavra-passe pessoal aqui no Portal do Membro.
                </p>
              </div>
            )}

            {isCooldownActive && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg text-[11px] flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                <p>
                  Esqueceu a palavra-passe durante este intervalo? O sistema permite solicitar redefinição assistida oficial ao Administrador Técnico.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Comprovativos Submetidos Pendentes de Validação */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Comprovativos de Pagamento Enviados à Tesouraria ({myProofs.length})
          </h2>
          <button
            type="button"
            onClick={() => openProofModal()}
            className="text-[11px] font-bold text-blue-900 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Envio</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {myProofs.length === 0 ? (
            <p className="p-4 text-xs text-slate-500">Nenhum comprovativo reportado.</p>
          ) : (
            myProofs
              .slice()
              .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
              .map((prf) => {
                const alreadyResubmitted = myProofs.some((p) => p.resubmittedFromProofId === prf.id);
                const matchingReceipts =
                  prf.status === 'confirmado'
                    ? findMatchingReceiptsForProof(prf, myReceipts).allReceipts
                    : [];
                return (
                  <div
                    key={prf.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-slate-900">{prf.feeTitle}</span>
                        {prf.combinedQuotaSettlement?.includeOverdueQuotas && (
                          <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-900 border border-purple-200 text-[10px] font-bold">
                            Liquidação Conjunta (Taxa + Quotas)
                          </span>
                        )}
                        {prf.resubmittedFromProofId && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold">
                            Reenvio Corrigido
                          </span>
                        )}
                        {alreadyResubmitted && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                            Substituído por novo envio
                          </span>
                        )}
                      </div>
                      <p className="text-slate-500 text-[11px]">
                        Ref: <strong className="font-mono">{prf.referenceCode || prf.id}</strong> · Data:{' '}
                        {formatDateAO(prf.paymentDate)}
                        {prf.accountName ? ` · Conta: ${prf.accountName}` : ''}
                      </p>
                      {prf.status === 'rejeitado' && prf.rejectionReason && (
                        <p className="text-[11px] text-rose-800 bg-rose-50 border border-rose-200 rounded px-2.5 py-1.5">
                          <strong>Motivo da rejeição:</strong> {prf.rejectionReason}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 sm:gap-3 flex-wrap shrink-0">
                      {prf.status === 'rejeitado' && !alreadyResubmitted && (
                        <button
                          type="button"
                          onClick={() => openProofModal({ resubmitProof: prf })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-rose-700 hover:bg-rose-800 rounded transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Reenviar Corrigido</span>
                        </button>
                      )}
                      {matchingReceipts.map((matchingReceipt) => (
                        <button
                          key={matchingReceipt.id}
                          type="button"
                          onClick={() =>
                            setPrintedReceipt({
                              id: matchingReceipt.id,
                              documentNumber: matchingReceipt.receiptNumber,
                              documentType: 'recibo',
                              title: `Recibo Oficial - ${matchingReceipt.memberName}`,
                              year: state.settings.currentYear,
                              issuedToName: matchingReceipt.memberName,
                              issuedToMemberId: member?.manualNumber || matchingReceipt.memberId,
                              issuedByUserId: matchingReceipt.treasurerUserId,
                              issuedByName: matchingReceipt.treasurerName,
                              issuedByRole: matchingReceipt.treasurerRole,
                              issuedAt: matchingReceipt.paidAt,
                              contentData: {
                                valor: formatKz(matchingReceipt.amountPaidInCents),
                                mes: matchingReceipt.periodLabel,
                                metodo: matchingReceipt.paymentMethod,
                                memberId: member?.manualNumber || matchingReceipt.memberId,
                                rubrica: matchingReceipt.feeTitle,
                              },
                              isCancelled: matchingReceipt.isCancelled || false,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded transition-colors cursor-pointer"
                          title={`Imprimir Recibo ${matchingReceipt.receiptNumber}`}
                        >
                          <Printer className="w-3 h-3" />
                          <span>Recibo {matchingReceipt.receiptNumber}</span>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setSelectedProofToView(prf)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded transition-colors cursor-pointer"
                        title="Visualizar documento anexado"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Ver Anexo</span>
                      </button>
                      <div className="text-right">
                        <span className="font-bold text-slate-900 block">{formatKz(prf.amountInCents)}</span>
                        <span
                          className={`text-[10px] font-bold uppercase ${
                            prf.status === 'confirmado'
                              ? 'text-emerald-700'
                              : prf.status === 'rejeitado'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {prf.status === 'submetido' ? 'Pendente de Conferência' : prf.status}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
          )}
        </div>
      </div>
    </div>
        );
      })()}

      {/* ABA AGENDA DO CLUBE (ATIVIDADES AUTORIZADAS PELO DIRETOR) */}
      {activePortalTab === 'agenda' && (() => {
        const displayedAgendaActivities =
          agendaScopeFilter === 'proximas' ? upcomingPortalActivities : pastPortalActivities;

        return (
          <div className="space-y-5">
            {/* Barra Informativa & Resumo Pessoal */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-blue-900" />
                  <span>Agenda Oficial do Clube</span>
                </h2>
                <p className="text-xs text-slate-500">
                  Visualização exclusiva das atividades autorizadas pela Direção para os membros, com exportação para calendário pessoal.
                </p>
              </div>

              <div className="flex items-center gap-3 flex-wrap shrink-0">
                {myAttendancePct !== null && (
                  <a
                    href="#historico-assiduidade"
                    className="px-3 py-2 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg text-xs transition-colors"
                    title="Consultar histórico detalhado de presenças e faltas"
                  >
                    <span className="text-[10px] font-bold uppercase text-blue-800 block">Minha Assiduidade</span>
                    <span className="font-black text-blue-950 tabular-nums">
                      {myPresentCount} / {myRecordedAttendances.length} ({myAttendancePct}%)
                    </span>
                  </a>
                )}

                <div className="flex items-center bg-slate-100 p-1 rounded-lg text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setAgendaScopeFilter('proximas')}
                    className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                      agendaScopeFilter === 'proximas'
                        ? 'bg-blue-900 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Próximas ({upcomingPortalActivities.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAgendaScopeFilter('anteriores')}
                    className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                      agendaScopeFilter === 'anteriores'
                        ? 'bg-blue-900 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Anteriores ({pastPortalActivities.length})
                  </button>
                </div>
              </div>
            </div>

            {displayedAgendaActivities.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-2">
                <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-800">
                  {agendaScopeFilter === 'proximas'
                    ? 'Nenhuma atividade futura autorizada para visualização'
                    : 'Nenhuma atividade anterior publicada neste histórico'}
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Apenas atividades expressamente liberadas pelo Diretor do Clube ficam visíveis no Portal do Membro.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {displayedAgendaActivities.map((act) => {
                  const typeStyle = ACTIVITY_TYPE_COLORS[act.type] || ACTIVITY_TYPE_COLORS.actividade_regular;
                  const timeRange = getActivityTimeRangeLabel(act);
                  const endDateOnly = getActivityDateOnly(act.endDate);
                  const startDateOnly = getActivityDateOnly(act.startDate);
                  const hasDistinctEnd = Boolean(endDateOnly && endDateOnly !== startDateOnly);
                  const linkedFee =
                    act.hasMemberContribution && act.feeDefinitionId
                      ? state.fees.find((f) => f.id === act.feeDefinitionId)
                      : undefined;

                  const isCommissionHighlight = normalizeActivityType(act.type) === 'reuniao_comissao';

                  return (
                    <div
                      key={act.id}
                      className={`rounded-xl border border-l-4 ${
                        isCommissionHighlight
                          ? 'bg-amber-50/30 border-amber-300 border-l-amber-500'
                          : `bg-white border-slate-200 ${typeStyle.border}`
                      } p-5 shadow-xs space-y-4`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                        <div className="space-y-1.5 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            {isCommissionHighlight && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black uppercase bg-amber-500 text-white rounded">
                                <Star className="w-3 h-3 fill-white" />
                                <span>Em Destaque</span>
                              </span>
                            )}
                            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${typeStyle.badge}`}>
                              {getActivityTypeLabel(act.type)}
                            </span>
                            <span className="text-[10px] font-bold uppercase text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                              {act.department}
                            </span>
                            <span className="text-[10px] font-bold uppercase text-blue-900 bg-blue-50 px-2 py-0.5 rounded">
                              {getActivityStageLabel(act.stage)}
                            </span>
                          </div>

                          <h3 className="text-base font-black text-slate-900">{act.title}</h3>

                          <div className="text-xs text-slate-600 flex items-center gap-3 flex-wrap">
                            <span className="flex items-center gap-1 font-semibold">
                              <Calendar className="w-3.5 h-3.5 text-blue-900" />
                              <span>
                                {formatDateAO(act.startDate)}
                                {hasDistinctEnd ? ` até ${formatDateAO(act.endDate)}` : ''}
                              </span>
                            </span>
                            {timeRange && (
                              <>
                                <span className="text-slate-300">·</span>
                                <span className="flex items-center gap-1 font-semibold">
                                  <Clock className="w-3.5 h-3.5 text-blue-900" />
                                  <span>{timeRange}</span>
                                </span>
                              </>
                            )}
                            <span className="text-slate-300">·</span>
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-slate-400" />
                              <span>{act.location}</span>
                            </span>
                          </div>

                          {act.description && (
                            <p className="text-xs text-slate-700 bg-slate-50 border border-slate-100 rounded-lg p-3 leading-relaxed mt-2">
                              {act.description}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => downloadActivityICS(act, state.settings.clubName)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Exportar .ics</span>
                          </button>

                          {linkedFee && (
                            <button
                              type="button"
                              onClick={() =>
                                openProofModal({
                                  feeDefinitionId: linkedFee.id,
                                  amountInCents: linkedFee.amountInCents,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs transition-colors cursor-pointer"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>Pagar Inscrição ({formatKz(linkedFee.amountInCents)})</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Histórico Detalhado de Assiduidade do Membro */}
            <div
              id="historico-assiduidade"
              className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-blue-900" />
                    <span>Histórico Detalhado de Assiduidade</span>
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Registo individual de presenças e faltas nas atividades com chamada efetuada pela Secretaria ou Direção.
                  </p>
                </div>

                <div className="flex items-center bg-slate-100 p-1 rounded-lg text-xs font-bold shrink-0">
                  <button
                    type="button"
                    onClick={() => setAttendanceStatusFilter('todos')}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      attendanceStatusFilter === 'todos'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Todas ({attendanceHistory.totalCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttendanceStatusFilter('presente')}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      attendanceStatusFilter === 'presente'
                        ? 'bg-white text-emerald-800 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Presentes ({attendanceHistory.presentCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttendanceStatusFilter('falta')}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      attendanceStatusFilter === 'falta'
                        ? 'bg-white text-rose-800 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Faltas ({attendanceHistory.absentCount})
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50 border-b border-slate-200 text-xs tabular-nums">
                <div className="bg-white p-3 rounded-lg border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Chamadas Registadas</span>
                  <strong className="text-base font-black text-slate-900">{attendanceHistory.totalCount}</strong>
                </div>
                <div className="bg-white p-3 rounded-lg border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-emerald-700 block">Presenças</span>
                  <strong className="text-base font-black text-emerald-800">{attendanceHistory.presentCount}</strong>
                </div>
                <div className="bg-white p-3 rounded-lg border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-rose-700 block">Faltas</span>
                  <strong className="text-base font-black text-rose-800">{attendanceHistory.absentCount}</strong>
                </div>
                <div className="bg-white p-3 rounded-lg border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-blue-900 block">Taxa de Frequência</span>
                  <strong className="text-base font-black text-blue-900">
                    {attendanceHistory.attendancePct !== null ? `${attendanceHistory.attendancePct}%` : '—'}
                  </strong>
                </div>
              </div>

              {(() => {
                const filteredEntries = attendanceHistory.entries.filter((entry) => {
                  if (attendanceStatusFilter === 'presente') return entry.present;
                  if (attendanceStatusFilter === 'falta') return !entry.present;
                  return true;
                });

                if (attendanceHistory.totalCount === 0) {
                  return (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Ainda não existem registos de chamada efetuados para a sua ficha neste ciclo.
                    </div>
                  );
                }

                if (filteredEntries.length === 0) {
                  return (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Nenhum registo de assiduidade corresponde ao filtro selecionado.
                    </div>
                  );
                }

                return (
                  <div className="divide-y divide-slate-100">
                    {filteredEntries.map((entry) => (
                      <div
                        key={entry.activityId}
                        className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-900">{entry.title}</span>
                            <span className="text-[10px] font-semibold text-slate-500">
                              {entry.typeLabel}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {formatDateAO(entry.date)} · {entry.location} · Fase: {entry.stageLabel}
                          </p>
                          {entry.notes && (
                            <p className="text-[11px] text-slate-700 mt-1 bg-slate-50 border border-slate-200 rounded px-2.5 py-1 inline-block">
                              Observação: {entry.notes}
                            </p>
                          )}
                        </div>

                        <div className="shrink-0">
                          {entry.present ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Presente</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700">
                              <XCircle className="w-4 h-4" />
                              <span>Falta</span>
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        );
      })()}

  {/* ABA DE SUGESTÕES À DIREÇÃO */}
  {activePortalTab === 'sugestoes' && (
    <div className="space-y-6">
      {/* Banner Confidencial */}
      <div className="bg-gradient-to-r from-amber-950 via-slate-900 to-slate-900 text-white p-5 rounded-xl border border-amber-500/30 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-amber-500/20 text-amber-300">
              <Lock className="w-4 h-4" />
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Canal Estritamente Confidencial · Diretor ↔ Membro
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-white">
            {isDirectorOrAdmin
              ? 'Aba da Direção · Caixa de Sugestões dos Membros'
              : 'Caixa de Sugestões à Direção do Clube'}
          </h2>
          <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
            {isDirectorOrAdmin
              ? 'Como Diretor, pode analisar todas as sugestões enviadas pelos membros, sinalizar como visualizadas e dar uma resposta confidencial oficial.'
              : 'Envie sugestões de melhoria, ideias de atividades ou observações diretamente ao Diretor. O Diretor analisará, colocará visualizado e poderá dar-lhe uma resposta privada.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => {
              setSuggestionFeedback(null);
              setSuggestionForm({ category: 'geral', subject: '', content: '', isAnonymous: false });
              setIsSuggestionModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-amber-950 bg-amber-400 hover:bg-amber-300 rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            <Lightbulb className="w-4 h-4 text-amber-950" />
            <span>Escrever Nova Sugestão</span>
          </button>
        </div>
      </div>

      {/* SE FOR DIRETOR / ADMIN: Exibir Navegação de Gestão da Direção */}
      {isDirectorOrAdmin && (
        <div className="bg-white rounded-xl border border-slate-200 p-2 shadow-xs flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setDirectorSuggestionTab('todos')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-2 ${
                directorSuggestionTab === 'todos'
                  ? 'bg-blue-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span>Todas as Sugestões Recebidas</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                directorSuggestionTab === 'todos' ? 'bg-blue-800 text-blue-100' : 'bg-slate-200 text-slate-700'
              }`}>
                {allSuggestions.length}
              </span>
            </button>
            <button
              onClick={() => setDirectorSuggestionTab('meus')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-2 ${
                directorSuggestionTab === 'meus'
                  ? 'bg-blue-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span>Minhas Sugestões Pessoais</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                directorSuggestionTab === 'meus' ? 'bg-blue-800 text-blue-100' : 'bg-slate-200 text-slate-700'
              }`}>
                {mySuggestions.length}
              </span>
            </button>
          </div>

          {unviewedCount > 0 && (
            <div className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-lg flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
              <span>{unviewedCount} {unviewedCount === 1 ? 'sugestão aguarda' : 'sugestões aguardam'} a sua visualização</span>
            </div>
          )}
        </div>
      )}

      {/* CONTEÚDO PARA O DIRETOR: VISÃO GERAL DE TODAS AS SUGESTÕES */}
      {isDirectorOrAdmin && directorSuggestionTab === 'todos' ? (
        <div className="space-y-4">
          {/* Métricas e Filtros Rápidos */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div
              onClick={() => setSuggestionStatusFilter('all')}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                suggestionStatusFilter === 'all'
                  ? 'bg-blue-50/70 border-blue-300 ring-2 ring-blue-900/10'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="text-[11px] font-bold uppercase text-slate-500">Total Recebidas</div>
              <div className="text-xl font-black text-slate-900 mt-1">{allSuggestions.length}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">Todas as categorias</div>
            </div>

            <div
              onClick={() => setSuggestionStatusFilter('pendente')}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                suggestionStatusFilter === 'pendente'
                  ? 'bg-amber-50/70 border-amber-300 ring-2 ring-amber-500/20'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="text-[11px] font-bold uppercase text-amber-700 flex items-center gap-1">
                <span>Por Visualizar</span>
                {unviewedCount > 0 && <span className="w-2 h-2 rounded-full bg-amber-500"></span>}
              </div>
              <div className="text-xl font-black text-amber-900 mt-1">{unviewedCount}</div>
              <div className="text-[10px] text-amber-700/80 mt-0.5">Sem marcação de visto</div>
            </div>

            <div
              onClick={() => setSuggestionStatusFilter('visualizado')}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                suggestionStatusFilter === 'visualizado'
                  ? 'bg-sky-50/70 border-sky-300 ring-2 ring-sky-500/20'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="text-[11px] font-bold uppercase text-sky-800">Visualizadas</div>
              <div className="text-xl font-black text-sky-950 mt-1">
                {allSuggestions.filter((s) => s.viewedByDirector && s.status !== 'respondido').length}
              </div>
              <div className="text-[10px] text-sky-700/80 mt-0.5">Visto pelo Diretor</div>
            </div>

            <div
              onClick={() => setSuggestionStatusFilter('respondido')}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                suggestionStatusFilter === 'respondido'
                  ? 'bg-emerald-50/70 border-emerald-300 ring-2 ring-emerald-500/20'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="text-[11px] font-bold uppercase text-emerald-800">Respondidas</div>
              <div className="text-xl font-black text-emerald-950 mt-1">
                {allSuggestions.filter((s) => s.status === 'respondido').length}
              </div>
              <div className="text-[10px] text-emerald-700/80 mt-0.5">Com resposta oficial</div>
            </div>
          </div>

          {/* Barra de Pesquisa e Filtros */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Pesquisar por assunto, mensagem ou autor..."
                value={suggestionSearch}
                onChange={(e) => setSuggestionSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={suggestionCategoryFilter}
                onChange={(e) => setSuggestionCategoryFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-900"
              >
                <option value="all">Todas as Áreas / Categorias</option>
                <option value="geral">Geral</option>
                <option value="atividades">Atividades & Acampamentos</option>
                <option value="lideranca">Liderança & Reuniões</option>
                <option value="material_espaco">Material & Espaço Físico</option>
                <option value="espiritual">Espiritual & Social</option>
                <option value="organizacao">Organização & Disciplina</option>
                <option value="outro">Outro Assunto</option>
              </select>

              <select
                value={suggestionStatusFilter}
                onChange={(e) => setSuggestionStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-900"
              >
                <option value="all">Todos os Estados</option>
                <option value="pendente">Apenas Por Visualizar</option>
                <option value="visualizado">Apenas Visualizadas</option>
                <option value="respondido">Apenas Respondidas</option>
              </select>
            </div>
          </div>

          {/* Lista de Sugestões para o Diretor */}
          <div className="space-y-3">
            {directorSuggestions.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500">
                <Lightbulb className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">Nenhuma sugestão encontrada</p>
                <p className="text-xs text-slate-400 mt-1">
                  Tente ajustar os filtros ou a pesquisa de texto.
                </p>
              </div>
            ) : (
              directorSuggestions.map((sug) => {
                const catInfo = SUGGESTION_CATEGORY_MAP[sug.category] || SUGGESTION_CATEGORY_MAP.geral;
                return (
                  <div
                    key={sug.id}
                    className={`bg-white rounded-xl border transition-all p-5 shadow-xs hover:shadow-sm space-y-3 ${
                      !sug.viewedByDirector ? 'border-amber-300 bg-amber-50/20 ring-1 ring-amber-300/50' : 'border-slate-200'
                    }`}
                  >
                    {/* Topo da sugestão */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${catInfo.badgeBg}`}>
                          {catInfo.label}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">{sug.id}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-[11px] text-slate-500">{formatDateAO(sug.createdAt)}</span>
                        {sug.isAnonymous ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                            <Lock className="w-3 h-3 text-amber-600" />
                            <span>Membro Anónimo (Confidencial)</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
                            <User className="w-3 h-3 text-blue-900" />
                            <span>{sug.memberName}</span>
                            {sug.memberManualNumber && (
                              <span className="text-[10px] font-mono text-slate-500">({sug.memberManualNumber})</span>
                            )}
                          </span>
                        )}
                      </div>

                      {/* Status Pill */}
                      <div className="flex items-center gap-2">
                        {sug.status === 'respondido' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Respondido</span>
                          </span>
                        ) : sug.viewedByDirector ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-200">
                            <Eye className="w-3 h-3" />
                            <span>Visualizado</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 animate-pulse">
                            <Clock className="w-3 h-3" />
                            <span>Por Visualizar</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Assunto e Mensagem */}
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900">{sug.subject}</h3>
                      <p className="text-xs text-slate-700 mt-1.5 leading-relaxed whitespace-pre-wrap bg-slate-50 p-3 rounded-lg border border-slate-100">
                        {sug.content}
                      </p>
                    </div>

                    {/* Resposta do Diretor (se existir) */}
                    {sug.responseContent && (
                      <div className="bg-emerald-50/80 border border-emerald-200 rounded-lg p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                            <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Resposta da Direção ({sug.respondedByDirectorName || 'Diretor'}):</span>
                          </span>
                          {sug.respondedAt && (
                            <span className="text-[10px] text-emerald-700">{formatDateAO(sug.respondedAt)}</span>
                          )}
                        </div>
                        <p className="text-xs text-emerald-950 whitespace-pre-wrap leading-relaxed">
                          {sug.responseContent}
                        </p>
                      </div>
                    )}

                    {/* Rodapé e Ações do Diretor */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                      <div className="text-[11px] text-slate-500 flex items-center gap-2">
                        {sug.viewedByDirector ? (
                          <span className="text-sky-700 flex items-center gap-1 font-medium">
                            <Eye className="w-3.5 h-3.5" />
                            <span>Visualizado por {sug.viewedByDirectorName || 'Diretor'} em {sug.viewedAt ? formatDateAO(sug.viewedAt) : 'data registada'}</span>
                          </span>
                        ) : (
                          <span className="text-amber-700 flex items-center gap-1 font-semibold">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Pendente de leitura pela Direção</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {!sug.viewedByDirector && (
                          <button
                            onClick={() => handleQuickMarkViewed(sug.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-300 rounded-lg transition-colors cursor-pointer"
                            title="Marcar esta sugestão como visualizada pela Direção"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Colocar Visualizado</span>
                          </button>
                        )}

                        <button
                          onClick={() => {
                            setSelectedSuggestionToReply(sug);
                            setReplyText(sug.responseContent || '');
                            setReplyAutoMarkViewed(true);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs transition-colors cursor-pointer"
                          title="Escrever uma resposta oficial ao membro"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>{sug.responseContent ? 'Editar Resposta' : 'Dar uma Resposta (Opcional)'}</span>
                        </button>

                        <button
                          onClick={() => setSuggestionToDelete({ id: sug.id, subject: sug.subject })}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                          title="Eliminar sugestão"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* CONTEÚDO PARA MEMBRO (OU DIRETOR NA ABA 'MEUS') */
        <div className="space-y-4">
          {/* Bloco de Ação Rápida */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-amber-500" />
                <span>Minhas Sugestões Enviadas à Direção ({mySuggestions.length})</span>
              </h3>
              <p className="text-xs text-slate-500">
                Acompanhe aqui o estado das suas sugestões: se já foram visualizadas pelo Diretor e as respetivas respostas.
              </p>
            </div>

            <button
              onClick={() => {
                setSuggestionFeedback(null);
                setSuggestionForm({ category: 'geral', subject: '', content: '', isAnonymous: false });
                setIsSuggestionModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Enviar Nova Sugestão ao Diretor</span>
            </button>
          </div>

          {/* Lista das Minhas Sugestões */}
          <div className="space-y-3">
            {mySuggestions.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500 space-y-3">
                <Lightbulb className="w-10 h-10 text-amber-400 mx-auto" />
                <div>
                  <p className="text-sm font-bold text-slate-800">Ainda não enviou nenhuma sugestão à Direção</p>
                  <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                    A sua voz é muito importante para o crescimento do Clube. Tem ideias de acampamento, atividades, espaço ou formação? Envie já uma sugestão confidencial!
                  </p>
                </div>
                <button
                  onClick={() => {
                    setSuggestionFeedback(null);
                    setSuggestionForm({ category: 'geral', subject: '', content: '', isAnonymous: false });
                    setIsSuggestionModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-amber-950 bg-amber-400 hover:bg-amber-300 rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Escrever Minha Primeira Sugestão</span>
                </button>
              </div>
            ) : (
              mySuggestions.map((sug) => {
                const catInfo = SUGGESTION_CATEGORY_MAP[sug.category] || SUGGESTION_CATEGORY_MAP.geral;
                return (
                  <div
                    key={sug.id}
                    className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3 hover:border-slate-300 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${catInfo.badgeBg}`}>
                          {catInfo.label}
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono">{sug.id}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-[11px] text-slate-500">{formatDateAO(sug.createdAt)}</span>
                        {sug.isAnonymous && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                            <Lock className="w-3 h-3 text-amber-600" />
                            <span>Enviado como Anónimo</span>
                          </span>
                        )}
                      </div>

                      <div>
                        {sug.status === 'respondido' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Respondido pela Direção</span>
                          </span>
                        ) : sug.viewedByDirector ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-200">
                            <Eye className="w-3 h-3" />
                            <span>Visualizado pelo Diretor</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                            <Clock className="w-3 h-3" />
                            <span>Aguardando Visualização</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-sm sm:text-base font-bold text-slate-900">{sug.subject}</h4>
                      <p className="text-xs text-slate-700 mt-1.5 leading-relaxed whitespace-pre-wrap bg-slate-50 p-3 rounded-lg border border-slate-100">
                        {sug.content}
                      </p>
                    </div>

                    {/* Resposta do Diretor */}
                    {sug.responseContent ? (
                      <div className="bg-emerald-50/90 border border-emerald-300/80 rounded-xl p-4 space-y-1.5 shadow-2xs">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-emerald-950 flex items-center gap-1.5">
                            <MessageSquare className="w-4 h-4 text-emerald-700" />
                            <span>Resposta Oficial do Diretor ({sug.respondedByDirectorName || 'Direção'}):</span>
                          </span>
                          {sug.respondedAt && (
                            <span className="text-[10px] font-medium text-emerald-800">{formatDateAO(sug.respondedAt)}</span>
                          )}
                        </div>
                        <p className="text-xs text-emerald-950 whitespace-pre-wrap leading-relaxed pl-5">
                          {sug.responseContent}
                        </p>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-500 italic bg-slate-50 px-3 py-2 rounded-lg flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>
                          {sug.viewedByDirector
                            ? `O Diretor visualizou a sua sugestão em ${sug.viewedAt ? formatDateAO(sug.viewedAt) : 'data recente'}. Resposta opcional pendente.`
                            : 'A sua sugestão foi entregue na caixa de entrada do Diretor e aguarda visualização.'}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-400">
                      <span className="flex items-center gap-1 text-slate-500">
                        <Lock className="w-3 h-3 text-amber-600" />
                        <span>Processo confidencial: Visível apenas para si e para o Diretor</span>
                      </span>

                      <button
                        onClick={() => setSuggestionToDelete({ id: sug.id, subject: sug.subject })}
                        className="text-slate-400 hover:text-rose-600 text-[11px] flex items-center gap-1 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remover</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  )}

      {/* MODAL 1: Reportar Comprovativo de Pagamento */}
      <Modal
        isOpen={isProofModalOpen}
        onClose={() => {
          setIsProofModalOpen(false);
          setResubmitSourceProof(null);
        }}
        title={resubmitSourceProof ? 'Reenviar Comprovativo Corrigido' : 'Reportar Pagamento de Quota / Taxa'}
        description="Envie os dados do comprovativo bancário ou Multicaixa para verificação pela Tesouraria."
        maxWidth="md"
      >
        <form onSubmit={handleProofSubmit} className="space-y-4 text-xs">
          {proofSubmitError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs flex items-center justify-between">
              <span>{proofSubmitError}</span>
              <button
                type="button"
                onClick={() => setProofSubmitError(null)}
                className="text-rose-500 hover:text-rose-800 font-bold ml-2 text-sm"
              >
                ×
              </button>
            </div>
          )}

          {resubmitSourceProof && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-900 rounded-lg text-[11px] space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                <span>Reenvio de comprovativo rejeitado ({resubmitSourceProof.id})</span>
              </div>
              <p>
                <strong>Motivo indicado pela Tesouraria:</strong>{' '}
                {resubmitSourceProof.rejectionReason || 'Comprovativo ilegível ou montante divergente.'}
              </p>
              <p className="text-rose-800">Carregue abaixo o novo ficheiro corrigido para nova conferência.</p>
            </div>
          )}

          {proofForm.quotaAgreementId && (
            <div className="p-3 bg-blue-50 border border-blue-200 text-blue-950 rounded-lg text-[11px] flex items-center justify-between gap-2">
              <div>
                <div className="font-bold">
                  Vinculado ao Acordo {proofForm.quotaAgreementId}
                  {proofForm.quotaInstallmentNumber
                    ? ` · Parcela #${proofForm.quotaInstallmentNumber}`
                    : ''}
                </div>
                <p className="text-blue-800 mt-0.5">
                  Ao ser confirmado pela Tesouraria, esta parcela será automaticamente marcada como paga.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setProofForm((prev) => ({
                    ...prev,
                    quotaAgreementId: '',
                    quotaInstallmentId: '',
                    quotaInstallmentNumber: undefined,
                  }))
                }
                className="text-[11px] font-semibold text-blue-900 underline shrink-0 cursor-pointer"
              >
                Desvincular
              </button>
            </div>
          )}

          {!resubmitSourceProof && quickProofOptions.length > 0 && (
            <div className="space-y-1.5">
              <label className="block text-slate-700 font-semibold">
                Seleção Rápida (Quotas em Aberto e Taxas Ativas)
              </label>
              <div className="grid grid-cols-1 gap-1.5 max-h-36 overflow-y-auto pr-1">
                {quickProofOptions.map((opt) => {
                  const isSelected =
                    proofForm.feeDefinitionId === opt.feeDefinitionId &&
                    parseKzToCents(proofForm.amountStr) === opt.amountInCents &&
                    (proofForm.quotaAgreementId || '') === (opt.quotaAgreementId || '') &&
                    (proofForm.quotaInstallmentId || '') === (opt.quotaInstallmentId || '');
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        const resolvedQuickAcc = resolveProofTargetAccount(
                          opt.feeDefinitionId,
                          proofForm.paymentMethod,
                          proofForm.accountId
                        );
                        setProofForm((prev) => ({
                          ...prev,
                          feeDefinitionId: opt.feeDefinitionId,
                          amountStr: String(Math.max(1, Math.round(opt.amountInCents / 100))),
                          accountId: resolvedQuickAcc.account?.id || prev.accountId,
                          quotaAgreementId: opt.quotaAgreementId || '',
                          quotaInstallmentId: opt.quotaInstallmentId || '',
                          quotaInstallmentNumber: opt.quotaInstallmentNumber,
                        }));
                      }}
                      className={`p-2.5 rounded-lg border text-left transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50 border-blue-900 text-blue-950'
                          : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate">{opt.label}</div>
                        <div className="text-[10px] text-slate-500 truncate">{opt.subtitle}</div>
                      </div>
                      <span className="font-black text-blue-900 shrink-0 tabular-nums">
                        {formatKz(opt.amountInCents)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Taxa / Quota a Liquidar</label>
            <select
              value={
                selectableInstitutionalFees.some((f) => f.id === proofForm.feeDefinitionId)
                  ? proofForm.feeDefinitionId
                  : selectableInstitutionalFees[0]?.id || DEFAULT_QUOTA_FEE_ID
              }
              onChange={(e) => {
                const nextFeeId = e.target.value;
                const chosenFee = selectableInstitutionalFees.find((f) => f.id === nextFeeId);
                const matchingQuick = quickProofOptions.find((q) => q.feeDefinitionId === nextFeeId);
                const nextAmountCents = matchingQuick?.amountInCents || chosenFee?.amountInCents;
                const resolvedFeeAcc = resolveProofTargetAccount(
                  nextFeeId,
                  proofForm.paymentMethod,
                  chosenFee?.accountId
                );
                setProofForm((prev) => ({
                  ...prev,
                  feeDefinitionId: nextFeeId,
                  accountId: resolvedFeeAcc.account?.id || prev.accountId,
                  ...(nextAmountCents && nextAmountCents > 0
                    ? { amountStr: String(Math.round(nextAmountCents / 100)) }
                    : {}),
                }));
              }}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
            >
              {selectableInstitutionalFees.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.title} ({formatKz(f.amountInCents)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Comprovativo</label>
            <input
              type="file"
              onChange={handleFileChange}
              className="w-full p-2 border border-slate-200 rounded text-xs file:mr-3 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-900 hover:file:bg-blue-100"
              accept="image/*,.pdf"
              required={!proofForm.base64}
            />
            {isProcessingFile && (
              <p className="text-[11px] text-blue-600 mt-1.5 flex items-center gap-1.5">
                <span className="animate-spin inline-block w-3 h-3 border-2 border-blue-600 border-t-transparent rounded-full" />
                A otimizar e preparar comprovativo...
              </p>
            )}
            {fileUploadError && (
              <p className="text-[11px] text-rose-600 mt-1 font-semibold">{fileUploadError}</p>
            )}
            {proofForm.fileName && !isProcessingFile && (
              <div className="mt-2 p-2 bg-emerald-50 border border-emerald-200 rounded flex items-center justify-between text-xs text-emerald-900">
                <div className="flex items-center gap-2 truncate">
                  <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-semibold truncate">{proofForm.fileName}</span>
                </div>
                {proofForm.base64 && proofForm.base64.startsWith('data:image') && (
                  <img
                    src={proofForm.base64}
                    alt="Pré-visualização"
                    className="w-8 h-8 object-cover rounded border border-emerald-300 ml-2 shrink-0"
                  />
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Valor Pago em Kz</label>
              <input
                type="text"
                value={proofForm.amountStr}
                onChange={(e) => setProofForm({ ...proofForm, amountStr: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Método Utilizado</label>
              <select
                value={proofForm.paymentMethod}
                onChange={(e) => setProofForm({ ...proofForm, paymentMethod: e.target.value as PaymentMethod })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
              >
                <option value="multicaixa_express">Multicaixa Express</option>
                <option value="transferencia_bancaria">Transferência Bancária</option>
                <option value="deposito_bancario">Depósito em Balcão</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Referência / Nº Transação (Opcional)
              </label>
              <input
                type="text"
                value={proofForm.referenceCode}
                onChange={(e) => setProofForm({ ...proofForm, referenceCode: e.target.value })}
                placeholder="Ex: MCX-884120"
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Data do Pagamento</label>
              <input
                type="date"
                value={proofForm.paymentDate}
                onChange={(e) => setProofForm({ ...proofForm, paymentDate: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>
          </div>

          {(() => {
            const proofAccountDetail = resolveProofTargetAccount(
              proofForm.feeDefinitionId,
              proofForm.paymentMethod,
              proofForm.accountId
            );
            if (proofAccountDetail.isLinkedToRubric && proofAccountDetail.account) {
              return (
                <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-700 font-semibold text-xs">
                      Conta Institucional de Destino
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-900 text-white">
                      {proofAccountDetail.source === 'quota_config'
                        ? 'Alocação de Quotas'
                        : 'Vinculada à Rubrica'}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-blue-950">
                    {proofAccountDetail.account.name}{' '}
                    <span className="font-normal text-slate-600">
                      ({proofAccountDetail.account.type === 'banco' ? 'Banco' : 'Cofre'})
                      {proofAccountDetail.account.accountNumber
                        ? ` · ${proofAccountDetail.account.accountNumber}`
                        : ''}
                    </span>
                  </div>
                  <p className="text-[10px] text-blue-800">
                    Definida automaticamente pela Tesouraria para esta rubrica.
                  </p>
                </div>
              );
            }

            return (
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Conta Institucional de Destino
                </label>
                <select
                  value={proofForm.accountId}
                  onChange={(e) => setProofForm({ ...proofForm, accountId: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                >
                  {state.accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.type === 'banco' ? 'Banco' : 'Cofre'})
                    </option>
                  ))}
                </select>
              </div>
            );
          })()}

          <div>
            <label className="block text-slate-700 font-semibold mb-1">
              Nota para a Tesouraria (Opcional)
            </label>
            <input
              type="text"
              value={proofForm.notes}
              onChange={(e) => setProofForm({ ...proofForm, notes: e.target.value })}
              placeholder="Ex: Referente aos últimos 3 domingos ou taxa de acampamento..."
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setIsProofModalOpen(false);
                setResubmitSourceProof(null);
              }}
              className="px-3 py-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded shadow-xs cursor-pointer"
            >
              {resubmitSourceProof ? 'Reenviar Comprovativo' : 'Submeter Comprovativo'}
            </button>
          </div>
        </form>
      </Modal>


      {/* MODAL: Redefinição de Palavra-passe no Portal do Membro (1 vez a cada 2 meses) */}
      {isPasswordModalOpen && (
        <Modal
          isOpen={isPasswordModalOpen}
          onClose={() => {
            setIsPasswordModalOpen(false);
            setPasswordFeedback(null);
          }}
          title="Redefinição de Palavra-passe · Segurança da Conta"
          description="Gestão de credenciais de acesso ao Portal do Membro com política de segurança de 2 meses."
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            {passwordFeedback && (
              <div
                className={`p-3 rounded-lg border flex items-start gap-2 ${
                  passwordFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="font-semibold leading-relaxed">{passwordFeedback.message}</span>
              </div>
            )}

            {isCooldownActive ? (
              <div className="space-y-4">
                <div className="p-3.5 bg-amber-50 border border-amber-200 text-amber-950 rounded-xl space-y-2">
                  <p className="font-bold text-xs text-amber-900 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>Intervalo de Redefinição Ativo (1 vez a cada 2 meses)</span>
                  </p>
                  <p className="leading-relaxed">
                    A sua palavra-passe foi alterada recentemente em{' '}
                    <strong>{formatDateAO(currentUser.lastPasswordChangedAt || '')}</strong>.
                    Por diretriz institucional, uma nova redefinição direta pelo portal só poderá ser realizada após decorridos 2 meses (60 dias).
                  </p>
                  <div className="bg-white/80 p-2.5 rounded-lg border border-amber-200 space-y-1 text-[11px]">
                    <p className="text-slate-700">
                      Próxima redefinição direta disponível em: <strong>{formatDateAO(nextAllowedDate || '')}</strong>
                    </p>
                    <p className="text-amber-800 font-bold">
                      Dias restantes de intervalo: {daysRemaining} dia(s).
                    </p>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-slate-700">
                  <p className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Key className="w-4 h-4 text-blue-900" />
                    <span>Esqueceu da palavra-passe durante este intervalo?</span>
                  </p>
                  <p className="text-[11px] leading-relaxed">
                    Caso tenha esquecido da sua senha e não possa aguardar o término do intervalo, utilize o <strong>método oficial definido pelo Sistema</strong>: envie uma solicitação ao Administrador Técnico para redefinir as credenciais assistidas.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPasswordModalOpen(false);
                      setPasswordFeedback(null);
                    }}
                    className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                  >
                    Fechar
                  </button>
                  <button
                    type="button"
                    disabled={isRequestingAdminReset}
                    onClick={handleFallbackSystemReset}
                    className="px-4 py-2 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors"
                  >
                    <Key className="w-3.5 h-3.5" />
                    <span>{isRequestingAdminReset ? 'A enviar pedido...' : 'Solicitar ao Administrador (Método do Sistema)'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSelfPasswordResetSubmit} className="space-y-4">
                <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl text-blue-950 text-[11px] space-y-1">
                  <p className="font-bold text-blue-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Redefinição Direta Permitida</span>
                  </p>
                  <p>
                    {currentUser.lastAdminPasswordResetAt && !currentUser.lastPasswordChangedAt
                      ? 'A sua conta foi redefinida pelo Administrador. Defina abaixo a sua nova palavra-passe pessoal — após gravar, iniciará um ciclo de segurança de 2 meses (60 dias).'
                      : 'Após gravar a nova palavra-passe, o sistema iniciará um novo ciclo de segurança de 2 meses durante o qual a senha não poderá ser alterada diretamente pelo portal.'}
                  </p>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Nova Palavra-passe <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="password"
                    placeholder="Mínimo de 6 caracteres"
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-lg font-mono text-xs focus:ring-2 focus:ring-blue-900"
                    required
                    minLength={6}
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Confirmar Nova Palavra-passe <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="password"
                    placeholder="Repita a nova palavra-passe"
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-lg font-mono text-xs focus:ring-2 focus:ring-blue-900"
                    required
                    minLength={6}
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPasswordModalOpen(false);
                      setPasswordFeedback(null);
                    }}
                    className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors"
                  >
                    <Key className="w-3.5 h-3.5" />
                    <span>Salvar Nova Palavra-passe</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </Modal>
      )}

      {/* MODAL: Submeter Sugestão à Direção */}
      <Modal
        isOpen={isSuggestionModalOpen}
        onClose={() => {
          setIsSuggestionModalOpen(false);
          setSuggestionFeedback(null);
        }}
        title="Enviar Sugestão à Direção"
        description="Canal estritamente confidencial. A sua mensagem é entregue diretamente ao Diretor do Clube."
        maxWidth="lg"
      >
        <form onSubmit={handleSuggestionSubmit} className="space-y-4 text-xs">
          {suggestionFeedback && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-center justify-between ${
                suggestionFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              <div className="flex items-center gap-2">
                {suggestionFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{suggestionFeedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setSuggestionFeedback(null)}
                className="text-slate-500 hover:text-slate-800 font-bold ml-2 text-sm"
              >
                ×
              </button>
            </div>
          )}

          <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-1 text-[11px] text-amber-950">
            <div className="font-bold flex items-center gap-1.5 text-amber-900">
              <Lock className="w-3.5 h-3.5 text-amber-700" />
              <span>Garantia de Confidencialidade Diretor ↔ Membro</span>
            </div>
            <p className="leading-relaxed">
              Esta sugestão não será pública nem visível para outros membros, Secretaria ou Tesouraria.
              Apenas o <strong>Diretor do Clube</strong> terá acesso para visualizá-la, marcar como lida e enviar-lhe uma resposta opcional.
            </p>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">
              Área / Categoria da Sugestão <span className="text-rose-500">*</span>
            </label>
            <select
              value={suggestionForm.category}
              onChange={(e) =>
                setSuggestionForm({ ...suggestionForm, category: e.target.value as SuggestionCategory })
              }
              className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 bg-white"
            >
              <option value="geral">Geral</option>
              <option value="atividades">Atividades & Acampamentos</option>
              <option value="lideranca">Liderança & Reuniões</option>
              <option value="material_espaco">Material & Espaço Físico</option>
              <option value="espiritual">Espiritual & Social</option>
              <option value="organizacao">Organização & Disciplina</option>
              <option value="outro">Outro Assunto</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">
              Assunto <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="Ex: Proposta de atividade comunitária para o 2º trimestre"
              value={suggestionForm.subject}
              onChange={(e) => setSuggestionForm({ ...suggestionForm, subject: e.target.value })}
              className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900"
              required
            />
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">
              Descrição da Sugestão / Proposta <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={5}
              placeholder="Descreva a sua ideia de forma clara, o motivo da proposta e os benefícios esperados para o Clube..."
              value={suggestionForm.content}
              onChange={(e) => setSuggestionForm({ ...suggestionForm, content: e.target.value })}
              className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 leading-relaxed"
              required
            />
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={suggestionForm.isAnonymous}
                onChange={(e) => setSuggestionForm({ ...suggestionForm, isAnonymous: e.target.checked })}
                className="mt-0.5 rounded text-blue-900 focus:ring-blue-900 w-4 h-4 cursor-pointer"
              />
              <div className="space-y-0.5">
                <span className="font-semibold text-slate-900 block text-xs">
                  Submeter como Membro Anónimo
                </span>
                <span className="text-[11px] text-slate-500 leading-relaxed block">
                  Ao ativar esta opção, o seu nome e matrícula não serão exibidos ao Diretor. O Diretor verá a sugestão como "Membro Anónimo", preservando o seu total anonimato.
                </span>
              </div>
            </label>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setIsSuggestionModalOpen(false);
                setSuggestionFeedback(null);
              }}
              className="px-3.5 py-2 text-slate-600 hover:text-slate-900"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmittingSuggestion}
              className="px-4 py-2 font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSubmittingSuggestion ? 'A submeter...' : 'Enviar Sugestão à Direção'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: Resposta do Diretor à Sugestão */}
      {selectedSuggestionToReply && (
        <Modal
          isOpen={true}
          onClose={() => {
            setSelectedSuggestionToReply(null);
            setReplyText('');
            setReplyError(null);
          }}
          title="Aba da Direção · Resposta à Sugestão"
          description="Processo confidencial e exclusivo da Direção com o membro autor da sugestão."
          maxWidth="lg"
        >
          <form onSubmit={handleDirectorReplySubmit} className="space-y-4 text-xs">
            {replyError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs flex items-center justify-between">
                <span>{replyError}</span>
                <button
                  type="button"
                  onClick={() => setReplyError(null)}
                  className="text-rose-500 hover:text-rose-800 font-bold ml-2 text-sm"
                >
                  ×
                </button>
              </div>
            )}
            {/* Resumo da Sugestão */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between text-[11px] flex-wrap gap-1">
                <span className="font-bold text-slate-900 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-blue-900" />
                  <span>
                    {selectedSuggestionToReply.isAnonymous
                      ? 'Membro Anónimo (Confidencial)'
                      : `${selectedSuggestionToReply.memberName} (${selectedSuggestionToReply.memberManualNumber || 'Membro'})`}
                  </span>
                </span>
                <span className="text-slate-500">{formatDateAO(selectedSuggestionToReply.createdAt)}</span>
              </div>
              <div className="font-bold text-slate-900 text-sm">
                {selectedSuggestionToReply.subject}
              </div>
              <div className="text-slate-700 whitespace-pre-wrap bg-white p-3 rounded-lg border border-slate-200 leading-relaxed text-xs">
                {selectedSuggestionToReply.content}
              </div>
            </div>

            {/* Campo de Resposta Opcional */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-slate-700 font-semibold">
                  Resposta Oficial do Diretor <span className="text-slate-400 font-normal">(Opcional)</span>
                </label>
                <span className="text-[10px] text-slate-400">
                  Visível apenas para este membro
                </span>
              </div>
              <textarea
                rows={4}
                placeholder="Escreva a resposta ou considerações da Direção para o membro (opcional)..."
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 leading-relaxed text-xs"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Se não pretender escrever uma resposta textual agora, pode simplesmente marcar a sugestão como "Visualizado".
              </p>
            </div>

            {/* Opção Marcar como Visualizado */}
            <div className="p-3 bg-sky-50/70 border border-sky-200 rounded-xl">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={replyAutoMarkViewed}
                  onChange={(e) => setReplyAutoMarkViewed(e.target.checked)}
                  className="rounded text-blue-900 focus:ring-blue-900 w-4 h-4 cursor-pointer"
                />
                <span className="text-xs font-semibold text-sky-950">
                  Marcar como "Visualizado pelo Diretor"
                </span>
              </label>
              <p className="text-[11px] text-sky-800 mt-1 pl-6">
                O membro verá a indicação de que o Diretor leu e considerou a sugestão apresentada.
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
              <div>
                {!selectedSuggestionToReply.viewedByDirector && (
                  <button
                    type="button"
                    onClick={() => {
                      handleQuickMarkViewed(selectedSuggestionToReply.id);
                      setSelectedSuggestionToReply(null);
                      setReplyText('');
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-100 hover:bg-sky-200 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Apenas Colocar Visualizado</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSuggestionToReply(null);
                    setReplyText('');
                  }}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReply}
                  className="px-4 py-2 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {isSubmittingReply
                      ? 'A gravar...'
                      : replyText.trim()
                      ? 'Gravar e Enviar Resposta'
                      : 'Confirmar & Visualizar'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {/* Impressão de Recibo do Membro */}
      <PrintDocumentModal
        document={printedReceipt}
        onClose={() => setPrintedReceipt(null)}
      />

      {/* Impressão de Comprovativo de Reconfirmação Bem-Sucedida */}
      <EnrollmentCertificatePrintModal
        certificate={printingCertificate}
        member={member}
        onClose={() => setPrintingCertificate(null)}
      />

      {/* ABA DE MENSAGENS */}
      {activePortalTab === 'mensagens' && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold uppercase text-slate-800 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-blue-900" />
              <span>Caixa de Mensagens & Comunicados ({myMessages.length})</span>
            </h2>
            {unreadMessagesCount > 0 && (
              <span className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-1 rounded-full">
                {unreadMessagesCount} {unreadMessagesCount === 1 ? 'por ler' : 'por ler'}
              </span>
            )}
          </div>

          {myMessages.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500">
              Nenhuma mensagem ou comunicado recebido no momento.
            </div>
          ) : (
            <div className="space-y-4">
              {myMessages.map(msg => {
                const isConfirmed = hasMemberConfirmedRead(msg, member.id);
                const confirmedAt = getMemberReadConfirmedAt(msg, member.id);
                const isUnread = !isConfirmed;

                return (
                  <div key={msg.id} className={`p-4 rounded-xl border transition-colors space-y-3 ${isUnread ? 'bg-blue-50/40 border-blue-200' : 'bg-white border-slate-200'}`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-bold text-sm text-slate-900">{msg.subject}</h3>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>{msg.recipientSummaryLabel || (msg.recipientType === 'all' ? 'Todo o Clube' : msg.recipientType.toUpperCase())}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDateAO(msg.createdAt)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {isConfirmed ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>
                              Leitura confirmada{confirmedAt ? ` · ${formatDateTimeAO(confirmedAt)}` : ''}
                            </span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => markMessageAsRead(msg.id, member.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-900 hover:bg-blue-800 text-white text-[11px] font-bold rounded-lg shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Confirmar Leitura</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed bg-white p-3 rounded-lg border border-slate-100 whitespace-pre-line">
                      {msg.content}
                    </p>

                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {msg.attachments.map((att) => (
                          <div
                            key={att.id}
                            className="inline-flex items-center gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px]"
                          >
                            <Paperclip className="w-3.5 h-3.5 text-blue-900 shrink-0" />
                            <span className="font-medium text-slate-800 max-w-[180px] truncate">
                              {att.fileName}
                            </span>
                            <span className="text-[10px] text-slate-400 tabular-nums">
                              {formatAttachmentSize(att.sizeBytes)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setViewingMessageAttachment({
                                  title: msg.subject,
                                  subtitle: `Anexo de ${msg.senderName}`,
                                  fileName: att.fileName,
                                  base64: att.base64,
                                })
                              }
                              className="p-1 text-blue-900 hover:bg-blue-100 rounded cursor-pointer"
                              title="Visualizar anexo"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadDocumentFile(att.base64, att.fileName)}
                              className="p-1 text-slate-600 hover:bg-slate-200 rounded cursor-pointer"
                              title="Baixar anexo"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                      <span className="font-semibold text-slate-800">Remetente: {msg.senderName}</span>
                    </div>

                    {/* Fio de Respostas */}
                    {msg.replies && msg.replies.length > 0 && (
                      <div className="pl-4 border-l border-slate-300 space-y-2 pt-2">
                        <div className="font-bold text-[11px] text-blue-900">Respostas e Esclarecimentos:</div>
                        {msg.replies.map(rep => (
                          <div key={rep.id} className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-[11px]">
                            <div className="flex justify-between font-semibold text-slate-800">
                              <span>{rep.senderName}</span>
                              <span className="text-[10px] text-slate-400">{formatDateAO(rep.createdAt)}</span>
                            </div>
                            <p className="text-slate-700 mt-0.5">{rep.content}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Caixa de Resposta Rápida */}
                    <div className="pt-2 flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Escrever uma resposta à direção..."
                        value={replyInputMap[msg.id] || ''}
                        onChange={(e) => setReplyInputMap({ ...replyInputMap, [msg.id]: e.target.value })}
                        className="flex-1 p-2 text-xs border border-slate-300 rounded-lg focus:ring-1 focus:ring-blue-900 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const text = replyInputMap[msg.id];
                          if (!text || !text.trim()) return;
                          const res = replyToMessage(msg.id, text);
                          if (res.success) {
                            setReplyInputMap({ ...replyInputMap, [msg.id]: '' });
                          }
                        }}
                        className="px-3 py-2 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer shrink-0"
                      >
                        Responder
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <DocumentViewerModal
        documentItem={viewingMessageAttachment}
        onClose={() => setViewingMessageAttachment(null)}
      />

      {/* Visualização de Comprovativo Enviado */}
      <ProofDocumentViewerModal
        proof={selectedProofToView}
        onClose={() => setSelectedProofToView(null)}
      />

      {/* Cartão Digital Oficial do Membro */}
      <MemberDigitalCardModal
        member={isDigitalCardOpen ? member : null}
        onClose={() => setIsDigitalCardOpen(false)}
      />

      {/* Modal: Reconfirmação de Dados e Documentos do Membro */}
      {isReconfirmationModalOpen &&
        enrollmentAvailability.isReconfirmationOpen &&
        !reconfirmationLock.isLocked && (
        <Modal
          isOpen={isReconfirmationModalOpen}
          onClose={() => setIsReconfirmationModalOpen(false)}
          title="Reconfirmação de Dados e Documentos"
          description="Confira os seus dados em 1 clique caso continuem iguais, ou atualize qualquer campo ou documento para confirmar a sua permanência ativa no clube."
          maxWidth="3xl"
        >
          <MemberReconfirmationForm
            member={member}
            currentPeriodId={enrollmentAvailability.periodId}
            onSubmit={async (formData) => {
              const res = await submitMemberReconfirmation(member.id, formData);
              if (res.success) {
                setIsReconfirmationModalOpen(false);
                const isMandatoryFeePending =
                  res.feePendingTreasury && state.settings.enrollmentConfig?.enrollmentFeeRequired;
                const resolvedCert =
                  res.certificate ||
                  (!res.pendingReview && !isMandatoryFeePending
                    ? (state.enrollmentCertificates || [])
                        .filter((c) => c.type === 'reconfirmacao' && c.memberId === member.id)
                        .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''))[0]
                    : undefined);
                setPortalActionCertificate(resolvedCert || null);
                setPortalActionSuccess(
                  res.pendingReview
                    ? `Reconfirmação enviada para análise da Secretaria (${formatDateTimeAO(new Date().toISOString())})! Como houve alteração nos dados, a Secretaria irá validar ou rejeitar as alterações antes de atualizar a sua ficha.${isMandatoryFeePending ? ' A taxa de reconfirmação aguarda ainda validação da Tesouraria.' : ''}`
                    : isMandatoryFeePending
                    ? `Reconfirmação registada (${formatDateTimeAO(new Date().toISOString())})! O pagamento da taxa foi reportado à Tesouraria e o acesso às credenciais aguarda confirmação do Tesoureiro.`
                    : `Reconfirmação de dados concluída com sucesso (${formatDateTimeAO(new Date().toISOString())})! O seu estado encontra-se Ativo.`
                );
                if (!resolvedCert) {
                  setTimeout(() => setPortalActionSuccess(null), 8000);
                }
              }
              return res;
            }}
            onCancel={() => setIsReconfirmationModalOpen(false)}
          />
        </Modal>
      )}
      {suggestionToDelete && (
        <Modal
          isOpen={Boolean(suggestionToDelete)}
          onClose={() => setSuggestionToDelete(null)}
          title="Eliminar Sugestão"
          description="Esta operação remove permanentemente a sugestão selecionada."
          maxWidth="sm"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900">
              Tem a certeza de que deseja eliminar a sugestão <strong>{suggestionToDelete.subject}</strong>?
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSuggestionToDelete(null)}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteSuggestion(suggestionToDelete.id);
                  setSuggestionToDelete(null);
                }}
                className="px-4 py-1.5 font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg shadow-xs cursor-pointer"
              >
                Sim, Eliminar
              </button>
            </div>
          </div>
        </Modal>
      )}
      {/* Modal: Caderneta Detalhada de Módulo ou Medalha */}
      {selectedTrainingProgress && (() => {
        const tr =
          myTraining.find((item) => item.id === selectedTrainingProgress.id) ||
          selectedTrainingProgress;
        const requirements = resolveCatalogRequirementsForProgress(
          tr,
          state.classes,
          state.specialties
        );
        const totalReqs = Math.max(tr.totalRequirements || 0, requirements.length, 1);
        const pct = computeTrainingProgressPct({
          completedRequirements: tr.completedRequirements,
          totalRequirements: totalReqs,
        });

        return (
          <Modal
            isOpen={Boolean(selectedTrainingProgress)}
            onClose={() => setSelectedTrainingProgress(null)}
            title={tr.targetTitle}
            description={`${tr.type === 'classe' ? 'Caderneta Oficial de Módulo' : 'Caderneta Oficial de Medalha'} · Instrutor: ${tr.instructorName}`}
            maxWidth="2xl"
          >
            <div className="space-y-4 text-xs">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">
                      Estado da Formação
                    </span>
                    <span
                      className={`text-sm font-bold ${
                        tr.finalAuthorizedApproval
                          ? 'text-emerald-700'
                          : pct >= 100
                          ? 'text-blue-900'
                          : 'text-amber-800'
                      }`}
                    >
                      {tr.finalAuthorizedApproval
                        ? 'Investidura Aprovada'
                        : pct >= 100
                        ? '100% Concluído — Aguardando Homologação'
                        : 'Em Curso'}
                    </span>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="text-xl font-black text-blue-900 block">{pct}%</span>
                    <span className="text-[11px] text-slate-500">
                      {tr.completedRequirements.length} de {totalReqs} requisitos concluídos
                    </span>
                  </div>
                </div>

                <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                  <div className="bg-blue-900 h-full rounded-full" style={{ width: `${pct}%` }} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
                  <span>Última atualização: {formatDateAO(tr.updatedAt)}</span>
                  {tr.approvedAt && (
                    <span className="text-emerald-700 font-semibold">
                      Homologado em: {formatDateAO(tr.approvedAt)}
                    </span>
                  )}
                </div>

                {tr.observations && (
                  <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-700">
                    <span className="font-bold text-slate-900">Observações do Instrutor: </span>
                    {tr.observations}
                  </div>
                )}
              </div>

              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {Array.from({ length: totalReqs }).map((_, idx) => {
                  const reqNumber = idx + 1;
                  const isDone = tr.completedRequirements.includes(reqNumber);
                  const desc =
                    requirements[idx] ||
                    `Requisito Oficial #${reqNumber}: Demonstração prática e teórica`;

                  return (
                    <div
                      key={reqNumber}
                      className={`p-3 rounded-lg border flex items-start justify-between gap-3 ${
                        isDone
                          ? 'bg-emerald-50/60 border-emerald-200 text-slate-900'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 mt-0.5 tabular-nums ${
                            isDone
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-100 border border-slate-300 text-slate-700'
                          }`}
                        >
                          {isDone ? <Check className="w-3.5 h-3.5" /> : reqNumber}
                        </span>
                        <span className="leading-relaxed">{desc}</span>
                      </div>

                      <span
                        className={`text-[11px] font-bold shrink-0 ${
                          isDone ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {isDone ? 'Concluído' : 'Pendente'}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedTrainingProgress(null)}
                  className="px-4 py-2 font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Fechar Caderneta
                </button>
              </div>
            </div>
          </Modal>
        );
      })()}

      {/* MODAL: Pedido de Atualização Cadastral / Regularização Documental à Secretaria */}
      <Modal
        isOpen={isUpdateRequestModalOpen}
        onClose={() => {
          setIsUpdateRequestModalOpen(false);
          setUpdateRequestError(null);
          setResubmitSourceRequest(null);
        }}
        title={
          resubmitSourceRequest
            ? `Corrigir e Reenviar Pedido ${resubmitSourceRequest.id}`
            : 'Atualização Cadastral & Documentos à Secretaria'
        }
        description="Preencha os campos a alterar ou anexe o documento solicitado (ex: B.I., Foto Tipo Passe ou documento em falta) para aplicação direta na ficha após conferência."
        maxWidth="2xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setUpdateRequestError(null);
            const res = submitPortalRequest({
              category: 'atualizacao_dados',
              requestSubtype: updateRequestForm.requestSubtype,
              subject: updateRequestForm.subject,
              details: updateRequestForm.details,
              proposedChanges: {
                phone: updateRequestForm.phone,
                address: updateRequestForm.address,
                email: updateRequestForm.email,
                identityCardNumber: updateRequestForm.identityCardNumber,
                identityCardExpiryDate: updateRequestForm.identityCardExpiryDate,
                emergencyContactName: updateRequestForm.emergencyContactName,
                emergencyContactPhone: updateRequestForm.emergencyContactPhone,
              },
              attachmentFileName: updateRequestForm.attachmentFileName || undefined,
              attachmentBase64: updateRequestForm.attachmentBase64 || undefined,
              attachmentTargetType: updateRequestForm.attachmentBase64
                ? updateRequestForm.attachmentTargetType
                : undefined,
              attachmentDocumentTitle:
                updateRequestForm.attachmentBase64 &&
                updateRequestForm.attachmentTargetType === 'outro_documento'
                  ? updateRequestForm.attachmentDocumentTitle
                  : undefined,
              markDocumentationRegularized: updateRequestForm.markDocumentationRegularized,
              resubmittedFromRequestId: updateRequestForm.resubmittedFromRequestId || undefined,
            });
            if (res.success) {
              setIsUpdateRequestModalOpen(false);
              setResubmitSourceRequest(null);
              setUpdateRequestFeedback(
                resubmitSourceRequest
                  ? `Pedido corrigido ${res.request?.id || ''} reenviado à Secretaria com sucesso.`
                  : `Pedido ${res.request?.id || ''} enviado à Secretaria com sucesso. Acompanhe o estado abaixo.`
              );
            } else {
              setUpdateRequestError(res.error || 'Erro ao enviar pedido à Secretaria.');
            }
          }}
          className="space-y-4 text-xs"
        >
          {updateRequestError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg">
              {updateRequestError}
            </div>
          )}

          {resubmitSourceRequest && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl space-y-1">
              <div className="font-bold">
                Reenvio em substituição de {resubmitSourceRequest.id}
              </div>
              <p className="text-[11px]">
                <strong>Motivo da Secretaria:</strong>{' '}
                {resubmitSourceRequest.responseNotes || 'Corrija os dados ou anexe um documento nítido.'}
              </p>
            </div>
          )}

          {member.documentationStatus === 'falta_documento' && (
            <div className="p-3 bg-amber-50 border border-amber-200 text-amber-950 rounded-xl space-y-1">
              <div className="font-bold">Pendência documental assinalada na sua ficha:</div>
              <p className="text-[11px]">
                {member.missingDocumentsNote?.trim() || 'Documentos em falta indicados pela Secretaria.'}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Finalidade do Pedido</label>
              <select
                value={updateRequestForm.requestSubtype}
                onChange={(e) => {
                  const nextSub = e.target.value as MemberPortalRequestSubtype;
                  setUpdateRequestForm((prev) => ({
                    ...prev,
                    requestSubtype: nextSub,
                    subject:
                      nextSub === 'regularizacao_documental'
                        ? 'Regularização Documental — Envio de Documento em Falta'
                        : nextSub === 'renovacao_bi'
                        ? 'Renovação / Atualização de B.I.'
                        : 'Atualização de Contactos / Morada',
                    attachmentTargetType:
                      nextSub === 'renovacao_bi' ? 'bi' : prev.attachmentTargetType,
                    markDocumentationRegularized:
                      nextSub === 'regularizacao_documental'
                        ? true
                        : prev.markDocumentationRegularized,
                  }));
                }}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="atualizacao_cadastral">Atualização de Dados Cadastrais</option>
                <option value="regularizacao_documental">Regularização de Documentos em Falta</option>
                <option value="renovacao_bi">Renovação / Atualização de B.I.</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Assunto do Pedido</label>
              <input
                type="text"
                value={updateRequestForm.subject}
                onChange={(e) => setUpdateRequestForm((prev) => ({ ...prev, subject: e.target.value }))}
                placeholder="Resumo do assunto"
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <div className={updateRequestForm.requestSubtype === 'renovacao_bi' ? 'sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 p-2.5 bg-blue-50/70 border border-blue-200 rounded-lg' : 'contents'}>
              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Novo Nº do B.I. (Atual: {member.identityCardNumber || '—'})
                </label>
                <input
                  type="text"
                  value={updateRequestForm.identityCardNumber}
                  onChange={(e) =>
                    setUpdateRequestForm((prev) => ({ ...prev, identityCardNumber: e.target.value }))
                  }
                  placeholder="Deixe em branco para manter"
                  className="w-full p-2 border border-slate-200 rounded bg-white"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Nova Validade do B.I. (Atual: {formatDateAO(member.identityCardExpiryDate) || '—'})
                </label>
                <input
                  type="date"
                  value={updateRequestForm.identityCardExpiryDate}
                  onChange={(e) =>
                    setUpdateRequestForm((prev) => ({ ...prev, identityCardExpiryDate: e.target.value }))
                  }
                  className="w-full p-2 border border-slate-200 rounded bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-600 font-semibold mb-1">
                Novo Telefone (Atual: {member.phone || '—'})
              </label>
              <input
                type="text"
                value={updateRequestForm.phone}
                onChange={(e) => setUpdateRequestForm((prev) => ({ ...prev, phone: e.target.value }))}
                placeholder="Deixe em branco para manter"
                className="w-full p-2 border border-slate-200 rounded bg-white"
              />
            </div>
            <div>
              <label className="block text-slate-600 font-semibold mb-1">
                Novo Email (Atual: {member.email || '—'})
              </label>
              <input
                type="email"
                value={updateRequestForm.email}
                onChange={(e) => setUpdateRequestForm((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="Deixe em branco para manter"
                className="w-full p-2 border border-slate-200 rounded bg-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-slate-600 font-semibold mb-1">
                Nova Morada (Atual: {member.address || '—'})
              </label>
              <input
                type="text"
                value={updateRequestForm.address}
                onChange={(e) => setUpdateRequestForm((prev) => ({ ...prev, address: e.target.value }))}
                placeholder="Deixe em branco para manter"
                className="w-full p-2 border border-slate-200 rounded bg-white"
              />
            </div>
            <div>
              <label className="block text-slate-600 font-semibold mb-1">
                Contacto Emergência (Atual: {member.emergencyContact?.name || '—'})
              </label>
              <input
                type="text"
                value={updateRequestForm.emergencyContactName}
                onChange={(e) =>
                  setUpdateRequestForm((prev) => ({ ...prev, emergencyContactName: e.target.value }))
                }
                placeholder="Deixe em branco para manter"
                className="w-full p-2 border border-slate-200 rounded bg-white"
              />
            </div>
            <div>
              <label className="block text-slate-600 font-semibold mb-1">
                Tel. Emergência (Atual: {member.emergencyContact?.phone || '—'})
              </label>
              <input
                type="text"
                value={updateRequestForm.emergencyContactPhone}
                onChange={(e) =>
                  setUpdateRequestForm((prev) => ({ ...prev, emergencyContactPhone: e.target.value }))
                }
                placeholder="Deixe em branco para manter"
                className="w-full p-2 border border-slate-200 rounded bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">
              Detalhes / Justificação para a Secretaria
            </label>
            <textarea
              rows={3}
              value={updateRequestForm.details}
              onChange={(e) => setUpdateRequestForm((prev) => ({ ...prev, details: e.target.value }))}
              placeholder="Ex: Renovei o meu Bilhete de Identidade ou envio em anexo o documento solicitado..."
              className="w-full p-2 border border-slate-200 rounded-lg"
            />
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Anexar Documento para a Ficha (Imagem ou PDF até 2 MB)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-slate-700 font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isProcessingUpdateFile ? 'A processar...' : 'Escolher Documento'}</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setIsProcessingUpdateFile(true);
                      setUpdateRequestError(null);
                      try {
                        const processed = await processProofFile(file);
                        setUpdateRequestForm((prev) => ({
                          ...prev,
                          attachmentFileName: processed.fileName,
                          attachmentBase64: processed.base64,
                        }));
                      } catch (err: any) {
                        setUpdateRequestError(err?.message || 'Erro ao carregar anexo.');
                      } finally {
                        setIsProcessingUpdateFile(false);
                        e.target.value = '';
                      }
                    }}
                  />
                </label>
                {updateRequestForm.attachmentFileName && (
                  <div className="flex items-center gap-2 text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                    <Paperclip className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate max-w-[200px]">{updateRequestForm.attachmentFileName}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setUpdateRequestForm((prev) => ({
                          ...prev,
                          attachmentFileName: '',
                          attachmentBase64: '',
                        }))
                      }
                      className="text-rose-700 font-bold hover:underline cursor-pointer"
                    >
                      Remover
                    </button>
                  </div>
                )}
              </div>
            </div>

            {updateRequestForm.attachmentBase64 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Destino do Anexo na Ficha Oficial
                  </label>
                  <select
                    value={updateRequestForm.attachmentTargetType}
                    onChange={(e) =>
                      setUpdateRequestForm((prev) => ({
                        ...prev,
                        attachmentTargetType: e.target.value as MemberPortalAttachmentTargetType,
                      }))
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="bi">Cópia do Bilhete de Identidade (B.I.)</option>
                    <option value="foto">Fotografia Oficial / Cartão Digital</option>
                    <option value="outro_documento">Outro Documento Anexo na Ficha</option>
                  </select>
                </div>
                {updateRequestForm.attachmentTargetType === 'outro_documento' && (
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Título do Documento na Ficha
                    </label>
                    <input
                      type="text"
                      value={updateRequestForm.attachmentDocumentTitle}
                      onChange={(e) =>
                        setUpdateRequestForm((prev) => ({
                          ...prev,
                          attachmentDocumentTitle: e.target.value,
                        }))
                      }
                      placeholder="Ex: Autorização Parental / Declaração"
                      className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                )}
              </div>
            )}

            {member.documentationStatus === 'falta_documento' && (
              <label className="flex items-center gap-2 pt-2 border-t border-slate-200 cursor-pointer text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={updateRequestForm.markDocumentationRegularized}
                  onChange={(e) =>
                    setUpdateRequestForm((prev) => ({
                      ...prev,
                      markDocumentationRegularized: e.target.checked,
                    }))
                  }
                  className="rounded border-slate-300"
                />
                <span>Solicitar regularização da pendência documental após aprovação da Secretaria</span>
              </label>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setIsUpdateRequestModalOpen(false);
                setUpdateRequestError(null);
                setResubmitSourceRequest(null);
              }}
              className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isProcessingUpdateFile}
              className="px-4 py-2 bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white font-bold rounded-lg shadow-xs cursor-pointer"
            >
              {resubmitSourceRequest ? 'Reenviar Pedido Corrigido' : 'Enviar Pedido à Secretaria'}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: Visualizar Documento Anexado ao Pedido */}
      {viewingPortalDoc && (() => {
        const previewKind = getDocumentPreviewKind(viewingPortalDoc.base64, viewingPortalDoc.fileName);
        return (
          <Modal
            isOpen={Boolean(viewingPortalDoc)}
            onClose={() => setViewingPortalDoc(null)}
            title={viewingPortalDoc.title}
            maxWidth="2xl"
          >
            <div className="space-y-4 text-xs">
              <div className="border border-slate-200 rounded-xl bg-slate-50 overflow-hidden min-h-[220px] flex items-center justify-center p-2">
                {previewKind === 'image' ? (
                  <img
                    src={viewingPortalDoc.base64}
                    alt={viewingPortalDoc.fileName}
                    className="max-h-[60vh] w-auto object-contain rounded"
                  />
                ) : previewKind === 'pdf' ? (
                  <Base64PdfFrame
                    base64={viewingPortalDoc.base64}
                    title={viewingPortalDoc.fileName}
                    className="w-full h-[60vh] rounded bg-white"
                  />
                ) : (
                  <div className="p-6 text-center text-slate-600">
                    Pré-visualização indisponível para este formato.
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-slate-500 truncate max-w-[260px]">{viewingPortalDoc.fileName}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadDocumentFile(viewingPortalDoc.base64, viewingPortalDoc.fileName)}
                    className="px-3.5 py-1.5 bg-blue-900 hover:bg-blue-800 text-white font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Descarregar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewingPortalDoc(null)}
                    className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            </div>
          </Modal>
        );
      })()}

      {/* MODAL: Propor Acordo de Pagamento Parcelado */}
      {isAgreementProposalOpen && member && myQuotaSummary && (() => {
        const previewInstallments = generateQuotaInstallmentSchedule({
          agreementId: 'PREV',
          totalAmountInCents: myQuotaSummary.balanceDueInCents,
          installmentsCount: agreementProposalForm.installmentsCount,
          frequency: agreementProposalForm.frequency,
          firstDueDate: agreementProposalForm.firstDueDate || todayISO,
        });

        return (
          <Modal
            isOpen={isAgreementProposalOpen}
            onClose={() => {
              setIsAgreementProposalOpen(false);
              setAgreementProposalError(null);
            }}
            title="Propor Acordo de Pagamento Parcelado"
            description="Submeta um plano de regularização da sua dívida de quotas para aprovação da Tesouraria."
            maxWidth="lg"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAgreementProposalError(null);
                const res = createQuotaAgreement({
                  memberId: member.id,
                  installmentsCount: agreementProposalForm.installmentsCount,
                  frequency: agreementProposalForm.frequency,
                  firstDueDate: agreementProposalForm.firstDueDate,
                  agreedTotalInCents: myQuotaSummary.balanceDueInCents,
                  notes: agreementProposalForm.notes,
                });
                if (res.success) {
                  setIsAgreementProposalOpen(false);
                  setPortalActionSuccess(
                    'Proposta de acordo parcelado enviada à Tesouraria para aprovação.'
                  );
                  setTimeout(() => setPortalActionSuccess(null), 5000);
                } else {
                  setAgreementProposalError(res.error || 'Erro ao submeter proposta.');
                }
              }}
              className="space-y-4 text-xs"
            >
              {agreementProposalError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg font-medium">
                  {agreementProposalError}
                </div>
              )}

              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between">
                <span className="text-slate-600 font-semibold">Saldo em dívida a parcelar</span>
                <span className="text-base font-bold text-slate-900 tabular-nums">
                  {formatKz(myQuotaSummary.balanceDueInCents)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">N.º de Parcelas</label>
                  <select
                    value={agreementProposalForm.installmentsCount}
                    onChange={(e) =>
                      setAgreementProposalForm((prev) => ({
                        ...prev,
                        installmentsCount: Number(e.target.value),
                      }))
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {[2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                      <option key={n} value={n}>
                        {n} parcelas
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Periodicidade</label>
                  <select
                    value={agreementProposalForm.frequency}
                    onChange={(e) =>
                      setAgreementProposalForm((prev) => ({
                        ...prev,
                        frequency: e.target.value as QuotaAgreementFrequency,
                      }))
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="semanal">Semanal</option>
                    <option value="quinzenal">Quinzenal</option>
                    <option value="mensal">Mensal</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">1.º Vencimento</label>
                  <input
                    type="date"
                    min={todayISO}
                    value={agreementProposalForm.firstDueDate}
                    onChange={(e) =>
                      setAgreementProposalForm((prev) => ({
                        ...prev,
                        firstDueDate: e.target.value,
                      }))
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Justificação / Nota para a Tesouraria (Opcional)
                </label>
                <input
                  type="text"
                  value={agreementProposalForm.notes}
                  onChange={(e) =>
                    setAgreementProposalForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  placeholder="Ex: Compromisso de pagamento no dia 5 de cada mês..."
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                />
              </div>

              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 font-semibold text-[11px] text-slate-600">
                  Pré-visualização do Plano de Parcelas ({previewInstallments.length})
                </div>
                <div className="divide-y divide-slate-100 max-h-44 overflow-y-auto">
                  {previewInstallments.map((inst) => (
                    <div
                      key={inst.id}
                      className="px-3 py-2 flex items-center justify-between tabular-nums bg-white"
                    >
                      <span className="font-medium text-slate-700">
                        Parcela {inst.installmentNumber} · Venc. {formatDateAO(inst.dueDate)}
                      </span>
                      <span className="font-bold text-slate-900">{formatKz(inst.amountInCents)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsAgreementProposalOpen(false);
                    setAgreementProposalError(null);
                  }}
                  className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-lg shadow-xs cursor-pointer"
                >
                  Submeter Proposta de Acordo
                </button>
              </div>
            </form>
          </Modal>
        );
      })()}

      {/* Modal: Pedir Licença Temporária pelo Portal do Membro */}
      <Modal
        isOpen={isLeaveModalOpen}
        onClose={() => {
          setIsLeaveModalOpen(false);
          setLeaveError(null);
          setLeaveSuccessMsg(null);
        }}
        title="Solicitar Licença Temporária"
        description="O pedido segue primeiro para validação da Secretaria e, caso solicite pausa de quotas, para confirmação final da Tesouraria."
        maxWidth="xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setLeaveError(null);
            setLeaveSuccessMsg(null);
            const res = submitMemberTemporaryLeaveRequest({
              category: leaveCategory,
              startDate: leaveStartDate,
              endDate: leaveEndDate,
              reason: leaveReason,
              notes: leaveNotes.trim() || undefined,
              attachmentFileName: leaveAttachmentName || undefined,
              attachmentBase64: leaveAttachmentBase64 || undefined,
              pauseQuotasRequested: leavePauseQuotas,
            });
            if (res.success && res.leave) {
              setLeaveReason('');
              setLeaveNotes('');
              setLeaveAttachmentName('');
              setLeaveAttachmentBase64('');
              setLeaveSuccessMsg(`Pedido ${res.leave.id} enviado à Secretaria com sucesso.`);
              window.setTimeout(() => {
                setIsLeaveModalOpen(false);
                setLeaveSuccessMsg(null);
              }, 1100);
            } else {
              setLeaveError(res.error || 'Não foi possível enviar o pedido de licença.');
            }
          }}
          className="space-y-3 text-xs"
        >
          {leaveError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-medium">
              {leaveError}
            </div>
          )}
          {leaveSuccessMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
              {leaveSuccessMsg}
            </div>
          )}

          <label className="block">
            <span className="font-semibold text-slate-700">Categoria / Motivo *</span>
            <select
              value={leaveCategory}
              onChange={(e) => setLeaveCategory(e.target.value as TemporaryLeaveCategory)}
              className="w-full mt-1 p-2 rounded-lg border border-slate-300 bg-white"
            >
              {(Object.keys(TEMPORARY_LEAVE_CATEGORY_LABELS) as TemporaryLeaveCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {TEMPORARY_LEAVE_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="font-semibold text-slate-700">Início *</span>
              <input
                type="date"
                required
                value={leaveStartDate}
                onChange={(e) => setLeaveStartDate(e.target.value)}
                className="w-full mt-1 p-2 rounded-lg border border-slate-300 bg-white tabular-nums"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-700">Regresso Previsto *</span>
              <input
                type="date"
                required
                value={leaveEndDate}
                onChange={(e) => setLeaveEndDate(e.target.value)}
                className="w-full mt-1 p-2 rounded-lg border border-slate-300 bg-white tabular-nums"
              />
            </label>
          </div>

          <label className="block">
            <span className="font-semibold text-slate-700">Justificação *</span>
            <input
              type="text"
              required
              value={leaveReason}
              onChange={(e) => setLeaveReason(e.target.value)}
              placeholder="Descreva brevemente o motivo da ausência"
              className="w-full mt-1 p-2 rounded-lg border border-slate-300 bg-white"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-slate-700">Observações (Opcional)</span>
            <input
              type="text"
              value={leaveNotes}
              onChange={(e) => setLeaveNotes(e.target.value)}
              placeholder="Detalhes adicionais para a Secretaria"
              className="w-full mt-1 p-2 rounded-lg border border-slate-300 bg-white"
            />
          </label>

          <div className="space-y-1">
            <span className="font-semibold text-slate-700">Comprovativo (Opcional — declaração médica, escolar, viagem)</span>
            <input
              type="file"
              accept=".pdf,image/*"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setLeaveError(null);
                setLeaveUploading(true);
                try {
                  const processed = await processProofFile(file);
                  if (processed.base64) {
                    setLeaveAttachmentName(processed.fileName || file.name);
                    setLeaveAttachmentBase64(processed.base64);
                  }
                } catch (err) {
                  setLeaveError(
                    err instanceof Error ? err.message : 'Não foi possível ler o anexo.'
                  );
                } finally {
                  setLeaveUploading(false);
                }
              }}
              className="block w-full text-[11px] text-slate-600 file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-[11px] file:font-semibold file:bg-slate-200 file:text-slate-800 cursor-pointer"
            />
            {leaveUploading && <span className="text-[11px] text-slate-500">A processar anexo...</span>}
            {leaveAttachmentName && !leaveUploading && (
              <div className="text-[11px] text-emerald-700 font-semibold flex items-center gap-2">
                <span>Anexado: {leaveAttachmentName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setLeaveAttachmentName('');
                    setLeaveAttachmentBase64('');
                  }}
                  className="text-rose-600 hover:underline cursor-pointer"
                >
                  Remover
                </button>
              </div>
            )}
          </div>

          <label className="flex items-start gap-2 cursor-pointer text-slate-700 pt-1">
            <input
              type="checkbox"
              checked={leavePauseQuotas}
              onChange={(e) => setLeavePauseQuotas(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-blue-900"
            />
            <span>Solicitar também pausa automática das quotas durante o período da licença (sujeito à confirmação da Tesouraria).</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsLeaveModalOpen(false)}
              className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={leaveUploading}
              className="px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-lg shadow-xs cursor-pointer disabled:opacity-50"
            >
              Enviar Pedido à Secretaria
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
