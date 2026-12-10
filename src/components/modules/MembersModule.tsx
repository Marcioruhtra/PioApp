import React, { useState, useMemo, useEffect } from 'react';
import {
  Users,
  UserPlus,
  Search,
  Filter,
  Eye,
  Edit2,
  Edit3,
  Archive,
  RefreshCw,
  CheckCircle,
  AlertTriangle,
  Phone,
  Shield,
  FileText,
  Heart,
  ChevronDown,
  X,
  Lock,
  Calendar,
  Building,
  Trash2,
  Plus,
  UserCheck,
  Check,
  ShieldCheck,
  Clock,
  XCircle,
  CreditCard,
  User,
  Camera,
  ClipboardList,
  FileSearch,
  FileCheck,
  MessageSquare,
  Download,
  Upload,
  Loader2,
  Paperclip,
  Image as ImageIcon,
  Gift,
  Printer,
  Banknote,
  RotateCcw,
  Copy,
} from 'lucide-react';
import { useClub } from '../../context/ClubContext';
import {
  Member,
  MemberCategory,
  MemberStatus,
  MemberDocumentationStatus,
  DeletionRequest,
  OfficialDocument,
  MemberEnrollmentRequest,
  EnrollmentDocumentRequestMode,
  EnrollmentRequestedDocItem,
  EnrollmentEditScope,
  MemberReconfirmationReviewRequest,
  MemberPortalRequest,
  ViceSecretaryAuthorizationRequest,
  PaymentProofReport,
  EnrollmentCompletionCertificate,
} from '../../types';
import {
  evaluateIdentityCardValidity,
  formatDateAO,
  formatDateTimeAO,
  generateManualNumber,
  getCurrentWeekWindow,
  getExpiredIdentityCardMembers,
  getExpiringIdentityCardMembers,
  getNowISOString,
  getTodayISODate,
  getWeeklyBirthdayMembers,
} from '../../utils/date';
import { Modal } from '../common/Modal';
import { EmptyState } from '../common/EmptyState';
import { isMemberNumberUnique, findPotentialDuplicateMember } from '../../services/storageService';
import { MemberDigitalCardModal } from '../common/MemberDigitalCardModal';
import { PrintDocumentModal } from '../common/PrintDocumentModal';
import { DocumentViewerModal, ViewingDocumentPayload } from '../common/DocumentViewerModal';
import { Base64PdfFrame } from '../common/Base64PdfFrame';
import { MemberDossierModal } from '../members/MemberDossierModal';
import { MemberRegistrationForm } from '../members/MemberRegistrationForm';
import { EnrollmentStatusCard } from '../members/EnrollmentStatusCard';
import { BatchMemberPrintModal } from '../members/BatchMemberPrintModal';
import {
  EnrollmentReconfirmationExportType,
  MemberRegistrationFormData,
  findDuplicateEnrollmentByBI,
  getEnrolledMembersForExport,
  getNonReconfirmedMembersForExport,
  getPendingReconfirmationMembers,
  getReconfirmedMembersForExport,
  normalizeIdentityCardNumber,
  resolveMemberDocumentationStatus,
  validateRegistrationFields,
  evaluateEnrollmentAvailability,
  getLocalTodayDateString,
  getLocalCurrentTimeString,
  ENROLLMENT_DOC_ITEM_LABELS,
  ENROLLMENT_DOC_REQUEST_MODE_LABELS,
  ALL_ENROLLMENT_EDIT_SCOPES,
  ENROLLMENT_EDIT_SCOPE_LABELS,
  formatRequestedDocumentsSummary,
  detectEnrollmentDuplicatesAndReentry,
  EnrollmentDuplicateInspectionResult,
  isAutoArchivedForNonReconfirmation,
  resolveMemberCommitmentType,
} from '../../services/enrollmentService';
import {
  resolveDefaultInflowAccount,
  resolveFeeTargetAccountDetail,
} from '../../services/quotaService';
import { formatKz, parseKzToCents } from '../../utils/currency';
import {
  downloadDocumentFile,
  getDocumentPreviewKind,
  processProfilePhoto,
  processProofFile,
  triggerPdfDownload,
} from '../../utils/fileUpload';
import { downloadEnrollmentCompletionCertificatePdf } from '../../utils/officialPdfDownload';
import {
  ROLE_LABELS,
  hasManageEnrollmentPeriodPermission,
  hasManageReconfirmationPeriodPermission,
  hasApproveMemberAccountPermission,
  hasDeleteMemberUploadsPermission,
  hasExportEnrollmentReconfListsPermission,
  canExecuteMemberDeletion,
} from '../../services/permissionService';
import {
  findLinkedUserAccountsForMember,
  getMemberTeamLabel,
  isDirectionMember,
  isPendingMemberAccountConfirmation,
} from '../../services/accountSyncService';
import {
  VICE_SECRETARY_OPERATION_LABELS,
  canUserAuthorizeViceSecretaryOp,
  canUserManageViceMinutePermission,
} from '../../services/viceRoleService';
import {
  ATTACHMENT_TARGET_LABELS,
  REQUEST_SUBTYPE_LABELS,
  hasApplicablePortalRequestChanges,
} from '../../services/memberRequestService';
import { normalizeActivityType } from '../../utils/activityUtils';

interface MembersModuleProps {
  requestedTab?: { tab: string; ts: number } | null;
}

export const MembersModule: React.FC<MembersModuleProps> = ({ requestedTab }) => {
  const {
    state,
    can,
    currentUser,
    addMember,
    updateMember,
    uploadMemberPhoto,
    deleteMemberPhoto,
    archiveMember,
    unarchiveMember,
    renewMemberAnnual,
    addUnit,
    updateUnit,
    deleteUnit,
    assignMemberToUnit,
    batchAssignMembersToUnit,
    deleteMember,
    updateMemberCategory,
    batchUpdateMembersCategory,
    batchUpdateMembersDocumentationStatus,
    batchRenewMembersAnnual,
    requestMemberOperation,
    decideMemberOperationRequest,
    executeApprovedMemberOperation,
    markEnrollmentUnderReview,
    approveEnrollmentRequest,
    rejectEnrollmentRequest,
    reopenRejectedEnrollmentRequest,
    reactivateMemberFromEnrollment,
    directorDecideEnrollmentWithRejectedFee,
    directorDecideReconfirmationRejectedFee,
    batchMarkEnrollmentsUnderReview,
    batchApproveEnrollments,
    batchRequestEnrollmentDocuments,
    batchRejectEnrollments,
    updateMemberDocumentationStatus,
    updateEnrollmentReviewMessage,
    requestEnrollmentDocuments,
    confirmEnrollmentDocumentsDelivered,
    cancelEnrollmentDocumentRequest,
    toggleEnrollmentCandidateEdit,
    approveMemberReconfirmationRequest,
    rejectMemberReconfirmationRequest,
    reopenEnrollments,
    closeEnrollmentsImmediately,
    approvePendingMemberAccount,
    rejectPendingMemberAccount,
    exportEnrollmentReconfirmationList,
    respondToRequest,
    decideViceSecretaryAuthorization,
    grantViceSecretaryMinutePermission,
    requestViceSecretaryMinutePermission,
  } = useClub();

  const isAdmin = currentUser.role === 'admin_tecnico' || can('audit', 'ADMIN');
  const isSecretary = currentUser.role === 'secretario';
  const isViceSecretary = currentUser.role === 'vice_secretario';
  const isDirector = currentUser.role === 'diretor';
  const isAssociateDirector = currentUser.role === 'diretor_associado';
  const isDirectorOrSecretary = isDirector || isSecretary || isAdmin;
  const canViewSecretaryViceTab = isViceSecretary;
  const canViewEnrollmentCertificatesTab =
    currentUser.role === 'diretor' ||
    currentUser.role === 'secretario' ||
    currentUser.role === 'vice_secretario';
  const canManageTeams = isDirector || isAssociateDirector || isSecretary || isAdmin;
  const canEdit = can('members', 'EDIT') || isSecretary || isViceSecretary || isAdmin || isDirector || isAssociateDirector;
  const canEditCategory = isAdmin || isSecretary || isDirector || isAssociateDirector;
  const canApproveEnrollments = can('members', 'APPROVE_ENROLLMENT');
  const canReviewReconfirmations =
    isSecretary || isViceSecretary || isAdmin || canApproveEnrollments || can('members', 'EDIT');
  const canApproveMemberAccounts = hasApproveMemberAccountPermission(
    currentUser.role,
    state.settings.permissionsMatrix
  );
  const canManageEnrollmentPeriod = hasManageEnrollmentPeriodPermission(
    currentUser.role,
    state.settings.permissionsMatrix
  );
  const canManageReconfirmationPeriod = hasManageReconfirmationPeriodPermission(
    currentUser.role,
    state.settings.permissionsMatrix
  );
  const canManageAnyEnrollmentOrReconf = canManageEnrollmentPeriod || canManageReconfirmationPeriod;
  const canDeleteMemberUploads = hasDeleteMemberUploadsPermission(
    currentUser.role,
    state.settings.permissionsMatrix
  );
  const canExportEnrollmentReconfLists = hasExportEnrollmentReconfListsPermission(
    currentUser.role,
    state.settings.permissionsMatrix
  );
  const canDirectDeleteMember = can('members', 'DELETE') || can('members', 'ADMIN');
  const canExecuteApprovedDelete = canExecuteMemberDeletion(
    currentUser.role,
    state.settings.permissionsMatrix,
    true
  );

  // Visualização e Navegação
  const [activeView, setActiveView] = useState<
    'members' | 'enrollments' | 'authorizations' | 'updates' | 'secretary_vice' | 'enrollment_certificates'
  >('members');

  useEffect(() => {
    if (!canViewSecretaryViceTab && activeView === 'secretary_vice') {
      setActiveView('members');
    }
    if (!canViewEnrollmentCertificatesTab && activeView === 'enrollment_certificates') {
      setActiveView('members');
    }
  }, [canViewSecretaryViceTab, canViewEnrollmentCertificatesTab, activeView]);

  useEffect(() => {
    if (!requestedTab?.tab) return;
    const t = requestedTab.tab;
    if (t === 'members' || t === 'updates') {
      setActiveView(t);
    } else if ((t === 'enrollments' || t === 'authorizations') && !isViceSecretary) {
      setActiveView(t);
    } else if (t === 'secretary_vice' && canViewSecretaryViceTab) {
      setActiveView('secretary_vice');
    } else if (t === 'enrollment_certificates' && canViewEnrollmentCertificatesTab) {
      setActiveView('enrollment_certificates');
    }
  }, [requestedTab, isViceSecretary, canViewSecretaryViceTab, canViewEnrollmentCertificatesTab]);

  const [certTypeFilter, setCertTypeFilter] = useState<'todos' | 'inscricao' | 'reconfirmacao'>('todos');
  const [certSearchQuery, setCertSearchQuery] = useState('');
  const [viewingCertificate, setViewingCertificate] = useState<EnrollmentCompletionCertificate | null>(null);

  const [viceAuthFilter, setViceAuthFilter] = useState<'pendente' | 'autorizado' | 'rejeitado' | 'todos'>('pendente');
  const [viceDecisionModal, setViceDecisionModal] = useState<{
    auth: ViceSecretaryAuthorizationRequest;
    authorize: boolean;
  } | null>(null);
  const [viceDecisionReason, setViceDecisionReason] = useState('');
  const [enrollmentFilter, setEnrollmentFilter] = useState<
    'todos' | 'pendente' | 'em_analise' | 'aguardando_tesouraria' | 'aguardando_diretor' | 'rejeitado'
  >('todos');
  const [authFilter, setAuthFilter] = useState<'todos' | 'pendente' | 'aprovado' | 'rejeitado' | 'executado'>('todos');
  const [updatesFilter, setUpdatesFilter] = useState<'todos' | 'pendente' | 'em_analise' | 'concluidos' | 'rejeitado'>('todos');
  const [updatesSearch, setUpdatesSearch] = useState('');
  const [requestDecisionModal, setRequestDecisionModal] = useState<{
    request: MemberPortalRequest;
    action: 'aprovado' | 'concluido' | 'rejeitado';
    applyChanges: boolean;
    markDocumentationRegularized: boolean;
  } | null>(null);
  const [requestDecisionNotes, setRequestDecisionNotes] = useState('');
  const [requestDecisionError, setRequestDecisionError] = useState<string | null>(null);
  const [viewingUpdateAttachment, setViewingUpdateAttachment] = useState<{
    title: string;
    fileName: string;
    base64: string;
  } | null>(null);
  const [updatesFeedback, setUpdatesFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Filtros e Pesquisa
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('todas');
  const [statusFilter, setStatusFilter] = useState<string>('ativo');
  const [documentationFilter, setDocumentationFilter] = useState<'todas' | MemberDocumentationStatus>('todas');
  const [onlyExpiredBIFilter, setOnlyExpiredBIFilter] = useState(false);
  const [onlyExpiringBIFilter, setOnlyExpiringBIFilter] = useState(false);

  // Seleção Múltipla e Ações/Impressão em Lote
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [batchPrintState, setBatchPrintState] = useState<{
    members: Member[];
    defaultMode: 'cards' | 'sheets';
  } | null>(null);
  const [batchActionModal, setBatchActionModal] = useState<
    'unit' | 'category' | 'documentation' | null
  >(null);
  const [batchUnitValue, setBatchUnitValue] = useState<string>('');
  const [batchCategoryValue, setBatchCategoryValue] = useState<MemberCategory>('embaixador');
  const [batchDocStatus, setBatchDocStatus] = useState<MemberDocumentationStatus>('regularizado');
  const [batchDocNote, setBatchDocNote] = useState<string>('');

  // Modais de Operação e Listas Rápidas
  const [isPendingReconfModalOpen, setIsPendingReconfModalOpen] = useState(false);
  const [pendingReconfSearch, setPendingReconfSearch] = useState('');
  const [isWeeklyBirthdaysModalOpen, setIsWeeklyBirthdaysModalOpen] = useState(false);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [isUnitsModalOpen, setIsUnitsModalOpen] = useState(false);
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [expandedUnitId, setExpandedUnitId] = useState<string | null>(null);
  const [memberToInsertId, setMemberToInsertId] = useState<string>('');
  const [unitFeedback, setUnitFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [unitForm, setUnitForm] = useState({
    name: '',
    leaderUserId: '',
  });
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [cardMember, setCardMember] = useState<Member | null>(null);
  const [printedDossierDoc, setPrintedDossierDoc] = useState<OfficialDocument | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [archiveReason, setArchiveReason] = useState('');
  const [memberToDelete, setMemberToDelete] = useState<Member | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [rejectingReq, setRejectingReq] = useState<DeletionRequest | null>(null);
  const [rejectJustification, setRejectJustification] = useState('');
  const [isBatchRenewalOpen, setIsBatchRenewalOpen] = useState(false);
  const [documentationMember, setDocumentationMember] = useState<Member | null>(null);
  const [docStatusForm, setDocStatusForm] = useState<{
    status: MemberDocumentationStatus;
    missingDocumentsNote: string;
  }>({
    status: 'regularizado',
    missingDocumentsNote: '',
  });
  const [viewingEnrollment, setViewingEnrollment] = useState<MemberEnrollmentRequest | null>(null);
  const [reviewMessageText, setReviewMessageText] = useState('');
  const [isDocRequestPanelOpen, setIsDocRequestPanelOpen] = useState(false);
  const [docRequestItems, setDocRequestItems] = useState<EnrollmentRequestedDocItem[]>(['bi', 'foto']);
  const [docRequestMode, setDocRequestMode] = useState<EnrollmentDocumentRequestMode>('ambos');
  const [docRequestNote, setDocRequestNote] = useState('');
  const [isCandidateEditPanelOpen, setIsCandidateEditPanelOpen] = useState(false);
  const [candidateEditScopes, setCandidateEditScopes] = useState<EnrollmentEditScope[]>(ALL_ENROLLMENT_EDIT_SCOPES);
  const [candidateEditNote, setCandidateEditNote] = useState('');
  const [inspectingReconfReview, setInspectingReconfReview] = useState<MemberReconfirmationReviewRequest | null>(null);
  const [rejectingReconfReview, setRejectingReconfReview] = useState<MemberReconfirmationReviewRequest | null>(null);
  const [rejectReconfReviewReason, setRejectReconfReviewReason] = useState('');
  const [reconfReviewFilter, setReconfReviewFilter] = useState<'pendente' | 'validado' | 'rejeitado' | 'todos'>('pendente');
  const [viewingDocument, setViewingDocument] = useState<ViewingDocumentPayload | null>(null);
  const [isProcessingEditDoc, setIsProcessingEditDoc] = useState<'bi' | 'photo' | null>(null);
  const [approvingEnrollment, setApprovingEnrollment] = useState<MemberEnrollmentRequest | null>(null);
  const [approveEnrollmentForm, setApproveEnrollmentForm] = useState({
    manualNumber: '',
    category: 'aspirante' as MemberCategory,
    unitOrTeam: '',
    reason: '',
    documentationStatus: 'regularizado' as MemberDocumentationStatus,
    missingDocumentsNote: '',
  });
  const [rejectingEnrollment, setRejectingEnrollment] = useState<MemberEnrollmentRequest | null>(null);
  const [rejectEnrollmentReason, setRejectEnrollmentReason] = useState('');
  const [reopeningEnrollment, setReopeningEnrollment] = useState<MemberEnrollmentRequest | null>(null);
  const [reopenEnrollmentReason, setReopenEnrollmentReason] = useState('');
  const [directorDecisionModal, setDirectorDecisionModal] = useState<{
    request: MemberEnrollmentRequest;
    decision: 'aprovar' | 'recusar';
  } | null>(null);
  const [directorDecisionNote, setDirectorDecisionNote] = useState('');
  const [reconfFeeDecisionModal, setReconfFeeDecisionModal] = useState<{
    member: Member;
    decision: 'solicitar_reenvio' | 'atenuar_isento';
  } | null>(null);
  const [reconfFeeDecisionNote, setReconfFeeDecisionNote] = useState('');
  const [selectedEnrollmentIds, setSelectedEnrollmentIds] = useState<string[]>([]);
  const [batchApproveModalOpen, setBatchApproveModalOpen] = useState(false);
  const [batchApproveUnit, setBatchApproveUnit] = useState<string>('');
  const [batchApproveDocMode, setBatchApproveDocMode] = useState<'auto' | 'regularizado' | 'falta_documento'>('auto');
  const [batchApproveMissingNote, setBatchApproveMissingNote] = useState('');
  const [batchApproveReason, setBatchApproveReason] = useState('');
  const [batchDocModalOpen, setBatchDocModalOpen] = useState(false);
  const [batchDocItems, setBatchDocItems] = useState<EnrollmentRequestedDocItem[]>(['bi', 'foto']);
  const [batchDocMode, setBatchDocMode] = useState<EnrollmentDocumentRequestMode>('ambos');
  const [batchDocNoteEnrollment, setBatchDocNoteEnrollment] = useState('');
  const [batchRejectModalOpen, setBatchRejectModalOpen] = useState(false);
  const [batchRejectReason, setBatchRejectReason] = useState('');
  const [isEnrollmentScheduleModalOpen, setIsEnrollmentScheduleModalOpen] = useState(false);
  const [enrollmentScheduleForm, setEnrollmentScheduleForm] = useState({
    openDate: '',
    openTime: '',
    closeDate: '',
    closeTime: '',
    enableEnrollments: true,
    enableReconfirmation: false,
    enrollmentFeeEnabled: false,
    enrollmentFeeRequired: false,
    enrollmentFeeDefinitionId: '',
    enrollmentFeeTitle: 'Taxa de Inscrição',
    enrollmentFeeAmountInKz: '',
    enrollmentFeeAccountId: '',
    enrollmentFeeAccountName: '',
    enrollmentFeeAccountNumber: '',
    enrollmentFeeInstructions: '',
    allowRejectedResubmissionAfterClose: true,
  });
  const [enrollmentScheduleError, setEnrollmentScheduleError] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    certificate?: EnrollmentCompletionCertificate;
  } | null>(null);
  const feedbackTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    const timer = setInterval(() => setNowTick(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);

  const enrollmentAvailability = useMemo(
    () => evaluateEnrollmentAvailability(state.settings.enrollmentConfig, nowTick),
    [state.settings.enrollmentConfig, nowTick]
  );

  const liveViewingEnrollment = useMemo(() => {
    if (!viewingEnrollment) return null;
    return (
      state.enrollmentRequests?.find((r) => r.id === viewingEnrollment.id) ||
      viewingEnrollment
    );
  }, [viewingEnrollment, state.enrollmentRequests]);

  const pendingReconfirmationMembers = useMemo(
    () => getPendingReconfirmationMembers(state.members, state.settings.enrollmentConfig),
    [state.members, state.settings.enrollmentConfig]
  );

  const filteredPendingReconfMembers = useMemo(() => {
    const q = pendingReconfSearch.trim().toLowerCase();
    if (!q) return pendingReconfirmationMembers;
    return pendingReconfirmationMembers.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        m.manualNumber.toLowerCase().includes(q) ||
        m.identityCardNumber.toLowerCase().includes(q) ||
        (m.unitOrTeam || '').toLowerCase().includes(q)
    );
  }, [pendingReconfirmationMembers, pendingReconfSearch]);

  const weeklyBirthdays = useMemo(
    () => getWeeklyBirthdayMembers(state.members, nowTick),
    [state.members, nowTick]
  );

  const weekWindow = useMemo(() => getCurrentWeekWindow(nowTick), [nowTick]);

  const expiredBiMembers = useMemo(
    () => getExpiredIdentityCardMembers(state.members, nowTick),
    [state.members, nowTick]
  );

  const expiringBiMembers = useMemo(
    () => getExpiringIdentityCardMembers(state.members, nowTick, 30),
    [state.members, nowTick]
  );

  const reconfirmationStats = useMemo(() => {
    const cfg = state.settings.enrollmentConfig;
    const eligible = (state.members || []).filter(
      (m) => m.status === 'ativo' || m.status === 'inativo'
    );
    const periodId = cfg?.periodId;
    const reconfirmed = periodId
      ? eligible.filter((m) => m.lastReconfirmedPeriodId === periodId).length
      : 0;
    const newlyEnrolled = periodId
      ? eligible.filter((m) => m.enrolledPeriodId === periodId && m.lastReconfirmedPeriodId !== periodId).length
      : 0;
    const pending = periodId ? pendingReconfirmationMembers.length : eligible.length;
    return { total: eligible.length, reconfirmed, newlyEnrolled, pending };
  }, [state.members, state.settings.enrollmentConfig, pendingReconfirmationMembers]);

  const enrolledExportCount = useMemo(
    () => getEnrolledMembersForExport(state.enrollmentRequests || []).length,
    [state.enrollmentRequests]
  );

  const reconfirmedExportCount = useMemo(
    () => getReconfirmedMembersForExport(state.members || [], state.settings.enrollmentConfig).length,
    [state.members, state.settings.enrollmentConfig]
  );

  const nonReconfirmedExportCount = useMemo(
    () => getNonReconfirmedMembersForExport(state.members || [], state.settings.enrollmentConfig).length,
    [state.members, state.settings.enrollmentConfig]
  );

  const handleOpenEnrollmentScheduleModal = (preset: 'default' | 'reconfirmation_only' = 'default') => {
    const existing = state.settings.enrollmentConfig;
    const now = new Date();
    const defaultEnableEnrollments =
      preset === 'reconfirmation_only'
        ? false
        : !canManageEnrollmentPeriod
        ? false
        : existing?.isOpen
        ? existing.enableEnrollments !== false
        : true;
    const defaultEnableReconfirmation =
      preset === 'reconfirmation_only'
        ? true
        : !canManageReconfirmationPeriod
        ? false
        : Boolean(existing?.enableReconfirmation) || !canManageEnrollmentPeriod;

    const resolvedInitialAccount = resolveFeeTargetAccountDetail({
      feeDefinitionId: existing?.enrollmentFeeDefinitionId,
      fees: state.fees,
      accounts: state.accounts,
      settings: state.settings,
      fallbackAccountId: existing?.enrollmentFeeAccountId,
    }).account || resolveDefaultInflowAccount(state.accounts, state.settings);

    setEnrollmentScheduleForm({
      openDate: existing?.isOpen && existing.openDate ? existing.openDate : getLocalTodayDateString(now),
      openTime: existing?.isOpen && existing.openTime ? existing.openTime : getLocalCurrentTimeString(now),
      closeDate: existing?.isOpen && existing.closeDate ? existing.closeDate : '',
      closeTime: existing?.isOpen && existing.closeTime ? existing.closeTime : '',
      enableEnrollments: defaultEnableEnrollments,
      enableReconfirmation: defaultEnableReconfirmation,
      enrollmentFeeEnabled: Boolean(existing?.enrollmentFeeEnabled),
      enrollmentFeeRequired: Boolean(existing?.enrollmentFeeRequired),
      enrollmentFeeDefinitionId: existing?.enrollmentFeeDefinitionId || '',
      enrollmentFeeTitle: existing?.enrollmentFeeTitle || 'Taxa de Inscrição',
      enrollmentFeeAmountInKz:
        existing?.enrollmentFeeAmountInCents && existing.enrollmentFeeAmountInCents > 0
          ? String(existing.enrollmentFeeAmountInCents / 100)
          : '',
      enrollmentFeeAccountId: existing?.enrollmentFeeAccountId || resolvedInitialAccount?.id || '',
      enrollmentFeeAccountName: existing?.enrollmentFeeAccountName || resolvedInitialAccount?.name || '',
      enrollmentFeeAccountNumber: existing?.enrollmentFeeAccountNumber || resolvedInitialAccount?.accountNumber || '',
      enrollmentFeeInstructions: existing?.enrollmentFeeInstructions || '',
      allowRejectedResubmissionAfterClose: existing?.allowRejectedResubmissionAfterClose !== false,
    });
    setEnrollmentScheduleError(null);
    setIsEnrollmentScheduleModalOpen(true);
  };

  const handleReopenEnrollmentsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setEnrollmentScheduleError(null);
    const feeCents = enrollmentScheduleForm.enrollmentFeeEnabled
      ? parseKzToCents(enrollmentScheduleForm.enrollmentFeeAmountInKz)
      : 0;
    const res = reopenEnrollments({
      openDate: enrollmentScheduleForm.openDate,
      openTime: enrollmentScheduleForm.openTime,
      closeDate: enrollmentScheduleForm.closeDate,
      closeTime: enrollmentScheduleForm.closeTime,
      enableEnrollments: enrollmentScheduleForm.enableEnrollments,
      enableReconfirmation: enrollmentScheduleForm.enableReconfirmation,
      enrollmentFeeEnabled: enrollmentScheduleForm.enrollmentFeeEnabled,
      enrollmentFeeRequired: enrollmentScheduleForm.enrollmentFeeRequired,
      enrollmentFeeDefinitionId: enrollmentScheduleForm.enrollmentFeeDefinitionId || undefined,
      enrollmentFeeTitle: enrollmentScheduleForm.enrollmentFeeTitle.trim() || 'Taxa de Inscrição',
      enrollmentFeeAmountInCents: feeCents,
      enrollmentFeeAccountId: enrollmentScheduleForm.enrollmentFeeAccountId || undefined,
      enrollmentFeeAccountName: enrollmentScheduleForm.enrollmentFeeAccountName.trim() || undefined,
      enrollmentFeeAccountNumber: enrollmentScheduleForm.enrollmentFeeAccountNumber.trim() || undefined,
      enrollmentFeeInstructions: enrollmentScheduleForm.enrollmentFeeInstructions.trim() || undefined,
      allowRejectedResubmissionAfterClose: enrollmentScheduleForm.allowRejectedResubmissionAfterClose,
    });
    if (!res.success) {
      setEnrollmentScheduleError(res.error || 'Não foi possível abrir o período selecionado.');
      return;
    }
    setNowTick(new Date());
    setIsEnrollmentScheduleModalOpen(false);
    const updatedAvail = evaluateEnrollmentAvailability(res.config, new Date());
    const reconfNote = res.config?.enableReconfirmation
      ? res.config?.enableEnrollments === false
        ? ' Apenas a Reconfirmação de dados foi aberta (Inscrições permanecem fechadas).'
        : ' Reconfirmação de dados e documentos ativada para membros registados.'
      : '';
    showFeedback(
      'success',
      updatedAvail.status === 'agendadas'
        ? `Abertura agendada: ${updatedAvail.reasonLabel}${reconfNote}`
        : `Período aberto com sucesso! ${updatedAvail.closeLabel ? `Encerramento estipulado para ${updatedAvail.closeLabel}.` : ''}${reconfNote}`
    );
  };

  const handleCloseEnrollmentsNow = (scope: 'all' | 'enrollments' | 'reconfirmation' = 'all') => {
    const res = closeEnrollmentsImmediately(scope);
    if (!res.success) {
      showFeedback('error', res.error || 'Sem permissão para encerrar este período.');
      return;
    }
    setNowTick(new Date());
    setIsEnrollmentScheduleModalOpen(false);
    const summaryText = res.summary
      ? ` Atualização automática: ${res.summary.keptActiveCount + res.summary.activatedCount} membro(s) ativo(s) e ${res.summary.archivedCount} membro(s) arquivado(s) por falta de reconfirmação.`
      : '';
    const actionLabel =
      scope === 'reconfirmation'
        ? 'Reconfirmações encerradas imediatamente.'
        : scope === 'enrollments'
        ? 'Inscrições encerradas imediatamente.'
        : 'Período encerrado imediatamente.';
    showFeedback('success', `${actionLabel}${summaryText}`);
  };

  const showFeedback = (
    type: 'success' | 'error',
    message: string,
    certificate?: EnrollmentCompletionCertificate
  ) => {
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    setActionFeedback({ type, message, certificate });
    if (!certificate) {
      feedbackTimerRef.current = setTimeout(() => setActionFeedback(null), 5000);
    }
  };

  const handleDownloadEnrollmentReconfList = (listType: EnrollmentReconfirmationExportType) => {
    const res = exportEnrollmentReconfirmationList(listType);
    if (!res.success || !res.pdfBytes || !res.filename) {
      showFeedback('error', res.error || 'Sem permissão para baixar esta lista em PDF.');
      return;
    }
    if ((res.rowsCount || 0) === 0) {
      showFeedback('error', `A ${res.listLabel || 'lista selecionada'} não possui registos no momento.`);
      return;
    }
    triggerPdfDownload(res.pdfBytes, res.filename);
    showFeedback('success', `${res.listLabel} descarregada em PDF (${res.rowsCount} registo(s)).`);
  };

  // Estados de Edição de Membro
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [editFormData, setEditFormData] = useState({
    manualNumber: '',
    fullName: '',
    birthDate: '',
    gender: 'M' as 'M' | 'F',
    identityCardNumber: '',
    identityCardExpiryDate: '',
    phone: '',
    email: '',
    address: '',
    category: 'embaixador' as MemberCategory,
    unitOrTeam: '',
    guardianName: '',
    guardianPhone: '',
    emergencyName: '',
    emergencyRelationship: '',
    emergencyPhone: '',
    bloodType: 'O+',
    allergiesOrMedicalNotes: '',
    investitureDate: '',
    professionalCourse: '',
    biDocumentFileName: '',
    biDocumentBase64: '',
    photoDocumentFileName: '',
    photoDocumentBase64: '',
  });
  const [editError, setEditError] = useState<string | null>(null);

  const handleOpenEdit = (m: Member) => {
    setEditingMember(m);
    setEditFormData({
      manualNumber: m.manualNumber,
      fullName: m.fullName,
      birthDate: m.birthDate,
      gender: m.gender || 'M',
      identityCardNumber: m.identityCardNumber,
      identityCardExpiryDate: m.identityCardExpiryDate || '',
      phone: m.phone,
      email: m.email || '',
      address: m.address || '',
      category: m.category,
      unitOrTeam: m.unitOrTeam || '',
      guardianName: m.guardianName || '',
      guardianPhone: m.guardianPhone || '',
      emergencyName: m.emergencyContact?.name || '',
      emergencyRelationship: m.emergencyContact?.relationship || '',
      emergencyPhone: m.emergencyContact?.phone || '',
      bloodType: m.bloodType || '',
      allergiesOrMedicalNotes: m.allergiesOrMedicalNotes || '',
      investitureDate: m.investitureDate || '',
      professionalCourse: m.professionalCourse || '',
      biDocumentFileName: m.biDocumentFileName || '',
      biDocumentBase64: m.biDocumentBase64 || '',
      photoDocumentFileName: m.photoDocumentFileName || '',
      photoDocumentBase64: m.photoDocumentBase64 || '',
    });
    setEditError(null);
  };

  const handleEditAttachmentUpload = async (
    slot: 'bi' | 'photo',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditError(null);
    setIsProcessingEditDoc(slot);
    try {
      const processed = await processProofFile(file);
      if (slot === 'bi') {
        setEditFormData((prev) => ({
          ...prev,
          biDocumentFileName: processed.fileName,
          biDocumentBase64: processed.base64,
        }));
      } else {
        setEditFormData((prev) => ({
          ...prev,
          photoDocumentFileName: processed.fileName,
          photoDocumentBase64: processed.base64,
        }));
      }
    } catch (err: any) {
      setEditError(err?.message || 'Erro ao processar o documento selecionado.');
    } finally {
      setIsProcessingEditDoc(null);
      e.target.value = '';
    }
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setEditError(null);

    if (!editFormData.manualNumber.trim()) {
      setEditError('O Número de Membro manual é obrigatório.');
      return;
    }
    if (!editFormData.fullName.trim()) {
      setEditError('O Nome Completo é obrigatório.');
      return;
    }

    const updates: Partial<Member> = {
      manualNumber: editFormData.manualNumber.trim(),
      fullName: editFormData.fullName.trim(),
      birthDate: editFormData.birthDate,
      gender: editFormData.gender,
      identityCardNumber: editFormData.identityCardNumber.trim(),
      identityCardExpiryDate: editFormData.identityCardExpiryDate.trim() || undefined,
      phone: editFormData.phone.trim(),
      email: editFormData.email.trim() || undefined,
      address: editFormData.address.trim(),
      category: editFormData.category,
      unitOrTeam: editFormData.unitOrTeam.trim() || undefined,
      guardianName: editFormData.guardianName.trim() || undefined,
      guardianPhone: editFormData.guardianPhone.trim() || undefined,
      bloodType: editFormData.bloodType || undefined,
      allergiesOrMedicalNotes: editFormData.allergiesOrMedicalNotes.trim() || undefined,
      professionalCourse: editFormData.professionalCourse.trim() || undefined,
      investitureDate: (editFormData.category === 'embaixador' || editFormData.category === 'lider')
        ? (editFormData.investitureDate.trim() || undefined)
        : undefined,
      biDocumentFileName: editFormData.biDocumentFileName.trim() || undefined,
      biDocumentBase64: editFormData.biDocumentBase64.trim() || undefined,
      photoDocumentFileName: editFormData.photoDocumentFileName.trim() || undefined,
      photoDocumentBase64: editFormData.photoDocumentBase64.trim() || undefined,
      ...(editFormData.photoDocumentBase64.startsWith('data:image/') && !editingMember.photoUrl
        ? { photoUrl: editFormData.photoDocumentBase64 }
        : {}),
      emergencyContact: {
        name: editFormData.emergencyName.trim() || editingMember.emergencyContact?.name || 'Não especificado',
        relationship: editFormData.emergencyRelationship.trim() || editingMember.emergencyContact?.relationship || 'Familiar',
        phone: editFormData.emergencyPhone.trim() || editingMember.emergencyContact?.phone || editFormData.phone.trim(),
      },
    };

    const res = updateMember(editingMember.id, updates);
    if (res.success) {
      setEditingMember(null);
      showFeedback(
        'success',
        res.pendingAuthorization
          ? `Alteração na ficha de "${updates.fullName || editingMember.fullName}" submetida! Aguarda autorização obrigatória do Secretário para entrar em vigor.`
          : `Ficha de "${updates.fullName || editingMember.fullName}" atualizada com sucesso.`
      );
    } else {
      setEditError(res.error || 'Erro ao atualizar membro.');
    }
  };

  // Filtro de Membros
  const filteredMembers = useMemo(() => {
    return state.members.filter((m) => {
      const matchSearch =
        m.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.manualNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.identityCardNumber.toLowerCase().includes(searchQuery.toLowerCase());

      const matchCategory =
        categoryFilter === 'todas' || m.category === categoryFilter;

      const matchStatus =
        statusFilter === 'todas' || m.status === statusFilter;

      const docStatus = resolveMemberDocumentationStatus(m);
      const matchDoc =
        documentationFilter === 'todas' || docStatus === documentationFilter;

      const matchExpiredBI =
        !onlyExpiredBIFilter ||
        (m.status !== 'arquivado' &&
          m.status !== 'transferido' &&
          evaluateIdentityCardValidity(m.identityCardExpiryDate, nowTick).isExpired);

      const matchExpiringBI =
        !onlyExpiringBIFilter ||
        (m.status !== 'arquivado' &&
          m.status !== 'transferido' &&
          evaluateIdentityCardValidity(m.identityCardExpiryDate, nowTick).isExpiringSoon);

      return matchSearch && matchCategory && matchStatus && matchDoc && matchExpiredBI && matchExpiringBI;
    });
  }, [
    state.members,
    searchQuery,
    categoryFilter,
    statusFilter,
    documentationFilter,
    onlyExpiredBIFilter,
    onlyExpiringBIFilter,
    nowTick,
  ]);

  const validSelectedMemberIds = useMemo(() => {
    const existingIds = new Set(state.members.map((m) => m.id));
    return selectedMemberIds.filter((id) => existingIds.has(id));
  }, [selectedMemberIds, state.members]);

  const selectedMembersList = useMemo(() => {
    const idSet = new Set(validSelectedMemberIds);
    return state.members.filter((m) => idSet.has(m.id));
  }, [validSelectedMemberIds, state.members]);

  const allFilteredSelected =
    filteredMembers.length > 0 &&
    filteredMembers.every((m) => validSelectedMemberIds.includes(m.id));

  const toggleSelectMember = (memberId: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const toggleSelectAllFiltered = () => {
    const filteredIds = filteredMembers.map((m) => m.id);
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredIds);
      setSelectedMemberIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedMemberIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const pendingAuthCount = useMemo(() => {
    return (state.deletionRequests || []).filter((r) => r.status === 'pendente').length;
  }, [state.deletionRequests]);

  const pendingViceSecretaryCount = useMemo(() => {
    const pendingOps = (state.viceSecretaryAuthorizations || []).filter(
      (a) => a.status === 'pendente'
    ).length;
    const pendingMinuteReqs = (state.activities || []).filter(
      (act) =>
        normalizeActivityType(act.type) === 'reuniao_comissao' &&
        Boolean(act.viceMinutePermissionRequestedAt) &&
        !act.viceMinutePermissionGranted
    ).length;
    return pendingOps + pendingMinuteReqs;
  }, [state.viceSecretaryAuthorizations, state.activities]);

  const filteredAuthRequests = useMemo(() => {
    const list = state.deletionRequests || [];
    if (authFilter === 'todos') return list;
    return list.filter((r) => r.status === authFilter);
  }, [state.deletionRequests, authFilter]);

  const pendingEnrollmentsCount = useMemo(() => {
    const reqCount = (state.enrollmentRequests || []).filter(
      (r) =>
        r.status === 'pendente' ||
        r.status === 'em_analise' ||
        r.status === 'aguardando_tesouraria' ||
        r.status === 'aguardando_diretor'
    ).length;
    const reconfRejectedFeeCount = (state.members || []).filter(
      (m) => m.reconfirmationFeeStatus === 'recusado_tesouraria'
    ).length;
    return reqCount + reconfRejectedFeeCount;
  }, [state.enrollmentRequests, state.members]);

  const pendingMemberAccounts = useMemo(() => {
    return (state.users || []).filter((u) => isPendingMemberAccountConfirmation(u));
  }, [state.users]);

  const activeEnrollmentQueue = useMemo(() => {
    return (state.enrollmentRequests || []).filter((r) => r && r.status !== 'aprovado' && !r.memberDeletedAt);
  }, [state.enrollmentRequests]);

  const filteredEnrollments = useMemo(() => {
    if (enrollmentFilter === 'todos') return activeEnrollmentQueue;
    return activeEnrollmentQueue.filter((r) => r.status === enrollmentFilter);
  }, [activeEnrollmentQueue, enrollmentFilter]);

  const unitOccupancyStats = useMemo(() => {
    const units = state.settings.units || [];
    const activeMembers = (state.members || []).filter((m) => m && m.status === 'ativo');
    const items = units.map((u) => {
      const unitMembers = activeMembers.filter(
        (m) => (m.unitOrTeam || '').trim().toLowerCase() === u.name.trim().toLowerCase()
      );
      return {
        id: u.id,
        name: u.name,
        total: unitMembers.length,
        male: unitMembers.filter((m) => m.gender === 'M').length,
        female: unitMembers.filter((m) => m.gender === 'F').length,
        aspirantes: unitMembers.filter((m) => m.category === 'aspirante').length,
        embaixadores: unitMembers.filter((m) => m.category === 'embaixador').length,
        lideres: unitMembers.filter((m) => m.category === 'lider').length,
      };
    });
    const minCount = items.length > 0 ? Math.min(...items.map((i) => i.total)) : 0;
    const lowestUnit = items.find((i) => i.total === minCount);
    return {
      items,
      minCount,
      lowestUnitName: lowestUnit?.name || '',
      byName: new Map(items.map((i) => [i.name, i])),
    };
  }, [state.settings.units, state.members]);

  const enrollmentProofMap = useMemo(() => {
    const proofs = state.paymentProofs || [];
    const map = new Map<string, PaymentProofReport>();
    activeEnrollmentQueue.forEach((req) => {
      const match =
        (req.enrollmentFeeReported?.linkedProofId
          ? proofs.find((p) => p.id === req.enrollmentFeeReported?.linkedProofId)
          : undefined) ||
        proofs.find(
          (p) =>
            p.memberId === req.protocolNumber ||
            p.memberId === `INS-${req.protocolNumber}` ||
            p.enrollmentProtocol === req.protocolNumber
        );
      if (match) {
        map.set(req.id, match);
      }
    });
    return map;
  }, [activeEnrollmentQueue, state.paymentProofs]);

  const enrollmentDuplicateMap = useMemo(() => {
    const map = new Map<string, EnrollmentDuplicateInspectionResult>();
    const allReqs = state.enrollmentRequests || [];
    activeEnrollmentQueue.forEach((req) => {
      map.set(req.id, detectEnrollmentDuplicatesAndReentry(req, state.members, allReqs));
    });
    return map;
  }, [activeEnrollmentQueue, state.members, state.enrollmentRequests]);

  const validSelectedEnrollmentIds = useMemo(() => {
    const existingIds = new Set(activeEnrollmentQueue.map((r) => r.id));
    return selectedEnrollmentIds.filter((id) => existingIds.has(id));
  }, [selectedEnrollmentIds, activeEnrollmentQueue]);

  const selectedEnrollmentsList = useMemo(() => {
    const idSet = new Set(validSelectedEnrollmentIds);
    return activeEnrollmentQueue.filter((r) => idSet.has(r.id));
  }, [validSelectedEnrollmentIds, activeEnrollmentQueue]);

  const allFilteredEnrollmentsSelected =
    filteredEnrollments.length > 0 &&
    filteredEnrollments.every((r) => validSelectedEnrollmentIds.includes(r.id));

  const toggleSelectEnrollment = (requestId: string) => {
    setSelectedEnrollmentIds((prev) =>
      prev.includes(requestId) ? prev.filter((id) => id !== requestId) : [...prev, requestId]
    );
  };

  const toggleSelectAllEnrollments = () => {
    const filteredIds = filteredEnrollments.map((r) => r.id);
    if (allFilteredEnrollmentsSelected) {
      const filteredSet = new Set(filteredIds);
      setSelectedEnrollmentIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedEnrollmentIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const sortedReconfReviewRequests = useMemo(() => {
    return [...(state.reconfirmationRequests || [])].sort((a, b) =>
      (b.submittedAt || '').localeCompare(a.submittedAt || '')
    );
  }, [state.reconfirmationRequests]);

  const pendingReconfReviewCount = useMemo(() => {
    return sortedReconfReviewRequests.filter((r) => r.status === 'pendente').length;
  }, [sortedReconfReviewRequests]);

  const filteredReconfReviewRequests = useMemo(() => {
    if (reconfReviewFilter === 'todos') return sortedReconfReviewRequests;
    return sortedReconfReviewRequests.filter((r) => r.status === reconfReviewFilter);
  }, [sortedReconfReviewRequests, reconfReviewFilter]);

  // Submissão do Registo pela Secretaria (Mesmo formulário oficial da inscrição)
  const handleSecretaryRegisterSubmit = (formData: MemberRegistrationFormData) => {
    const fieldCheck = validateRegistrationFields(formData, 'secretary');
    if (!fieldCheck.valid) {
      return {
        success: false,
        error: fieldCheck.error || 'Preencha todos os campos obrigatórios.',
      };
    }

    if (!isMemberNumberUnique(formData.manualNumber, state.members)) {
      return {
        success: false,
        error: `O número de membro "${formData.manualNumber}" já existe no cadastro.`,
      };
    }

    const biDup = findDuplicateEnrollmentByBI(
      formData.identityCardNumber,
      state.members,
      state.enrollmentRequests || []
    );
    if (biDup.duplicate) {
      return {
        success: false,
        error: biDup.error,
      };
    }

    const duplicate = findPotentialDuplicateMember(
      formData.identityCardNumber,
      formData.fullName,
      formData.birthDate,
      state.members
    );
    if (duplicate) {
      return {
        success: false,
        error: `Detetado potencial duplicado: Já existe o membro "${duplicate.fullName}" com o mesmo B.I. ou data de nascimento.`,
      };
    }

    const result = addMember({
      manualNumber: formData.manualNumber.trim(),
      fullName: formData.fullName.trim(),
      birthDate: formData.birthDate,
      gender: formData.gender,
      identityCardNumber: normalizeIdentityCardNumber(formData.identityCardNumber),
      identityCardExpiryDate: formData.identityCardExpiryDate.trim() || undefined,
      phone: formData.phone.trim(),
      email: formData.email.trim(),
      address: formData.address.trim(),
      category: formData.category,
      unitOrTeam: formData.unitOrTeam.trim(),
      guardianName: formData.guardianName.trim(),
      guardianPhone: formData.guardianPhone.trim(),
      guardianValidated: Boolean(formData.guardianName.trim()),
      emergencyContact: {
        name: formData.emergencyName?.trim() || formData.guardianName.trim() || formData.fullName.trim(),
        relationship: formData.emergencyRelationship?.trim() || (formData.guardianName.trim() ? 'Encarregado de Educação' : 'Familiar'),
        phone: formData.emergencyPhone?.trim() || formData.guardianPhone.trim() || formData.phone.trim(),
        phoneVerified: false,
      },
      bloodType: formData.bloodType.trim() || undefined,
      allergiesOrMedicalNotes: formData.allergiesOrMedicalNotes.trim(),
      professionalCourse: formData.professionalCourse.trim() || undefined,
      investitureDate: (formData.category === 'embaixador' || formData.category === 'lider')
        ? formData.investitureDate.trim()
        : undefined,
      joinedDate: formData.category === 'aspirante' ? getTodayISODate() : formData.joinedDate,
      annualRenewalYear: state.settings.currentYear,
      status: 'ativo',
      acceptedCommitment: Boolean(formData.acceptedCommitment),
      commitmentType: resolveMemberCommitmentType(formData.birthDate, formData.commitmentType),
      commitmentAcceptedAt: formData.acceptedCommitment ? getNowISOString() : undefined,
      biDocumentFileName: (formData.biDocumentFileName || '').trim() || undefined,
      biDocumentBase64: (formData.biDocumentBase64 || '').trim() || undefined,
      photoDocumentFileName: (formData.photoDocumentFileName || '').trim() || undefined,
      photoDocumentBase64: (formData.photoDocumentBase64 || '').trim() || undefined,
      photoUrl: formData.photoDocumentBase64?.startsWith('data:image/')
        ? formData.photoDocumentBase64
        : undefined,
    });

    if (result.success) {
      setIsRegisterOpen(false);
      showFeedback(
        'success',
        result.pendingAuthorization
          ? `Registo de "${formData.fullName.trim()}" submetido e enviado para autorização obrigatória do Secretário.`
          : `Membro "${formData.fullName.trim()}" registado oficialmente no cadastro.`
      );
    }

    return result;
  };

  const initEnrollmentReviewControls = (target: MemberEnrollmentRequest) => {
    setReviewMessageText(target.reviewMessage || '');
    setIsDocRequestPanelOpen(Boolean(target.documentRequestStatus));
    setDocRequestItems(
      target.requestedDocuments && target.requestedDocuments.length > 0
        ? target.requestedDocuments
        : ['bi', 'foto']
    );
    setDocRequestMode(target.documentRequestMode || 'ambos');
    setDocRequestNote(target.documentRequestNote || '');
    setIsCandidateEditPanelOpen(Boolean(target.allowCandidateEdit));
    setCandidateEditScopes(
      target.candidateEditAllowedScopes && target.candidateEditAllowedScopes.length > 0
        ? target.candidateEditAllowedScopes
        : ALL_ENROLLMENT_EDIT_SCOPES
    );
    setCandidateEditNote(target.candidateEditNote || '');
  };

  const handleInspectEnrollment = (req: MemberEnrollmentRequest) => {
    if (req.status === 'pendente' && canApproveEnrollments) {
      const res = markEnrollmentUnderReview(req.id);
      if (res.success && res.request) {
        setViewingEnrollment(res.request);
        initEnrollmentReviewControls(res.request);
        showFeedback('success', `Inscrição ${req.protocolNumber} colocada na fase "Em análise".`);
        return;
      }
    }
    setViewingEnrollment(req);
    initEnrollmentReviewControls(req);
  };

  const handleOpenDocumentationModal = (m: Member) => {
    const currentStatus = resolveMemberDocumentationStatus(m);
    setDocumentationMember(m);
    setDocStatusForm({
      status: currentStatus,
      missingDocumentsNote: m.missingDocumentsNote || '',
    });
  };

  const handleConfirmDocumentationUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!documentationMember) return;
    const res = updateMemberDocumentationStatus(
      documentationMember.id,
      docStatusForm.status,
      docStatusForm.missingDocumentsNote
    );
    if (res.success) {
      showFeedback(
        'success',
        res.pendingAuthorization
          ? `Definição de situação documental de "${documentationMember.fullName}" submetida para autorização obrigatória do Secretário.`
          : docStatusForm.status === 'regularizado'
          ? `Situação documental de "${documentationMember.fullName}" marcada como Regularizada.`
          : `Situação documental de "${documentationMember.fullName}" marcada como Falta de Documento.`
      );
      setDocumentationMember(null);
    } else {
      showFeedback('error', res.error || 'Erro ao atualizar situação documental.');
    }
  };

  const handleOpenApproveEnrollment = (req: MemberEnrollmentRequest) => {
    const hasPendingRequestedDocs = req.documentRequestStatus === 'solicitado';
    const hasCompletedRequestedDocs =
      req.documentRequestStatus === 'enviado_digital' || req.documentRequestStatus === 'entregue';
    const isMissingDocs =
      hasPendingRequestedDocs || (!hasCompletedRequestedDocs && req.documentDeliveryMethod === 'presencial');
    const defaultNote = hasPendingRequestedDocs
      ? (req.documentRequestNote || '').trim() ||
        `Entrega pendente: ${formatRequestedDocumentsSummary(req.requestedDocuments)}`
      : isMissingDocs
      ? 'Entrega presencial de documentos (B.I. e Fotografia) pendente na Secretaria'
      : '';

    setApprovingEnrollment(req);
    setApproveEnrollmentForm({
      manualNumber: req.manualNumber,
      category: req.category,
      unitOrTeam: req.unitOrTeam || '',
      reason: '',
      documentationStatus: isMissingDocs ? 'falta_documento' : 'regularizado',
      missingDocumentsNote: defaultNote,
    });
  };

  const handleConfirmApproveEnrollment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvingEnrollment) return;

    if (
      approveEnrollmentForm.documentationStatus === 'falta_documento' &&
      approveEnrollmentForm.missingDocumentsNote.trim().length < 3
    ) {
      showFeedback(
        'error',
        'Indique qual documento está em falta antes de confirmar a validação.'
      );
      return;
    }

    const res = approveEnrollmentRequest(approvingEnrollment.id, {
      manualNumber: approveEnrollmentForm.manualNumber,
      category: approveEnrollmentForm.category,
      unitOrTeam: approveEnrollmentForm.unitOrTeam,
      reason: approveEnrollmentForm.reason || 'Inscrição validada após análise',
      documentationStatus: approveEnrollmentForm.documentationStatus,
      missingDocumentsNote: approveEnrollmentForm.missingDocumentsNote,
    });

    if (res.success && res.pendingTreasury) {
      setApprovingEnrollment(null);
      setViewingEnrollment(null);
      showFeedback(
        'success',
        `Ficha de "${approvingEnrollment.fullName}" aprovada pela Secretaria! Como a taxa de inscrição é obrigatória, aguarda agora a validação do comprovativo pela Tesouraria.`
      );
    } else if (res.success && res.pendingDirector) {
      setApprovingEnrollment(null);
      setViewingEnrollment(null);
      showFeedback(
        'success',
        `Ficha de "${approvingEnrollment.fullName}" aprovada pela Secretaria, mas o comprovativo foi recusado pela Tesouraria. Encaminhada para decisão definitiva do Diretor.`
      );
    } else if (res.success && res.member) {
      setApprovingEnrollment(null);
      setViewingEnrollment(null);
      showFeedback(
        'success',
        `Inscrição validada para "${res.member.fullName}"! Ficha adicionada automaticamente em Fichas de Membros (${res.member.manualNumber}).`,
        res.certificate
      );
    } else {
      showFeedback('error', res.error || 'Erro ao validar solicitação de inscrição.');
    }
  };

  const handleConfirmRejectEnrollment = () => {
    if (!rejectingEnrollment) return;
    const res = rejectEnrollmentRequest(rejectingEnrollment.id, rejectEnrollmentReason);
    if (res.success) {
      showFeedback('success', `Solicitação de inscrição de "${rejectingEnrollment.fullName}" marcada como "Inscrição Recusada" com registo do motivo.`);
      setRejectingEnrollment(null);
      setRejectEnrollmentReason('');
      setViewingEnrollment(null);
    } else {
      showFeedback('error', res.error || 'Erro ao recusar solicitação de inscrição.');
    }
  };

  // 1. Solicitação Formal de Arquivamento à Direção (Req 2.1)
  const handleArchiveSubmitRequest = () => {
    if (!selectedMember) return;
    if (!archiveReason || archiveReason.trim().length < 5) {
      showFeedback('error', 'É obrigatório indicar o motivo fundamentado do arquivamento (mínimo 5 caracteres).');
      return;
    }
    const res = requestMemberOperation(selectedMember.id, 'arquivamento', archiveReason);
    if (res.success) {
      setIsArchiveOpen(false);
      setArchiveReason('');
      setSelectedMember(null);
      showFeedback('success', `Pedido de autorização para arquivamento registado com sucesso. Aguarda validação da Direção.`);
    } else {
      showFeedback('error', res.error || 'Erro ao submeter pedido de arquivamento.');
    }
  };

  // 2. Solicitação Formal de Eliminação Definitiva à Direção (Req 2.1)
  const handleDeleteSubmitRequest = () => {
    if (!memberToDelete) return;
    if (!deleteReason || deleteReason.trim().length < 5) {
      showFeedback('error', 'É obrigatório indicar o motivo fundamentado da eliminação (mínimo 5 caracteres).');
      return;
    }
    const res = requestMemberOperation(memberToDelete.id, 'eliminacao', deleteReason);
    if (res.success) {
      showFeedback('success', `Pedido de autorização para eliminação definitiva registado com sucesso. Nenhum registo será eliminado antes de aprovação formal.`);
      setMemberToDelete(null);
      setDeleteReason('');
    } else {
      showFeedback('error', res.error || 'Erro ao submeter pedido de eliminação.');
    }
  };

  // 2B. Eliminação Definitiva Direta (com eliminação automática da conta vinculada sem autorização prévia do administrador)
  const handleDirectDeleteMember = () => {
    if (!memberToDelete) return;
    if (!deleteReason || deleteReason.trim().length < 5) {
      showFeedback('error', 'É obrigatório indicar o motivo fundamentado da eliminação (mínimo 5 caracteres).');
      return;
    }
    const linkedAccounts = findLinkedUserAccountsForMember(state.users, memberToDelete);
    const res = deleteMember(memberToDelete.id, true, deleteReason);
    if (res.success) {
      showFeedback(
        'success',
        linkedAccounts.length > 0
          ? `Membro "${memberToDelete.fullName}" e ${linkedAccounts.length} conta(s) de acesso vinculada(s) eliminados definitivamente com sucesso.`
          : `Membro "${memberToDelete.fullName}" eliminado definitivamente com sucesso.`
      );
      setMemberToDelete(null);
      setDeleteReason('');
    } else {
      showFeedback('error', res.error || 'Erro ao eliminar membro.');
    }
  };

  // 3. Decisão da Direção: Aprovação (Req 2.2)
  const handleApproveRequest = (reqId: string) => {
    const res = decideMemberOperationRequest(reqId, 'aprovado', 'Autorizado pela Direção');
    if (res.success) {
      showFeedback('success', 'Pedido aprovado pela Direção com sucesso. Está pronto para execução.');
    } else {
      showFeedback('error', res.error || 'Erro ao aprovar pedido.');
    }
  };

  // 4. Decisão da Direção: Rejeição com Motivo (Req 2.2)
  const handleRejectConfirm = () => {
    if (!rejectingReq) return;
    if (!rejectJustification || rejectJustification.trim().length < 3) {
      showFeedback('error', 'É obrigatório indicar uma justificação para rejeitar o pedido.');
      return;
    }
    const res = decideMemberOperationRequest(rejectingReq.id, 'rejeitado', rejectJustification);
    if (res.success) {
      setRejectingReq(null);
      setRejectJustification('');
      showFeedback('success', 'Pedido rejeitado formalmente com registo de justificação.');
    } else {
      showFeedback('error', res.error || 'Erro ao rejeitar pedido.');
    }
  };

  // 5. Execução após Aprovação Válida (Req 2.3)
  const handleExecuteRequest = (reqId: string) => {
    const req = (state.deletionRequests || []).find((r) => r.id === reqId);
    const res = executeApprovedMemberOperation(reqId);
    if (res.success) {
      if (req?.operationType === 'arquivamento') {
        showFeedback('success', `Arquivamento de "${req.targetMemberName}" executado com sucesso. Eventuais contas de login vinculadas foram desativadas automaticamente.`);
      } else if (req?.operationType === 'eliminacao') {
        showFeedback('success', `Eliminação definitiva de "${req.targetMemberName}" e contas de login vinculadas executada com sucesso.`);
      } else {
        showFeedback('success', 'Operação autorizada executada com sucesso.');
      }
    } else {
      showFeedback('error', res.error || 'Erro ao executar operação aprovada.');
    }
  };

  // Renovação Anual em Lote (Global)
  const handleBatchRenewalConfirm = () => {
    const currentYear = state.settings.currentYear;
    const eligibleIds = state.members
      .filter((m) => m.status === 'ativo' && m.annualRenewalYear < currentYear)
      .map((m) => m.id);
    const res = batchRenewMembersAnnual(eligibleIds, currentYear);
    setIsBatchRenewalOpen(false);
    if (res.success) {
      showFeedback(
        'success',
        `Processo concluído: ${res.updatedCount || 0} membro(s) renovado(s) para o ano ${currentYear}.`
      );
    } else {
      showFeedback('error', res.error || 'Erro ao executar renovação em lote.');
    }
  };

  // Handlers de Ações em Lote para Seleção Múltipla
  const handleBatchAssignUnitSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = batchAssignMembersToUnit(validSelectedMemberIds, batchUnitValue || undefined);
    if (res.success) {
      setBatchActionModal(null);
      const skippedText = res.skippedCount
        ? ` (${res.skippedCount} ignorado(s): já atribuído ou Direção)`
        : '';
      showFeedback(
        'success',
        `${res.updatedCount || 0} membro(s) atualizado(s) quanto à equipa.${skippedText}`
      );
    } else {
      showFeedback('error', res.error || 'Erro ao atribuir equipa em lote.');
    }
  };

  const handleBatchUpdateCategorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = batchUpdateMembersCategory(validSelectedMemberIds, batchCategoryValue);
    if (res.success) {
      setBatchActionModal(null);
      showFeedback(
        'success',
        `Categoria atualizada em ${res.updatedCount || 0} membro(s).`
      );
    } else {
      showFeedback('error', res.error || 'Erro ao atualizar categorias em lote.');
    }
  };

  const handleBatchUpdateDocumentationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (batchDocStatus === 'falta_documento' && batchDocNote.trim().length < 3) {
      showFeedback('error', 'Indique o documento em falta (mínimo 3 caracteres).');
      return;
    }
    const res = batchUpdateMembersDocumentationStatus(
      validSelectedMemberIds,
      batchDocStatus,
      batchDocNote
    );
    if (res.success) {
      setBatchActionModal(null);
      showFeedback(
        'success',
        `Situação documental atualizada para ${res.updatedCount || 0} membro(s).`
      );
    } else {
      showFeedback('error', res.error || 'Erro ao atualizar documentação em lote.');
    }
  };

  const handleBatchRenewSelected = () => {
    const currentYear = state.settings.currentYear;
    const res = batchRenewMembersAnnual(validSelectedMemberIds, currentYear);
    if (res.success) {
      const skippedText = res.skippedCount
        ? ` (${res.skippedCount} já renovado(s) ou inativo(s))`
        : '';
      showFeedback(
        'success',
        `${res.updatedCount || 0} membro(s) selecionado(s) renovado(s) para ${currentYear}.${skippedText}`
      );
    } else {
      showFeedback('error', res.error || 'Erro ao renovar selecionados.');
    }
  };

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      {/* Banner de Feedback de Ações */}
      {actionFeedback && (
        <div
          className={`p-4 rounded-xl border text-xs font-semibold flex flex-wrap items-center justify-between gap-3 shadow-xs transition-all ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {actionFeedback.type === 'success' ? (
              <CheckCircle className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{actionFeedback.message}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {actionFeedback.certificate && (
              <button
                type="button"
                onClick={() =>
                  downloadEnrollmentCompletionCertificatePdf({
                    certificate: actionFeedback.certificate!,
                    settings: state.settings,
                    member: state.members.find((m) => m.id === actionFeedback.certificate!.memberId),
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar Comprovativo ({actionFeedback.certificate.certificateNumber})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActionFeedback(null)}
              className="text-slate-500 hover:text-slate-700 text-xs px-2 py-0.5 cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Topo do Módulo */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs w-full max-w-full min-w-0">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-900 shrink-0" />
            <h1 className="text-xl font-black text-slate-900 tracking-tight">
              Gestão de Membros Institucionais
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Cadastro oficial de Membros (Embaixadores, Líderes e Aspirantes) do Clube de Embaixadores.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsWeeklyBirthdaysModalOpen(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
              weeklyBirthdays.length > 0
                ? 'text-indigo-900 bg-indigo-50 hover:bg-indigo-100 border-indigo-200'
                : 'text-slate-700 bg-slate-100 hover:bg-slate-200 border-slate-200'
            }`}
            title="Visualizar membros aniversariantes desta semana"
          >
            <Gift className="w-3.5 h-3.5" />
            <span>Aniversariantes da Semana</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                weeklyBirthdays.length > 0
                  ? 'bg-indigo-700 text-white'
                  : 'bg-slate-300 text-slate-700'
              }`}
            >
              {weeklyBirthdays.length}
            </span>
          </button>

          {state.settings.enrollmentConfig?.periodId &&
            (enrollmentAvailability.enableReconfirmation || pendingReconfirmationMembers.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setPendingReconfSearch('');
                  setIsPendingReconfModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors cursor-pointer"
                title="Visualizar lista de membros que ainda não fizeram reconfirmação neste período"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sem Reconfirmação</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-600 text-white">
                  {pendingReconfirmationMembers.length}
                </span>
              </button>
            )}

          {(filteredMembers.length > 0 || selectedMembersList.length > 0) && (
            <button
              type="button"
              onClick={() =>
                setBatchPrintState({
                  members: selectedMembersList.length > 0 ? selectedMembersList : filteredMembers,
                  defaultMode: 'cards',
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title={
                selectedMembersList.length > 0
                  ? `Imprimir cartões ou fichas dos ${selectedMembersList.length} membro(s) selecionado(s)`
                  : `Imprimir cartões ou fichas dos ${filteredMembers.length} membro(s) filtrados`
              }
            >
              <Printer className="w-3.5 h-3.5" />
              <span>
                Impressão em Lote (
                <span className="tabular-nums">
                  {selectedMembersList.length > 0
                    ? selectedMembersList.length
                    : filteredMembers.length}
                </span>
                )
              </span>
            </button>
          )}

          {can('members', 'ADMIN') && (
            <button
              onClick={() => setIsBatchRenewalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              title="Renovação de Matrícula para o Ano Corrente"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Renovação em Lote</span>
            </button>
          )}

          {can('members', 'CREATE') && (
            <button
              onClick={() => {
                setIsRegisterOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Novo Membro (Secretaria)</span>
            </button>
          )}

          {canManageTeams && (
            <button
              onClick={() => {
                setEditingUnitId(null);
                setExpandedUnitId(null);
                setUnitFeedback(null);
                setUnitForm({ name: '', leaderUserId: '' });
                setIsUnitsModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors shadow-xs"
            >
              <Building className="w-3.5 h-3.5" />
              <span>Gerir Equipas e Membros</span>
            </button>
          )}
        </div>
      </div>

      {/* Navegação entre Fichas de Membros, Solicitações de Inscrição e Autorizações da Direção */}
      <div className="flex border-b border-slate-200 gap-2 bg-white px-3 sm:px-5 pt-3 rounded-xl shadow-xs overflow-x-auto whitespace-nowrap w-full max-w-full min-w-0">
        <button
          type="button"
          onClick={() => setActiveView('members')}
          className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-2 ${
            activeView === 'members'
              ? 'border-blue-900 text-blue-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Fichas de Membros ({state.members.length})</span>
        </button>
        {!isViceSecretary && (
          <>
            <button
              type="button"
              onClick={() => setActiveView('enrollments')}
              className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-2 relative ${
                activeView === 'enrollments'
                  ? 'border-blue-900 text-blue-900'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              <span>Solicitação de Inscrição</span>
              {pendingEnrollmentsCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-black rounded-full bg-emerald-600 text-white animate-pulse">
                  {pendingEnrollmentsCount}
                </span>
              )}
              {pendingReconfReviewCount > 0 && (
                <span
                  className="px-1.5 py-0.5 text-[10px] font-black rounded-full bg-indigo-600 text-white"
                  title="Reconfirmações com alteração de dados aguardando análise da Secretaria"
                >
                  {pendingReconfReviewCount} reconf.
                </span>
              )}
              {pendingMemberAccounts.length > 0 && (
                <span
                  className="px-1.5 py-0.5 text-[10px] font-black rounded-full bg-amber-500 text-white"
                  title="Contas de login criadas por membros aguardando confirmação do Diretor"
                >
                  {pendingMemberAccounts.length} conta(s)
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('authorizations')}
              className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-2 relative ${
                activeView === 'authorizations'
                  ? 'border-blue-900 text-blue-900'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Autorizações da Direção</span>
              {(pendingAuthCount + (isSecretary ? pendingViceSecretaryCount : 0)) > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-black rounded-full bg-amber-500 text-white animate-pulse">
                  {pendingAuthCount + (isSecretary ? pendingViceSecretaryCount : 0)}
                </span>
              )}
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setActiveView('updates')}
          className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeView === 'updates'
              ? 'border-blue-900 text-blue-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>
            Pedidos de Atualização
            {(() => {
              const pendingUpd = (state.requests || []).filter(
                (r) =>
                  r.category === 'atualizacao_dados' &&
                  (r.status === 'pendente' || r.status === 'em_analise')
              ).length;
              return pendingUpd > 0 ? ` (${pendingUpd})` : '';
            })()}
          </span>
        </button>

        {canViewSecretaryViceTab && (
          <button
            type="button"
            onClick={() => setActiveView('secretary_vice')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${
              activeView === 'secretary_vice'
                ? 'border-blue-900 text-blue-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Gestão do Vice-Secretário</span>
            {pendingViceSecretaryCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-black rounded-full bg-amber-500 text-white animate-pulse">
                {pendingViceSecretaryCount}
              </span>
            )}
          </button>
        )}

        {canViewEnrollmentCertificatesTab && (
          <button
            type="button"
            onClick={() => setActiveView('enrollment_certificates')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'enrollment_certificates'
                ? 'border-blue-900 text-blue-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileCheck className="w-4 h-4" />
            <span>Comprovativos de Inscrição/Reconfirmação ({(state.enrollmentCertificates || []).length})</span>
          </button>
        )}
      </div>

      {activeView === 'members' && (
        <div className="space-y-6 w-full max-w-full min-w-0">
          {/* Aviso de Duplicidade de Número de Matrícula para o Diretor */}
          {(() => {
            const manualCountMap = new Map<string, Member[]>();
            for (const m of state.members) {
              const num = String(m.manualNumber || '').trim().toLowerCase();
              if (!num) continue;
              const list = manualCountMap.get(num) || [];
              list.push(m);
              manualCountMap.set(num, list);
            }
            const duplicates = Array.from(manualCountMap.entries()).filter(([_, mems]) => mems.length > 1);
            if (duplicates.length === 0 || (!isAdmin && !isDirector)) return null;

            return (
              <div className="p-4 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/50 text-rose-950 dark:text-rose-200 space-y-3">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <AlertTriangle className="w-5 h-5 text-rose-700 dark:text-rose-400 shrink-0" />
                  <span>Atenção Diretor: Foram detetados números de matrícula duplicados no sistema!</span>
                </div>
                <p className="text-xs leading-relaxed">
                  O sistema encontrou membros com números de matrícula repetidos. Como o número é gerado automaticamente, utilize o botão <strong>Editar Ficha</strong> num dos membros com número duplicado para ajustar o número de matrícula para um valor único.
                </p>
                <div className="space-y-2 pt-1">
                  {duplicates.map(([num, mems]) => (
                    <div key={num} className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 text-xs flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <strong className="font-mono text-rose-700 dark:text-rose-400">Nº {num.toUpperCase()}:</strong>{' '}
                        {mems.map((m) => `${m.fullName} (${m.id})`).join(' e ')}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(mems[1])}
                        className="px-3 py-1 bg-rose-900 hover:bg-rose-800 text-white font-bold rounded text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>Corrigir Matrícula de {mems[1].fullName}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
          {/* Barra de Filtros e Pesquisa */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-stretch md:items-center gap-3 justify-between w-full max-w-full min-w-0">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Pesquisar por nome, B.I. ou código..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900 focus:border-transparent"
              />
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto">
              {/* Categoria */}
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
              >
                <option value="todas">Todas as Categorias</option>
                <option value="embaixador">Embaixadores</option>
                <option value="lider">Líderes</option>
                <option value="aspirante">Aspirantes</option>
              </select>

              {/* Estado */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
              >
                <option value="todas">Todos os Estados</option>
                <option value="ativo">Apenas Ativos</option>
                <option value="inativo">Inativos (Sem Reconfirmação)</option>
                <option value="arquivado">Arquivados (Histórico)</option>
                <option value="transferido">Transferidos</option>
              </select>

              {/* Situação Documental */}
              <select
                value={documentationFilter}
                onChange={(e) =>
                  setDocumentationFilter(e.target.value as 'todas' | MemberDocumentationStatus)
                }
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
              >
                <option value="todas">Documentação (Todas)</option>
                <option value="regularizado">Regularizado</option>
                <option value="falta_documento">Falta de Documento</option>
              </select>
            </div>
          </div>

          {expiredBiMembers.length > 0 && (
            <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/80 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-rose-900">
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
                <span>
                  <strong className="tabular-nums">{expiredBiMembers.length}</strong>{' '}
                  {expiredBiMembers.length === 1 ? 'membro está com o' : 'membros estão com o'}{' '}
                  <strong>Bilhete de Identidade (B.I.) expirado</strong>.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !onlyExpiredBIFilter;
                  setOnlyExpiredBIFilter(next);
                  if (next) {
                    setOnlyExpiringBIFilter(false);
                    setStatusFilter('todas');
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  onlyExpiredBIFilter
                    ? 'bg-rose-700 text-white border-rose-700 hover:bg-rose-800'
                    : 'bg-white text-rose-800 border-rose-300 hover:bg-rose-100'
                }`}
              >
                {onlyExpiredBIFilter ? 'Mostrar Todos os Membros' : `Filtrar B.I. Expirados (${expiredBiMembers.length})`}
              </button>
            </div>
          )}

          {expiringBiMembers.length > 0 && (
            <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/80 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-amber-900">
                <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  <strong className="tabular-nums">{expiringBiMembers.length}</strong>{' '}
                  {expiringBiMembers.length === 1
                    ? 'membro tem o B.I. a expirar nos próximos'
                    : 'membros têm o B.I. a expirar nos próximos'}{' '}
                  <strong>30 dias</strong>
                  {expiringBiMembers[0]
                    ? ` (mais próximo: ${expiringBiMembers[0].member.fullName} — ${expiringBiMembers[0].validity.label})`
                    : ''}.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !onlyExpiringBIFilter;
                  setOnlyExpiringBIFilter(next);
                  if (next) {
                    setOnlyExpiredBIFilter(false);
                    setStatusFilter('todas');
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  onlyExpiringBIFilter
                    ? 'bg-amber-700 text-white border-amber-700 hover:bg-amber-800'
                    : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100'
                }`}
              >
                {onlyExpiringBIFilter
                  ? 'Mostrar Todos os Membros'
                  : `Filtrar B.I. a Expirar 30d (${expiringBiMembers.length})`}
              </button>
            </div>
          )}

          {/* Barra Flutuante / Destacada de Ações em Lote (Seleção Múltipla) */}
          {validSelectedMemberIds.length > 0 && (
            <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/90 flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs">
              <div className="flex items-center gap-2 text-blue-950 font-bold">
                <span className="px-2 py-0.5 rounded-md bg-blue-900 text-white text-[11px] font-black tabular-nums">
                  {validSelectedMemberIds.length}
                </span>
                <span>
                  {validSelectedMemberIds.length === 1
                    ? 'membro selecionado para ação em lote'
                    : 'membros selecionados para ações em lote'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(canManageTeams || (canEdit && !isViceSecretary)) && (
                  <button
                    type="button"
                    onClick={() => {
                      setBatchUnitValue('');
                      setBatchActionModal('unit');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-blue-100 text-blue-900 border border-blue-200 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Building className="w-3.5 h-3.5" />
                    <span>Atribuir Equipa</span>
                  </button>
                )}

                {canEditCategory && (
                  <button
                    type="button"
                    onClick={() => {
                      setBatchCategoryValue('embaixador');
                      setBatchActionModal('category');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-blue-100 text-blue-900 border border-blue-200 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>Alterar Categoria</span>
                  </button>
                )}

                {(isSecretary || (canEdit && !isViceSecretary)) && (
                  <button
                    type="button"
                    onClick={() => {
                      setBatchDocStatus('regularizado');
                      setBatchDocNote('');
                      setBatchActionModal('documentation');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-blue-100 text-blue-900 border border-blue-200 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileCheck className="w-3.5 h-3.5" />
                    <span>Situação Documental</span>
                  </button>
                )}

                {(can('members', 'ADMIN') || (canEdit && !isViceSecretary)) && (
                  <button
                    type="button"
                    onClick={handleBatchRenewSelected}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Renovar Ano {state.settings.currentYear}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setBatchPrintState({
                      members: selectedMembersList,
                      defaultMode: 'cards',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir Cartões / Fichas</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedMemberIds([])}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-white/70 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Limpar</span>
                </button>
              </div>
            </div>
          )}

          {/* Tabela de Membros */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden w-full max-w-full min-w-0">
            {filteredMembers.length === 0 ? (
              <EmptyState
                icon={Users}
                title="Nenhum membro encontrado"
                description="Não existem registos de membros correspondentes aos filtros selecionados."
                actionText={can('members', 'CREATE') ? 'Registar Novo Membro' : undefined}
                onAction={() => setIsRegisterOpen(true)}
              />
            ) : (
              <div className="overflow-x-auto w-full max-w-full min-w-0">
                <table className="w-full min-w-[940px] text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
                      <th className="py-3 px-3 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          onChange={toggleSelectAllFiltered}
                          aria-label="Selecionar todos os membros filtrados"
                          className="w-4 h-4 rounded border-slate-300 text-blue-900 focus:ring-blue-900 cursor-pointer"
                        />
                      </th>
                      <th className="py-3 px-4">Identificador</th>
                      <th className="py-3 px-4">Nome Completo</th>
                      <th className="py-3 px-4">Categoria / Equipa</th>
                      <th className="py-3 px-4">B.I. (Angola)</th>
                      <th className="py-3 px-4">Documentação</th>
                      <th className="py-3 px-4">Renovação</th>
                      <th className="py-3 px-4">Estado</th>
                      <th className="py-3 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {filteredMembers.map((member) => {
                      const docStatus = resolveMemberDocumentationStatus(member);
                      const isRowSelected = validSelectedMemberIds.includes(member.id);
                      return (
                      <tr
                        key={member.id}
                        className={`transition-colors ${
                          isRowSelected ? 'bg-blue-50/50 hover:bg-blue-50/80' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-3 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={isRowSelected}
                            onChange={() => toggleSelectMember(member.id)}
                            aria-label={`Selecionar ${member.fullName}`}
                            className="w-4 h-4 rounded border-slate-300 text-blue-900 focus:ring-blue-900 cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-slate-900">{member.id}</div>
                          <div className="text-[10px] text-slate-500">Nº {member.manualNumber}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-300 overflow-hidden shrink-0 flex items-center justify-center">
                              {member.photoUrl ? (
                                <img src={member.photoUrl} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <User className="w-4 h-4 text-slate-400" />
                              )}
                            </div>
                            <div>
                              <div className="font-semibold text-slate-900">{member.fullName}</div>
                              <div className="text-[11px] text-slate-500 flex items-center gap-1">
                                <Phone className="w-3 h-3 text-slate-400" />
                                <span>{member.phone}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {member.category === 'embaixador' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                Embaixador
                              </span>
                            )}
                            {member.category === 'lider' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                Líder
                              </span>
                            )}
                            {member.category === 'aspirante' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                Aspirante
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 font-medium mt-1">
                            {isDirectionMember(member, state.users) ? (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-50 text-blue-900 border border-blue-200 font-bold text-[10px]">
                                Direção
                              </span>
                            ) : (
                              getMemberTeamLabel(member, state.users)
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                          <div>{member.identityCardNumber}</div>
                          {member.identityCardExpiryDate && (() => {
                            const biVal = evaluateIdentityCardValidity(member.identityCardExpiryDate, nowTick);
                            return (
                              <div className="font-sans mt-1 flex flex-wrap items-center gap-1">
                                <span className="text-[10px] text-slate-500">
                                  Val.: {formatDateAO(member.identityCardExpiryDate)}
                                </span>
                                {biVal.isExpired && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                                    <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                    <span>Expirado</span>
                                  </span>
                                )}
                                {biVal.isExpiringSoon && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                    {biVal.label}
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-4">
                          {docStatus === 'falta_documento' ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800">
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span>Falta de Documento</span>
                              </span>
                              {member.missingDocumentsNote && (
                                <div
                                  className="text-[10px] text-amber-900/80 max-w-[190px] truncate"
                                  title={member.missingDocumentsNote}
                                >
                                  {member.missingDocumentsNote}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                              <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>Regularizado</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`text-[11px] font-medium ${
                            member.annualRenewalYear === state.settings.currentYear
                              ? 'text-emerald-700 font-semibold'
                              : 'text-amber-700'
                          }`}>
                            Ano {member.annualRenewalYear}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                              member.status === 'ativo'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : member.status === 'inativo'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : member.status === 'transferido'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {member.status === 'ativo'
                              ? 'Ativo'
                              : member.status === 'inativo'
                              ? 'Inativo'
                              : member.status === 'transferido'
                              ? 'Transferido'
                              : 'Arquivado'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => setSelectedMember(member)}
                              className="p-1.5 text-slate-500 hover:text-blue-900 hover:bg-slate-100 rounded transition-colors"
                              title={
                                can('members', 'VIEW_DOSSIER_360')
                                  ? 'Abrir Dossiê 360º do Membro'
                                  : 'Consultar Ficha Cadastral do Membro'
                              }
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setCardMember(member)}
                              className="p-1.5 text-blue-700 hover:text-blue-900 hover:bg-blue-50 rounded transition-colors"
                              title="Emitir Cartão Digital com QR Code"
                            >
                              <CreditCard className="w-4 h-4" />
                            </button>
                            {(isSecretary || canEdit) && (
                              <button
                                onClick={() => handleOpenDocumentationModal(member)}
                                className={`p-1.5 rounded transition-colors ${
                                  docStatus === 'falta_documento'
                                    ? 'text-amber-700 hover:text-amber-900 hover:bg-amber-50'
                                    : 'text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50'
                                }`}
                                title="Definir Situação Documental (Regularizado / Falta de Documento)"
                              >
                                <FileCheck className="w-4 h-4" />
                              </button>
                            )}
                            {canEdit && (
                              <button
                                onClick={() => handleOpenEdit(member)}
                                className="p-1.5 text-slate-500 hover:text-blue-900 hover:bg-slate-100 rounded transition-colors"
                                title="Editar Ficha de Membro"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                            )}
                            {can('members', 'ARCHIVE') && (member.status === 'ativo' || member.status === 'inativo') && (
                              <button
                                onClick={() => {
                                  setSelectedMember(member);
                                  setArchiveReason('');
                                  setIsArchiveOpen(true);
                                }}
                                className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-slate-100 rounded transition-colors"
                                title="Solicitar Arquivamento à Direção"
                              >
                                <Archive className="w-4 h-4" />
                              </button>
                            )}
                            {can('members', 'ARCHIVE') && member.status === 'arquivado' && (
                              <button
                                onClick={() => {
                                  const res = unarchiveMember(member.id);
                                  if (!res.success) {
                                    showFeedback('error', res.error || 'Erro ao desarquivar');
                                  } else {
                                    showFeedback('success', 'Membro desarquivado com sucesso.');
                                  }
                                }}
                                className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-slate-100 rounded transition-colors"
                                title="Desarquivar Membro"
                              >
                                <RefreshCw className="w-4 h-4" />
                              </button>
                            )}
                            {(canDirectDeleteMember || isDirectorOrSecretary) && (
                              <button
                                onClick={() => {
                                  setMemberToDelete(member);
                                  setDeleteReason('');
                                }}
                                className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-slate-100 rounded transition-colors"
                                title={canDirectDeleteMember ? 'Eliminar Membro (e Conta Vinculada)' : 'Solicitar Eliminação à Direção'}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {activeView === 'enrollments' && !isViceSecretary && (
        <div className="space-y-4 w-full max-w-full min-w-0">
          {/* Header e Filtros de Solicitações de Inscrição */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 w-full max-w-full min-w-0">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-blue-900 shrink-0" />
                <span>Solicitação de Inscrição de Novos Membros</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Fluxo: <strong>1. Pendente</strong> → <strong>2. Em análise</strong> (→ <strong>Tesouraria</strong> se taxa obrigatória → <strong>Decisão do Diretor</strong> se comprovativo recusado) → <strong>3. Validada</strong> ou <strong>Recusada</strong>.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs w-full md:w-auto">
              {(
                [
                  { key: 'todos', label: 'Todas', count: activeEnrollmentQueue.length },
                  { key: 'pendente', label: 'Pendentes', count: activeEnrollmentQueue.filter((r) => r.status === 'pendente').length },
                  { key: 'em_analise', label: 'Em análise', count: activeEnrollmentQueue.filter((r) => r.status === 'em_analise').length },
                  {
                    key: 'aguardando_tesouraria',
                    label: 'Aguard. Tesouraria',
                    count: activeEnrollmentQueue.filter((r) => r.status === 'aguardando_tesouraria').length,
                  },
                  {
                    key: 'aguardando_diretor',
                    label: 'Decisão Diretor',
                    count: activeEnrollmentQueue.filter((r) => r.status === 'aguardando_diretor').length,
                  },
                  { key: 'rejeitado', label: 'Inscrição Recusada', count: activeEnrollmentQueue.filter((r) => r.status === 'rejeitado').length },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setEnrollmentFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-all border ${
                    enrollmentFilter === tab.key
                      ? 'bg-blue-900 text-white border-blue-900 shadow-xs'
                      : tab.key === 'aguardando_diretor' && tab.count > 0
                      ? 'bg-purple-50 text-purple-900 border-purple-300 hover:bg-purple-100'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              ))}
            </div>
          </div>

          {/* Controlo do Período de Inscrições (Ecrã de Login) */}
          <div
            className={`p-4 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4 w-full max-w-full ${
              enrollmentAvailability.status === 'abertas'
                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                : enrollmentAvailability.status === 'agendadas'
                ? 'bg-blue-50/80 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800'
                : 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
            }`}
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                    enrollmentAvailability.status === 'abertas'
                      ? 'bg-emerald-100 dark:bg-emerald-900/70 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700'
                      : enrollmentAvailability.status === 'agendadas'
                      ? 'bg-blue-100 dark:bg-blue-900/70 text-blue-900 dark:text-blue-200 border border-blue-300 dark:border-blue-700'
                      : 'bg-rose-100 dark:bg-rose-900/70 text-rose-900 dark:text-rose-200 border border-rose-300 dark:border-rose-700'
                  }`}
                >
                  {enrollmentAvailability.status === 'abertas' ? (
                    <CheckCircle className="w-3.5 h-3.5" />
                  ) : enrollmentAvailability.status === 'agendadas' ? (
                    <Clock className="w-3.5 h-3.5" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                  <span>{enrollmentAvailability.statusLabel}</span>
                </span>
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Período de Inscrições e Reconfirmação no Clube (Ecrã de Login)
                </span>
                {enrollmentAvailability.isPeriodOpen && !enrollmentAvailability.isEnrollmentsOpen && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-900/70 text-rose-900 dark:text-rose-200 border border-rose-300 dark:border-rose-700">
                    <Lock className="w-3 h-3" />
                    <span>Inscrições Fechadas</span>
                  </span>
                )}
                {enrollmentAvailability.enableReconfirmation && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-900/70 text-blue-900 dark:text-blue-200 border border-blue-300 dark:border-blue-700">
                    <RefreshCw className="w-3 h-3" />
                    <span>Reconfirmação Ativa</span>
                  </span>
                )}
                {state.settings.enrollmentConfig?.enrollmentFeeEnabled &&
                  (state.settings.enrollmentConfig?.enrollmentFeeAmountInCents || 0) > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/70 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700">
                      <Banknote className="w-3 h-3" />
                      <span>
                        Taxa: {formatKz(state.settings.enrollmentConfig.enrollmentFeeAmountInCents)}
                        {state.settings.enrollmentConfig.enrollmentFeeRequired ? ' (Obrigatória)' : ' (Opcional)'}
                      </span>
                    </span>
                  )}
                {state.settings.enrollmentConfig?.allowRejectedResubmissionAfterClose !== false && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-900/70 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700">
                    <RotateCcw className="w-3 h-3" />
                    <span>Recusados podem regularizar após fecho</span>
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-700 dark:text-slate-200">
                {enrollmentAvailability.reasonLabel}{' '}
                <span className="text-slate-600 dark:text-slate-300">
                  {enrollmentAvailability.isPeriodOpen
                    ? enrollmentAvailability.isEnrollmentsOpen && enrollmentAvailability.isReconfirmationOpen
                      ? 'Os botões «Fazer Inscrição no Clube» e «Fazer Reconfirmação de Dados» estão visíveis no ecrã de login.'
                      : enrollmentAvailability.isReconfirmationOpen
                      ? 'Apenas o botão «Fazer Reconfirmação de Dados» está visível no ecrã de login (novas inscrições ocultas).'
                      : 'Apenas o botão «Fazer Inscrição no Clube» está visível no ecrã de login.'
                    : 'Os botões de inscrição/reconfirmação encontram-se ocultos no ecrã de login.'}
                </span>
              </p>

              {enrollmentAvailability.enableReconfirmation && enrollmentAvailability.isPeriodOpen && (
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-blue-900 dark:text-blue-200 pt-0.5 font-medium">
                  <span>
                    <strong>Reconfirmados neste período:</strong> {reconfirmationStats.reconfirmed}
                  </span>
                  {reconfirmationStats.newlyEnrolled > 0 && (
                    <span>
                      <strong>Novos admitidos no período:</strong> {reconfirmationStats.newlyEnrolled}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <span>
                      <strong>Pendentes de reconfirmação:</strong> {reconfirmationStats.pending}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingReconfSearch('');
                        setIsPendingReconfModalOpen(true);
                      }}
                      className="px-2 py-0.5 text-[10px] font-bold bg-white dark:bg-slate-800 text-blue-900 dark:text-blue-200 border border-blue-300 dark:border-blue-700 hover:bg-blue-100 dark:hover:bg-slate-700 rounded transition-colors cursor-pointer"
                    >
                      Ver lista ({reconfirmationStats.pending})
                    </button>
                  </span>
                </div>
              )}

              {enrollmentAvailability.finalizationSummary && (
                <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 bg-white/80 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 rounded-lg inline-flex flex-wrap gap-3">
                  <span>
                    Definição Automática Pós-Período:{' '}
                    <strong className="text-emerald-700 dark:text-emerald-400">
                      {enrollmentAvailability.finalizationSummary.keptActiveCount +
                        enrollmentAvailability.finalizationSummary.activatedCount}{' '}
                      Ativos
                    </strong>
                    {' · '}
                    <strong className="text-rose-700 dark:text-rose-400">
                      {enrollmentAvailability.finalizationSummary.archivedCount} Arquivados (não reconfirmaram)
                    </strong>
                  </span>
                </div>
              )}

              {(enrollmentAvailability.openLabel || enrollmentAvailability.closeLabel) && state.settings.enrollmentConfig?.isOpen && (
                <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 dark:text-slate-300 pt-0.5">
                  {enrollmentAvailability.openLabel && (
                    <span>
                      <strong>Abertura:</strong> {enrollmentAvailability.openLabel}
                    </span>
                  )}
                  {enrollmentAvailability.closeLabel && (
                    <span>
                      <strong>Encerramento:</strong> {enrollmentAvailability.closeLabel}
                    </span>
                  )}
                </div>
              )}

              {state.settings.enrollmentConfig?.updatedByName && (
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Última atualização por <strong>{state.settings.enrollmentConfig.updatedByName}</strong> em{' '}
                  {formatDateTimeAO(state.settings.enrollmentConfig.updatedAt)}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canManageAnyEnrollmentOrReconf ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleOpenEnrollmentScheduleModal('default')}
                    className="px-3.5 py-2 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>
                      {!canManageEnrollmentPeriod && canManageReconfirmationPeriod
                        ? enrollmentAvailability.isReconfirmationOpen
                          ? 'Gerir Reconfirmações'
                          : 'Abrir Reconfirmações'
                        : enrollmentAvailability.status === 'encerradas'
                        ? 'Abrir Inscrições / Reconfirmações'
                        : 'Estipular Datas / Gerir'}
                    </span>
                  </button>

                  {canManageReconfirmationPeriod && canManageEnrollmentPeriod && !enrollmentAvailability.isReconfirmationOpen && (
                    <button
                      type="button"
                      onClick={() => handleOpenEnrollmentScheduleModal('reconfirmation_only')}
                      className="px-3.5 py-2 text-xs font-bold text-blue-900 dark:text-blue-100 bg-blue-100 hover:bg-blue-200 dark:bg-blue-900/70 dark:hover:bg-blue-900 border border-blue-300 dark:border-blue-700 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Abrir Só Reconfirmações</span>
                    </button>
                  )}

                  {state.settings.enrollmentConfig?.isOpen !== false && (() => {
                    const isBoth = enrollmentAvailability.enableEnrollments && enrollmentAvailability.enableReconfirmation;
                    const onlyReconf = !enrollmentAvailability.enableEnrollments && enrollmentAvailability.enableReconfirmation;
                    if (isBoth && !canManageEnrollmentPeriod && canManageReconfirmationPeriod) {
                      return (
                        <button
                          type="button"
                          onClick={() => handleCloseEnrollmentsNow('reconfirmation')}
                          className="px-3.5 py-2 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Encerrar Reconfirmações</span>
                        </button>
                      );
                    }
                    if (isBoth && canManageEnrollmentPeriod && !canManageReconfirmationPeriod) {
                      return (
                        <button
                          type="button"
                          onClick={() => handleCloseEnrollmentsNow('enrollments')}
                          className="px-3.5 py-2 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Encerrar Inscrições</span>
                        </button>
                      );
                    }
                    const canCloseWhole =
                      (!enrollmentAvailability.enableEnrollments || canManageEnrollmentPeriod) &&
                      (!enrollmentAvailability.enableReconfirmation || canManageReconfirmationPeriod);
                    if (!canCloseWhole) return null;
                    return (
                      <button
                        type="button"
                        onClick={() => handleCloseEnrollmentsNow('all')}
                        className="px-3.5 py-2 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>{onlyReconf ? 'Encerrar Reconfirmações' : 'Encerrar Imediatamente'}</span>
                      </button>
                    );
                  })()}
                </>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300">
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Gestão restrita via Grelha de Permissões (Abrir / Encerrar Inscrições ou Reconfirmações)</span>
                </div>
              )}
            </div>
          </div>

          {canExportEnrollmentReconfLists && (
            <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-xs w-full max-w-full">
              <div className="space-y-0.5">
                <h3 className="text-xs font-black uppercase tracking-wide text-blue-950 dark:text-blue-100 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-blue-800 dark:text-blue-300 shrink-0" />
                  <span>Baixar Listas Oficiais em PDF (Inscrição e Reconfirmação)</span>
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Descarregue em documento oficial PDF as listas de candidatos inscritos, membros reconfirmados e membros sem reconfirmação.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadEnrollmentReconfList('inscritos')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-blue-900 bg-white hover:bg-blue-100 border border-blue-300 rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Lista de Inscritos PDF ({enrolledExportCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadEnrollmentReconfList('reconfirmados')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Lista de Reconfirmados PDF ({reconfirmedExportCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadEnrollmentReconfList('nao_reconfirmados')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Lista Não Reconfirmados PDF ({nonReconfirmedExportCount})</span>
                </button>
              </div>
            </div>
          )}

          {pendingMemberAccounts.length > 0 && (
            <div className="p-4 rounded-xl border border-amber-300 bg-amber-50/90 text-amber-950 space-y-3 shadow-xs w-full max-w-full">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-amber-700 shrink-0" />
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wide text-amber-900">
                      Contas de Login Criadas por Membros · Aguardando Confirmação ({pendingMemberAccounts.length})
                    </h3>
                    <p className="text-[11px] text-amber-900/90 mt-0.5">
                      Membros com inscrição validada que definiram as suas próprias credenciais de acesso. Precisam de confirmação para ficarem ativas.
                    </p>
                  </div>
                </div>

                {!canApproveMemberAccounts && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-lg">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Restrito via Grelha de Permissões (Definida pelo Administrador)</span>
                  </span>
                )}
              </div>

              <div className="space-y-2">
                {pendingMemberAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="p-3 bg-white rounded-lg border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{acc.name}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        Matrícula: <strong className="font-mono text-slate-900">{acc.manualNumber || 'S/N'}</strong>
                        {' · '}
                        E-mail: <strong className="font-mono text-slate-900">{acc.email}</strong>
                        {' · '}
                        Solicitado em {formatDateTimeAO(acc.createdAt)}
                      </div>
                    </div>

                    {canApproveMemberAccounts && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const res = approvePendingMemberAccount(acc.id);
                            if (res.success) {
                              showFeedback(
                                'success',
                                `Conta de login de "${acc.name}" confirmada e ativada com sucesso!`
                              );
                            } else {
                              showFeedback('error', res.error || 'Erro ao confirmar conta de login.');
                            }
                          }}
                          className="px-3 py-1.5 text-[11px] font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg shadow-xs inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Confirmar e Ativar Conta</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const res = rejectPendingMemberAccount(
                              acc.id,
                              'Solicitação de conta recusada na gestão de inscrições.'
                            );
                            if (res.success) {
                              showFeedback(
                                'success',
                                `Solicitação de conta de "${acc.name}" recusada e removida.`
                              );
                            } else {
                              showFeedback('error', res.error || 'Erro ao recusar conta.');
                            }
                          }}
                          className="px-3 py-1.5 text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Recusar</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {!canApproveEnrollments && (
            <div className="p-3.5 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2.5 w-full max-w-full">
              <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Modo apenas de consulta</p>
                <p className="text-[11px] text-amber-900 dark:text-amber-300 mt-0.5">
                  O seu cargo atual não tem a permissão <code className="font-mono bg-amber-100 dark:bg-amber-900/60 px-1 py-0.5 rounded">Validar / Recusar Inscrições</code> ativa na Grelha de Permissões gerida pelo Administrador Técnico.
                </p>
              </div>
            </div>
          )}

          {/* Barra Flutuante de Ações em Lote (Solicitações de Inscrição) */}
          {canApproveEnrollments && validSelectedEnrollmentIds.length > 0 && (
            <div className="p-3.5 rounded-xl bg-blue-950 text-white shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-3 w-full max-w-full">
              <div className="flex items-center gap-2.5 text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-blue-800 font-black">
                  {validSelectedEnrollmentIds.length} selecionada(s)
                </span>
                <span className="text-blue-100">
                  Ações em lote sobre as solicitações marcadas na fila:
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedEnrollmentsList.some((r) => r.status === 'pendente') && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = batchMarkEnrollmentsUnderReview(validSelectedEnrollmentIds);
                      if (res.success) {
                        showFeedback(
                          'success',
                          `${res.processedCount} solicitação(ões) colocada(s) em análise em lote.`
                        );
                        setSelectedEnrollmentIds([]);
                      } else {
                        showFeedback('error', res.error || 'Erro ao colocar solicitações em análise.');
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-bold bg-blue-700 hover:bg-blue-600 text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileSearch className="w-3.5 h-3.5" />
                    <span>Colocar Em Análise</span>
                  </button>
                )}
                {selectedEnrollmentsList.some((r) => r.status === 'pendente' || r.status === 'em_analise') && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setBatchApproveUnit(unitOccupancyStats.lowestUnitName || '');
                        setBatchApproveDocMode('auto');
                        setBatchApproveMissingNote('');
                        setBatchApproveReason('');
                        setBatchApproveModalOpen(true);
                      }}
                      className="px-3 py-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Validar em Lote</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBatchDocItems(['bi', 'foto']);
                        setBatchDocMode('ambos');
                        setBatchDocNoteEnrollment('');
                        setBatchDocModalOpen(true);
                      }}
                      className="px-3 py-1.5 text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>Solicitar Documentos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBatchRejectReason('');
                        setBatchRejectModalOpen(true);
                      }}
                      className="px-3 py-1.5 text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Recusar em Lote</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedEnrollmentIds([])}
                  className="px-3 py-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Limpar</span>
                </button>
              </div>
            </div>
          )}

          {/* Tabela de Solicitações de Inscrição */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden w-full max-w-full min-w-0">
            {filteredEnrollments.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title="Nenhuma solicitação de inscrição encontrada"
                description={
                  enrollmentFilter === 'todos'
                    ? 'Quando um candidato preencher o formulário de inscrição no clube, a solicitação aparecerá aqui na fase Pendente para análise da Secretaria.'
                    : 'Não existem solicitações de inscrição nesta fase.'
                }
              />
            ) : (
              <div className="overflow-x-auto w-full max-w-full min-w-0">
                <table className="w-full min-w-[920px] text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
                      {canApproveEnrollments && (
                        <th className="py-3 pl-4 pr-2 w-9">
                          <input
                            type="checkbox"
                            checked={allFilteredEnrollmentsSelected}
                            onChange={toggleSelectAllEnrollments}
                            title="Selecionar todas as solicitações filtradas"
                            className="rounded border-slate-300 text-blue-900 focus:ring-blue-900 cursor-pointer"
                          />
                        </th>
                      )}
                      <th className="py-3 px-4">Protocolo / Submissão</th>
                      <th className="py-3 px-4">Candidato</th>
                      <th className="py-3 px-4">Categoria / Equipa</th>
                      <th className="py-3 px-4">B.I. & Nascimento</th>
                      <th className="py-3 px-4">Fase / Triagem</th>
                      <th className="py-3 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {filteredEnrollments.map((req) => {
                      const isSelectedRow = validSelectedEnrollmentIds.includes(req.id);
                      const dupInfo = enrollmentDuplicateMap.get(req.id);
                      const linkedProof = enrollmentProofMap.get(req.id);
                      const proofStatus = linkedProof?.status;
                      const feeReported = req.enrollmentFeeReported;
                      return (
                      <tr
                        key={req.id}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          isSelectedRow ? 'bg-blue-50/50' : ''
                        }`}
                      >
                        {canApproveEnrollments && (
                          <td className="py-3 pl-4 pr-2 align-top">
                            <input
                              type="checkbox"
                              checked={isSelectedRow}
                              onChange={() => toggleSelectEnrollment(req.id)}
                              className="mt-1 rounded border-slate-300 text-blue-900 focus:ring-blue-900 cursor-pointer"
                            />
                          </td>
                        )}
                        <td className="py-3 px-4 align-top">
                          <div className="font-mono font-bold text-blue-900">{req.protocolNumber}</div>
                          <div className="text-[10px] text-slate-500">Matrícula: {req.manualNumber}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{formatDateTimeAO(req.submittedAt)}</div>
                          {req.resubmittedFromProtocol && (
                            <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                              <RotateCcw className="w-2.5 h-2.5" />
                              <span>Reenviada pós-recusa</span>
                            </div>
                          )}
                          {req.resubmittedAfterClose && (
                            <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              <Clock className="w-2.5 h-2.5" />
                              <span>Pós-encerramento</span>
                            </div>
                          )}
                          {req.reopenedAt && (
                            <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                              <RotateCcw className="w-2.5 h-2.5" />
                              <span>Reaberta p/ Secretaria</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top">
                          <div className="font-semibold text-slate-900">{req.fullName}</div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3 text-slate-400" />
                            <span>{req.phone}</span>
                          </div>
                          {req.email && (
                            <div className="text-[10px] text-slate-400 truncate max-w-[200px]">{req.email}</div>
                          )}
                          {dupInfo?.hasAnyMatch && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {dupInfo.hasReentryCandidate ? (
                                <span
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-100 text-indigo-900 border border-indigo-300"
                                  title="Membro antigo detetado. Pode reabilitar a ficha existente na visualização ou validação."
                                >
                                  <RotateCcw className="w-2.5 h-2.5" />
                                  <span>Reingresso Disponível</span>
                                </span>
                              ) : (
                                <span
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-100 text-rose-900 border border-rose-300"
                                  title="Detetado possível duplicado em membros ou inscrições."
                                >
                                  <Copy className="w-2.5 h-2.5" />
                                  <span>Possível Duplicado</span>
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              req.category === 'embaixador'
                                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                : req.category === 'lider'
                                ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {req.category}
                          </span>
                          <div className="text-[11px] text-slate-500 mt-1">{req.unitOrTeam || 'Definida na validação'}</div>
                          {(feeReported || linkedProof || req.enrollmentFeePaymentMode === 'pagar_depois' || req.enrollmentFeePaymentMode === 'numerario_presencial') && (
                            <div className="mt-1.5">
                              {proofStatus === 'confirmado' ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                                  <Banknote className="w-2.5 h-2.5" />
                                  <span>
                                    {req.enrollmentFeePaymentMode === 'numerario_presencial' || linkedProof?.paymentMethod === 'numerario'
                                      ? 'Numerário Confirmado'
                                      : 'Taxa Confirmada'}
                                  </span>
                                </span>
                              ) : proofStatus === 'rejeitado' ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-100 text-rose-900 border border-rose-300">
                                  <AlertTriangle className="w-2.5 h-2.5" />
                                  <span>
                                    {req.enrollmentFeePaymentMode === 'numerario_presencial' || linkedProof?.paymentMethod === 'numerario'
                                      ? 'Numerário Recusado'
                                      : 'Comprovativo Rejeitado'}
                                  </span>
                                </span>
                              ) : req.enrollmentFeePaymentMode === 'numerario_presencial' ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                  <Banknote className="w-2.5 h-2.5" />
                                  <span>Numerário (Aguarda Tesouraria)</span>
                                </span>
                              ) : req.enrollmentFeePaymentMode === 'pagar_depois' && !linkedProof ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-700 border border-slate-300">
                                  <Banknote className="w-2.5 h-2.5" />
                                  <span>Taxa: Pagar Depois</span>
                                </span>
                              ) : feeReported || proofStatus === 'submetido' ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                  <Banknote className="w-2.5 h-2.5" />
                                  <span>Comprovativo Pendente</span>
                                </span>
                              ) : null}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top">
                          <div className="font-mono text-[11px] text-slate-700">{req.identityCardNumber}</div>
                          {req.identityCardExpiryDate && (() => {
                            const reqBiVal = evaluateIdentityCardValidity(req.identityCardExpiryDate, nowTick);
                            return (
                              <div className="text-[10px] mt-0.5 flex flex-wrap items-center gap-1">
                                <span className={reqBiVal.isExpired ? 'text-rose-700 font-bold' : 'text-slate-500'}>
                                  Val. B.I.: {formatDateAO(req.identityCardExpiryDate)}
                                </span>
                                {reqBiVal.isExpired && (
                                  <span className="px-1 py-0.2 rounded text-[9px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                                    Expirado
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                          <div className="text-[10px] text-slate-500 mt-0.5">Nasc.: {formatDateAO(req.birthDate)}</div>
                        </td>
                        <td className="py-3 px-4 align-top">
                          {req.status === 'pendente' && (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                <Clock className="w-3 h-3" />
                                <span>1. Pendente</span>
                              </span>
                              {req.documentRequestStatus === 'solicitado' && (
                                <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                  <Paperclip className="w-2.5 h-2.5" />
                                  <span>Docs Solicitados</span>
                                </div>
                              )}
                            </div>
                          )}
                          {req.status === 'em_analise' && (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                                <FileSearch className="w-3 h-3" />
                                <span>2. Em análise</span>
                              </span>
                              {req.documentRequestStatus === 'solicitado' && (
                                <div>
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                    <Paperclip className="w-2.5 h-2.5" />
                                    <span>Docs Solicitados</span>
                                  </span>
                                </div>
                              )}
                              {req.documentRequestStatus === 'enviado_digital' && (
                                <div>
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-100 text-indigo-900 border border-indigo-300">
                                    <Upload className="w-2.5 h-2.5" />
                                    <span>Docs Enviados (Digital)</span>
                                  </span>
                                </div>
                              )}
                              {req.documentRequestStatus === 'entregue' && (
                                <div>
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                                    <FileCheck className="w-2.5 h-2.5" />
                                    <span>Docs Entregues</span>
                                  </span>
                                </div>
                              )}
                              {req.underReviewStartedByName && (
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  Analista: <strong>{req.underReviewStartedByName}</strong>
                                </div>
                              )}
                            </div>
                          )}
                          {req.status === 'aguardando_tesouraria' && (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-950 border border-amber-300">
                                <Banknote className="w-3 h-3" />
                                <span>Aguard. Tesouraria</span>
                              </span>
                              <div className="text-[10px] text-slate-600 leading-tight">
                                Secretaria aprovou{req.secretaryApprovedByName ? ` (${req.secretaryApprovedByName})` : ''}. Aguarda validação da taxa.
                              </div>
                            </div>
                          )}
                          {req.status === 'aguardando_diretor' && (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-950 border border-purple-300">
                                <ShieldCheck className="w-3 h-3" />
                                <span>Decisão do Diretor</span>
                              </span>
                              <div className="text-[10px] text-rose-700 leading-tight">
                                Taxa recusada pela Tesouraria. Aguarda decisão definitiva do Diretor.
                              </div>
                            </div>
                          )}
                          {req.status === 'aprovado' && (
                            <div>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                <CheckCircle className="w-3 h-3" />
                                <span>3. Inscrição validada</span>
                              </span>
                              <div className="text-[10px] text-slate-500 mt-1">
                                Por: <strong>{req.reviewedByName}</strong> ({formatDateAO(req.reviewedAt || '')})
                              </div>
                              {req.createdMemberId && (
                                <div className="text-[10px] text-emerald-800 font-mono">
                                  Membro: {req.createdMemberId}
                                </div>
                              )}
                            </div>
                          )}
                          {req.status === 'rejeitado' && (
                            <div>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                                <XCircle className="w-3 h-3" />
                                <span>3. Inscrição Recusada</span>
                              </span>
                              <div className="text-[10px] text-slate-500 mt-1">
                                Por: <strong>{req.reviewedByName}</strong>
                              </div>
                              {req.decisionReason && (
                                <div className="text-[10px] text-rose-700 italic mt-0.5 bg-rose-50/50 p-1 rounded">
                                  "{req.decisionReason}"
                                </div>
                              )}
                            </div>
                          )}
                          {req.allowCandidateEdit ? (
                            <div className="mt-1">
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-300"
                                title={
                                  req.candidateEditAllowedScopes && req.candidateEditAllowedScopes.length > 0
                                    ? `Secções liberadas: ${req.candidateEditAllowedScopes
                                        .map((s) => ENROLLMENT_EDIT_SCOPE_LABELS[s] || s)
                                        .join(', ')}`
                                    : 'Aguardando o candidato atualizar os dados autorizados.'
                                }
                              >
                                <Clock className="w-2.5 h-2.5 shrink-0" />
                                <span>Esperando atualização de dados solicitados</span>
                              </span>
                            </div>
                          ) : req.candidateEditedAt ? (
                            <div className="mt-1">
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300"
                                title={`Dados atualizados pelo candidato em ${formatDateTimeAO(req.candidateEditedAt)}.`}
                              >
                                <CheckCircle className="w-2.5 h-2.5 shrink-0" />
                                <span>Dados Atualizados</span>
                              </span>
                            </div>
                          ) : null}
                        </td>
                        <td className="py-3 px-4 text-right align-top">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleInspectEnrollment(req)}
                              className="p-1.5 text-slate-600 hover:text-blue-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                              title={
                                req.status === 'pendente' && canApproveEnrollments
                                  ? 'Visualizar Ficha e Colocar Em Análise'
                                  : 'Consultar Ficha Completa Submetida'
                              }
                            >
                              <Eye className="w-4 h-4" />
                            </button>

                            {(req.status === 'pendente' || req.status === 'em_analise') && canApproveEnrollments && (
                              <>
                                {req.status === 'pendente' && (
                                  <button
                                    type="button"
                                    onClick={() => handleInspectEnrollment(req)}
                                    className="px-2.5 py-1.5 text-[11px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 rounded flex items-center gap-1 transition-colors cursor-pointer"
                                    title="Visualizar ficha e passar para a fase Em análise"
                                  >
                                    <FileSearch className="w-3 h-3" />
                                    <span>Analisar</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleOpenApproveEnrollment(req)}
                                  className="px-2.5 py-1.5 text-[11px] font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded shadow-xs flex items-center gap-1 transition-colors cursor-pointer"
                                  title="Validar Inscrição e Criar Membro Oficial"
                                >
                                  <UserCheck className="w-3 h-3" />
                                  <span>Validar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectingEnrollment(req);
                                    setRejectEnrollmentReason('');
                                  }}
                                  className="px-2 py-1.5 text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded transition-colors flex items-center gap-1 cursor-pointer"
                                  title="Recusar Solicitação de Inscrição"
                                >
                                  <XCircle className="w-3 h-3" />
                                  <span>Recusar</span>
                                </button>
                              </>
                            )}

                            {req.status === 'aguardando_diretor' && (isDirector || isAdmin) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDirectorDecisionNote('');
                                  setDirectorDecisionModal({ request: req, decision: 'aprovar' });
                                }}
                                className="px-2.5 py-1.5 text-[11px] font-bold bg-purple-700 hover:bg-purple-800 text-white rounded shadow-xs flex items-center gap-1 transition-colors cursor-pointer"
                                title="Decidir definitivamente sobre inscrição com comprovativo recusado pela Tesouraria"
                              >
                                <ShieldCheck className="w-3 h-3" />
                                <span>Decidir (Diretor)</span>
                              </button>
                            )}

                            {req.status === 'rejeitado' && canApproveEnrollments && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReopeningEnrollment(req);
                                  setReopenEnrollmentReason('');
                                }}
                                className="px-2.5 py-1.5 text-[11px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 rounded inline-flex items-center gap-1 transition-colors cursor-pointer"
                                title="Reabrir Solicitação Recusada para Nova Análise"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Reabrir</span>
                              </button>
                            )}

                            {req.status === 'pendente' && !canApproveEnrollments && (
                              <span className="text-[10px] text-slate-400 italic">
                                Sem permissão na grelha
                              </span>
                            )}

                            {req.status === 'aprovado' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveView('members');
                                  setStatusFilter('todas');
                                  setCategoryFilter('todas');
                                  setDocumentationFilter('todas');
                                  setSearchQuery(req.manualNumber || req.fullName);
                                }}
                                className="px-2.5 py-1.5 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded flex items-center gap-1 transition-colors"
                                title="Localizar este membro em Fichas de Membros"
                              >
                                <Users className="w-3 h-3" />
                                <span>Ver em Fichas</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Taxas de Reconfirmação Recusadas pela Tesouraria (Decisão do Diretor) */}
          {(() => {
            const rejectedReconfFeeMembers = state.members.filter(
              (m) =>
                m.reconfirmationFeeStatus === 'recusado_tesouraria' ||
                m.reconfirmationFeeStatus === 'aguardando_reenvio'
            );
            if (rejectedReconfFeeMembers.length === 0) return null;
            const pendingDirectorCount = rejectedReconfFeeMembers.filter(
              (m) => m.reconfirmationFeeStatus === 'recusado_tesouraria'
            ).length;

            return (
              <div className="bg-white rounded-xl border border-purple-200 shadow-xs overflow-hidden w-full max-w-full min-w-0">
                <div className="p-4 border-b border-purple-100 bg-purple-50/70 flex flex-col md:flex-row md:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-purple-950 flex items-center gap-2">
                      <Banknote className="w-4 h-4 text-purple-800 shrink-0" />
                      <span>Taxas de Reconfirmação Recusadas pela Tesouraria (Decisão do Diretor)</span>
                      {pendingDirectorCount > 0 && (
                        <span className="px-2 py-0.5 text-[10px] font-black rounded-full bg-rose-700 text-white">
                          {pendingDirectorCount} a aguardar Diretor
                        </span>
                      )}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Quando o Tesoureiro recusa o comprovativo ou entrega em numerário da taxa de reconfirmação, o acesso às credenciais fica bloqueado até o Diretor solicitar reenvio/entrega presencial ou atenuar (dispensar) o pagamento.
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {rejectedReconfFeeMembers.map((m) => (
                    <div
                      key={m.id}
                      className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors text-xs"
                    >
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">{m.fullName}</span>
                          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                            {m.manualNumber}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              m.reconfirmationFeeStatus === 'recusado_tesouraria'
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                            }`}
                          >
                            {m.reconfirmationFeeStatus === 'recusado_tesouraria'
                              ? 'Recusado pela Tesouraria · Aguarda Diretor'
                              : 'Aguarda Reenvio / Numerário Presencial pelo Membro'}
                          </span>
                          {m.reconfirmationFeeAmountInCents ? (
                            <span className="text-[10px] font-semibold text-slate-600">
                              Taxa: {formatKz(m.reconfirmationFeeAmountInCents)}
                            </span>
                          ) : null}
                        </div>

                        {m.reconfirmationFeeRejectionReason && (
                          <div className="text-[11px] text-rose-800 bg-rose-50/70 px-2.5 py-1 rounded border border-rose-200">
                            <strong>Motivo da Tesouraria:</strong> {m.reconfirmationFeeRejectionReason}
                          </div>
                        )}
                        {m.reconfirmationFeeDirectorNote && (
                          <div className="text-[11px] text-indigo-900 bg-indigo-50/70 px-2.5 py-1 rounded border border-indigo-200">
                            <strong>Orientação do Diretor:</strong> {m.reconfirmationFeeDirectorNote}
                          </div>
                        )}
                      </div>

                      {(isDirector || isAdmin) && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setReconfFeeDecisionModal({
                                member: m,
                                decision: 'solicitar_reenvio',
                              });
                              setReconfFeeDecisionNote(m.reconfirmationFeeDirectorNote || '');
                            }}
                            className="px-3 py-1.5 text-[11px] font-bold bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {m.reconfirmationFeeStatus === 'aguardando_reenvio'
                                ? 'Atualizar Pedido de Reenvio'
                                : 'Solicitar Reenvio / Presencial'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReconfFeeDecisionModal({
                                member: m,
                                decision: 'atenuar_isento',
                              });
                              setReconfFeeDecisionNote('');
                            }}
                            className="px-3 py-1.5 text-[11px] font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Atenuar e Liberar Login</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Reconfirmações com Alteração de Dados (Análise da Secretaria) */}
          {sortedReconfReviewRequests.length > 0 && (
            <div className="bg-white rounded-xl border border-indigo-200 shadow-xs overflow-hidden w-full max-w-full min-w-0">
              <div className="p-4 border-b border-indigo-100 bg-indigo-50/50 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-indigo-950 flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 text-indigo-800 shrink-0" />
                    <span>Reconfirmações com Alteração de Dados (Análise da Secretaria)</span>
                    {pendingReconfReviewCount > 0 && (
                      <span className="px-2 py-0.5 text-[10px] font-black rounded-full bg-indigo-700 text-white">
                        {pendingReconfReviewCount} pendente(s)
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Sempre que um membro altera dados ou documentos na reconfirmação, a Secretaria analisa as mudanças antes da atualização definitiva.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {(
                    [
                      { key: 'pendente', label: 'Pendentes', count: pendingReconfReviewCount },
                      { key: 'validado', label: 'Validadas', count: sortedReconfReviewRequests.filter((r) => r.status === 'validado').length },
                      { key: 'rejeitado', label: 'Rejeitadas', count: sortedReconfReviewRequests.filter((r) => r.status === 'rejeitado').length },
                      { key: 'todos', label: 'Todas', count: sortedReconfReviewRequests.length },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setReconfReviewFilter(tab.key)}
                      className={`px-2.5 py-1 rounded-lg font-semibold border transition-colors ${
                        reconfReviewFilter === tab.key
                          ? 'bg-indigo-900 text-white border-indigo-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  ))}
                </div>
              </div>

              {filteredReconfReviewRequests.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Não existem pedidos de reconfirmação com alteração neste filtro.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredReconfReviewRequests.map((rev) => (
                    <div key={rev.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors text-xs">
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-indigo-900">{rev.id}</span>
                          <span className="font-bold text-slate-900">{rev.memberName}</span>
                          <span className="font-mono text-[11px] text-slate-500">({rev.memberManualNumber})</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              rev.status === 'pendente'
                                ? 'bg-amber-50 text-amber-900 border-amber-200'
                                : rev.status === 'validado'
                                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                : 'bg-rose-50 text-rose-900 border-rose-200'
                            }`}
                          >
                            {rev.status === 'pendente'
                              ? 'Aguarda Análise'
                              : rev.status === 'validado'
                              ? 'Validado pela Secretaria'
                              : 'Rejeitado pela Secretaria'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Submetido em <strong>{formatDateTimeAO(rev.submittedAt)}</strong> ·{' '}
                          <strong>{rev.changedFields.length}</strong> campo(s) alterado(s)
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {rev.changedFields.slice(0, 4).map((ch) => (
                            <span
                              key={ch.field}
                              className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px]"
                            >
                              <strong>{ch.label}:</strong> {ch.beforeValue} → <strong>{ch.afterValue}</strong>
                            </span>
                          ))}
                          {rev.changedFields.length > 4 && (
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                              +{rev.changedFields.length - 4} mais
                            </span>
                          )}
                        </div>
                        {rev.status !== 'pendente' && rev.decisionReason && (
                          <div className="text-[11px] text-slate-600">
                            <strong>Observação / Motivo:</strong> {rev.decisionReason}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setInspectingReconfReview(rev)}
                          className="px-3 py-1.5 text-[11px] font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Analisar Alterações</span>
                        </button>
                        {rev.status === 'pendente' && canReviewReconfirmations && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                const res = approveMemberReconfirmationRequest(rev.id);
                                if (res.success) {
                                  showFeedback(
                                    'success',
                                    `Alterações da reconfirmação de ${rev.memberName} validadas e aplicadas com sucesso.`,
                                    res.certificate
                                  );
                                } else {
                                  showFeedback('error', res.error || 'Erro ao validar alterações.');
                                }
                              }}
                              className="px-3 py-1.5 text-[11px] font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                              <span>Validar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingReconfReview(rev);
                                setRejectReconfReviewReason('');
                              }}
                              className="px-3 py-1.5 text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Rejeitar</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeView === 'authorizations' && !isViceSecretary && (
        <div className="space-y-4 w-full max-w-full min-w-0">
          {isSecretary && pendingViceSecretaryCount > 0 && (
            <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  Existem <strong>{pendingViceSecretaryCount}</strong> operação(ões) ou pedido(s) de ata do{' '}
                  <strong>Vice-Secretário</strong> a aguardar autorização obrigatória do Secretário.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  document.getElementById('secretario-vice-autorizacoes')?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start',
                  });
                }}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg transition-colors self-start sm:self-auto shrink-0 cursor-pointer"
              >
                Rever Autorizações do Vice-Secretário
              </button>
            </div>
          )}

          {/* Header e Filtros de Autorização */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 w-full max-w-full min-w-0">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-900 shrink-0" />
                <span>Fluxo de Autorização Prévia da Direção</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Nenhum membro pode ser eliminado ou arquivado definitivamente sem validação e autorização formal da Direção.
              </p>
            </div>

            {/* Filtros de Estado */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs w-full md:w-auto">
              {(
                [
                  { key: 'todos', label: 'Todos', count: (state.deletionRequests || []).length },
                  { key: 'pendente', label: 'Pendentes', count: pendingAuthCount },
                  { key: 'aprovado', label: 'Aprovados', count: (state.deletionRequests || []).filter((r) => r.status === 'aprovado').length },
                  { key: 'rejeitado', label: 'Rejeitados', count: (state.deletionRequests || []).filter((r) => r.status === 'rejeitado').length },
                  { key: 'executado', label: 'Executados', count: (state.deletionRequests || []).filter((r) => r.status === 'executado').length },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setAuthFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-all border ${
                    authFilter === tab.key
                      ? 'bg-blue-900 text-white border-blue-900 shadow-xs'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              ))}
            </div>
          </div>

          {/* Aviso Institucional e Integridade de Dados */}
          <div className="p-3.5 bg-blue-50/60 border border-blue-200/80 rounded-xl text-xs text-blue-950 flex items-start gap-2.5 w-full max-w-full">
            <Shield className="w-4 h-4 text-blue-800 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">Regras Institucionais e Salvaguarda de Auditoria (Req. 2.1 a 2.4):</p>
              <p className="text-[11px] leading-relaxed text-blue-900">
                1. <strong>Solicitação:</strong> Gera um pedido pendente sem alterar nem remover a ficha do membro.<br />
                2. <strong>Autorização:</strong> Apenas responsáveis da Direção com permissões adequadas na grelha (<code className="font-mono bg-blue-100 px-1 py-0.5 rounded">members: ADMIN</code> para eliminação e <code className="font-mono bg-blue-100 px-1 py-0.5 rounded">members: ARCHIVE</code> para arquivamento) podem aprovar ou rejeitar com justificação. É impedida a auto-aprovação de pedidos próprios.<br />
                3. <strong>Execução e Conservação:</strong> A execução só ocorre após autorização formal ativa. Recibos de quotas, movimentos de caixa e documentos emitidos <strong>nunca são apagados</strong>, assegurando a integridade histórica e contabilística do clube.
              </p>
            </div>
          </div>

          {/* Lista de Pedidos de Autorização */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden w-full max-w-full min-w-0">
            {filteredAuthRequests.length === 0 ? (
              <EmptyState
                icon={ShieldCheck}
                title="Nenhum pedido de autorização registado"
                description={
                  authFilter === 'todos'
                    ? 'Ainda não foram solicitadas eliminações ou arquivamentos de membros.'
                    : `Não existem pedidos com o estado "${authFilter}".`
                }
              />
            ) : (
              <div className="overflow-x-auto w-full max-w-full min-w-0">
                <table className="w-full min-w-[850px] text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
                      <th className="py-3 px-4">Pedido / Membro Alvo</th>
                      <th className="py-3 px-4">Operação</th>
                      <th className="py-3 px-4">Solicitante</th>
                      <th className="py-3 px-4">Motivo Apresentado</th>
                      <th className="py-3 px-4">Estado / Decisão</th>
                      <th className="py-3 px-4 text-right">Ação da Direção</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {filteredAuthRequests.map((req) => {
                      const isTargetDelete = req.operationType === 'eliminacao';
                      const canApproveOperation = isTargetDelete
                        ? can('members', 'ADMIN') && (isDirector || isAdmin)
                        : can('members', 'ARCHIVE') && (isDirector || isAdmin);
                      const isOwnRequest = req.requestedByUserId === currentUser.id;
                      const canApproveStrict = canApproveOperation && (!isOwnRequest || isAdmin || isDirector);

                      return (
                        <tr key={req.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{req.targetMemberName}</div>
                            <div className="text-[10px] text-slate-500 font-mono">
                              Nº {req.targetMemberManualNumber || 'S/N'} · ID: {req.targetId}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono mt-0.5">Ref: {req.id}</div>
                          </td>
                          <td className="py-3 px-4">
                            {isTargetDelete ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                <Trash2 className="w-3 h-3" />
                                <span>Eliminação</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                <Archive className="w-3 h-3" />
                                <span>Arquivamento</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{req.requestedByName}</div>
                            <div className="text-[10px] text-slate-500">
                              {req.requestedByRole ? (ROLE_LABELS[req.requestedByRole]?.label || req.requestedByRole) : 'Membro'}
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">{formatDateAO(req.requestedAt)}</div>
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <p className="text-slate-800 line-clamp-3 leading-snug">{req.reason}</p>
                          </td>
                          <td className="py-3 px-4">
                            {req.status === 'pendente' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                <Clock className="w-3 h-3" />
                                <span>Aguardando Direção</span>
                              </span>
                            )}
                            {req.status === 'aprovado' && (
                              <div>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                  <ShieldCheck className="w-3 h-3" />
                                  <span>Aprovado</span>
                                </span>
                                <div className="text-[10px] text-slate-500 mt-1">
                                  Por: <strong>{req.decidedByName}</strong> ({formatDateAO(req.decidedAt || '')})
                                </div>
                              </div>
                            )}
                            {req.status === 'rejeitado' && (
                              <div>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                                  <XCircle className="w-3 h-3" />
                                  <span>Rejeitado</span>
                                </span>
                                <div className="text-[10px] text-slate-500 mt-1">
                                  Por: <strong>{req.decidedByName}</strong>
                                </div>
                                {req.decisionReason && (
                                  <div className="text-[10px] text-rose-700 italic mt-0.5 bg-rose-50/50 p-1 rounded">
                                    "{req.decisionReason}"
                                  </div>
                                )}
                              </div>
                            )}
                            {req.status === 'executado' && (
                              <div>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                                  <Check className="w-3 h-3" />
                                  <span>Executado</span>
                                </span>
                                <div className="text-[10px] text-slate-500 mt-1">
                                  Por: <strong>{req.executedByName}</strong> ({formatDateAO(req.executedAt || '')})
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {req.status === 'pendente' && (
                              <div className="flex items-center justify-end gap-1.5">
                                {canApproveStrict ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleApproveRequest(req.id)}
                                      className="px-2.5 py-1.5 text-[11px] font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded shadow-xs flex items-center gap-1 transition-colors"
                                      title="Aprovar Pedido de Operação"
                                    >
                                      <ShieldCheck className="w-3 h-3" />
                                      <span>Aprovar</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRejectingReq(req);
                                        setRejectJustification('');
                                      }}
                                      className="px-2 py-1.5 text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded transition-colors"
                                      title="Rejeitar Pedido com Justificação"
                                    >
                                      <XCircle className="w-3 h-3" />
                                      <span>Rejeitar</span>
                                    </button>
                                  </>
                                ) : (isOwnRequest && !isDirector && !isAdmin) ? (
                                  <span className="text-[10px] text-slate-400 italic">
                                    Auto-aprovação impedida
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-slate-400 italic">
                                    Sem permissão na grelha
                                  </span>
                                )}
                              </div>
                            )}

                            {req.status === 'aprovado' && (
                              <div className="flex items-center justify-end gap-1.5">
                                {(isTargetDelete ? canExecuteApprovedDelete : can('members', 'ARCHIVE')) ? (
                                  <button
                                    type="button"
                                    onClick={() => handleExecuteRequest(req.id)}
                                    className="px-3 py-1.5 text-[11px] font-bold bg-blue-900 hover:bg-blue-800 text-white rounded shadow-xs flex items-center gap-1.5 transition-colors"
                                    title="Efetivar a operação autorizada no sistema (contas vinculadas são eliminadas automaticamente)"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Executar Operação</span>
                                  </button>
                                ) : (
                                  <span className="text-[10px] text-slate-400 italic">
                                    Aguardando executor com permissão
                                  </span>
                                )}
                              </div>
                            )}

                            {(req.status === 'rejeitado' || req.status === 'executado') && (
                              <span className="text-[10px] text-slate-400 font-mono">
                                Concluído
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {activeView === 'updates' && (() => {
        const allUpdateRequests = (state.requests || [])
          .filter((r) => r.category === 'atualizacao_dados')
          .sort((a, b) => {
            const aOpen = a.status === 'pendente' || a.status === 'em_analise' ? 0 : 1;
            const bOpen = b.status === 'pendente' || b.status === 'em_analise' ? 0 : 1;
            if (aOpen !== bOpen) return aOpen - bOpen;
            return (b.createdAt || '').localeCompare(a.createdAt || '');
          });

        const cleanQ = updatesSearch.trim().toLowerCase();
        const filteredUpdates = allUpdateRequests.filter((req) => {
          if (updatesFilter === 'pendente' && req.status !== 'pendente') return false;
          if (updatesFilter === 'em_analise' && req.status !== 'em_analise') return false;
          if (updatesFilter === 'concluidos' && req.status !== 'aprovado' && req.status !== 'concluido') {
            return false;
          }
          if (updatesFilter === 'rejeitado' && req.status !== 'rejeitado') return false;
          if (cleanQ) {
            const hay = `${req.id} ${req.memberName} ${req.subject} ${req.details}`.toLowerCase();
            if (!hay.includes(cleanQ)) return false;
          }
          return true;
        });

        const fieldLabels: Record<string, string> = {
          phone: 'Telefone',
          address: 'Morada',
          email: 'Email',
          identityCardNumber: 'Nº do B.I.',
          identityCardExpiryDate: 'Validade do B.I.',
          guardianName: 'Encarregado',
          guardianPhone: 'Tel. Encarregado',
          emergencyContactName: 'Contacto Emergência',
          emergencyContactPhone: 'Tel. Emergência',
        };

        return (
          <div className="space-y-4 w-full max-w-full min-w-0">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Pedidos de Atualização Cadastral dos Membros
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Receba solicitações de alteração de contacto, morada ou B.I. fora da janela de reconfirmação e aplique diretamente na ficha oficial.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={updatesSearch}
                    onChange={(e) => setUpdatesSearch(e.target.value)}
                    placeholder="Pesquisar membro ou assunto..."
                    className="pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg"
                  />
                </div>
                <select
                  value={updatesFilter}
                  onChange={(e) => setUpdatesFilter(e.target.value as any)}
                  className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="todos">Todos ({allUpdateRequests.length})</option>
                  <option value="pendente">
                    Pendentes ({allUpdateRequests.filter((r) => r.status === 'pendente').length})
                  </option>
                  <option value="em_analise">
                    Em Análise ({allUpdateRequests.filter((r) => r.status === 'em_analise').length})
                  </option>
                  <option value="concluidos">
                    Aprovados / Concluídos (
                    {allUpdateRequests.filter((r) => r.status === 'aprovado' || r.status === 'concluido').length})
                  </option>
                  <option value="rejeitado">
                    Rejeitados ({allUpdateRequests.filter((r) => r.status === 'rejeitado').length})
                  </option>
                </select>
              </div>
            </div>

            {updatesFeedback && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                  updatesFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <span>{updatesFeedback.message}</span>
                <button
                  type="button"
                  onClick={() => setUpdatesFeedback(null)}
                  className="font-bold underline cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            )}

            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              {filteredUpdates.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="Nenhum pedido de atualização cadastral"
                  description="Os pedidos enviados pelos membros através do Portal do Membro aparecerão aqui para validação da Secretaria."
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredUpdates.map((req) => {
                    const targetMember = state.members.find((m) => m.id === req.memberId);
                    const proposedEntries = req.proposedChanges
                      ? Object.entries(req.proposedChanges).filter(([, val]) => Boolean(val))
                      : [];
                    const hasApplicable = hasApplicablePortalRequestChanges(req);
                    const memberHasMissingDocs = targetMember?.documentationStatus === 'falta_documento';
                    const isOpen = req.status === 'pendente' || req.status === 'em_analise';
                    const canProcess = isDirectorOrSecretary || isViceSecretary || can('members', 'EDIT');

                    return (
                      <div key={req.id} className="p-4 sm:p-5 space-y-3 hover:bg-slate-50/50 transition-colors">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono text-[11px] text-slate-500">{req.id}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-bold text-slate-900">{req.memberName}</span>
                              {targetMember?.manualNumber && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono text-slate-500">{targetMember.manualNumber}</span>
                                </>
                              )}
                              {req.requestSubtype && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-900 border border-blue-200">
                                  {REQUEST_SUBTYPE_LABELS[req.requestSubtype]}
                                </span>
                              )}
                              {req.resubmittedFromRequestId && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                                  Reenvio de {req.resubmittedFromRequestId}
                                </span>
                              )}
                              {memberHasMissingDocs && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-300">
                                  Ficha c/ Falta Documento
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-bold text-slate-900 mt-0.5">{req.subject}</h3>
                          </div>
                          <div className="text-xs flex items-center gap-2 shrink-0">
                            <span className="text-slate-500">{formatDateTimeAO(req.createdAt)}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`font-bold ${
                                req.status === 'aprovado' || req.status === 'concluido'
                                  ? 'text-emerald-700'
                                  : req.status === 'rejeitado'
                                  ? 'text-rose-700'
                                  : req.status === 'em_analise'
                                  ? 'text-blue-800'
                                  : 'text-amber-700'
                              }`}
                            >
                              {req.status === 'aprovado'
                                ? 'Aprovado'
                                : req.status === 'concluido'
                                ? 'Concluído'
                                : req.status === 'rejeitado'
                                ? 'Rejeitado'
                                : req.status === 'em_analise'
                                ? 'Em Análise'
                                : 'Pendente'}
                            </span>
                          </div>
                        </div>

                        <p className="text-xs text-slate-700">{req.details}</p>

                        {proposedEntries.length > 0 && (
                          <div className="border border-slate-200 rounded-lg overflow-hidden text-xs">
                            <table className="w-full text-left border-collapse">
                              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px]">
                                <tr>
                                  <th className="py-2 px-3">Campo</th>
                                  <th className="py-2 px-3">Valor Atual na Ficha</th>
                                  <th className="py-2 px-3">Novo Valor Solicitado</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {proposedEntries.map(([key, newVal]) => {
                                  const currentVal = targetMember
                                    ? key === 'emergencyContactName'
                                      ? targetMember.emergencyContact?.name || '—'
                                      : key === 'emergencyContactPhone'
                                      ? targetMember.emergencyContact?.phone || '—'
                                      : String((targetMember as unknown as Record<string, unknown>)[key] || '—')
                                    : '—';
                                  return (
                                    <tr key={key}>
                                      <td className="py-2 px-3 font-semibold text-slate-700">
                                        {fieldLabels[key] || key}
                                      </td>
                                      <td className="py-2 px-3 text-slate-500">{currentVal}</td>
                                      <td className="py-2 px-3 font-bold text-blue-900">{String(newVal)}</td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {req.responseNotes && (
                          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                            <strong>Resposta registada:</strong> {req.responseNotes}
                            {req.assignedUserName && (
                              <span className="text-slate-500"> · {req.assignedUserName}</span>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {req.attachmentBase64 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setViewingUpdateAttachment({
                                    title: `Anexo do Pedido · ${req.memberName}`,
                                    fileName: req.attachmentFileName || `Anexo_${req.id}`,
                                    base64: req.attachmentBase64!,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
                              >
                                <Paperclip className="w-3.5 h-3.5" />
                                <span>Ver Documento Anexo ({req.attachmentFileName || 'Ficheiro'})</span>
                              </button>
                            )}
                            {req.attachmentBase64 && req.attachmentTargetType && (
                              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
                                Aplicação na ficha: {ATTACHMENT_TARGET_LABELS[req.attachmentTargetType]}
                                {req.attachmentTargetType === 'outro_documento' && req.attachmentDocumentTitle
                                  ? ` (${req.attachmentDocumentTitle})`
                                  : ''}
                              </span>
                            )}
                          </div>

                          {isOpen && canProcess && (
                            <div className="flex flex-wrap items-center gap-2">
                              {req.status === 'pendente' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = respondToRequest(
                                      req.id,
                                      'em_analise',
                                      'Pedido rececionado pela Secretaria e em análise.'
                                    );
                                    if (res.success) {
                                      setUpdatesFeedback({
                                        type: 'success',
                                        message: res.pendingAuthorization
                                          ? `Análise do pedido ${req.id} registada e enviada para autorização obrigatória do Secretário.`
                                          : `Pedido ${req.id} marcado como Em Análise.`,
                                      });
                                    } else {
                                      setUpdatesFeedback({
                                        type: 'error',
                                        message: res.error || 'Erro ao atualizar pedido.',
                                      });
                                    }
                                  }}
                                  className="px-3 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
                                >
                                  Marcar em Análise
                                </button>
                              )}

                              {(hasApplicable || req.markDocumentationRegularized || memberHasMissingDocs) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const shouldAutoRegularize = Boolean(
                                      req.markDocumentationRegularized ||
                                        (memberHasMissingDocs &&
                                          (req.requestSubtype === 'regularizacao_documental' ||
                                            Boolean(req.attachmentBase64)))
                                    );
                                    setRequestDecisionNotes(
                                      shouldAutoRegularize
                                        ? 'Documento conferido e aplicado na ficha. Situação documental regularizada.'
                                        : 'Dados e/ou anexo conferidos e atualizados na ficha do membro.'
                                    );
                                    setRequestDecisionError(null);
                                    setRequestDecisionModal({
                                      request: req,
                                      action: 'aprovado',
                                      applyChanges: hasApplicable,
                                      markDocumentationRegularized: shouldAutoRegularize,
                                    });
                                  }}
                                  className="px-3 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                                >
                                  Aprovar e Aplicar na Ficha
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setRequestDecisionNotes('Pedido tratado pela Secretaria.');
                                  setRequestDecisionError(null);
                                  setRequestDecisionModal({
                                    request: req,
                                    action: 'concluido',
                                    applyChanges: false,
                                    markDocumentationRegularized: false,
                                  });
                                }}
                                className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                              >
                                Concluir
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setRequestDecisionNotes('');
                                  setRequestDecisionError(null);
                                  setRequestDecisionModal({
                                    request: req,
                                    action: 'rejeitado',
                                    applyChanges: false,
                                    markDocumentationRegularized: false,
                                  });
                                }}
                                className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
                              >
                                Rejeitar
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {((activeView === 'secretary_vice' && canViewSecretaryViceTab) ||
        (activeView === 'authorizations' && isSecretary)) && (() => {
        const allAuths = (state.viceSecretaryAuthorizations || []).slice().sort((a, b) =>
          (b.requestedAt || '').localeCompare(a.requestedAt || '')
        );
        const filteredViceAuths = allAuths.filter((item) =>
          viceAuthFilter === 'todos' ? true : item.status === viceAuthFilter
        );
        const pendingCount = allAuths.filter((a) => a.status === 'pendente').length;
        const authorizedCount = allAuths.filter((a) => a.status === 'autorizado').length;
        const rejectedCount = allAuths.filter((a) => a.status === 'rejeitado').length;

        const commissionMeetings = (state.activities || [])
          .filter((act) => normalizeActivityType(act.type) === 'reuniao_comissao')
          .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));

        const canAuthorizeOps = canUserAuthorizeViceSecretaryOp(currentUser.role);
        const canManageMinutePerms = canUserManageViceMinutePermission(currentUser.role);

        return (
          <div id="secretario-vice-autorizacoes" className="space-y-6 w-full max-w-full min-w-0">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-blue-900" />
                    <span>Autorizações Obrigatórias do Vice-Secretário</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Qualquer registo de membro, alteração de ficha, definição documental, marcação de atividade ou análise de pedido executada pelo Vice-Secretário exige autorização obrigatória do Secretário para entrar em vigor.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setViceAuthFilter('pendente')}
                    className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                      viceAuthFilter === 'pendente'
                        ? 'bg-amber-100 text-amber-950 border-amber-300'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Pendentes ({pendingCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setViceAuthFilter('autorizado')}
                    className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                      viceAuthFilter === 'autorizado'
                        ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Autorizadas ({authorizedCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setViceAuthFilter('rejeitado')}
                    className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                      viceAuthFilter === 'rejeitado'
                        ? 'bg-rose-100 text-rose-900 border-rose-300'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Rejeitadas ({rejectedCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setViceAuthFilter('todos')}
                    className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                      viceAuthFilter === 'todos'
                        ? 'bg-blue-900 text-white border-blue-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Todas ({allAuths.length})
                  </button>
                </div>
              </div>

              {!canAuthorizeOps && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900 flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>
                    {isViceSecretary
                      ? 'Acompanhe abaixo as tarefas executadas por si que aguardam autorização final do Secretário.'
                      : 'Modo de consulta: apenas o Secretário titular pode autorizar ou rejeitar as operações executadas pelo Vice-Secretário.'}
                  </span>
                </div>
              )}

              {filteredViceAuths.length === 0 ? (
                <EmptyState
                  icon={ShieldCheck}
                  title="Sem operações nesta categoria"
                  description="Quando o Vice-Secretário executar um registo, alteração de ficha, atividade ou análise de pedido, o registo aparecerá aqui para autorização obrigatória do Secretário."
                />
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {filteredViceAuths.map((auth) => (
                    <div key={auth.id} className="p-4 space-y-3 bg-white hover:bg-slate-50/40">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono text-[11px] text-slate-500">{auth.id}</span>
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-[11px]">
                              {VICE_SECRETARY_OPERATION_LABELS[auth.operationType] || auth.operationType}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                                auth.status === 'autorizado'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : auth.status === 'rejeitado'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {auth.status === 'autorizado'
                                ? 'Autorizada'
                                : auth.status === 'rejeitado'
                                ? 'Rejeitada'
                                : 'Aguarda Secretário'}
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-slate-900">{auth.title}</h3>
                          <p className="text-xs text-slate-600">{auth.description}</p>
                          <p className="text-[11px] text-slate-500">
                            Executado por <strong>{auth.requestedByName}</strong> em {formatDateTimeAO(auth.requestedAt)}
                          </p>
                        </div>

                        {auth.status === 'pendente' && canAuthorizeOps && (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setViceDecisionReason('');
                                setViceDecisionModal({ auth, authorize: true });
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Autorizar e Executar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setViceDecisionReason('');
                                setViceDecisionModal({ auth, authorize: false });
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Rejeitar</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {auth.changesSummary && auth.changesSummary.length > 0 && (
                        <div className="border border-slate-200 rounded-lg overflow-hidden text-xs">
                          <table className="w-full text-left border-collapse">
                            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px]">
                              <tr>
                                <th className="py-1.5 px-3">Campo / Item</th>
                                <th className="py-1.5 px-3">Estado Anterior</th>
                                <th className="py-1.5 px-3">Operação Proposta</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {auth.changesSummary.map((row, idx) => (
                                <tr key={`${auth.id}-chg-${idx}`}>
                                  <td className="py-1.5 px-3 font-semibold text-slate-700">{row.label}</td>
                                  <td className="py-1.5 px-3 text-slate-500">{row.beforeValue || '—'}</td>
                                  <td className="py-1.5 px-3 font-semibold text-blue-900">{row.afterValue}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {auth.status !== 'pendente' && (
                        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-700">
                          <strong>Decisão do Secretário ({auth.decidedByName || 'Secretário'}):</strong>{' '}
                          {auth.decisionReason || '—'} {auth.decidedAt ? `· ${formatDateTimeAO(auth.decidedAt)}` : ''}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Permissão Prévia para Redação de Atas de Reunião da Comissão */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-900" />
                  <span>Permissão Prévia para Redação de Atas (Reuniões da Comissão)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  O Vice-Secretário não pode marcar reuniões da comissão e só pode redigir a ata oficial após autorização explícita concedida pela Secretária antes da elaboração.
                </p>
              </div>

              {commissionMeetings.length === 0 ? (
                <div className="p-4 text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
                  Nenhuma Reunião da Comissão agendada no momento.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {commissionMeetings.map((meeting) => {
                    const granted = Boolean(meeting.viceMinutePermissionGranted);
                    const hasRequest = Boolean(meeting.viceMinutePermissionRequestedAt) && !granted;
                    return (
                      <div key={meeting.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-slate-900">{meeting.title}</span>
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                                granted
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : hasRequest
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {granted
                                ? 'Autorizado p/ Vice-Secretário'
                                : hasRequest
                                ? 'Pedido Pendente'
                                : 'Bloqueado p/ Vice-Secretário'}
                            </span>
                            {meeting.minute && (
                              <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-blue-50 text-blue-900 border border-blue-200">
                                Ata {meeting.minute.minuteNumber}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Data: {formatDateAO(meeting.startDate)} · Local: {meeting.location}
                            {granted && meeting.viceMinutePermissionGrantedByName
                              ? ` · Autorizado por ${meeting.viceMinutePermissionGrantedByName}`
                              : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {canManageMinutePerms && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = grantViceSecretaryMinutePermission(meeting.id, !granted);
                                if (res.success) {
                                  showFeedback(
                                    'success',
                                    !granted
                                      ? `Permissão para redigir a ata de "${meeting.title}" concedida ao Vice-Secretário.`
                                      : `Permissão para redigir a ata de "${meeting.title}" revogada.`
                                  );
                                } else {
                                  showFeedback('error', res.error || 'Erro ao atualizar permissão.');
                                }
                              }}
                              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                                granted
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                                  : 'bg-blue-900 text-white hover:bg-blue-800'
                              }`}
                            >
                              {granted ? 'Revogar Permissão de Ata' : 'Permitir Redigir Ata'}
                            </button>
                          )}

                          {isViceSecretary && !granted && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = requestViceSecretaryMinutePermission(meeting.id);
                                if (res.success) {
                                  showFeedback('success', `Pedido de permissão enviado à Secretária para "${meeting.title}".`);
                                } else {
                                  showFeedback('error', res.error || 'Erro ao solicitar permissão.');
                                }
                              }}
                              className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer"
                            >
                              {hasRequest ? 'Reenviar Pedido à Secretária' : 'Solicitar Permissão'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {activeView === 'enrollment_certificates' && canViewEnrollmentCertificatesTab && (() => {
        const allCerts = (state.enrollmentCertificates || []).slice().sort((a, b) =>
          (b.issuedAt || '').localeCompare(a.issuedAt || '')
        );
        const inscricaoCount = allCerts.filter((c) => c.type === 'inscricao').length;
        const reconfirmacaoCount = allCerts.filter((c) => c.type === 'reconfirmacao').length;

        const queryLower = certSearchQuery.trim().toLowerCase();
        const filteredCerts = allCerts.filter((cert) => {
          if (certTypeFilter !== 'todos' && cert.type !== certTypeFilter) return false;
          if (!queryLower) return true;
          return (
            cert.memberName.toLowerCase().includes(queryLower) ||
            cert.memberManualNumber.toLowerCase().includes(queryLower) ||
            cert.identityCardNumber.toLowerCase().includes(queryLower) ||
            cert.certificateNumber.toLowerCase().includes(queryLower) ||
            (cert.enrollmentProtocol || '').toLowerCase().includes(queryLower) ||
            (cert.unitOrTeam || '').toLowerCase().includes(queryLower)
          );
        });

        return (
          <div className="space-y-5 w-full max-w-full min-w-0">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <FileCheck className="w-4 h-4 text-emerald-700" />
                    <span>Comprovativos de Inscrição / Reconfirmação Bem-Sucedida</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Documento oficial emitido automaticamente após a conclusão de cada inscrição ou reconfirmação. Acesso exclusivo ao Diretor, Secretário e Vice-Secretário.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setCertTypeFilter('todos')}
                    className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                      certTypeFilter === 'todos'
                        ? 'bg-blue-900 text-white border-blue-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Todos ({allCerts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCertTypeFilter('inscricao')}
                    className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                      certTypeFilter === 'inscricao'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Inscrição ({inscricaoCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCertTypeFilter('reconfirmacao')}
                    className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                      certTypeFilter === 'reconfirmacao'
                        ? 'bg-indigo-700 text-white border-indigo-700'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Reconfirmação ({reconfirmacaoCount})
                  </button>
                </div>
              </div>

              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={certSearchQuery}
                  onChange={(e) => setCertSearchQuery(e.target.value)}
                  placeholder="Pesquisar por nome, matrícula, B.I., protocolo ou n.º do comprovativo..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none"
                />
              </div>

              {filteredCerts.length === 0 ? (
                <EmptyState
                  icon={FileCheck}
                  title="Nenhum comprovativo encontrado"
                  description="Quando uma inscrição ou reconfirmação for concluída oficialmente no sistema, o respetivo comprovativo ficará disponível aqui para consulta e download."
                />
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold text-[11px] uppercase">
                      <tr>
                        <th className="py-2.5 px-3">Comprovativo</th>
                        <th className="py-2.5 px-3">Tipo</th>
                        <th className="py-2.5 px-3">Membro / Candidato</th>
                        <th className="py-2.5 px-3">Protocolo / Período</th>
                        <th className="py-2.5 px-3">Validado em</th>
                        <th className="py-2.5 px-3 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {filteredCerts.map((cert) => {
                        const matchedMember = state.members.find((m) => m.id === cert.memberId);
                        const isInscricao = cert.type === 'inscricao';
                        return (
                          <tr key={cert.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                              {cert.certificateNumber}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold text-[11px] ${
                                  isInscricao
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : 'bg-blue-50 text-blue-900 border border-blue-200'
                                }`}
                              >
                                {isInscricao ? 'Inscrição Bem-Sucedida' : 'Reconfirmação Bem-Sucedida'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-slate-900">{cert.memberName}</div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                Mat: {cert.memberManualNumber} · B.I.: {cert.identityCardNumber}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-700">
                              <div>
                                {cert.enrollmentProtocol ||
                                  cert.reconfirmationPeriodLabel ||
                                  cert.reconfirmationPeriodId ||
                                  '—'}
                              </div>
                              {cert.feeReceiptNumbers && cert.feeReceiptNumbers.length > 0 && (
                                <div className="text-[11px] text-emerald-700 font-semibold">
                                  Recibo(s): {cert.feeReceiptNumbers.join(', ')}
                                </div>
                              )}
                              {cert.isFeeExemptByDirector && (
                                <div className="text-[11px] text-amber-800 font-semibold">
                                  Taxa dispensada pelo Diretor
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                              <div>{formatDateTimeAO(cert.issuedAt)}</div>
                              {cert.validatedByName && (
                                <div className="text-[11px] text-slate-500">
                                  Por {cert.validatedByName}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setViewingCertificate(cert)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-[11px] cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Ver</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadEnrollmentCompletionCertificatePdf({
                                      certificate: cert,
                                      settings: state.settings,
                                      member: matchedMember,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Baixar PDF</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* MODAL 1: Formulário Completo de Registo (Secretaria - mesmo formulário da auto-inscrição) */}
      <Modal
        isOpen={isRegisterOpen}
        onClose={() => setIsRegisterOpen(false)}
        title="Registo Institucional de Membro"
        description="Preencha os dados institucionais oficiais. O registo de membro é independente da conta de acesso."
        maxWidth="3xl"
      >
        <MemberRegistrationForm
          mode="secretary"
          units={state.settings.units}
          onSubmit={handleSecretaryRegisterSubmit}
          onCancel={() => setIsRegisterOpen(false)}
        />
      </Modal>

      {/* MODAL: Visualizar Ficha Completa da Solicitação de Inscrição */}
      {liveViewingEnrollment && (
        <Modal
          isOpen={Boolean(liveViewingEnrollment)}
          onClose={() => setViewingEnrollment(null)}
          title={`Solicitação de Inscrição: ${liveViewingEnrollment.protocolNumber}`}
          description={`Submetida em ${formatDateTimeAO(liveViewingEnrollment.submittedAt)}`}
          maxWidth="2xl"
        >
          <div className="space-y-4 text-xs">
            {(() => {
              const dupInfo = enrollmentDuplicateMap.get(liveViewingEnrollment.id);
              const linkedProof = enrollmentProofMap.get(liveViewingEnrollment.id);
              const feeReported = liveViewingEnrollment.enrollmentFeeReported;
              return (
                <>
                  {liveViewingEnrollment.allowCandidateEdit ? (
                    <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                        <span>Esperando atualização de dados solicitados</span>
                      </div>
                      <p className="text-[11px] leading-relaxed">
                        Foi autorizada ao candidato a alteração das secções:{' '}
                        <strong>
                          {(liveViewingEnrollment.candidateEditAllowedScopes &&
                          liveViewingEnrollment.candidateEditAllowedScopes.length > 0
                            ? liveViewingEnrollment.candidateEditAllowedScopes
                            : ALL_ENROLLMENT_EDIT_SCOPES
                          )
                            .map((s) => ENROLLMENT_EDIT_SCOPE_LABELS[s] || s)
                            .join(' · ')}
                        </strong>
                        . O candidato ainda não submeteu as alterações solicitadas.
                      </p>
                    </div>
                  ) : liveViewingEnrollment.candidateEditedAt ? (
                    <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-800 text-emerald-950 dark:text-emerald-200 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <CheckCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                        <span>Dados Atualizados</span>
                      </div>
                      <p className="text-[11px] leading-relaxed">
                        O candidato já atualizou os dados solicitados em{' '}
                        <strong>{formatDateTimeAO(liveViewingEnrollment.candidateEditedAt)}</strong>. Reveja as informações da ficha abaixo antes da decisão final.
                      </p>
                    </div>
                  ) : null}

                  {(liveViewingEnrollment.resubmittedFromProtocol ||
                    liveViewingEnrollment.resubmittedAfterClose ||
                    liveViewingEnrollment.reopenedAt) && (
                    <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-950 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <RotateCcw className="w-3.5 h-3.5 text-sky-700" />
                        <span>Histórico de Reabertura / Regularização</span>
                      </div>
                      {liveViewingEnrollment.resubmittedFromProtocol && (
                        <p className="text-[11px]">
                          Submissão corrigida a partir do protocolo recusado{' '}
                          <strong className="font-mono">{liveViewingEnrollment.resubmittedFromProtocol}</strong>.
                        </p>
                      )}
                      {liveViewingEnrollment.resubmittedAfterClose && (
                        <p className="text-[11px] font-semibold text-amber-800">
                          Regularização submetida após o encerramento oficial do período de inscrições.
                        </p>
                      )}
                      {liveViewingEnrollment.reopenedAt && (
                        <p className="text-[11px]">
                          Reaberta pela Secretaria ({liveViewingEnrollment.reopenedByName}) em{' '}
                          <strong>{formatDateTimeAO(liveViewingEnrollment.reopenedAt)}</strong>
                          {liveViewingEnrollment.reopenReason ? ` — Motivo: "${liveViewingEnrollment.reopenReason}"` : ''}.
                        </p>
                      )}
                    </div>
                  )}

                  {dupInfo?.hasAnyMatch && (
                    <div
                      className={`p-3.5 rounded-xl border space-y-2.5 ${
                        dupInfo.hasReentryCandidate
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-950'
                          : 'bg-rose-50 border-rose-300 text-rose-950'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        {dupInfo.hasReentryCandidate ? (
                          <RotateCcw className="w-4 h-4 text-indigo-700 shrink-0" />
                        ) : (
                          <Copy className="w-4 h-4 text-rose-700 shrink-0" />
                        )}
                        <span>
                          {dupInfo.hasReentryCandidate
                            ? 'Deteção de Reingresso / Membro Antigo no Clube'
                            : 'Alerta de Possível Duplicado Cadastral'}
                        </span>
                      </div>

                      {dupInfo.memberMatches.length > 0 && (
                        <div className="space-y-2">
                          {dupInfo.memberMatches.map((match) => (
                            <div
                              key={match.member.id}
                              className="p-2.5 bg-white/90 rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div className="space-y-0.5">
                                <div className="font-bold text-slate-900">
                                  {match.member.fullName}{' '}
                                  <span className="font-mono text-blue-900">({match.member.manualNumber})</span>
                                </div>
                                <div className="text-[11px] text-slate-600">
                                  Estado atual:{' '}
                                  <strong className="uppercase">
                                    {match.member.status}
                                    {isAutoArchivedForNonReconfirmation(match.member) ? ' (Não reconfirmou)' : ''}
                                  </strong>
                                  {' · '}
                                  Coincidência: {match.matchReasons.join(', ')}
                                </div>
                              </div>
                              {match.isReentryCandidate &&
                                (liveViewingEnrollment.status === 'pendente' ||
                                  liveViewingEnrollment.status === 'em_analise') &&
                                canApproveEnrollments && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const res = reactivateMemberFromEnrollment(
                                        liveViewingEnrollment.id,
                                        match.member.id,
                                        {
                                          reason: `Reabilitação de ficha existente (${match.member.manualNumber}) a partir da inscrição ${liveViewingEnrollment.protocolNumber}`,
                                        }
                                      );
                                      if (res.success && res.member) {
                                        setViewingEnrollment(null);
                                        showFeedback(
                                          'success',
                                          `Reingresso concluído! Ficha existente de "${res.member.fullName}" (${res.member.manualNumber}) reativada e vinculada ao comprovativo.`,
                                          res.certificate
                                        );
                                      } else if (res.success && res.pendingTreasury) {
                                        setViewingEnrollment(null);
                                        showFeedback(
                                          'success',
                                          'Reingresso aprovado pela Secretaria! A inscrição aguarda agora a validação do comprovativo de pagamento pela Tesouraria.'
                                        );
                                      } else if (res.success && res.pendingDirector) {
                                        setViewingEnrollment(null);
                                        showFeedback(
                                          'error',
                                          'Reingresso aprovado pela Secretaria, mas o comprovativo foi recusado pela Tesouraria. Encaminhado para decisão definitiva do Diretor.'
                                        );
                                      } else {
                                        showFeedback('error', res.error || 'Não foi possível reabilitar a ficha.');
                                      }
                                    }}
                                    className="px-3 py-1.5 text-[11px] font-bold bg-indigo-800 hover:bg-indigo-900 text-white rounded-lg shadow-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Reabilitar Ficha Existente (Reingresso)</span>
                                  </button>
                                )}
                            </div>
                          ))}
                        </div>
                      )}

                      {dupInfo.requestMatches.length > 0 && (
                        <div className="text-[11px] space-y-1 pt-1 border-t border-black/10">
                          <div className="font-semibold">Outras solicitações de inscrição coincidentes:</div>
                          {dupInfo.requestMatches.map((reqMatch) => (
                            <div key={reqMatch.request.id} className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold">{reqMatch.request.protocolNumber}</span>
                              <span>{reqMatch.request.fullName}</span>
                              <span className="px-1.5 py-0.5 rounded bg-white/80 border border-slate-300 text-[10px] font-bold uppercase">
                                {reqMatch.request.status}
                              </span>
                              <span className="opacity-80">({reqMatch.matchReasons.join(', ')})</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {(feeReported || linkedProof || liveViewingEnrollment.enrollmentFeePaymentMode === 'pagar_depois' || liveViewingEnrollment.enrollmentFeePaymentMode === 'numerario_presencial') && (
                    <div
                      className={`p-3.5 rounded-xl border space-y-2 ${
                        linkedProof?.status === 'confirmado'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                          : linkedProof?.status === 'rejeitado'
                          ? 'bg-rose-50 border-rose-300 text-rose-950'
                          : linkedProof?.status === 'submetido' || Boolean(feeReported) || liveViewingEnrollment.enrollmentFeePaymentMode === 'numerario_presencial'
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : 'bg-slate-50 border-slate-200 text-slate-800'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold flex items-center gap-1.5">
                          <Banknote className="w-4 h-4 shrink-0" />
                          <span>
                            Taxa de Inscrição:{' '}
                            {feeReported?.feeTitle || linkedProof?.feeTitle || state.settings.enrollmentConfig?.enrollmentFeeTitle || 'Taxa de Inscrição'} —{' '}
                            {formatKz(linkedProof?.amountInCents ?? feeReported?.amountInCents ?? state.settings.enrollmentConfig?.enrollmentFeeAmountInCents ?? 0)}
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-white/80 border border-current/20">
                          {linkedProof?.status === 'confirmado'
                            ? linkedProof.paymentMethod === 'numerario' || liveViewingEnrollment.enrollmentFeePaymentMode === 'numerario_presencial'
                              ? 'Numerário Recebido pela Tesouraria'
                              : 'Confirmada pela Tesouraria'
                            : linkedProof?.status === 'rejeitado'
                            ? linkedProof.paymentMethod === 'numerario' || liveViewingEnrollment.enrollmentFeePaymentMode === 'numerario_presencial'
                              ? 'Entrega em Numerário Recusada'
                              : 'Comprovativo Rejeitado'
                            : liveViewingEnrollment.enrollmentFeePaymentMode === 'numerario_presencial' || linkedProof?.paymentMethod === 'numerario'
                            ? 'Numerário · Aguarda Confirmação Presencial'
                            : liveViewingEnrollment.enrollmentFeePaymentMode === 'pagar_depois' && !linkedProof
                            ? 'Pagar Depois'
                            : 'Comprovativo Pendente de Conferência'}
                        </span>
                      </div>
                      <div className="text-[11px] flex flex-wrap items-center justify-between gap-2">
                        <div>
                          {(linkedProof?.status === 'submetido' || (!linkedProof && liveViewingEnrollment.enrollmentFeePaymentMode === 'numerario_presencial')) && (
                            <span>
                              {liveViewingEnrollment.enrollmentFeePaymentMode === 'numerario_presencial' || linkedProof?.paymentMethod === 'numerario'
                                ? 'Candidato declarou que vai entregar o valor em NUMERÁRIO diretamente ao Tesoureiro. Caso a Secretaria valide a ficha antes da confirmação presencial, a inscrição aguardará a Tesouraria confirmar o recebimento.'
                                : state.settings.enrollmentConfig?.enrollmentFeeEnabled &&
                                  state.settings.enrollmentConfig?.enrollmentFeeRequired
                                ? 'O Tesoureiro pode verificar este comprovativo em "Comprovativos Reportados". Como a taxa é obrigatória, após a aprovação da Secretaria a inscrição aguardará a validação da Tesouraria.'
                                : 'A Tesouraria ainda não confirmou este comprovativo. Confirme antes ou depois de validar conforme procedimento do clube.'}
                            </span>
                          )}
                          {linkedProof?.status === 'rejeitado' && (
                            <span>
                              A Tesouraria recusou {linkedProof.paymentMethod === 'numerario' ? 'a entrega em numerário' : 'o comprovativo'}
                              {linkedProof.rejectionReason ? `: "${linkedProof.rejectionReason}"` : '.'}
                            </span>
                          )}
                          {linkedProof?.status === 'confirmado' && (() => {
                            const matchedReceipt = (state.receipts || []).find(
                              (rc) =>
                                !rc.isCancelled &&
                                (rc.memberId === liveViewingEnrollment.protocolNumber ||
                                  rc.memberId === `INS-${liveViewingEnrollment.protocolNumber}` ||
                                  (Boolean(linkedProof.referenceCode) &&
                                    rc.referenceOrProof === linkedProof.referenceCode &&
                                    rc.memberId === linkedProof.memberId))
                            );
                            return matchedReceipt?.receiptNumber ? (
                              <span>
                                Recibo gerado na Tesouraria:{' '}
                                <strong className="font-mono">{matchedReceipt.receiptNumber}</strong>
                              </span>
                            ) : (
                              <span>Pagamento confirmado pela Tesouraria.</span>
                            );
                          })()}
                          {!linkedProof && liveViewingEnrollment.enrollmentFeePaymentMode === 'pagar_depois' && (
                            <span>Candidato optou por efetuar o pagamento posteriormente na Tesouraria.</span>
                          )}
                        </div>
                        {(linkedProof?.attachmentBase64 || feeReported?.attachmentBase64) && (
                          <button
                            type="button"
                            onClick={() =>
                              setViewingDocument({
                                title: `Comprovativo de Taxa · ${liveViewingEnrollment.fullName}`,
                                fileName:
                                  linkedProof?.attachmentFileName ||
                                  feeReported?.attachmentFileName ||
                                  `Comprovativo-${liveViewingEnrollment.protocolNumber}`,
                                base64: linkedProof?.attachmentBase64 || feeReported?.attachmentBase64 || '',
                                subtitle: `Protocolo ${liveViewingEnrollment.protocolNumber}`,
                              })
                            }
                            className="px-2.5 py-1 text-[11px] font-bold bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 rounded inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Ver Comprovativo</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </>
              );
            })()}

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Nº de Matrícula</span>
                <span className="font-mono font-bold text-blue-900">{liveViewingEnrollment.manualNumber}</span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Nome Completo</span>
                <span className="font-bold text-slate-900 text-sm">{liveViewingEnrollment.fullName}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">B.I. (Angola)</span>
                <span className="font-mono text-slate-800">{liveViewingEnrollment.identityCardNumber}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Validade do B.I.</span>
                {(() => {
                  const viewBiVal = evaluateIdentityCardValidity(liveViewingEnrollment.identityCardExpiryDate, nowTick);
                  return (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={viewBiVal.isExpired ? 'font-bold text-rose-700' : 'text-slate-800'}>
                        {liveViewingEnrollment.identityCardExpiryDate
                          ? formatDateAO(liveViewingEnrollment.identityCardExpiryDate)
                          : 'Não informada'}
                      </span>
                      {viewBiVal.isExpired && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                          B.I. Expirado
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Data de Nascimento</span>
                <span className="text-slate-800">{formatDateAO(liveViewingEnrollment.birthDate)}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Sexo</span>
                <span className="text-slate-800">{liveViewingEnrollment.gender === 'M' ? 'Masculino' : 'Feminino'}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Telefone</span>
                <span className="text-slate-800">{liveViewingEnrollment.phone}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">E-mail</span>
                <span className="text-slate-800">{liveViewingEnrollment.email || 'Não informado'}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Município / Bairro</span>
                <span className="text-slate-800">{liveViewingEnrollment.address || '-'}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Categoria</span>
                <span className="font-bold uppercase text-indigo-800">{liveViewingEnrollment.category}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Equipa</span>
                <span className="text-slate-800">{liveViewingEnrollment.unitOrTeam || 'Definida na autorização'}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Data de Admissão</span>
                <span className="text-slate-800">
                  {liveViewingEnrollment.joinedDate ? formatDateAO(liveViewingEnrollment.joinedDate) : 'Definida na validação pela Secretaria'}
                </span>
              </div>
              {liveViewingEnrollment.investitureDate && (
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Investidura</span>
                  <span className="text-slate-800">{formatDateAO(liveViewingEnrollment.investitureDate)}</span>
                </div>
              )}
              {liveViewingEnrollment.professionalCourse && (
                <div className="sm:col-span-2">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Curso Profissional</span>
                  <span className="text-slate-800">{liveViewingEnrollment.professionalCourse}</span>
                </div>
              )}
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Encarregado de Educação</span>
                <span className="text-slate-800">{liveViewingEnrollment.guardianName || 'Não informado'}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Tel. Encarregado</span>
                <span className="text-slate-800">{liveViewingEnrollment.guardianPhone || 'Não informado'}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Grupo Sanguíneo</span>
                <span className="font-bold text-rose-700">{liveViewingEnrollment.bloodType || 'Não informado'}</span>
              </div>
              {liveViewingEnrollment.allergiesOrMedicalNotes && (
                <div className="sm:col-span-3">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Alergias / Cuidados Médicos</span>
                  <span className="text-slate-800">{liveViewingEnrollment.allergiesOrMedicalNotes}</span>
                </div>
              )}
              <div className="sm:col-span-3 pt-2 border-t border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] uppercase font-bold text-slate-500">
                    Entrega de Documentos (B.I., Fotografia e Anexos)
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold text-[10px] border ${
                      liveViewingEnrollment.documentDeliveryMethod === 'anexar_digital'
                        ? 'bg-blue-50 text-blue-900 border-blue-200'
                        : 'bg-amber-50 text-amber-900 border-amber-200'
                    }`}
                  >
                    {liveViewingEnrollment.documentDeliveryMethod === 'anexar_digital'
                      ? 'Anexados Digitalmente'
                      : 'Entrega Presencial na Secretaria'}
                  </span>
                </div>

                {(liveViewingEnrollment.documentDeliveryMethod === 'anexar_digital' ||
                  liveViewingEnrollment.biDocumentBase64 ||
                  liveViewingEnrollment.photoDocumentBase64 ||
                  liveViewingEnrollment.extraRequestedDocumentBase64) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {liveViewingEnrollment.biDocumentBase64 && (
                      <div className="p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg space-y-2">
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block">
                            B.I. / Documento Anexado
                          </span>
                          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate block">
                            {liveViewingEnrollment.biDocumentFileName || 'Documento B.I.'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setViewingDocument({
                                title: `Documento B.I. · ${liveViewingEnrollment.fullName}`,
                                fileName:
                                  liveViewingEnrollment.biDocumentFileName ||
                                  `BI-${liveViewingEnrollment.protocolNumber}`,
                                base64: liveViewingEnrollment.biDocumentBase64 || '',
                                subtitle: `Protocolo ${liveViewingEnrollment.protocolNumber}`,
                              })
                            }
                            className="px-2.5 py-1.5 text-[11px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white rounded inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Visualizar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadDocumentFile(
                                liveViewingEnrollment.biDocumentBase64 || '',
                                liveViewingEnrollment.biDocumentFileName ||
                                  `BI-${liveViewingEnrollment.protocolNumber}`
                              )
                            }
                            className="px-2.5 py-1.5 text-[11px] font-bold bg-blue-900 hover:bg-blue-800 text-white rounded inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Baixar</span>
                          </button>
                        </div>
                      </div>
                    )}
                    {liveViewingEnrollment.photoDocumentBase64 && (
                      <div className="p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg space-y-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {liveViewingEnrollment.photoDocumentBase64.startsWith('data:image/') && (
                            <img
                              src={liveViewingEnrollment.photoDocumentBase64}
                              alt="Fotografia"
                              className="w-8 h-8 rounded object-cover border border-slate-200 dark:border-slate-600 shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block">
                              Fotografia Anexada
                            </span>
                            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate block">
                              {liveViewingEnrollment.photoDocumentFileName || 'Fotografia'}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setViewingDocument({
                                title: `Fotografia Anexada · ${liveViewingEnrollment.fullName}`,
                                fileName:
                                  liveViewingEnrollment.photoDocumentFileName ||
                                  `Foto-${liveViewingEnrollment.protocolNumber}`,
                                base64: liveViewingEnrollment.photoDocumentBase64 || '',
                                subtitle: `Protocolo ${liveViewingEnrollment.protocolNumber}`,
                              })
                            }
                            className="px-2.5 py-1.5 text-[11px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white rounded inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Visualizar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadDocumentFile(
                                liveViewingEnrollment.photoDocumentBase64 || '',
                                liveViewingEnrollment.photoDocumentFileName ||
                                  `Foto-${liveViewingEnrollment.protocolNumber}`
                              )
                            }
                            className="px-2.5 py-1.5 text-[11px] font-bold bg-blue-900 hover:bg-blue-800 text-white rounded inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Baixar</span>
                          </button>
                        </div>
                      </div>
                    )}
                    {liveViewingEnrollment.extraRequestedDocumentBase64 && (
                      <div className="p-2.5 bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 rounded-lg space-y-2 sm:col-span-2">
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 block">
                            {liveViewingEnrollment.extraRequestedDocumentTitle || 'Documento Adicional Enviado'}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate block">
                            {liveViewingEnrollment.extraRequestedDocumentFileName || 'Documento Adicional'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setViewingDocument({
                                title: `${liveViewingEnrollment.extraRequestedDocumentTitle || 'Documento Adicional'} · ${liveViewingEnrollment.fullName}`,
                                fileName:
                                  liveViewingEnrollment.extraRequestedDocumentFileName ||
                                  `Extra-${liveViewingEnrollment.protocolNumber}`,
                                base64: liveViewingEnrollment.extraRequestedDocumentBase64 || '',
                                subtitle: `Protocolo ${liveViewingEnrollment.protocolNumber}`,
                              })
                            }
                            className="px-2.5 py-1.5 text-[11px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white rounded inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Visualizar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadDocumentFile(
                                liveViewingEnrollment.extraRequestedDocumentBase64 || '',
                                liveViewingEnrollment.extraRequestedDocumentFileName ||
                                  `Extra-${liveViewingEnrollment.protocolNumber}`
                              )
                            }
                            className="px-2.5 py-1.5 text-[11px] font-bold bg-blue-900 hover:bg-blue-800 text-white rounded inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Baixar</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <EnrollmentStatusCard
              request={liveViewingEnrollment}
              compact
            />

            {(liveViewingEnrollment.status === 'em_analise' || liveViewingEnrollment.status === 'pendente') && canApproveEnrollments && (
              <div className="space-y-3">
                <div className="p-3.5 bg-blue-50/70 dark:bg-slate-800/80 border border-blue-200 dark:border-blue-900/60 rounded-xl space-y-2">
                  <label className="block font-bold text-blue-950 dark:text-blue-200 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-blue-800 dark:text-blue-400" />
                    <span>Mensagem da Secretaria para o Candidato (Em Análise)</span>
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Ex: Estamos a analisar a sua documentação. Por favor confirme o seu contacto."
                    value={reviewMessageText}
                    onChange={(e) => setReviewMessageText(e.target.value)}
                    className="w-full p-2.5 border border-blue-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 text-xs"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsDocRequestPanelOpen((prev) => !prev)}
                        className="px-3 py-1.5 text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Paperclip className="w-3.5 h-3.5" />
                        <span>
                          {liveViewingEnrollment.documentRequestStatus
                            ? isDocRequestPanelOpen
                              ? 'Ocultar Pedido de Documentos'
                              : 'Gerir Pedido de Documentos'
                            : isDocRequestPanelOpen
                            ? 'Fechar Documentos'
                            : 'Solicitar Entrega de Documentos'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsCandidateEditPanelOpen((prev) => !prev)}
                        className={`px-3 py-1.5 text-xs font-bold border rounded inline-flex items-center gap-1.5 cursor-pointer ${
                          liveViewingEnrollment.allowCandidateEdit
                            ? 'bg-indigo-900 text-white border-indigo-900 hover:bg-indigo-800'
                            : 'bg-indigo-100 text-indigo-950 border-indigo-300 hover:bg-indigo-200'
                        }`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>
                          {liveViewingEnrollment.allowCandidateEdit
                            ? isCandidateEditPanelOpen
                              ? 'Ocultar Permissão de Edição'
                              : 'Edição Autorizada Ativa'
                            : isCandidateEditPanelOpen
                            ? 'Fechar Permissão de Edição'
                            : 'Permitir Alteração pelo Candidato'}
                        </span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const res = updateEnrollmentReviewMessage(liveViewingEnrollment.id, reviewMessageText);
                        if (res.success && res.request) {
                          setViewingEnrollment(res.request);
                          showFeedback('success', 'Mensagem de análise atualizada com sucesso para o candidato.');
                        } else {
                          showFeedback('error', res.error || 'Erro ao atualizar mensagem.');
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded shadow-xs cursor-pointer"
                    >
                      Guardar Mensagem para o Candidato
                    </button>
                  </div>
                </div>

                {!liveViewingEnrollment.allowCandidateEdit && liveViewingEnrollment.candidateEditedAt && (
                  <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg text-[11px] text-emerald-950 dark:text-emerald-200 flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    <span>
                      <strong>Dados Atualizados:</strong> O candidato submeteu as alterações autorizadas em{' '}
                      <strong>{formatDateTimeAO(liveViewingEnrollment.candidateEditedAt)}</strong>. Reveja os dados acima antes da decisão final.
                    </span>
                  </div>
                )}

                {(isCandidateEditPanelOpen || Boolean(liveViewingEnrollment.allowCandidateEdit)) && (
                  <div className="p-3.5 bg-indigo-50/75 dark:bg-indigo-950/25 border border-indigo-300 dark:border-indigo-800 rounded-xl space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                        <Edit3 className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
                        <span>Autorizar Alteração de Dados pelo Candidato</span>
                      </div>
                      {liveViewingEnrollment.allowCandidateEdit && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          Esperando atualização de dados solicitados
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-indigo-950/90 dark:text-indigo-200">
                      Selecione exatamente quais secções da inscrição o candidato poderá alterar ao consultar o estado pelo número do B.I.:
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {ALL_ENROLLMENT_EDIT_SCOPES.map((scope) => {
                        const checked = candidateEditScopes.includes(scope);
                        return (
                          <label
                            key={scope}
                            className={`flex items-start gap-2 p-2 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                              checked
                                ? 'bg-indigo-900 text-white border-indigo-900'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-indigo-200 dark:border-slate-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setCandidateEditScopes((prev) =>
                                    prev.includes(scope) ? prev : [...prev, scope]
                                  );
                                } else {
                                  setCandidateEditScopes((prev) => prev.filter((s) => s !== scope));
                                }
                              }}
                              className="mt-0.5 shrink-0"
                            />
                            <span>{ENROLLMENT_EDIT_SCOPE_LABELS[scope]}</span>
                          </label>
                        );
                      })}
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Nota / Orientação ao Candidato (Opcional)
                      </label>
                      <input
                        type="text"
                        value={candidateEditNote}
                        onChange={(e) => setCandidateEditNote(e.target.value)}
                        placeholder="Ex: Corrija a data de nascimento e o número do encarregado."
                        className="w-full p-2 border border-indigo-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {liveViewingEnrollment.allowCandidateEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = toggleEnrollmentCandidateEdit(liveViewingEnrollment.id, {
                              allow: false,
                            });
                            if (res.success && res.request) {
                              setViewingEnrollment(res.request);
                              setIsCandidateEditPanelOpen(false);
                              showFeedback('success', 'Permissão de alteração de dados revogada.');
                            } else {
                              showFeedback('error', res.error || 'Erro ao revogar permissão.');
                            }
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-white hover:bg-rose-50 border border-rose-200 rounded cursor-pointer"
                        >
                          Revogar Permissão
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={candidateEditScopes.length === 0}
                        onClick={() => {
                          const res = toggleEnrollmentCandidateEdit(liveViewingEnrollment.id, {
                            allow: true,
                            allowedScopes: candidateEditScopes,
                            note: candidateEditNote,
                          });
                          if (res.success && res.request) {
                            setViewingEnrollment(res.request);
                            showFeedback(
                              'success',
                              'Permissão de alteração nas secções selecionadas ativada para o candidato.'
                            );
                          } else {
                            showFeedback('error', res.error || 'Erro ao autorizar alteração.');
                          }
                        }}
                        className="px-3.5 py-1.5 text-xs font-bold text-white bg-indigo-800 hover:bg-indigo-900 disabled:opacity-50 rounded shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>
                          {liveViewingEnrollment.allowCandidateEdit
                            ? 'Atualizar Secções Autorizadas'
                            : 'Autorizar Alteração ao Candidato'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {(isDocRequestPanelOpen || Boolean(liveViewingEnrollment.documentRequestStatus)) && (
                  <div className="p-3.5 bg-amber-50/75 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-800 rounded-xl space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                        <span>Solicitar Entrega de Documentos ao Candidato</span>
                      </div>
                      {liveViewingEnrollment.documentRequestStatus && (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            liveViewingEnrollment.documentRequestStatus === 'entregue'
                              ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                              : liveViewingEnrollment.documentRequestStatus === 'enviado_digital'
                              ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                              : 'bg-amber-100 text-amber-900 border-amber-300'
                          }`}
                        >
                          {liveViewingEnrollment.documentRequestStatus === 'entregue'
                            ? 'Receção Confirmada'
                            : liveViewingEnrollment.documentRequestStatus === 'enviado_digital'
                            ? 'Enviado pelo Candidato (Aguarda Conferência)'
                            : 'Aguardando Entrega do Candidato'}
                        </span>
                      )}
                    </div>

                    {liveViewingEnrollment.documentRequestStatus && (
                      <div className="p-2.5 bg-white/80 dark:bg-slate-900/60 border border-amber-200 dark:border-amber-800/60 rounded-lg text-[11px] space-y-1">
                        <p className="text-slate-700 dark:text-slate-200">
                          <strong>Documentos pedidos:</strong>{' '}
                          {formatRequestedDocumentsSummary(liveViewingEnrollment.requestedDocuments)}
                        </p>
                        {liveViewingEnrollment.documentRequestMode && (
                          <p className="text-slate-700 dark:text-slate-200">
                            <strong>Forma de entrega:</strong>{' '}
                            {ENROLLMENT_DOC_REQUEST_MODE_LABELS[liveViewingEnrollment.documentRequestMode]}
                          </p>
                        )}
                        {liveViewingEnrollment.documentRequestNote && (
                          <p className="text-slate-700 dark:text-slate-200">
                            <strong>Instruções:</strong> {liveViewingEnrollment.documentRequestNote}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-1.5">
                          {liveViewingEnrollment.documentRequestStatus !== 'entregue' && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = confirmEnrollmentDocumentsDelivered(liveViewingEnrollment.id);
                                if (res.success && res.request) {
                                  setViewingEnrollment(res.request);
                                  showFeedback('success', 'Receção dos documentos solicitados confirmada com sucesso.');
                                } else {
                                  showFeedback('error', res.error || 'Erro ao confirmar receção dos documentos.');
                                }
                              }}
                              className="px-2.5 py-1 text-[11px] font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded inline-flex items-center gap-1 cursor-pointer"
                            >
                              <FileCheck className="w-3 h-3" />
                              <span>Confirmar Receção dos Documentos</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const res = cancelEnrollmentDocumentRequest(liveViewingEnrollment.id);
                              if (res.success && res.request) {
                                setViewingEnrollment(res.request);
                                setIsDocRequestPanelOpen(false);
                                showFeedback('success', 'Solicitação de entrega de documentos cancelada.');
                              } else {
                                showFeedback('error', res.error || 'Erro ao cancelar solicitação.');
                              }
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded inline-flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            <span>Cancelar Solicitação</span>
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      <div>
                        <span className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                          Quais documentos solicitar?
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {(['bi', 'foto', 'outros'] as EnrollmentRequestedDocItem[]).map((docItem) => {
                            const checked = docRequestItems.includes(docItem);
                            return (
                              <label
                                key={docItem}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-amber-900 text-white border-amber-900'
                                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-amber-200 dark:border-slate-700'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setDocRequestItems((prev) =>
                                        prev.includes(docItem) ? prev : [...prev, docItem]
                                      );
                                    } else {
                                      setDocRequestItems((prev) => prev.filter((item) => item !== docItem));
                                    }
                                  }}
                                  className="rounded text-amber-900"
                                />
                                <span>{ENROLLMENT_DOC_ITEM_LABELS[docItem]}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <span className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                          Como o candidato deve entregar?
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: 'digital', label: 'Anexar no Sistema' },
                              { id: 'presencial', label: 'Entregar na Secretaria' },
                              { id: 'ambos', label: 'Sistema ou Presencial' },
                            ] as Array<{ id: EnrollmentDocumentRequestMode; label: string }>
                          ).map((modeOpt) => (
                            <button
                              key={modeOpt.id}
                              type="button"
                              onClick={() => setDocRequestMode(modeOpt.id)}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold text-center cursor-pointer transition-colors ${
                                docRequestMode === modeOpt.id
                                  ? 'bg-blue-900 text-white border-blue-900'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {modeOpt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                          Instruções para o Candidato {docRequestItems.includes('outros') ? '(Obrigatório para Outro documento)' : '(Opcional)'}
                        </label>
                        <textarea
                          rows={2}
                          value={docRequestNote}
                          onChange={(e) => setDocRequestNote(e.target.value)}
                          placeholder="Ex: Envie uma foto nítida do B.I. frente e verso ou entregue na Secretaria até sexta-feira."
                          className="w-full p-2 border border-amber-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 text-xs"
                        />
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            const res = requestEnrollmentDocuments(liveViewingEnrollment.id, {
                              requestedDocuments: docRequestItems,
                              mode: docRequestMode,
                              note: docRequestNote,
                            });
                            if (res.success && res.request) {
                              setViewingEnrollment(res.request);
                              showFeedback(
                                'success',
                                'Solicitação de entrega de documentos enviada e visível para o candidato.'
                              );
                            } else {
                              showFeedback('error', res.error || 'Erro ao solicitar entrega de documentos.');
                            }
                          }}
                          className="px-3.5 py-1.5 text-xs font-bold text-white bg-amber-700 hover:bg-amber-800 rounded shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                          <span>
                            {liveViewingEnrollment.documentRequestStatus
                              ? 'Atualizar Pedido de Documentos'
                              : 'Enviar Pedido de Documentos'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {liveViewingEnrollment.status === 'aguardando_tesouraria' && (
              <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 space-y-2">
                <div className="font-bold flex items-center gap-2 text-sm text-amber-900">
                  <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Aprovada pela Secretaria — Aguarda Validação da Tesouraria</span>
                </div>
                <p className="text-[11px]">
                  A Secretaria aprovou a ficha de inscrição
                  {liveViewingEnrollment.secretaryApprovedByName
                    ? ` (${liveViewingEnrollment.secretaryApprovedByName})`
                    : ''}.{' '}
                  {liveViewingEnrollment.enrollmentFeePaymentMode === 'numerario_presencial'
                    ? 'Como o candidato marcou entrega presencial em NUMERÁRIO e a taxa é obrigatória, a efetivação do membro aguarda agora que o Tesoureiro confira e confirme o recebimento em Tesouraria → Comprovativos Reportados.'
                    : 'Como a taxa de inscrição é obrigatória, a efetivação do membro aguarda agora que o Tesoureiro valide ou recuse o comprovativo em Tesouraria → Comprovativos Reportados.'}
                </p>
              </div>
            )}

            {liveViewingEnrollment.status === 'aguardando_diretor' && (
              <div className="p-4 rounded-xl border border-purple-300 bg-purple-50 text-purple-950 space-y-3">
                <div className="font-bold flex items-center gap-2 text-sm text-purple-900">
                  <ShieldCheck className="w-4 h-4 text-purple-700 shrink-0" />
                  <span>Decisão Definitiva do Diretor (Comprovativo Recusado pela Tesouraria)</span>
                </div>
                <div className="text-[11px] space-y-1">
                  <p>
                    A Secretaria aprovou a ficha de inscrição
                    {liveViewingEnrollment.secretaryApprovedByName
                      ? ` (${liveViewingEnrollment.secretaryApprovedByName})`
                      : ''}, mas o comprovativo da taxa obrigatória foi recusado pela Tesouraria
                    {liveViewingEnrollment.treasuryRejectionReason
                      ? `: "${liveViewingEnrollment.treasuryRejectionReason}".`
                      : '.'}
                  </p>
                  {!(isDirector || isAdmin) && (
                    <p className="font-semibold text-purple-900">
                      Esta inscrição aguarda agora a decisão exclusiva do Diretor do Clube para ser validada definitivamente ou recusada.
                    </p>
                  )}
                </div>
                {(isDirector || isAdmin) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setDirectorDecisionNote('');
                        setDirectorDecisionModal({
                          request: liveViewingEnrollment,
                          decision: 'aprovar',
                        });
                      }}
                      className="px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Validar Inscrição Definitivamente</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDirectorDecisionNote('');
                        setDirectorDecisionModal({
                          request: liveViewingEnrollment,
                          decision: 'recusar',
                        });
                      }}
                      className="px-3.5 py-2 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 rounded-lg shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Recusar Inscrição (Comprovativo Não Aprovado)</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setViewingEnrollment(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                Fechar
              </button>
              {liveViewingEnrollment.status === 'rejeitado' && canApproveEnrollments && (
                <button
                  type="button"
                  onClick={() => {
                    setReopeningEnrollment(liveViewingEnrollment);
                    setReopenEnrollmentReason('');
                  }}
                  className="px-4 py-2 text-xs font-bold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reabrir Solicitação para Análise</span>
                </button>
              )}
              {(liveViewingEnrollment.status === 'pendente' || liveViewingEnrollment.status === 'em_analise') && canApproveEnrollments && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setRejectingEnrollment(liveViewingEnrollment);
                      setRejectEnrollmentReason('');
                    }}
                    className="px-4 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg"
                  >
                    Recusar Inscrição
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenApproveEnrollment(liveViewingEnrollment)}
                    className="px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs flex items-center gap-1.5"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Validar Inscrição</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: Validar Solicitação de Inscrição */}
      {approvingEnrollment && (
        <Modal
          isOpen={Boolean(approvingEnrollment)}
          onClose={() => setApprovingEnrollment(null)}
          title={`Validar Inscrição: ${approvingEnrollment.fullName}`}
          description={`Protocolo ${approvingEnrollment.protocolNumber} — Defina a equipa e confirme os dados para marcar como Inscrição Validada.`}
          maxWidth="lg"
        >
          <form onSubmit={handleConfirmApproveEnrollment} className="space-y-4 text-xs">
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-950">
              Ao confirmar, a inscrição é validada, o candidato passa para <strong>Membros Registados</strong> e o pedido sai automaticamente da fila de Solicitações de Inscrição.
            </div>

            {(() => {
              const dupInfo = enrollmentDuplicateMap.get(approvingEnrollment.id);
              const linkedProof = enrollmentProofMap.get(approvingEnrollment.id);
              const feeReported = approvingEnrollment.enrollmentFeeReported;
              const isCashDelivery =
                approvingEnrollment.enrollmentFeePaymentMode === 'numerario_presencial' ||
                linkedProof?.paymentMethod === 'numerario';
              const isProofPending =
                linkedProof?.status === 'submetido' ||
                ((Boolean(feeReported) || isCashDelivery) &&
                  linkedProof?.status !== 'confirmado' &&
                  linkedProof?.status !== 'rejeitado');
              const isProofRejected = linkedProof?.status === 'rejeitado';
              const isPayLater = !linkedProof && approvingEnrollment.enrollmentFeePaymentMode === 'pagar_depois';

              return (
                <>
                  {(isProofPending || isProofRejected || isPayLater) && (
                    <div
                      className={`p-3 rounded-lg border space-y-2 ${
                        isProofRejected
                          ? 'bg-rose-50 border-rose-300 text-rose-950'
                          : 'bg-amber-50 border-amber-300 text-amber-950'
                      }`}
                    >
                      <div className="font-bold flex items-center justify-between gap-2 flex-wrap">
                        <span className="flex items-center gap-1.5">
                          <Banknote className="w-4 h-4 shrink-0" />
                          <span>
                            {isProofRejected
                              ? isCashDelivery
                                ? 'Atenção: Entrega em Numerário foi RECUSADA pela Tesouraria'
                                : 'Atenção: Comprovativo da Taxa de Inscrição foi REJEITADO pela Tesouraria'
                              : isProofPending
                              ? isCashDelivery
                                ? 'Aviso Financeiro: Entrega em Numerário aguarda confirmação presencial do Tesoureiro'
                                : 'Aviso Financeiro: Comprovativo da Taxa aguarda conferência da Tesouraria'
                              : 'Aviso: Candidato optou por «Pagar Depois» na Taxa de Inscrição'}
                          </span>
                        </span>
                        {(linkedProof?.attachmentBase64 || feeReported?.attachmentBase64) && (
                          <button
                            type="button"
                            onClick={() =>
                              setViewingDocument({
                                title: `Comprovativo · ${approvingEnrollment.fullName}`,
                                fileName:
                                  linkedProof?.attachmentFileName ||
                                  feeReported?.attachmentFileName ||
                                  `Comprovativo-${approvingEnrollment.protocolNumber}`,
                                base64: linkedProof?.attachmentBase64 || feeReported?.attachmentBase64 || '',
                                subtitle: `Protocolo ${approvingEnrollment.protocolNumber}`,
                              })
                            }
                            className="px-2 py-1 text-[10px] font-bold bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 rounded inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Ver Comprovativo</span>
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] leading-relaxed">
                        {isProofRejected
                          ? state.settings.enrollmentConfig?.enrollmentFeeEnabled &&
                            state.settings.enrollmentConfig?.enrollmentFeeRequired
                            ? `Motivo registado: "${linkedProof?.rejectionReason || 'Não especificado'}". Como a taxa de inscrição é obrigatória, ao confirmar a validação da Secretaria esta inscrição será encaminhada ao Diretor para decisão definitiva.`
                            : `Motivo registado: "${linkedProof?.rejectionReason || 'Não especificado'}". Confirme se o candidato já regularizou antes de aprovar.`
                          : isProofPending
                          ? state.settings.enrollmentConfig?.enrollmentFeeEnabled &&
                            state.settings.enrollmentConfig?.enrollmentFeeRequired
                            ? isCashDelivery
                              ? 'O candidato marcou entrega presencial em numerário e o Tesoureiro ainda não confirmou o recebimento em "Comprovativos Reportados". Após a sua validação, a inscrição aguardará em Aguardando Tesouraria até o Tesoureiro confirmar a entrega do dinheiro.'
                              : 'Como a taxa de inscrição é obrigatória e o comprovativo ainda aguarda conferência em "Comprovativos Reportados", após a sua aprovação a inscrição aguardará a validação do Tesoureiro antes de concluir o registo.'
                            : 'O comprovativo enviado pelo candidato ainda está pendente de validação pelo Tesoureiro. Ao validar, o comprovativo permanecerá vinculado automaticamente ao novo membro.'
                          : `Valor previsto: ${formatKz(feeReported?.amountInCents ?? state.settings.enrollmentConfig?.enrollmentFeeAmountInCents ?? 0)}. A cobrança ficará registada na ficha do membro para regularização posterior na Tesouraria.`}
                      </p>
                    </div>
                  )}

                  {dupInfo?.hasAnyMatch && (
                    <div
                      className={`p-3 rounded-lg border space-y-2 ${
                        dupInfo.hasReentryCandidate
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-950'
                          : 'bg-rose-50 border-rose-300 text-rose-950'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        {dupInfo.hasReentryCandidate ? (
                          <RotateCcw className="w-4 h-4 text-indigo-700 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
                        )}
                        <span>
                          {dupInfo.hasReentryCandidate
                            ? 'Membro antigo encontrado: considere concluir como Reingresso'
                            : 'Atenção: Possível duplicado detetado no cadastro'}
                        </span>
                      </div>
                      {dupInfo.memberMatches.map((match) => (
                        <div
                          key={match.member.id}
                          className="p-2 bg-white/90 rounded border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="text-[11px]">
                            <strong>{match.member.fullName}</strong> ({match.member.manualNumber} · {match.member.status}) —{' '}
                            {match.matchReasons.join(', ')}
                          </div>
                          {match.isReentryCandidate && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = reactivateMemberFromEnrollment(
                                  approvingEnrollment.id,
                                  match.member.id,
                                  {
                                    category: approveEnrollmentForm.category,
                                    unitOrTeam: approveEnrollmentForm.unitOrTeam,
                                    documentationStatus: approveEnrollmentForm.documentationStatus,
                                    missingDocumentsNote: approveEnrollmentForm.missingDocumentsNote,
                                    reason:
                                      approveEnrollmentForm.reason ||
                                      `Reingresso concluído na ficha existente ${match.member.manualNumber}`,
                                  }
                                );
                                if (res.success && res.pendingTreasury) {
                                  setApprovingEnrollment(null);
                                  setViewingEnrollment(null);
                                  showFeedback(
                                    'success',
                                    `Reingresso aprovado pela Secretaria! Aguarda agora a validação do comprovativo da taxa pela Tesouraria.`
                                  );
                                } else if (res.success && res.pendingDirector) {
                                  setApprovingEnrollment(null);
                                  setViewingEnrollment(null);
                                  showFeedback(
                                    'success',
                                    `Reingresso aprovado pela Secretaria, mas com comprovativo recusado pela Tesouraria. Encaminhado para decisão definitiva do Diretor.`
                                  );
                                } else if (res.success && res.member) {
                                  setApprovingEnrollment(null);
                                  setViewingEnrollment(null);
                                  showFeedback(
                                    'success',
                                    `Reingresso concluído! Ficha existente de "${res.member.fullName}" (${res.member.manualNumber}) reativada.`,
                                    res.certificate
                                  );
                                } else {
                                  showFeedback('error', res.error || 'Erro ao concluir reingresso.');
                                }
                              }}
                              className="px-2.5 py-1 text-[10px] font-bold bg-indigo-800 hover:bg-indigo-900 text-white rounded inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Concluir como Reingresso</span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              );
            })()}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nº de Matrícula Oficial</label>
                <input
                  type="text"
                  value={approveEnrollmentForm.manualNumber}
                  readOnly
                  disabled
                  className="w-full p-2 border border-slate-200 rounded font-mono font-bold bg-slate-100 text-blue-900 cursor-not-allowed"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Categoria</label>
                <select
                  value={approveEnrollmentForm.category}
                  onChange={(e) =>
                    setApproveEnrollmentForm({ ...approveEnrollmentForm, category: e.target.value as MemberCategory })
                  }
                  className="w-full p-2 border border-slate-200 rounded bg-white"
                >
                  <option value="embaixador">Embaixador</option>
                  <option value="lider">Líder</option>
                  <option value="aspirante">Aspirante</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Equipa</label>
                <select
                  value={approveEnrollmentForm.unitOrTeam}
                  onChange={(e) => setApproveEnrollmentForm({ ...approveEnrollmentForm, unitOrTeam: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded bg-white"
                >
                  <option value="">Sem Equipa</option>
                  {state.settings.units.map((u) => {
                    const stats = unitOccupancyStats.byName.get(u.name);
                    return (
                      <option key={u.id} value={u.name}>
                        {u.name} ({stats?.total || 0} ativo(s))
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {unitOccupancyStats.items.length > 0 && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                    <Building className="w-3.5 h-3.5 text-blue-900" />
                    <span>Lotação Atual das Equipas (Clique para selecionar)</span>
                  </span>
                  {unitOccupancyStats.lowestUnitName && (
                    <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                      Sugerida: {unitOccupancyStats.lowestUnitName} ({unitOccupancyStats.minCount})
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {unitOccupancyStats.items.map((u) => {
                    const isSelected = approveEnrollmentForm.unitOrTeam === u.name;
                    const isLowest = u.total === unitOccupancyStats.minCount;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setApproveEnrollmentForm({ ...approveEnrollmentForm, unitOrTeam: u.name })}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] transition-colors cursor-pointer text-left ${
                          isSelected
                            ? 'bg-blue-900 text-white border-blue-900 font-bold'
                            : isLowest
                            ? 'bg-emerald-50 text-emerald-950 border-emerald-300 hover:bg-emerald-100 font-semibold'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <div>
                          {u.name}: <strong>{u.total}</strong> ativo(s)
                        </div>
                        <div className={`text-[9px] ${isSelected ? 'text-blue-100' : 'text-slate-500'}`}>
                          {u.male}M · {u.female}F {isLowest ? '· Menor lotação' : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
              <label className="block font-semibold text-slate-800">
                Situação Documental na Secretaria
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setApproveEnrollmentForm({
                      ...approveEnrollmentForm,
                      documentationStatus: 'regularizado',
                      missingDocumentsNote: '',
                    })
                  }
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    approveEnrollmentForm.documentationStatus === 'regularizado'
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-bold'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span>Regularizado</span>
                  </div>
                  <p className="text-[10px] font-normal opacity-80 mt-0.5">
                    Documentação completa e conforme
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setApproveEnrollmentForm({
                      ...approveEnrollmentForm,
                      documentationStatus: 'falta_documento',
                    })
                  }
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    approveEnrollmentForm.documentationStatus === 'falta_documento'
                      ? 'bg-amber-50 border-amber-400 text-amber-950 font-bold'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span>Falta de Documento</span>
                  </div>
                  <p className="text-[10px] font-normal opacity-80 mt-0.5">
                    Registar documento pendente na Secretaria
                  </p>
                </button>
              </div>
              {approveEnrollmentForm.documentationStatus === 'falta_documento' && (
                <div>
                  <label className="block font-semibold text-amber-900 dark:text-amber-200 mb-1">
                    Especifique o(s) documento(s) em falta <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Falta cópia do B.I. e 2 fotografias tipo passe"
                    value={approveEnrollmentForm.missingDocumentsNote}
                    onChange={(e) =>
                      setApproveEnrollmentForm({
                        ...approveEnrollmentForm,
                        missingDocumentsNote: e.target.value,
                      })
                    }
                    className="w-full p-2 border border-amber-300 dark:border-amber-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
                    required
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Observação da Secretaria (Opcional)</label>
              <input
                type="text"
                placeholder="Ex: Ficha conferida e validada pela Secretaria"
                value={approveEnrollmentForm.reason}
                onChange={(e) => setApproveEnrollmentForm({ ...approveEnrollmentForm, reason: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setApprovingEnrollment(null)}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs flex items-center gap-1.5"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Confirmar Validação</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: Recusar Solicitação de Inscrição */}
      {rejectingEnrollment && (
        <Modal
          isOpen={Boolean(rejectingEnrollment)}
          onClose={() => {
            setRejectingEnrollment(null);
            setRejectEnrollmentReason('');
          }}
          title={`Recusar Inscrição: ${rejectingEnrollment.fullName}`}
          description={`Protocolo ${rejectingEnrollment.protocolNumber} — Indique o motivo da não autorização.`}
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Motivo / Justificação <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                placeholder="Ex: Dados de B.I. incorretos / Candidato fora da faixa etária (mínimo 3 caracteres)"
                value={rejectEnrollmentReason}
                onChange={(e) => setRejectEnrollmentReason(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setRejectingEnrollment(null);
                  setRejectEnrollmentReason('');
                }}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={rejectEnrollmentReason.trim().length < 3}
                onClick={handleConfirmRejectEnrollment}
                className="px-4 py-1.5 font-bold text-white bg-rose-700 hover:bg-rose-800 disabled:opacity-40 rounded shadow-xs flex items-center gap-1.5"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Confirmar Recusa</span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: Analisar Alterações de Reconfirmação pela Secretaria */}
      {inspectingReconfReview && (
        <Modal
          isOpen={Boolean(inspectingReconfReview)}
          onClose={() => setInspectingReconfReview(null)}
          title={`Análise de Reconfirmação: ${inspectingReconfReview.memberName}`}
          description={`Pedido ${inspectingReconfReview.id} · Matrícula ${inspectingReconfReview.memberManualNumber} · Compare os dados anteriores com os propostos.`}
          maxWidth="2xl"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div>
                  Submetido em: <strong>{formatDateTimeAO(inspectingReconfReview.submittedAt)}</strong>
                </div>
                <div>
                  Alterações detetadas: <strong>{inspectingReconfReview.changedFields.length}</strong>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded text-[11px] font-bold border ${
                  inspectingReconfReview.status === 'pendente'
                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                    : inspectingReconfReview.status === 'validado'
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                    : 'bg-rose-50 text-rose-900 border-rose-200'
                }`}
              >
                {inspectingReconfReview.status === 'pendente'
                  ? 'Aguarda Decisão da Secretaria'
                  : inspectingReconfReview.status === 'validado'
                  ? 'Validado'
                  : 'Rejeitado'}
              </span>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
                    <th className="py-2.5 px-3">Campo</th>
                    <th className="py-2.5 px-3">Antes (Atual na Ficha)</th>
                    <th className="py-2.5 px-3">Depois (Proposto na Reconfirmação)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inspectingReconfReview.changedFields.map((ch) => (
                    <tr key={ch.field}>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">{ch.label}</td>
                      <td className="py-2.5 px-3 text-slate-500 line-through">{ch.beforeValue}</td>
                      <td className="py-2.5 px-3 font-bold text-blue-900">{ch.afterValue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {(inspectingReconfReview.proposedData.biDocumentBase64 ||
              inspectingReconfReview.proposedData.photoDocumentBase64 ||
              (inspectingReconfReview.proposedData.newAttachedDocuments || []).length > 0) && (
              <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-lg space-y-2">
                <div className="font-bold text-blue-950">Documentos na Reconfirmação</div>
                <div className="flex flex-wrap gap-2">
                  {inspectingReconfReview.proposedData.biDocumentBase64 && (
                    <button
                      type="button"
                      onClick={() =>
                        setViewingDocument({
                          title: `B.I. Proposto (${inspectingReconfReview.memberName})`,
                          fileName:
                            inspectingReconfReview.proposedData.biDocumentFileName || 'bi-reconfirmacao',
                          base64: inspectingReconfReview.proposedData.biDocumentBase64 || '',
                        })
                      }
                      className="px-2.5 py-1 bg-white hover:bg-blue-50 border border-blue-200 text-blue-900 font-semibold rounded inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver B.I. ({inspectingReconfReview.proposedData.biDocumentFileName || 'Anexo'})</span>
                    </button>
                  )}
                  {inspectingReconfReview.proposedData.photoDocumentBase64 && (
                    <button
                      type="button"
                      onClick={() =>
                        setViewingDocument({
                          title: `Fotografia Proposta (${inspectingReconfReview.memberName})`,
                          fileName:
                            inspectingReconfReview.proposedData.photoDocumentFileName || 'foto-reconfirmacao',
                          base64: inspectingReconfReview.proposedData.photoDocumentBase64 || '',
                        })
                      }
                      className="px-2.5 py-1 bg-white hover:bg-blue-50 border border-blue-200 text-blue-900 font-semibold rounded inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver Fotografia</span>
                    </button>
                  )}
                  {(inspectingReconfReview.proposedData.newAttachedDocuments || []).map((docItem, idx) => (
                    <button
                      key={`${docItem.fileName}-${idx}`}
                      type="button"
                      onClick={() =>
                        setViewingDocument({
                          title: docItem.title || docItem.fileName,
                          fileName: docItem.fileName,
                          base64: docItem.base64,
                        })
                      }
                      className="px-2.5 py-1 bg-white hover:bg-blue-50 border border-blue-200 text-blue-900 font-semibold rounded inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{docItem.title || docItem.fileName}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {inspectingReconfReview.status !== 'pendente' && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] space-y-1">
                <div>
                  <strong>Analisado por:</strong> {inspectingReconfReview.reviewedByName || 'Secretaria'}{' '}
                  {inspectingReconfReview.reviewedAt ? `em ${formatDateTimeAO(inspectingReconfReview.reviewedAt)}` : ''}
                </div>
                {inspectingReconfReview.decisionReason && (
                  <div>
                    <strong>Justificação / Observação:</strong> {inspectingReconfReview.decisionReason}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setInspectingReconfReview(null)}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900 font-semibold"
              >
                Fechar
              </button>
              {inspectingReconfReview.status === 'pendente' && canReviewReconfirmations && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const target = inspectingReconfReview;
                      setInspectingReconfReview(null);
                      setRejectingReconfReview(target);
                      setRejectReconfReviewReason('');
                    }}
                    className="px-3.5 py-1.5 font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg inline-flex items-center gap-1.5"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Rejeitar Alterações</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const res = approveMemberReconfirmationRequest(inspectingReconfReview.id);
                      if (res.success) {
                        setInspectingReconfReview(null);
                        showFeedback(
                          'success',
                          `Alterações da reconfirmação de ${inspectingReconfReview.memberName} validadas e aplicadas.`,
                          res.certificate
                        );
                      } else {
                        showFeedback('error', res.error || 'Erro ao validar alterações.');
                      }
                    }}
                    className="px-4 py-1.5 font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg inline-flex items-center gap-1.5"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>Validar e Aplicar Dados</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: Rejeitar Alterações de Reconfirmação pela Secretaria */}
      {rejectingReconfReview && (
        <Modal
          isOpen={Boolean(rejectingReconfReview)}
          onClose={() => {
            setRejectingReconfReview(null);
            setRejectReconfReviewReason('');
          }}
          title={`Rejeitar Alterações: ${rejectingReconfReview.memberName}`}
          description={`Pedido ${rejectingReconfReview.id} — Indique o motivo da rejeição. Os dados originais do membro serão mantidos.`}
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Justificação da Rejeição pela Secretaria <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                placeholder="Ex: Documento anexado ilegível ou número de B.I. divergente (mínimo 3 caracteres)"
                value={rejectReconfReviewReason}
                onChange={(e) => setRejectReconfReviewReason(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setRejectingReconfReview(null);
                  setRejectReconfReviewReason('');
                }}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={rejectReconfReviewReason.trim().length < 3}
                onClick={() => {
                  const res = rejectMemberReconfirmationRequest(
                    rejectingReconfReview.id,
                    rejectReconfReviewReason
                  );
                  if (res.success) {
                    setRejectingReconfReview(null);
                    setRejectReconfReviewReason('');
                    showFeedback(
                      'success',
                      `Alterações da reconfirmação de ${rejectingReconfReview.memberName} rejeitadas. Os dados originais foram preservados.`
                    );
                  } else {
                    showFeedback('error', res.error || 'Erro ao rejeitar alterações.');
                  }
                }}
                className="px-4 py-1.5 font-bold text-white bg-rose-700 hover:bg-rose-800 disabled:opacity-40 rounded shadow-xs inline-flex items-center gap-1.5"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Confirmar Rejeição</span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 2: Dossiê 360º do Membro (Dados & Saúde, Formação, Assiduidade, Quotas & Histórico) */}
      <MemberDossierModal
        member={
          selectedMember && !isArchiveOpen
            ? state.members.find((m) => m.id === selectedMember.id) || selectedMember
            : null
        }
        canEdit={canEdit}
        canEditCategory={canEditCategory}
        onClose={() => setSelectedMember(null)}
        onOpenCard={(m) => setCardMember(m)}
        onOpenEdit={(m) => handleOpenEdit(m)}
        onPrintDocument={(doc) => setPrintedDossierDoc(doc)}
        onFeedback={showFeedback}
      />

      {/* MODAL 3: Solicitação Formal de Arquivamento à Direção (Req 2.1) */}
      {selectedMember && isArchiveOpen && (
        <Modal
          isOpen={isArchiveOpen}
          onClose={() => {
            setIsArchiveOpen(false);
            setArchiveReason('');
          }}
          title={`Solicitar Arquivamento: ${selectedMember.fullName}`}
          description="Fluxo formal de solicitação com validação prévia obrigatória pela Direção."
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded text-amber-900 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-800" />
                <span>Procedimento Institucional de Autorização</span>
              </p>
              <p className="text-[11px] leading-relaxed">
                A submissão deste formulário cria um pedido de autorização pendente para a Direção. O membro continua ativo e operacional no sistema até aprovação e execução formal da operação.
              </p>
            </div>

            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 font-mono text-[11px] space-y-1">
              <div>Identificador Único: <strong>{selectedMember.id}</strong></div>
              <div>Nº de Matrícula: <strong>{selectedMember.manualNumber}</strong></div>
              <div>Nome: <strong>{selectedMember.fullName}</strong></div>
              <div>Categoria: <strong>{selectedMember.category.toUpperCase()}</strong></div>
            </div>

            {(() => {
              const linkedForArchive = findLinkedUserAccountsForMember(state.users, selectedMember);
              if (linkedForArchive.length === 0) return null;
              return (
                <div className="p-3 bg-slate-50 border border-slate-200 text-slate-800 rounded-xl space-y-1">
                  <p className="font-bold text-[11px] flex items-center gap-1.5 text-slate-900">
                    <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span>Conta(s) de Login Vinculada(s) ({linkedForArchive.length})</span>
                  </p>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Quando o arquivamento for executado, a(s) conta(s) abaixo será(ão) <strong>desativada(s) automaticamente</strong> até que a ficha seja desarquivada:
                  </p>
                  <ul className="space-y-1 pt-0.5">
                    {linkedForArchive.map((acc) => (
                      <li key={acc.id} className="font-mono text-[11px] bg-white px-2 py-1 rounded border border-slate-200">
                        {acc.name} ({acc.email})
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })()}

            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Motivo fundamentado do arquivamento <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                placeholder="Ex: Pedido formal de transferência para outra congregação / Mudança de província (mínimo 5 caracteres)"
                value={archiveReason}
                onChange={(e) => setArchiveReason(e.target.value)}
                className="w-full p-2.5 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-900 text-xs"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setIsArchiveOpen(false);
                  setArchiveReason('');
                }}
                className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={archiveReason.trim().length < 5}
                onClick={handleArchiveSubmitRequest}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 disabled:opacity-40 rounded shadow-xs flex items-center gap-1.5"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Submeter Pedido à Direção</span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: Eliminação Definitiva ou Solicitação à Direção (Req 2.1 & 2.4 + Eliminação automática da conta vinculada) */}
      {memberToDelete && (() => {
        const linkedAccounts = findLinkedUserAccountsForMember(state.users, memberToDelete);
        return (
          <Modal
            isOpen={Boolean(memberToDelete)}
            onClose={() => {
              setMemberToDelete(null);
              setDeleteReason('');
            }}
            title={
              canDirectDeleteMember
                ? `Eliminar Membro Definitivamente: ${memberToDelete.fullName}`
                : `Solicitar Eliminação Definitiva: ${memberToDelete.fullName}`
            }
            description={
              canDirectDeleteMember
                ? 'A ficha do membro e qualquer conta de acesso vinculada serão eliminadas sem necessidade de autorização prévia do administrador.'
                : 'Fluxo formal de autorização prévia da Direção com preservação de registos financeiros.'
            }
            maxWidth="md"
          >
            <div className="space-y-4 text-xs">
              <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-950 dark:text-rose-100 rounded-xl space-y-2">
                <p className="font-bold text-xs text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0" />
                  <span>
                    {canDirectDeleteMember
                      ? 'Eliminação Definitiva & Salvaguarda Contabilística'
                      : 'Salvaguarda e Autorização Prévia da Direção'}
                  </span>
                </p>
                <p className="leading-relaxed">
                  {canDirectDeleteMember ? (
                    <>
                      A eliminação remove permanentemente a ficha do membro. Todos os recibos emitidos, quotas liquidadas e documentos oficiais <strong>são preservados permanentemente</strong> para auditoria.
                    </>
                  ) : (
                    <>
                      A solicitação criará um pedido de autorização pendente na Direção. Após aprovação e execução (pela Secretaria ou Direção), os recibos e documentos oficiais <strong>são preservados permanentemente</strong> para auditoria.
                    </>
                  )}
                </p>
                <div className="bg-white/80 dark:bg-slate-900/80 p-2 rounded border border-rose-200 dark:border-rose-800 font-mono text-[11px] text-slate-800 dark:text-slate-100">
                  Membro: <strong>{memberToDelete.fullName}</strong> · Nº: <strong>{memberToDelete.manualNumber}</strong> · ID: <strong>{memberToDelete.id}</strong>
                </div>
              </div>

              {linkedAccounts.length > 0 && (
                <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-100 rounded-xl space-y-1.5">
                  <p className="font-bold text-xs flex items-center gap-1.5 text-amber-900 dark:text-amber-200">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>Conta(s) de Acesso Vinculada(s) Detetada(s) ({linkedAccounts.length})</span>
                  </p>
                  <p className="leading-relaxed text-[11px]">
                    Com a eliminação deste membro, a(s) conta(s) abaixo será(ão) <strong>eliminada(s) automaticamente em simultâneo</strong>, sem necessidade de autorização prévia do Administrador Técnico:
                  </p>
                  <ul className="space-y-1 pt-1">
                    {linkedAccounts.map((acc) => (
                      <li
                        key={acc.id}
                        className="font-mono text-[11px] bg-white/80 dark:bg-slate-900/80 px-2 py-1 rounded border border-amber-200 dark:border-amber-800 text-slate-800 dark:text-slate-100"
                      >
                        {acc.name} ({acc.email}) · {ROLE_LABELS[acc.role]?.label || acc.role}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">
                  Motivo fundamentado da eliminação <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  placeholder="Ex: Duplicação de registo comprovada por certidão / Cancelamento definitivo de admissão (mínimo 5 caracteres)"
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg text-xs focus:ring-2 focus:ring-rose-500"
                  required
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setMemberToDelete(null);
                    setDeleteReason('');
                  }}
                  className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                >
                  Cancelar
                </button>
                {canDirectDeleteMember ? (
                  <>
                    {isSecretary && !isDirector && !isAdmin && (
                      <button
                        type="button"
                        disabled={deleteReason.trim().length < 5}
                        onClick={handleDeleteSubmitRequest}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 rounded transition-colors"
                      >
                        Submeter Pedido à Direção
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={deleteReason.trim().length < 5}
                      onClick={handleDirectDeleteMember}
                      className="px-4 py-1.5 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 disabled:opacity-40 rounded shadow-xs flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>
                        {linkedAccounts.length > 0
                          ? 'Eliminar Membro e Conta Vinculada'
                          : 'Eliminar Membro Definitivamente'}
                      </span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={deleteReason.trim().length < 5}
                    onClick={handleDeleteSubmitRequest}
                    className="px-4 py-1.5 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 disabled:opacity-40 rounded shadow-xs flex items-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Submeter Pedido de Eliminação à Direção</span>
                  </button>
                )}
              </div>
            </div>
          </Modal>
        );
      })()}

      {/* MODAL: Rejeição de Pedido de Autorização com Justificação Obrigatória (Req 2.2) */}
      {rejectingReq && (
        <Modal
          isOpen={Boolean(rejectingReq)}
          onClose={() => {
            setRejectingReq(null);
            setRejectJustification('');
          }}
          title={`Rejeitar Pedido: ${rejectingReq.operationType === 'eliminacao' ? 'Eliminação' : 'Arquivamento'}`}
          description="Indique formalmente a fundamentação da Direção para a rejeição do pedido."
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1 font-mono text-[11px]">
              <div>Membro Alvo: <strong>{rejectingReq.targetMemberName}</strong> (Nº {rejectingReq.targetMemberManualNumber || 'S/N'})</div>
              <div>Solicitado por: <strong>{rejectingReq.requestedByName}</strong> ({rejectingReq.requestedByRole})</div>
              <div>Motivo Inicial: <em>"{rejectingReq.reason}"</em></div>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Justificação fundamentada da rejeição <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                placeholder="Ex: Falta de documentação comprovativa / Decisão do plenário de manter o membro ativo (mínimo 3 caracteres)"
                value={rejectJustification}
                onChange={(e) => setRejectJustification(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-rose-500"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setRejectingReq(null);
                  setRejectJustification('');
                }}
                className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={rejectJustification.trim().length < 3}
                onClick={handleRejectConfirm}
                className="px-4 py-1.5 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 disabled:opacity-40 rounded shadow-xs flex items-center gap-1.5"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Confirmar Rejeição Formal</span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 4: Renovação Anual em Lote */}
      <Modal
        isOpen={isBatchRenewalOpen}
        onClose={() => setIsBatchRenewalOpen(false)}
        title={`Renovação Anual de Matrículas - Ano Fiscal ${state.settings.currentYear}`}
        description="Atualização coletiva de membros ativos sem alterar histórico de anos anteriores nem duplicar cobranças."
        maxWidth="lg"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3 bg-blue-50 border border-blue-200 text-blue-950 rounded">
            <p className="font-bold">Regras de Integridade de Renovação:</p>
            <ul className="list-disc list-inside mt-1 space-y-1 text-slate-700">
              <li>Não liquida dívidas de anos passados automaticamente.</li>
              <li>Não duplica cobranças já existentes.</li>
              <li>Preserva os anos anteriores no histórico de auditoria.</li>
            </ul>
          </div>

          <div>
            <h5 className="font-bold text-slate-800 mb-2">
              Membros Elegíveis para Renovação:
            </h5>
            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded">
              {state.members
                .filter((m) => m.status === 'ativo' && m.annualRenewalYear < state.settings.currentYear)
                .map((m) => (
                  <div key={m.id} className="p-2.5 flex items-center justify-between">
                    <div>
                      <span className="font-semibold text-slate-900">{m.fullName}</span>
                      <span className="text-slate-500 text-[11px] ml-2 font-mono">({m.manualNumber})</span>
                    </div>
                    <span className="text-amber-800 font-medium">Ano atual: {m.annualRenewalYear}</span>
                  </div>
                ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              onClick={() => setIsBatchRenewalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              Cancelar
            </button>
            <button
              onClick={handleBatchRenewalConfirm}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs"
            >
              Executar Renovação Autorizada
            </button>
          </div>
        </div>
      </Modal>

      {/* MODAL: Gestão de Equipas e Atribuição de Membros */}
      <Modal
        isOpen={isUnitsModalOpen}
        onClose={() => setIsUnitsModalOpen(false)}
        title="Gestão de Equipas e Inserção de Membros"
        description="Todas as equipas são iguais e podem acolher Aspirantes, Líderes e Embaixadores (com exceção da Direção do Clube: Diretor, Diretor-associado e Secretário)."
        maxWidth="2xl"
      >
        <div className="space-y-6 text-xs">
          {/* Notificação de Sucesso ou Erro */}
          {unitFeedback && (
            <div
              className={`p-3 rounded-lg flex items-center justify-between gap-2 border ${
                unitFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <div className="flex items-center gap-2">
                {unitFeedback.type === 'success' ? (
                  <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span className="font-medium">{unitFeedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setUnitFeedback(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Formulário de Criação / Edição de Equipa */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!unitForm.name.trim()) {
                setUnitFeedback({ type: 'error', message: 'O nome da equipa é obrigatório.' });
                return;
              }

              if (editingUnitId) {
                const res = updateUnit(editingUnitId, unitForm.name, unitForm.leaderUserId || undefined);
                if (res.success) {
                  setEditingUnitId(null);
                  setUnitForm({ name: '', leaderUserId: '' });
                  setUnitFeedback({ type: 'success', message: 'Equipa atualizada com sucesso!' });
                } else {
                  setUnitFeedback({ type: 'error', message: res.error || 'Erro ao atualizar equipa.' });
                }
              } else {
                const res = addUnit(unitForm.name, unitForm.leaderUserId || undefined);
                if (res.success) {
                  setUnitForm({ name: '', leaderUserId: '' });
                  setUnitFeedback({ type: 'success', message: 'Nova equipa criada com sucesso no Clube de Embaixadores!' });
                } else {
                  setUnitFeedback({ type: 'error', message: res.error || 'Erro ao criar equipa.' });
                }
              }
            }}
            className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
          >
            <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
              <Building className="w-4 h-4 text-blue-900" />
              <span>{editingUnitId ? 'Editar Equipa Existente' : 'Criar Nova Equipa'}</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Nome da Equipa</label>
                <input
                  type="text"
                  placeholder="Ex: Equipa Águias"
                  value={unitForm.name}
                  onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded bg-white focus:ring-1 focus:ring-blue-900"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Líder Vinculado (Conta Ativa)</label>
                <select
                  value={unitForm.leaderUserId}
                  onChange={(e) => setUnitForm({ ...unitForm, leaderUserId: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded bg-white focus:ring-1 focus:ring-blue-900"
                >
                  <option value="">Sem líder atribuído</option>
                  {state.users
                    .filter((u) => u.active && u.role !== 'admin_tecnico')
                    .map((usr) => (
                      <option key={usr.id} value={usr.id}>
                        {usr.name} ({ROLE_LABELS[usr.role]?.label || usr.role})
                      </option>
                    ))}
                </select>
                <p className="text-[10px] text-slate-500 mt-1 leading-tight">
                  * A liderança de equipa não altera a categoria do membro (permanece como Embaixador/Aspirante). Para promover a Líder, edite a categoria na gestão de membros.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              {editingUnitId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingUnitId(null);
                    setUnitForm({ name: '', leaderUserId: '' });
                  }}
                  className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
                >
                  Cancelar Edição
                </button>
              )}
              <button
                type="submit"
                className="px-4 py-1.5 font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs transition-colors"
              >
                {editingUnitId ? 'Guardar Alterações da Equipa' : 'Criar Equipa no Clube'}
              </button>
            </div>
          </form>

          {/* Lista de Equipas Atuais e Inserção de Membros */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 flex items-center justify-between">
              <span>Equipas Registadas e Membros Atribuídos:</span>
              <span className="text-[11px] text-slate-500 font-normal">
                {state.settings.units.length} equipas configuradas
              </span>
            </h4>

            {state.settings.units.length === 0 ? (
              <div className="p-6 text-center text-slate-500 bg-slate-50 border border-slate-200 rounded-xl">
                Nenhuma equipa registada ainda. Crie a primeira equipa acima.
              </div>
            ) : (
              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {state.settings.units.map((unit) => {
                  const leaderUser = state.users.find((u) => u.id === unit.leaderUserId);
                  const teamMembers = state.members.filter(
                    (m) => m.unitOrTeam === unit.name && m.status === 'ativo'
                  );
                  const embaixadores = teamMembers.filter((m) => m.category === 'embaixador').length;
                  const lideres = teamMembers.filter((m) => m.category === 'lider').length;
                  const aspirantes = teamMembers.filter((m) => m.category === 'aspirante').length;
                  const isExpanded = expandedUnitId === unit.id;
                  const availableToAdd = state.members.filter(
                    (m) => m.status === 'ativo' && m.unitOrTeam !== unit.name && !isDirectionMember(m, state.users)
                  );

                  return (
                    <div
                      key={unit.id}
                      className="border border-slate-200 rounded-xl bg-white overflow-hidden shadow-2xs"
                    >
                      {/* Topo do Card da Equipa */}
                      <div className="p-3.5 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-black text-slate-900 text-sm">{unit.name}</span>
                          </div>

                          <p className="text-[11px] text-slate-600 mt-1">
                            Líder da Equipa: <strong className="text-slate-800">{leaderUser ? `${leaderUser.name} (${ROLE_LABELS[leaderUser.role]?.label || leaderUser.role})` : 'Nenhum líder vinculado'}</strong>
                          </p>

                          {/* Mistura de Categorias na Equipa */}
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] mt-2">
                            <span className="font-semibold text-slate-700">
                              {teamMembers.length} membro{teamMembers.length !== 1 ? 's' : ''}:
                            </span>
                            {embaixadores > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold border border-indigo-200 text-[10px]">
                                {embaixadores} Embaixador{embaixadores > 1 ? 'es' : ''}
                              </span>
                            )}
                            {lideres > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-bold border border-purple-200 text-[10px]">
                                {lideres} Líder{lideres > 1 ? 'es' : ''}
                              </span>
                            )}
                            {aspirantes > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-bold border border-amber-200 text-[10px]">
                                {aspirantes} Aspirante{aspirantes > 1 ? 's' : ''}
                              </span>
                            )}
                            {teamMembers.length === 0 && (
                              <span className="text-slate-400 italic">Sem membros inseridos</span>
                            )}
                          </div>
                        </div>

                        {/* Ações da Equipa */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setExpandedUnitId(isExpanded ? null : unit.id)}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors flex items-center gap-1 ${
                              isExpanded
                                ? 'bg-blue-900 text-white border-blue-900'
                                : 'bg-white text-blue-950 border-blue-200 hover:bg-blue-50'
                            }`}
                          >
                            <Users className="w-3.5 h-3.5" />
                            <span>{isExpanded ? 'Ocultar Membros' : `Ver / Inserir Membros (${teamMembers.length})`}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setEditingUnitId(unit.id);
                              setUnitForm({
                                name: unit.name,
                                leaderUserId: unit.leaderUserId || '',
                              });
                            }}
                            className="p-1.5 text-slate-500 hover:text-blue-900 hover:bg-slate-100 rounded transition-colors"
                            title="Editar Dados da Equipa"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const res = deleteUnit(unit.id);
                              if (res.success) {
                                setUnitFeedback({ type: 'success', message: `Equipa "${unit.name}" removida com sucesso.` });
                              } else {
                                setUnitFeedback({ type: 'error', message: res.error || 'Erro ao remover equipa.' });
                              }
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors"
                            title="Eliminar Equipa"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Painel Expandido: Lista de Membros e Inserção na Equipa */}
                      {isExpanded && (
                        <div className="p-4 space-y-4 bg-white border-t border-slate-100">
                          {/* Barra de Inserção de Novo Membro nesta Equipa */}
                          <div className="p-3 bg-blue-50/50 border border-blue-100 rounded-lg space-y-2">
                            <p className="font-bold text-blue-950 text-xs flex items-center gap-1.5">
                              <Plus className="w-3.5 h-3.5 text-blue-800" />
                              <span>Inserir Membro nesta Equipa (Secretaria & Direção)</span>
                            </p>
                            <div className="flex flex-col sm:flex-row items-center gap-2">
                              <select
                                value={memberToInsertId}
                                onChange={(e) => setMemberToInsertId(e.target.value)}
                                className="w-full sm:flex-1 p-2 border border-slate-200 rounded bg-white text-xs"
                              >
                                <option value="">Selecione um membro para inserir nesta equipa...</option>
                                {availableToAdd
                                  .sort((a, b) => a.fullName.localeCompare(b.fullName))
                                  .map((m) => (
                                    <option key={m.id} value={m.id}>
                                      [{m.category.toUpperCase()}] {m.fullName} ({m.manualNumber})
                                      {m.unitOrTeam ? ` (Atualmente em: ${m.unitOrTeam})` : ' (Sem Equipa)'}
                                    </option>
                                  ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!memberToInsertId) {
                                    setUnitFeedback({ type: 'error', message: 'Por favor selecione um membro na lista.' });
                                    return;
                                  }
                                  const res = assignMemberToUnit(memberToInsertId, unit.name);
                                  if (res.success) {
                                    setMemberToInsertId('');
                                    setUnitFeedback({ type: 'success', message: 'Membro inserido na equipa com sucesso!' });
                                  } else {
                                    setUnitFeedback({ type: 'error', message: res.error || 'Erro ao inserir membro.' });
                                  }
                                }}
                                className="w-full sm:w-auto px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white font-semibold rounded shadow-xs whitespace-nowrap text-xs flex items-center justify-center gap-1"
                              >
                                <UserPlus className="w-3.5 h-3.5" />
                                <span>Inserir na Equipa</span>
                              </button>
                            </div>
                          </div>

                          {/* Membros Atualmente na Equipa */}
                          <div>
                            <h5 className="font-bold text-slate-800 mb-2">
                              Membros Atualmente nesta Equipa ({teamMembers.length}):
                            </h5>
                            {teamMembers.length === 0 ? (
                              <p className="text-slate-400 italic py-2 text-center bg-slate-50 rounded-lg">
                                Esta equipa ainda não tem membros atribuídos. Utilize o campo acima para inserir membros.
                              </p>
                            ) : (
                              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                                {teamMembers.map((m) => (
                                  <div
                                    key={m.id}
                                    className="p-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors"
                                  >
                                    <div className="flex items-center gap-2">
                                      <span className="font-semibold text-slate-900">{m.fullName}</span>
                                      <span className="text-[10px] text-slate-500 font-mono">
                                        (Nº {m.manualNumber})
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                          m.category === 'embaixador'
                                            ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                            : m.category === 'lider'
                                            ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                                        }`}
                                      >
                                        {m.category === 'embaixador' ? 'Embaixador' : m.category === 'lider' ? 'Líder' : 'Aspirante'}
                                      </span>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        const res = assignMemberToUnit(m.id, undefined);
                                        if (res.success) {
                                          setUnitFeedback({ type: 'success', message: `Membro ${m.fullName} removido da equipa.` });
                                        }
                                      }}
                                      className="px-2 py-1 text-[11px] font-medium text-rose-700 hover:text-rose-900 hover:bg-rose-50 border border-rose-200 rounded transition-colors"
                                      title="Remover este membro da equipa"
                                    >
                                      Remover da Equipa
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end pt-3 border-t border-slate-100">
            <button
              onClick={() => setIsUnitsModalOpen(false)}
              className="px-4 py-2 font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-lg shadow-xs"
            >
              Concluir
            </button>
          </div>
        </div>
      </Modal>

      {/* MODAL: Editar Ficha de Membro (Secretário / Diretor / Admin) */}
      {editingMember && (
        <Modal
          isOpen={Boolean(editingMember)}
          onClose={() => setEditingMember(null)}
          title={`Editar Ficha de Membro: ${editingMember.fullName}`}
          description="Atualize os dados cadastrais e institucionais do membro."
          maxWidth="3xl"
        >
          <form onSubmit={handleEditSubmit} className="space-y-6">
            {editError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{editError}</span>
              </div>
            )}

            {/* Secção 1 */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 border-b border-slate-100 pb-1">
                1. Identificação Oficial
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-slate-700 font-semibold">Nº de Matrícula</label>
                    <button
                      type="button"
                      onClick={() => {
                        const gen = generateManualNumber(editFormData.identityCardNumber, editFormData.birthDate);
                        setEditFormData({ ...editFormData, manualNumber: gen });
                      }}
                      className="text-[10px] text-blue-900 hover:text-blue-700 font-bold underline cursor-pointer"
                      title="Gerar automaticamente segundo a fórmula EBX-XXXMMAA"
                    >
                      Gerar EBX-XXXMMAA
                    </button>
                  </div>
                  <input
                    type="text"
                    value={editFormData.manualNumber}
                    onChange={(e) => setEditFormData({ ...editFormData, manualNumber: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded font-mono font-bold bg-slate-50 text-blue-900 focus:ring-1 focus:ring-blue-900"
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-700 font-semibold mb-1">Nome Completo</label>
                  <input
                    type="text"
                    value={editFormData.fullName}
                    onChange={(e) => setEditFormData({ ...editFormData, fullName: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded font-semibold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Data de Nascimento</label>
                  <input
                    type="date"
                    value={editFormData.birthDate}
                    onChange={(e) => setEditFormData({ ...editFormData, birthDate: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded"
                    required
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Género</label>
                  <select
                    value={editFormData.gender}
                    onChange={(e) => setEditFormData({ ...editFormData, gender: e.target.value as 'M' | 'F' })}
                    className="w-full p-2 border border-slate-200 rounded"
                  >
                    <option value="M">Masculino</option>
                    <option value="F">Feminino</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">B.I. (Angola)</label>
                  <input
                    type="text"
                    value={editFormData.identityCardNumber}
                    onChange={(e) => setEditFormData({ ...editFormData, identityCardNumber: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded font-mono uppercase"
                    required
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Validade do B.I.</label>
                  <input
                    type="date"
                    value={editFormData.identityCardExpiryDate}
                    onChange={(e) => setEditFormData({ ...editFormData, identityCardExpiryDate: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded"
                  />
                  {evaluateIdentityCardValidity(editFormData.identityCardExpiryDate, nowTick).isExpired && (
                    <p className="text-[10px] font-bold text-rose-600 mt-1">
                      B.I. Expirado ({formatDateAO(editFormData.identityCardExpiryDate)})
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Secção 2 */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 border-b border-slate-100 pb-1">
                2. Contactos e Residência
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Telefone</label>
                  <input
                    type="tel"
                    value={editFormData.phone}
                    onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded"
                    required
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">E-mail</label>
                  <input
                    type="email"
                    value={editFormData.email}
                    onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Município / Bairro</label>
                  <input
                    type="text"
                    value={editFormData.address}
                    onChange={(e) => setEditFormData({ ...editFormData, address: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded"
                  />
                </div>
              </div>
            </div>

            {/* Secção 3 */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 border-b border-slate-100 pb-1">
                3. Enquadramento Institucional
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Categoria</label>
                  <select
                    value={editFormData.category}
                    onChange={(e) => setEditFormData({ ...editFormData, category: e.target.value as MemberCategory })}
                    className="w-full p-2 border border-slate-200 rounded bg-white"
                  >
                    <option value="embaixador">Embaixador</option>
                    <option value="lider">Líder</option>
                    <option value="aspirante">Aspirante</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Equipa</label>
                  {editingMember && isDirectionMember(editingMember, state.users) ? (
                    <div className="w-full p-2 border border-blue-200 rounded bg-blue-50 text-blue-900 font-bold text-xs flex items-center justify-between">
                      <span>Direção</span>
                      <span className="text-[10px] font-medium text-blue-700">Cargo de Direção</span>
                    </div>
                  ) : (
                    <select
                      value={editFormData.unitOrTeam}
                      onChange={(e) => setEditFormData({ ...editFormData, unitOrTeam: e.target.value })}
                      className="w-full p-2 border border-slate-200 rounded bg-white"
                    >
                      <option value="">Sem Equipa</option>
                      {state.settings.units.map((u) => (
                        <option key={u.id} value={u.name}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                {(editFormData.category === 'embaixador' || editFormData.category === 'lider') && (
                  <div className="sm:col-span-2 bg-amber-50/70 p-3 rounded-lg border border-amber-200">
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-amber-900 font-bold">
                        Data Oficial de Investidura ({editFormData.category === 'lider' ? 'Líder' : 'Embaixador'})
                      </label>
                      <span className="text-[10px] text-amber-800 font-medium">Exibida no Cartão Digital</span>
                    </div>
                    <input
                      type="date"
                      value={editFormData.investitureDate}
                      onChange={(e) => setEditFormData({ ...editFormData, investitureDate: e.target.value })}
                      className="w-full p-2 border border-amber-300 rounded focus:ring-1 focus:ring-amber-500 bg-white text-xs font-semibold"
                    />
                    <p className="text-[10px] text-amber-700 mt-1">
                      Indique a data da cerimónia oficial em que o membro/líder foi investido com o lenço/insígnia oficial.
                    </p>
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="block text-slate-700 font-semibold mb-1">
                    Curso Profissional / Área Académica (Opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Informática de Gestão, Enfermagem, Mecânica..."
                    value={editFormData.professionalCourse}
                    onChange={(e) => setEditFormData({ ...editFormData, professionalCourse: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded"
                  />
                </div>
              </div>
            </div>

            {/* Secção 4 */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 border-b border-slate-100 pb-1">
                4. Encarregado e Dados Médicos
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Nome do Encarregado</label>
                  <input
                    type="text"
                    value={editFormData.guardianName}
                    onChange={(e) => setEditFormData({ ...editFormData, guardianName: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Telefone do Encarregado</label>
                  <input
                    type="tel"
                    value={editFormData.guardianPhone}
                    onChange={(e) => setEditFormData({ ...editFormData, guardianPhone: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Grupo Sanguíneo <span className="text-slate-400 font-normal">(Opcional)</span>
                  </label>
                  <select
                    value={editFormData.bloodType}
                    onChange={(e) => setEditFormData({ ...editFormData, bloodType: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded bg-white"
                  >
                    <option value="">Não informado (Opcional)</option>
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-slate-700 font-semibold mb-1">Alergias ou Cuidados Médicos</label>
                  <input
                    type="text"
                    value={editFormData.allergiesOrMedicalNotes}
                    onChange={(e) => setEditFormData({ ...editFormData, allergiesOrMedicalNotes: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded"
                  />
                </div>
              </div>
            </div>

            {/* Secção 5: Documentos Anexados */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 border-b border-slate-100 pb-1 flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-blue-900" />
                <span>5. Documentos Anexados (B.I. e Fotografia)</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2">
                  <span className="block font-semibold text-slate-700">Bilhete de Identidade (B.I.)</span>
                  {editFormData.biDocumentBase64 ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-900 truncate">
                        <FileText className="w-3.5 h-3.5 text-blue-800 shrink-0" />
                        <span className="truncate">{editFormData.biDocumentFileName || 'Documento B.I.'}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setViewingDocument({
                              title: `Documento B.I. · ${editFormData.fullName}`,
                              fileName: editFormData.biDocumentFileName || `BI-${editFormData.manualNumber}`,
                              base64: editFormData.biDocumentBase64,
                            })
                          }
                          className="px-2 py-1 text-[11px] font-bold bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 rounded inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Visualizar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadDocumentFile(
                              editFormData.biDocumentBase64,
                              editFormData.biDocumentFileName || `BI-${editFormData.manualNumber}`
                            )
                          }
                          className="px-2 py-1 text-[11px] font-bold bg-blue-900 hover:bg-blue-800 text-white rounded inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>Baixar</span>
                        </button>
                        {(!editingMember?.biDocumentBase64 || canDeleteMemberUploads) && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditFormData((prev) => ({
                                ...prev,
                                biDocumentFileName: '',
                                biDocumentBase64: '',
                              }))
                            }
                            className="p-1 text-rose-600 hover:text-rose-800"
                            title="Remover anexo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-1.5 p-2.5 border border-dashed border-slate-300 rounded-lg hover:bg-white cursor-pointer text-[11px] font-semibold text-blue-900">
                      {isProcessingEditDoc === 'bi' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{isProcessingEditDoc === 'bi' ? 'A anexar...' : 'Anexar B.I. (PDF, Imagem, DOC)'}</span>
                      <input
                        type="file"
                        accept=".pdf,image/*,.doc,.docx,.odt,.rtf,.txt"
                        onChange={(e) => handleEditAttachmentUpload('bi', e)}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2">
                  <span className="block font-semibold text-slate-700">Fotografia do Membro</span>
                  {editFormData.photoDocumentBase64 ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-[11px] font-medium text-slate-900 truncate">
                        {editFormData.photoDocumentBase64.startsWith('data:image/') ? (
                          <img
                            src={editFormData.photoDocumentBase64}
                            alt="Fotografia"
                            className="w-6 h-6 rounded object-cover border border-slate-300 shrink-0"
                          />
                        ) : (
                          <ImageIcon className="w-3.5 h-3.5 text-blue-800 shrink-0" />
                        )}
                        <span className="truncate">{editFormData.photoDocumentFileName || 'Fotografia'}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setViewingDocument({
                              title: `Fotografia · ${editFormData.fullName}`,
                              fileName: editFormData.photoDocumentFileName || `Foto-${editFormData.manualNumber}`,
                              base64: editFormData.photoDocumentBase64,
                            })
                          }
                          className="px-2 py-1 text-[11px] font-bold bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 rounded inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Visualizar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadDocumentFile(
                              editFormData.photoDocumentBase64,
                              editFormData.photoDocumentFileName || `Foto-${editFormData.manualNumber}`
                            )
                          }
                          className="px-2 py-1 text-[11px] font-bold bg-blue-900 hover:bg-blue-800 text-white rounded inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>Baixar</span>
                        </button>
                        {(!editingMember?.photoDocumentBase64 || canDeleteMemberUploads) && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditFormData((prev) => ({
                                ...prev,
                                photoDocumentFileName: '',
                                photoDocumentBase64: '',
                              }))
                            }
                            className="p-1 text-rose-600 hover:text-rose-800"
                            title="Remover fotografia"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-1.5 p-2.5 border border-dashed border-slate-300 rounded-lg hover:bg-white cursor-pointer text-[11px] font-semibold text-blue-900">
                      {isProcessingEditDoc === 'photo' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ImageIcon className="w-3.5 h-3.5" />
                      )}
                      <span>{isProcessingEditDoc === 'photo' ? 'A anexar...' : 'Anexar Fotografia'}</span>
                      <input
                        type="file"
                        accept="image/*,.pdf,.doc,.docx,.odt,.rtf,.txt"
                        onChange={(e) => handleEditAttachmentUpload('photo', e)}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>
              {!canDeleteMemberUploads &&
                Boolean(editingMember?.biDocumentBase64 || editingMember?.photoDocumentBase64) && (
                  <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                    <Lock className="w-3 h-3 shrink-0" />
                    <span>
                      A exclusão de uploads já registados na ficha do membro só é permitida ao Diretor ou Secretário com permissão na grelha do Administrador.
                    </span>
                  </p>
                )}
              <p className="text-[11px] text-slate-500">
                Para anexar outros documentos adicionais (Autorizações, Comprovativos, Declarações), aceda também ao botão <strong>Ver Ficha</strong> do membro.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-sm"
              >
                Salvar Alterações
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: Definir Situação Documental na Secretaria (Regularizado vs Falta de Documento) */}
      {documentationMember && (
        <Modal
          isOpen={Boolean(documentationMember)}
          onClose={() => setDocumentationMember(null)}
          title={`Situação Documental: ${documentationMember.fullName}`}
          description={`Matrícula ${documentationMember.manualNumber} · Defina se o membro está regularizado ou com documentos em falta na Secretaria.`}
          maxWidth="lg"
        >
          <form onSubmit={handleConfirmDocumentationUpdate} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  setDocStatusForm({
                    status: 'regularizado',
                    missingDocumentsNote: '',
                  })
                }
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  docStatusForm.status === 'regularizado'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700 text-emerald-950 dark:text-emerald-200 font-bold'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50'
                }`}
              >
                <div className="flex items-center gap-2 text-sm">
                  <CheckCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span>Regularizado</span>
                </div>
                <p className="text-[11px] font-normal text-slate-600 dark:text-slate-400 mt-1">
                  Todos os documentos oficiais do membro foram entregues e conferidos pela Secretaria.
                </p>
              </button>

              <button
                type="button"
                onClick={() =>
                  setDocStatusForm((prev) => ({
                    ...prev,
                    status: 'falta_documento',
                  }))
                }
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  docStatusForm.status === 'falta_documento'
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-700 text-amber-950 dark:text-amber-200 font-bold'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50'
                }`}
              >
                <div className="flex items-center gap-2 text-sm">
                  <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                  <span>Falta de Documento</span>
                </div>
                <p className="text-[11px] font-normal text-slate-600 dark:text-slate-400 mt-1">
                  Sinalizar que falta entregar um ou mais documentos na Secretaria.
                </p>
              </button>
            </div>

            {docStatusForm.status === 'falta_documento' && (
              <div className="space-y-2.5 p-3.5 bg-amber-50/70 dark:bg-slate-800/80 border border-amber-200 dark:border-amber-800/60 rounded-xl">
                <label className="block font-bold text-amber-950 dark:text-amber-200">
                  Indique o(s) documento(s) em falta <span className="text-rose-600">*</span>
                </label>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Bilhete de Identidade (B.I.)',
                    'Fotografia tipo passe',
                    'Autorização do Encarregado',
                    'Comprovativo de Residência',
                  ].map((docLabel) => (
                    <button
                      key={docLabel}
                      type="button"
                      onClick={() => {
                        setDocStatusForm((prev) => {
                          const existing = prev.missingDocumentsNote.trim();
                          if (existing.toLowerCase().includes(docLabel.toLowerCase())) {
                            return prev;
                          }
                          return {
                            ...prev,
                            missingDocumentsNote: existing
                              ? `${existing}; ${docLabel}`
                              : docLabel,
                          };
                        });
                      }}
                      className="px-2 py-1 text-[10px] font-semibold bg-white dark:bg-slate-700 hover:bg-amber-100 dark:hover:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 rounded cursor-pointer"
                    >
                      + {docLabel}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={3}
                  placeholder="Ex: Falta cópia do Bilhete de Identidade (B.I.) e 2 fotografias tipo passe."
                  value={docStatusForm.missingDocumentsNote}
                  onChange={(e) =>
                    setDocStatusForm((prev) => ({
                      ...prev,
                      missingDocumentsNote: e.target.value,
                    }))
                  }
                  className="w-full p-2.5 border border-amber-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:ring-2 focus:ring-amber-500"
                  required
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDocumentationMember(null)}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={
                  docStatusForm.status === 'falta_documento' &&
                  docStatusForm.missingDocumentsNote.trim().length < 3
                }
                className="px-4 py-2 font-bold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-40 rounded-lg shadow-xs flex items-center gap-1.5"
              >
                <FileCheck className="w-3.5 h-3.5" />
                <span>Guardar Situação Documental</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: Gerir Abertura e Encerramento de Inscrições e Reconfirmações */}
      {isEnrollmentScheduleModalOpen && canManageAnyEnrollmentOrReconf && (
        <Modal
          isOpen={isEnrollmentScheduleModalOpen}
          onClose={() => {
            setIsEnrollmentScheduleModalOpen(false);
            setEnrollmentScheduleError(null);
          }}
          title="Gerir Abertura de Inscrições e Reconfirmações"
          description="Escolha de forma independente se pretende abrir novas Inscrições, apenas a Reconfirmação de Dados, ou ambos, e estipule as datas/horários."
          maxWidth="lg"
        >
          <form onSubmit={handleReopenEnrollmentsSubmit} className="space-y-4 text-xs">
            {enrollmentScheduleError && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 rounded-lg flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{enrollmentScheduleError}</span>
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-3">
              <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                <span>Abertura do Período</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Data de Abertura
                  </label>
                  <input
                    type="date"
                    value={enrollmentScheduleForm.openDate}
                    onChange={(e) =>
                      setEnrollmentScheduleForm((prev) => ({ ...prev, openDate: e.target.value }))
                    }
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg focus:ring-1 focus:ring-blue-900 dark:focus:ring-blue-400"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Horário da Abertura
                  </label>
                  <input
                    type="time"
                    value={enrollmentScheduleForm.openTime}
                    onChange={(e) =>
                      setEnrollmentScheduleForm((prev) => ({ ...prev, openTime: e.target.value }))
                    }
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg focus:ring-1 focus:ring-blue-900 dark:focus:ring-blue-400"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Se definir uma data/horário futuro, os botões selecionados no ecrã de login só aparecerão a partir desse momento.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-3">
              <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400" />
                <span>Encerramento do Período</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Data de Encerramento
                  </label>
                  <input
                    type="date"
                    value={enrollmentScheduleForm.closeDate}
                    onChange={(e) =>
                      setEnrollmentScheduleForm((prev) => ({ ...prev, closeDate: e.target.value }))
                    }
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg focus:ring-1 focus:ring-blue-900 dark:focus:ring-blue-400"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Horário de Encerramento
                  </label>
                  <input
                    type="time"
                    value={enrollmentScheduleForm.closeTime}
                    onChange={(e) =>
                      setEnrollmentScheduleForm((prev) => ({ ...prev, closeTime: e.target.value }))
                    }
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg focus:ring-1 focus:ring-blue-900 dark:focus:ring-blue-400"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Quando a data e o horário de encerramento forem atingidos (ou ao clicar em «Encerrar Imediatamente»), o período será encerrado automaticamente.
              </p>
            </div>

            <div className="space-y-2.5">
              <label
                className={`flex items-start gap-3 p-3.5 rounded-xl border ${
                  canManageEnrollmentPeriod
                    ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 cursor-pointer'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/50 opacity-70 cursor-not-allowed'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={!canManageEnrollmentPeriod}
                  checked={enrollmentScheduleForm.enableEnrollments}
                  onChange={(e) =>
                    setEnrollmentScheduleForm((prev) => ({
                      ...prev,
                      enableEnrollments: e.target.checked,
                    }))
                  }
                  className="mt-0.5 w-4 h-4 rounded border-emerald-300 text-emerald-800 focus:ring-emerald-800 shrink-0 disabled:cursor-not-allowed"
                />
                <div className="space-y-1">
                  <div className="font-bold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5 flex-wrap">
                    <UserPlus className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    <span>Abrir Inscrições de Novos Membros</span>
                    {!canManageEnrollmentPeriod && (
                      <span className="text-[10px] font-semibold text-rose-700 dark:text-rose-400">
                        (Sem permissão na Grelha)
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-emerald-900/90 dark:text-emerald-300 leading-relaxed">
                    Exibe o botão «Fazer Inscrição no Clube» no ecrã de login para candidatos submeterem novas inscrições. Desmarque se pretender abrir apenas as Reconfirmações.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-3.5 rounded-xl border ${
                  canManageReconfirmationPeriod
                    ? 'border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 cursor-pointer'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/50 opacity-70 cursor-not-allowed'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={!canManageReconfirmationPeriod}
                  checked={enrollmentScheduleForm.enableReconfirmation}
                  onChange={(e) =>
                    setEnrollmentScheduleForm((prev) => ({
                      ...prev,
                      enableReconfirmation: e.target.checked,
                    }))
                  }
                  className="mt-0.5 w-4 h-4 rounded border-blue-300 text-blue-900 focus:ring-blue-900 shrink-0 disabled:cursor-not-allowed"
                />
                <div className="space-y-1">
                  <div className="font-bold text-blue-950 dark:text-blue-200 flex items-center gap-1.5 flex-wrap">
                    <RefreshCw className="w-3.5 h-3.5 text-blue-800 dark:text-blue-400" />
                    <span>Abrir Reconfirmação de Dados dos Membros</span>
                    {!canManageReconfirmationPeriod && (
                      <span className="text-[10px] font-semibold text-rose-700 dark:text-rose-400">
                        (Sem permissão na Grelha)
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-blue-900/90 dark:text-blue-300 leading-relaxed">
                    Pode ser ativada em conjunto com as inscrições ou de forma separada (sem abrir inscrições). Desativa todas as contas exceto Conta Institucional, Diretor e Secretário; membros que não reconfirmarem até ao encerramento terão a ficha <strong>Arquivada</strong> e a conta desativada.
                  </p>
                </div>
              </label>

              {enrollmentScheduleForm.enableEnrollments && canManageEnrollmentPeriod && (
                <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-3">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enrollmentScheduleForm.enrollmentFeeEnabled}
                      onChange={(e) =>
                        setEnrollmentScheduleForm((prev) => ({
                          ...prev,
                          enrollmentFeeEnabled: e.target.checked,
                        }))
                      }
                      className="mt-0.5 w-4 h-4 rounded border-emerald-300 text-emerald-800 focus:ring-emerald-800 shrink-0"
                    />
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Banknote className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        <span>Taxa de Inscrição Integrada no Ato da Inscrição</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        Quando ativa, os candidatos visualizam os dados bancários e podem anexar o comprovativo diretamente no formulário de inscrição.
                      </p>
                    </div>
                  </label>

                  {enrollmentScheduleForm.enrollmentFeeEnabled && (
                    <div className="space-y-3 pt-2 border-t border-emerald-200/70 dark:border-emerald-800/50">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setEnrollmentScheduleForm((prev) => ({ ...prev, enrollmentFeeRequired: true }))
                          }
                          className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                            enrollmentScheduleForm.enrollmentFeeRequired
                              ? 'bg-emerald-800 text-white border-emerald-800 font-bold'
                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div className="text-[11px]">Obrigatória no Ato</div>
                          <div className="text-[10px] font-normal opacity-80">
                            Candidato tem de anexar comprovativo para submeter
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEnrollmentScheduleForm((prev) => ({ ...prev, enrollmentFeeRequired: false }))
                          }
                          className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                            !enrollmentScheduleForm.enrollmentFeeRequired
                              ? 'bg-blue-900 text-white border-blue-900 font-bold'
                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div className="text-[11px]">Opcional (Pagar Depois)</div>
                          <div className="text-[10px] font-normal opacity-80">
                            Candidato pode pagar na hora ou deixar para a Tesouraria
                          </div>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            Rubrica da Tesouraria (Opcional)
                          </label>
                          <select
                            value={enrollmentScheduleForm.enrollmentFeeDefinitionId}
                            onChange={(e) => {
                              const feeId = e.target.value;
                              const found = (state.fees || []).find((f) => f.id === feeId);
                              const linkedTarget = feeId
                                ? resolveFeeTargetAccountDetail({
                                    feeDefinitionId: feeId,
                                    fees: state.fees,
                                    accounts: state.accounts,
                                    settings: state.settings,
                                    fallbackAccountId: found?.accountId,
                                  }).account
                                : undefined;
                              setEnrollmentScheduleForm((prev) => ({
                                ...prev,
                                enrollmentFeeDefinitionId: feeId,
                                ...(found
                                  ? {
                                      enrollmentFeeTitle: found.title,
                                      enrollmentFeeAmountInKz: String(found.amountInCents / 100),
                                      ...(linkedTarget
                                        ? {
                                            enrollmentFeeAccountId: linkedTarget.id,
                                            enrollmentFeeAccountName: linkedTarget.name,
                                            enrollmentFeeAccountNumber:
                                              linkedTarget.accountNumber || '',
                                          }
                                        : {}),
                                    }
                                  : {}),
                              }));
                            }}
                            className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                          >
                            <option value="">Personalizada / Manual</option>
                            {(state.fees || [])
                              .filter((f) => f.active)
                              .map((fee) => (
                                <option key={fee.id} value={fee.id}>
                                  {fee.title} ({formatKz(fee.amountInCents)})
                                  {fee.accountName ? ` · ${fee.accountName}` : ''}
                                </option>
                              ))}
                          </select>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            Conta Bancária / Caixa de Destino
                          </label>
                          <select
                            value={enrollmentScheduleForm.enrollmentFeeAccountId}
                            onChange={(e) => {
                              const accId = e.target.value;
                              const acc = (state.accounts || []).find((a) => a.id === accId);
                              setEnrollmentScheduleForm((prev) => ({
                                ...prev,
                                enrollmentFeeAccountId: accId,
                                enrollmentFeeAccountName: acc?.name || '',
                                enrollmentFeeAccountNumber: acc?.accountNumber || '',
                              }));
                            }}
                            className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                          >
                            <option value="">Selecionar conta da Tesouraria...</option>
                            {(state.accounts || [])
                              .filter((a) => a.active)
                              .map((acc) => (
                                <option key={acc.id} value={acc.id}>
                                  {acc.name}
                                  {acc.accountNumber ? ` · ${acc.accountNumber}` : ''}
                                </option>
                              ))}
                          </select>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            Designação da Taxa
                          </label>
                          <input
                            type="text"
                            value={enrollmentScheduleForm.enrollmentFeeTitle}
                            onChange={(e) =>
                              setEnrollmentScheduleForm((prev) => ({
                                ...prev,
                                enrollmentFeeTitle: e.target.value,
                              }))
                            }
                            placeholder="Ex: Taxa de Inscrição Anual"
                            className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            Valor em Kz <span className="text-rose-600">*</span>
                          </label>
                          <input
                            type="text"
                            value={enrollmentScheduleForm.enrollmentFeeAmountInKz}
                            onChange={(e) =>
                              setEnrollmentScheduleForm((prev) => ({
                                ...prev,
                                enrollmentFeeAmountInKz: e.target.value,
                              }))
                            }
                            placeholder="Ex: 2500"
                            className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                          />
                        </div>
                      </div>

                      {enrollmentScheduleForm.enrollmentFeeAccountNumber && (
                        <div className="text-[11px] text-emerald-900 dark:text-emerald-200 bg-white/80 dark:bg-slate-800/80 px-2.5 py-1.5 rounded border border-emerald-200 dark:border-emerald-800">
                          <strong>Conta / IBAN exibido ao candidato:</strong> {enrollmentScheduleForm.enrollmentFeeAccountName} —{' '}
                          <span className="font-mono">{enrollmentScheduleForm.enrollmentFeeAccountNumber}</span>
                        </div>
                      )}

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Instruções de Pagamento ao Candidato (Opcional)
                        </label>
                        <input
                          type="text"
                          value={enrollmentScheduleForm.enrollmentFeeInstructions}
                          onChange={(e) =>
                            setEnrollmentScheduleForm((prev) => ({
                              ...prev,
                              enrollmentFeeInstructions: e.target.value,
                            }))
                          }
                          placeholder="Ex: Efetue transferência para o IBAN acima e anexe o comprovativo em PDF ou imagem."
                          className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <label className="flex items-start gap-3 p-3.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/25 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enrollmentScheduleForm.allowRejectedResubmissionAfterClose}
                  onChange={(e) =>
                    setEnrollmentScheduleForm((prev) => ({
                      ...prev,
                      allowRejectedResubmissionAfterClose: e.target.checked,
                    }))
                  }
                  className="mt-0.5 w-4 h-4 rounded border-amber-300 text-amber-800 focus:ring-amber-800 shrink-0"
                />
                <div className="space-y-1">
                  <div className="font-bold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    <span>Permitir Regularização Pós-Encerramento Exclusiva para Recusados</span>
                  </div>
                  <p className="text-[11px] text-amber-900/90 dark:text-amber-300 leading-relaxed">
                    Mesmo após o período de inscrições encerrar, candidatos com solicitação marcada como <strong>Inscrição Recusada</strong> continuam autorizados a consultar o estado e refazer/submeter a correção da inscrição (novas inscrições permanecem bloqueadas).
                  </p>
                </div>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-700">
              {state.settings.enrollmentConfig?.isOpen !== false ? (
                <button
                  type="button"
                  onClick={() => handleCloseEnrollmentsNow('all')}
                  className="px-3.5 py-2 font-bold text-white bg-rose-700 hover:bg-rose-800 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Encerrar Imediatamente</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsEnrollmentScheduleModalOpen(false);
                    setEnrollmentScheduleError(null);
                  }}
                  className="px-3 py-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!enrollmentScheduleForm.enableEnrollments && !enrollmentScheduleForm.enableReconfirmation}
                  className="px-4 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors"
                >
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>Abrir / Salvar Período</span>
                </button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: Cartão Digital Oficial com QR Code */}
      <MemberDigitalCardModal
        member={cardMember}
        onClose={() => setCardMember(null)}
      />

      {/* MODAL: Impressão de Recibos / Documentos a partir do Dossiê 360º */}
      <PrintDocumentModal
        document={printedDossierDoc}
        onClose={() => setPrintedDossierDoc(null)}
      />

      {/* MODAL: Visualizador de Documentos Anexados */}
      <DocumentViewerModal
        documentItem={viewingDocument}
        onClose={() => setViewingDocument(null)}
      />

      {/* MODAL RÁPIDO: Membros que ainda não fizeram Reconfirmação de Dados */}
      <Modal
        isOpen={isPendingReconfModalOpen}
        onClose={() => setIsPendingReconfModalOpen(false)}
        title={`Membros Pendentes de Reconfirmação (${pendingReconfirmationMembers.length})`}
        description="Lista de membros elegíveis (ativos/inativos) que ainda não concluíram a reconfirmação de dados no período atual."
        maxWidth="3xl"
      >
        <div className="space-y-4 text-xs">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pendingReconfSearch}
                onChange={(e) => setPendingReconfSearch(e.target.value)}
                placeholder="Filtrar por nome, matrícula, B.I. ou equipa..."
                className="w-full pl-9 pr-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>
            {canExportEnrollmentReconfLists && (
              <button
                type="button"
                onClick={() => handleDownloadEnrollmentReconfList('nao_reconfirmados')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg shadow-xs transition-colors cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar Lista PDF ({nonReconfirmedExportCount})</span>
              </button>
            )}
          </div>

          {filteredPendingReconfMembers.length === 0 ? (
            <div className="p-6 text-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400">
              {pendingReconfirmationMembers.length === 0
                ? 'Todos os membros elegíveis já realizaram a reconfirmação de dados neste período.'
                : 'Nenhum membro encontrado com esse filtro.'}
            </div>
          ) : (
            <div className="max-h-[60vh] overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPendingReconfMembers.map((m) => {
                const mBiVal = evaluateIdentityCardValidity(m.identityCardExpiryDate, nowTick);
                return (
                  <div
                    key={m.id}
                    className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-white truncate">{m.fullName}</span>
                        <span className="font-mono text-[10px] font-bold text-blue-900 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 rounded border border-blue-200 dark:border-blue-800">
                          {m.manualNumber}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                            m.status === 'ativo'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border border-rose-200'
                          }`}
                        >
                          {m.status === 'ativo' ? 'Ativo' : 'Inativo'}
                        </span>
                        {mBiVal.isExpired && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                            B.I. Expirado
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="capitalize">{m.category}</span> ·{' '}
                        {getMemberTeamLabel(m, state.users)} · Tel.: {m.phone} · B.I.:{' '}
                        <span className="font-mono">{m.identityCardNumber}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setIsPendingReconfModalOpen(false);
                          setSelectedMember(m);
                        }}
                        className="px-2.5 py-1.5 text-[11px] font-bold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Ver Ficha</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      {/* MODAL RÁPIDO: Membros Aniversariantes da Semana */}
      <Modal
        isOpen={isWeeklyBirthdaysModalOpen}
        onClose={() => setIsWeeklyBirthdaysModalOpen(false)}
        title={`Aniversariantes da Semana (${weeklyBirthdays.length})`}
        description={`Semana corrente de ${weekWindow.startLabel} (Segunda) a ${weekWindow.endLabel} (Domingo).`}
        maxWidth="2xl"
      >
        <div className="space-y-4 text-xs">
          {weeklyBirthdays.length === 0 ? (
            <div className="p-6 text-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400">
              Nenhum membro registado celebra aniversário nesta semana ({weekWindow.startLabel} a {weekWindow.endLabel}).
            </div>
          ) : (
            <div className="max-h-[60vh] overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
              {weeklyBirthdays.map((entry) => (
                <div
                  key={entry.member.id}
                  className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                    entry.isToday
                      ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">{entry.member.fullName}</span>
                      {entry.isToday && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-700 text-white">
                          Hoje!
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        {entry.weekdayLabel} · {entry.dayMonthLabel}
                      </span>
                      {entry.turningAge !== null && (
                        <span className="text-[11px] font-semibold text-indigo-800 dark:text-indigo-300">
                          Completa {entry.turningAge} {entry.turningAge === 1 ? 'ano' : 'anos'}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Matrícula <strong className="font-mono">{entry.member.manualNumber}</strong> ·{' '}
                      <span className="capitalize">{entry.member.category}</span> ·{' '}
                      {getMemberTeamLabel(entry.member, state.users)} · Tel.: {entry.member.phone}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setIsWeeklyBirthdaysModalOpen(false);
                        setSelectedMember(entry.member);
                      }}
                      className="px-2.5 py-1.5 text-[11px] font-bold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver Ficha</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* MODAL: Resposta da Secretaria ao Pedido de Atualização Cadastral */}
      {requestDecisionModal && (() => {
        const decisionTargetMember = state.members.find(
          (m) => m.id === requestDecisionModal.request.memberId
        );
        const canRegularizeFlag =
          requestDecisionModal.action !== 'rejeitado' &&
          (decisionTargetMember?.documentationStatus === 'falta_documento' ||
            Boolean(requestDecisionModal.request.markDocumentationRegularized));

        return (
          <Modal
            isOpen={Boolean(requestDecisionModal)}
            onClose={() => {
              setRequestDecisionModal(null);
              setRequestDecisionError(null);
            }}
            title={
              requestDecisionModal.action === 'rejeitado'
                ? `Rejeitar Pedido ${requestDecisionModal.request.id}`
                : requestDecisionModal.applyChanges
                ? `Aprovar e Aplicar Alterações · ${requestDecisionModal.request.id}`
                : `Concluir Pedido ${requestDecisionModal.request.id}`
            }
            description={`Membro: ${requestDecisionModal.request.memberName} · ${requestDecisionModal.request.subject}`}
            maxWidth="md"
          >
            <div className="space-y-4 text-xs">
              {requestDecisionError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg">
                  {requestDecisionError}
                </div>
              )}

              {requestDecisionModal.applyChanges && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg space-y-1">
                  <div>
                    Ao confirmar, os dados e/ou anexo indicados serão aplicados automaticamente na ficha oficial de{' '}
                    <strong>{requestDecisionModal.request.memberName}</strong>.
                  </div>
                  {requestDecisionModal.request.attachmentBase64 && (
                    <div className="text-[11px] font-semibold">
                      Anexo a aplicar:{' '}
                      {
                        ATTACHMENT_TARGET_LABELS[
                          requestDecisionModal.request.attachmentTargetType ||
                            (requestDecisionModal.request.requestSubtype === 'renovacao_bi'
                              ? 'bi'
                              : 'outro_documento')
                        ]
                      }
                    </div>
                  )}
                </div>
              )}

              {canRegularizeFlag && (
                <label className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requestDecisionModal.markDocumentationRegularized}
                    onChange={(e) =>
                      setRequestDecisionModal((prev) =>
                        prev ? { ...prev, markDocumentationRegularized: e.target.checked } : prev
                      )
                    }
                    className="mt-0.5 rounded border-amber-400"
                  />
                  <span>
                    <strong className="block">Marcar situação documental como "Regularizado"</strong>
                    {decisionTargetMember?.missingDocumentsNote && (
                      <span className="text-[11px] text-amber-900">
                        Pendência atual: {decisionTargetMember.missingDocumentsNote}
                      </span>
                    )}
                  </span>
                </label>
              )}

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Notas / Resposta para o Membro {requestDecisionModal.action === 'rejeitado' && <span className="text-rose-600">*</span>}
                </label>
                <textarea
                  rows={3}
                  value={requestDecisionNotes}
                  onChange={(e) => {
                    setRequestDecisionNotes(e.target.value);
                    setRequestDecisionError(null);
                  }}
                  placeholder="Escreva a resposta oficial da Secretaria..."
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setRequestDecisionModal(null);
                    setRequestDecisionError(null);
                  }}
                  className="px-3.5 py-1.5 text-slate-600 hover:text-slate-900 font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const res = respondToRequest(
                      requestDecisionModal.request.id,
                      requestDecisionModal.action,
                      requestDecisionNotes,
                      {
                        applyChanges: requestDecisionModal.applyChanges,
                        markDocumentationRegularized: requestDecisionModal.markDocumentationRegularized,
                      }
                    );
                    if (res.success) {
                      setUpdatesFeedback({
                        type: 'success',
                        message: res.pendingAuthorization
                          ? `Análise do pedido ${requestDecisionModal.request.id} registada e enviada para autorização obrigatória do Secretário.`
                          : `Pedido ${requestDecisionModal.request.id} atualizado com sucesso.`,
                      });
                      setRequestDecisionModal(null);
                      setRequestDecisionError(null);
                    } else {
                      setRequestDecisionError(res.error || 'Erro ao responder ao pedido.');
                    }
                  }}
                  className={`px-4 py-1.5 font-bold text-white rounded-lg cursor-pointer ${
                    requestDecisionModal.action === 'rejeitado'
                      ? 'bg-rose-700 hover:bg-rose-800'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  Confirmar Decisão
                </button>
              </div>
            </div>
          </Modal>
        );
      })()}

      {/* MODAL: Visualizador de Anexo de Pedido Cadastral */}
      {viewingUpdateAttachment && (() => {
        const previewKind = getDocumentPreviewKind(
          viewingUpdateAttachment.base64,
          viewingUpdateAttachment.fileName
        );
        return (
          <Modal
            isOpen={Boolean(viewingUpdateAttachment)}
            onClose={() => setViewingUpdateAttachment(null)}
            title={viewingUpdateAttachment.title}
            maxWidth="2xl"
          >
            <div className="space-y-4 text-xs">
              <div className="border border-slate-200 rounded-xl bg-slate-50 overflow-hidden min-h-[220px] flex items-center justify-center p-2">
                {previewKind === 'image' ? (
                  <img
                    src={viewingUpdateAttachment.base64}
                    alt={viewingUpdateAttachment.fileName}
                    className="max-h-[60vh] w-auto object-contain rounded"
                  />
                ) : previewKind === 'pdf' ? (
                  <Base64PdfFrame
                    base64={viewingUpdateAttachment.base64}
                    title={viewingUpdateAttachment.fileName}
                    className="w-full h-[60vh] rounded bg-white"
                  />
                ) : (
                  <div className="p-6 text-center text-slate-600">
                    Pré-visualização indisponível para este formato.
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-slate-500 truncate max-w-[260px]">
                  {viewingUpdateAttachment.fileName}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadDocumentFile(
                        viewingUpdateAttachment.base64,
                        viewingUpdateAttachment.fileName
                      )
                    }
                    className="px-3.5 py-1.5 bg-blue-900 hover:bg-blue-800 text-white font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Descarregar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewingUpdateAttachment(null)}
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

      {/* MODAL: Ações em Lote sobre Membros Selecionados */}
      {batchActionModal && (
        <Modal
          isOpen={Boolean(batchActionModal)}
          onClose={() => setBatchActionModal(null)}
          title={
            batchActionModal === 'unit'
              ? `Atribuir Equipa em Lote (${validSelectedMemberIds.length})`
              : batchActionModal === 'category'
              ? `Alterar Categoria em Lote (${validSelectedMemberIds.length})`
              : `Situação Documental em Lote (${validSelectedMemberIds.length})`
          }
          description="A operação será aplicada de forma simultânea aos membros selecionados."
          maxWidth="md"
        >
          {batchActionModal === 'unit' && (
            <form onSubmit={handleBatchAssignUnitSubmit} className="space-y-4 text-xs">
              <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-900">
                Membros pertencentes à Direção (Diretor, Diretor-associado e Secretário) são protegidos e não são inseridos em equipas.
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Equipa de Destino
                </label>
                <select
                  value={batchUnitValue}
                  onChange={(e) => setBatchUnitValue(e.target.value)}
                  className="w-full p-2.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                >
                  <option value="">Sem equipa (Remover vínculo atual)</option>
                  {(state.settings.units || [])
                    .filter((u) => u.active !== false)
                    .map((unit) => (
                      <option key={unit.id} value={unit.name}>
                        {unit.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBatchActionModal(null)}
                  className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  Aplicar Equipa
                </button>
              </div>
            </form>
          )}

          {batchActionModal === 'category' && (
            <form onSubmit={handleBatchUpdateCategorySubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nova Categoria Institucional
                </label>
                <select
                  value={batchCategoryValue}
                  onChange={(e) => setBatchCategoryValue(e.target.value as MemberCategory)}
                  className="w-full p-2.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                >
                  <option value="aspirante">Aspirante</option>
                  <option value="embaixador">Embaixador</option>
                  <option value="lider">Líder</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBatchActionModal(null)}
                  className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  Atualizar Categoria
                </button>
              </div>
            </form>
          )}

          {batchActionModal === 'documentation' && (
            <form onSubmit={handleBatchUpdateDocumentationSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Estado Documental
                </label>
                <select
                  value={batchDocStatus}
                  onChange={(e) =>
                    setBatchDocStatus(e.target.value as MemberDocumentationStatus)
                  }
                  className="w-full p-2.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                >
                  <option value="regularizado">Regularizado</option>
                  <option value="falta_documento">Falta de Documento</option>
                </select>
              </div>

              {batchDocStatus === 'falta_documento' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Documento em Falta / Observação *
                  </label>
                  <input
                    type="text"
                    required
                    value={batchDocNote}
                    onChange={(e) => setBatchDocNote(e.target.value)}
                    placeholder="Ex.: Falta cópia do B.I. atualizado e fotografia tipo passe"
                    className="w-full p-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBatchActionModal(null)}
                  className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  Guardar Situação
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}

      {/* MODAL: Decisão de Autorização Obrigatória (Vice-Secretário -> Secretário) */}
      {viceDecisionModal && (
        <Modal
          isOpen={Boolean(viceDecisionModal)}
          onClose={() => {
            setViceDecisionModal(null);
            setViceDecisionReason('');
          }}
          title={
            viceDecisionModal.authorize
              ? 'Autorizar e Executar Operação do Vice-Secretário'
              : 'Rejeitar Operação do Vice-Secretário'
          }
          description={viceDecisionModal.auth.title}
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700">
              {viceDecisionModal.auth.description}
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {viceDecisionModal.authorize
                  ? 'Observação de Autorização (Opcional)'
                  : 'Motivo da Rejeição *'}
              </label>
              <textarea
                rows={3}
                value={viceDecisionReason}
                onChange={(e) => setViceDecisionReason(e.target.value)}
                placeholder={
                  viceDecisionModal.authorize
                    ? 'Ex.: Conferido e autorizado pela Secretaria...'
                    : 'Indique o motivo pelo qual a operação não foi autorizada...'
                }
                className="w-full p-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setViceDecisionModal(null);
                  setViceDecisionReason('');
                }}
                className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = decideViceSecretaryAuthorization(
                    viceDecisionModal.auth.id,
                    viceDecisionModal.authorize,
                    viceDecisionReason
                  );
                  if (res.success) {
                    showFeedback(
                      'success',
                      viceDecisionModal.authorize
                        ? `Operação "${viceDecisionModal.auth.title}" autorizada e executada oficialmente.`
                        : `Operação "${viceDecisionModal.auth.title}" rejeitada.`
                    );
                    setViceDecisionModal(null);
                    setViceDecisionReason('');
                  } else {
                    showFeedback('error', res.error || 'Não foi possível processar a decisão.');
                  }
                }}
                className={`px-4 py-2 font-bold text-white rounded-lg cursor-pointer ${
                  viceDecisionModal.authorize
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-rose-700 hover:bg-rose-800'
                }`}
              >
                {viceDecisionModal.authorize ? 'Confirmar Autorização' : 'Confirmar Rejeição'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: Reabrir Solicitação Recusada para Nova Análise */}
      {reopeningEnrollment && (
        <Modal
          isOpen={Boolean(reopeningEnrollment)}
          onClose={() => {
            setReopeningEnrollment(null);
            setReopenEnrollmentReason('');
          }}
          title={`Reabrir Inscrição Recusada: ${reopeningEnrollment.fullName}`}
          description={`Protocolo ${reopeningEnrollment.protocolNumber} — A solicitação regressa à fase Em Análise preservando o protocolo original.`}
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-blue-950">
              Ao confirmar, o estado passa de <strong>Inscrição Recusada</strong> para{' '}
              <strong>2. Em análise</strong>, permitindo à Secretaria validar ou solicitar documentos novamente.
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Motivo / Observação da Reabertura (Opcional)
              </label>
              <textarea
                rows={3}
                value={reopenEnrollmentReason}
                onChange={(e) => setReopenEnrollmentReason(e.target.value)}
                placeholder="Ex: Candidato apresentou esclarecimento e documento complementar na Secretaria."
                className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setReopeningEnrollment(null);
                  setReopenEnrollmentReason('');
                }}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = reopenRejectedEnrollmentRequest(
                    reopeningEnrollment.id,
                    reopenEnrollmentReason
                  );
                  if (res.success && res.request) {
                    if (viewingEnrollment?.id === reopeningEnrollment.id) {
                      setViewingEnrollment(res.request);
                    }
                    showFeedback(
                      'success',
                      `Solicitação ${reopeningEnrollment.protocolNumber} reaberta e colocada em fase "Em análise".`
                    );
                    setReopeningEnrollment(null);
                    setReopenEnrollmentReason('');
                  } else {
                    showFeedback('error', res.error || 'Erro ao reabrir solicitação recusada.');
                  }
                }}
                className="px-4 py-2 font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Confirmar Reabertura</span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: Validar Inscrições em Lote */}
      {batchApproveModalOpen && (
        <Modal
          isOpen={batchApproveModalOpen}
          onClose={() => setBatchApproveModalOpen(false)}
          title={`Validar Inscrições em Lote (${selectedEnrollmentsList.filter((r) => r.status === 'pendente' || r.status === 'em_analise').length})`}
          description="Cria automaticamente as fichas oficiais de membros e vincula eventuais comprovativos já anexados."
          maxWidth="lg"
        >
          <div className="space-y-4 text-xs">
            {(() => {
              const eligible = selectedEnrollmentsList.filter(
                (r) => r.status === 'pendente' || r.status === 'em_analise'
              );
              const pendingProofs = eligible.filter((r) => {
                const p = enrollmentProofMap.get(r.id);
                return p?.status === 'submetido' || p?.status === 'rejeitado';
              });
              const dupMatches = eligible.filter((r) => enrollmentDuplicateMap.get(r.id)?.hasAnyMatch);
              return (
                <>
                  {(pendingProofs.length > 0 || dupMatches.length > 0) && (
                    <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg text-amber-950 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>Alertas detetados nas solicitações selecionadas</span>
                      </div>
                      {pendingProofs.length > 0 && (
                        <p className="text-[11px]">
                          • <strong>{pendingProofs.length}</strong> candidato(s) têm comprovativo da taxa pendente/rejeitado pela Tesouraria.
                          {state.settings.enrollmentConfig?.enrollmentFeeEnabled &&
                          state.settings.enrollmentConfig?.enrollmentFeeRequired
                            ? ' Como a taxa é obrigatória, estes pedidos seguirão para validação da Tesouraria ou decisão do Diretor antes de criar a ficha.'
                            : ''}
                        </p>
                      )}
                      {dupMatches.length > 0 && (
                        <p className="text-[11px]">
                          • <strong>{dupMatches.length}</strong> candidato(s) têm possível duplicado ou ficha antiga (conflitos serão ignorados automaticamente com relatório no fim).
                        </p>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Atribuir Equipa aos Membros Validados
                    </label>
                    <select
                      value={batchApproveUnit}
                      onChange={(e) => setBatchApproveUnit(e.target.value)}
                      className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">Manter escolha do candidato / Sem equipa</option>
                      {state.settings.units.map((u) => {
                        const stats = unitOccupancyStats.byName.get(u.name);
                        return (
                          <option key={u.id} value={u.name}>
                            {u.name} ({stats?.total || 0} ativo(s))
                          </option>
                        );
                      })}
                    </select>
                    {unitOccupancyStats.items.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {unitOccupancyStats.items.map((u) => {
                          const isSelected = batchApproveUnit === u.name;
                          return (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() => setBatchApproveUnit(u.name)}
                              className={`px-2 py-1 rounded border text-[10px] cursor-pointer ${
                                isSelected
                                  ? 'bg-blue-900 text-white border-blue-900 font-bold'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {u.name}: <strong>{u.total}</strong>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Situação Documental Inicial
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'auto', label: 'Automática (por anexo)' },
                          { id: 'regularizado', label: 'Regularizado' },
                          { id: 'falta_documento', label: 'Falta Documento' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBatchApproveDocMode(opt.id)}
                          className={`p-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                            batchApproveDocMode === opt.id
                              ? 'bg-blue-900 text-white border-blue-900'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {batchApproveDocMode === 'falta_documento' && (
                      <input
                        type="text"
                        value={batchApproveMissingNote}
                        onChange={(e) => setBatchApproveMissingNote(e.target.value)}
                        placeholder="Indique o(s) documento(s) em falta (mínimo 3 caracteres)"
                        className="w-full mt-2 p-2 border border-amber-300 rounded-lg"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Observação da Secretaria (Opcional)
                    </label>
                    <input
                      type="text"
                      value={batchApproveReason}
                      onChange={(e) => setBatchApproveReason(e.target.value)}
                      placeholder="Ex: Lote validado pela Secretaria após conferência"
                      className="w-full p-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                </>
              );
            })()}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setBatchApproveModalOpen(false)}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = batchApproveEnrollments(validSelectedEnrollmentIds, {
                    ...(batchApproveUnit ? { unitOrTeam: batchApproveUnit } : {}),
                    documentationMode: batchApproveDocMode,
                    missingDocumentsNote: batchApproveMissingNote,
                    reason: batchApproveReason,
                  });
                  if (res.success) {
                    setBatchApproveModalOpen(false);
                    setSelectedEnrollmentIds([]);
                    const extraParts: string[] = [];
                    if (res.approvedCount > 0) {
                      extraParts.push(`${res.approvedCount} validada(s) diretamente`);
                    }
                    if ((res.pendingTreasuryCount || 0) > 0) {
                      extraParts.push(`${res.pendingTreasuryCount} a aguardar validação da Tesouraria`);
                    }
                    if ((res.pendingDirectorCount || 0) > 0) {
                      extraParts.push(`${res.pendingDirectorCount} a aguardar decisão do Diretor`);
                    }
                    const failNote =
                      res.failedItems.length > 0
                        ? ` (${res.failedItems.length} ignorada(s): ${res.failedItems[0].fullName} — ${res.failedItems[0].reason})`
                        : '';
                    showFeedback(
                      'success',
                      `Lote processado: ${extraParts.join(', ')}.${failNote}`,
                      res.certificates && res.certificates.length === 1 ? res.certificates[0] : undefined
                    );
                  } else {
                    showFeedback('error', res.error || 'Não foi possível validar as inscrições selecionadas.');
                  }
                }}
                className="px-4 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Confirmar Validação em Lote</span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: Decisão Definitiva do Diretor sobre Inscrição com Taxa Recusada */}
      {directorDecisionModal && (
        <Modal
          isOpen={Boolean(directorDecisionModal)}
          onClose={() => {
            setDirectorDecisionModal(null);
            setDirectorDecisionNote('');
          }}
          title={
            directorDecisionModal.decision === 'aprovar'
              ? `Validar Definitivamente: ${directorDecisionModal.request.fullName}`
              : `Recusar Inscrição: ${directorDecisionModal.request.fullName}`
          }
          description={`Protocolo ${directorDecisionModal.request.protocolNumber} — Decisão definitiva do Diretor após recusa do comprovativo pela Tesouraria.`}
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-purple-50 border border-purple-200 rounded-lg text-purple-950 space-y-1">
              <div className="font-bold">Parecer da Tesouraria:</div>
              <p className="text-[11px]">
                {directorDecisionModal.request.treasuryRejectionReason ||
                  'Comprovativo de pagamento não aprovado pela Tesouraria.'}
              </p>
            </div>

            {directorDecisionModal.decision === 'aprovar' ? (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-950 text-[11px]">
                Ao validar definitivamente, a inscrição será concluída e a ficha do membro será adicionada a <strong>Membros Registados</strong> mesmo sem aprovação financeira prévia do comprovativo.
              </div>
            ) : (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-950 text-[11px]">
                A inscrição será recusada oficialmente pelo motivo: <strong>"Comprovativo de pagamento não aprovado pela Tesouraria"</strong>. O candidato poderá regularizar e refazer a inscrição posteriormente.
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setDirectorDecisionModal({
                    ...directorDecisionModal,
                    decision: 'aprovar',
                  })
                }
                className={`flex-1 py-2 px-3 rounded-lg border font-bold text-center cursor-pointer ${
                  directorDecisionModal.decision === 'aprovar'
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Validar Definitivamente
              </button>
              <button
                type="button"
                onClick={() =>
                  setDirectorDecisionModal({
                    ...directorDecisionModal,
                    decision: 'recusar',
                  })
                }
                className={`flex-1 py-2 px-3 rounded-lg border font-bold text-center cursor-pointer ${
                  directorDecisionModal.decision === 'recusar'
                    ? 'bg-rose-700 text-white border-rose-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Recusar Inscrição
              </button>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Observação Adicional do Diretor (Opcional)
              </label>
              <textarea
                rows={2}
                value={directorDecisionNote}
                onChange={(e) => setDirectorDecisionNote(e.target.value)}
                placeholder={
                  directorDecisionModal.decision === 'aprovar'
                    ? 'Ex: Pagamento conferido presencialmente / Autorização especial da Direção.'
                    : 'Ex: Candidate deve submeter um comprovativo legível da transferência.'
                }
                className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-700"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setDirectorDecisionModal(null);
                  setDirectorDecisionNote('');
                }}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = directorDecideEnrollmentWithRejectedFee(
                    directorDecisionModal.request.id,
                    directorDecisionModal.decision,
                    { reason: directorDecisionNote }
                  );
                  if (res.success) {
                    setDirectorDecisionModal(null);
                    setDirectorDecisionNote('');
                    setViewingEnrollment(null);
                    showFeedback(
                      'success',
                      directorDecisionModal.decision === 'aprovar' && res.member
                        ? `Decisão definitiva: Inscrição de "${res.member.fullName}" validada pelo Diretor!`
                        : `Decisão definitiva: Inscrição de "${directorDecisionModal.request.fullName}" recusada por comprovativo não aprovado pela Tesouraria.`,
                      res.certificate
                    );
                  } else {
                    showFeedback('error', res.error || 'Não foi possível registar a decisão do Diretor.');
                  }
                }}
                className={`px-4 py-2 font-bold text-white rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer ${
                  directorDecisionModal.decision === 'aprovar'
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-rose-700 hover:bg-rose-800'
                }`}
              >
                {directorDecisionModal.decision === 'aprovar' ? (
                  <>
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Confirmar Validação Definitiva</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Confirmar Recusa</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: Decisão do Diretor sobre Taxa de Reconfirmação Recusada */}
      {reconfFeeDecisionModal && (
        <Modal
          isOpen={Boolean(reconfFeeDecisionModal)}
          onClose={() => {
            setReconfFeeDecisionModal(null);
            setReconfFeeDecisionNote('');
          }}
          title={
            reconfFeeDecisionModal.decision === 'atenuar_isento'
              ? `Atenuar Pagamento: ${reconfFeeDecisionModal.member.fullName}`
              : `Solicitar Reenvio / Numerário: ${reconfFeeDecisionModal.member.fullName}`
          }
          description={`Matrícula ${reconfFeeDecisionModal.member.manualNumber} — Decisão do Diretor após recusa da taxa de reconfirmação pela Tesouraria.`}
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            {reconfFeeDecisionModal.member.reconfirmationFeeRejectionReason && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-950 space-y-1">
                <div className="font-bold">Motivo da Recusa na Tesouraria:</div>
                <p className="text-[11px]">
                  {reconfFeeDecisionModal.member.reconfirmationFeeRejectionReason}
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setReconfFeeDecisionModal({
                    ...reconfFeeDecisionModal,
                    decision: 'solicitar_reenvio',
                  })
                }
                className={`flex-1 py-2 px-3 rounded-lg border font-bold text-center cursor-pointer ${
                  reconfFeeDecisionModal.decision === 'solicitar_reenvio'
                    ? 'bg-indigo-700 text-white border-indigo-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Solicitar Reenvio / Presencial
              </button>
              <button
                type="button"
                onClick={() =>
                  setReconfFeeDecisionModal({
                    ...reconfFeeDecisionModal,
                    decision: 'atenuar_isento',
                  })
                }
                className={`flex-1 py-2 px-3 rounded-lg border font-bold text-center cursor-pointer ${
                  reconfFeeDecisionModal.decision === 'atenuar_isento'
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Atenuar (Dispensar Taxa)
              </button>
            </div>

            {reconfFeeDecisionModal.decision === 'solicitar_reenvio' ? (
              <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg text-indigo-950 text-[11px]">
                O membro continuará com o login bloqueado e verá na aba{' '}
                <strong>"Consultar Estado da Inscrição"</strong> no ecrã de login a opção para{' '}
                <strong>reenviar um novo comprovativo</strong> ou{' '}
                <strong>declarar pagamento em numerário presencial ao Tesoureiro</strong>.
              </div>
            ) : (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-950 text-[11px]">
                Ao atenuar, o membro fica <strong>dispensado do pagamento da taxa neste período</strong> e as suas credenciais de acesso são <strong>imediatamente liberadas</strong> para entrar no perfil.
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Orientação / Observação do Diretor (Opcional)
              </label>
              <textarea
                rows={2}
                value={reconfFeeDecisionNote}
                onChange={(e) => setReconfFeeDecisionNote(e.target.value)}
                placeholder={
                  reconfFeeDecisionModal.decision === 'solicitar_reenvio'
                    ? 'Ex: Anexe o talão legível ou entregue o valor presencialmente ao Tesoureiro no sábado.'
                    : 'Ex: Isenção autorizada pela Direção.'
                }
                className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-700"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setReconfFeeDecisionModal(null);
                  setReconfFeeDecisionNote('');
                }}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = directorDecideReconfirmationRejectedFee(
                    reconfFeeDecisionModal.member.id,
                    reconfFeeDecisionModal.decision,
                    reconfFeeDecisionNote
                  );
                  if (res.success) {
                    const targetName = reconfFeeDecisionModal.member.fullName;
                    const chosen = reconfFeeDecisionModal.decision;
                    setReconfFeeDecisionModal(null);
                    setReconfFeeDecisionNote('');
                    showFeedback(
                      'success',
                      chosen === 'atenuar_isento'
                        ? `Taxa de reconfirmação de "${targetName}" atenuada pelo Diretor e login liberado com sucesso!`
                        : `Pedido de reenvio / pagamento presencial enviado para "${targetName}" na aba "Consulta de estado de inscrição".`,
                      res.certificate
                    );
                  } else {
                    showFeedback(
                      'error',
                      res.error || 'Não foi possível registar a decisão do Diretor.'
                    );
                  }
                }}
                className={`px-4 py-2 font-bold text-white rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer ${
                  reconfFeeDecisionModal.decision === 'atenuar_isento'
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-indigo-700 hover:bg-indigo-800'
                }`}
              >
                {reconfFeeDecisionModal.decision === 'atenuar_isento' ? (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Confirmar Atenuação e Liberar Login</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    <span>Enviar Solicitação ao Membro</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: Solicitar Documentos em Lote */}
      {batchDocModalOpen && (
        <Modal
          isOpen={batchDocModalOpen}
          onClose={() => setBatchDocModalOpen(false)}
          title={`Solicitar Documentos em Lote (${selectedEnrollmentsList.filter((r) => r.status === 'pendente' || r.status === 'em_analise').length})`}
          description="Envia um pedido unificado de entrega de documentos para todos os candidatos selecionados."
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <div>
              <span className="block font-semibold text-slate-700 mb-1.5">Documentos a Solicitar</span>
              <div className="flex flex-wrap gap-2">
                {(['bi', 'foto', 'outros'] as EnrollmentRequestedDocItem[]).map((docItem) => {
                  const checked = batchDocItems.includes(docItem);
                  return (
                    <label
                      key={docItem}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        checked
                          ? 'bg-amber-900 text-white border-amber-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setBatchDocItems((prev) => (prev.includes(docItem) ? prev : [...prev, docItem]));
                          } else {
                            setBatchDocItems((prev) => prev.filter((item) => item !== docItem));
                          }
                        }}
                      />
                      <span>{ENROLLMENT_DOC_ITEM_LABELS[docItem]}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block font-semibold text-slate-700 mb-1.5">Forma de Entrega</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'digital', label: 'Sistema' },
                    { id: 'presencial', label: 'Presencial' },
                    { id: 'ambos', label: 'Ambos' },
                  ] as Array<{ id: EnrollmentDocumentRequestMode; label: string }>
                ).map((modeOpt) => (
                  <button
                    key={modeOpt.id}
                    type="button"
                    onClick={() => setBatchDocMode(modeOpt.id)}
                    className={`p-2 rounded-lg border font-semibold cursor-pointer ${
                      batchDocMode === modeOpt.id
                        ? 'bg-blue-900 text-white border-blue-900'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {modeOpt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Instruções para os Candidatos {batchDocItems.includes('outros') ? '(Obrigatório)' : '(Opcional)'}
              </label>
              <textarea
                rows={2}
                value={batchDocNoteEnrollment}
                onChange={(e) => setBatchDocNoteEnrollment(e.target.value)}
                placeholder="Ex: Envie cópia legível do B.I. e fotografia atualizada no portal de consulta."
                className="w-full p-2.5 border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setBatchDocModalOpen(false)}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = batchRequestEnrollmentDocuments(validSelectedEnrollmentIds, {
                    requestedDocuments: batchDocItems,
                    mode: batchDocMode,
                    note: batchDocNoteEnrollment,
                  });
                  if (res.success) {
                    setBatchDocModalOpen(false);
                    setSelectedEnrollmentIds([]);
                    showFeedback(
                      'success',
                      `Pedido de documentos enviado em lote para ${res.processedCount} candidato(s).`
                    );
                  } else {
                    showFeedback('error', res.error || 'Erro ao solicitar documentos em lote.');
                  }
                }}
                className="px-4 py-2 font-bold text-white bg-amber-700 hover:bg-amber-800 rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Paperclip className="w-3.5 h-3.5" />
                <span>Enviar Pedido em Lote</span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: Recusar Inscrições em Lote */}
      {batchRejectModalOpen && (
        <Modal
          isOpen={batchRejectModalOpen}
          onClose={() => {
            setBatchRejectModalOpen(false);
            setBatchRejectReason('');
          }}
          title={`Recusar Inscrições em Lote (${selectedEnrollmentsList.filter((r) => r.status === 'pendente' || r.status === 'em_analise').length})`}
          description="Indique a justificação oficial a registar em todas as solicitações selecionadas."
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Motivo / Justificação <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={3}
                value={batchRejectReason}
                onChange={(e) => setBatchRejectReason(e.target.value)}
                placeholder="Ex: Documentação incompleta ou fora dos requisitos (mínimo 3 caracteres)."
                className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setBatchRejectModalOpen(false);
                  setBatchRejectReason('');
                }}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={batchRejectReason.trim().length < 3}
                onClick={() => {
                  const res = batchRejectEnrollments(validSelectedEnrollmentIds, batchRejectReason);
                  if (res.success) {
                    setBatchRejectModalOpen(false);
                    setBatchRejectReason('');
                    setSelectedEnrollmentIds([]);
                    showFeedback(
                      'success',
                      `${res.rejectedCount} inscrição(ões) marcada(s) como "Inscrição Recusada" em lote.`
                    );
                  } else {
                    showFeedback('error', res.error || 'Erro ao recusar inscrições em lote.');
                  }
                }}
                className="px-4 py-2 font-bold text-white bg-rose-700 hover:bg-rose-800 disabled:opacity-40 rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Confirmar Recusa em Lote</span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: Impressão em Lote de Cartões Digitais e Fichas de Membros */}
      {batchPrintState && (
        <BatchMemberPrintModal
          members={batchPrintState.members}
          defaultMode={batchPrintState.defaultMode}
          onClose={() => setBatchPrintState(null)}
        />
      )}

      {/* MODAL: Pré-visualização de Comprovativo de Inscrição / Reconfirmação Bem-Sucedida */}
      {viewingCertificate && (
        <Modal
          isOpen={Boolean(viewingCertificate)}
          onClose={() => setViewingCertificate(null)}
          title={viewingCertificate.title}
          description={`Documento N.º ${viewingCertificate.certificateNumber} · Emitido em ${formatDateTimeAO(viewingCertificate.issuedAt)}`}
          maxWidth="lg"
        >
          <div className="space-y-4 text-xs">
            <div
              className={`p-4 rounded-xl border ${
                viewingCertificate.type === 'inscricao'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-blue-50 border-blue-200 text-blue-950'
              }`}
            >
              <div className="font-black text-sm">{viewingCertificate.title}</div>
              <p className="mt-1 leading-relaxed">
                {viewingCertificate.type === 'inscricao'
                  ? `Certificamos que ${viewingCertificate.memberName} concluiu com sucesso o processo oficial de inscrição no clube sob a matrícula ${viewingCertificate.memberManualNumber}.`
                  : `Certificamos que ${viewingCertificate.memberName} concluiu com sucesso a sua reconfirmação de dados no clube${viewingCertificate.reconfirmationPeriodLabel ? ` (${viewingCertificate.reconfirmationPeriodLabel})` : ''} mantendo a matrícula ${viewingCertificate.memberManualNumber}.`}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Nº do Comprovativo</span>
                <span className="font-mono font-bold text-slate-900">{viewingCertificate.certificateNumber}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Matrícula Oficial</span>
                <span className="font-mono font-bold text-slate-900">{viewingCertificate.memberManualNumber}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Nome Completo</span>
                <span className="font-semibold text-slate-900">{viewingCertificate.memberName}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Bilhete de Identidade (B.I.)</span>
                <span className="font-mono font-semibold text-slate-900">{viewingCertificate.identityCardNumber}</span>
              </div>
              {viewingCertificate.enrollmentProtocol && (
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Protocolo de Inscrição</span>
                  <span className="font-mono font-semibold text-slate-900">{viewingCertificate.enrollmentProtocol}</span>
                </div>
              )}
              {(viewingCertificate.reconfirmationPeriodLabel || viewingCertificate.reconfirmationPeriodId) && (
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Período de Reconfirmação</span>
                  <span className="font-semibold text-slate-900">
                    {viewingCertificate.reconfirmationPeriodLabel || viewingCertificate.reconfirmationPeriodId}
                  </span>
                </div>
              )}
              {viewingCertificate.feeReceiptNumbers && viewingCertificate.feeReceiptNumbers.length > 0 && (
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Recibo(s) Associado(s)</span>
                  <span className="font-semibold text-emerald-800">
                    {viewingCertificate.feeReceiptNumbers.join(', ')}
                    {viewingCertificate.feePaidAmountInCents
                      ? ` (${formatKz(viewingCertificate.feePaidAmountInCents)})`
                      : ''}
                  </span>
                </div>
              )}
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Validado por</span>
                <span className="font-semibold text-slate-900">
                  {viewingCertificate.validatedByName || 'Sistema Oficial do Clube'}
                </span>
              </div>
              {viewingCertificate.notes && (
                <div className="sm:col-span-2">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Observações</span>
                  <span className="text-slate-700">{viewingCertificate.notes}</span>
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-center space-y-1">
              <div className="font-black text-xs text-emerald-900">
                {viewingCertificate.type === 'inscricao'
                  ? 'Inscrição Concluída com Sucesso'
                  : 'Reconfirmação Concluída com Sucesso'}
              </div>
              <p className="text-[11px] text-emerald-800 leading-relaxed">
                {viewingCertificate.type === 'inscricao'
                  ? `A inscrição de ${viewingCertificate.memberName} foi validada e concluída com êxito no sistema oficial, dispensando assinaturas físicas.`
                  : `A reconfirmação de ${viewingCertificate.memberName} foi validada e concluída com êxito no sistema oficial, dispensando assinaturas físicas.`}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setViewingCertificate(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => {
                  const matchedMember = state.members.find((m) => m.id === viewingCertificate.memberId);
                  downloadEnrollmentCompletionCertificatePdf({
                    certificate: viewingCertificate,
                    settings: state.settings,
                    member: matchedMember,
                  });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar Comprovativo (PDF)</span>
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
