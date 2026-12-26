import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  AuditLogEntry,
  ClubActivity,
  ClubAnnouncement,
  ClubSettings,
  ExpenseRequest,
  FeeDefinition,
  Member,
  MemberPortalRequest,
  MemberTrainingProgress,
  MonthlyClosing,
  OfficialDocument,
  PaymentProofReport,
  PaymentReceipt,
  RoleType,
  SpecialtyHonor,
  TrainingClass,
  TreasuryAccount,
  UserAccount,
  ModuleName,
  PermissionAction,
  MemberCategory,
  DeletionRequest,
  ClubNotification,
  ChaplaincyRequest,
  ChaplaincyCategory,
  ChaplaincyStatus,
  MemberSuggestion,
  SuggestionCategory,
  SuggestionStatus,
  Message,
  Circular,
  QuotaConfig,
  QuotaDebtWaiver,
  AssociateDirective,
  AssociateDirectivePriority,
  AssociateDirectiveStatus,
  TeamEvaluation,
  MusicItem,
  MemberEnrollmentRequest,
  EnrollmentDocumentRequestMode,
  EnrollmentRequestedDocItem,
  MemberDocumentationStatus,
  EnrollmentScheduleConfig,
  EnrollmentEditScope,
  AttachmentQualityStatus,
  MemberReconfirmationReviewRequest,
  ActivityRsvpStatus,
  ActivityTask,
  TeamChatMessage,
  TeamTask,
  TeamNote,
  TeamAward,
  ViceSecretaryAuthorizationRequest,
  ViceTreasurerDelegationConfig,
  TreasuryAccountTransfer,
  AccountSplitConfig,
  EnrollmentCompletionCertificate,
  EnrollmentReviewChecklistKey,
  EnrollmentReviewChecklistState,
  QuotaAgreementFrequency,
  QuotaInstallment,
  QuotaPaymentAgreement,
  MemberQuotaExemption,
  QuotaExemptionKind,
  MemberTemporaryLeave,
  TemporaryLeaveCategory,
  ReentryFinancialMode,
  JuniorTrainingGrant,
  JuniorTrainingRoleType,
} from '../types';
import {
  canGrantJuniorRole,
  isJuniorGrantActive,
  mergeJuniorTrainingPerformance,
  JuniorPerformanceUpdateInput,
} from '../utils/juniorTraining';
import { offloadLargeBlobsFromCloudState } from '../services/cloudBlobService';
import {
  ClubDatabaseState,
  loadInitialState,
  saveStateToStorage,
  resetToDemoData,
  resetToCleanAdminOnlyState,
  cleanSystemStorageSpace,
  generateNextDocumentNumber,
  isMemberNumberUnique,
  findPotentialDuplicateMember,
  openNewFiscalYear as openNewFiscalYearService,
} from '../services/storageService';
import {
  hasPermission,
  ROLE_PERMISSIONS_MATRIX,
  updatePermission,
  syncPermissionsMatrix,
  ROLE_LABELS,
  canGrantAssociateDirectorModule,
  canGrantWaiveQuotaDebt,
  canGrantTransferFunds,
  canGrantConfigureAccountSplits,
  canGrantApproveEnrollment,
  hasApproveEnrollmentPermission,
  canGrantManageEnrollmentPeriod,
  hasManageEnrollmentPeriodPermission,
  canGrantManageReconfirmationPeriod,
  hasManageReconfirmationPeriodPermission,
  canGrantApproveMemberAccount,
  hasApproveMemberAccountPermission,
  canGrantDeleteMemberUploads,
  hasDeleteMemberUploadsPermission,
  canGrantExportEnrollmentReconfLists,
  canGrantViewActivityFinancials,
  canExecuteMemberDeletion,
  sanitizeRoleType,
  VICE_TREASURER_BLOCKED_TREASURY_ACTIONS,
  canViceSecretaryScheduleMeetings,
  canDraftActivityMinute,
  canAnalyzeReportedReceipts,
  canRegularizeQuotas,
  canApproveOrExecuteExpense,
} from '../services/permissionService';
import {
  clearRememberedLogin,
  isAdminAccount,
} from '../utils/rememberedLogin';
import {
  canUserAuthorizeViceSecretaryOp,
  canUserManageViceMinutePermission,
  canUserManageViceTreasurerDelegation,
  resolveViceTreasurerDelegationConfig,
  buildViceMemberRegistrationAuthorization,
  buildViceMemberUpdateAuthorization,
  buildViceDocStatusAuthorization,
  buildViceActivityAuthorization,
  buildViceRequestReviewAuthorization,
  VICE_SECRETARY_OPERATION_LABELS,
} from '../services/viceRoleService';
import {
  applyPortalRequestToMember,
  hasApplicablePortalRequestChanges,
} from '../services/memberRequestService';
import { resolveMinuteOfficers } from '../utils/documentSigner';
import { applyBatchTrainingRequirementUpdate } from '../utils/associateTrainingUtils';
import {
  canActivityHaveMinute,
  canManageActivityPortalVisibility,
  canManageCommissionParticipants,
  getActivityDateOnly,
  applyBatchAttendanceToActivities,
  isMemberSelectedForCommission,
  normalizeActivityType,
  normalizeActivityStage,
  resolveAutomaticCommissionMemberIds,
} from '../utils/activityUtils';
import {
  canPostInTeamChat,
  canDeleteTeamChatMessage,
  isAssignedTeamLeader,
  isDirectionChatMonitor,
} from '../utils/teamUtils';
import {
  resolveMessageRecipients,
  buildMessageRecipientSummary,
  isMemberMessageRecipient,
  hasMemberConfirmedRead,
} from '../utils/messageUtils';
import {
  applyBatchAssignMembersToUnit,
  applyBatchUpdateMembersCategory,
  applyBatchUpdateMembersDocumentationStatus,
  applyBatchRenewMembersAnnual,
} from '../utils/batchMemberUtils';
import { validateMessageAttachmentSize } from '../utils/fileUpload';
import {
  MemberRegistrationFormData,
  MemberReconfirmationInput,
  EnrollmentReconfirmationExportType,
  EnrollmentReconfirmationPdfResult,
  buildEnrollmentAndReconfirmationPdf,
  validateEnrollmentSubmission,
  buildEnrollmentRequest,
  buildApprovedMemberFromEnrollment,
  markEnrollmentReviewed,
  startEnrollmentReview,
  generateNextMemberId,
  removeEnrollmentRequestsForDeletedMember,
  reconcileApprovedEnrollmentsWithMembers,
  validateEnrollmentScheduleInput,
  evaluateEnrollmentAvailability,
  evaluateMemberReconfirmationPeriodLock,
  formatScheduleDateTimeLabel,
  applyMemberReconfirmation,
  finalizeEndedEnrollmentPeriod,
  buildResubmittedEnrollmentRequest,
  ENROLLMENT_DOC_REQUEST_MODE_LABELS,
  formatRequestedDocumentsSummary,
  applyEnrollmentDocumentRequest,
  applyCandidateDocumentDelivery,
  confirmEnrollmentDocumentsDelivered as confirmEnrollmentDocumentsDeliveredService,
  cancelEnrollmentDocumentRequest as cancelEnrollmentDocumentRequestService,
  ENROLLMENT_EDIT_SCOPE_LABELS,
  toggleEnrollmentCandidateEdit as toggleEnrollmentCandidateEditService,
  applyCandidateEnrollmentUpdate,
  detectReconfirmationDataChanges,
  buildReconfirmationReviewRequest,
  approveReconfirmationReviewRequest as approveReconfirmationReviewRequestService,
  rejectReconfirmationReviewRequest as rejectReconfirmationReviewRequestService,
  buildEnrollmentFeeProofReport,
  findLinkedEnrollmentPaymentProof,
  relinkEnrollmentPaymentRecordsOnApproval,
  buildReactivatedMemberFromEnrollment,
  reopenRejectedEnrollment,
  isMemberBlockedByReconfirmationFee,
  validateReconfirmationFeeInput,
  buildReconfirmationFeeProofReport,
  buildQuickUnchangedReconfirmationInput,
  buildEnrollmentCompletionCertificate,
  upsertEnrollmentCompletionCertificate,
  evaluateMemberTripartiteSemaphore,
  inspectReentryFinancialMemory,
} from '../services/enrollmentService';
import { createAuditLog } from '../services/auditService';
import { getAngolaCurrentYear, getNowISOString, formatDateAO, generateManualNumber } from '../utils/date';
import { formatKz } from '../utils/currency';
import { db, auth, OperationType, handleFirestoreError } from '../firebase';
import { doc, setDoc, updateDoc, getDoc, getDocFromServer, onSnapshot } from 'firebase/firestore';
import { verifyAndRepairMembersIntegrity, sanitizeMemberIntegrity, IntegrityCheckResult } from '../services/memberIntegrityService';
import { ToastMessage } from '../components/common/ToastContainer';
import { playNotificationSound } from '../utils/notificationSound';
import { showNativeNotification, removePushSubscription } from '../services/pushService';
import { isNotificationAuthorizedForUser } from '../utils/notificationSecurity';
import {
  isInstitutionalAccountRecord,
  reconcileUsersAndMembers,
  syncMemberChangesToUsers,
  syncUserWithLinkedMember,
  getStrictLinkedMember,
  removeLinkedAccountsForMember,
  deactivateLinkedAccountsForMember,
  reactivateLinkedAccountsForMember,
  resolveLinkedMember,
  isDirectionMember,
  isDirectionRole,
  buildSelfServiceMemberAccount,
  confirmPendingMemberAccount as confirmPendingMemberAccountService,
  rejectPendingMemberAccount as rejectPendingMemberAccountService,
  isPendingMemberAccountConfirmation,
  sanitizeUserForStorage,
} from '../services/accountSyncService';
import {
  DEFAULT_QUOTA_FEE_ID,
  calculateMemberQuotaSummary,
  getSelectableInstitutionalFees,
  getTodayISODate,
  isFixedQuotaRubric,
  resolveQuotaConfig,
  reverseReceiptFromTreasuryAccounts,
  resolveGeneralAccountId,
  resolveDefaultInflowAccount,
  resolveFeeTargetAccount,
  resolveFeeTargetAccountDetail,
  resolveInflowAccountCredits,
  applyCreditsToTreasuryAccounts,
  calculateMonthlyFiscalSummary,
  calculateMonthlyReconciliationPreview,
  isFiscalPeriodLocked,
  isDateInLockedFiscalPeriod,
  generateQuotaInstallmentSchedule,
  getActiveOrProposedAgreementForMember,
  settleAgreementInstallment,
  hasManageQuotaExemptionsPermission,
  hasWaiveQuotaDebtPermission,
  doesExemptionBelongToMember,
  QUOTA_EXEMPTION_KIND_LABELS,
} from '../services/quotaService';
import {
  buildExemptionFromApprovedLeave,
  hasApproveTemporaryLeavePermission,
  hasOverlappingTemporaryLeave,
  hasRequestTemporaryLeavePermission,
  TEMPORARY_LEAVE_CATEGORY_LABELS,
} from '../services/temporaryLeaveService';
import {
  getNextMonotonicSyncTimestamp,
  hasCloudPayloadChanged,
  isSafeCloudWritePayload,
  shouldSkipIncomingSnapshot,
  getReconnectDelayMs,
  computeDifferentialCloudUpdate,
  estimateJsonByteSize,
  getFirestoreWriteCooldownMs,
  FIRESTORE_MAX_SAFE_PAYLOAD_BYTES,
  getDirtyCloudKeys,
  mergeConcurrentCloudState,
} from '../services/realtimeSyncService';

interface ClubContextValue {
  state: ClubDatabaseState;
  currentUser: UserAccount;
  setCurrentUser: (user: UserAccount, remember?: boolean) => void;
  switchRole: (role: RoleType) => void;
  can: (module: ModuleName, action: PermissionAction) => boolean;
  theme: 'light' | 'dark';
  toggleTheme: () => void;

  // Membros
  addMember: (memberData: Omit<Member, 'id' | 'createdAt' | 'updatedAt'>) => { success: boolean; pendingAuthorization?: boolean; error?: string };
  updateMember: (id: string, updates: Partial<Member>) => { success: boolean; pendingAuthorization?: boolean; error?: string };
  archiveMember: (id: string, reason: string, directionAuthorized?: boolean) => { success: boolean; error?: string };
  unarchiveMember: (id: string) => { success: boolean; error?: string };
  renewMemberAnnual: (id: string, year: number) => { success: boolean; error?: string };
  requestMemberOperation: (targetMemberId: string, operationType: 'arquivamento' | 'eliminacao', reason: string) => { success: boolean; requestId?: string; error?: string };
  decideMemberOperationRequest: (requestId: string, decision: 'aprovado' | 'rejeitado', decisionReason?: string) => { success: boolean; error?: string };
  executeApprovedMemberOperation: (requestId: string) => { success: boolean; error?: string };
  uploadMemberPhoto: (memberId: string, photoBase64: string) => { success: boolean; error?: string };
  deleteMemberPhoto: (memberId: string) => { success: boolean; error?: string };
  submitEnrollmentRequest: (
    data: MemberRegistrationFormData
  ) => Promise<{ success: boolean; request?: MemberEnrollmentRequest; error?: string }>;
  resubmitEnrollmentRequest: (
    rejectedProtocolNumber: string,
    data: MemberRegistrationFormData
  ) => Promise<{ success: boolean; request?: MemberEnrollmentRequest; error?: string }>;
  markEnrollmentUnderReview: (
    requestId: string
  ) => { success: boolean; request?: MemberEnrollmentRequest; error?: string };
  updateEnrollmentReviewMessage: (
    requestId: string,
    reviewMessage: string
  ) => { success: boolean; request?: MemberEnrollmentRequest; error?: string };
  updateEnrollmentReviewChecklist: (
    requestId: string,
    updates: Partial<Record<EnrollmentReviewChecklistKey, boolean>>
  ) => { success: boolean; request?: MemberEnrollmentRequest; error?: string };
  requestEnrollmentDocuments: (
    requestId: string,
    params: {
      requestedDocuments: EnrollmentRequestedDocItem[];
      mode: EnrollmentDocumentRequestMode;
      note?: string;
    }
  ) => { success: boolean; request?: MemberEnrollmentRequest; error?: string };
  confirmEnrollmentDocumentsDelivered: (
    requestId: string
  ) => { success: boolean; request?: MemberEnrollmentRequest; error?: string };
  cancelEnrollmentDocumentRequest: (
    requestId: string
  ) => { success: boolean; request?: MemberEnrollmentRequest; error?: string };
  submitEnrollmentRequestedDocuments: (
    protocolOrRequestId: string,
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
  ) => Promise<{ success: boolean; request?: MemberEnrollmentRequest; error?: string }>;
  toggleEnrollmentCandidateEdit: (
    requestId: string,
    options: {
      allow: boolean;
      allowedScopes?: EnrollmentEditScope[];
      note?: string;
    }
  ) => { success: boolean; request?: MemberEnrollmentRequest; error?: string };
  updateCandidateEnrollmentData: (
    protocolOrRequestId: string,
    data: MemberRegistrationFormData
  ) => Promise<{ success: boolean; request?: MemberEnrollmentRequest; error?: string }>;
  approveEnrollmentRequest: (
    requestId: string,
    options?: {
      manualNumber?: string;
      category?: MemberCategory;
      unitOrTeam?: string;
      reason?: string;
      documentationStatus?: MemberDocumentationStatus;
      missingDocumentsNote?: string;
    }
  ) => {
    success: boolean;
    member?: Member;
    request?: MemberEnrollmentRequest;
    certificate?: EnrollmentCompletionCertificate;
    pendingTreasury?: boolean;
    pendingDirector?: boolean;
    error?: string;
  };
  rejectEnrollmentRequest: (
    requestId: string,
    reason: string
  ) => { success: boolean; error?: string };
  reopenRejectedEnrollmentRequest: (
    requestId: string,
    reason?: string
  ) => { success: boolean; request?: MemberEnrollmentRequest; error?: string };
  reactivateMemberFromEnrollment: (
    requestId: string,
    existingMemberId: string,
    options?: {
      category?: MemberCategory;
      unitOrTeam?: string;
      reason?: string;
      documentationStatus?: MemberDocumentationStatus;
      missingDocumentsNote?: string;
      financialResolution?: {
        mode: ReentryFinancialMode;
        installmentsCount?: number;
        frequency?: QuotaAgreementFrequency;
        firstDueDate?: string;
        reason?: string;
      };
    }
  ) => {
    success: boolean;
    member?: Member;
    request?: MemberEnrollmentRequest;
    certificate?: EnrollmentCompletionCertificate;
    pendingTreasury?: boolean;
    pendingDirector?: boolean;
    error?: string;
  };
  directorDecideEnrollmentWithRejectedFee: (
    requestId: string,
    decision: 'aprovar' | 'recusar',
    options?: {
      reason?: string;
      manualNumber?: string;
      category?: MemberCategory;
      unitOrTeam?: string;
      documentationStatus?: MemberDocumentationStatus;
      missingDocumentsNote?: string;
    }
  ) => {
    success: boolean;
    member?: Member;
    request?: MemberEnrollmentRequest;
    certificate?: EnrollmentCompletionCertificate;
    error?: string;
  };
  batchMarkEnrollmentsUnderReview: (
    requestIds: string[]
  ) => { success: boolean; processedCount: number; skippedCount: number; error?: string };
  batchApproveEnrollments: (
    requestIds: string[],
    options?: {
      unitOrTeam?: string;
      reason?: string;
      documentationMode?: 'auto' | 'regularizado' | 'falta_documento';
      missingDocumentsNote?: string;
    }
  ) => {
    success: boolean;
    approvedCount: number;
    pendingTreasuryCount?: number;
    pendingDirectorCount?: number;
    certificates?: EnrollmentCompletionCertificate[];
    failedItems: Array<{ protocolNumber: string; fullName: string; reason: string }>;
    error?: string;
  };
  batchRequestEnrollmentDocuments: (
    requestIds: string[],
    params: {
      requestedDocuments: EnrollmentRequestedDocItem[];
      mode: EnrollmentDocumentRequestMode;
      note?: string;
    }
  ) => { success: boolean; processedCount: number; skippedCount: number; error?: string };
  batchRejectEnrollments: (
    requestIds: string[],
    reason: string
  ) => { success: boolean; rejectedCount: number; skippedCount: number; error?: string };
  updateMemberDocumentationStatus: (
    memberId: string,
    documentationStatus: MemberDocumentationStatus,
    missingDocumentsNote?: string
  ) => { success: boolean; pendingAuthorization?: boolean; error?: string };
  reopenEnrollments: (schedule: {
    openDate?: string;
    openTime?: string;
    closeDate?: string;
    closeTime?: string;
    enableEnrollments?: boolean;
    enableReconfirmation?: boolean;
    enrollmentFeeEnabled?: boolean;
    enrollmentFeeRequired?: boolean;
    enrollmentFeeDefinitionId?: string;
    enrollmentFeeTitle?: string;
    enrollmentFeeAmountInCents?: number;
    enrollmentFeeAccountId?: string;
    enrollmentFeeAccountName?: string;
    enrollmentFeeAccountNumber?: string;
    enrollmentFeeInstructions?: string;
    allowRejectedResubmissionAfterClose?: boolean;
    requireQuotaRegularizationOnReconfirmation?: boolean;
  }) => { success: boolean; config?: EnrollmentScheduleConfig; error?: string };
  closeEnrollmentsImmediately: (scope?: 'all' | 'enrollments' | 'reconfirmation') => {
    success: boolean;
    config?: EnrollmentScheduleConfig;
    summary?: EnrollmentScheduleConfig['finalizationSummary'];
    error?: string;
  };
  submitMemberReconfirmation: (
    memberId: string,
    data: MemberReconfirmationInput
  ) => Promise<{
    success: boolean;
    member?: Member;
    pendingReview?: boolean;
    reviewRequest?: MemberReconfirmationReviewRequest;
    feePendingTreasury?: boolean;
    feePaymentMode?: 'pagar_agora' | 'numerario_presencial' | 'pagar_depois';
    certificate?: EnrollmentCompletionCertificate;
    error?: string;
  }>;
  approveMemberReconfirmationRequest: (
    reviewRequestId: string,
    reason?: string
  ) => {
    success: boolean;
    member?: Member;
    request?: MemberReconfirmationReviewRequest;
    certificate?: EnrollmentCompletionCertificate;
    error?: string;
  };
  rejectMemberReconfirmationRequest: (
    reviewRequestId: string,
    reason: string
  ) => { success: boolean; request?: MemberReconfirmationReviewRequest; error?: string };
  directorDecideReconfirmationRejectedFee: (
    memberId: string,
    decision: 'solicitar_reenvio' | 'atenuar_isento',
    note?: string
  ) => {
    success: boolean;
    member?: Member;
    certificate?: EnrollmentCompletionCertificate;
    error?: string;
  };
  dispenseReconfirmationTreasuryCondition: (
    memberId: string,
    note: string
  ) => {
    success: boolean;
    member?: Member;
    certificate?: EnrollmentCompletionCertificate;
    error?: string;
  };
  resubmitReconfirmationFeeFromLookup: (
    memberId: string,
    feeData: Pick<
      MemberReconfirmationInput,
      | 'enrollmentFeePaymentMode'
      | 'enrollmentFeePaymentMethod'
      | 'enrollmentFeePaymentDate'
      | 'enrollmentFeeAccountId'
      | 'enrollmentFeeAccountName'
      | 'enrollmentFeeAttachmentFileName'
      | 'enrollmentFeeAttachmentBase64'
      | 'enrollmentFeeAttachmentQualityStatus'
      | 'enrollmentFeeAttachmentQualityNote'
      | 'enrollmentFeeNotes'
      | 'includeOverdueQuotasInPayment'
      | 'overdueQuotasAmountInCents'
      | 'overdueQuotasPeriodsCount'
      | 'overdueQuotasFeeDefinitionId'
      | 'overdueQuotasFeeTitle'
      | 'overdueQuotasPeriodLabel'
    >
  ) => Promise<{ success: boolean; member?: Member; error?: string }>;
  finalizeEnrollmentPeriodIfEnded: () => {
    finalized: boolean;
    summary?: EnrollmentScheduleConfig['finalizationSummary'];
  };
  exportEnrollmentReconfirmationList: (
    listType: EnrollmentReconfirmationExportType
  ) => EnrollmentReconfirmationPdfResult;

  // Tesouraria
  createReceipt: (data: {
    memberId: string;
    feeDefinitionId: string;
    periodLabel: string;
    amountPaidInCents: number;
    paymentMethod: PaymentReceipt['paymentMethod'];
    referenceOrProof?: string;
    notes?: string;
    customDonorName?: string;
    accountId?: string;
    activityId?: string;
  }) => { success: boolean; receipt?: PaymentReceipt; receiptNumber?: string; error?: string };
  cancelReceipt: (id: string, reason: string) => { success: boolean; error?: string };
  updateQuotaConfig: (
    configData: Partial<QuotaConfig> & { amountInCents: number }
  ) => { success: boolean; config?: QuotaConfig; error?: string };
  regularizeMemberQuota: (data: {
    memberId: string;
    amountPaidInCents: number;
    paymentMethod: PaymentReceipt['paymentMethod'];
    periodLabel?: string;
    accountId?: string;
    referenceOrProof?: string;
    notes?: string;
  }) => { success: boolean; receipt?: PaymentReceipt; receiptNumber?: string; error?: string };
  batchRegularizeQuotas: (data: {
    memberIds: string[];
    paymentMethod: PaymentReceipt['paymentMethod'];
    accountId: string;
    periodLabel?: string;
    amountMode: 'debt_balance' | 'fixed_amount';
    fixedAmountInCents?: number;
    referenceOrProof?: string;
    notes?: string;
  }) => {
    success: boolean;
    count?: number;
    skippedCount?: number;
    totalAmountInCents?: number;
    receipts?: PaymentReceipt[];
    error?: string;
  };
  waiveMemberQuotaDebt: (data: {
    memberId: string;
    reason: string;
    customAmountInCents?: number;
  }) => { success: boolean; waiver?: QuotaDebtWaiver; error?: string };
  waiveAllPendingQuotaDebts: (data: {
    memberIds: string[];
    reason: string;
  }) => { success: boolean; count: number; totalWaivedInCents: number; error?: string };
  reverseQuotaDebtWaiver: (
    waiverId: string,
    reason: string
  ) => { success: boolean; error?: string };
  createQuotaAgreement: (data: {
    memberId: string;
    installmentsCount: number;
    frequency: QuotaAgreementFrequency;
    firstDueDate: string;
    agreedTotalInCents?: number;
    notes?: string;
  }) => { success: boolean; agreement?: QuotaPaymentAgreement; error?: string };
  approveQuotaAgreementProposal: (
    agreementId: string,
    notes?: string
  ) => { success: boolean; agreement?: QuotaPaymentAgreement; error?: string };
  rejectQuotaAgreementProposal: (
    agreementId: string,
    reason: string
  ) => { success: boolean; error?: string };
  payQuotaAgreementInstallment: (data: {
    agreementId: string;
    installmentId?: string;
    installmentNumber?: number;
    amountPaidInCents?: number;
    paymentMethod: PaymentReceipt['paymentMethod'];
    accountId?: string;
    referenceOrProof?: string;
    notes?: string;
  }) => {
    success: boolean;
    receipt?: PaymentReceipt;
    agreement?: QuotaPaymentAgreement;
    error?: string;
  };
  cancelQuotaAgreement: (
    agreementId: string,
    reason: string
  ) => { success: boolean; error?: string };
  createQuotaExemption: (data: {
    memberId: string;
    kind: QuotaExemptionKind;
    discountPercent?: number;
    customUnitAmountInCents?: number;
    startDate: string;
    endDate: string;
    reason: string;
    sponsorName?: string;
    notes?: string;
  }) => { success: boolean; exemption?: MemberQuotaExemption; error?: string };
  revokeQuotaExemption: (
    exemptionId: string,
    reason: string
  ) => { success: boolean; error?: string };
  requestTemporaryLeave: (data: {
    memberId: string;
    category: TemporaryLeaveCategory;
    startDate: string;
    endDate: string;
    reason: string;
    notes?: string;
    attachmentFileName?: string;
    attachmentBase64?: string;
    pauseQuotasRequested?: boolean;
    autoApproveIfAllowed?: boolean;
  }) => {
    success: boolean;
    leave?: MemberTemporaryLeave;
    exemption?: MemberQuotaExemption;
    error?: string;
  };
  submitMemberTemporaryLeaveRequest: (data: {
    category: TemporaryLeaveCategory;
    startDate: string;
    endDate: string;
    reason: string;
    notes?: string;
    attachmentFileName?: string;
    attachmentBase64?: string;
    pauseQuotasRequested?: boolean;
  }) => {
    success: boolean;
    leave?: MemberTemporaryLeave;
    error?: string;
  };
  forwardTemporaryLeaveToTreasury: (
    leaveId: string,
    note?: string
  ) => {
    success: boolean;
    leave?: MemberTemporaryLeave;
    error?: string;
  };
  extendTemporaryLeave: (
    leaveId: string,
    newEndDate: string,
    note?: string
  ) => {
    success: boolean;
    leave?: MemberTemporaryLeave;
    error?: string;
  };
  approveTemporaryLeave: (
    leaveId: string,
    reviewNote?: string
  ) => {
    success: boolean;
    leave?: MemberTemporaryLeave;
    exemption?: MemberQuotaExemption;
    error?: string;
  };
  rejectTemporaryLeave: (
    leaveId: string,
    reason: string
  ) => { success: boolean; error?: string };
  endOrCancelTemporaryLeave: (
    leaveId: string,
    mode: 'encerrar' | 'cancelar',
    reason: string,
    effectiveEndDate?: string
  ) => { success: boolean; leave?: MemberTemporaryLeave; error?: string };
  createExpense: (data: {
    title: string;
    description: string;
    category: string;
    amountInCents: number;
    accountId?: string;
    activityId?: string;
    invoiceFileName?: string;
    invoiceBase64?: string;
  }) => { success: boolean; error?: string; expenseId?: string };
  approveExpense: (id: string, reason?: string) => { success: boolean; error?: string };
  rejectExpense: (id: string, reason: string) => { success: boolean; error?: string };
  payExpense: (
    id: string,
    accountId: string,
    proofUrl?: string,
    proofAttachment?: { fileName?: string; base64?: string }
  ) => { success: boolean; error?: string };
  closeFiscalMonth: (
    year: number,
    month: number,
    options?: {
      verifiedBalancesByAccountId?: Record<string, number>;
      reconciliationNotes?: string;
    }
  ) => { success: boolean; error?: string; closing?: MonthlyClosing };
  reopenFiscalMonth: (id: string, reason: string) => { success: boolean; error?: string };

  // Atividades e Reuniões
  createActivity: (data: Omit<ClubActivity, 'id' | 'createdAt' | 'tasks' | 'attendees'>) => { success: boolean; pendingAuthorization?: boolean; error?: string; activity?: ClubActivity; id?: string };
  updateActivity: (
    id: string,
    data: Partial<Omit<ClubActivity, 'id' | 'createdAt' | 'tasks' | 'attendees' | 'minute' | 'rsvps'>>
  ) => { success: boolean; pendingAuthorization?: boolean; error?: string; activity?: ClubActivity };
  updateActivityStage: (id: string, stage: ClubActivity['stage']) => { success: boolean; error?: string };
  decideActivityApproval: (
    id: string,
    decision: 'aprovar' | 'devolver',
    notes?: string
  ) => { success: boolean; error?: string };
  toggleActivityPortalVisibility: (id: string, visible: boolean) => { success: boolean; error?: string };
  updateCommissionParticipants: (
    activityId: string,
    participantMemberIds: string[]
  ) => { success: boolean; error?: string };
  deleteActivity: (id: string) => { success: boolean; error?: string };
  toggleAttendance: (activityId: string, memberId: string, present: boolean, notes?: string, justified?: boolean) => void;
  batchToggleAttendance: (activityId: string, memberIds: string[], present: boolean, notes?: string, justified?: boolean) => void;
  addTaskToActivity: (activityId: string, task: Omit<ClubActivity['tasks'][0], 'id'>) => { success: boolean; error?: string };
  updateTaskStatus: (activityId: string, taskId: string, status: ClubActivity['tasks'][0]['status']) => { success: boolean; error?: string };
  updateTaskInActivity: (
    activityId: string,
    taskId: string,
    updates: Partial<Omit<ActivityTask, 'id'>>
  ) => { success: boolean; error?: string };
  deleteTaskFromActivity: (activityId: string, taskId: string) => { success: boolean; error?: string };
  saveMinuteToActivity: (
    activityId: string,
    minuteData: Omit<NonNullable<ClubActivity['minute']>, 'id' | 'minuteNumber'>,
    tasksToAdd?: Omit<ActivityTask, 'id'>[]
  ) => { success: boolean; minuteNumber?: string; error?: string };
  submitActivityRsvp: (
    activityId: string,
    status: ActivityRsvpStatus,
    note?: string
  ) => { success: boolean; error?: string };

  // Formação
  updateTrainingProgress: (
    progressId: string,
    completedReqs: number[],
    notes?: string
  ) => { success: boolean; error?: string };
  createTrainingProgress: (
    memberId: string,
    type: 'classe' | 'especialidade',
    targetId: string,
    targetTitle: string,
    totalRequirements: number
  ) => { success: boolean; error?: string };
  batchEnrollTrainingProgress: (data: {
    memberIds: string[];
    type: 'classe' | 'especialidade';
    targetId: string;
    targetTitle: string;
    totalRequirements: number;
    instructorUserId?: string;
    instructorName?: string;
  }) => { success: boolean; createdCount?: number; skippedCount?: number; error?: string };
  assignTrainingInstructor: (
    progressId: string,
    instructorUserId: string,
    instructorName: string
  ) => { success: boolean; error?: string };
  batchUpdateTrainingRequirements: (data: {
    progressIds: string[];
    requirementNumber: number;
    completed: boolean;
    notes?: string;
  }) => { success: boolean; updatedCount?: number; error?: string };
  approveFinalTraining: (progressId: string) => { success: boolean; error?: string };
  revokeTrainingApproval: (progressId: string) => { success: boolean; error?: string };
  deleteTrainingProgress: (progressId: string) => { success: boolean; error?: string };

  // Documentos
  createOfficialDoc: (
    type: OfficialDocument['documentType'],
    title: string,
    content: Record<string, unknown>,
    issuedToName?: string,
    issuedToMemberId?: string
  ) => { success: boolean; docNumber?: string; error?: string };
  cancelOfficialDoc: (id: string, reason: string) => { success: boolean; error?: string };

  // Portal do Membro & Pedidos
  submitPortalRequest: (data: {
    category: MemberPortalRequest['category'];
    requestSubtype?: MemberPortalRequest['requestSubtype'];
    subject: string;
    details: string;
    proposedChanges?: MemberPortalRequest['proposedChanges'];
    attachmentFileName?: string;
    attachmentBase64?: string;
    attachmentTargetType?: MemberPortalRequest['attachmentTargetType'];
    attachmentDocumentTitle?: string;
    markDocumentationRegularized?: boolean;
    resubmittedFromRequestId?: string;
  }) => { success: boolean; request?: MemberPortalRequest; error?: string };
  respondToRequest: (
    requestId: string,
    status: MemberPortalRequest['status'],
    responseNotes: string,
    options?: { applyChanges?: boolean; markDocumentationRegularized?: boolean }
  ) => { success: boolean; pendingAuthorization?: boolean; error?: string };
  submitPaymentProof: (data: {
    feeDefinitionId: string;
    feeTitle: string;
    amountInCents: number;
    paymentMethod: PaymentProofReport['paymentMethod'];
    referenceCode: string;
    paymentDate: string;
    attachmentFileName: string;
    attachmentBase64?: string;
    accountId?: string;
    resubmittedFromProofId?: string;
    notes?: string;
    quotaAgreementId?: string;
    quotaInstallmentId?: string;
    quotaInstallmentNumber?: number;
  }) => { success: boolean; error?: string };
  verifyPaymentProof: (
    proofId: string,
    approve: boolean,
    rejectionReason?: string,
    targetAccountId?: string
  ) => {
    success: boolean;
    enrollmentApprovedName?: string;
    escalatedToDirectorName?: string;
    reconfirmationApprovedName?: string;
    reconfirmationRejectedEscalatedName?: string;
    certificate?: EnrollmentCompletionCertificate;
    error?: string;
  };
  submitChaplaincyRequest: (data: { category: ChaplaincyCategory; subject: string; message: string; confidential: boolean }) => { success: boolean; error?: string };
  respondToChaplaincyRequest: (requestId: string, status: ChaplaincyStatus, responseNotes: string) => { success: boolean; error?: string };

  // Sugestões à Direção (Canal Confidencial Membro ↔ Diretor)
  submitMemberSuggestion: (data: {
    category: SuggestionCategory;
    subject: string;
    content: string;
    isAnonymous?: boolean;
  }) => { success: boolean; error?: string };
  markSuggestionAsViewed: (suggestionId: string) => { success: boolean; error?: string };
  respondToSuggestion: (suggestionId: string, responseContent: string, markAsViewed?: boolean) => { success: boolean; error?: string };
  deleteSuggestion: (suggestionId: string) => { success: boolean; error?: string };

  addAnnouncement: (
    title: string,
    content: string,
    urgency: ClubAnnouncement['urgency'],
    targetAudience: ClubAnnouncement['targetAudience']
  ) => { success: boolean; error?: string };
  // Circulares
  createCircular: (data: Omit<Circular, 'id' | 'publishedAt' | 'publishedByUserId' | 'publishedByName' | 'readBy'>) => { success: boolean; error?: string };
  markCircularAsRead: (circularId: string) => void;
  deleteCircular: (circularId: string) => void;

  // Notificações
  addNotification: (data: Omit<ClubNotification, 'id' | 'timestamp' | 'read'>) => void;
  markNotificationAsRead: (notificationId: string) => void;
  markAllNotificationsAsRead: () => void;
  deleteNotification: (notificationId: string) => void;
  clearAllNotifications: () => void;
  toasts: ToastMessage[];
  addToast: (title: string, message: string, type?: 'success' | 'warning' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
  soundEnabled: boolean;
  toggleSoundEnabled: () => void;

  // Utilizadores & Administração
  createUserAccount: (user: Omit<UserAccount, 'id' | 'createdAt'>) => { success: boolean; error?: string };
  createSelfServiceMemberAccount: (
    memberId: string,
    password: string,
    confirmPassword: string
  ) => Promise<{ success: boolean; account?: UserAccount; error?: string }>;
  approvePendingMemberAccount: (
    userId: string
  ) => { success: boolean; account?: UserAccount; error?: string };
  rejectPendingMemberAccount: (
    userId: string,
    reason?: string
  ) => { success: boolean; error?: string };
  toggleUserActive: (userId: string) => { success: boolean; error?: string };
  deleteUserAccount: (userId: string) => { success: boolean; error?: string };
  updateSettings: (newSettings: Partial<ClubSettings>) => void;
  updateShareMessageTemplates: (
    templates: Partial<Record<'nova' | 'reconfirmacao' | 'estado' | 'portal' | 'protocolo', string>>
  ) => { success: boolean; error?: string };
  openNewFiscalYear: (year: number) => { success: boolean; error?: string };
  manualPasswordReset: (userId: string, newPassword: string) => { success: boolean; error?: string };
  requestPasswordReset: (identifier: string) => { success: boolean; error?: string };
  resetAllDemoData: () => void;
  resetToCleanAdminOnlyState: () => { success: boolean; error?: string };
  cleanSystemStorageSpace: () => Promise<{ success: boolean; error?: string }>;
  importBackupJson: (jsonData: string) => { success: boolean; error?: string };
  exportBackupJson: () => string;
  updateRolePermission: (role: RoleType, module: ModuleName, action: PermissionAction, add: boolean) => { success: boolean; error?: string };
  createFeeDefinition: (data: Omit<FeeDefinition, 'id'>) => { success: boolean; id?: string; error?: string };
  updateFeeDefinition: (id: string, data: Partial<FeeDefinition>) => { success: boolean; error?: string };
  createTrainingClass: (data: { title: string; code?: string; minimumAge: number; requirements?: string[] }) => { success: boolean; id?: string; error?: string };
  updateTrainingClass: (id: string, titleOrData: string | { title: string; code?: string; minimumAge?: number; requirements?: string[] }, minimumAge?: number, requirementsCount?: number) => { success: boolean; error?: string };
  deleteTrainingClass: (id: string) => { success: boolean; error?: string };
  createSpecialtyHonor: (data: { title: string; code?: string; category: SpecialtyHonor['category']; requirements?: string[] }) => { success: boolean; id?: string; error?: string };
  updateSpecialtyHonor: (id: string, titleOrData: string | { title: string; code?: string; category?: SpecialtyHonor['category']; requirements?: string[] }, category?: string, requirementsCount?: number) => { success: boolean; error?: string };
  deleteSpecialtyHonor: (id: string) => { success: boolean; error?: string };
  addUnit: (name: string, leaderUserId?: string) => { success: boolean; error?: string };
  updateUnit: (id: string, name: string, leaderUserId?: string) => { success: boolean; error?: string };
  deleteUnit: (id: string) => { success: boolean; error?: string };
  assignMemberToUnit: (memberId: string, unitOrTeam?: string) => { success: boolean; pendingAuthorization?: boolean; error?: string };
  batchAssignMembersToUnit: (
    memberIds: string[],
    unitOrTeam?: string
  ) => { success: boolean; updatedCount?: number; skippedCount?: number; error?: string };
  deleteMember: (id: string, directionAuthorized?: boolean, reason?: string) => { success: boolean; error?: string };
  selfResetPassword: (newPassword: string) => { success: boolean; error?: string; nextAllowedDate?: string; daysRemaining?: number };
  updateMemberCategory: (memberId: string, category: MemberCategory) => { success: boolean; pendingAuthorization?: boolean; error?: string };
  decideViceSecretaryAuthorization: (
    authId: string,
    authorize: boolean,
    reason?: string
  ) => { success: boolean; error?: string };
  grantViceSecretaryMinutePermission: (
    activityId: string,
    granted: boolean
  ) => { success: boolean; error?: string };
  requestViceSecretaryMinutePermission: (
    activityId: string
  ) => { success: boolean; error?: string };
  updateViceTreasurerPermissions: (
    updates: Partial<ViceTreasurerDelegationConfig>
  ) => { success: boolean; error?: string };
  grantJuniorTrainingAccess: (
    userId: string,
    roleType: JuniorTrainingRoleType,
    durationDays: number
  ) => { success: boolean; error?: string };
  revokeJuniorTrainingAccess: (grantId: string) => { success: boolean; error?: string };
  recordJuniorTrainingProgress: (
    grantId: string,
    update: JuniorPerformanceUpdateInput
  ) => { success: boolean; error?: string };
  batchUpdateMembersCategory: (
    memberIds: string[],
    category: MemberCategory
  ) => { success: boolean; updatedCount?: number; skippedCount?: number; error?: string };
  batchUpdateMembersDocumentationStatus: (
    memberIds: string[],
    documentationStatus: MemberDocumentationStatus,
    missingDocumentsNote?: string
  ) => { success: boolean; updatedCount?: number; skippedCount?: number; error?: string };
  batchRenewMembersAnnual: (
    memberIds: string[],
    year: number
  ) => { success: boolean; updatedCount?: number; skippedCount?: number; error?: string };
  createTreasuryAccount: (data: Omit<TreasuryAccount, 'id' | 'currentBalanceInCents' | 'active'>) => { success: boolean; id?: string; error?: string };
  deleteTreasuryAccount: (id: string) => { success: boolean; error?: string };
  transferTreasuryFunds: (data: {
    fromAccountId: string;
    toAccountId: string;
    amountInCents: number;
    reason: string;
  }) => { success: boolean; transfer?: TreasuryAccountTransfer; error?: string };
  updateAccountSplitConfig: (config: AccountSplitConfig) => {
    success: boolean;
    config?: AccountSplitConfig;
    error?: string;
  };
  updateDefaultInflowAccount: (accountId: string) => {
    success: boolean;
    account?: TreasuryAccount;
    error?: string;
  };
  deleteFeeDefinition: (id: string) => { success: boolean; error?: string };
  updateUserRole: (userId: string, newRole: RoleType) => { success: boolean; error?: string };
  updateUserAccount: (userId: string, data: Partial<UserAccount> & { manualNumber?: string }, newPassword?: string) => { success: boolean; error?: string };
  sendMessage: (data: Omit<Message, 'id' | 'createdAt' | 'read'>) => { success: boolean; error?: string };
  markMessageAsRead: (messageId: string, memberId: string) => void;
  replyToMessage: (messageId: string, content: string) => { success: boolean; error?: string };
  deleteMessage: (messageId: string) => { success: boolean; error?: string };
  syncFromCloud: (remoteState: Partial<ClubDatabaseState>) => ClubDatabaseState;
  forceSyncCloud: () => Promise<{ success: boolean; queuedOffline?: boolean; error?: string; code?: string }>;
  refreshFromCloud: () => Promise<boolean>;
  runIntegrityVerification: () => Promise<{ success: boolean; result: IntegrityCheckResult }>;

  // Gabinete Exclusivo do Diretor-associado
  createAssociateDirective: (data: {
    title: string;
    description: string;
    targetUnitName: string;
    assignedLeaderName?: string;
    priority: AssociateDirectivePriority;
    dueDate: string;
    checklistNotes?: string;
  }) => { success: boolean; directive?: AssociateDirective; error?: string };
  updateAssociateDirectiveStatus: (
    id: string,
    status: AssociateDirectiveStatus,
    checklistNotes?: string
  ) => { success: boolean; error?: string };
  deleteAssociateDirective: (id: string) => { success: boolean; error?: string };
  saveTeamEvaluation: (data: {
    unitId: string;
    unitName: string;
    periodLabel: string;
    disciplineScore: number;
    teamworkScore: number;
    punctualityScore: number;
    trainingCommitmentScore: number;
    observations?: string;
  }) => { success: boolean; evaluation?: TeamEvaluation; error?: string };
  deleteTeamEvaluation: (id: string) => { success: boolean; error?: string };

  // Módulo de Música e Louvor
  createMusicItem: (
    data: Omit<MusicItem, 'id' | 'createdAt'>
  ) => Promise<{ success: boolean; item?: MusicItem; error?: string; warning?: string }>;
  updateMusicItem: (
    id: string,
    data: Partial<MusicItem>
  ) => Promise<{ success: boolean; item?: MusicItem; error?: string; warning?: string }>;
  deleteMusicItem: (id: string) => Promise<{ success: boolean; error?: string; warning?: string }>;

  // Módulo Minha Equipa & Chat Interno
  sendTeamChatMessage: (data: {
    unitId: string;
    content: string;
  }) => { success: boolean; message?: TeamChatMessage; error?: string };
  deleteTeamChatMessage: (messageId: string) => { success: boolean; error?: string };
  createTeamTask: (data: {
    unitId: string;
    title: string;
    description?: string;
    assignedMemberName?: string;
    dueDate: string;
  }) => { success: boolean; task?: TeamTask; error?: string };
  updateTeamTaskStatus: (taskId: string, status: 'pendente' | 'concluido') => { success: boolean; error?: string };
  deleteTeamTask: (taskId: string) => { success: boolean; error?: string };
  createTeamNote: (data: {
    unitId: string;
    title: string;
    content: string;
  }) => { success: boolean; note?: TeamNote; error?: string };
  deleteTeamNote: (noteId: string) => { success: boolean; error?: string };
  createTeamAward: (data: {
    unitId: string;
    title: string;
    date: string;
    description?: string;
  }) => { success: boolean; award?: TeamAward; error?: string };
  deleteTeamAward: (awardId: string) => { success: boolean; error?: string };

  isQuotaExceeded?: boolean;
  isCloudLoading: boolean;
}

const ClubContext = createContext<ClubContextValue | undefined>(undefined);

const getInitialUserSession = (): UserAccount | null => {
  if (typeof window === 'undefined') return null;
  const session = sessionStorage.getItem('pioapp_current_user');
  if (session) {
    try {
      const parsed = JSON.parse(session);
      if (parsed && parsed.id && parsed.role) {
        const sanitized = sanitizeUserForStorage(parsed);
        return sanitized;
      }
    } catch {
      sessionStorage.removeItem('pioapp_current_user');
    }
  }
  const local = localStorage.getItem('pioapp_current_user');
  if (local) {
    try {
      const parsed = JSON.parse(local);
      if (parsed && parsed.id && parsed.role) {
        if (isAdminAccount(parsed)) {
          localStorage.removeItem('pioapp_current_user');
          localStorage.removeItem('pioapp_authenticated_session');
          clearRememberedLogin();
          return null;
        }
        const sanitized = sanitizeUserForStorage(parsed);
        return sanitized;
      }
    } catch {
      localStorage.removeItem('pioapp_current_user');
    }
  }
  return null;
};

const syncStoredSessionUser = (user: UserAccount) => {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(sanitizeUserForStorage(user));
    if (isAdminAccount(user)) {
      localStorage.removeItem('pioapp_current_user');
      localStorage.removeItem('pioapp_authenticated_session');
      sessionStorage.setItem('pioapp_current_user', serialized);
      sessionStorage.setItem('pioapp_authenticated_session', 'true');
      return;
    }
    if (localStorage.getItem('pioapp_authenticated_session') || localStorage.getItem('pioapp_current_user')) {
      localStorage.setItem('pioapp_current_user', serialized);
    } else if (sessionStorage.getItem('pioapp_authenticated_session') || sessionStorage.getItem('pioapp_current_user')) {
      sessionStorage.setItem('pioapp_current_user', serialized);
    }
  } catch {
    // Ignorado em ambientes restritos
  }
};

export const ClubProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setRawState] = useState<ClubDatabaseState>(() => {
    const loaded = loadInitialState();
    if (loaded && loaded.settings) {
      loaded.settings.permissionsMatrix = syncPermissionsMatrix(loaded.settings.permissionsMatrix);
    }
    const savedUser = getInitialUserSession();
    if (savedUser) {
      loaded.currentUser = savedUser;
    }
    return loaded;
  });

  const stateRef = React.useRef<ClubDatabaseState>(state);
  const setState = (updater: React.SetStateAction<ClubDatabaseState>) => {
    const next = typeof updater === 'function' ? updater(stateRef.current) : updater;
    stateRef.current = next;
    setRawState(next);
  };

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const isRemoteUpdateRef = React.useRef(false);
  const hasLoadedFromCloudRef = React.useRef(typeof window === 'undefined');
  const cloudConfirmedEmptyRef = React.useRef(false);
  const lastPushedUpdatedAtRef = React.useRef<string>('');
  const lastInitiatedPushStateRef = React.useRef<ClubDatabaseState | null>(null);
  const lastInitiatedPushUpdatedAtRef = React.useRef<string>('');
  const lastRemoteUpdatedAtRef = React.useRef<string>('');
  const lastMonotonicTimestampRef = React.useRef<string>('');
  const lastCloudStateRef = React.useRef<ClubDatabaseState | null>(null);
  const isPushInFlightRef = React.useRef(false);
  const activePushDrainPromiseRef = React.useRef<
    Promise<{ success: boolean; queuedOffline?: boolean; error?: string; code?: string }> | null
  >(null);
  const queuedPushStateRef = React.useRef<{ state: ClubDatabaseState; allowEmptyWrite?: boolean } | null>(null);
  const pendingOfflineStateRef = React.useRef<{ state: ClubDatabaseState; allowEmptyWrite?: boolean } | null>(null);
  const broadcastChannelRef = React.useRef<BroadcastChannel | null>(null);
  const refreshFromCloudRef = React.useRef<((force?: boolean) => Promise<boolean>) | null>(null);
  const lastConfirmedCloudFieldsRef = React.useRef<Record<string, unknown> | null>(null);
  const writeCooldownUntilMsRef = React.useRef<number>(0);
  const rateLimitAttemptRef = React.useRef<number>(0);
  const lastPushTimestampMsRef = React.useRef<number>(0);
  const pendingAutoFinalizationPeriodIdRef = React.useRef<string | null>(null);
  const pushedAutoFinalizedPeriodsRef = React.useRef<Set<string>>(new Set());
  const [isCloudLoading, setIsCloudLoading] = useState<boolean>(typeof window !== 'undefined');
  const [isQuotaExceeded, setIsQuotaExceeded] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined' && localStorage.getItem('theme') === 'dark') {
      return 'dark';
    }
    return 'light';
  });

  useEffect(() => {
    const metaTheme =
      typeof document !== 'undefined'
        ? document.querySelector('meta[name="theme-color"]')
        : null;
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
      if (metaTheme) metaTheme.setAttribute('content', '#020617');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
      if (metaTheme) metaTheme.setAttribute('content', '#0f172a');
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };

  // Normaliza e substitui o estado local diretamente pela fonte única de verdade da nuvem (sem ressuscitar dados locais antigos)
  const normalizeCloudState = (remoteData: Partial<ClubDatabaseState>, prev: ClubDatabaseState): ClubDatabaseState => {
    const remoteUsers = Array.isArray(remoteData.users) ? remoteData.users : prev.users;
    const remoteSettings = remoteData.settings
      ? {
          ...prev.settings,
          ...remoteData.settings,
          units: Array.isArray(remoteData.settings.units)
            ? remoteData.settings.units.map((u: any) => ({
                id: u.id,
                name: u.name,
                ...(u.leaderUserId ? { leaderUserId: u.leaderUserId } : {}),
                active: u.active !== false,
              }))
            : prev.settings.units,
          permissionsMatrix: syncPermissionsMatrix(remoteData.settings.permissionsMatrix),
          viceTreasurerConfig: resolveViceTreasurerDelegationConfig(remoteData.settings.viceTreasurerConfig),
        }
      : prev.settings;

    const configuredUnitNames = new Set(
      (remoteSettings.units || []).map((u) => String(u.name || '').trim().toLowerCase())
    );

    const allowedCategories: MemberCategory[] = ['embaixador', 'lider', 'aspirante'];
    const rawMembers = Array.isArray(remoteData.members) ? remoteData.members : [];
    const migratedMembers = rawMembers.map((m: any) => {
      let cat = m?.category;
      if (cat === 'desbravador' || cat === 'aventureiro') cat = 'aspirante';
      else if (cat === 'conselheiro' || cat === 'apoio') cat = 'lider';
      else if (!allowedCategories.includes(cat)) cat = 'embaixador';

      const rawUnit = typeof m?.unitOrTeam === 'string' ? m.unitOrTeam.trim() : '';
      const cleanUnit =
        !rawUnit || (rawUnit.toLowerCase() === 'unidade águias' && !configuredUnitNames.has('unidade águias'))
          ? undefined
          : rawUnit;

      return { ...m, category: cat, unitOrTeam: cleanUnit };
    });

    const sanitizedMembers = verifyAndRepairMembersIntegrity(migratedMembers).sanitizedMembers;
    const rawEnrollments = Array.isArray(remoteData.enrollmentRequests) ? remoteData.enrollmentRequests : [];
    const remoteDeletions = Array.isArray(remoteData.deletionRequests) ? remoteData.deletionRequests : [];
    const remoteAuditLogs = Array.isArray(remoteData.auditLogs) ? remoteData.auditLogs : [];
    const reconciledEnrollments = reconcileApprovedEnrollmentsWithMembers(
      sanitizedMembers,
      rawEnrollments,
      remoteSettings.currentYear || getAngolaCurrentYear(),
      remoteDeletions,
      remoteAuditLogs
    );
    const reconciled = reconcileUsersAndMembers(remoteUsers, reconciledEnrollments.members);

    const finalizedOnSync = finalizeEndedEnrollmentPeriod({
      members: reconciled.members,
      enrollmentRequests: reconciledEnrollments.enrollmentRequests,
      config: remoteSettings.enrollmentConfig,
    });
    const postFinalizedMembers = finalizedOnSync.hasChanges ? finalizedOnSync.members : reconciled.members;
    const postFinalizedUsers = finalizedOnSync.hasChanges
      ? reconcileUsersAndMembers(reconciled.users, postFinalizedMembers).users
      : reconciled.users;
    const postFinalizedSettings = finalizedOnSync.hasChanges
      ? { ...remoteSettings, enrollmentConfig: finalizedOnSync.config }
      : remoteSettings;

    // Atualiza em tempo real os dados do utilizador atualmente autenticado neste dispositivo (ex: nome, email, Nº de Membro, cargo, estado ativo)
    let nextCurrentUser = prev.currentUser
      ? sanitizeUserForStorage(prev.currentUser)
      : prev.currentUser;
    if (prev.currentUser && prev.currentUser.id !== 'INST-001' && postFinalizedUsers.length > 0) {
      const liveUser = postFinalizedUsers.find(
        (u) =>
          u.id === prev.currentUser.id ||
          (u.linkedMemberId && prev.currentUser.linkedMemberId && u.linkedMemberId === prev.currentUser.linkedMemberId) ||
          (u.email && prev.currentUser.email && u.email.toLowerCase() === prev.currentUser.email.toLowerCase())
      );
      if (liveUser) {
        nextCurrentUser = sanitizeUserForStorage(liveUser);
        syncStoredSessionUser(nextCurrentUser);
      }
    }

    const periodFinalLogId = `AUD-FIN-${finalizedOnSync.config?.periodId || 'ENROLLMENT'}`;
    const alreadyHasFinalLog = remoteAuditLogs.some((l) => l.id === periodFinalLogId);

    return {
      ...prev,
      ...remoteData,
      users: postFinalizedUsers,
      members: postFinalizedMembers,
      fees: Array.isArray(remoteData.fees) ? remoteData.fees : [],
      accounts: Array.isArray(remoteData.accounts) && remoteData.accounts.length > 0 ? remoteData.accounts : prev.accounts,
      receipts: Array.isArray(remoteData.receipts) ? remoteData.receipts : [],
      expenses: Array.isArray(remoteData.expenses) ? remoteData.expenses : [],
      monthlyClosings: Array.isArray(remoteData.monthlyClosings) ? remoteData.monthlyClosings : [],
      activities: Array.isArray(remoteData.activities)
        ? remoteData.activities.map((act) => ({
            ...act,
            type: normalizeActivityType(act?.type),
            stage: normalizeActivityStage(act?.stage),
          }))
        : [],
      classes: Array.isArray(remoteData.classes) ? remoteData.classes : [],
      specialties: Array.isArray(remoteData.specialties) ? remoteData.specialties : [],
      trainingProgress: Array.isArray(remoteData.trainingProgress) ? remoteData.trainingProgress : [],
      documents: Array.isArray(remoteData.documents) ? remoteData.documents : [],
      circulars: Array.isArray(remoteData.circulars) ? remoteData.circulars : [],
      paymentProofs: Array.isArray(remoteData.paymentProofs) ? remoteData.paymentProofs : [],
      auditLogs:
        finalizedOnSync.hasChanges && !alreadyHasFinalLog
          ? [
              {
                ...createAuditLog(
                  'SISTEMA-PERIODO',
                  'Sistema Automático',
                  'diretor',
                  'members',
                  'FINALIZACAO_AUTOMATICA_PERIODO_INSCRICAO',
                  `Período de inscrições e reconfirmação encerrado automaticamente (${(finalizedOnSync.summary?.keptActiveCount || 0) + (finalizedOnSync.summary?.activatedCount || 0)} ativos · ${finalizedOnSync.summary?.archivedCount || 0} arquivados).`,
                  finalizedOnSync.config?.periodId || 'ENROLLMENT_PERIOD',
                  'Período de Inscrições e Reconfirmação'
                ),
                id: periodFinalLogId,
              },
              ...remoteAuditLogs,
            ]
          : remoteAuditLogs,
      notifications: Array.isArray(remoteData.notifications) ? remoteData.notifications : [],
      deletionRequests: remoteDeletions,
      chaplaincyRequests: Array.isArray(remoteData.chaplaincyRequests) ? remoteData.chaplaincyRequests : [],
      suggestions: Array.isArray(remoteData.suggestions) ? remoteData.suggestions : [],
      messages: Array.isArray(remoteData.messages) ? remoteData.messages : [],
      associateDirectives: Array.isArray(remoteData.associateDirectives) ? remoteData.associateDirectives : [],
      teamEvaluations: Array.isArray(remoteData.teamEvaluations) ? remoteData.teamEvaluations : [],
      quotaWaivers: Array.isArray(remoteData.quotaWaivers) ? remoteData.quotaWaivers : [],
      quotaAgreements: Array.isArray(remoteData.quotaAgreements) ? remoteData.quotaAgreements : [],
      quotaExemptions: Array.isArray(remoteData.quotaExemptions) ? remoteData.quotaExemptions : [],
      temporaryLeaves: Array.isArray(remoteData.temporaryLeaves) ? remoteData.temporaryLeaves : [],
      musicItems: Array.isArray(remoteData.musicItems) ? remoteData.musicItems : (prev.musicItems || []),
      enrollmentRequests: reconciledEnrollments.enrollmentRequests,
      reconfirmationRequests: Array.isArray(remoteData.reconfirmationRequests) ? remoteData.reconfirmationRequests : [],
      enrollmentCertificates: Array.isArray(remoteData.enrollmentCertificates) ? remoteData.enrollmentCertificates : [],
      requests: Array.isArray(remoteData.requests) ? remoteData.requests : [],
      teamChatMessages: Array.isArray(remoteData.teamChatMessages) ? remoteData.teamChatMessages : [],
      teamTasks: Array.isArray(remoteData.teamTasks) ? remoteData.teamTasks : [],
      teamNotes: Array.isArray(remoteData.teamNotes) ? remoteData.teamNotes : [],
      teamAwards: Array.isArray(remoteData.teamAwards) ? remoteData.teamAwards : [],
      viceSecretaryAuthorizations: Array.isArray(remoteData.viceSecretaryAuthorizations)
        ? remoteData.viceSecretaryAuthorizations
        : [],
      accountTransfers: Array.isArray(remoteData.accountTransfers)
        ? remoteData.accountTransfers
        : [],
      juniorTrainingGrants: Array.isArray(remoteData.juniorTrainingGrants)
        ? remoteData.juniorTrainingGrants
        : [],
      settings: postFinalizedSettings,
      currentUser: nextCurrentUser,
    };
  };

  const applyRemoteCloudState = (remoteData: Partial<ClubDatabaseState>): ClubDatabaseState => {
    const remoteUpdatedAt = remoteData.updatedAt || '';
    if (remoteUpdatedAt) {
      lastRemoteUpdatedAtRef.current = remoteUpdatedAt;
      const parsedMs = Date.parse(remoteUpdatedAt);
      if (Number.isFinite(parsedMs)) {
        lastMonotonicTimestampRef.current = getNextMonotonicSyncTimestamp(
          lastMonotonicTimestampRef.current,
          parsedMs
        );
      }
    }
    try {
      lastConfirmedCloudFieldsRef.current = JSON.parse(JSON.stringify(remoteData || {}));
    } catch {
      lastConfirmedCloudFieldsRef.current = null;
    }
    hasLoadedFromCloudRef.current = true;
    cloudConfirmedEmptyRef.current = false;
    isRemoteUpdateRef.current = true;
    lastInitiatedPushStateRef.current = null;
    const prevFinalizedPeriodId = remoteData.settings?.enrollmentConfig?.finalizedPeriodId;
    const normalized = normalizeCloudState(remoteData, stateRef.current);
    const nextFinalizedPeriodId = normalized.settings.enrollmentConfig?.finalizedPeriodId;
    if (
      nextFinalizedPeriodId &&
      nextFinalizedPeriodId !== prevFinalizedPeriodId &&
      !pushedAutoFinalizedPeriodsRef.current.has(nextFinalizedPeriodId)
    ) {
      pendingAutoFinalizationPeriodIdRef.current = nextFinalizedPeriodId;
    }
    stateRef.current = normalized;
    setState(normalized);
    setIsCloudLoading(false);
    return normalized;
  };

  // Mantém stateRef.current sincronizado imediatamente mesmo entre múltiplas mutações síncronas na mesma ação
  const commitState = (
    updater: ClubDatabaseState | ((prev: ClubDatabaseState) => ClubDatabaseState),
    options?: { saveLocal?: boolean; pushCloud?: boolean; allowEmptyWrite?: boolean }
  ): ClubDatabaseState => {
    const prev = stateRef.current;
    const next = typeof updater === 'function' ? updater(prev) : updater;
    stateRef.current = next;
    setState(next);
    if (options?.saveLocal !== false) {
      saveStateToStorage(next);
    }
    if (options?.pushCloud) {
      pushToFirestore(next, { allowEmptyWrite: options.allowEmptyWrite });
    }
    return next;
  };

  // Executa uma escrita atómica e diferencial para o Firestore
  const executeSingleFirestorePush = async (
    stateToPush: ClubDatabaseState,
    options?: { allowEmptyWrite?: boolean }
  ): Promise<{ success: boolean; queuedOffline?: boolean; error?: string; code?: string }> => {
    if (!options?.allowEmptyWrite && !isSafeCloudWritePayload(stateToPush, cloudConfirmedEmptyRef.current)) {
      return {
        success: false,
        error: 'A sincronização inicial com a nuvem ainda não foi concluída. Aguarde um instante e tente novamente.',
      };
    }

    if (Date.now() < writeCooldownUntilMsRef.current) {
      pendingOfflineStateRef.current = { state: stateToPush, allowEmptyWrite: options?.allowEmptyWrite };
      return {
        success: false,
        queuedOffline: true,
        code: 'resource-exhausted',
        error: 'Limite temporário de escritas no Firestore atingido. A alteração foi guardada localmente para envio posterior.',
      };
    }

    const prevMonotonic = lastMonotonicTimestampRef.current;
    const prevPushed = lastPushedUpdatedAtRef.current;

    try {
      const { currentUser: _localUser, ...cloudState } = stateToPush;
      delete (cloudState as any).deletedUserEmails;
      delete (cloudState as any).deletedUserIds;

      // Garantir integridade e sincronização contínua contas <-> membros antes de enviar para a nuvem
      if (Array.isArray(cloudState.members) && cloudState.members.length > 0) {
        const integrityCheck = verifyAndRepairMembersIntegrity(cloudState.members);
        cloudState.members = integrityCheck.sanitizedMembers;
      }
      if (Array.isArray(cloudState.users) && Array.isArray(cloudState.members)) {
        const syncedCloud = reconcileUsersAndMembers(cloudState.users, cloudState.members);
        cloudState.users = syncedCloud.users;
        cloudState.members = syncedCloud.members;
      }

      const syncTimestamp = getNextMonotonicSyncTimestamp(
        lastMonotonicTimestampRef.current || lastRemoteUpdatedAtRef.current || lastPushedUpdatedAtRef.current
      );

      const serializedPayload = JSON.parse(
        JSON.stringify({
          ...cloudState,
          updatedAt: syncTimestamp,
        })
      ) as Record<string, unknown>;

      const offloadRes = await offloadLargeBlobsFromCloudState(serializedPayload);
      if (!offloadRes.success) {
        return {
          success: false,
          code: offloadRes.code || 'blob-upload-error',
          error: offloadRes.error || 'Erro ao enviar anexos para a nuvem.',
        };
      }
      const payloadToSend = offloadRes.payload as Record<string, unknown>;

      const diffResult = computeDifferentialCloudUpdate({
        nextPayload: payloadToSend,
        lastConfirmedFields: lastConfirmedCloudFieldsRef.current,
        canUsePartialUpdate:
          hasLoadedFromCloudRef.current &&
          !cloudConfirmedEmptyRef.current &&
          !options?.allowEmptyWrite,
      });

      if (diffResult.mode === 'noop') {
        pendingOfflineStateRef.current = null;
        return { success: true };
      }

      const outgoingBytes = estimateJsonByteSize(diffResult.payload);
      if (outgoingBytes > FIRESTORE_MAX_SAFE_PAYLOAD_BYTES) {
        return {
          success: false,
          code: 'invalid-argument',
          error:
            'O volume de dados a enviar excede o limite de 1 MB por documento no Firestore. Utilize "Limpar Dados na Nuvem" ou reduza anexos antes de continuar.',
        };
      }

      const mainStateDocRef = doc(db, 'club_data', 'main_state');
      if (diffResult.mode === 'update') {
        try {
          await updateDoc(mainStateDocRef, diffResult.payload);
        } catch (updateErr: any) {
          if (String(updateErr?.code || '') === 'not-found') {
            await setDoc(mainStateDocRef, payloadToSend, { merge: true });
          } else {
            throw updateErr;
          }
        }
      } else {
        await setDoc(mainStateDocRef, payloadToSend, { merge: true });
      }

      lastPushTimestampMsRef.current = Date.now();
      if (diffResult.mode === 'update' && lastConfirmedCloudFieldsRef.current) {
        lastConfirmedCloudFieldsRef.current = {
          ...lastConfirmedCloudFieldsRef.current,
          ...diffResult.payload,
        };
      } else {
        lastConfirmedCloudFieldsRef.current = payloadToSend;
      }
      lastMonotonicTimestampRef.current = syncTimestamp;
      lastPushedUpdatedAtRef.current = syncTimestamp;
      pendingOfflineStateRef.current = null;
      cloudConfirmedEmptyRef.current = false;
      rateLimitAttemptRef.current = 0;
      writeCooldownUntilMsRef.current = 0;
      setIsQuotaExceeded(false);

      if (broadcastChannelRef.current) {
        try {
          broadcastChannelRef.current.postMessage({ type: 'CLOUD_PUSHED', updatedAt: syncTimestamp });
        } catch {
          // Ignorado em navegadores sem canal ativo
        }
      }
      return { success: true };
    } catch (err: any) {
      lastMonotonicTimestampRef.current = prevMonotonic;
      lastPushedUpdatedAtRef.current = prevPushed;
      const errCode = String(err?.code || '');
      const errMsg = String(err?.message || err || '');

      if (
        errCode === 'resource-exhausted' ||
        errMsg.includes('resource-exhausted') ||
        errMsg.includes('Quota limit exceeded') ||
        errMsg.includes('maximum bandwidth') ||
        errMsg.includes('quota')
      ) {
        rateLimitAttemptRef.current += 1;
        writeCooldownUntilMsRef.current = Date.now() + getFirestoreWriteCooldownMs(rateLimitAttemptRef.current);
        setIsQuotaExceeded(true);
        pendingOfflineStateRef.current = { state: stateToPush, allowEmptyWrite: options?.allowEmptyWrite };
        console.warn('Cota ou largura de banda do Firestore atingida temporariamente; a aplicar pausa exponencial.');
        return {
          success: false,
          queuedOffline: true,
          code: errCode || 'resource-exhausted',
          error: 'Limite temporário de escritas no Firestore atingido. A alteração foi guardada localmente para envio posterior.',
        };
      } else if (errCode === 'permission-denied' || errMsg.includes('permission')) {
        reportFirestorePermissionError(err, OperationType.WRITE, 'club_data/main_state');
        return {
          success: false,
          code: 'permission-denied',
          error: 'Permissão negada ao gravar no Firestore. Verifique as regras de segurança da base de dados.',
        };
      } else if (
        errCode === 'invalid-argument' ||
        errMsg.toLowerCase().includes('maximum') ||
        errMsg.toLowerCase().includes('exceeds')
      ) {
        console.error('Erro de estrutura ou limite de tamanho no documento Firestore:', err);
        return {
          success: false,
          code: errCode || 'invalid-argument',
          error: 'O documento global na nuvem excedeu o limite de tamanho (1 MB) ou contém campos inválidos para o Firestore.',
        };
      } else if (errCode === 'unavailable' || errMsg.includes('the client is offline')) {
        pendingOfflineStateRef.current = { state: stateToPush, allowEmptyWrite: options?.allowEmptyWrite };
        console.warn('Sincronização com o Firestore em fila (ligação temporariamente indisponível):', errMsg);
        return {
          success: false,
          queuedOffline: true,
          code: errCode || 'unavailable',
          error: 'Sem ligação ativa ao servidor Firestore. A alteração foi colocada em fila para sincronização automática.',
        };
      } else {
        pendingOfflineStateRef.current = { state: stateToPush, allowEmptyWrite: options?.allowEmptyWrite };
        console.error('Erro de escrita na sincronização em tempo real do Firestore:', err);
        return {
          success: false,
          code: errCode || 'unknown',
          error: errMsg || 'Erro ao gravar dados no Firestore.',
        };
      }
    }
  };

  // Escrita serializada e coalescida no Firestore (evita corridas fora de ordem, rajadas de banda e ecos offline)
  const pushToFirestore = async (
    stateToPush: ClubDatabaseState,
    options?: { allowEmptyWrite?: boolean }
  ): Promise<{ success: boolean; queuedOffline?: boolean; error?: string; code?: string }> => {
    if (!db || !(db as any).app) {
      return { success: false, error: 'Ligação ao Firestore não disponível neste ambiente.' };
    }
    if (!options?.allowEmptyWrite && !isSafeCloudWritePayload(stateToPush, cloudConfirmedEmptyRef.current)) {
      return {
        success: false,
        error: 'A aguardar sincronização inicial com o Firestore antes de gravar alterações.',
      };
    }

    lastCloudStateRef.current = stateToPush;
    lastInitiatedPushStateRef.current = stateToPush;
    lastInitiatedPushUpdatedAtRef.current = stateToPush.updatedAt || '';

    if (Date.now() < writeCooldownUntilMsRef.current) {
      pendingOfflineStateRef.current = { state: stateToPush, allowEmptyWrite: options?.allowEmptyWrite };
      return {
        success: false,
        queuedOffline: true,
        code: 'resource-exhausted',
        error: 'Limite temporário de escritas no Firestore em recuperação. A alteração aguarda o fim da pausa automática.',
      };
    }

    queuedPushStateRef.current = { state: stateToPush, allowEmptyWrite: options?.allowEmptyWrite };

    if (isPushInFlightRef.current && activePushDrainPromiseRef.current) {
      return activePushDrainPromiseRef.current;
    }

    const drainPromise = (async (): Promise<{ success: boolean; queuedOffline?: boolean; error?: string; code?: string }> => {
      isPushInFlightRef.current = true;
      let lastResult: { success: boolean; queuedOffline?: boolean; error?: string; code?: string } = { success: true };
      try {
        while (queuedPushStateRef.current) {
          const elapsedSinceLastPush = Date.now() - lastPushTimestampMsRef.current;
          if (elapsedSinceLastPush < 450) {
            await new Promise((resolve) => setTimeout(resolve, 450 - elapsedSinceLastPush));
          }
          if (!queuedPushStateRef.current) break;
          const nextJob = queuedPushStateRef.current;
          queuedPushStateRef.current = null;
          lastResult = await executeSingleFirestorePush(nextJob.state, { allowEmptyWrite: nextJob.allowEmptyWrite });
          if (lastResult.code === 'resource-exhausted') {
            break;
          }
        }
        return lastResult;
      } finally {
        isPushInFlightRef.current = false;
        activePushDrainPromiseRef.current = null;
      }
    })();

    activePushDrainPromiseRef.current = drainPromise;
    return drainPromise;
  };

  // Sincronização externa direta (usado no login ou carregamento explícito) retornando estado já normalizado
  const syncFromCloud = (remoteState: Partial<ClubDatabaseState>): ClubDatabaseState => {
    return applyRemoteCloudState(remoteState);
  };

  const refreshFromCloud = async (): Promise<boolean> => {
    if (refreshFromCloudRef.current) {
      return refreshFromCloudRef.current(true);
    }
    return false;
  };

  const forceSyncCloud = async (): Promise<{ success: boolean; queuedOffline?: boolean; error?: string; code?: string }> => {
    const liveState = stateRef.current;
    const integrity = verifyAndRepairMembersIntegrity(liveState.members);
    const baseConfirmed = lastConfirmedCloudFieldsRef.current;
    const dirtyKeys = getDirtyCloudKeys(
      liveState as unknown as Record<string, unknown>,
      baseConfirmed
    );

    if (!integrity.hasIssues && baseConfirmed && dirtyKeys.length === 0) {
      // Sem alterações locais pendentes: efetua atualização imediata a partir da nuvem
      const refreshed = await refreshFromCloud();
      return refreshed
        ? { success: true }
        : { success: false, queuedOffline: true, error: 'Não foi possível contactar a nuvem neste momento.' };
    }

    const updatedState = integrity.hasIssues
      ? commitState(
          (prev) => ({
            ...prev,
            members: integrity.sanitizedMembers,
            updatedAt: getNowISOString(),
          }),
          { saveLocal: true, pushCloud: false }
        )
      : { ...liveState, updatedAt: getNowISOString() };
    return pushToFirestore(updatedState);
  };

  // Executa verificação ativa de integridade em todos os membros e sincroniza com o banco de dados principal
  const runIntegrityVerification = async (): Promise<{ success: boolean; result: IntegrityCheckResult }> => {
    const liveState = stateRef.current;
    const checkResult = verifyAndRepairMembersIntegrity(liveState.members);
    if (checkResult.hasIssues) {
      const now = getNowISOString();
      const updatedState = commitState(
        (prev) => ({ ...prev, members: checkResult.sanitizedMembers, updatedAt: now }),
        { saveLocal: true, pushCloud: false }
      );
      await pushToFirestore(updatedState);
      logAction(
        'audit',
        'VERIFICACAO_INTEGRIDADE',
        `Verificação de integridade executada: ${checkResult.fixedCount} membro(s) sincronizados com o banco de dados principal do Firestore.`
      );
    } else {
      await pushToFirestore(liveState);
    }
    return { success: true, result: checkResult };
  };

  const reportFirestorePermissionError = (error: unknown, operationType: OperationType, path: string) => {
    try {
      handleFirestoreError(error, operationType, path);
    } catch {
      // Erro estruturado já registado via handleFirestoreError para diagnóstico
    }
  };

  // 1. CARREGAMENTO INICIAL + ESCUTA EM TEMPO REAL AUTO-RECUPERÁVEL + SINCRONIZAÇÃO MULTI-ABA/REDE
  useEffect(() => {
    let active = true;
    let unsubSnapshot: (() => void) | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectAttempt = 0;
    let lastRefreshMs = 0;
    let isRefreshingNow = false;

    // Desbloqueia apenas o spinner visual se a rede demorar; NUNCA marca hasLoadedFromCloudRef=true sem resposta real
    const safetyTimer = setTimeout(() => {
      if (active) {
        setIsCloudLoading(false);
      }
    }, 4500);

    const flushPendingOfflinePush = async () => {
      if (!active || !pendingOfflineStateRef.current) return;
      if (Date.now() < writeCooldownUntilMsRef.current) return;
      const pending = pendingOfflineStateRef.current;
      pendingOfflineStateRef.current = null;
      await pushToFirestore(pending.state, { allowEmptyWrite: pending.allowEmptyWrite });
    };

    const refreshLiveCloudSnapshot = async (force: boolean = false): Promise<boolean> => {
      if (!active || !db || !(db as any).app) return false;
      const nowMs = Date.now();
      if (!force && (isRefreshingNow || nowMs - lastRefreshMs < 2500)) {
        return false;
      }
      isRefreshingNow = true;
      lastRefreshMs = nowMs;

      try {
        await flushPendingOfflinePush();
        const mainStateRef = doc(db, 'club_data', 'main_state');
        let snap: any = null;
        try {
          snap = await getDocFromServer(mainStateRef);
        } catch {
          try {
            snap = await getDoc(mainStateRef);
          } catch {
            snap = null;
          }
        }

        if (!active) return false;
        if (snap && snap.exists()) {
          const cloudData = snap.data() as ClubDatabaseState;
          const isEchoOrSame = shouldSkipIncomingSnapshot({
            remoteUpdatedAt: cloudData?.updatedAt,
            lastRemoteUpdatedAt: lastRemoteUpdatedAtRef.current,
            lastPushedUpdatedAt: lastPushedUpdatedAtRef.current,
            hasPendingWrites: snap.metadata?.hasPendingWrites,
          });
          if (cloudData && !isEchoOrSame) {
            if (isPushInFlightRef.current || queuedPushStateRef.current || pendingOfflineStateRef.current) {
              // Fusão 3-vias por módulo para nunca descartar atualizações de outros módulos enquanto há fila local
              const localPending =
                queuedPushStateRef.current?.state ||
                pendingOfflineStateRef.current?.state ||
                stateRef.current;
              const merged = mergeConcurrentCloudState({
                localState: localPending as unknown as Record<string, unknown>,
                remoteState: cloudData as unknown as Record<string, unknown>,
                baseConfirmedFields: lastConfirmedCloudFieldsRef.current,
              });
              try {
                lastConfirmedCloudFieldsRef.current = JSON.parse(JSON.stringify(cloudData || {}));
              } catch {
                // mantém base anterior se falhar serialização
              }
              if (cloudData.updatedAt) {
                lastRemoteUpdatedAtRef.current = cloudData.updatedAt;
              }
              const mergedTyped = normalizeCloudState(
                merged.mergedState as Partial<ClubDatabaseState>,
                stateRef.current
              );
              isRemoteUpdateRef.current = true;
              stateRef.current = mergedTyped;
              setState(mergedTyped);
              if (merged.keptLocalDirtyKeys.length > 0) {
                pendingOfflineStateRef.current = {
                  state: mergedTyped,
                  allowEmptyWrite: pendingOfflineStateRef.current?.allowEmptyWrite,
                };
                if (queuedPushStateRef.current) {
                  queuedPushStateRef.current = {
                    state: mergedTyped,
                    allowEmptyWrite: queuedPushStateRef.current.allowEmptyWrite,
                  };
                }
              } else {
                pendingOfflineStateRef.current = null;
                queuedPushStateRef.current = null;
              }
              hasLoadedFromCloudRef.current = true;
              setIsCloudLoading(false);
            } else {
              applyRemoteCloudState(cloudData);
            }
          } else {
            hasLoadedFromCloudRef.current = true;
            setIsCloudLoading(false);
          }
          return true;
        } else if (snap && !snap.exists()) {
          hasLoadedFromCloudRef.current = true;
          cloudConfirmedEmptyRef.current = true;
          setIsCloudLoading(false);
          return true;
        }
        return false;
      } finally {
        isRefreshingNow = false;
      }
    };

    refreshFromCloudRef.current = refreshLiveCloudSnapshot;

    const clearPendingReconnect = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const attachRealtimeListener = () => {
      if (!active || !db || !(db as any).app) return;
      clearPendingReconnect();
      if (unsubSnapshot) {
        try {
          unsubSnapshot();
        } catch {
          // Ignora falha ao fechar subscrição antiga
        }
        unsubSnapshot = null;
      }

      unsubSnapshot = onSnapshot(
        doc(db, 'club_data', 'main_state'),
        (docSnap) => {
          if (!active) return;
          reconnectAttempt = 0;

          if (!docSnap.exists()) {
            hasLoadedFromCloudRef.current = true;
            cloudConfirmedEmptyRef.current = true;
            setIsCloudLoading(false);
            return;
          }

          const remoteData = docSnap.data() as ClubDatabaseState;
          if (!remoteData) return;

          const isEchoOrSame = shouldSkipIncomingSnapshot({
            remoteUpdatedAt: remoteData.updatedAt,
            lastRemoteUpdatedAt: lastRemoteUpdatedAtRef.current,
            lastPushedUpdatedAt: lastPushedUpdatedAtRef.current,
            hasPendingWrites: docSnap.metadata?.hasPendingWrites,
          });
          if (isEchoOrSame) {
            hasLoadedFromCloudRef.current = true;
            setIsCloudLoading(false);
            return;
          }

          if (
            isPushInFlightRef.current ||
            Boolean(queuedPushStateRef.current) ||
            Boolean(pendingOfflineStateRef.current)
          ) {
            // Fusão 3-vias em tempo real: adota imediatamente alterações remotas de outros módulos sem perder alterações locais pendentes
            const localPending =
              queuedPushStateRef.current?.state ||
              pendingOfflineStateRef.current?.state ||
              stateRef.current;
            const merged = mergeConcurrentCloudState({
              localState: localPending as unknown as Record<string, unknown>,
              remoteState: remoteData as unknown as Record<string, unknown>,
              baseConfirmedFields: lastConfirmedCloudFieldsRef.current,
            });
            try {
              lastConfirmedCloudFieldsRef.current = JSON.parse(JSON.stringify(remoteData || {}));
            } catch {
              // mantém base anterior
            }
            if (remoteData.updatedAt) {
              lastRemoteUpdatedAtRef.current = remoteData.updatedAt;
            }
            if (merged.adoptedRemoteKeys.length > 0 || merged.mergedConflictKeys.length > 0) {
              const mergedTyped = normalizeCloudState(
                merged.mergedState as Partial<ClubDatabaseState>,
                stateRef.current
              );
              isRemoteUpdateRef.current = true;
              stateRef.current = mergedTyped;
              setState(mergedTyped);
              if (merged.keptLocalDirtyKeys.length > 0) {
                pendingOfflineStateRef.current = {
                  state: mergedTyped,
                  allowEmptyWrite: pendingOfflineStateRef.current?.allowEmptyWrite,
                };
                if (queuedPushStateRef.current) {
                  queuedPushStateRef.current = {
                    state: mergedTyped,
                    allowEmptyWrite: queuedPushStateRef.current.allowEmptyWrite,
                  };
                }
              } else {
                pendingOfflineStateRef.current = null;
                queuedPushStateRef.current = null;
              }
            }
            hasLoadedFromCloudRef.current = true;
            setIsCloudLoading(false);
            return;
          }

          applyRemoteCloudState(remoteData);
        },
        (error) => {
          if (!active) return;

          if (
            error?.code === 'resource-exhausted' ||
            error?.message?.includes('resource-exhausted') ||
            error?.message?.includes('Quota limit exceeded')
          ) {
            setIsQuotaExceeded(true);
          } else if (error?.code === 'permission-denied') {
            reportFirestorePermissionError(error, OperationType.GET, 'club_data/main_state');
            return;
          } else {
            console.warn('Aviso na escuta em tempo real do Firestore (a agendar reconexão):', error?.message || error);
          }

          // Re-subscrição automática com backoff exponencial (um onSnapshot com erro não volta a emitir sem nova subscrição)
          if (unsubSnapshot) {
            try {
              unsubSnapshot();
            } catch {
              // Ignorado
            }
            unsubSnapshot = null;
          }

          const delayMs = getReconnectDelayMs(reconnectAttempt);
          reconnectAttempt += 1;
          clearPendingReconnect();
          reconnectTimer = setTimeout(() => {
            if (!active) return;
            refreshLiveCloudSnapshot(true).finally(() => {
              if (active) attachRealtimeListener();
            });
          }, delayMs);
        }
      );
    };

    const loadInitialFromCloud = async () => {
      if (!db || !(db as any).app) {
        hasLoadedFromCloudRef.current = true;
        setIsCloudLoading(false);
        clearTimeout(safetyTimer);
        return;
      }

      const mainStateRef = doc(db, 'club_data', 'main_state');
      let snap: any = null;

      try {
        snap = await getDocFromServer(mainStateRef);
      } catch (err: any) {
        if (err?.code === 'permission-denied') {
          reportFirestorePermissionError(err, OperationType.GET, 'club_data/main_state');
        } else if (err?.code === 'unavailable' || err?.message?.includes('the client is offline')) {
          await new Promise((r) => setTimeout(r, 1000));
          if (!active) return;
          try {
            snap = await getDocFromServer(mainStateRef);
          } catch {
            try {
              snap = await getDoc(mainStateRef);
            } catch {
              snap = null;
            }
          }
        } else {
          try {
            snap = await getDoc(mainStateRef);
          } catch {
            snap = null;
          }
        }
      }

      if (!active) return;

      if (snap && snap.exists()) {
        const cloudData = snap.data() as ClubDatabaseState;
        if (cloudData) {
          applyRemoteCloudState(cloudData);
        } else {
          hasLoadedFromCloudRef.current = true;
          setIsCloudLoading(false);
        }
      } else if (snap && !snap.exists()) {
        // Base de dados na nuvem confirmadamente vazia: inicializa apenas com conta técnica limpa
        const cleanAdmin = resetToCleanAdminOnlyState();
        hasLoadedFromCloudRef.current = true;
        cloudConfirmedEmptyRef.current = true;
        isRemoteUpdateRef.current = true;
        setState((prev) => ({
          ...cleanAdmin,
          currentUser: prev.currentUser && prev.currentUser.id === 'INST-001' ? prev.currentUser : cleanAdmin.currentUser,
        }));
        setIsCloudLoading(false);
      } else {
        setIsCloudLoading(false);
      }

      clearTimeout(safetyTimer);

      // Inicia escuta em tempo real apenas após confirmar a ligação inicial sem corrida de handshakes
      attachRealtimeListener();
    };

    loadInitialFromCloud().catch((err) => {
      console.warn('Aviso ao carregar dados da nuvem na inicialização:', err);
      if (active) {
        setIsCloudLoading(false);
        attachRealtimeListener();
      }
    });

    // Canal instantâneo entre abas do mesmo navegador
    if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
      try {
        const channel = new BroadcastChannel('pioapp_cloud_sync_channel');
        broadcastChannelRef.current = channel;
        channel.onmessage = (event) => {
          if (!active) return;
          if (event?.data?.type === 'CLOUD_PUSHED') {
            refreshLiveCloudSnapshot(true);
          }
        };
      } catch {
        broadcastChannelRef.current = null;
      }
    }

    const handleOnline = () => {
      if (!active) return;
      reconnectAttempt = 0;
      refreshLiveCloudSnapshot(true).finally(() => {
        if (active && !unsubSnapshot) {
          attachRealtimeListener();
        }
      });
    };

    const handleFocusOrVisibility = () => {
      if (!active) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      refreshLiveCloudSnapshot(false).then(() => {
        if (active && !unsubSnapshot) {
          attachRealtimeListener();
        }
      });
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('focus', handleFocusOrVisibility);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleFocusOrVisibility);
    }

    // Verificação periódica suave enquanto a aba está visível para garantir alinhamento caso o socket caia silenciosamente
    const periodicTimer = setInterval(() => {
      if (!active) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      refreshLiveCloudSnapshot(false);
    }, 60000);

    return () => {
      active = false;
      clearTimeout(safetyTimer);
      clearPendingReconnect();
      clearInterval(periodicTimer);
      if (unsubSnapshot) {
        unsubSnapshot();
      }
      if (broadcastChannelRef.current) {
        try {
          broadcastChannelRef.current.close();
        } catch {
          // Ignorado
        }
        broadcastChannelRef.current = null;
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('focus', handleFocusOrVisibility);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleFocusOrVisibility);
      }
    };
  }, []);

  // 2. LIQUIDAÇÃO AUTOMÁTICA DO PERÍODO DE INSCRIÇÕES E RECONFIRMAÇÃO QUANDO TERMINA A DATA/HORA ESTIPULADA
  useEffect(() => {
    const config = state.settings.enrollmentConfig;
    if (
      !config ||
      !config.enableReconfirmation ||
      !config.periodId ||
      config.finalizedPeriodId === config.periodId
    ) {
      return;
    }

    const checkAndFinalize = () => {
      const liveState = stateRef.current;
      if (!liveState.currentUser || liveState.currentUser.id === 'USR-GUEST') {
        return;
      }
      const result = finalizeEndedEnrollmentPeriod({
        members: liveState.members,
        enrollmentRequests: liveState.enrollmentRequests || [],
        config: liveState.settings.enrollmentConfig,
      });
      if (!result.hasChanges || !result.config) return;

      const periodFinalLogId = `AUD-FIN-${result.config.periodId || 'ENROLLMENT'}`;
      const now = getNowISOString();
      const totalActive = (result.summary?.keptActiveCount || 0) + (result.summary?.activatedCount || 0);
      const totalArchived = result.summary?.archivedCount || 0;

      if (result.config.periodId) {
        pushedAutoFinalizedPeriodsRef.current.add(result.config.periodId);
      }

      commitState(
        (prev) => {
          const reconciled = reconcileUsersAndMembers(prev.users, result.members);
          const alreadyLogged = prev.auditLogs.some((l) => l.id === periodFinalLogId);
          const auditEntry = {
            ...createAuditLog(
              'SISTEMA-PERIODO',
              'Sistema Automático',
              'diretor',
              'members',
              'FINALIZACAO_AUTOMATICA_PERIODO_INSCRICAO',
              `Fim do período de inscrições e reconfirmação: ${totalActive} membro(s) ativo(s) e ${totalArchived} membro(s) arquivado(s) por falta de reconfirmação (contas desativadas).`,
              result.config!.periodId || 'ENROLLMENT_PERIOD',
              'Período de Inscrições e Reconfirmação'
            ),
            id: periodFinalLogId,
          };

          return {
            ...prev,
            members: reconciled.members,
            users: reconciled.users,
            settings: {
              ...prev.settings,
              enrollmentConfig: result.config,
            },
            auditLogs: alreadyLogged ? prev.auditLogs : [auditEntry, ...prev.auditLogs],
            updatedAt: now,
          };
        },
        { saveLocal: true, pushCloud: true }
      );
    };

    checkAndFinalize();
    const timer = setInterval(checkAndFinalize, 15000);
    return () => clearInterval(timer);
  }, [
    state.currentUser?.id,
    state.settings.enrollmentConfig?.periodId,
    state.settings.enrollmentConfig?.enableReconfirmation,
    state.settings.enrollmentConfig?.finalizedPeriodId,
  ]);

  // 2B. Persiste na nuvem (apenas uma vez e após sessão autenticada) o fecho automático detetado em sincronização remota
  useEffect(() => {
    const pendingPeriodId = pendingAutoFinalizationPeriodIdRef.current;
    if (
      !pendingPeriodId ||
      !hasLoadedFromCloudRef.current ||
      !state.currentUser ||
      state.currentUser.id === 'USR-GUEST' ||
      isQuotaExceeded ||
      Date.now() < writeCooldownUntilMsRef.current
    ) {
      return;
    }

    pendingAutoFinalizationPeriodIdRef.current = null;
    if (pushedAutoFinalizedPeriodsRef.current.has(pendingPeriodId)) {
      return;
    }
    pushedAutoFinalizedPeriodsRef.current.add(pendingPeriodId);
    void pushToFirestore({
      ...stateRef.current,
      updatedAt: getNowISOString(),
    });
  }, [state.currentUser?.id, state.settings.enrollmentConfig?.finalizedPeriodId, isQuotaExceeded]);

  // 3. ENVIO CONTÍNUO DE ALTERAÇÕES LOCAIS PARA A NUVEM (APÓS CARREGAMENTO INICIAL DA NUVEM)
  useEffect(() => {
    // Nunca envia o estado inicial vazio antes de confirmar o estado vivo do Firestore
    if (!hasLoadedFromCloudRef.current) {
      return;
    }

    // Não reenvia se a alteração veio de uma atualização remota recebida via onSnapshot/getDocFromServer
    if (isRemoteUpdateRef.current) {
      isRemoteUpdateRef.current = false;
      lastCloudStateRef.current = state;
      return;
    }

    // Ignora alterações estritamente locais (ex: login/logout ou troca local de currentUser sem tocar dados do clube)
    if (!hasCloudPayloadChanged(lastCloudStateRef.current, state)) {
      return;
    }

    lastCloudStateRef.current = state;

    // Evita escrita duplicada quando a ação já enviou diretamente esta exata versão ou referência de estado
    if (
      state === lastInitiatedPushStateRef.current ||
      (state.updatedAt &&
        (state.updatedAt === lastPushedUpdatedAtRef.current ||
          state.updatedAt === lastInitiatedPushUpdatedAtRef.current))
    ) {
      return;
    }

    const timer = setTimeout(() => {
      pushToFirestore(state);
    }, 150);

    return () => clearTimeout(timer);
  }, [state]);

  const currentUser = state.currentUser;

  const setCurrentUser = (user: UserAccount, remember: boolean = false) => {
    const nowISO = new Date().toISOString();
    const updatedUser = { ...user, lastLogin: nowISO };
    const safeUser = sanitizeUserForStorage(updatedUser);
    const effectiveRemember = remember && !isAdminAccount(safeUser);
    // Atualiza sessão local sem forçar reescrita desnecessária de todo o array de utilizadores no Firestore a cada login
    setState((prev) => ({
      ...prev,
      currentUser: safeUser,
    }));
    if (typeof window !== 'undefined') {
      const serialized = JSON.stringify(safeUser);
      if (effectiveRemember) {
        localStorage.setItem('pioapp_current_user', serialized);
        localStorage.setItem('pioapp_authenticated_session', 'true');
        sessionStorage.removeItem('pioapp_current_user');
        sessionStorage.removeItem('pioapp_authenticated_session');
      } else {
        sessionStorage.setItem('pioapp_current_user', serialized);
        sessionStorage.setItem('pioapp_authenticated_session', 'true');
        localStorage.removeItem('pioapp_current_user');
        localStorage.removeItem('pioapp_authenticated_session');
        if (isAdminAccount(safeUser)) {
          clearRememberedLogin();
        }
      }
    }
  };

  const switchRole = (role: RoleType) => {
    const matching = state.users.find((u) => u.role === role);
    if (matching) {
      const keepRemembered =
        !isAdminAccount(matching) &&
        typeof window !== 'undefined' &&
        Boolean(
          localStorage.getItem('pioapp_authenticated_session') ||
            localStorage.getItem('pioapp_current_user')
        );
      setCurrentUser(matching, keepRemembered);
    }
  };

  const can = (module: ModuleName, action: PermissionAction): boolean => {
    if (currentUser.role === 'admin_tecnico') return true;
    const matrix = state.settings.permissionsMatrix;
    if (matrix && matrix[currentUser.role] && Array.isArray(matrix[currentUser.role][module])) {
      return matrix[currentUser.role][module].includes(action);
    }
    return hasPermission(currentUser.role, module, action);
  };

  const updateRolePermission = (role: RoleType, module: ModuleName, action: PermissionAction, add: boolean) => {
    if (module === 'associate_director' && !canGrantAssociateDirectorModule(currentUser.role)) {
      return {
        success: false,
        error: 'Apenas o Administrador Técnico pode conceder ou revogar acesso ao módulo exclusivo do Diretor-associado na grelha de permissões.',
      };
    }

    if (module === 'treasury' && action === 'WAIVE_QUOTA_DEBT' && !canGrantWaiveQuotaDebt(currentUser.role)) {
      return {
        success: false,
        error: 'Apenas o Administrador Técnico pode conceder ou revogar a permissão de zerar dívidas de quotas na grelha de permissões.',
      };
    }

    if (module === 'treasury' && action === 'TRANSFER_FUNDS' && !canGrantTransferFunds(currentUser.role)) {
      return {
        success: false,
        error: 'Apenas o Administrador Técnico pode conceder ou revogar a permissão de transferir saldos entre contas na grelha de permissões.',
      };
    }

    if (module === 'treasury' && action === 'CONFIGURE_ACCOUNT_SPLITS' && !canGrantConfigureAccountSplits(currentUser.role)) {
      return {
        success: false,
        error: 'Apenas o Administrador Técnico pode conceder ou revogar a permissão de configurar divisão percentual entre contas na grelha de permissões.',
      };
    }

    if (module === 'members' && action === 'APPROVE_ENROLLMENT' && !canGrantApproveEnrollment(currentUser.role)) {
      return {
        success: false,
        error: 'Apenas o Administrador Técnico pode conceder ou revogar a permissão de autorizar inscrições de membros na grelha de permissões.',
      };
    }

    if (module === 'members' && action === 'MANAGE_ENROLLMENT_PERIOD' && !canGrantManageEnrollmentPeriod(currentUser.role)) {
      return {
        success: false,
        error: 'Apenas o Administrador Técnico pode conceder ou revogar a permissão de abrir e encerrar inscrições na grelha de permissões.',
      };
    }

    if (module === 'members' && action === 'MANAGE_RECONFIRMATION_PERIOD' && !canGrantManageReconfirmationPeriod(currentUser.role)) {
      return {
        success: false,
        error: 'Apenas o Administrador Técnico pode conceder ou revogar a permissão de abrir e encerrar reconfirmações na grelha de permissões.',
      };
    }

    if (module === 'members' && action === 'APPROVE_MEMBER_ACCOUNT' && !canGrantApproveMemberAccount(currentUser.role)) {
      return {
        success: false,
        error: 'Apenas o Administrador Técnico pode conceder ou revogar a permissão de confirmar contas de login de membros na grelha de permissões.',
      };
    }

    if (module === 'members' && action === 'DELETE_MEMBER_UPLOADS') {
      if (!canGrantDeleteMemberUploads(currentUser.role)) {
        return {
          success: false,
          error: 'Apenas o Administrador Técnico pode conceder ou revogar a permissão de apagar uploads nas fichas dos membros.',
        };
      }
      if (add && role !== 'diretor' && role !== 'secretario') {
        return {
          success: false,
          error: 'Apenas o Diretor e o Secretário podem receber permissão para apagar uploads nas fichas dos membros.',
        };
      }
    }

    if (module === 'members' && action === 'EXPORT_ENROLLMENT_RECONF_LISTS' && !canGrantExportEnrollmentReconfLists(currentUser.role)) {
      return {
        success: false,
        error: 'Apenas o Administrador Técnico pode conceder ou revogar a permissão de baixar listas de inscrição e reconfirmação na grelha de permissões.',
      };
    }

    if (module === 'activities' && action === 'VIEW_ACTIVITY_FINANCIALS' && !canGrantViewActivityFinancials(currentUser.role)) {
      return {
        success: false,
        error: 'Apenas o Administrador Técnico pode conceder ou revogar a permissão de visualizar informações financeiras das atividades na grelha de permissões.',
      };
    }

    if (module === 'treasury' && role === 'vice_tesoureiro' && add && VICE_TREASURER_BLOCKED_TREASURY_ACTIONS.includes(action)) {
      return {
        success: false,
        error:
          'Por regra institucional do cargo, o Vice-Tesoureiro nunca pode aprovar/executar despesas, executar fecho mensal ou reabrir meses fiscais.',
      };
    }

    if (!can('audit', 'ADMIN') && !can('settings', 'EDIT') && currentUser.role !== 'admin_tecnico' && currentUser.role !== 'diretor') {
      return { success: false, error: 'Apenas a Direção ou Administrador pode alterar a matriz de permissões.' };
    }

    updatePermission(role, module, action, add);
    const currentMatrix = syncPermissionsMatrix(state.settings.permissionsMatrix);
    const roleMat = { ...currentMatrix[role] };
    const modActions = Array.isArray(roleMat[module]) ? [...roleMat[module]] : [];

    if (add) {
      if (!modActions.includes(action)) modActions.push(action);
    } else {
      const idx = modActions.indexOf(action);
      if (idx > -1) modActions.splice(idx, 1);
    }
    roleMat[module] = modActions;

    const newMatrix = { ...currentMatrix, [role]: roleMat };
    updateSettings({ permissionsMatrix: newMatrix });
    logAction('audit', 'ALTERACAO_PERMISSAO', `Permissão ${module}:${action} para o papel ${ROLE_LABELS[role]?.label || role} alterada para ${add ? 'Atribuída' : 'Revogada'}`);
    return { success: true };
  };

  const logAction = (
    module: ModuleName,
    action: string,
    details: string,
    entityId?: string,
    entityName?: string,
    reason?: string
  ) => {
    const entry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      module,
      action,
      details,
      entityId,
      entityName,
      reason
    );
    commitState(
      (prev) => ({
        ...prev,
        auditLogs: [entry, ...prev.auditLogs],
        updatedAt: getNowISOString(),
      }),
      { saveLocal: true, pushCloud: false }
    );
  };

  // --- SISTEMA DE NOTIFICAÇÕES E ALERTAS ---
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      return localStorage.getItem('club_notifications_sound_enabled') !== 'false';
    }
    return true;
  });

  const toggleSoundEnabled = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem('club_notifications_sound_enabled', String(next));
      }
      return next;
    });
  };

  const addToast = (title: string, message: string, type: 'success' | 'warning' | 'error' | 'info' = 'info') => {
    const id = `TOAST-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
    setToasts((prev) => [...prev, { id, title, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const addNotification = (notifData: Omit<ClubNotification, 'id' | 'timestamp' | 'read'>) => {
    const now = getNowISOString();
    const newNotif: ClubNotification = {
      ...notifData,
      id: `NOTIF-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      timestamp: now,
      read: false,
    };

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        notifications: [newNotif, ...(prev.notifications || [])],
      }),
      { saveLocal: true, pushCloud: false }
    );

    // Apenas reproduz som, emite push e toast se o utilizador autenticado for destinatário autorizado
    const isTargetedForCurrent = isNotificationAuthorizedForUser(newNotif, currentUser);
    if (isTargetedForCurrent) {
      if (soundEnabled) {
        playNotificationSound();
      }

      // Dispara notificação nativa no sistema operativo se autorizado
      showNativeNotification(notifData.title, notifData.message, { targetModule: notifData.targetModule });

      const toastType = notifData.priority === 'urgente' ? 'error' : notifData.priority === 'alta' ? 'warning' : 'info';
      addToast(notifData.title, notifData.message, toastType);
    }
  };

  const addAnnouncement = (
    title: string,
    content: string,
    urgency: ClubAnnouncement['urgency'],
    targetAudience: ClubAnnouncement['targetAudience']
  ): { success: boolean; error?: string } => {
    const isAuthorized =
      can('requests', 'CREATE') ||
      can('activities', 'CREATE') ||
      currentUser.role === 'diretor' ||
      currentUser.role === 'diretor_associado' ||
      currentUser.role === 'secretario' ||
      currentUser.role === 'admin_tecnico';

    if (!isAuthorized) {
      return { success: false, error: 'Sem permissão para publicar alertas institucionais.' };
    }

    const cleanTitle = title.trim();
    const cleanContent = content.trim();
    if (!cleanTitle || !cleanContent) {
      return { success: false, error: 'O título e a mensagem do alerta são obrigatórios.' };
    }

    const priority: ClubNotification['priority'] =
      urgency === 'urgente' ? 'urgente' : urgency === 'importante' ? 'alta' : 'normal';

    const recipientRoles: RoleType[] | undefined =
      targetAudience === 'lideranca'
        ? ['diretor', 'diretor_associado', 'secretario', 'vice_secretario', 'tesoureiro', 'vice_tesoureiro', 'instrutor', 'capelao', 'admin_tecnico']
        : undefined;

    const now = getNowISOString();
    const notifId = `NOTIF-ANN-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
    const newNotif: ClubNotification = {
      id: notifId,
      title: cleanTitle,
      message: `${cleanContent} (Emitido por ${currentUser.name})`,
      timestamp: now,
      read: false,
      category: 'announcement',
      priority,
      recipientRoles,
    };

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'requests',
      'EMISSAO_ALERTA_INSTITUCIONAL',
      `Alerta institucional publicado: "${cleanTitle}" (${urgency})`,
      notifId,
      cleanTitle
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        notifications: [newNotif, ...(prev.notifications || [])],
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    if (isNotificationAuthorizedForUser(newNotif, currentUser)) {
      if (soundEnabled) playNotificationSound();
      showNativeNotification(newNotif.title, newNotif.message);
      const toastType = priority === 'urgente' ? 'error' : priority === 'alta' ? 'warning' : 'info';
      addToast(newNotif.title, newNotif.message, toastType);
    }

    return { success: true };
  };

  const markNotificationAsRead = (notificationId: string) => {
    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        notifications: (prev.notifications || []).map((n) =>
          n.id === notificationId ? { ...n, read: true } : n
        ),
      }),
      { saveLocal: true, pushCloud: true }
    );
  };

  const markAllNotificationsAsRead = () => {
    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        notifications: (prev.notifications || []).map((n) => ({ ...n, read: true })),
      }),
      { saveLocal: true, pushCloud: true }
    );
  };

  const deleteNotification = (notificationId: string) => {
    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        notifications: (prev.notifications || []).filter((n) => n.id !== notificationId),
      }),
      { saveLocal: true, pushCloud: true }
    );
  };

  const clearAllNotifications = () => {
    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        notifications: [],
      }),
      { saveLocal: true, pushCloud: true }
    );
  };

  // --- MEMBROS ---
  const addMember = (memberData: Omit<Member, 'id' | 'createdAt' | 'updatedAt'>) => {
    if (!can('members', 'CREATE')) {
      return { success: false, error: 'Apenas a Secretaria possui autorização para registar novos membros.' };
    }

    let manualNum = memberData.manualNumber ? memberData.manualNumber.trim() : '';
    if (!manualNum) {
      manualNum = generateManualNumber(memberData.identityCardNumber, memberData.birthDate);
    }

    if (!isMemberNumberUnique(manualNum, state.members)) {
      return { success: false, error: `O número de matrícula "${manualNum}" já existe no cadastro.` };
    }

    const dup = findPotentialDuplicateMember(
      memberData.identityCardNumber,
      memberData.fullName,
      memberData.birthDate,
      state.members,
      memberData.email,
      memberData.phone
    );
    if (dup) {
      return {
        success: false,
        error: `Detetado potencial duplicado: O membro "${dup.fullName}" já está registado com o B.I. ${dup.identityCardNumber} (ID: ${dup.id}).`,
      };
    }

    // Auto-ID interno sequencial seguro: CDA-MEM-00X
    const newId = generateNextMemberId(state.members);
    const now = getNowISOString();

    if (currentUser.role === 'vice_secretario') {
      const liveState = stateRef.current;
      const authReq = buildViceMemberRegistrationAuthorization({
        actor: currentUser,
        memberData,
        manualNumber: manualNum,
        existing: liveState.viceSecretaryAuthorizations || [],
        nowISO: now,
      });
      const auditEntry = createAuditLog(
        currentUser.id,
        currentUser.name,
        currentUser.role,
        'members',
        'REGISTO_MEMBRO_VICE_PENDENTE',
        `Vice-Secretário (${currentUser.name}) registou ${memberData.fullName} (${manualNum}); aguarda autorização obrigatória do Secretário.`,
        authReq.id,
        memberData.fullName
      );
      commitState(
        (prev) => ({
          ...prev,
          updatedAt: now,
          viceSecretaryAuthorizations: [authReq, ...(prev.viceSecretaryAuthorizations || [])],
          auditLogs: [auditEntry, ...prev.auditLogs],
        }),
        { saveLocal: true, pushCloud: true }
      );
      addNotification({
        title: 'Registo de Membro Aguarda Autorização',
        message: `${currentUser.name} (Vice-Secretário) registou ${memberData.fullName} e aguarda a sua autorização obrigatória.`,
        category: 'member',
        targetModule: 'members',
        targetId: authReq.id,
        recipientRoles: ['secretario'],
        priority: 'alta',
      });
      return { success: true, pendingAuthorization: true };
    }

    const activeEnrollmentConfig = state.settings.enrollmentConfig;
    const activePeriodId =
      activeEnrollmentConfig?.isOpen && activeEnrollmentConfig.periodId
        ? activeEnrollmentConfig.periodId
        : undefined;

    const rawNewMember: Member = {
      ...memberData,
      manualNumber: manualNum,
      id: newId,
      enrolledPeriodId: memberData.enrolledPeriodId || activePeriodId,
      createdAt: now,
      updatedAt: now,
    };

    const { sanitized: newMember } = sanitizeMemberIntegrity(rawNewMember);
    if (isDirectionMember(newMember, state.users)) {
      newMember.unitOrTeam = undefined;
    }
    const syncedUsers = syncMemberChangesToUsers(newMember, state.users);

    const newState = {
      ...state,
      members: [newMember, ...state.members],
      users: syncedUsers,
      updatedAt: now,
    };
    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    logAction('members', 'REGISTO_MEMBRO', `Registo do membro ${newMember.fullName} (${newMember.manualNumber})`, newId, newMember.fullName);
    return { success: true };
  };

  const submitEnrollmentRequest = async (
    data: MemberRegistrationFormData
  ): Promise<{ success: boolean; request?: MemberEnrollmentRequest; error?: string }> => {
    let baseState = state;

    // Sincroniza primeiro com o estado vivo da nuvem antes de validar duplicados de B.I.
    if (db && (db as any).app) {
      try {
        let snap: any = null;
        try {
          snap = await getDocFromServer(doc(db, 'club_data', 'main_state'));
        } catch {
          snap = await getDoc(doc(db, 'club_data', 'main_state')).catch(() => null);
        }
        if (snap && snap.exists()) {
          const cloudData = snap.data() as ClubDatabaseState;
          if (cloudData) {
            baseState = normalizeCloudState(cloudData, state);
          }
        }
      } catch {
        // Continua com baseState atual caso esteja offline
      }
    }

    const availability = evaluateEnrollmentAvailability(baseState.settings.enrollmentConfig);
    if (!availability.isEnrollmentsOpen) {
      return {
        success: false,
        error:
          availability.status === 'abertas'
            ? 'As inscrições de novos membros encontram-se encerradas neste momento (apenas a reconfirmação de dados está aberta).'
            : availability.reasonLabel || 'As inscrições no clube encontram-se encerradas no momento.',
      };
    }

    const existingRequests = baseState.enrollmentRequests || [];
    const validation = validateEnrollmentSubmission(
      data,
      baseState.members,
      existingRequests,
      {
        enrollmentConfig: baseState.settings.enrollmentConfig,
      }
    );
    if (!validation.valid || !validation.resolvedManualNumber) {
      return { success: false, error: validation.error || 'Dados de inscrição inválidos.' };
    }

    const builtRequest = buildEnrollmentRequest(
      data,
      validation.resolvedManualNumber,
      baseState.settings.currentYear || getAngolaCurrentYear(),
      existingRequests,
      currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.id : undefined
    );

    const feeProofResult = buildEnrollmentFeeProofReport({
      request: builtRequest,
      accounts: baseState.accounts || [],
      fees: baseState.fees || [],
      settings: baseState.settings,
      nowISO: builtRequest.submittedAt,
    });
    const newRequest = feeProofResult ? feeProofResult.updatedRequest : builtRequest;
    const nextPaymentProofs = feeProofResult
      ? [feeProofResult.proof, ...(baseState.paymentProofs || [])]
      : baseState.paymentProofs || [];

    const activeMatrix = baseState.settings.permissionsMatrix || ROLE_PERMISSIONS_MATRIX;
    const targetRoles = (Object.keys(ROLE_LABELS) as RoleType[]).filter((r) =>
      hasApproveEnrollmentPermission(r, activeMatrix)
    );

    const isCashFee = newRequest.enrollmentFeePaymentMode === 'numerario_presencial';

    const newNotification: ClubNotification = {
      id: `NOTIF-ENR-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: 'Nova Solicitação de Inscrição',
      message: `${newRequest.fullName} (${newRequest.category.toUpperCase()}) preencheu a ficha de inscrição (${newRequest.protocolNumber}) e aguarda autorização.${
        feeProofResult
          ? isCashFee
            ? ` Declarou entrega de ${feeProofResult.proof.feeTitle} em NUMERÁRIO (pendente da Tesouraria).`
            : ` Inclui comprovativo de ${feeProofResult.proof.feeTitle}.`
          : ''
      }`,
      timestamp: newRequest.submittedAt,
      read: false,
      category: 'member',
      targetModule: 'members',
      targetId: newRequest.id,
      recipientRoles: targetRoles.length > 0 ? targetRoles : ['secretario', 'admin_tecnico'],
      priority: 'alta',
    };

    const extraNotifications: ClubNotification[] = [newNotification];
    if (feeProofResult) {
      extraNotifications.push({
        id: `NOTIF-ENR-FEE-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: isCashFee
          ? 'Taxa de Inscrição em Numerário · Aguarda Recebimento'
          : 'Taxa de Inscrição Submetida para Validação',
        message: isCashFee
          ? `${newRequest.fullName} (Protocolo ${newRequest.protocolNumber}) declarou entrega presencial em NUMERÁRIO de ${feeProofResult.proof.feeTitle} (${formatKz(feeProofResult.proof.amountInCents)}). Confirme apenas após receber o valor.`
          : `${newRequest.fullName} (Protocolo ${newRequest.protocolNumber}) submeteu o comprovativo de ${feeProofResult.proof.feeTitle} (${formatKz(feeProofResult.proof.amountInCents)}). Ref: ${feeProofResult.proof.referenceCode}.`,
        timestamp: newRequest.submittedAt,
        read: false,
        category: 'financial',
        targetModule: 'treasury',
        targetId: feeProofResult.proof.id,
        recipientRoles: ['tesoureiro', 'vice_tesoureiro'],
        isConfidential: true,
        priority: 'alta',
      });
    }

    const auditEntry = createAuditLog(
      currentUser?.id || 'AUTO-INSCRICAO',
      currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.name : newRequest.fullName,
      currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.role : 'membro',
      'members',
      'SOLICITACAO_INSCRICAO',
      `Submissão direta da ficha de inscrição de ${newRequest.fullName} (Protocolo: ${newRequest.protocolNumber}, Matrícula prevista: ${newRequest.manualNumber})${
        feeProofResult
          ? isCashFee
            ? ` · Entrega em numerário (${feeProofResult.proof.id}) enviada à Tesouraria para confirmação`
            : ` · Comprovativo da Taxa de Inscrição (${feeProofResult.proof.id}) enviado à Tesouraria`
          : ''
      }`,
      newRequest.id,
      newRequest.fullName
    );

    const now = getNowISOString();
    const newState: ClubDatabaseState = {
      ...baseState,
      enrollmentRequests: [newRequest, ...existingRequests],
      paymentProofs: nextPaymentProofs,
      notifications: [...extraNotifications, ...(baseState.notifications || [])],
      auditLogs: [auditEntry, ...(baseState.auditLogs || [])],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    const pushRes = await pushToFirestore(newState);
    if (!pushRes.success) {
      return { success: false, error: pushRes.error || 'Erro ao guardar a solicitação de inscrição na nuvem.' };
    }

    return { success: true, request: newRequest };
  };

  const resubmitEnrollmentRequest = async (
    rejectedProtocolNumber: string,
    data: MemberRegistrationFormData
  ): Promise<{ success: boolean; request?: MemberEnrollmentRequest; error?: string }> => {
    let baseState = state;
    if (db && (db as any).app) {
      try {
        let snap: any = null;
        try {
          snap = await getDocFromServer(doc(db, 'club_data', 'main_state'));
        } catch {
          snap = await getDoc(doc(db, 'club_data', 'main_state')).catch(() => null);
        }
        if (snap && snap.exists()) {
          const cloudData = snap.data() as ClubDatabaseState;
          if (cloudData) {
            baseState = normalizeCloudState(cloudData, state);
          }
        }
      } catch {
        // Fallback
      }
    }

    const existingRequests = baseState.enrollmentRequests || [];
    const rejectedReq = existingRequests.find(
      (r) => r.protocolNumber === rejectedProtocolNumber || r.id === rejectedProtocolNumber
    );
    if (!rejectedReq || rejectedReq.status !== 'rejeitado') {
      return { success: false, error: 'Inscrição recusada não encontrada.' };
    }

    const availability = evaluateEnrollmentAvailability(baseState.settings.enrollmentConfig);
    const allowRejectedAfterClose =
      baseState.settings.enrollmentConfig?.allowRejectedResubmissionAfterClose !== false;
    if (!availability.isEnrollmentsOpen && !allowRejectedAfterClose) {
      return {
        success: false,
        error:
          availability.status === 'abertas'
            ? 'As inscrições encontram-se encerradas neste momento e a regularização pós-encerramento foi desativada pela Direção.'
            : availability.reasonLabel || 'As inscrições no clube encontram-se encerradas no momento.',
      };
    }

    const activeRequestsForValidation = existingRequests.filter(
      (r) => r.protocolNumber !== rejectedReq.protocolNumber
    );
    const validation = validateEnrollmentSubmission(
      data,
      baseState.members,
      activeRequestsForValidation,
      {
        enrollmentConfig: baseState.settings.enrollmentConfig,
      }
    );
    if (!validation.valid || !validation.resolvedManualNumber) {
      return { success: false, error: validation.error || 'Dados de inscrição inválidos.' };
    }

    const builtResubmitted = buildResubmittedEnrollmentRequest(
      rejectedReq,
      data,
      validation.resolvedManualNumber,
      baseState.settings.currentYear || getAngolaCurrentYear(),
      existingRequests,
      currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.id : undefined,
      { resubmittedAfterClose: !availability.isEnrollmentsOpen }
    );

    const existingProofs = baseState.paymentProofs || [];
    const prevLinkedProofId = rejectedReq.enrollmentFeeReported?.linkedProofId;
    const prevProof = existingProofs.find(
      (p) =>
        (prevLinkedProofId && p.id === prevLinkedProofId) ||
        p.enrollmentProtocol === rejectedReq.protocolNumber ||
        p.memberId === rejectedReq.protocolNumber
    );

    let newRequest = builtResubmitted;
    let nextPaymentProofs = existingProofs;
    let createdNewProof: PaymentProofReport | undefined;

    if (
      (builtResubmitted.enrollmentFeePaymentMode === 'pagar_agora' ||
        builtResubmitted.enrollmentFeePaymentMode === 'numerario_presencial') &&
      builtResubmitted.enrollmentFeeReported
    ) {
      const sameAttachment =
        prevProof &&
        prevProof.status !== 'rejeitado' &&
        prevProof.paymentMethod === builtResubmitted.enrollmentFeeReported.paymentMethod &&
        prevProof.referenceCode === builtResubmitted.enrollmentFeeReported.referenceCode &&
        (!builtResubmitted.enrollmentFeeReported.attachmentBase64 ||
          builtResubmitted.enrollmentFeeReported.attachmentBase64 === prevProof.attachmentBase64);

      if (sameAttachment && prevProof) {
        nextPaymentProofs = existingProofs.map((p) =>
          p.id === prevProof.id
            ? {
                ...p,
                memberId: builtResubmitted.protocolNumber,
                memberName: builtResubmitted.fullName,
                enrollmentProtocol: builtResubmitted.protocolNumber,
                notes: `${(p.notes || '').trim()} (Inscrição refeita: ${builtResubmitted.protocolNumber})`.trim(),
              }
            : p
        );
        newRequest = {
          ...builtResubmitted,
          enrollmentFeeReported: {
            ...builtResubmitted.enrollmentFeeReported,
            linkedProofId: prevProof.id,
          },
        };
      } else {
        const rebuiltFee = buildEnrollmentFeeProofReport({
          request: builtResubmitted,
          accounts: baseState.accounts || [],
          fees: baseState.fees || [],
          settings: baseState.settings,
          nowISO: builtResubmitted.submittedAt,
          resubmittedFromProofId: prevProof?.id,
        });
        if (rebuiltFee) {
          createdNewProof = rebuiltFee.proof;
          newRequest = rebuiltFee.updatedRequest;
          nextPaymentProofs = [rebuiltFee.proof, ...existingProofs];
        }
      }
    }

    const updatedRequests = [
      newRequest,
      ...existingRequests.filter((r) => r.protocolNumber !== rejectedReq.protocolNumber),
    ];

    const activeMatrix = baseState.settings.permissionsMatrix || ROLE_PERMISSIONS_MATRIX;
    const targetRoles = (Object.keys(ROLE_LABELS) as RoleType[]).filter((r) =>
      hasApproveEnrollmentPermission(r, activeMatrix)
    );

    const newNotification: ClubNotification = {
      id: `NOTIF-RESUB-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: 'Inscrição Refeita após Recusa',
      message: `${newRequest.fullName} refez a sua inscrição após recusa anterior (Novo Protocolo: ${newRequest.protocolNumber}) e aguarda autorização.`,
      timestamp: newRequest.submittedAt,
      read: false,
      category: 'member',
      targetModule: 'members',
      targetId: newRequest.id,
      recipientRoles: targetRoles.length > 0 ? targetRoles : ['secretario', 'admin_tecnico'],
      priority: 'alta',
    };

    const notificationsToAdd: ClubNotification[] = [newNotification];
    if (createdNewProof) {
      const isResubCash = createdNewProof.paymentMethod === 'numerario';
      notificationsToAdd.push({
        id: `NOTIF-RESUB-FEE-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: isResubCash
          ? 'Taxa de Inscrição em Numerário · Aguarda Recebimento'
          : 'Comprovativo da Taxa de Inscrição Submetido',
        message: isResubCash
          ? `${newRequest.fullName} (Protocolo ${newRequest.protocolNumber}) declarou entrega presencial em NUMERÁRIO de ${createdNewProof.feeTitle} (${formatKz(createdNewProof.amountInCents)}).`
          : `${newRequest.fullName} (Protocolo ${newRequest.protocolNumber}) submeteu comprovativo de ${createdNewProof.feeTitle} (${formatKz(createdNewProof.amountInCents)}).`,
        timestamp: newRequest.submittedAt,
        read: false,
        category: 'financial',
        targetModule: 'treasury',
        targetId: createdNewProof.id,
        recipientRoles: ['tesoureiro', 'vice_tesoureiro'],
        isConfidential: true,
        priority: 'alta',
      });
    }

    const auditEntry = createAuditLog(
      currentUser?.id || 'AUTO-INSCRICAO',
      currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.name : newRequest.fullName,
      currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.role : 'membro',
      'members',
      'REFAZER_INSCRICAO',
      `Inscrição refeita a partir da recusada ${rejectedReq.protocolNumber} -> Novo Protocolo ${newRequest.protocolNumber}`,
      newRequest.protocolNumber,
      newRequest.fullName
    );

    const now = getNowISOString();
    const newState: ClubDatabaseState = {
      ...baseState,
      enrollmentRequests: updatedRequests,
      paymentProofs: nextPaymentProofs,
      notifications: [...notificationsToAdd, ...(baseState.notifications || [])],
      auditLogs: [auditEntry, ...(baseState.auditLogs || [])],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    await pushToFirestore(newState);

    return { success: true, request: newRequest };
  };

  const markEnrollmentUnderReview = (
    requestId: string
  ): { success: boolean; request?: MemberEnrollmentRequest; error?: string } => {
    if (!hasApproveEnrollmentPermission(currentUser.role, state.settings.permissionsMatrix)) {
      return {
        success: false,
        error: 'Sem permissão na Grelha de Permissões para colocar inscrições em análise.',
      };
    }

    const existingRequests = state.enrollmentRequests || [];
    const targetReq = existingRequests.find((r) => r.id === requestId);
    if (!targetReq) {
      return { success: false, error: 'Solicitação de inscrição não encontrada.' };
    }
    if (targetReq.status === 'em_analise') {
      return { success: true, request: targetReq };
    }
    if (targetReq.status !== 'pendente') {
      return { success: false, error: 'Esta solicitação de inscrição já foi concluída.' };
    }

    const updatedRequest = startEnrollmentReview(targetReq, currentUser);
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'ANALISE_INSCRICAO_MEMBRO',
      `Inscrição ${targetReq.protocolNumber} de ${targetReq.fullName} colocada em análise pela Secretaria.`,
      targetReq.id,
      targetReq.fullName
    );

    const now = getNowISOString();
    const newState: ClubDatabaseState = {
      ...state,
      enrollmentRequests: existingRequests.map((r) => (r.id === requestId ? updatedRequest : r)),
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true, request: updatedRequest };
  };

  const updateEnrollmentReviewMessage = (
    requestId: string,
    reviewMessage: string
  ): { success: boolean; request?: MemberEnrollmentRequest; error?: string } => {
    if (!hasApproveEnrollmentPermission(currentUser.role, state.settings.permissionsMatrix)) {
      return {
        success: false,
        error: 'Sem permissão na Grelha de Permissões para atualizar mensagens de análise.',
      };
    }

    const existingRequests = state.enrollmentRequests || [];
    const targetReq = existingRequests.find((r) => r.id === requestId);
    if (!targetReq) {
      return { success: false, error: 'Solicitação de inscrição não encontrada.' };
    }
    if (targetReq.status !== 'em_analise' && targetReq.status !== 'pendente') {
      return { success: false, error: 'Apenas inscrições em análise ou pendentes podem receber mensagens da Secretaria.' };
    }

    const cleanMsg = (reviewMessage || '').trim();
    const updatedRequest: MemberEnrollmentRequest = {
      ...targetReq,
      status: targetReq.status === 'pendente' ? 'em_analise' : targetReq.status,
      reviewMessage: cleanMsg,
      underReviewStartedByUserId: targetReq.underReviewStartedByUserId || currentUser.id,
      underReviewStartedByName: targetReq.underReviewStartedByName || currentUser.name,
      underReviewStartedByRole: targetReq.underReviewStartedByRole || currentUser.role,
      underReviewStartedAt: targetReq.underReviewStartedAt || getNowISOString(),
    };

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'MENSAGEM_ANALISE_INSCRICAO',
      `Mensagem de análise atualizada para a inscrição ${targetReq.protocolNumber} (${targetReq.fullName}): "${cleanMsg}"`,
      targetReq.id,
      targetReq.fullName,
      cleanMsg
    );

    const now = getNowISOString();
    const newState: ClubDatabaseState = {
      ...state,
      enrollmentRequests: existingRequests.map((r) => (r.id === requestId ? updatedRequest : r)),
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true, request: updatedRequest };
  };

  const updateEnrollmentReviewChecklist = (
    requestId: string,
    updates: Partial<Record<EnrollmentReviewChecklistKey, boolean>>
  ): { success: boolean; request?: MemberEnrollmentRequest; error?: string } => {
    if (!hasApproveEnrollmentPermission(currentUser.role, state.settings.permissionsMatrix)) {
      return {
        success: false,
        error: 'Sem permissão na Grelha de Permissões para atualizar a checklist de conferência.',
      };
    }

    const existingRequests = state.enrollmentRequests || [];
    const targetReq = existingRequests.find((r) => r.id === requestId);
    if (!targetReq) {
      return { success: false, error: 'Solicitação de inscrição não encontrada.' };
    }
    if (targetReq.status !== 'em_analise' && targetReq.status !== 'pendente') {
      return {
        success: false,
        error: 'A checklist só pode ser alterada em inscrições pendentes ou em análise.',
      };
    }

    const now = getNowISOString();
    const nextChecklist: EnrollmentReviewChecklistState = {
      ...(targetReq.reviewChecklist || {}),
      ...updates,
      updatedAt: now,
      updatedByUserId: currentUser.id,
      updatedByName: currentUser.name,
    };

    const updatedRequest: MemberEnrollmentRequest = {
      ...targetReq,
      status: targetReq.status === 'pendente' ? 'em_analise' : targetReq.status,
      reviewChecklist: nextChecklist,
      underReviewStartedByUserId: targetReq.underReviewStartedByUserId || currentUser.id,
      underReviewStartedByName: targetReq.underReviewStartedByName || currentUser.name,
      underReviewStartedByRole: targetReq.underReviewStartedByRole || currentUser.role,
      underReviewStartedAt: targetReq.underReviewStartedAt || now,
    };

    const newState: ClubDatabaseState = {
      ...state,
      enrollmentRequests: existingRequests.map((r) => (r.id === requestId ? updatedRequest : r)),
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true, request: updatedRequest };
  };

  const requestEnrollmentDocuments = (
    requestId: string,
    params: {
      requestedDocuments: EnrollmentRequestedDocItem[];
      mode: EnrollmentDocumentRequestMode;
      note?: string;
    }
  ): { success: boolean; request?: MemberEnrollmentRequest; error?: string } => {
    if (!hasApproveEnrollmentPermission(currentUser.role, state.settings.permissionsMatrix)) {
      return {
        success: false,
        error: 'Sem permissão na Grelha de Permissões para solicitar documentos na análise de inscrição.',
      };
    }

    const existingRequests = state.enrollmentRequests || [];
    const targetReq = existingRequests.find((r) => r.id === requestId);
    if (!targetReq) {
      return { success: false, error: 'Solicitação de inscrição não encontrada.' };
    }

    const applied = applyEnrollmentDocumentRequest(targetReq, params, currentUser);
    if (!applied.success || !applied.request) {
      return { success: false, error: applied.error || 'Não foi possível solicitar a entrega de documentos.' };
    }

    const updatedRequest = applied.request;
    const docsSummary = formatRequestedDocumentsSummary(updatedRequest.requestedDocuments);
    const modeLabel = updatedRequest.documentRequestMode
      ? ENROLLMENT_DOC_REQUEST_MODE_LABELS[updatedRequest.documentRequestMode]
      : '';

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'SOLICITAR_DOCUMENTOS_INSCRICAO',
      `Entrega de documentos solicitada na análise da inscrição ${targetReq.protocolNumber} (${targetReq.fullName}): ${docsSummary} · Forma: ${modeLabel}`,
      targetReq.id,
      targetReq.fullName,
      updatedRequest.documentRequestNote
    );

    const now = getNowISOString();
    const newState: ClubDatabaseState = {
      ...state,
      enrollmentRequests: existingRequests.map((r) => (r.id === requestId ? updatedRequest : r)),
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true, request: updatedRequest };
  };

  const confirmEnrollmentDocumentsDelivered = (
    requestId: string
  ): { success: boolean; request?: MemberEnrollmentRequest; error?: string } => {
    if (!hasApproveEnrollmentPermission(currentUser.role, state.settings.permissionsMatrix)) {
      return {
        success: false,
        error: 'Sem permissão na Grelha de Permissões para confirmar a receção de documentos.',
      };
    }

    const existingRequests = state.enrollmentRequests || [];
    const targetReq = existingRequests.find((r) => r.id === requestId);
    if (!targetReq) {
      return { success: false, error: 'Solicitação de inscrição não encontrada.' };
    }

    const confirmed = confirmEnrollmentDocumentsDeliveredService(targetReq, currentUser);
    if (!confirmed.success || !confirmed.request) {
      return { success: false, error: confirmed.error || 'Não foi possível confirmar a receção dos documentos.' };
    }

    const updatedRequest = confirmed.request;
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'CONFIRMAR_DOCUMENTOS_INSCRICAO',
      `Receção dos documentos da inscrição ${targetReq.protocolNumber} (${targetReq.fullName}) confirmada pela Secretaria.`,
      targetReq.id,
      targetReq.fullName
    );

    const now = getNowISOString();
    const newState: ClubDatabaseState = {
      ...state,
      enrollmentRequests: existingRequests.map((r) => (r.id === requestId ? updatedRequest : r)),
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true, request: updatedRequest };
  };

  const cancelEnrollmentDocumentRequest = (
    requestId: string
  ): { success: boolean; request?: MemberEnrollmentRequest; error?: string } => {
    if (!hasApproveEnrollmentPermission(currentUser.role, state.settings.permissionsMatrix)) {
      return {
        success: false,
        error: 'Sem permissão na Grelha de Permissões para cancelar a solicitação de documentos.',
      };
    }

    const existingRequests = state.enrollmentRequests || [];
    const targetReq = existingRequests.find((r) => r.id === requestId);
    if (!targetReq) {
      return { success: false, error: 'Solicitação de inscrição não encontrada.' };
    }

    const cancelled = cancelEnrollmentDocumentRequestService(targetReq);
    if (!cancelled.success || !cancelled.request) {
      return { success: false, error: cancelled.error || 'Não foi possível cancelar a solicitação de documentos.' };
    }

    const updatedRequest = cancelled.request;
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'CANCELAR_SOLICITACAO_DOCUMENTOS_INSCRICAO',
      `Solicitação de entrega de documentos cancelada na inscrição ${targetReq.protocolNumber} (${targetReq.fullName}).`,
      targetReq.id,
      targetReq.fullName
    );

    const now = getNowISOString();
    const newState: ClubDatabaseState = {
      ...state,
      enrollmentRequests: existingRequests.map((r) => (r.id === requestId ? updatedRequest : r)),
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true, request: updatedRequest };
  };

  const submitEnrollmentRequestedDocuments = async (
    protocolOrRequestId: string,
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
  ): Promise<{ success: boolean; request?: MemberEnrollmentRequest; error?: string }> => {
    let baseState = state;
    if (db && (db as any).app) {
      try {
        let snap: any = null;
        try {
          snap = await getDocFromServer(doc(db, 'club_data', 'main_state'));
        } catch {
          snap = await getDoc(doc(db, 'club_data', 'main_state')).catch(() => null);
        }
        if (snap && snap.exists()) {
          const cloudData = snap.data() as ClubDatabaseState;
          if (cloudData) {
            baseState = normalizeCloudState(cloudData, state);
          }
        }
      } catch {
        // Fallback para estado local
      }
    }

    const existingRequests = baseState.enrollmentRequests || [];
    const targetReq = existingRequests.find(
      (r) => r.id === protocolOrRequestId || r.protocolNumber === protocolOrRequestId
    );
    if (!targetReq) {
      return { success: false, error: 'Ficha de inscrição não encontrada.' };
    }

    const applied = applyCandidateDocumentDelivery(targetReq, submission);
    if (!applied.success || !applied.request) {
      return {
        success: false,
        error: applied.error || 'Não foi possível enviar os documentos solicitados.',
      };
    }

    const updatedRequest = applied.request;
    const activeMatrix = baseState.settings.permissionsMatrix || ROLE_PERMISSIONS_MATRIX;
    const targetRoles = (Object.keys(ROLE_LABELS) as RoleType[]).filter((r) =>
      hasApproveEnrollmentPermission(r, activeMatrix)
    );

    const newNotification: ClubNotification = {
      id: `NOTIF-DOC-INS-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: 'Documentos de Inscrição Enviados',
      message: `${updatedRequest.fullName} (Protocolo: ${updatedRequest.protocolNumber}) anexou os documentos solicitados pela Secretaria.`,
      timestamp: updatedRequest.documentDeliveredAt || getNowISOString(),
      read: false,
      category: 'member',
      targetModule: 'members',
      targetId: updatedRequest.id,
      recipientRoles: targetRoles.length > 0 ? targetRoles : ['secretario', 'admin_tecnico'],
      priority: 'alta',
    };

    const auditEntry = createAuditLog(
      currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.id : 'AUTO-INSCRICAO',
      currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.name : updatedRequest.fullName,
      currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.role : 'membro',
      'members',
      'ENTREGA_DOCUMENTOS_INSCRICAO',
      `Candidato ${updatedRequest.fullName} enviou digitalmente os documentos solicitados (${formatRequestedDocumentsSummary(updatedRequest.requestedDocuments)}) · Protocolo ${updatedRequest.protocolNumber}.`,
      updatedRequest.id,
      updatedRequest.fullName
    );

    const now = getNowISOString();
    const newState: ClubDatabaseState = {
      ...baseState,
      enrollmentRequests: existingRequests.map((r) =>
        r.id === updatedRequest.id ? updatedRequest : r
      ),
      notifications: [newNotification, ...(baseState.notifications || [])],
      auditLogs: [auditEntry, ...(baseState.auditLogs || [])],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    await pushToFirestore(newState);

    return { success: true, request: updatedRequest };
  };

  const toggleEnrollmentCandidateEditAction = (
    requestId: string,
    options: {
      allow: boolean;
      allowedScopes?: EnrollmentEditScope[];
      note?: string;
    }
  ): { success: boolean; request?: MemberEnrollmentRequest; error?: string } => {
    if (!hasApproveEnrollmentPermission(currentUser.role, state.settings.permissionsMatrix)) {
      return {
        success: false,
        error: 'Sem permissão na Grelha de Permissões para autorizar alterações de dados pelo candidato.',
      };
    }

    const existingRequests = state.enrollmentRequests || [];
    const targetReq = existingRequests.find((r) => r.id === requestId);
    if (!targetReq) {
      return { success: false, error: 'Solicitação de inscrição não encontrada.' };
    }

    const now = getNowISOString();
    const toggled = toggleEnrollmentCandidateEditService(targetReq, options, currentUser, now);
    if (!toggled.success || !toggled.request) {
      return { success: false, error: toggled.error || 'Não foi possível atualizar a autorização de edição.' };
    }

    const updatedRequest = toggled.request;
    const scopesSummary = (updatedRequest.candidateEditAllowedScopes || [])
      .map((s) => ENROLLMENT_EDIT_SCOPE_LABELS[s] || s)
      .join('; ');

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      options.allow ? 'PERMITIR_EDICAO_DADOS_INSCRICAO' : 'BLOQUEAR_EDICAO_DADOS_INSCRICAO',
      options.allow
        ? `Autorizada alteração pelo candidato na inscrição ${targetReq.protocolNumber} (${targetReq.fullName}) nas secções: ${scopesSummary}.`
        : `Autorização de alteração pelo candidato revogada na inscrição ${targetReq.protocolNumber} (${targetReq.fullName}).`,
      targetReq.id,
      targetReq.fullName,
      options.note
    );

    const newState: ClubDatabaseState = {
      ...state,
      enrollmentRequests: existingRequests.map((r) => (r.id === requestId ? updatedRequest : r)),
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true, request: updatedRequest };
  };

  const updateCandidateEnrollmentData = async (
    protocolOrRequestId: string,
    data: MemberRegistrationFormData
  ): Promise<{ success: boolean; request?: MemberEnrollmentRequest; error?: string }> => {
    let baseState = state;
    if (db && (db as any).app) {
      try {
        let snap: any = null;
        try {
          snap = await getDocFromServer(doc(db, 'club_data', 'main_state'));
        } catch {
          snap = await getDoc(doc(db, 'club_data', 'main_state')).catch(() => null);
        }
        if (snap && snap.exists()) {
          const cloudData = snap.data() as ClubDatabaseState;
          if (cloudData) {
            baseState = normalizeCloudState(cloudData, state);
          }
        }
      } catch {
        // Fallback para estado local
      }
    }

    const existingRequests = baseState.enrollmentRequests || [];
    const targetReq = existingRequests.find(
      (r) => r.id === protocolOrRequestId || r.protocolNumber === protocolOrRequestId
    );
    if (!targetReq) {
      return { success: false, error: 'Ficha de inscrição não encontrada.' };
    }

    const now = getNowISOString();
    const applied = applyCandidateEnrollmentUpdate(
      targetReq,
      data,
      baseState.members || [],
      existingRequests,
      now
    );

    if (!applied.success || !applied.request) {
      return {
        success: false,
        error: applied.error || 'Não foi possível guardar as alterações nos dados da inscrição.',
      };
    }

    const updatedRequest = applied.request;
    const activeMatrix = baseState.settings.permissionsMatrix || ROLE_PERMISSIONS_MATRIX;
    const targetRoles = (Object.keys(ROLE_LABELS) as RoleType[]).filter((r) =>
      hasApproveEnrollmentPermission(r, activeMatrix)
    );

    const newNotification: ClubNotification = {
      id: `NOTIF-EDIT-INS-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: 'Dados da Inscrição Alterados pelo Candidato',
      message: `${updatedRequest.fullName} (Protocolo: ${updatedRequest.protocolNumber}) corrigiu os dados autorizados na sua inscrição. Pronta para análise.`,
      timestamp: now,
      read: false,
      category: 'member',
      targetModule: 'members',
      targetId: updatedRequest.id,
      recipientRoles: targetRoles.length > 0 ? targetRoles : ['secretario', 'admin_tecnico'],
      priority: 'alta',
    };

    const auditEntry = createAuditLog(
      currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.id : 'AUTO-INSCRICAO',
      currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.name : updatedRequest.fullName,
      currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.role : 'membro',
      'members',
      'EDICAO_DADOS_CANDIDATO_INSCRICAO',
      `Candidato ${updatedRequest.fullName} atualizou os dados autorizados da inscrição · Protocolo ${updatedRequest.protocolNumber}.`,
      updatedRequest.id,
      updatedRequest.fullName
    );

    const newState: ClubDatabaseState = {
      ...baseState,
      enrollmentRequests: existingRequests.map((r) =>
        r.id === updatedRequest.id ? updatedRequest : r
      ),
      notifications: [newNotification, ...(baseState.notifications || [])],
      auditLogs: [auditEntry, ...(baseState.auditLogs || [])],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    await pushToFirestore(newState);

    return { success: true, request: updatedRequest };
  };

  const approveEnrollmentRequest = (
    requestId: string,
    options?: {
      manualNumber?: string;
      category?: MemberCategory;
      unitOrTeam?: string;
      reason?: string;
      documentationStatus?: MemberDocumentationStatus;
      missingDocumentsNote?: string;
    }
  ): {
    success: boolean;
    member?: Member;
    request?: MemberEnrollmentRequest;
    certificate?: EnrollmentCompletionCertificate;
    pendingTreasury?: boolean;
    pendingDirector?: boolean;
    error?: string;
  } => {
    if (!hasApproveEnrollmentPermission(currentUser.role, state.settings.permissionsMatrix)) {
      return {
        success: false,
        error: 'Sem permissão na Grelha de Permissões (APPROVE_ENROLLMENT) para validar inscrições de membros.',
      };
    }

    const existingRequests = state.enrollmentRequests || [];
    const targetReq = existingRequests.find((r) => r.id === requestId);
    if (!targetReq) {
      return { success: false, error: 'Solicitação de inscrição não encontrada.' };
    }
    if (targetReq.status !== 'pendente' && targetReq.status !== 'em_analise') {
      return { success: false, error: 'Esta solicitação de inscrição já foi analisada anteriormente.' };
    }

    const built = buildApprovedMemberFromEnrollment(
      targetReq,
      state.members,
      state.settings.currentYear || getAngolaCurrentYear(),
      {
        ...options,
        updatedByName: currentUser.name,
        updatedByRole: currentUser.role,
      }
    );
    if (!built.success || !built.member) {
      return { success: false, error: built.error || 'Não foi possível criar a ficha do membro.' };
    }

    const now = getNowISOString();
    const isFeeRequired = Boolean(
      state.settings.enrollmentConfig?.enrollmentFeeEnabled &&
        state.settings.enrollmentConfig?.enrollmentFeeRequired
    );
    const linkedProof = findLinkedEnrollmentPaymentProof(targetReq, state.paymentProofs || []);
    const hasUnconfirmedSubmittedProof =
      isFeeRequired &&
      ((linkedProof && linkedProof.status === 'submetido') ||
        (!linkedProof &&
          (targetReq.enrollmentFeePaymentMode === 'pagar_agora' ||
            targetReq.enrollmentFeePaymentMode === 'numerario_presencial')));
    const hasRejectedProof = isFeeRequired && linkedProof?.status === 'rejeitado';
    const isCashDeliveryPending =
      targetReq.enrollmentFeePaymentMode === 'numerario_presencial' ||
      linkedProof?.paymentMethod === 'numerario';

    if (hasUnconfirmedSubmittedProof || hasRejectedProof) {
      const nextStatus = hasRejectedProof ? 'aguardando_diretor' : 'aguardando_tesouraria';
      const updatedRequest: MemberEnrollmentRequest = {
        ...targetReq,
        manualNumber: built.member.manualNumber,
        category: built.member.category,
        unitOrTeam: built.member.unitOrTeam,
        status: nextStatus,
        underReviewStartedByUserId: targetReq.underReviewStartedByUserId || currentUser.id,
        underReviewStartedByName: targetReq.underReviewStartedByName || currentUser.name,
        underReviewStartedByRole:
          targetReq.underReviewStartedByRole || (currentUser.role as RoleType),
        underReviewStartedAt: targetReq.underReviewStartedAt || now,
        secretaryApprovedByUserId: currentUser.id,
        secretaryApprovedByName: currentUser.name,
        secretaryApprovedByRole: currentUser.role as RoleType,
        secretaryApprovedAt: now,
        secretaryApprovalData: {
          manualNumber: built.member.manualNumber,
          category: built.member.category,
          unitOrTeam: built.member.unitOrTeam,
          reason: options?.reason?.trim() || undefined,
          documentationStatus:
            options?.documentationStatus ?? built.member.documentationStatus,
          missingDocumentsNote:
            options?.missingDocumentsNote?.trim() || built.member.missingDocumentsNote,
        },
        treasuryValidationStatus: hasRejectedProof ? 'recusado' : 'pendente',
        ...(hasRejectedProof && linkedProof
          ? {
              treasuryValidatedAt: linkedProof.verifiedAt || now,
              treasuryValidatedByUserId: linkedProof.verifiedByTreasurerId,
              treasuryRejectionReason:
                linkedProof.rejectionReason || 'Comprovativo recusado pela Tesouraria.',
            }
          : {}),
      };

      const notif: ClubNotification = hasRejectedProof
        ? {
            id: `NOTIF-ENR-DIR-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: 'Inscrição Aguardando Decisão do Diretor',
            message: `${targetReq.fullName} (${targetReq.protocolNumber}) foi aprovado pela Secretaria, mas o pagamento/comprovativo da taxa foi recusado pela Tesouraria. Decide se valida definitivamente ou recusa a inscrição.`,
            timestamp: now,
            read: false,
            category: 'member',
            targetModule: 'members',
            targetId: targetReq.id,
            recipientRoles: ['diretor'],
            priority: 'urgente',
          }
        : {
            id: `NOTIF-ENR-TRS-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: 'Inscrição Aprovada pela Secretaria · Aguarda Tesouraria',
            message: isCashDeliveryPending
              ? `A Secretaria aprovou a ficha de ${targetReq.fullName} (${targetReq.protocolNumber}). O candidato marcou entrega em NUMERÁRIO; aguarda confirmação presencial do recebimento em "Comprovativos Reportados".`
              : `A Secretaria aprovou a ficha de ${targetReq.fullName} (${targetReq.protocolNumber}). A taxa de inscrição é obrigatória e aguarda conferência do comprovativo em "Comprovativos Reportados".`,
            timestamp: now,
            read: false,
            category: 'financial',
            targetModule: 'treasury',
            targetId: linkedProof?.id || targetReq.id,
            recipientRoles: ['tesoureiro', 'vice_tesoureiro'],
            isConfidential: true,
            priority: 'alta',
          };

      const auditEntry = createAuditLog(
        currentUser.id,
        currentUser.name,
        currentUser.role,
        'members',
        hasRejectedProof
          ? 'APROVACAO_SECRETARIA_AGUARDANDO_DIRETOR'
          : 'APROVACAO_SECRETARIA_AGUARDANDO_TESOURARIA',
        hasRejectedProof
          ? `Ficha de ${targetReq.fullName} (${targetReq.protocolNumber}) aprovada pela Secretaria e encaminhada ao Diretor devido à recusa do comprovativo pela Tesouraria.`
          : `Ficha de ${targetReq.fullName} (${targetReq.protocolNumber}) aprovada pela Secretaria; aguarda validação obrigatória da taxa pela Tesouraria.`,
        targetReq.id,
        targetReq.fullName,
        options?.reason
      );

      const newState: ClubDatabaseState = {
        ...state,
        enrollmentRequests: existingRequests.map((r) => (r.id === requestId ? updatedRequest : r)),
        notifications: [notif, ...(state.notifications || [])],
        auditLogs: [auditEntry, ...state.auditLogs],
        updatedAt: now,
      };

      setState(newState);
      saveStateToStorage(newState);
      pushToFirestore(newState);

      return {
        success: true,
        request: updatedRequest,
        pendingTreasury: !hasRejectedProof,
        pendingDirector: hasRejectedProof,
      };
    }

    const activePeriodCfg = state.settings.enrollmentConfig;
    const activePeriodId =
      activePeriodCfg?.isOpen && activePeriodCfg.periodId ? activePeriodCfg.periodId : undefined;

    const createdMember: Member = {
      ...built.member,
      ...(activePeriodId ? { enrolledPeriodId: activePeriodId } : {}),
    };
    const updatedRequest = markEnrollmentReviewed(targetReq, 'aprovado', currentUser, {
      reason: options?.reason,
      createdMemberId: createdMember.id,
      manualNumber: createdMember.manualNumber,
      category: createdMember.category,
      unitOrTeam: createdMember.unitOrTeam,
    });

    const syncedUsers = syncMemberChangesToUsers(createdMember, state.users);
    const relinkedPayments = relinkEnrollmentPaymentRecordsOnApproval({
      protocolNumber: targetReq.protocolNumber,
      linkedProofId: targetReq.enrollmentFeeReported?.linkedProofId,
      createdMember,
      paymentProofs: state.paymentProofs || [],
      receipts: state.receipts || [],
    });
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'AUTORIZACAO_INSCRICAO_MEMBRO',
      `Inscrição ${targetReq.protocolNumber} validada para ${createdMember.fullName} (Matrícula: ${createdMember.manualNumber} · ID: ${createdMember.id})`,
      createdMember.id,
      createdMember.fullName,
      options?.reason
    );

    const linkedConfirmedProof =
      linkedProof && linkedProof.status === 'confirmado' ? linkedProof : undefined;
    const confirmedEnrollmentReceiptNumbers = linkedConfirmedProof
      ? relinkedPayments.receipts
          .filter(
            (r) =>
              !r.isCancelled &&
              (r.id === linkedConfirmedProof.linkedReceiptId ||
                r.id === linkedConfirmedProof.linkedQuotaReceiptId ||
                r.receiptNumber === linkedConfirmedProof.linkedReceiptId ||
                (Boolean(linkedConfirmedProof.referenceCode) &&
                  r.referenceOrProof === linkedConfirmedProof.referenceCode &&
                  (r.memberId === createdMember.id || r.memberId === targetReq.protocolNumber)))
          )
          .map((r) => r.receiptNumber)
      : [];
    const enrollmentCertificate = buildEnrollmentCompletionCertificate({
      type: 'inscricao',
      member: createdMember,
      existingCertificates: state.enrollmentCertificates || [],
      year: state.settings.currentYear || getAngolaCurrentYear(),
      enrollmentProtocol: targetReq.protocolNumber,
      feeReceiptNumbers: confirmedEnrollmentReceiptNumbers,
      feePaidAmountInCents: linkedConfirmedProof?.amountInCents,
      issuedAt: now,
      validatedBy: {
        id: currentUser.id,
        name: currentUser.name,
        role: currentUser.role,
      },
      notes: options?.reason?.trim() || undefined,
    });
    const nextEnrollmentCertificates = upsertEnrollmentCompletionCertificate(
      state.enrollmentCertificates || [],
      enrollmentCertificate
    );

    const newState: ClubDatabaseState = {
      ...state,
      members: [createdMember, ...state.members],
      users: syncedUsers,
      paymentProofs: relinkedPayments.paymentProofs,
      receipts: relinkedPayments.receipts,
      enrollmentRequests: existingRequests.map((r) => (r.id === requestId ? updatedRequest : r)),
      enrollmentCertificates: nextEnrollmentCertificates,
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return {
      success: true,
      member: createdMember,
      request: updatedRequest,
      certificate: enrollmentCertificate,
    };
  };

  const rejectEnrollmentRequest = (
    requestId: string,
    reason: string
  ): { success: boolean; error?: string } => {
    if (!hasApproveEnrollmentPermission(currentUser.role, state.settings.permissionsMatrix)) {
      return {
        success: false,
        error: 'Sem permissão na Grelha de Permissões (APPROVE_ENROLLMENT) para recusar inscrições de membros.',
      };
    }

    const cleanReason = (reason || '').trim();
    if (cleanReason.length < 3) {
      return {
        success: false,
        error: 'É obrigatório indicar uma justificação (mínimo 3 caracteres) para recusar a inscrição.',
      };
    }

    const existingRequests = state.enrollmentRequests || [];
    const targetReq = existingRequests.find((r) => r.id === requestId);
    if (!targetReq) {
      return { success: false, error: 'Solicitação de inscrição não encontrada.' };
    }
    if (targetReq.status !== 'pendente' && targetReq.status !== 'em_analise') {
      return { success: false, error: 'Esta solicitação de inscrição já foi analisada anteriormente.' };
    }

    const updatedRequest = markEnrollmentReviewed(targetReq, 'rejeitado', currentUser, {
      reason: cleanReason,
    });

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'REJEICAO_INSCRICAO_MEMBRO',
      `Inscrição ${targetReq.protocolNumber} de ${targetReq.fullName} recusada.`,
      targetReq.id,
      targetReq.fullName,
      cleanReason
    );

    const now = getNowISOString();
    const newState: ClubDatabaseState = {
      ...state,
      enrollmentRequests: existingRequests.map((r) => (r.id === requestId ? updatedRequest : r)),
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true };
  };

  const reopenRejectedEnrollmentRequest = (
    requestId: string,
    reason?: string
  ): { success: boolean; request?: MemberEnrollmentRequest; error?: string } => {
    if (!hasApproveEnrollmentPermission(currentUser.role, state.settings.permissionsMatrix)) {
      return {
        success: false,
        error: 'Sem permissão na Grelha de Permissões (APPROVE_ENROLLMENT) para reabrir inscrições recusadas.',
      };
    }

    const existingRequests = state.enrollmentRequests || [];
    const targetReq = existingRequests.find((r) => r.id === requestId);
    if (!targetReq) {
      return { success: false, error: 'Solicitação de inscrição não encontrada.' };
    }

    const now = getNowISOString();
    const reopened = reopenRejectedEnrollment(targetReq, currentUser, reason, now);
    if (!reopened.success || !reopened.request) {
      return { success: false, error: reopened.error || 'Não foi possível reabrir a inscrição.' };
    }

    const updatedRequest = reopened.request;
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'REABERTURA_INSCRICAO_RECUSADA',
      `Inscrição recusada ${targetReq.protocolNumber} de ${targetReq.fullName} reaberta pela Secretaria para nova análise.`,
      targetReq.id,
      targetReq.fullName,
      reason?.trim() || undefined
    );

    const newState: ClubDatabaseState = {
      ...state,
      enrollmentRequests: existingRequests.map((r) => (r.id === requestId ? updatedRequest : r)),
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true, request: updatedRequest };
  };

  const unlockConditionedReconfirmationsInState = (
    prevState: ClubDatabaseState,
    targetMemberIds: string[],
    actor: Pick<UserAccount, 'id' | 'name' | 'role'>,
    now: string,
    extraInfo?: {
      receiptNumbers?: string[];
      skipCertForMemberIds?: string[];
    }
  ): {
    members: Member[];
    users: UserAccount[];
    enrollmentCertificates: EnrollmentCompletionCertificate[];
    notifications: ClubNotification[];
    auditLogs: AuditLogEntry[];
    unlockedMemberIds: string[];
  } => {
    const cleanIds = Array.from(new Set((targetMemberIds || []).filter(Boolean)));
    if (cleanIds.length === 0) {
      return {
        members: prevState.members,
        users: prevState.users,
        enrollmentCertificates: prevState.enrollmentCertificates || [],
        notifications: prevState.notifications || [],
        auditLogs: prevState.auditLogs || [],
        unlockedMemberIds: [],
      };
    }

    const targetSet = new Set(cleanIds);
    const todayISO = getTodayISODate();
    const quotaConfig = resolveQuotaConfig(prevState.settings, prevState.fees);
    const enrollmentCfg = prevState.settings.enrollmentConfig;
    const currentYear = prevState.settings.currentYear || getAngolaCurrentYear();
    const reconfPeriodLabel =
      enrollmentCfg?.openDate && enrollmentCfg?.closeDate
        ? `Ano ${currentYear} (${formatDateAO(enrollmentCfg.openDate)} a ${formatDateAO(enrollmentCfg.closeDate)})`
        : `Ano Social ${currentYear}`;
    const skipCertSet = new Set(extraInfo?.skipCertForMemberIds || []);

    const unlockedMemberIds: string[] = [];
    const unlockedNotifs: ClubNotification[] = [];
    const unlockedAudits: AuditLogEntry[] = [];
    let nextCerts = prevState.enrollmentCertificates || [];
    const unlockedUserMemberIds = new Set<string>();

    const nextMembers = (prevState.members || []).map((m) => {
      if (!targetSet.has(m.id) || m.reconfirmationTreasuryConditionStatus !== 'aguardando_tesouraria') {
        return m;
      }

      const activePeriodId = m.reconfirmationFeePeriodId || enrollmentCfg?.periodId;
      const isMandatoryFeeStillPending = Boolean(
        enrollmentCfg?.enrollmentFeeEnabled &&
          enrollmentCfg?.enrollmentFeeRequired &&
          (!activePeriodId || m.reconfirmationFeePeriodId === activePeriodId) &&
          (m.reconfirmationFeeStatus === 'pendente_tesouraria' ||
            m.reconfirmationFeeStatus === 'recusado_tesouraria' ||
            m.reconfirmationFeeStatus === 'aguardando_reenvio')
      );
      if (isMandatoryFeeStillPending) {
        return m;
      }

      const summary = calculateMemberQuotaSummary(
        m,
        quotaConfig,
        prevState.fees,
        prevState.receipts,
        todayISO,
        prevState.quotaWaivers || [],
        prevState.quotaExemptions || []
      );
      const hasActiveAgreement = (prevState.quotaAgreements || []).some(
        (ag) =>
          ag &&
          ag.status === 'ativo' &&
          (ag.memberId === m.id || (m.manualNumber && ag.memberManualNumber === m.manualNumber))
      );

      if (summary.balanceDueInCents > 0 && !hasActiveAgreement) {
        return m;
      }

      const hasPendingDataReview = (prevState.reconfirmationRequests || []).some(
        (r) => r.memberId === m.id && r.status === 'pendente'
      );
      const reasonText =
        summary.balanceDueInCents === 0
          ? 'Situação de quotas regularizada na Tesouraria.'
          : 'Reconfirmação liberada mediante Acordo Parcelado ativo na Tesouraria.';

      const updatedMember: Member = {
        ...m,
        ...(hasPendingDataReview
          ? {}
          : {
              status: 'ativo' as const,
              archiveReason: undefined,
              archivedAt: undefined,
              lastReconfirmedPeriodId: activePeriodId || m.lastReconfirmedPeriodId,
              lastReconfirmedAt: m.lastReconfirmedAt || now,
            }),
        reconfirmationTreasuryConditionStatus: 'liberado_tesouraria',
        reconfirmationTreasuryConditionReason: reasonText,
        reconfirmationTreasuryConditionUpdatedAt: now,
        reconfirmationTreasuryConditionByName: actor.name,
        updatedAt: now,
      };

      unlockedMemberIds.push(m.id);
      if (!hasPendingDataReview) {
        unlockedUserMemberIds.add(m.id);
        if (!skipCertSet.has(m.id)) {
          const cert = buildEnrollmentCompletionCertificate({
            type: 'reconfirmacao',
            member: updatedMember,
            existingCertificates: nextCerts,
            year: currentYear,
            reconfirmationPeriodId: activePeriodId,
            reconfirmationPeriodLabel: reconfPeriodLabel,
            feeReceiptNumbers: extraInfo?.receiptNumbers,
            issuedAt: now,
            validatedBy: {
              id: actor.id,
              name: actor.name,
              role: actor.role,
            },
            notes: reasonText,
          });
          nextCerts = upsertEnrollmentCompletionCertificate(nextCerts, cert);
        }
      }

      const linkedUser = (prevState.users || []).find(
        (u) =>
          u.linkedMemberId === m.id ||
          (m.manualNumber && u.manualNumber === m.manualNumber)
      );
      unlockedNotifs.push({
        id: `NOTIF-LIB-TRES-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: hasPendingDataReview
          ? 'Condicionante da Tesouraria Liberada'
          : 'Reconfirmação Liberada pela Tesouraria',
        message: hasPendingDataReview
          ? `${reasonText} A sua reconfirmação aguarda apenas a conferência das alterações pela Secretaria.`
          : `${reasonText} A sua reconfirmação foi concluída e o seu acesso está ativo.`,
        timestamp: now,
        read: false,
        category: 'member',
        targetModule: 'member_portal',
        recipientUserId: linkedUser?.id || m.id,
        targetMemberId: m.id,
        recipientRoles: ['membro', 'secretario', 'diretor'],
        priority: 'alta',
      });

      unlockedAudits.push(
        createAuditLog(
          actor.id,
          actor.name,
          actor.role,
          'members',
          'LIBERACAO_RECONFIRMACAO_TESOURARIA',
          `Condicionante financeira de reconfirmação liberada para ${m.fullName} (${m.manualNumber}): ${reasonText}`,
          m.id,
          m.fullName,
          reasonText
        )
      );

      return updatedMember;
    });

    const nextUsers =
      unlockedUserMemberIds.size > 0
        ? (prevState.users || []).map((u) => {
            if (
              u.linkedMemberId &&
              unlockedUserMemberIds.has(u.linkedMemberId) &&
              !isInstitutionalAccountRecord(u) &&
              !isPendingMemberAccountConfirmation(u) &&
              u.accountApprovalStatus !== 'rejeitada'
            ) {
              const { deactivatedByArchive: _removedFlag, ...rest } = u;
              return { ...rest, active: true };
            }
            return u;
          })
        : prevState.users;

    return {
      members: nextMembers,
      users: nextUsers,
      enrollmentCertificates: nextCerts,
      notifications:
        unlockedNotifs.length > 0
          ? [...unlockedNotifs, ...(prevState.notifications || [])]
          : prevState.notifications || [],
      auditLogs:
        unlockedAudits.length > 0
          ? [...unlockedAudits, ...(prevState.auditLogs || [])]
          : prevState.auditLogs || [],
      unlockedMemberIds,
    };
  };

  const applyReentryFinancialResolutionInState = (
    prevState: ClubDatabaseState,
    member: Member,
    resolution: MemberEnrollmentRequest['reentryFinancialResolution'],
    actor: Pick<UserAccount, 'id' | 'name' | 'role'>,
    now: string,
    protocolNumber?: string
  ): {
    quotaWaivers: QuotaDebtWaiver[];
    quotaAgreements: QuotaPaymentAgreement[];
    notifications: ClubNotification[];
    auditLogs: AuditLogEntry[];
  } => {
    const existingWaivers = prevState.quotaWaivers || [];
    const existingAgreements = prevState.quotaAgreements || [];
    const existingNotifs = prevState.notifications || [];
    const existingAudits = prevState.auditLogs || [];

    if (!resolution || resolution.mode === 'preservar_saldo') {
      return {
        quotaWaivers: existingWaivers,
        quotaAgreements: existingAgreements,
        notifications: existingNotifs,
        auditLogs: existingAudits,
      };
    }

    const todayISO = getTodayISODate();
    const quotaConfig = resolveQuotaConfig(prevState.settings, prevState.fees);
    const summary = calculateMemberQuotaSummary(
      member,
      quotaConfig,
      prevState.fees,
      prevState.receipts,
      todayISO,
      existingWaivers,
      prevState.quotaExemptions || []
    );

    if (summary.balanceDueInCents <= 0) {
      return {
        quotaWaivers: existingWaivers,
        quotaAgreements: existingAgreements,
        notifications: existingNotifs,
        auditLogs: existingAudits,
      };
    }

    const currentYear = prevState.settings.currentYear || getAngolaCurrentYear();
    const linkedUser = (prevState.users || []).find(
      (u) =>
        u.linkedMemberId === member.id ||
        (member.manualNumber && u.manualNumber === member.manualNumber)
    );

    if (resolution.mode === 'criar_acordo') {
      const alreadyHas = getActiveOrProposedAgreementForMember(existingAgreements, member.id);
      if (alreadyHas) {
        return {
          quotaWaivers: existingWaivers,
          quotaAgreements: existingAgreements,
          notifications: existingNotifs,
          auditLogs: existingAudits,
        };
      }
      const count = Math.min(24, Math.max(2, Math.round(Number(resolution.installmentsCount || 3))));
      const frequency: QuotaAgreementFrequency =
        resolution.frequency === 'semanal' || resolution.frequency === 'quinzenal'
          ? resolution.frequency
          : 'mensal';
      const firstDueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(resolution.firstDueDate || '').slice(0, 10))
        ? String(resolution.firstDueDate).slice(0, 10)
        : todayISO;
      const agreementId = generateNextDocumentNumber(
        'ACQ',
        currentYear,
        existingAgreements.map((a) => a.id)
      );
      const installments = generateQuotaInstallmentSchedule({
        agreementId,
        totalAmountInCents: summary.balanceDueInCents,
        installmentsCount: count,
        frequency,
        firstDueDate,
      });
      const reasonText =
        (resolution.reason || '').trim() ||
        `Acordo criado no reingresso (${protocolNumber || member.manualNumber}) com Memória Financeira.`;
      const newAgreement: QuotaPaymentAgreement = {
        id: agreementId,
        memberId: member.id,
        memberName: member.fullName,
        memberManualNumber: member.manualNumber,
        totalDebtSnapshotInCents: summary.balanceDueInCents,
        agreedTotalInCents: summary.balanceDueInCents,
        installmentsCount: count,
        frequency,
        firstDueDate,
        installments,
        status: 'ativo',
        origin: 'tesouraria',
        notes: reasonText,
        createdByUserId: actor.id,
        createdByName: actor.name,
        createdByRole: actor.role,
        createdAt: now,
        approvedByUserId: actor.id,
        approvedByName: actor.name,
        approvedAt: now,
        updatedAt: now,
      };
      const notif: ClubNotification = {
        id: `NOTIF-REING-ACQ-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: 'Acordo Parcelado Criado no Reingresso',
        message: `Na reativação da sua ficha foi ativado o acordo ${agreementId} em ${count}x (${formatKz(summary.balanceDueInCents)}) para regularizar quotas anteriores.`,
        timestamp: now,
        read: false,
        category: 'financial',
        targetModule: 'member_portal',
        recipientUserId: linkedUser?.id || member.id,
        targetMemberId: member.id,
        isConfidential: true,
        priority: 'normal',
      };
      const auditEntry = createAuditLog(
        actor.id,
        actor.name,
        actor.role,
        'treasury',
        'REINGRESSO_ACORDO_PARCELADO',
        `Acordo ${agreementId} (${count}x de ${frequency}, ${formatKz(summary.balanceDueInCents)}) criado automaticamente no reingresso de ${member.fullName}.`,
        agreementId,
        member.fullName,
        reasonText
      );
      return {
        quotaWaivers: existingWaivers,
        quotaAgreements: [newAgreement, ...existingAgreements],
        notifications: [notif, ...existingNotifs],
        auditLogs: [auditEntry, ...existingAudits],
      };
    }

    if (resolution.mode === 'anistia_perdao') {
      const canWaive =
        actor.role === 'admin_tecnico' ||
        actor.role === 'diretor' ||
        hasWaiveQuotaDebtPermission(actor.role, prevState.settings.permissionsMatrix);
      if (!canWaive) {
        return {
          quotaWaivers: existingWaivers,
          quotaAgreements: existingAgreements,
          notifications: existingNotifs,
          auditLogs: existingAudits,
        };
      }
      const cycleYear = Number((quotaConfig.cycleStartDate || '').slice(0, 4)) || currentYear;
      const waiverId = generateNextDocumentNumber(
        'ZRD',
        currentYear,
        existingWaivers.map((w) => w.id)
      );
      const reasonText =
        (resolution.reason || '').trim() ||
        `Anistia concedida na reativação por reingresso (${protocolNumber || member.manualNumber}).`;
      const newWaiver: QuotaDebtWaiver = {
        id: waiverId,
        memberId: member.id,
        memberName: member.fullName,
        amountWaivedInCents: summary.balanceDueInCents,
        grossDueAtWaiverInCents: summary.grossDueInCents,
        paidAtWaiverInCents: summary.totalPaidInCents,
        previousBalanceInCents: summary.balanceDueInCents,
        cycleYear,
        reason: reasonText,
        waivedByUserId: actor.id,
        waivedByName: actor.name,
        waivedByRole: actor.role,
        waivedAt: now,
      };
      const notif: ClubNotification = {
        id: `NOTIF-REING-ANIS-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: 'Anistia de Quotas Concedida no Reingresso',
        message: `Na reativação da sua ficha, o saldo anterior de ${formatKz(summary.balanceDueInCents)} foi perdoado/zerado (${reasonText}).`,
        timestamp: now,
        read: false,
        category: 'financial',
        targetModule: 'member_portal',
        recipientUserId: linkedUser?.id || member.id,
        targetMemberId: member.id,
        isConfidential: true,
        priority: 'normal',
      };
      const auditEntry = createAuditLog(
        actor.id,
        actor.name,
        actor.role,
        'treasury',
        'REINGRESSO_ANISTIA_QUOTAS',
        `Anistia de ${formatKz(summary.balanceDueInCents)} concedida no reingresso de ${member.fullName} (${waiverId}). Motivo: ${reasonText}`,
        waiverId,
        member.fullName,
        reasonText
      );
      return {
        quotaWaivers: [newWaiver, ...existingWaivers],
        quotaAgreements: existingAgreements,
        notifications: [notif, ...existingNotifs],
        auditLogs: [auditEntry, ...existingAudits],
      };
    }

    return {
      quotaWaivers: existingWaivers,
      quotaAgreements: existingAgreements,
      notifications: existingNotifs,
      auditLogs: existingAudits,
    };
  };

  const reactivateMemberFromEnrollment = (
    requestId: string,
    existingMemberId: string,
    options?: {
      category?: MemberCategory;
      unitOrTeam?: string;
      reason?: string;
      documentationStatus?: MemberDocumentationStatus;
      missingDocumentsNote?: string;
      financialResolution?: {
        mode: ReentryFinancialMode;
        installmentsCount?: number;
        frequency?: QuotaAgreementFrequency;
        firstDueDate?: string;
        reason?: string;
      };
    }
  ): {
    success: boolean;
    member?: Member;
    request?: MemberEnrollmentRequest;
    certificate?: EnrollmentCompletionCertificate;
    pendingTreasury?: boolean;
    pendingDirector?: boolean;
    error?: string;
  } => {
    if (!hasApproveEnrollmentPermission(currentUser.role, state.settings.permissionsMatrix)) {
      return {
        success: false,
        error: 'Sem permissão na Grelha de Permissões (APPROVE_ENROLLMENT) para reabilitar membros por inscrição.',
      };
    }

    const finResolution = options?.financialResolution;
    if (
      finResolution?.mode === 'anistia_perdao' &&
      currentUser.role !== 'admin_tecnico' &&
      currentUser.role !== 'diretor' &&
      !hasWaiveQuotaDebtPermission(currentUser.role, state.settings.permissionsMatrix)
    ) {
      return {
        success: false,
        error: 'Sem permissão (WAIVE_QUOTA_DEBT) para conceder anistia de quotas no reingresso.',
      };
    }

    const existingRequests = state.enrollmentRequests || [];
    const targetReq = existingRequests.find((r) => r.id === requestId);
    if (!targetReq) {
      return { success: false, error: 'Solicitação de inscrição não encontrada.' };
    }
    if (targetReq.status !== 'pendente' && targetReq.status !== 'em_analise') {
      return { success: false, error: 'Esta solicitação de inscrição já foi finalizada.' };
    }

    const existingMember = state.members.find((m) => m.id === existingMemberId);
    if (!existingMember) {
      return { success: false, error: 'Ficha de membro existente não encontrada.' };
    }

    const activePeriodCfg = state.settings.enrollmentConfig;
    const activePeriodId =
      activePeriodCfg?.isOpen && activePeriodCfg.periodId ? activePeriodCfg.periodId : undefined;

    const reactivated = buildReactivatedMemberFromEnrollment(
      targetReq,
      existingMember,
      state.settings.currentYear || getAngolaCurrentYear(),
      {
        ...options,
        updatedByName: currentUser.name,
        updatedByRole: currentUser.role,
        activePeriodId,
      }
    );
    if (!reactivated.success || !reactivated.member) {
      return { success: false, error: reactivated.error || 'Não foi possível reabilitar a ficha do membro.' };
    }

    const now = getNowISOString();
    const savedFinancialResolution: MemberEnrollmentRequest['reentryFinancialResolution'] = finResolution
      ? {
          mode: finResolution.mode,
          installmentsCount: finResolution.installmentsCount,
          frequency: finResolution.frequency,
          firstDueDate: finResolution.firstDueDate,
          reason: finResolution.reason?.trim() || undefined,
          appliedByUserId: currentUser.id,
          appliedByName: currentUser.name,
          appliedAt: now,
        }
      : undefined;

    const isFeeRequired = Boolean(
      state.settings.enrollmentConfig?.enrollmentFeeEnabled &&
        state.settings.enrollmentConfig?.enrollmentFeeRequired
    );
    const linkedProof = findLinkedEnrollmentPaymentProof(targetReq, state.paymentProofs || []);
    const hasUnconfirmedSubmittedProof =
      isFeeRequired &&
      ((linkedProof && linkedProof.status === 'submetido') ||
        (!linkedProof &&
          (targetReq.enrollmentFeePaymentMode === 'pagar_agora' ||
            targetReq.enrollmentFeePaymentMode === 'numerario_presencial')));
    const hasRejectedProof = isFeeRequired && linkedProof?.status === 'rejeitado';
    const isCashDeliveryPending =
      targetReq.enrollmentFeePaymentMode === 'numerario_presencial' ||
      linkedProof?.paymentMethod === 'numerario';

    if (hasUnconfirmedSubmittedProof || hasRejectedProof) {
      const nextStatus = hasRejectedProof ? 'aguardando_diretor' : 'aguardando_tesouraria';
      const updatedRequest: MemberEnrollmentRequest = {
        ...targetReq,
        manualNumber: reactivated.member.manualNumber,
        category: reactivated.member.category,
        unitOrTeam: reactivated.member.unitOrTeam,
        status: nextStatus,
        reactivatedFromMemberId: existingMember.id,
        ...(savedFinancialResolution ? { reentryFinancialResolution: savedFinancialResolution } : {}),
        underReviewStartedByUserId: targetReq.underReviewStartedByUserId || currentUser.id,
        underReviewStartedByName: targetReq.underReviewStartedByName || currentUser.name,
        underReviewStartedByRole:
          targetReq.underReviewStartedByRole || (currentUser.role as RoleType),
        underReviewStartedAt: targetReq.underReviewStartedAt || now,
        secretaryApprovedByUserId: currentUser.id,
        secretaryApprovedByName: currentUser.name,
        secretaryApprovedByRole: currentUser.role as RoleType,
        secretaryApprovedAt: now,
        secretaryApprovalData: {
          manualNumber: reactivated.member.manualNumber,
          category: reactivated.member.category,
          unitOrTeam: reactivated.member.unitOrTeam,
          reason:
            options?.reason?.trim() ||
            `Reingresso aplicado na ficha existente ${existingMember.manualNumber}`,
          documentationStatus:
            options?.documentationStatus ?? reactivated.member.documentationStatus,
          missingDocumentsNote:
            options?.missingDocumentsNote?.trim() || reactivated.member.missingDocumentsNote,
          reactivateMemberId: existingMember.id,
        },
        treasuryValidationStatus: hasRejectedProof ? 'recusado' : 'pendente',
        ...(hasRejectedProof && linkedProof
          ? {
              treasuryValidatedAt: linkedProof.verifiedAt || now,
              treasuryValidatedByUserId: linkedProof.verifiedByTreasurerId,
              treasuryRejectionReason:
                linkedProof.rejectionReason || 'Comprovativo recusado pela Tesouraria.',
            }
          : {}),
      };

      const notif: ClubNotification = hasRejectedProof
        ? {
            id: `NOTIF-ENR-DIR-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: 'Reingresso Aguardando Decisão do Diretor',
            message: `O reingresso de ${targetReq.fullName} (${targetReq.protocolNumber}) foi aprovado pela Secretaria, mas o pagamento/comprovativo da taxa foi recusado pela Tesouraria. Aguarda decisão definitiva do Diretor.`,
            timestamp: now,
            read: false,
            category: 'member',
            targetModule: 'members',
            targetId: targetReq.id,
            recipientRoles: ['diretor'],
            priority: 'urgente',
          }
        : {
            id: `NOTIF-ENR-TRS-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: 'Reingresso Aprovado pela Secretaria · Aguarda Tesouraria',
            message: isCashDeliveryPending
              ? `A Secretaria aprovou o reingresso de ${targetReq.fullName} (${targetReq.protocolNumber}). O candidato marcou entrega em NUMERÁRIO; aguarda confirmação presencial em "Comprovativos Reportados".`
              : `A Secretaria aprovou o reingresso de ${targetReq.fullName} (${targetReq.protocolNumber}). A taxa obrigatória aguarda conferência do comprovativo em "Comprovativos Reportados".`,
            timestamp: now,
            read: false,
            category: 'financial',
            targetModule: 'treasury',
            targetId: linkedProof?.id || targetReq.id,
            recipientRoles: ['tesoureiro', 'vice_tesoureiro'],
            isConfidential: true,
            priority: 'alta',
          };

      const auditEntry = createAuditLog(
        currentUser.id,
        currentUser.name,
        currentUser.role,
        'members',
        hasRejectedProof
          ? 'REINGRESSO_SECRETARIA_AGUARDANDO_DIRETOR'
          : 'REINGRESSO_SECRETARIA_AGUARDANDO_TESOURARIA',
        `Reingresso de ${targetReq.fullName} (${targetReq.protocolNumber}) aprovado pela Secretaria e encaminhado para ${
          hasRejectedProof ? 'decisão do Diretor' : 'validação financeira da Tesouraria'
        }.`,
        targetReq.id,
        targetReq.fullName,
        options?.reason
      );

      const newState: ClubDatabaseState = {
        ...state,
        enrollmentRequests: existingRequests.map((r) => (r.id === requestId ? updatedRequest : r)),
        notifications: [notif, ...(state.notifications || [])],
        auditLogs: [auditEntry, ...state.auditLogs],
        updatedAt: now,
      };

      setState(newState);
      saveStateToStorage(newState);
      pushToFirestore(newState);

      return {
        success: true,
        request: updatedRequest,
        pendingTreasury: !hasRejectedProof,
        pendingDirector: hasRejectedProof,
      };
    }

    const updatedMember = reactivated.member;
    const updatedRequestBase = markEnrollmentReviewed(targetReq, 'aprovado', currentUser, {
      reason: options?.reason?.trim() || `Reingresso aplicado na ficha existente ${updatedMember.manualNumber}`,
      createdMemberId: updatedMember.id,
      manualNumber: updatedMember.manualNumber,
      category: updatedMember.category,
      unitOrTeam: updatedMember.unitOrTeam,
    });
    const updatedRequest: MemberEnrollmentRequest = {
      ...updatedRequestBase,
      reactivatedFromMemberId: updatedMember.id,
      ...(savedFinancialResolution ? { reentryFinancialResolution: savedFinancialResolution } : {}),
    };

    const nextMembers = state.members.map((m) => (m.id === updatedMember.id ? updatedMember : m));
    const reactivatedUsers = reactivateLinkedAccountsForMember(state.users, updatedMember).updatedUsers;
    const syncedUsers = syncMemberChangesToUsers(updatedMember, reactivatedUsers);
    const relinkedPayments = relinkEnrollmentPaymentRecordsOnApproval({
      protocolNumber: targetReq.protocolNumber,
      linkedProofId: targetReq.enrollmentFeeReported?.linkedProofId,
      createdMember: updatedMember,
      paymentProofs: state.paymentProofs || [],
      receipts: state.receipts || [],
    });

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'REINGRESSO_INSCRICAO_MEMBRO',
      `Reingresso concluído para ${updatedMember.fullName} (Matrícula preservada: ${updatedMember.manualNumber}) a partir da solicitação ${targetReq.protocolNumber}.`,
      updatedMember.id,
      updatedMember.fullName,
      options?.reason
    );

    const linkedConfirmedProof =
      linkedProof && linkedProof.status === 'confirmado' ? linkedProof : undefined;
    const confirmedReentryReceiptNumbers = linkedConfirmedProof
      ? relinkedPayments.receipts
          .filter(
            (r) =>
              !r.isCancelled &&
              (r.id === linkedConfirmedProof.linkedReceiptId ||
                r.id === linkedConfirmedProof.linkedQuotaReceiptId ||
                r.receiptNumber === linkedConfirmedProof.linkedReceiptId)
          )
          .map((r) => r.receiptNumber)
      : [];
    const reentryCertificate = buildEnrollmentCompletionCertificate({
      type: 'inscricao',
      member: updatedMember,
      existingCertificates: state.enrollmentCertificates || [],
      year: state.settings.currentYear || getAngolaCurrentYear(),
      enrollmentProtocol: targetReq.protocolNumber,
      feeReceiptNumbers: confirmedReentryReceiptNumbers,
      feePaidAmountInCents: linkedConfirmedProof?.amountInCents,
      issuedAt: now,
      validatedBy: {
        id: currentUser.id,
        name: currentUser.name,
        role: currentUser.role,
      },
      notes:
        options?.reason?.trim() ||
        `Reingresso validado na ficha existente (${updatedMember.manualNumber}).`,
    });
    const nextEnrollmentCertificates = upsertEnrollmentCompletionCertificate(
      state.enrollmentCertificates || [],
      reentryCertificate
    );

    const preFinState: ClubDatabaseState = {
      ...state,
      members: nextMembers,
      users: syncedUsers,
      paymentProofs: relinkedPayments.paymentProofs,
      receipts: relinkedPayments.receipts,
      enrollmentRequests: existingRequests.map((r) => (r.id === requestId ? updatedRequest : r)),
      enrollmentCertificates: nextEnrollmentCertificates,
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    const finApplied = applyReentryFinancialResolutionInState(
      preFinState,
      updatedMember,
      savedFinancialResolution,
      currentUser,
      now,
      targetReq.protocolNumber
    );

    const newState: ClubDatabaseState = {
      ...preFinState,
      quotaWaivers: finApplied.quotaWaivers,
      quotaAgreements: finApplied.quotaAgreements,
      notifications: finApplied.notifications,
      auditLogs: finApplied.auditLogs,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return {
      success: true,
      member: updatedMember,
      request: updatedRequest,
      certificate: reentryCertificate,
    };
  };

  const directorDecideEnrollmentWithRejectedFee = (
    requestId: string,
    decision: 'aprovar' | 'recusar',
    options?: {
      reason?: string;
      manualNumber?: string;
      category?: MemberCategory;
      unitOrTeam?: string;
      documentationStatus?: MemberDocumentationStatus;
      missingDocumentsNote?: string;
    }
  ): {
    success: boolean;
    member?: Member;
    request?: MemberEnrollmentRequest;
    certificate?: EnrollmentCompletionCertificate;
    error?: string;
  } => {
    if (currentUser.role !== 'diretor' && currentUser.role !== 'admin_tecnico') {
      return {
        success: false,
        error:
          'Apenas o Diretor do Clube tem competência para decidir definitivamente sobre inscrições cujo comprovativo foi recusado pela Tesouraria.',
      };
    }

    const existingRequests = state.enrollmentRequests || [];
    const targetReq = existingRequests.find((r) => r.id === requestId);
    if (!targetReq) {
      return { success: false, error: 'Solicitação de inscrição não encontrada.' };
    }
    if (targetReq.status !== 'aguardando_diretor') {
      return {
        success: false,
        error: 'Esta solicitação não se encontra a aguardar decisão definitiva do Diretor.',
      };
    }

    const now = getNowISOString();
    const treasuryDetail = (targetReq.treasuryRejectionReason || '').trim();

    if (decision === 'aprovar') {
      const savedApproval = targetReq.secretaryApprovalData;
      const mergedManual = options?.manualNumber ?? savedApproval?.manualNumber ?? targetReq.manualNumber;
      const mergedCategory = options?.category ?? savedApproval?.category ?? targetReq.category;
      const mergedUnit =
        options?.unitOrTeam !== undefined ? options.unitOrTeam : savedApproval?.unitOrTeam ?? targetReq.unitOrTeam;
      const mergedDocStatus = options?.documentationStatus ?? savedApproval?.documentationStatus;
      const mergedMissingNote = options?.missingDocumentsNote ?? savedApproval?.missingDocumentsNote;

      const activePeriodCfg = state.settings.enrollmentConfig;
      const activePeriodId =
        activePeriodCfg?.isOpen && activePeriodCfg.periodId ? activePeriodCfg.periodId : undefined;
      const currentYear = state.settings.currentYear || getAngolaCurrentYear();

      let finalizedMember: Member | undefined;
      let isReactivation = false;

      if (savedApproval?.reactivateMemberId) {
        const existingMember = state.members.find((m) => m.id === savedApproval.reactivateMemberId);
        if (!existingMember) {
          return { success: false, error: 'Ficha de membro para reingresso não encontrada.' };
        }
        const reactivated = buildReactivatedMemberFromEnrollment(
          targetReq,
          existingMember,
          currentYear,
          {
            category: mergedCategory,
            unitOrTeam: mergedUnit,
            documentationStatus: mergedDocStatus,
            missingDocumentsNote: mergedMissingNote,
            updatedByName: currentUser.name,
            updatedByRole: currentUser.role,
            activePeriodId,
          }
        );
        if (!reactivated.success || !reactivated.member) {
          return {
            success: false,
            error: reactivated.error || 'Não foi possível concluir o reingresso pela Direção.',
          };
        }
        finalizedMember = reactivated.member;
        isReactivation = true;
      } else {
        const built = buildApprovedMemberFromEnrollment(targetReq, state.members, currentYear, {
          manualNumber: mergedManual,
          category: mergedCategory,
          unitOrTeam: mergedUnit,
          documentationStatus: mergedDocStatus,
          missingDocumentsNote: mergedMissingNote,
          updatedByName: currentUser.name,
          updatedByRole: currentUser.role,
        });
        if (!built.success || !built.member) {
          return {
            success: false,
            error: built.error || 'Não foi possível criar a ficha do membro.',
          };
        }
        finalizedMember = {
          ...built.member,
          ...(activePeriodId ? { enrolledPeriodId: activePeriodId } : {}),
        };
      }

      const finalReason =
        (options?.reason || '').trim() ||
        'Inscrição validada definitivamente pelo Diretor após apreciação da recusa do comprovativo pela Tesouraria.';

      const updatedRequest: MemberEnrollmentRequest = {
        ...targetReq,
        manualNumber: finalizedMember.manualNumber,
        category: finalizedMember.category,
        unitOrTeam: finalizedMember.unitOrTeam,
        status: 'aprovado',
        createdMemberId: finalizedMember.id,
        reviewedByUserId: currentUser.id,
        reviewedByName: currentUser.name,
        reviewedByRole: currentUser.role as RoleType,
        reviewedAt: now,
        decisionReason: finalReason,
        directorDecision: 'aprovado',
        directorDecisionByUserId: currentUser.id,
        directorDecisionByName: currentUser.name,
        directorDecisionByRole: currentUser.role as RoleType,
        directorDecisionAt: now,
        directorDecisionReason: finalReason,
      };

      const nextMembers = isReactivation
        ? state.members.map((m) => (m.id === finalizedMember!.id ? finalizedMember! : m))
        : [finalizedMember, ...state.members];
      const baseUsers = isReactivation
        ? reactivateLinkedAccountsForMember(state.users, finalizedMember).updatedUsers
        : state.users;
      const syncedUsers = syncMemberChangesToUsers(finalizedMember, baseUsers);
      const relinked = relinkEnrollmentPaymentRecordsOnApproval({
        protocolNumber: targetReq.protocolNumber,
        linkedProofId: targetReq.enrollmentFeeReported?.linkedProofId,
        createdMember: finalizedMember,
        paymentProofs: state.paymentProofs || [],
        receipts: state.receipts || [],
      });

      const auditEntry = createAuditLog(
        currentUser.id,
        currentUser.name,
        currentUser.role,
        'members',
        'DECISAO_DIRETOR_VALIDAR_INSCRICAO',
        `Diretor validou definitivamente a inscrição ${targetReq.protocolNumber} de ${finalizedMember.fullName} (Matrícula: ${finalizedMember.manualNumber}) após comprovativo recusado pela Tesouraria.`,
        finalizedMember.id,
        finalizedMember.fullName,
        finalReason
      );

      const notif: ClubNotification = {
        id: `NOTIF-DIR-APR-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: 'Inscrição Validada Definitivamente pelo Diretor',
        message: `O Diretor validou definitivamente a inscrição de ${finalizedMember.fullName} (${targetReq.protocolNumber}). A ficha oficial foi adicionada aos Membros Registados.`,
        timestamp: now,
        read: false,
        category: 'member',
        targetModule: 'members',
        targetId: finalizedMember.id,
        recipientRoles: ['secretario', 'tesoureiro'],
        priority: 'alta',
      };

      const directorEnrollmentCert = buildEnrollmentCompletionCertificate({
        type: 'inscricao',
        member: finalizedMember,
        existingCertificates: state.enrollmentCertificates || [],
        year: currentYear,
        enrollmentProtocol: targetReq.protocolNumber,
        issuedAt: now,
        validatedBy: {
          id: currentUser.id,
          name: currentUser.name,
          role: currentUser.role,
        },
        notes: finalReason,
      });
      const nextEnrollmentCertificates = upsertEnrollmentCompletionCertificate(
        state.enrollmentCertificates || [],
        directorEnrollmentCert
      );

      const preFinState: ClubDatabaseState = {
        ...state,
        members: nextMembers,
        users: syncedUsers,
        paymentProofs: relinked.paymentProofs,
        receipts: relinked.receipts,
        enrollmentRequests: existingRequests.map((r) => (r.id === requestId ? updatedRequest : r)),
        enrollmentCertificates: nextEnrollmentCertificates,
        notifications: [notif, ...(state.notifications || [])],
        auditLogs: [auditEntry, ...state.auditLogs],
        updatedAt: now,
      };

      const finApplied = isReactivation
        ? applyReentryFinancialResolutionInState(
            preFinState,
            finalizedMember,
            targetReq.reentryFinancialResolution,
            currentUser,
            now,
            targetReq.protocolNumber
          )
        : {
            quotaWaivers: preFinState.quotaWaivers || [],
            quotaAgreements: preFinState.quotaAgreements || [],
            notifications: preFinState.notifications || [],
            auditLogs: preFinState.auditLogs || [],
          };

      const newState: ClubDatabaseState = {
        ...preFinState,
        quotaWaivers: finApplied.quotaWaivers,
        quotaAgreements: finApplied.quotaAgreements,
        notifications: finApplied.notifications,
        auditLogs: finApplied.auditLogs,
      };

      setState(newState);
      saveStateToStorage(newState);
      pushToFirestore(newState);

      return {
        success: true,
        member: finalizedMember,
        request: updatedRequest,
        certificate: directorEnrollmentCert,
      };
    }

    const customNote = (options?.reason || '').trim();
    const baseTreasuryRejectReason = `Comprovativo de pagamento não aprovado pela Tesouraria${
      treasuryDetail ? ` (${treasuryDetail})` : ''
    }.`;
    const finalRejectReason = customNote
      ? `${baseTreasuryRejectReason} ${customNote}`
      : baseTreasuryRejectReason;

    const updatedRequest: MemberEnrollmentRequest = {
      ...targetReq,
      status: 'rejeitado',
      reviewedByUserId: currentUser.id,
      reviewedByName: currentUser.name,
      reviewedByRole: currentUser.role as RoleType,
      reviewedAt: now,
      decisionReason: finalRejectReason,
      directorDecision: 'rejeitado',
      directorDecisionByUserId: currentUser.id,
      directorDecisionByName: currentUser.name,
      directorDecisionByRole: currentUser.role as RoleType,
      directorDecisionAt: now,
      directorDecisionReason: finalRejectReason,
    };

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'DECISAO_DIRETOR_RECUSAR_INSCRICAO',
      `Diretor recusou a inscrição ${targetReq.protocolNumber} de ${targetReq.fullName} pelo motivo: ${finalRejectReason}`,
      targetReq.id,
      targetReq.fullName,
      finalRejectReason
    );

    const notif: ClubNotification = {
      id: `NOTIF-DIR-REJ-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: 'Inscrição Recusada pelo Diretor (Comprovativo Não Aprovado)',
      message: `O Diretor recusou a inscrição de ${targetReq.fullName} (${targetReq.protocolNumber}): ${finalRejectReason}`,
      timestamp: now,
      read: false,
      category: 'member',
      targetModule: 'members',
      targetId: targetReq.id,
      recipientRoles: ['secretario', 'tesoureiro'],
      priority: 'normal',
    };

    const newState: ClubDatabaseState = {
      ...state,
      enrollmentRequests: existingRequests.map((r) => (r.id === requestId ? updatedRequest : r)),
      notifications: [notif, ...(state.notifications || [])],
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true, request: updatedRequest };
  };

  const batchMarkEnrollmentsUnderReview = (
    requestIds: string[]
  ): { success: boolean; processedCount: number; skippedCount: number; error?: string } => {
    if (!hasApproveEnrollmentPermission(currentUser.role, state.settings.permissionsMatrix)) {
      return {
        success: false,
        processedCount: 0,
        skippedCount: requestIds.length,
        error: 'Sem permissão na Grelha de Permissões para colocar inscrições em análise.',
      };
    }

    const idSet = new Set(requestIds);
    const existingRequests = state.enrollmentRequests || [];
    let processedCount = 0;
    let skippedCount = 0;
    const processedProtocols: string[] = [];

    const nextRequests = existingRequests.map((r) => {
      if (!idSet.has(r.id)) return r;
      if (r.status !== 'pendente') {
        skippedCount++;
        return r;
      }
      processedCount++;
      processedProtocols.push(r.protocolNumber);
      return startEnrollmentReview(r, currentUser);
    });

    if (processedCount === 0) {
      return {
        success: false,
        processedCount: 0,
        skippedCount,
        error: 'Nenhuma das solicitações selecionadas está na fase Pendente.',
      };
    }

    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'ANALISE_INSCRICAO_LOTE',
      `${processedCount} solicitação(ões) de inscrição colocadas em análise em lote (${processedProtocols.join(', ')}).`
    );

    const newState: ClubDatabaseState = {
      ...state,
      enrollmentRequests: nextRequests,
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true, processedCount, skippedCount };
  };

  const batchApproveEnrollments = (
    requestIds: string[],
    options?: {
      unitOrTeam?: string;
      reason?: string;
      documentationMode?: 'auto' | 'regularizado' | 'falta_documento';
      missingDocumentsNote?: string;
    }
  ): {
    success: boolean;
    approvedCount: number;
    pendingTreasuryCount?: number;
    pendingDirectorCount?: number;
    certificates?: EnrollmentCompletionCertificate[];
    failedItems: Array<{ protocolNumber: string; fullName: string; reason: string }>;
    error?: string;
  } => {
    if (!hasApproveEnrollmentPermission(currentUser.role, state.settings.permissionsMatrix)) {
      return {
        success: false,
        approvedCount: 0,
        failedItems: [],
        error: 'Sem permissão na Grelha de Permissões (APPROVE_ENROLLMENT) para validar inscrições.',
      };
    }

    if (
      options?.documentationMode === 'falta_documento' &&
      (!options.missingDocumentsNote || options.missingDocumentsNote.trim().length < 3)
    ) {
      return {
        success: false,
        approvedCount: 0,
        failedItems: [],
        error: 'Indique qual documento está em falta para aplicar em lote.',
      };
    }

    const idSet = new Set(requestIds);
    const existingRequests = state.enrollmentRequests || [];
    let accMembers = [...state.members];
    let accUsers = [...state.users];
    let accProofs = [...(state.paymentProofs || [])];
    let accReceipts = [...(state.receipts || [])];
    let accCertificates = [...(state.enrollmentCertificates || [])];
    const currentYear = state.settings.currentYear || getAngolaCurrentYear();
    const activePeriodCfg = state.settings.enrollmentConfig;
    const activePeriodId =
      activePeriodCfg?.isOpen && activePeriodCfg.periodId ? activePeriodCfg.periodId : undefined;
    const isFeeRequired = Boolean(
      activePeriodCfg?.enrollmentFeeEnabled && activePeriodCfg?.enrollmentFeeRequired
    );
    const now = getNowISOString();

    let approvedCount = 0;
    let pendingTreasuryCount = 0;
    let pendingDirectorCount = 0;
    const failedItems: Array<{ protocolNumber: string; fullName: string; reason: string }> = [];
    const newMembersCreated: Member[] = [];
    const batchCertificates: EnrollmentCompletionCertificate[] = [];
    const batchNotifications: ClubNotification[] = [];

    const nextRequests = existingRequests.map((req) => {
      if (!idSet.has(req.id)) return req;
      if (req.status !== 'pendente' && req.status !== 'em_analise') {
        failedItems.push({
          protocolNumber: req.protocolNumber,
          fullName: req.fullName,
          reason: 'Solicitação já finalizada anteriormente.',
        });
        return req;
      }

      const docStatusOverride: MemberDocumentationStatus | undefined =
        options?.documentationMode === 'regularizado'
          ? 'regularizado'
          : options?.documentationMode === 'falta_documento'
          ? 'falta_documento'
          : undefined;

      const built = buildApprovedMemberFromEnrollment(req, accMembers, currentYear, {
        ...(options?.unitOrTeam !== undefined ? { unitOrTeam: options.unitOrTeam } : {}),
        ...(docStatusOverride ? { documentationStatus: docStatusOverride } : {}),
        ...(docStatusOverride === 'falta_documento'
          ? { missingDocumentsNote: options?.missingDocumentsNote }
          : {}),
        updatedByName: currentUser.name,
        updatedByRole: currentUser.role,
      });

      if (!built.success || !built.member) {
        failedItems.push({
          protocolNumber: req.protocolNumber,
          fullName: req.fullName,
          reason: built.error || 'Conflito cadastral ou dados duplicados.',
        });
        return req;
      }

      const linkedProof = findLinkedEnrollmentPaymentProof(req, accProofs);
      const hasUnconfirmedSubmittedProof =
        isFeeRequired &&
        ((linkedProof && linkedProof.status === 'submetido') ||
          (!linkedProof &&
            (req.enrollmentFeePaymentMode === 'pagar_agora' ||
              req.enrollmentFeePaymentMode === 'numerario_presencial')));
      const hasRejectedProof = isFeeRequired && linkedProof?.status === 'rejeitado';

      if (hasUnconfirmedSubmittedProof || hasRejectedProof) {
        if (hasRejectedProof) pendingDirectorCount++;
        else pendingTreasuryCount++;

        return {
          ...req,
          manualNumber: built.member.manualNumber,
          category: built.member.category,
          unitOrTeam: built.member.unitOrTeam,
          status: hasRejectedProof ? ('aguardando_diretor' as const) : ('aguardando_tesouraria' as const),
          underReviewStartedByUserId: req.underReviewStartedByUserId || currentUser.id,
          underReviewStartedByName: req.underReviewStartedByName || currentUser.name,
          underReviewStartedByRole: req.underReviewStartedByRole || (currentUser.role as RoleType),
          underReviewStartedAt: req.underReviewStartedAt || now,
          secretaryApprovedByUserId: currentUser.id,
          secretaryApprovedByName: currentUser.name,
          secretaryApprovedByRole: currentUser.role as RoleType,
          secretaryApprovedAt: now,
          secretaryApprovalData: {
            manualNumber: built.member.manualNumber,
            category: built.member.category,
            unitOrTeam: built.member.unitOrTeam,
            reason: options?.reason?.trim() || 'Aprovada pela Secretaria em lote',
            documentationStatus:
              docStatusOverride ?? built.member.documentationStatus,
            missingDocumentsNote:
              options?.missingDocumentsNote?.trim() || built.member.missingDocumentsNote,
          },
          treasuryValidationStatus: hasRejectedProof ? ('recusado' as const) : ('pendente' as const),
          ...(hasRejectedProof && linkedProof
            ? {
                treasuryValidatedAt: linkedProof.verifiedAt || now,
                treasuryValidatedByUserId: linkedProof.verifiedByTreasurerId,
                treasuryRejectionReason:
                  linkedProof.rejectionReason || 'Comprovativo recusado pela Tesouraria.',
              }
            : {}),
        };
      }

      const createdMember: Member = {
        ...built.member,
        ...(activePeriodId ? { enrolledPeriodId: activePeriodId } : {}),
      };

      accMembers = [createdMember, ...accMembers];
      newMembersCreated.push(createdMember);
      accUsers = syncMemberChangesToUsers(createdMember, accUsers);

      const relinked = relinkEnrollmentPaymentRecordsOnApproval({
        protocolNumber: req.protocolNumber,
        linkedProofId: req.enrollmentFeeReported?.linkedProofId,
        createdMember,
        paymentProofs: accProofs,
        receipts: accReceipts,
      });
      accProofs = relinked.paymentProofs;
      accReceipts = relinked.receipts;

      const batchLinkedConfirmedProof =
        linkedProof && linkedProof.status === 'confirmado' ? linkedProof : undefined;
      const batchReceiptNums = batchLinkedConfirmedProof
        ? accReceipts
            .filter(
              (r) =>
                !r.isCancelled &&
                (r.id === batchLinkedConfirmedProof.linkedReceiptId ||
                  r.id === batchLinkedConfirmedProof.linkedQuotaReceiptId ||
                  r.receiptNumber === batchLinkedConfirmedProof.linkedReceiptId)
            )
            .map((r) => r.receiptNumber)
        : [];
      const batchCert = buildEnrollmentCompletionCertificate({
        type: 'inscricao',
        member: createdMember,
        existingCertificates: accCertificates,
        year: currentYear,
        enrollmentProtocol: req.protocolNumber,
        feeReceiptNumbers: batchReceiptNums,
        feePaidAmountInCents: batchLinkedConfirmedProof?.amountInCents,
        issuedAt: now,
        validatedBy: {
          id: currentUser.id,
          name: currentUser.name,
          role: currentUser.role,
        },
        notes: options?.reason?.trim() || 'Inscrição validada em lote pela Secretaria.',
      });
      accCertificates = upsertEnrollmentCompletionCertificate(accCertificates, batchCert);
      batchCertificates.push(batchCert);

      approvedCount++;
      return markEnrollmentReviewed(req, 'aprovado', currentUser, {
        reason: options?.reason?.trim() || 'Inscrição validada em lote pela Secretaria',
        createdMemberId: createdMember.id,
        manualNumber: createdMember.manualNumber,
        category: createdMember.category,
        unitOrTeam: createdMember.unitOrTeam,
      });
    });

    if (approvedCount === 0 && pendingTreasuryCount === 0 && pendingDirectorCount === 0) {
      return {
        success: false,
        approvedCount: 0,
        pendingTreasuryCount: 0,
        pendingDirectorCount: 0,
        failedItems,
        error:
          failedItems[0]?.reason ||
          'Nenhuma das solicitações selecionadas pôde ser validada.',
      };
    }

    if (pendingTreasuryCount > 0) {
      batchNotifications.push({
        id: `NOTIF-BATCH-TRS-${Date.now()}`,
        title: `${pendingTreasuryCount} Inscrição(ões) Aguardam Tesouraria`,
        message: `A Secretaria aprovou ${pendingTreasuryCount} inscrição(ões) em lote que aguardam validação do comprovativo da taxa obrigatória pela Tesouraria.`,
        timestamp: now,
        read: false,
        category: 'financial',
        targetModule: 'treasury',
        recipientRoles: ['tesoureiro', 'vice_tesoureiro'],
        isConfidential: true,
        priority: 'alta',
      });
    }
    if (pendingDirectorCount > 0) {
      batchNotifications.push({
        id: `NOTIF-BATCH-DIR-${Date.now()}`,
        title: `${pendingDirectorCount} Inscrição(ões) Aguardam Decisão do Diretor`,
        message: `${pendingDirectorCount} inscrição(ões) aprovadas pela Secretaria possuem comprovativo recusado pela Tesouraria e aguardam decisão do Diretor.`,
        timestamp: now,
        read: false,
        category: 'member',
        targetModule: 'members',
        recipientRoles: ['diretor'],
        priority: 'urgente',
      });
    }

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'VALIDACAO_INSCRICAO_LOTE',
      `Lote processado pela Secretaria: ${approvedCount} validada(s)${
        pendingTreasuryCount > 0 ? `, ${pendingTreasuryCount} a aguardar Tesouraria` : ''
      }${pendingDirectorCount > 0 ? `, ${pendingDirectorCount} a aguardar Diretor` : ''}.`,
      undefined,
      undefined,
      options?.reason
    );

    const newState: ClubDatabaseState = {
      ...state,
      members: accMembers,
      users: accUsers,
      paymentProofs: accProofs,
      receipts: accReceipts,
      enrollmentRequests: nextRequests,
      enrollmentCertificates: accCertificates,
      notifications: [...batchNotifications, ...(state.notifications || [])],
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return {
      success: true,
      approvedCount,
      pendingTreasuryCount,
      pendingDirectorCount,
      certificates: batchCertificates,
      failedItems,
    };
  };

  const batchRequestEnrollmentDocuments = (
    requestIds: string[],
    params: {
      requestedDocuments: EnrollmentRequestedDocItem[];
      mode: EnrollmentDocumentRequestMode;
      note?: string;
    }
  ): { success: boolean; processedCount: number; skippedCount: number; error?: string } => {
    if (!hasApproveEnrollmentPermission(currentUser.role, state.settings.permissionsMatrix)) {
      return {
        success: false,
        processedCount: 0,
        skippedCount: requestIds.length,
        error: 'Sem permissão na Grelha de Permissões para solicitar documentos.',
      };
    }

    const idSet = new Set(requestIds);
    const existingRequests = state.enrollmentRequests || [];
    let processedCount = 0;
    let skippedCount = 0;
    let lastError: string | undefined;

    const nextRequests = existingRequests.map((req) => {
      if (!idSet.has(req.id)) return req;
      const applied = applyEnrollmentDocumentRequest(req, params, currentUser);
      if (!applied.success || !applied.request) {
        skippedCount++;
        lastError = applied.error;
        return req;
      }
      processedCount++;
      return applied.request;
    });

    if (processedCount === 0) {
      return {
        success: false,
        processedCount: 0,
        skippedCount,
        error: lastError || 'Nenhuma solicitação elegível para pedido de documentos.',
      };
    }

    const now = getNowISOString();
    const docsSummary = formatRequestedDocumentsSummary(params.requestedDocuments);
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'SOLICITAR_DOCUMENTOS_LOTE',
      `Entrega de documentos solicitada em lote para ${processedCount} inscrição(ões): ${docsSummary}.`,
      undefined,
      undefined,
      params.note
    );

    const newState: ClubDatabaseState = {
      ...state,
      enrollmentRequests: nextRequests,
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true, processedCount, skippedCount };
  };

  const batchRejectEnrollments = (
    requestIds: string[],
    reason: string
  ): { success: boolean; rejectedCount: number; skippedCount: number; error?: string } => {
    if (!hasApproveEnrollmentPermission(currentUser.role, state.settings.permissionsMatrix)) {
      return {
        success: false,
        rejectedCount: 0,
        skippedCount: requestIds.length,
        error: 'Sem permissão na Grelha de Permissões (APPROVE_ENROLLMENT) para recusar inscrições.',
      };
    }

    const cleanReason = (reason || '').trim();
    if (cleanReason.length < 3) {
      return {
        success: false,
        rejectedCount: 0,
        skippedCount: requestIds.length,
        error: 'Indique uma justificação (mínimo 3 caracteres) para recusar as inscrições.',
      };
    }

    const idSet = new Set(requestIds);
    const existingRequests = state.enrollmentRequests || [];
    let rejectedCount = 0;
    let skippedCount = 0;

    const nextRequests = existingRequests.map((req) => {
      if (!idSet.has(req.id)) return req;
      if (req.status !== 'pendente' && req.status !== 'em_analise') {
        skippedCount++;
        return req;
      }
      rejectedCount++;
      return markEnrollmentReviewed(req, 'rejeitado', currentUser, { reason: cleanReason });
    });

    if (rejectedCount === 0) {
      return {
        success: false,
        rejectedCount: 0,
        skippedCount,
        error: 'Nenhuma das solicitações selecionadas está pendente ou em análise.',
      };
    }

    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'REJEICAO_INSCRICAO_LOTE',
      `${rejectedCount} solicitação(ões) de inscrição recusada(s) em lote pela Secretaria.`,
      undefined,
      undefined,
      cleanReason
    );

    const newState: ClubDatabaseState = {
      ...state,
      enrollmentRequests: nextRequests,
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true, rejectedCount, skippedCount };
  };

  const reopenEnrollments = (schedule: {
    openDate?: string;
    openTime?: string;
    closeDate?: string;
    closeTime?: string;
    enableEnrollments?: boolean;
    enableReconfirmation?: boolean;
    enrollmentFeeEnabled?: boolean;
    enrollmentFeeRequired?: boolean;
    enrollmentFeeDefinitionId?: string;
    enrollmentFeeTitle?: string;
    enrollmentFeeAmountInCents?: number;
    enrollmentFeeAccountId?: string;
    enrollmentFeeAccountName?: string;
    enrollmentFeeAccountNumber?: string;
    enrollmentFeeInstructions?: string;
    allowRejectedResubmissionAfterClose?: boolean;
    requireQuotaRegularizationOnReconfirmation?: boolean;
  }): { success: boolean; config?: EnrollmentScheduleConfig; error?: string } => {
    const canManageEnrollments = hasManageEnrollmentPeriodPermission(
      currentUser.role,
      state.settings.permissionsMatrix
    );
    const canManageReconfirmation = hasManageReconfirmationPeriodPermission(
      currentUser.role,
      state.settings.permissionsMatrix
    );

    const enableReconfirmation = Boolean(schedule.enableReconfirmation);
    const enableEnrollments =
      schedule.enableEnrollments !== undefined
        ? Boolean(schedule.enableEnrollments)
        : enableReconfirmation && !canManageEnrollments
        ? false
        : true;

    if (!enableEnrollments && !enableReconfirmation) {
      return {
        success: false,
        error: 'Selecione pelo menos uma opção para abrir: Inscrições e/ou Reconfirmação de Dados.',
      };
    }

    if (enableEnrollments && !canManageEnrollments) {
      return {
        success: false,
        error: 'Sem permissão na Grelha de Permissões (Abrir / Encerrar Inscrições) para abrir inscrições.',
      };
    }

    if (enableReconfirmation && !canManageReconfirmation) {
      return {
        success: false,
        error: 'Sem permissão na Grelha de Permissões (Abrir / Encerrar Reconfirmações) para abrir reconfirmações de dados.',
      };
    }

    const validation = validateEnrollmentScheduleInput(schedule);
    if (!validation.valid || !validation.normalized) {
      return {
        success: false,
        error: validation.error || 'Datas ou horários de inscrição/reconfirmação inválidos.',
      };
    }

    const now = getNowISOString();
    const existingCfg = state.settings.enrollmentConfig;
    const periodId =
      existingCfg?.isOpen && existingCfg.periodId && existingCfg.finalizedPeriodId !== existingCfg.periodId
        ? existingCfg.periodId
        : `PER-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const resolvedFeeEnabled =
      schedule.enrollmentFeeEnabled !== undefined
        ? Boolean(schedule.enrollmentFeeEnabled)
        : existingCfg?.enrollmentFeeEnabled;
    const resolvedFeeAmount =
      schedule.enrollmentFeeAmountInCents !== undefined
        ? Math.max(0, Math.round(schedule.enrollmentFeeAmountInCents))
        : existingCfg?.enrollmentFeeAmountInCents;

    if (resolvedFeeEnabled && (!resolvedFeeAmount || resolvedFeeAmount <= 0)) {
      return {
        success: false,
        error: 'Defina um valor válido (superior a 0 Kz) para a Taxa de Inscrição Integrada.',
      };
    }

    const resolvedFeeDefId =
      schedule.enrollmentFeeDefinitionId !== undefined
        ? schedule.enrollmentFeeDefinitionId || undefined
        : existingCfg?.enrollmentFeeDefinitionId;
    const feeLinkedTarget = resolvedFeeEnabled
      ? resolveFeeTargetAccountDetail({
          feeDefinitionId: resolvedFeeDefId,
          fees: state.fees,
          accounts: state.accounts,
          settings: state.settings,
          fallbackAccountId:
            schedule.enrollmentFeeAccountId !== undefined
              ? schedule.enrollmentFeeAccountId || undefined
              : existingCfg?.enrollmentFeeAccountId,
        })
      : undefined;

    const resolvedFeeAccountId =
      (schedule.enrollmentFeeAccountId !== undefined
        ? schedule.enrollmentFeeAccountId || undefined
        : existingCfg?.enrollmentFeeAccountId) || feeLinkedTarget?.account?.id;
    const matchedFeeAccount = resolvedFeeAccountId
      ? state.accounts.find((a) => a.id === resolvedFeeAccountId)
      : feeLinkedTarget?.account;

    const nextConfig: EnrollmentScheduleConfig = {
      isOpen: true,
      periodId,
      enableEnrollments,
      enableReconfirmation,
      openedAt:
        existingCfg?.isOpen && existingCfg.periodId === periodId && existingCfg.openedAt
          ? existingCfg.openedAt
          : now,
      openDate: validation.normalized.openDate,
      openTime: validation.normalized.openTime,
      closeDate: validation.normalized.closeDate,
      closeTime: validation.normalized.closeTime,
      enrollmentFeeEnabled: resolvedFeeEnabled,
      enrollmentFeeRequired:
        schedule.enrollmentFeeRequired !== undefined
          ? Boolean(schedule.enrollmentFeeRequired)
          : existingCfg?.enrollmentFeeRequired,
      enrollmentFeeDefinitionId: resolvedFeeDefId,
      enrollmentFeeTitle:
        schedule.enrollmentFeeTitle !== undefined
          ? schedule.enrollmentFeeTitle.trim() || 'Taxa de Inscrição'
          : existingCfg?.enrollmentFeeTitle,
      enrollmentFeeAmountInCents: resolvedFeeAmount,
      enrollmentFeeAccountId: resolvedFeeAccountId,
      enrollmentFeeAccountName:
        (schedule.enrollmentFeeAccountName !== undefined
          ? schedule.enrollmentFeeAccountName.trim() || undefined
          : existingCfg?.enrollmentFeeAccountName) || matchedFeeAccount?.name,
      enrollmentFeeAccountNumber:
        (schedule.enrollmentFeeAccountNumber !== undefined
          ? schedule.enrollmentFeeAccountNumber.trim() || undefined
          : existingCfg?.enrollmentFeeAccountNumber) || matchedFeeAccount?.accountNumber,
      enrollmentFeeInstructions:
        schedule.enrollmentFeeInstructions !== undefined
          ? schedule.enrollmentFeeInstructions.trim() || undefined
          : existingCfg?.enrollmentFeeInstructions,
      allowRejectedResubmissionAfterClose:
        schedule.allowRejectedResubmissionAfterClose !== undefined
          ? Boolean(schedule.allowRejectedResubmissionAfterClose)
          : existingCfg?.allowRejectedResubmissionAfterClose ?? true,
      requireQuotaRegularizationOnReconfirmation:
        schedule.requireQuotaRegularizationOnReconfirmation !== undefined
          ? Boolean(schedule.requireQuotaRegularizationOnReconfirmation)
          : existingCfg?.requireQuotaRegularizationOnReconfirmation ?? false,
      updatedAt: now,
      updatedByUserId: currentUser.id,
      updatedByName: currentUser.name,
      updatedByRole: currentUser.role,
    };

    const openDesc = nextConfig.openDate
      ? `Abertura: ${formatScheduleDateTimeLabel(nextConfig.openDate, nextConfig.openTime, '00:00')}`
      : 'Abertura imediata';
    const closeDesc = nextConfig.closeDate
      ? `Encerramento: ${formatScheduleDateTimeLabel(nextConfig.closeDate, nextConfig.closeTime, '23:59')}`
      : 'Sem data de encerramento agendada';

    const modeDesc =
      enableEnrollments && enableReconfirmation
        ? 'Inscrições e Reconfirmação de Dados Ativas'
        : enableReconfirmation
        ? 'Apenas Reconfirmação de Dados Ativa (Inscrições Encerradas)'
        : 'Apenas Novas Inscrições Ativas';

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      enableReconfirmation && !enableEnrollments ? 'ABERTURA_RECONFIRMACAO' : 'REABERTURA_INSCRICOES',
      `${enableReconfirmation && !enableEnrollments ? 'Período de reconfirmação de dados aberto separadamente' : 'Período de inscrições/reconfirmação aberto'} (${openDesc} · ${closeDesc} · ${modeDesc}).`,
      periodId,
      enableReconfirmation && !enableEnrollments ? 'Período de Reconfirmação' : 'Período de Inscrições'
    );

    const updatedUsers = enableReconfirmation
      ? state.users.map((u) => {
          if (!u) return u;
          if (isInstitutionalAccountRecord(u) || u.role === 'diretor' || u.role === 'secretario') {
            return u;
          }
          return { ...u, active: false };
        })
      : state.users;

    const nextState: ClubDatabaseState = {
      ...state,
      users: updatedUsers,
      settings: {
        ...state.settings,
        enrollmentConfig: nextConfig,
      },
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);

    return { success: true, config: nextConfig };
  };

  const closeEnrollmentsImmediately = (
    scope: 'all' | 'enrollments' | 'reconfirmation' = 'all'
  ): {
    success: boolean;
    config?: EnrollmentScheduleConfig;
    summary?: EnrollmentScheduleConfig['finalizationSummary'];
    error?: string;
  } => {
    const canManageEnrollments = hasManageEnrollmentPeriodPermission(
      currentUser.role,
      state.settings.permissionsMatrix
    );
    const canManageReconfirmation = hasManageReconfirmationPeriodPermission(
      currentUser.role,
      state.settings.permissionsMatrix
    );

    const existingCfg = state.settings.enrollmentConfig;
    const wasEnrollmentsEnabled = existingCfg ? existingCfg.enableEnrollments !== false : true;
    const wasReconfirmationEnabled = Boolean(existingCfg?.enableReconfirmation);

    if (scope === 'enrollments') {
      if (!canManageEnrollments) {
        return {
          success: false,
          error: 'Sem permissão na Grelha de Permissões (Abrir / Encerrar Inscrições) para encerrar inscrições.',
        };
      }
    } else if (scope === 'reconfirmation') {
      if (!canManageReconfirmation) {
        return {
          success: false,
          error: 'Sem permissão na Grelha de Permissões (Abrir / Encerrar Reconfirmações) para encerrar reconfirmações.',
        };
      }
    } else {
      const canCloseAll =
        (!wasEnrollmentsEnabled || canManageEnrollments) &&
        (!wasReconfirmationEnabled || canManageReconfirmation) &&
        (canManageEnrollments || canManageReconfirmation);
      if (!canCloseAll) {
        return {
          success: false,
          error: 'Sem permissão na Grelha de Permissões para encerrar este período.',
        };
      }
    }

    const now = getNowISOString();

    // Encerramento parcial: fechar apenas as Inscrições mantendo a Reconfirmação aberta
    if (scope === 'enrollments' && wasReconfirmationEnabled && existingCfg?.isOpen) {
      const partialConfig: EnrollmentScheduleConfig = {
        ...existingCfg,
        isOpen: true,
        enableEnrollments: false,
        updatedAt: now,
        updatedByUserId: currentUser.id,
        updatedByName: currentUser.name,
        updatedByRole: currentUser.role,
      };
      const auditEntry = createAuditLog(
        currentUser.id,
        currentUser.name,
        currentUser.role,
        'members',
        'ENCERRAMENTO_INSCRICOES',
        'Inscrições para novos membros encerradas imediatamente (Reconfirmação de Dados mantida aberta).',
        partialConfig.periodId || 'ENROLLMENT_PERIOD',
        'Período de Inscrições'
      );
      const nextState: ClubDatabaseState = {
        ...state,
        settings: {
          ...state.settings,
          enrollmentConfig: partialConfig,
        },
        auditLogs: [auditEntry, ...state.auditLogs],
        updatedAt: now,
      };
      setState(nextState);
      saveStateToStorage(nextState);
      pushToFirestore(nextState);
      return { success: true, config: partialConfig };
    }

    // Encerramento da Reconfirmação (parcial se Inscrições ficarem abertas, ou total)
    if (scope === 'reconfirmation' && wasEnrollmentsEnabled && existingCfg?.isOpen) {
      const tempClosedForFinalize: EnrollmentScheduleConfig = {
        ...existingCfg,
        isOpen: false,
        closedImmediatelyAt: now,
        updatedAt: now,
        updatedByUserId: currentUser.id,
        updatedByName: currentUser.name,
        updatedByRole: currentUser.role,
      };
      const finalizedResult = finalizeEndedEnrollmentPeriod({
        members: state.members,
        enrollmentRequests: state.enrollmentRequests || [],
        config: tempClosedForFinalize,
        now: new Date(now),
      });
      const finalMembers = finalizedResult.hasChanges ? finalizedResult.members : state.members;
      const finalUsers = finalizedResult.hasChanges
        ? reconcileUsersAndMembers(state.users, finalMembers).users
        : state.users;
      const keepEnrollmentsOpenConfig: EnrollmentScheduleConfig = {
        ...(finalizedResult.config || tempClosedForFinalize),
        isOpen: true,
        enableEnrollments: true,
        enableReconfirmation: false,
        updatedAt: now,
        updatedByUserId: currentUser.id,
        updatedByName: currentUser.name,
        updatedByRole: currentUser.role,
      };
      const summaryDesc = finalizedResult.hasChanges && finalizedResult.summary
        ? ` Estado automático atualizado: ${finalizedResult.summary.keptActiveCount + finalizedResult.summary.activatedCount} membro(s) ativo(s) e ${finalizedResult.summary.archivedCount} membro(s) arquivado(s) por falta de reconfirmação (contas desativadas).`
        : '';
      const auditEntry = createAuditLog(
        currentUser.id,
        currentUser.name,
        currentUser.role,
        'members',
        'ENCERRAMENTO_RECONFIRMACAO',
        `Reconfirmação de dados encerrada imediatamente (Inscrições de novos membros mantidas abertas).${summaryDesc}`,
        keepEnrollmentsOpenConfig.periodId || 'RECONFIRMATION_PERIOD',
        'Período de Reconfirmação'
      );
      const nextState: ClubDatabaseState = {
        ...state,
        members: finalMembers,
        users: finalUsers,
        settings: {
          ...state.settings,
          enrollmentConfig: keepEnrollmentsOpenConfig,
        },
        auditLogs: [auditEntry, ...state.auditLogs],
        updatedAt: now,
      };
      setState(nextState);
      saveStateToStorage(nextState);
      pushToFirestore(nextState);
      return { success: true, config: keepEnrollmentsOpenConfig, summary: finalizedResult.summary };
    }

    const closedBaseConfig: EnrollmentScheduleConfig = {
      ...(existingCfg || {}),
      isOpen: false,
      closedImmediatelyAt: now,
      updatedAt: now,
      updatedByUserId: currentUser.id,
      updatedByName: currentUser.name,
      updatedByRole: currentUser.role,
    };

    const finalizedResult = finalizeEndedEnrollmentPeriod({
      members: state.members,
      enrollmentRequests: state.enrollmentRequests || [],
      config: closedBaseConfig,
      now: new Date(now),
    });

    const finalConfig = finalizedResult.hasChanges && finalizedResult.config
      ? finalizedResult.config
      : closedBaseConfig;
    const finalMembers = finalizedResult.hasChanges ? finalizedResult.members : state.members;
    const finalUsers = finalizedResult.hasChanges
      ? reconcileUsersAndMembers(state.users, finalMembers).users
      : state.users;
    const summaryDesc = finalizedResult.hasChanges && finalizedResult.summary
      ? ` Estado automático atualizado: ${finalizedResult.summary.keptActiveCount + finalizedResult.summary.activatedCount} membro(s) ativo(s) e ${finalizedResult.summary.archivedCount} membro(s) arquivado(s) por falta de reconfirmação (contas desativadas).`
      : '';

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      wasReconfirmationEnabled && !wasEnrollmentsEnabled ? 'ENCERRAMENTO_RECONFIRMACAO' : 'ENCERRAMENTO_INSCRICOES',
      `${wasReconfirmationEnabled && !wasEnrollmentsEnabled ? 'Período de reconfirmação de dados encerrado imediatamente.' : 'Período de inscrições no clube encerrado imediatamente.'}${summaryDesc}`,
      finalConfig.periodId || 'ENROLLMENT_PERIOD',
      wasReconfirmationEnabled && !wasEnrollmentsEnabled ? 'Período de Reconfirmação' : 'Período de Inscrições'
    );

    const nextState: ClubDatabaseState = {
      ...state,
      members: finalMembers,
      users: finalUsers,
      settings: {
        ...state.settings,
        enrollmentConfig: finalConfig,
      },
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);

    return { success: true, config: finalConfig, summary: finalizedResult.summary };
  };

  const finalizeEnrollmentPeriodIfEnded = (): {
    finalized: boolean;
    summary?: EnrollmentScheduleConfig['finalizationSummary'];
  } => {
    const result = finalizeEndedEnrollmentPeriod({
      members: state.members,
      enrollmentRequests: state.enrollmentRequests || [],
      config: state.settings.enrollmentConfig,
    });
    if (!result.hasChanges || !result.config) {
      return { finalized: false };
    }

    const reconciled = reconcileUsersAndMembers(state.users, result.members);

    const now = getNowISOString();
    const totalActive = (result.summary?.keptActiveCount || 0) + (result.summary?.activatedCount || 0);
    const totalArchived = result.summary?.archivedCount || 0;
    const auditEntry = createAuditLog(
      'SISTEMA-PERIODO',
      'Sistema Automático',
      'diretor',
      'members',
      'FINALIZACAO_AUTOMATICA_PERIODO_INSCRICAO',
      `Fim do período de inscrições e reconfirmação: ${totalActive} membro(s) ativo(s) e ${totalArchived} membro(s) arquivado(s) por falta de reconfirmação (contas desativadas).`,
      result.config.periodId || 'ENROLLMENT_PERIOD',
      'Período de Inscrições e Reconfirmação'
    );

    const nextState: ClubDatabaseState = {
      ...state,
      members: reconciled.members,
      users: reconciled.users,
      settings: {
        ...state.settings,
        enrollmentConfig: result.config,
      },
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);

    return { finalized: true, summary: result.summary };
  };

  const exportEnrollmentReconfirmationList = (
    listType: EnrollmentReconfirmationExportType
  ): EnrollmentReconfirmationPdfResult => {
    const res = buildEnrollmentAndReconfirmationPdf({
      listType,
      actorRole: currentUser.role,
      actorName: currentUser.name,
      clubName: state.settings.clubName,
      permissionsMatrix: state.settings.permissionsMatrix,
      enrollmentRequests: state.enrollmentRequests || [],
      members: state.members || [],
      enrollmentConfig: state.settings.enrollmentConfig,
      users: state.users || [],
      currentYear: state.settings.currentYear,
    });

    if (res.success) {
      logAction(
        'members',
        'EXPORTACAO_PDF_LISTA_INSCRICAO_RECONFIRMACAO',
        `${res.listLabel || listType} exportada em PDF (${res.rowsCount ?? 0} registo(s)).`
      );
    }
    return res;
  };

  const submitMemberReconfirmation = async (
    memberId: string,
    data: MemberReconfirmationInput
  ): Promise<{
    success: boolean;
    member?: Member;
    pendingReview?: boolean;
    reviewRequest?: MemberReconfirmationReviewRequest;
    feePendingTreasury?: boolean;
    feePaymentMode?: 'pagar_agora' | 'numerario_presencial' | 'pagar_depois';
    certificate?: EnrollmentCompletionCertificate;
    error?: string;
  }> => {
    let baseState = state;

    if (db && (db as any).app) {
      try {
        let snap: any = null;
        try {
          snap = await getDocFromServer(doc(db, 'club_data', 'main_state'));
        } catch {
          snap = await getDoc(doc(db, 'club_data', 'main_state')).catch(() => null);
        }
        if (snap && snap.exists()) {
          const cloudData = snap.data() as ClubDatabaseState;
          if (cloudData) {
            baseState = normalizeCloudState(cloudData, state);
          }
        }
      } catch {
        // Continua com baseState local caso esteja offline
      }
    }

    const availability = evaluateEnrollmentAvailability(baseState.settings.enrollmentConfig);
    if (!availability.isReconfirmationOpen) {
      return {
        success: false,
        error: 'O período de reconfirmação de dados dos membros não está aberto neste momento.',
      };
    }

    const targetMember = (baseState.members || []).find((m) => m.id === memberId);
    if (!targetMember) {
      return { success: false, error: 'Ficha de membro não encontrada para reconfirmação.' };
    }

    const enrollmentCfg = baseState.settings.enrollmentConfig;
    const activePeriodId = enrollmentCfg?.periodId;
    const reconfirmationLock = evaluateMemberReconfirmationPeriodLock({
      member: targetMember,
      enrollmentConfig: enrollmentCfg,
      reconfirmationRequests: baseState.reconfirmationRequests,
    });
    if (reconfirmationLock.isLocked) {
      return {
        success: false,
        error:
          reconfirmationLock.message ||
          'Já realizou a sua reconfirmação neste período. Só é permitida uma reconfirmação por período aberto.',
      };
    }

    const feeValidation = validateReconfirmationFeeInput({
      data,
      member: targetMember,
      enrollmentConfig: enrollmentCfg,
    });
    if (!feeValidation.valid) {
      return {
        success: false,
        error: feeValidation.error || 'Verifique os dados de pagamento da taxa de inscrição na reconfirmação.',
      };
    }

    const now = getNowISOString();
    const generatedFeeProof = !feeValidation.skipFeePayment
      ? buildReconfirmationFeeProofReport({
          member: targetMember,
          periodId: activePeriodId,
          feeInput: data,
          enrollmentConfig: enrollmentCfg,
          accounts: baseState.accounts || [],
          fees: baseState.fees || [],
          settings: baseState.settings,
          nowISO: now,
          resubmittedFromProofId: targetMember.reconfirmationFeeProofId,
        })
      : null;

    const semaphore = evaluateMemberTripartiteSemaphore({
      member: targetMember,
      settings: baseState.settings,
      fees: baseState.fees,
      receipts: baseState.receipts,
      quotaWaivers: baseState.quotaWaivers,
      quotaExemptions: baseState.quotaExemptions,
      quotaAgreements: baseState.quotaAgreements,
      paymentProofs: baseState.paymentProofs,
      reconfirmationRequests: baseState.reconfirmationRequests,
    });

    const isSubmittingCombinedQuotas = Boolean(
      generatedFeeProof?.combinedQuotaSettlement?.includeOverdueQuotas
    );
    if (
      semaphore.requiresTreasuryConditioning &&
      !isSubmittingCombinedQuotas &&
      !semaphore.hasPendingTreasuryProof &&
      !semaphore.proposedAgreement
    ) {
      return {
        success: false,
        error: `Reconfirmação condicionada à Tesouraria: possui ${formatKz(semaphore.balanceDueInCents)} em quotas por regularizar. Inclua as quotas em atraso no pagamento conjunto, proponha um Acordo Parcelado no Portal ou regularize na Tesouraria.`,
      };
    }

    const isConditionedPendingTreasury = Boolean(
      semaphore.requiresTreasuryConditioning &&
        (isSubmittingCombinedQuotas || semaphore.hasPendingTreasuryProof || semaphore.proposedAgreement)
    );
    const treasuryConditionStatus: Member['reconfirmationTreasuryConditionStatus'] =
      targetMember.reconfirmationTreasuryConditionStatus === 'dispensado_diretor'
        ? 'dispensado_diretor'
        : isConditionedPendingTreasury
        ? 'aguardando_tesouraria'
        : 'regular';
    const treasuryConditionNote = isConditionedPendingTreasury
      ? isSubmittingCombinedQuotas
        ? `Liquidação conjunta de quotas (${formatKz(generatedFeeProof?.combinedQuotaSettlement?.quotaAmountInCents || semaphore.balanceDueInCents)}) submetida para conferência.`
        : semaphore.proposedAgreement
        ? `Proposta de acordo parcelado (${semaphore.proposedAgreement.id}) aguarda aprovação da Tesouraria.`
        : 'Comprovativo pendente de conferência na Tesouraria.'
      : undefined;

    const isFeeMandatory = Boolean(enrollmentCfg?.enrollmentFeeEnabled && enrollmentCfg?.enrollmentFeeRequired);
    const hasBaseReconfFeeInProof = Boolean(
      generatedFeeProof &&
        (generatedFeeProof.combinedQuotaSettlement
          ? generatedFeeProof.combinedQuotaSettlement.baseFeeAmountInCents > 0
          : enrollmentCfg?.enrollmentFeeEnabled)
    );
    const feePendingTreasury = Boolean(generatedFeeProof) || isConditionedPendingTreasury;
    const deferActivationForMandatoryFee =
      Boolean(isFeeMandatory && hasBaseReconfFeeInProof) || isConditionedPendingTreasury;

    const buildUpdatedMemberWithFeeMeta = (baseMember: Member): Member => {
      let next = baseMember;
      if (!feeValidation.skipFeePayment) {
        if (generatedFeeProof && hasBaseReconfFeeInProof) {
          next = {
            ...next,
            reconfirmationFeePeriodId: activePeriodId || next.reconfirmationFeePeriodId,
            reconfirmationFeeStatus: 'pendente_tesouraria',
            reconfirmationFeePaymentMode: feeValidation.resolvedMode,
            reconfirmationFeeProofId: generatedFeeProof.id,
            reconfirmationFeeAmountInCents: generatedFeeProof.amountInCents,
            reconfirmationFeeRejectionReason: undefined,
            reconfirmationFeeDirectorDecision: undefined,
            reconfirmationFeeDirectorDecisionAt: undefined,
            reconfirmationFeeDirectorDecisionByUserId: undefined,
            reconfirmationFeeDirectorDecisionByName: undefined,
            reconfirmationFeeDirectorNote: undefined,
            updatedAt: now,
          };
        } else if (feeValidation.resolvedMode === 'pagar_depois' && enrollmentCfg?.enrollmentFeeEnabled) {
          next = {
            ...next,
            reconfirmationFeePeriodId: activePeriodId || next.reconfirmationFeePeriodId,
            reconfirmationFeePaymentMode: 'pagar_depois',
            updatedAt: now,
          };
        }
      }
      if (enrollmentCfg?.requireQuotaRegularizationOnReconfirmation) {
        next = {
          ...next,
          reconfirmationTreasuryConditionStatus: treasuryConditionStatus,
          ...(treasuryConditionNote ? { reconfirmationTreasuryConditionReason: treasuryConditionNote } : {}),
          reconfirmationTreasuryConditionUpdatedAt: now,
          updatedAt: now,
        };
      }
      return next;
    };

    const changedFields = detectReconfirmationDataChanges(targetMember, data);

    // Se o membro alterou qualquer dado ou documento, encaminha para análise da Secretaria
    if (changedFields.length > 0) {
      const existingReviewRequests = baseState.reconfirmationRequests || [];
      const built = buildReconfirmationReviewRequest({
        member: targetMember,
        data,
        existingMembers: baseState.members,
        existingRequests: existingReviewRequests,
        periodId: activePeriodId,
        nowISO: now,
      });

      if (!built.success || !built.reviewRequest) {
        return {
          success: false,
          error: built.error || 'Não foi possível validar os dados submetidos para análise.',
        };
      }

      const reviewReq: MemberReconfirmationReviewRequest = {
        ...built.reviewRequest,
        ...(feeValidation.resolvedMode ? { enrollmentFeePaymentMode: feeValidation.resolvedMode } : {}),
        ...(generatedFeeProof ? { linkedFeeProofId: generatedFeeProof.id } : {}),
        ...(enrollmentCfg?.requireQuotaRegularizationOnReconfirmation
          ? {
              treasuryConditionStatus,
              ...(treasuryConditionNote ? { treasuryConditionNote } : {}),
            }
          : {}),
      };

      const nextReviewRequests = [
        reviewReq,
        ...existingReviewRequests.filter(
          (r) => !(r.memberId === targetMember.id && r.status === 'pendente')
        ),
      ];

      const memberWithFeeMeta = buildUpdatedMemberWithFeeMeta(targetMember);
      const nextMembers =
        memberWithFeeMeta !== targetMember
          ? baseState.members.map((m) => (m.id === targetMember.id ? memberWithFeeMeta : m))
          : baseState.members;

      const nextUsers = deferActivationForMandatoryFee
        ? baseState.users.map((u) =>
            u.linkedMemberId === targetMember.id && !isInstitutionalAccountRecord(u)
              ? { ...u, active: false }
              : u
          )
        : baseState.users;

      const syncedCurrentUser =
        baseState.currentUser &&
        baseState.currentUser.id !== 'USR-GUEST' &&
        baseState.currentUser.id !== 'INST-001'
          ? nextUsers.find(
              (u) => u.id === baseState.currentUser.id || u.linkedMemberId === targetMember.id
            ) || baseState.currentUser
          : baseState.currentUser;

      if (syncedCurrentUser && syncedCurrentUser.id !== 'USR-GUEST' && syncedCurrentUser !== baseState.currentUser) {
        syncStoredSessionUser(syncedCurrentUser);
      }

      const activeMatrix = baseState.settings.permissionsMatrix || ROLE_PERMISSIONS_MATRIX;
      const approverRoles = (Object.keys(ROLE_LABELS) as RoleType[]).filter((r) =>
        hasApproveEnrollmentPermission(r, activeMatrix)
      );
      const recipients = Array.from(
        new Set<RoleType>(['secretario', 'diretor', 'admin_tecnico', ...approverRoles])
      );

      const notificationsToAdd: ClubNotification[] = [
        {
          id: `NOTIF-REC-REV-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: 'Reconfirmação com Alteração de Dados',
          message: `${targetMember.fullName} (${targetMember.manualNumber}) submeteu reconfirmação com ${changedFields.length} alteração(ões) de dados para validação ou rejeição pela Secretaria.`,
          timestamp: now,
          read: false,
          category: 'member',
          targetModule: 'members',
          targetId: reviewReq.id,
          recipientRoles: recipients,
          priority: 'alta',
        },
      ];

      if (generatedFeeProof) {
        const isCombinedProof = Boolean(generatedFeeProof.combinedQuotaSettlement?.includeOverdueQuotas);
        notificationsToAdd.push({
          id: `NOTIF-REC-FEE-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: isCombinedProof
            ? feeValidation.resolvedMode === 'numerario_presencial'
              ? 'Liquidação Conjunta (Taxa + Quotas) em Numerário'
              : 'Liquidação Conjunta (Taxa + Quotas) na Reconfirmação'
            : feeValidation.resolvedMode === 'numerario_presencial'
            ? 'Taxa de Reconfirmação Declarada em Numerário'
            : 'Comprovativo de Taxa na Reconfirmação',
          message:
            feeValidation.resolvedMode === 'numerario_presencial'
              ? `${targetMember.fullName} (${targetMember.manualNumber}) declarou entrega presencial em numerário (${formatKz(generatedFeeProof.amountInCents)}${isCombinedProof ? ' · Taxa + Quotas em atraso' : ''}) na reconfirmação. Aguarda confirmação de entrega em Comprovativos Reportados.`
              : `${targetMember.fullName} (${targetMember.manualNumber}) enviou ${isCombinedProof ? 'liquidação conjunta (Taxa + Quotas em atraso)' : 'o comprovativo da taxa de reconfirmação'} (${formatKz(generatedFeeProof.amountInCents)}) para validação da Tesouraria.`,
          timestamp: now,
          read: false,
          category: 'financial',
          targetModule: 'treasury',
          targetId: generatedFeeProof.id,
          recipientRoles: ['tesoureiro', 'vice_tesoureiro'],
          priority: isFeeMandatory ? 'alta' : 'normal',
        });
      }

      const auditEntry = createAuditLog(
        currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.id : targetMember.id,
        currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.name : targetMember.fullName,
        currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.role : 'membro',
        'members',
        'RECONFIRMACAO_ALTERACAO_PENDENTE',
        `Reconfirmação de ${targetMember.fullName} (${targetMember.manualNumber}) encaminhada à Secretaria com ${changedFields.length} alteração(ões) de dados${
          generatedFeeProof
            ? ` e pagamento da taxa (${feeValidation.resolvedMode === 'numerario_presencial' ? 'numerário presencial' : 'comprovativo digital'}) enviado à Tesouraria`
            : ''
        }${isConditionedPendingTreasury ? ' (condicionada à Tesouraria)' : ''}.`,
        reviewReq.id,
        targetMember.fullName
      );

      const newState: ClubDatabaseState = {
        ...baseState,
        members: nextMembers,
        users: nextUsers,
        currentUser: syncedCurrentUser,
        paymentProofs: generatedFeeProof
          ? [generatedFeeProof, ...(baseState.paymentProofs || [])]
          : baseState.paymentProofs,
        reconfirmationRequests: nextReviewRequests,
        notifications: [...notificationsToAdd, ...(baseState.notifications || [])],
        auditLogs: [auditEntry, ...(baseState.auditLogs || [])],
        updatedAt: now,
      };

      setState(newState);
      saveStateToStorage(newState);
      const pushRes = await pushToFirestore(newState);
      if (!pushRes.success) {
        return { success: false, error: pushRes.error || 'Erro ao guardar a reconfirmação na nuvem.' };
      }

      return {
        success: true,
        member: memberWithFeeMeta,
        pendingReview: true,
        reviewRequest: reviewReq,
        feePendingTreasury: deferActivationForMandatoryFee || feePendingTreasury,
        feePaymentMode: feeValidation.resolvedMode,
      };
    }

    // Sem alterações nos dados cadastrais: reconfirmação imediata
    const applied = applyMemberReconfirmation({
      member: targetMember,
      existingMembers: baseState.members,
      data,
      periodId: activePeriodId,
      users: baseState.users,
      nowISO: now,
      deferUserActivation: deferActivationForMandatoryFee,
    });

    if (!applied.success || !applied.updatedMember) {
      return { success: false, error: applied.error || 'Não foi possível validar os dados de reconfirmação.' };
    }

    const updatedMember = buildUpdatedMemberWithFeeMeta(applied.updatedMember);
    const nextMembers = baseState.members.map((m) => (m.id === updatedMember.id ? updatedMember : m));
    const nextUsers = applied.updatedUsers || baseState.users;

    const syncedCurrentUser =
      baseState.currentUser && baseState.currentUser.id !== 'USR-GUEST' && baseState.currentUser.id !== 'INST-001'
        ? nextUsers.find(
            (u) => u.id === baseState.currentUser.id || u.linkedMemberId === updatedMember.id
          ) || baseState.currentUser
        : baseState.currentUser;

    if (syncedCurrentUser && syncedCurrentUser.id !== 'USR-GUEST' && syncedCurrentUser !== baseState.currentUser) {
      syncStoredSessionUser(syncedCurrentUser);
    }

    const notificationsToAdd: ClubNotification[] = [
      {
        id: `NOTIF-REC-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: deferActivationForMandatoryFee
          ? 'Reconfirmação Submetida · Aguardando Tesouraria'
          : 'Reconfirmação de Dados Concluída',
        message: deferActivationForMandatoryFee
          ? `${updatedMember.fullName} (${updatedMember.manualNumber}) concluiu a conferência de dados da reconfirmação. O acesso aguarda liberação financeira pela Tesouraria.`
          : `${updatedMember.fullName} (${updatedMember.manualNumber}) reconfirmou a sua permanência sem alterações de dados.`,
        timestamp: now,
        read: false,
        category: 'member',
        targetModule: 'members',
        targetId: updatedMember.id,
        recipientRoles: ['diretor', 'secretario', 'admin_tecnico', ...(isConditionedPendingTreasury ? (['tesoureiro'] as RoleType[]) : [])],
        priority: 'normal',
      },
    ];

    if (generatedFeeProof) {
      const isCombinedProof = Boolean(generatedFeeProof.combinedQuotaSettlement?.includeOverdueQuotas);
      notificationsToAdd.push({
        id: `NOTIF-REC-FEE-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: isCombinedProof
          ? feeValidation.resolvedMode === 'numerario_presencial'
            ? 'Liquidação Conjunta (Taxa + Quotas) em Numerário'
            : 'Liquidação Conjunta (Taxa + Quotas) na Reconfirmação'
          : feeValidation.resolvedMode === 'numerario_presencial'
          ? 'Taxa de Reconfirmação Declarada em Numerário'
          : 'Comprovativo de Taxa na Reconfirmação',
        message:
          feeValidation.resolvedMode === 'numerario_presencial'
            ? `${updatedMember.fullName} (${updatedMember.manualNumber}) declarou entrega presencial em numerário (${formatKz(generatedFeeProof.amountInCents)}${isCombinedProof ? ' · Taxa + Quotas em atraso' : ''}) na reconfirmação. Aguarda confirmação de entrega pelo Tesoureiro.`
            : `${updatedMember.fullName} (${updatedMember.manualNumber}) enviou ${isCombinedProof ? 'liquidação conjunta (Taxa + Quotas em atraso)' : 'o comprovativo da taxa de reconfirmação'} (${formatKz(generatedFeeProof.amountInCents)}) para conferência da Tesouraria.`,
        timestamp: now,
        read: false,
        category: 'financial',
        targetModule: 'treasury',
        targetId: generatedFeeProof.id,
        recipientRoles: ['tesoureiro', 'vice_tesoureiro'],
        priority: isFeeMandatory || isConditionedPendingTreasury ? 'alta' : 'normal',
      });
    }

    const auditEntry = createAuditLog(
      currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.id : updatedMember.id,
      currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.name : updatedMember.fullName,
      currentUser?.id && currentUser.id !== 'USR-GUEST' ? currentUser.role : 'membro',
      'members',
      'RECONFIRMACAO_MEMBRO',
      `Reconfirmação de dados submetida por ${updatedMember.fullName} (Matrícula: ${updatedMember.manualNumber})${
        generatedFeeProof
          ? ` com ${feeValidation.resolvedMode === 'numerario_presencial' ? 'declaração de entrega em numerário' : 'comprovativo de pagamento'} (${generatedFeeProof.id})`
          : ''
      }${isConditionedPendingTreasury ? ' (condicionada à Tesouraria)' : ''}.`,
      updatedMember.id,
      updatedMember.fullName
    );

    const reconfYear = baseState.settings.currentYear || getAngolaCurrentYear();
    const reconfPeriodLabel =
      enrollmentCfg?.openDate && enrollmentCfg?.closeDate
        ? `Ano ${reconfYear} (${formatDateAO(enrollmentCfg.openDate)} a ${formatDateAO(enrollmentCfg.closeDate)})`
        : `Ano Social ${reconfYear}`;

    let nextEnrollmentCertificates = baseState.enrollmentCertificates || [];
    let immediateReconfCert: EnrollmentCompletionCertificate | undefined;
    if (!deferActivationForMandatoryFee) {
      immediateReconfCert = buildEnrollmentCompletionCertificate({
        type: 'reconfirmacao',
        member: updatedMember,
        existingCertificates: nextEnrollmentCertificates,
        year: reconfYear,
        reconfirmationPeriodId: activePeriodId,
        reconfirmationPeriodLabel: reconfPeriodLabel,
        issuedAt: now,
        validatedBy:
          currentUser?.id && currentUser.id !== 'USR-GUEST'
            ? { id: currentUser.id, name: currentUser.name, role: currentUser.role }
            : { name: 'Validação Automática do Sistema', role: 'membro' },
        notes: 'Reconfirmação de dados concluída sem necessidade de análise adicional pela Secretaria.',
      });
      nextEnrollmentCertificates = upsertEnrollmentCompletionCertificate(
        nextEnrollmentCertificates,
        immediateReconfCert
      );
    }

    const newState: ClubDatabaseState = {
      ...baseState,
      members: nextMembers,
      users: nextUsers,
      currentUser: syncedCurrentUser,
      paymentProofs: generatedFeeProof
        ? [generatedFeeProof, ...(baseState.paymentProofs || [])]
        : baseState.paymentProofs,
      enrollmentCertificates: nextEnrollmentCertificates,
      notifications: [...notificationsToAdd, ...(baseState.notifications || [])],
      auditLogs: [auditEntry, ...(baseState.auditLogs || [])],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    const pushRes = await pushToFirestore(newState);
    if (!pushRes.success) {
      return { success: false, error: pushRes.error || 'Erro ao guardar a reconfirmação na nuvem.' };
    }

    return {
      success: true,
      member: updatedMember,
      pendingReview: false,
      feePendingTreasury: deferActivationForMandatoryFee || feePendingTreasury,
      feePaymentMode: feeValidation.resolvedMode,
      certificate: immediateReconfCert,
    };
  };

  const approveMemberReconfirmationRequest = (
    reviewRequestId: string,
    reason?: string
  ): {
    success: boolean;
    member?: Member;
    request?: MemberReconfirmationReviewRequest;
    certificate?: EnrollmentCompletionCertificate;
    error?: string;
  } => {
    const canReview =
      currentUser.role === 'secretario' ||
      currentUser.role === 'admin_tecnico' ||
      hasApproveEnrollmentPermission(currentUser.role, state.settings.permissionsMatrix) ||
      can('members', 'EDIT');
    if (!canReview) {
      return {
        success: false,
        error: 'Sem permissão na Secretaria para validar alterações de reconfirmação.',
      };
    }

    const existingReviews = state.reconfirmationRequests || [];
    const targetReview = existingReviews.find((r) => r.id === reviewRequestId);
    if (!targetReview) {
      return { success: false, error: 'Pedido de análise de reconfirmação não encontrado.' };
    }

    const now = getNowISOString();
    const res = approveReconfirmationReviewRequestService({
      request: targetReview,
      members: state.members,
      users: state.users,
      reviewer: currentUser,
      reason,
      nowISO: now,
      enrollmentConfig: state.settings.enrollmentConfig,
    });

    if (!res.success || !res.updatedRequest || !res.updatedMember) {
      return {
        success: false,
        error: res.error || 'Não foi possível validar as alterações da reconfirmação.',
      };
    }

    const updatedMember = res.updatedMember;
    const updatedReview = res.updatedRequest;
    const nextUsers = res.updatedUsers || state.users;

    const newNotification: ClubNotification = {
      id: `NOTIF-REC-VAL-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: 'Alterações da Reconfirmação Validadas',
      message: isMemberBlockedByReconfirmationFee(updatedMember, state.settings.enrollmentConfig).blocked
        ? `A Secretaria validou as alterações de reconfirmação de ${updatedMember.fullName} (${updatedMember.manualNumber}). O acesso permanece bloqueado até à validação da taxa obrigatória pela Tesouraria.`
        : `A Secretaria validou as alterações de reconfirmação de ${updatedMember.fullName} (${updatedMember.manualNumber}). Dados e matrícula atualizados.`,
      timestamp: now,
      read: false,
      category: 'member',
      targetModule: 'member_portal',
      targetId: updatedMember.id,
      recipientRoles: ['membro', 'secretario', 'diretor', 'admin_tecnico'],
      priority: 'normal',
    };

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'VALIDAR_ALTERACAO_RECONFIRMACAO',
      `Alterações de reconfirmação de ${updatedMember.fullName} (${updatedMember.manualNumber}) validadas pela Secretaria.`,
      updatedReview.id,
      updatedMember.fullName,
      reason
    );

    const isBlockedByFee = isMemberBlockedByReconfirmationFee(
      updatedMember,
      state.settings.enrollmentConfig
    ).blocked;
    let nextEnrollmentCertificates = state.enrollmentCertificates || [];
    let issuedReconfReviewCert: EnrollmentCompletionCertificate | undefined;
    if (!isBlockedByFee) {
      const reconfYear = state.settings.currentYear || getAngolaCurrentYear();
      const enrollmentCfg = state.settings.enrollmentConfig;
      const reconfPeriodLabel =
        enrollmentCfg?.openDate && enrollmentCfg?.closeDate
          ? `Ano ${reconfYear} (${formatDateAO(enrollmentCfg.openDate)} a ${formatDateAO(enrollmentCfg.closeDate)})`
          : `Ano Social ${reconfYear}`;
      const linkedReconfProof = updatedReview.linkedFeeProofId
        ? (state.paymentProofs || []).find((p) => p.id === updatedReview.linkedFeeProofId)
        : undefined;
      const confirmedReconfProof =
        linkedReconfProof && linkedReconfProof.status === 'confirmado'
          ? linkedReconfProof
          : undefined;
      const confirmedReceiptNumbers = confirmedReconfProof
        ? (state.receipts || [])
            .filter(
              (r) =>
                !r.isCancelled &&
                (r.id === confirmedReconfProof.linkedReceiptId ||
                  r.id === confirmedReconfProof.linkedQuotaReceiptId ||
                  r.receiptNumber === confirmedReconfProof.linkedReceiptId)
            )
            .map((r) => r.receiptNumber)
        : [];
      issuedReconfReviewCert = buildEnrollmentCompletionCertificate({
        type: 'reconfirmacao',
        member: updatedMember,
        existingCertificates: nextEnrollmentCertificates,
        year: reconfYear,
        reconfirmationPeriodId: updatedReview.periodId || enrollmentCfg?.periodId,
        reconfirmationPeriodLabel: reconfPeriodLabel,
        reconfirmationReviewId: updatedReview.id,
        feeReceiptNumbers: confirmedReceiptNumbers,
        feePaidAmountInCents: confirmedReconfProof?.amountInCents,
        isFeeExemptByDirector: updatedMember.reconfirmationFeeStatus === 'isento_diretor',
        issuedAt: now,
        validatedBy: {
          id: currentUser.id,
          name: currentUser.name,
          role: currentUser.role,
        },
        notes:
          reason?.trim() ||
          `Alterações da reconfirmação (${updatedReview.id}) validadas pela Secretaria.`,
      });
      nextEnrollmentCertificates = upsertEnrollmentCompletionCertificate(
        nextEnrollmentCertificates,
        issuedReconfReviewCert
      );
    }

    const preUnlockState: ClubDatabaseState = {
      ...state,
      members: state.members.map((m) => (m.id === updatedMember.id ? updatedMember : m)),
      users: nextUsers,
      reconfirmationRequests: existingReviews.map((r) =>
        r.id === updatedReview.id ? updatedReview : r
      ),
      enrollmentCertificates: nextEnrollmentCertificates,
      notifications: [newNotification, ...(state.notifications || [])],
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    const unlocked = unlockConditionedReconfirmationsInState(
      preUnlockState,
      [updatedMember.id],
      currentUser,
      now
    );

    const newState: ClubDatabaseState = {
      ...preUnlockState,
      members: unlocked.members,
      users: unlocked.users,
      enrollmentCertificates: unlocked.enrollmentCertificates,
      notifications: unlocked.notifications,
      auditLogs: unlocked.auditLogs,
    };

    const finalReturnedMember =
      newState.members.find((m) => m.id === updatedMember.id) || updatedMember;

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return {
      success: true,
      member: finalReturnedMember,
      request: updatedReview,
      certificate: issuedReconfReviewCert,
    };
  };

  const rejectMemberReconfirmationRequest = (
    reviewRequestId: string,
    reason: string
  ): { success: boolean; request?: MemberReconfirmationReviewRequest; error?: string } => {
    const canReview =
      currentUser.role === 'secretario' ||
      currentUser.role === 'admin_tecnico' ||
      hasApproveEnrollmentPermission(currentUser.role, state.settings.permissionsMatrix) ||
      can('members', 'EDIT');
    if (!canReview) {
      return {
        success: false,
        error: 'Sem permissão na Secretaria para rejeitar alterações de reconfirmação.',
      };
    }

    const existingReviews = state.reconfirmationRequests || [];
    const targetReview = existingReviews.find((r) => r.id === reviewRequestId);
    if (!targetReview) {
      return { success: false, error: 'Pedido de análise de reconfirmação não encontrado.' };
    }

    const now = getNowISOString();
    const res = rejectReconfirmationReviewRequestService({
      request: targetReview,
      reviewer: currentUser,
      reason,
      nowISO: now,
    });

    if (!res.success || !res.updatedRequest) {
      return {
        success: false,
        error: res.error || 'Não foi possível rejeitar o pedido de alteração.',
      };
    }

    const updatedReview = res.updatedRequest;

    const newNotification: ClubNotification = {
      id: `NOTIF-REC-REJ-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: 'Alteração de Reconfirmação Rejeitada',
      message: `A Secretaria rejeitou as alterações submetidas na reconfirmação de ${updatedReview.memberName} (${updatedReview.memberManualNumber}). Motivo: ${updatedReview.decisionReason}`,
      timestamp: now,
      read: false,
      category: 'member',
      targetModule: 'member_portal',
      targetId: updatedReview.memberId,
      recipientRoles: ['membro', 'secretario', 'diretor', 'admin_tecnico'],
      priority: 'alta',
    };

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'REJEITAR_ALTERACAO_RECONFIRMACAO',
      `Alterações da reconfirmação de ${updatedReview.memberName} (${updatedReview.memberManualNumber}) rejeitadas pela Secretaria. Motivo: ${updatedReview.decisionReason}`,
      updatedReview.id,
      updatedReview.memberName,
      updatedReview.decisionReason
    );

    const newState: ClubDatabaseState = {
      ...state,
      reconfirmationRequests: existingReviews.map((r) =>
        r.id === updatedReview.id ? updatedReview : r
      ),
      notifications: [newNotification, ...(state.notifications || [])],
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true, request: updatedReview };
  };

  const updateMemberDocumentationStatus = (
    memberId: string,
    documentationStatus: MemberDocumentationStatus,
    missingDocumentsNote?: string
  ): { success: boolean; pendingAuthorization?: boolean; error?: string } => {
    const isAllowed =
      currentUser.role === 'secretario' ||
      currentUser.role === 'vice_secretario' ||
      currentUser.role === 'admin_tecnico' ||
      can('members', 'EDIT') ||
      currentUser.role === 'diretor' ||
      currentUser.role === 'diretor_associado';

    if (!isAllowed) {
      return {
        success: false,
        error: 'Sem autorização para definir a situação documental dos membros.',
      };
    }

    const targetMember = state.members.find((m) => m.id === memberId);
    if (!targetMember) {
      return { success: false, error: 'Membro não encontrado na Secretaria.' };
    }

    const cleanNote = (missingDocumentsNote || '').trim();
    if (documentationStatus === 'falta_documento' && cleanNote.length < 3) {
      return {
        success: false,
        error: 'Indique qual ou quais documentos estão em falta (mínimo 3 caracteres).',
      };
    }

    const now = getNowISOString();

    if (currentUser.role === 'vice_secretario') {
      const authReq = buildViceDocStatusAuthorization({
        actor: currentUser,
        targetMember,
        documentationStatus,
        missingDocumentsNote: documentationStatus === 'falta_documento' ? cleanNote : undefined,
        existing: stateRef.current.viceSecretaryAuthorizations || [],
        nowISO: now,
      });
      const auditEntry = createAuditLog(
        currentUser.id,
        currentUser.name,
        currentUser.role,
        'members',
        'SITUACAO_DOCUMENTAL_VICE_PENDENTE',
        `Vice-Secretário (${currentUser.name}) submeteu atualização documental de ${targetMember.fullName}; aguarda autorização do Secretário.`,
        authReq.id,
        targetMember.fullName
      );
      commitState(
        (prev) => ({
          ...prev,
          updatedAt: now,
          viceSecretaryAuthorizations: [authReq, ...(prev.viceSecretaryAuthorizations || [])],
          auditLogs: [auditEntry, ...prev.auditLogs],
        }),
        { saveLocal: true, pushCloud: true }
      );
      addNotification({
        title: 'Situação Documental Aguarda Autorização',
        message: `${currentUser.name} (Vice-Secretário) definiu a situação documental de ${targetMember.fullName} e aguarda a sua autorização.`,
        category: 'member',
        targetModule: 'members',
        targetId: authReq.id,
        recipientRoles: ['secretario'],
        priority: 'normal',
      });
      return { success: true, pendingAuthorization: true };
    }

    const updatedMembers = state.members.map((m) =>
      m.id === memberId
        ? {
            ...m,
            documentationStatus,
            missingDocumentsNote: documentationStatus === 'falta_documento' ? cleanNote : undefined,
            documentationUpdatedAt: now,
            documentationUpdatedByName: currentUser.name,
            documentationUpdatedByRole: currentUser.role,
            updatedAt: now,
          }
        : m
    );

    const statusDesc =
      documentationStatus === 'regularizado'
        ? 'Regularizado (documentação completa)'
        : `Falta de Documento (${cleanNote})`;

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'SITUACAO_DOCUMENTAL_MEMBRO',
      `Situação documental de ${targetMember.fullName} (${targetMember.manualNumber}) definida como: ${statusDesc}.`,
      targetMember.id,
      targetMember.fullName
    );

    const newState: ClubDatabaseState = {
      ...state,
      members: updatedMembers,
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true };
  };

  const sendMessage = (data: Omit<Message, 'id' | 'createdAt' | 'read'>) => {
    if (!can('messaging', 'CREATE')) {
      return { success: false, error: 'Sem permissão para enviar mensagens.' };
    }
    const cleanSubject = (data.subject || '').trim();
    const cleanContent = (data.content || '').trim();
    if (!cleanSubject || !cleanContent) {
      return { success: false, error: 'O assunto e o conteúdo da mensagem são obrigatórios.' };
    }

    if (
      data.recipientType !== 'all' &&
      data.recipientType !== 'custom' &&
      !data.recipientId &&
      !(data.recipientIds && data.recipientIds.length > 0) &&
      !(data.recipientUnitNames && data.recipientUnitNames.length > 0) &&
      !(data.recipientCategories && data.recipientCategories.length > 0)
    ) {
      return { success: false, error: 'Selecione o destinatário da mensagem.' };
    }

    if (data.attachments && data.attachments.length > 0) {
      for (const att of data.attachments) {
        const sizeCheck = validateMessageAttachmentSize(att.sizeBytes || 0);
        if (!sizeCheck.valid) {
          return {
            success: false,
            error: sizeCheck.error || `O ficheiro "${att.fileName}" excede o limite de 3 MB.`,
          };
        }
      }
    }

    const live = stateRef.current;
    const resolvedRecipients = resolveMessageRecipients(
      {
        recipientType: data.recipientType,
        recipientId: data.recipientId,
        recipientIds: data.recipientIds,
        recipientUnitNames: data.recipientUnitNames,
        recipientCategories: data.recipientCategories,
        targetStatusFilter: data.targetStatusFilter || 'ativo',
      },
      live.members
    );

    if (data.recipientType !== 'all' && resolvedRecipients.length === 0) {
      return {
        success: false,
        error: 'Nenhum membro elegível encontrado para os destinatários selecionados.',
      };
    }

    const recipientSummaryLabel =
      data.recipientSummaryLabel?.trim() ||
      buildMessageRecipientSummary(
        {
          recipientType: data.recipientType,
          recipientId: data.recipientId,
          recipientIds: data.recipientIds,
          recipientUnitNames: data.recipientUnitNames,
          recipientCategories: data.recipientCategories,
          targetStatusFilter: data.targetStatusFilter || 'ativo',
        },
        resolvedRecipients
      );

    const now = getNowISOString();
    const newMessage: Message = {
      id: `MSG-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      ...data,
      recipientId: data.recipientId || (data.recipientType === 'all' ? 'all' : data.recipientType),
      recipientSummaryLabel,
      resolvedRecipientMemberIds: resolvedRecipients.map((m) => m.id),
      requireReadConfirmation: data.requireReadConfirmation !== false,
      readBy: [],
      readReceipts: {},
      attachments: data.attachments && data.attachments.length > 0 ? data.attachments : undefined,
      subject: cleanSubject,
      content: cleanContent,
      createdAt: now,
      read: false,
    };

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'messaging',
      'ENVIO_MENSAGEM',
      `Mensagem enviada (${recipientSummaryLabel}): "${cleanSubject}"${newMessage.attachments?.length ? ` · ${newMessage.attachments.length} anexo(s)` : ''}`,
      newMessage.id,
      cleanSubject
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        messages: [...(prev.messages || []), newMessage],
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true };
  };

  const markMessageAsRead = (messageId: string, memberId: string) => {
    const live = stateRef.current;
    const linked = getStrictLinkedMember(currentUser, live.members);
    if (!linked || linked.id !== memberId) return;

    const target = (live.messages || []).find((m) => m.id === messageId);
    if (!target || !isMemberMessageRecipient(target, linked)) return;
    if (hasMemberConfirmedRead(target, linked.id)) return;

    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        messages: (prev.messages || []).map((m) => {
          if (m.id === messageId) {
            const readBy = m.readBy || [];
            const nextReadBy = readBy.includes(linked.id) ? readBy : [...readBy, linked.id];
            const nextReceipts = {
              ...(m.readReceipts || {}),
              [linked.id]: m.readReceipts?.[linked.id] || now,
            };
            return { ...m, read: true, readBy: nextReadBy, readReceipts: nextReceipts };
          }
          return m;
        }),
      }),
      { saveLocal: true, pushCloud: true }
    );
  };

  const replyToMessage = (messageId: string, content: string) => {
    const live = stateRef.current;
    const linked = getStrictLinkedMember(currentUser, live.members);
    if (!linked) {
      return { success: false, error: 'Apenas utilizadores vinculados a um membro podem interagir no Portal do Membro.' };
    }
    if (!content.trim()) return { success: false, error: 'A resposta não pode estar vazia.' };

    const targetMessage = (live.messages || []).find((m) => m.id === messageId);
    if (!targetMessage) {
      return { success: false, error: 'Mensagem não encontrada.' };
    }
    const isRecipient = isMemberMessageRecipient(targetMessage, linked);

    if (!isRecipient) {
      return { success: false, error: 'Só pode responder a mensagens destinadas ao seu registo.' };
    }

    const now = getNowISOString();
    const reply = {
      id: `REP-${Date.now()}`,
      senderId: currentUser.id,
      senderName: linked.fullName || currentUser.name,
      content: content.trim(),
      createdAt: now,
    };

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        messages: (prev.messages || []).map((m) => {
          if (m.id !== messageId) return m;
          const readBy = m.readBy || [];
          const nextReadBy = readBy.includes(linked.id) ? readBy : [...readBy, linked.id];
          const nextReceipts = {
            ...(m.readReceipts || {}),
            [linked.id]: m.readReceipts?.[linked.id] || now,
          };
          return {
            ...m,
            read: true,
            readBy: nextReadBy,
            readReceipts: nextReceipts,
            replies: [...(m.replies || []), reply],
          };
        }),
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true };
  };

  const deleteMessage = (messageId: string) => {
    if (!can('messaging', 'ADMIN')) {
      return { success: false, error: 'Sem permissão para eliminar mensagens do histórico.' };
    }
    const target = (stateRef.current.messages || []).find((m) => m.id === messageId);
    if (!target) {
      return { success: false, error: 'Mensagem não encontrada.' };
    }
    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'messaging',
      'REMOCAO_MENSAGEM',
      `Mensagem eliminada do histórico: "${target.subject}"`,
      messageId,
      target.subject
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        messages: (prev.messages || []).filter((m) => m.id !== messageId),
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true };
  };

  const updateMember = (id: string, updates: Partial<Member>) => {
    const isDocumentOnlyUpdate = Object.keys(updates).every((k) =>
      [
        'biDocumentFileName',
        'biDocumentBase64',
        'photoDocumentFileName',
        'photoDocumentBase64',
        'photoUrl',
        'attachedDocuments',
      ].includes(k)
    );
    const isAllowed =
      can('members', 'EDIT') ||
      (isDocumentOnlyUpdate && can('members', 'CREATE')) ||
      currentUser.role === 'admin_tecnico' ||
      currentUser.role === 'secretario' ||
      currentUser.role === 'vice_secretario' ||
      currentUser.role === 'diretor' ||
      currentUser.role === 'diretor_associado';
    if (!isAllowed) {
      return { success: false, error: 'Sem permissão para editar dados do membro.' };
    }

    if (updates.manualNumber && !isMemberNumberUnique(updates.manualNumber, state.members, id)) {
      return { success: false, error: `O número manual "${updates.manualNumber}" já se encontra atribuído.` };
    }

    const now = getNowISOString();
    let updatedName = '';
    const targetMember = state.members.find((m) => m.id === id);

    if (targetMember) {
      const isDeletingOrReplacingBi =
        ('biDocumentBase64' in updates &&
          Boolean(targetMember.biDocumentBase64) &&
          updates.biDocumentBase64 !== targetMember.biDocumentBase64) ||
        (!('biDocumentBase64' in updates) &&
          'biDocumentFileName' in updates &&
          Boolean(targetMember.biDocumentFileName) &&
          !updates.biDocumentFileName);

      const isDeletingOrReplacingPhotoDoc =
        ('photoDocumentBase64' in updates &&
          Boolean(targetMember.photoDocumentBase64) &&
          updates.photoDocumentBase64 !== targetMember.photoDocumentBase64) ||
        (!('photoDocumentBase64' in updates) &&
          'photoDocumentFileName' in updates &&
          Boolean(targetMember.photoDocumentFileName) &&
          !updates.photoDocumentFileName);

      const isDeletingOrReplacingPhotoUrl =
        'photoUrl' in updates &&
        Boolean(targetMember.photoUrl) &&
        updates.photoUrl !== targetMember.photoUrl;

      const isRemovingAttachedDoc =
        'attachedDocuments' in updates &&
        Array.isArray(targetMember.attachedDocuments) &&
        targetMember.attachedDocuments.some((existingDoc) => {
          const nextList = updates.attachedDocuments || [];
          const kept = nextList.find((d) => d.id === existingDoc.id);
          return !kept || kept.base64 !== existingDoc.base64;
        });

      if (
        (isDeletingOrReplacingBi ||
          isDeletingOrReplacingPhotoDoc ||
          isDeletingOrReplacingPhotoUrl ||
          isRemovingAttachedDoc) &&
        !hasDeleteMemberUploadsPermission(currentUser.role, state.settings.permissionsMatrix)
      ) {
        return {
          success: false,
          error:
            'Apenas o Diretor ou Secretário com permissão atribuída pelo Administrador na grelha de permissões pode apagar ou substituir uploads nas fichas dos membros.',
        };
      }
    }

    if (currentUser.role === 'vice_secretario') {
      if (!targetMember) {
        return { success: false, error: 'Membro não encontrado para alteração.' };
      }
      const authReq = buildViceMemberUpdateAuthorization({
        actor: currentUser,
        targetMember,
        updates,
        existing: stateRef.current.viceSecretaryAuthorizations || [],
        nowISO: now,
      });
      const auditEntry = createAuditLog(
        currentUser.id,
        currentUser.name,
        currentUser.role,
        'members',
        'EDICAO_MEMBRO_VICE_PENDENTE',
        `Vice-Secretário (${currentUser.name}) submeteu alteração na ficha de ${targetMember.fullName}; aguarda autorização do Secretário.`,
        authReq.id,
        targetMember.fullName
      );
      commitState(
        (prev) => ({
          ...prev,
          updatedAt: now,
          viceSecretaryAuthorizations: [authReq, ...(prev.viceSecretaryAuthorizations || [])],
          auditLogs: [auditEntry, ...prev.auditLogs],
        }),
        { saveLocal: true, pushCloud: true }
      );
      addNotification({
        title: 'Alteração de Ficha Aguarda Autorização',
        message: `${currentUser.name} (Vice-Secretário) alterou dados na ficha de ${targetMember.fullName} e aguarda a sua autorização.`,
        category: 'member',
        targetModule: 'members',
        targetId: authReq.id,
        recipientRoles: ['secretario'],
        priority: 'alta',
      });
      return { success: true, pendingAuthorization: true };
    }

    let savedUpdatedMember: Member | undefined;

    const updated = state.members.map((m) => {
      if (m.id === id) {
        updatedName = updates.fullName !== undefined ? updates.fullName : m.fullName;
        const merged = { ...m, ...updates, updatedAt: now };
        const { sanitized } = sanitizeMemberIntegrity(merged);
        if (isDirectionMember(sanitized, state.users)) {
          sanitized.unitOrTeam = undefined;
        }
        savedUpdatedMember = sanitized;
        return sanitized;
      }
      return m;
    });

    // Sincronização contínua e automática para todas as contas de login vinculadas (nome, email, Nº de Membro, telefone e estado de arquivamento)
    let updatedUsers = savedUpdatedMember
      ? syncMemberChangesToUsers(savedUpdatedMember, state.users, targetMember)
      : state.users;

    if (savedUpdatedMember && savedUpdatedMember.status === 'arquivado') {
      updatedUsers = deactivateLinkedAccountsForMember(updatedUsers, savedUpdatedMember).updatedUsers;
    } else if (
      savedUpdatedMember &&
      targetMember?.status === 'arquivado' &&
      savedUpdatedMember.status === 'ativo'
    ) {
      updatedUsers = reactivateLinkedAccountsForMember(updatedUsers, savedUpdatedMember).updatedUsers;
    }

    const syncedCurrentUser =
      state.currentUser.id !== 'INST-001'
        ? updatedUsers.find(
            (u) =>
              u.id === state.currentUser.id ||
              (savedUpdatedMember && u.linkedMemberId === savedUpdatedMember.id)
          ) || state.currentUser
        : state.currentUser;

    if (syncedCurrentUser !== state.currentUser) {
      syncStoredSessionUser(syncedCurrentUser);
    }

    const newState = {
      ...state,
      members: updated,
      users: updatedUsers,
      currentUser: syncedCurrentUser,
      updatedAt: now,
    };
    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    logAction('members', 'EDICAO_MEMBRO', `Atualização cadastral do membro e sincronização automática com conta de login`, id, updatedName);
    return { success: true };
  };

  const uploadMemberPhoto = (memberId: string, photoBase64: string) => {
    const targetMember = state.members.find((m) => m.id === memberId || m.manualNumber === memberId);
    if (!targetMember) {
      return { success: false, error: 'Membro não encontrado no sistema.' };
    }

    // Regra: cada utilizador pode carregar a foto para o seu próprio cartão,
    // ou a Direção (Diretor e Secretário com permissão de edição, além de Admin Técnico)
    const isOwnCard =
      currentUser.linkedMemberId === targetMember.id ||
      currentUser.linkedMemberId === targetMember.manualNumber ||
      (currentUser.email && targetMember.email && currentUser.email.toLowerCase() === targetMember.email.toLowerCase()) ||
      (currentUser.name && targetMember.fullName && currentUser.name.toLowerCase() === targetMember.fullName.toLowerCase());

    const isLeadershipAllowed =
      currentUser.role === 'admin_tecnico' ||
      ((currentUser.role === 'diretor' || currentUser.role === 'secretario') && can('members', 'EDIT'));

    if (!isOwnCard && !isLeadershipAllowed) {
      return {
        success: false,
        error: 'Não possui autorização para carregar a fotografia deste cartão de membro.',
      };
    }

    const now = getNowISOString();
    const updated = state.members.map((m) => {
      if (m.id === targetMember.id) {
        return { ...m, photoUrl: photoBase64, updatedAt: now };
      }
      return m;
    });

    const newState = { ...state, members: updated };
    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    logAction(
      'members',
      'UPLOAD_FOTO_CARTAO',
      `Upload de foto para o cartão digital de ${targetMember.fullName} (${targetMember.manualNumber}) efetuado por ${currentUser.name}`,
      targetMember.id,
      targetMember.fullName
    );

    return { success: true };
  };

  const deleteMemberPhoto = (memberId: string) => {
    const targetMember = state.members.find((m) => m.id === memberId || m.manualNumber === memberId);
    if (!targetMember) {
      return { success: false, error: 'Membro não encontrado no sistema.' };
    }

    // Regra estrita: apenas Diretor e Secretário com permissão DELETE_MEMBER_UPLOADS atribuída pelo Administrador na grelha de permissões podem apagar uploads
    const isLeadershipAllowed = hasDeleteMemberUploadsPermission(
      currentUser.role,
      state.settings.permissionsMatrix
    );

    if (!isLeadershipAllowed) {
      return {
        success: false,
        error:
          'Apenas o Diretor ou Secretário com permissão ativa atribuída pelo Administrador na grelha de permissões pode apagar a fotografia da ficha do membro.',
      };
    }

    const now = getNowISOString();
    const updated = state.members.map((m) => {
      if (m.id === targetMember.id) {
        const { photoUrl: _oldPhoto, ...rest } = m;
        return { ...rest, updatedAt: now };
      }
      return m;
    });

    const newState = { ...state, members: updated };
    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    logAction(
      'members',
      'EXCLUSAO_FOTO_CARTAO',
      `Foto do cartão digital de ${targetMember.fullName} (${targetMember.manualNumber}) excluída oficialmente pela Direção (${currentUser.name} - ${currentUser.role})`,
      targetMember.id,
      targetMember.fullName
    );

    return { success: true };
  };

  const archiveMember = (id: string, reason: string, directionAuthorized?: boolean) => {
    // 1. Verificação obrigatória na grelha de autorizações
    if (!can('members', 'ARCHIVE')) {
      return { success: false, error: 'Sem autorização na grelha de permissões para arquivar membros. Esta operação exige autorização prévia da Direção.' };
    }
    // 2. Confirmação de autorização da Direção para cargos não-diretoria
    const isDirectorOrAdmin = currentUser.role === 'diretor' || currentUser.role === 'admin_tecnico';
    if (!isDirectorOrAdmin && directionAuthorized === false) {
      return { success: false, error: 'O arquivamento deste membro exige autorização prévia formal da Direção do Clube.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { success: false, error: 'É obrigatório indicar o motivo fundamentado do arquivamento (mínimo 5 caracteres).' };
    }

    const target = state.members.find((m) => m.id === id);
    if (!target) {
      return { success: false, error: 'Membro não encontrado.' };
    }

    const now = getNowISOString();
    const cleanReason = reason.trim();
    const memberName = target.fullName;

    const updated = state.members.map((m) => {
      if (m.id === id) {
        return {
          ...m,
          status: 'arquivado' as const,
          archiveReason: cleanReason,
          archivedAt: now,
          updatedAt: now,
        };
      }
      return m;
    });

    const { updatedUsers, deactivatedUsers } = deactivateLinkedAccountsForMember(state.users, target);
    const deactivatedIds = new Set(deactivatedUsers.map((u) => u.id));
    const nextCurrentUser =
      currentUser.id !== 'INST-001' && deactivatedIds.has(currentUser.id)
        ? updatedUsers.find((u) => u.id === currentUser.id) || currentUser
        : currentUser;
    if (nextCurrentUser !== currentUser) {
      syncStoredSessionUser(nextCurrentUser);
    }

    const auditEntries: AuditLogEntry[] = [
      createAuditLog(
        currentUser.id,
        currentUser.name,
        currentUser.role,
        'members',
        'ARQUIVAMENTO_MEMBRO',
        deactivatedUsers.length > 0
          ? `Membro arquivado com autorização da Direção (${cleanReason}). Conta vinculada desativada automaticamente (${deactivatedUsers.map((u) => u.email).join(', ')}).`
          : `Membro arquivado com autorização da Direção: ${cleanReason}`,
        id,
        memberName,
        cleanReason
      ),
      ...deactivatedUsers.map((linkedUser) =>
        createAuditLog(
          currentUser.id,
          currentUser.name,
          currentUser.role,
          'audit',
          'DESATIVACAO_CONTA_VINCULADA',
          `Conta vinculada desativada automaticamente (${linkedUser.email}) com o arquivamento do membro ${memberName}.`,
          linkedUser.id,
          linkedUser.email,
          cleanReason
        )
      ),
    ];

    const newState = {
      ...state,
      members: updated,
      users: updatedUsers,
      currentUser: nextCurrentUser,
      auditLogs: [...auditEntries, ...state.auditLogs],
      updatedAt: now,
    };
    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true };
  };

  const unarchiveMember = (id: string) => {
    if (!can('members', 'ARCHIVE')) {
      return { success: false, error: 'Sem autorização para desarquivar membros.' };
    }

    const target = state.members.find((m) => m.id === id);
    if (!target) {
      return { success: false, error: 'Membro não encontrado.' };
    }

    const now = getNowISOString();
    const memberName = target.fullName;

    const updated = state.members.map((m) => {
      if (m.id === id) {
        return {
          ...m,
          status: 'ativo' as const,
          archiveReason: undefined,
          archivedAt: undefined,
          updatedAt: now,
        };
      }
      return m;
    });

    const { updatedUsers, reactivatedUsers } = reactivateLinkedAccountsForMember(state.users, target);

    const auditEntries: AuditLogEntry[] = [
      createAuditLog(
        currentUser.id,
        currentUser.name,
        currentUser.role,
        'members',
        'DESARQUIVAMENTO_MEMBRO',
        reactivatedUsers.length > 0
          ? `Membro desarquivado. Conta vinculada reativada automaticamente (${reactivatedUsers.map((u) => u.email).join(', ')}).`
          : `Membro desarquivado`,
        id,
        memberName
      ),
      ...reactivatedUsers.map((linkedUser) =>
        createAuditLog(
          currentUser.id,
          currentUser.name,
          currentUser.role,
          'audit',
          'REATIVACAO_CONTA_VINCULADA',
          `Conta vinculada reativada automaticamente (${linkedUser.email}) após desarquivamento do membro ${memberName}.`,
          linkedUser.id,
          linkedUser.email
        )
      ),
    ];

    const newState = {
      ...state,
      members: updated,
      users: updatedUsers,
      auditLogs: [...auditEntries, ...state.auditLogs],
      updatedAt: now,
    };
    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true };
  };

  const requestMemberOperation = (targetMemberId: string, operationType: 'arquivamento' | 'eliminacao', reason: string) => {
    const member = state.members.find(m => m.id === targetMemberId);
    if (!member) {
      return { success: false, error: 'Membro não encontrado.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { success: false, error: 'É obrigatório indicar um motivo fundamentado (mínimo de 5 caracteres).' };
    }

    const hasPending = (state.deletionRequests || []).some(
      r => r.targetId === targetMemberId && r.operationType === operationType && r.status === 'pendente'
    );
    if (hasPending) {
      return { success: false, error: `Já existe um pedido de ${operationType} pendente de autorização da Direção para este membro.` };
    }

    const reqId = `REQ-AUTH-${Date.now().toString().slice(-4)}`;
    const newReq: DeletionRequest = {
      id: reqId,
      targetId: targetMemberId,
      targetType: 'member',
      targetMemberName: member.fullName,
      targetMemberManualNumber: member.manualNumber || member.id,
      operationType,
      reason: reason.trim(),
      requestedByUserId: currentUser.id,
      requestedByName: currentUser.name,
      requestedByRole: currentUser.role,
      requestedAt: getNowISOString(),
      status: 'pendente',
      createdAt: getNowISOString(),
    };

    const notif: ClubNotification = {
      id: `NOTIF-AUTH-${Date.now()}`,
      title: `Pedido de Autorização: ${operationType === 'eliminacao' ? 'Eliminação' : 'Arquivamento'} de Membro`,
      message: `${currentUser.name} (${ROLE_LABELS[currentUser.role]?.label || currentUser.role}) solicitou autorização para ${operationType} do membro ${member.fullName} (${member.manualNumber || member.id}). Motivo: ${reason.trim()}`,
      timestamp: getNowISOString(),
      read: false,
      category: 'member',
      targetModule: 'members',
    };

    const newState = {
      ...state,
      deletionRequests: [newReq, ...(state.deletionRequests || [])],
      notifications: [notif, ...(state.notifications || [])],
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    logAction(
      'members',
      'SOLICITACAO_OPERACAO_MEMBRO',
      `Solicitação de ${operationType} de membro criada por ${currentUser.name}: ${member.fullName}`,
      targetMemberId,
      member.fullName,
      reason.trim()
    );

    return { success: true, requestId: reqId };
  };

  const decideMemberOperationRequest = (requestId: string, decision: 'aprovado' | 'rejeitado', decisionReason?: string) => {
    const req = (state.deletionRequests || []).find(r => r.id === requestId);
    if (!req) {
      return { success: false, error: 'Pedido de autorização não encontrado.' };
    }
    if (req.status !== 'pendente') {
      return { success: false, error: 'Este pedido já foi decidido anteriormente e não pode ser reavaliado.' };
    }

    // Validação estrita pela grelha de permissões sem alterar a matriz existente
    const isDirector = currentUser.role === 'diretor';
    const isTechAdmin = currentUser.role === 'admin_tecnico';

    if (req.operationType === 'eliminacao') {
      if (!can('members', 'ADMIN') || (!isDirector && !isTechAdmin)) {
        return { success: false, error: 'Apenas a Direção com permissão administrativa (members: ADMIN) pode autorizar a eliminação definitiva de membros.' };
      }
    } else {
      if (!can('members', 'ARCHIVE') || (!isDirector && !isTechAdmin)) {
        return { success: false, error: 'Apenas a Direção com permissão na grelha (members: ARCHIVE) pode autorizar o arquivamento de membros.' };
      }
    }

    // Regra: Impedir que um utilizador sem autorização aprove o próprio pedido
    if (req.requestedByUserId === currentUser.id && !isTechAdmin && !isDirector) {
      return { success: false, error: 'Não é permitido aprovar o próprio pedido sem autorização institucional da Direção.' };
    }

    if (decision === 'rejeitado' && (!decisionReason || decisionReason.trim().length < 3)) {
      return { success: false, error: 'É obrigatório indicar uma justificação para rejeitar o pedido.' };
    }

    const now = getNowISOString();
    const updatedRequests = (state.deletionRequests || []).map(r => {
      if (r.id === requestId) {
        return {
          ...r,
          status: decision,
          decidedByUserId: currentUser.id,
          decidedByName: currentUser.name,
          decidedByRole: currentUser.role,
          decidedAt: now,
          decisionReason: decisionReason?.trim() || (decision === 'aprovado' ? 'Autorizado pela Direção' : 'Rejeitado pela Direção'),
        };
      }
      return r;
    });

    const notif: ClubNotification = {
      id: `NOTIF-DECISION-${Date.now()}`,
      title: `Decisão de Pedido: ${req.operationType === 'eliminacao' ? 'Eliminação' : 'Arquivamento'}`,
      message: `O pedido de ${req.operationType} do membro ${req.targetMemberName} foi ${decision.toUpperCase()} por ${currentUser.name}.`,
      timestamp: now,
      read: false,
      category: 'member',
      targetModule: 'members',
    };

    const newState = {
      ...state,
      deletionRequests: updatedRequests,
      notifications: [notif, ...(state.notifications || [])],
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    logAction(
      'members',
      'DECISAO_OPERACAO_MEMBRO',
      `Pedido de ${req.operationType} (${req.targetMemberName}) ${decision.toUpperCase()} por ${currentUser.name}: ${decisionReason || 'Sem observações'}`,
      req.targetId,
      req.targetMemberName,
      decisionReason
    );

    return { success: true };
  };

  const executeApprovedMemberOperation = (requestId: string) => {
    const req = (state.deletionRequests || []).find(r => r.id === requestId);
    if (!req) {
      return { success: false, error: 'Pedido de autorização não encontrado.' };
    }
    if (req.status !== 'aprovado') {
      return { success: false, error: 'Apenas pedidos formalmente aprovados pela Direção podem ser executados.' };
    }
    if (req.executedAt) {
      return { success: false, error: 'Esta autorização já foi executada e consumida previamente.' };
    }

    const member = state.members.find(m => m.id === req.targetId);
    if (!member) {
      return { success: false, error: 'O membro associado a este pedido já não se encontra registado no sistema.' };
    }

    // Validação da permissão do executor segundo a grelha
    if (req.operationType === 'eliminacao') {
      if (!canExecuteMemberDeletion(currentUser.role, state.settings.permissionsMatrix, true)) {
        return { success: false, error: 'Sem permissão na grelha para executar a eliminação definitiva de membros.' };
      }
    } else {
      if (!can('members', 'ARCHIVE')) {
        return { success: false, error: 'Sem permissão na grelha para executar o arquivamento de membros (members: ARCHIVE).' };
      }
    }

    const now = getNowISOString();
    let updatedMembers = state.members;
    let updatedUsers = state.users;
    let removedLinkedUsers: UserAccount[] = [];
    let deactivatedLinkedUsers: UserAccount[] = [];

    if (req.operationType === 'arquivamento') {
      updatedMembers = state.members.map(m => {
        if (m.id === req.targetId) {
          return {
            ...m,
            status: 'arquivado' as const,
            archiveReason: req.reason,
            archivedAt: now,
            updatedAt: now,
          };
        }
        return m;
      });
      const deactivationResult = deactivateLinkedAccountsForMember(state.users, member);
      updatedUsers = deactivationResult.updatedUsers;
      deactivatedLinkedUsers = deactivationResult.deactivatedUsers;
    }

    if (req.operationType === 'eliminacao') {
      // Remoção estrita do membro PRESERVANDO integralmente recibos, movimentos financeiros e documentos (Req 2.4)
      updatedMembers = state.members.filter(m => m.id !== req.targetId);
      const removalResult = removeLinkedAccountsForMember(state.users, member);
      updatedUsers = removalResult.updatedUsers;
      removedLinkedUsers = removalResult.removedUsers;

      if (removedLinkedUsers.length > 0) {
        removedLinkedUsers.forEach((u) => {
          removePushSubscription(u.id).catch(() => {});
        });
      }
    }

    const updatedRequests = (state.deletionRequests || []).map(r => {
      if (r.id === requestId) {
        return {
          ...r,
          status: 'executado' as const,
          executedAt: now,
          executedByUserId: currentUser.id,
          executedByName: currentUser.name,
        };
      }
      return r;
    });

    const extraAuditEntries: AuditLogEntry[] = [
      createAuditLog(
        currentUser.id,
        currentUser.name,
        currentUser.role,
        'members',
        req.operationType === 'eliminacao' ? 'ELIMINACAO_MEMBRO_EXECUTADA' : 'ARQUIVAMENTO_MEMBRO_EXECUTADO',
        req.operationType === 'eliminacao'
          ? `Eliminação definitiva de ${member.fullName} executada após autorização da Direção.`
          : deactivatedLinkedUsers.length > 0
            ? `Arquivamento de ${member.fullName} executado após autorização da Direção. Conta vinculada desativada automaticamente (${deactivatedLinkedUsers.map((u) => u.email).join(', ')}).`
            : `Arquivamento de ${member.fullName} executado após autorização da Direção.`,
        member.id,
        member.fullName,
        req.reason
      ),
      ...removedLinkedUsers.map((linkedUser) =>
        createAuditLog(
          currentUser.id,
          currentUser.name,
          currentUser.role,
          'audit',
          'ELIMINACAO_CONTA_VINCULADA',
          `Conta vinculada eliminada automaticamente (${linkedUser.email}) com a eliminação do membro ${member.fullName}, sem necessidade de autorização prévia do administrador.`,
          linkedUser.id,
          linkedUser.email,
          req.reason
        )
      ),
      ...deactivatedLinkedUsers.map((linkedUser) =>
        createAuditLog(
          currentUser.id,
          currentUser.name,
          currentUser.role,
          'audit',
          'DESATIVACAO_CONTA_VINCULADA',
          `Conta vinculada desativada automaticamente (${linkedUser.email}) com o arquivamento do membro ${member.fullName}.`,
          linkedUser.id,
          linkedUser.email,
          req.reason
        )
      ),
    ];

    const enrollmentRemoval =
      req.operationType === 'eliminacao'
        ? removeEnrollmentRequestsForDeletedMember(state.enrollmentRequests, member)
        : { updatedEnrollmentRequests: state.enrollmentRequests || [], removedRequests: [] };

    if (enrollmentRemoval.removedRequests.length > 0 && extraAuditEntries[0]) {
      extraAuditEntries[0] = {
        ...extraAuditEntries[0],
        details: `${extraAuditEntries[0].details} Ficha(s) de inscrição associada(s) também eliminada(s) (${enrollmentRemoval.removedRequests.map((r) => r.protocolNumber).join(', ')}).`,
      };
    }

    const removedReqIds = new Set(enrollmentRemoval.removedRequests.map((r) => r.id));
    const updatedNotifications =
      removedReqIds.size > 0
        ? (state.notifications || []).filter((n) => !n.targetId || !removedReqIds.has(n.targetId))
        : state.notifications || [];

    const newState = {
      ...state,
      members: updatedMembers,
      users: updatedUsers,
      deletionRequests: updatedRequests,
      enrollmentRequests: enrollmentRemoval.updatedEnrollmentRequests,
      notifications: updatedNotifications,
      auditLogs: [...extraAuditEntries, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true };
  };

  const renewMemberAnnual = (id: string, year: number) => {
    if (!can('members', 'ADMIN')) {
      return { success: false, error: 'Apenas a Direção ou Secretaria podem validar a renovação anual.' };
    }

    const now = getNowISOString();
    const targetMember = stateRef.current.members.find((m) => m.id === id);
    if (!targetMember) {
      return { success: false, error: 'Membro não encontrado para renovação anual.' };
    }

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        members: prev.members.map((m) =>
          m.id === id ? { ...m, annualRenewalYear: year, updatedAt: now } : m
        ),
      }),
      { saveLocal: true, pushCloud: true }
    );

    logAction('members', 'RENOVACAO_ANUAL', `Renovação de matrícula para o ano ${year}`, id, targetMember.fullName);
    return { success: true };
  };

  // --- TESOURARIA ---
  const createReceipt = (data: {
    memberId: string;
    feeDefinitionId: string;
    periodLabel: string;
    amountPaidInCents: number;
    paymentMethod: PaymentReceipt['paymentMethod'];
    referenceOrProof?: string;
    notes?: string;
    customDonorName?: string;
    accountId?: string;
    activityId?: string;
  }) => {
    if (!can('treasury', 'CREATE')) {
      return { success: false, error: 'Apenas a Tesouraria tem autorização para emitir recibos oficiais.' };
    }

    const liveState = stateRef.current;
    const directFeeMatch = liveState.fees.find((f) => f.id === data.feeDefinitionId);
    const selectableFees = getSelectableInstitutionalFees(liveState.fees, liveState.settings);
    const fee = directFeeMatch || selectableFees.find((f) => f.id === data.feeDefinitionId) || selectableFees[0];
    if (!fee) {
      return { success: false, error: 'Taxa não encontrada. Cadastre uma taxa em Tesouraria.' };
    }

    if (
      currentUser.role === 'vice_tesoureiro' &&
      isFixedQuotaRubric(fee, liveState.settings) &&
      !canRegularizeQuotas(currentUser.role, liveState.settings.viceTreasurerConfig, liveState.settings.permissionsMatrix)
    ) {
      return {
        success: false,
        error:
          'A regularização ou emissão de recibos de quotas pelo Vice-Tesoureiro requer permissão prévia do Tesoureiro.',
      };
    }

    let memberId = data.memberId;
    let memberName = '';

    if (data.customDonorName && data.customDonorName.trim()) {
      memberName = data.customDonorName.trim();
      memberId = data.memberId && data.memberId !== 'CUSTOM' ? data.memberId : `DONOR-${Date.now()}`;
    } else {
      const member = liveState.members.find((m) => m.id === data.memberId) || liveState.members[0];
      if (!member) {
        return { success: false, error: 'Membro ou titular não especificado. Selecione um membro válido.' };
      }
      memberId = member.id;
      memberName = member.fullName;
    }

    const targetAccount =
      (data.accountId && liveState.accounts.find((a) => a.id === data.accountId)) ||
      resolveFeeTargetAccount({
        feeDefinitionId: fee.id,
        fees: liveState.fees,
        accounts: liveState.accounts,
        settings: liveState.settings,
        paymentMethod: data.paymentMethod,
      }) ||
      liveState.accounts.find((a) => a.active) ||
      liveState.accounts[0];
    if (!targetAccount) {
      return { success: false, error: 'Conta financeira institucional de destino não encontrada. Adicione uma conta em Contas e Balanço.' };
    }

    const currentYear = liveState.settings.currentYear;
    const existingRecNumbers = liveState.receipts.map((r) => r.receiptNumber);
    const receiptNumber = generateNextDocumentNumber('REC', currentYear, existingRecNumbers);

    const now = getNowISOString();
    const lockCheck = isDateInLockedFiscalPeriod(liveState.monthlyClosings, now);
    if (lockCheck.locked) {
      return {
        success: false,
        error: `O mês fiscal ${lockCheck.month}/${lockCheck.year} encontra-se encerrado e bloqueado. Solicite a reabertura à Direção antes de emitir novos recibos neste período.`,
      };
    }

    const splitResolution = resolveInflowAccountCredits({
      amountInCents: data.amountPaidInCents,
      targetAccountId: targetAccount.id,
      accounts: liveState.accounts,
      splitConfig: liveState.settings.accountSplitConfig,
    });

    const matchedActivityForFee = liveState.activities.find(
      (a) => a.feeDefinitionId && a.feeDefinitionId === fee.id
    );

    const newReceipt: PaymentReceipt = {
      id: receiptNumber,
      receiptNumber,
      memberId,
      memberName,
      feeDefinitionId: fee.id,
      feeTitle: fee.title,
      periodLabel: data.periodLabel,
      amountPaidInCents: data.amountPaidInCents,
      paymentMethod: data.paymentMethod,
      referenceOrProof: data.referenceOrProof,
      treasurerUserId: currentUser.id,
      treasurerName: currentUser.name,
      treasurerRole: currentUser.role,
      paidAt: now,
      status: 'confirmado',
      notes: data.notes,
      activityId: data.activityId || matchedActivityForFee?.id,
      accountId: splitResolution.primaryAccountId,
      accountName: splitResolution.primaryAccountName,
      ...(splitResolution.isSplitApplied ? { splitAllocations: splitResolution.allocations } : {}),
    };

    const splitSummaryText = splitResolution.isSplitApplied
      ? splitResolution.allocations.map((a) => `${a.accountName}: ${formatKz(a.amountInCents)}`).join(' · ')
      : targetAccount.name;

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'treasury',
      'EMISSAO_RECIBO',
      `Recibo ${receiptNumber} emitido para ${memberName} no valor de ${data.amountPaidInCents / 100} Kz (Conta: ${splitSummaryText})`,
      newReceipt.id,
      memberName
    );

    commitState(
      (prev) => {
        const liveSplit = resolveInflowAccountCredits({
          amountInCents: data.amountPaidInCents,
          targetAccountId: targetAccount.id,
          accounts: prev.accounts,
          splitConfig: prev.settings.accountSplitConfig,
        });
        return {
          ...prev,
          updatedAt: now,
          receipts: [newReceipt, ...prev.receipts],
          accounts: applyCreditsToTreasuryAccounts(prev.accounts, liveSplit.allocations),
          auditLogs: [auditEntry, ...prev.auditLogs],
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    return { success: true, receiptNumber, receipt: newReceipt };
  };


  const cancelReceipt = (id: string, reason: string) => {
    if (!can('treasury', 'EDIT')) {
      return { success: false, error: 'Sem autorização para anular recibos oficiais.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { success: false, error: 'Obrigatorio registar o motivo da anulação do recibo.' };
    }

    const liveState = stateRef.current;
    const receipt = liveState.receipts.find((r) => r.id === id);
    if (!receipt) return { success: false, error: 'Recibo não encontrado.' };
    if (receipt.isCancelled || receipt.status === 'anulado') {
      return { success: false, error: 'Este recibo já se encontra anulado.' };
    }

    const periodLock = isDateInLockedFiscalPeriod(liveState.monthlyClosings, receipt.paidAt);
    if (periodLock.locked) {
      return {
        success: false,
        error: `O recibo pertence ao mês fiscal encerrado (${periodLock.month}/${periodLock.year}). Solicite à Direção a reabertura do fecho mensal antes de anular.`,
      };
    }

    const now = getNowISOString();
    const reversalPreview = reverseReceiptFromTreasuryAccounts(receipt, liveState.accounts);
    const reversedAccountNote = reversalPreview.targetAccountName
      ? ` (Dedução na conta ${reversalPreview.targetAccountName} e Disponibilidade Geral)`
      : '';

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'treasury',
      'ANULACAO_RECIBO',
      `Recibo ${receipt.receiptNumber} anulado: ${reason}${reversedAccountNote}`,
      id,
      receipt.receiptNumber,
      reason
    );

    commitState(
      (prev) => {
        const reversal = reverseReceiptFromTreasuryAccounts(receipt, prev.accounts);
        return {
          ...prev,
          updatedAt: now,
          receipts: prev.receipts.map((r) =>
            r.id === id
              ? {
                  ...r,
                  status: 'anulado' as const,
                  isCancelled: true,
                  cancellationReason: reason,
                  cancelledAt: now,
                  cancelledByUserId: currentUser.id,
                }
              : r
          ),
          accounts: reversal.updatedAccounts,
          auditLogs: [auditEntry, ...prev.auditLogs],
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  const updateQuotaConfig = (configData: Partial<QuotaConfig> & { amountInCents: number }) => {
    if (!can('treasury', 'CONFIGURE_QUOTAS') && currentUser.role !== 'admin_tecnico') {
      return {
        success: false,
        error: 'Sem permissão na Grelha de Permissões para definir ou alterar o valor das quotas.',
      };
    }

    const sanitizedAmount = Math.round(Number(configData.amountInCents));
    if (Number.isNaN(sanitizedAmount) || sanitizedAmount < 0) {
      return { success: false, error: 'Introduza um valor de quota válido em Kz.' };
    }

    const liveState = stateRef.current;
    const now = getNowISOString();
    const baseConfig = resolveQuotaConfig(liveState.settings, liveState.fees);
    const targetFeeId = configData.activeQuotaFeeId || baseConfig.activeQuotaFeeId || DEFAULT_QUOTA_FEE_ID;
    const frequency = configData.frequency || baseConfig.frequency || 'domingo';

    const requestedQuotaAccount =
      configData.defaultAccountId !== undefined
        ? liveState.accounts.find((a) => a.id === configData.defaultAccountId && a.active) ||
          liveState.accounts.find((a) => a.id === configData.defaultAccountId)
        : baseConfig.defaultAccountId
        ? liveState.accounts.find((a) => a.id === baseConfig.defaultAccountId)
        : resolveDefaultInflowAccount(liveState.accounts, liveState.settings);

    const nextConfig: QuotaConfig = {
      ...baseConfig,
      ...configData,
      amountInCents: sanitizedAmount,
      frequency,
      activeQuotaFeeId: targetFeeId,
      defaultAccountId:
        configData.defaultAccountId === ''
          ? undefined
          : requestedQuotaAccount?.id || baseConfig.defaultAccountId,
      defaultAccountName:
        configData.defaultAccountId === ''
          ? undefined
          : requestedQuotaAccount?.name || configData.defaultAccountName || baseConfig.defaultAccountName,
      updatedAt: now,
      updatedByUserId: currentUser.id,
      updatedByName: currentUser.name,
    };

    const quotaFeeTitle =
      frequency === 'mensal' ? 'Quota Regular (Mensal)' : 'Quota Regular (Cada Domingo)';
    const quotaFeeCategory = frequency === 'mensal' ? ('quota_mensal' as const) : ('quota_diaria' as const);
    const quotaFeePeriodicity = frequency === 'mensal' ? ('mensal' as const) : ('diaria' as const);

    commitState(
      (prev) => {
        const existingFeeIndex = prev.fees.findIndex((f) => f.id === targetFeeId);
        let updatedFees: FeeDefinition[];
        if (existingFeeIndex >= 0) {
          updatedFees = prev.fees.map((f, idx) =>
            idx === existingFeeIndex
              ? {
                  ...f,
                  title: f.id === DEFAULT_QUOTA_FEE_ID ? quotaFeeTitle : f.title,
                  category: quotaFeeCategory,
                  periodicity: quotaFeePeriodicity,
                  amountInCents: sanitizedAmount,
                  accountId: nextConfig.defaultAccountId,
                  accountName: nextConfig.defaultAccountName,
                  active: true,
                  year: prev.settings.currentYear,
                }
              : f
          );
        } else {
          updatedFees = [
            {
              id: targetFeeId,
              title: quotaFeeTitle,
              category: quotaFeeCategory,
              periodicity: quotaFeePeriodicity,
              amountInCents: sanitizedAmount,
              targetCategory: 'todas',
              accountId: nextConfig.defaultAccountId,
              accountName: nextConfig.defaultAccountName,
              active: true,
              year: prev.settings.currentYear,
            },
            ...prev.fees,
          ];
        }

        return {
          ...prev,
          updatedAt: now,
          fees: updatedFees,
          settings: {
            ...prev.settings,
            quotaConfig: nextConfig,
          },
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    logAction(
      'treasury',
      'ATUALIZACAO_VALOR_QUOTA',
      `Valor da quota definido para ${formatKz(sanitizedAmount)} (${frequency === 'domingo' ? 'Cada Domingo' : 'Mensal'}${nextConfig.defaultAccountName ? ` · Conta alocada: ${nextConfig.defaultAccountName}` : ''}) por ${currentUser.name}`,
      targetFeeId,
      quotaFeeTitle
    );

    return { success: true, config: nextConfig };
  };

  const regularizeMemberQuota = (data: {
    memberId: string;
    amountPaidInCents: number;
    paymentMethod: PaymentReceipt['paymentMethod'];
    periodLabel?: string;
    accountId?: string;
    referenceOrProof?: string;
    notes?: string;
  }) => {
    const liveState = stateRef.current;
    if (
      !canRegularizeQuotas(
        currentUser.role,
        liveState.settings.viceTreasurerConfig,
        liveState.settings.permissionsMatrix
      )
    ) {
      return {
        success: false,
        error:
          currentUser.role === 'vice_tesoureiro'
            ? 'O Vice-Tesoureiro só pode regularizar quotas quando autorizado previamente pelo Tesoureiro.'
            : 'Apenas a Tesouraria ou perfis autorizados podem regularizar quotas.',
      };
    }

    const paidCents = Math.round(Number(data.amountPaidInCents));
    if (Number.isNaN(paidCents) || paidCents <= 0) {
      return { success: false, error: 'O montante a regularizar deve ser superior a zero.' };
    }

    const member = liveState.members.find(
      (m) => m.id === data.memberId || m.manualNumber === data.memberId
    );
    if (!member) {
      return { success: false, error: 'Membro não encontrado para regularização de quota.' };
    }

    const quotaConfig = resolveQuotaConfig(liveState.settings, liveState.fees);
    const feeId = quotaConfig.activeQuotaFeeId || DEFAULT_QUOTA_FEE_ID;
    let quotaFee = liveState.fees.find((f) => f.id === feeId) ||
      liveState.fees.find((f) => f.category === 'quota_diaria') ||
      liveState.fees.find((f) => f.category === 'quota_mensal');

    const now = getNowISOString();
    const lockCheck = isDateInLockedFiscalPeriod(liveState.monthlyClosings, now);
    if (lockCheck.locked) {
      return {
        success: false,
        error: `O mês fiscal ${lockCheck.month}/${lockCheck.year} encontra-se encerrado. Solicite a reabertura à Direção para regularizar quotas neste período.`,
      };
    }

    const createdFeeToAdd: FeeDefinition | null = quotaFee
      ? null
      : {
          id: feeId,
          title:
            quotaConfig.frequency === 'mensal'
              ? 'Quota Regular (Mensal)'
              : 'Quota Regular (Cada Domingo)',
          category: quotaConfig.frequency === 'mensal' ? 'quota_mensal' : 'quota_diaria',
          periodicity: quotaConfig.frequency === 'mensal' ? 'mensal' : 'diaria',
          amountInCents: quotaConfig.amountInCents,
          targetCategory: 'todas',
          active: true,
          year: liveState.settings.currentYear,
        };

    if (!quotaFee && createdFeeToAdd) {
      quotaFee = createdFeeToAdd;
    }

    const targetAccount =
      (data.accountId && liveState.accounts.find((a) => a.id === data.accountId)) ||
      resolveFeeTargetAccount({
        feeDefinitionId: quotaFee?.id || feeId,
        fees: liveState.fees,
        accounts: liveState.accounts,
        settings: liveState.settings,
        paymentMethod: data.paymentMethod,
      }) ||
      liveState.accounts.find((a) => a.active) ||
      liveState.accounts[0];
    if (!targetAccount) {
      return {
        success: false,
        error: 'Conta financeira institucional de destino não encontrada. Adicione uma conta em Contas e Balanço.',
      };
    }

    const currentYear = liveState.settings.currentYear;
    const existingRecNumbers = liveState.receipts.map((r) => r.receiptNumber);
    const receiptNumber = generateNextDocumentNumber('REC', currentYear, existingRecNumbers);

    const splitResolution = resolveInflowAccountCredits({
      amountInCents: paidCents,
      targetAccountId: targetAccount.id,
      accounts: liveState.accounts,
      splitConfig: liveState.settings.accountSplitConfig,
    });

    const newReceipt: PaymentReceipt = {
      id: receiptNumber,
      receiptNumber,
      memberId: member.id,
      memberName: member.fullName,
      feeDefinitionId: quotaFee!.id,
      feeTitle: quotaFee!.title,
      periodLabel:
        data.periodLabel?.trim() ||
        `Regularização de Quotas (${quotaConfig.frequency === 'domingo' ? 'Domingos' : 'Mensal'} ${currentYear})`,
      amountPaidInCents: paidCents,
      paymentMethod: data.paymentMethod,
      referenceOrProof: data.referenceOrProof?.trim() || undefined,
      treasurerUserId: currentUser.id,
      treasurerName: currentUser.name,
      treasurerRole: currentUser.role,
      paidAt: now,
      status: 'confirmado',
      notes: data.notes?.trim() || `Regularização de quota registada por ${currentUser.name}.`,
      accountId: splitResolution.primaryAccountId,
      accountName: splitResolution.primaryAccountName,
      ...(splitResolution.isSplitApplied ? { splitAllocations: splitResolution.allocations } : {}),
    };

    commitState(
      (prev) => {
        const liveSplit = resolveInflowAccountCredits({
          amountInCents: paidCents,
          targetAccountId: targetAccount.id,
          accounts: prev.accounts,
          splitConfig: prev.settings.accountSplitConfig,
        });
        const updatedAccounts = applyCreditsToTreasuryAccounts(prev.accounts, liveSplit.allocations);
        const nextFees = createdFeeToAdd ? [createdFeeToAdd, ...prev.fees] : prev.fees;
        const intermediateState: ClubDatabaseState = {
          ...prev,
          updatedAt: now,
          fees: nextFees,
          receipts: [newReceipt, ...prev.receipts],
          accounts: updatedAccounts,
        };
        const unlocked = unlockConditionedReconfirmationsInState(
          intermediateState,
          [member.id],
          currentUser,
          now,
          { receiptNumbers: [newReceipt.receiptNumber] }
        );
        return {
          ...intermediateState,
          members: unlocked.members,
          users: unlocked.users,
          enrollmentCertificates: unlocked.enrollmentCertificates,
          notifications: unlocked.notifications,
          auditLogs: unlocked.auditLogs,
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    const linkedUser = liveState.users.find(
      (u) =>
        u.linkedMemberId === member.id ||
        (member.manualNumber && u.manualNumber === member.manualNumber)
    );
    if (linkedUser) {
      addNotification({
        title: 'Quota Regularizada com Sucesso',
        message: `O recibo ${receiptNumber} no valor de ${formatKz(paidCents)} foi emitido e creditado na sua conta de quotas.`,
        category: 'financial',
        targetModule: 'member_portal',
        recipientUserId: linkedUser.id,
        targetMemberId: member.id,
        isConfidential: true,
        priority: 'normal',
      });
    }

    const splitSummaryText = splitResolution.isSplitApplied
      ? splitResolution.allocations.map((a) => `${a.accountName}: ${formatKz(a.amountInCents)}`).join(' · ')
      : targetAccount.name;

    logAction(
      'treasury',
      'REGULARIZACAO_QUOTA',
      `Quota regularizada para ${member.fullName} (${formatKz(paidCents)}) · Recibo ${receiptNumber} (Conta: ${splitSummaryText})`,
      newReceipt.id,
      member.fullName
    );

    return { success: true, receiptNumber, receipt: newReceipt };
  };

  const batchRegularizeQuotas = (data: {
    memberIds: string[];
    paymentMethod: PaymentReceipt['paymentMethod'];
    accountId: string;
    periodLabel?: string;
    amountMode: 'debt_balance' | 'fixed_amount';
    fixedAmountInCents?: number;
    referenceOrProof?: string;
    notes?: string;
  }) => {
    const curState = stateRef.current;
    if (
      !canRegularizeQuotas(
        currentUser.role,
        curState.settings.viceTreasurerConfig,
        curState.settings.permissionsMatrix
      )
    ) {
      return {
        success: false,
        error:
          currentUser.role === 'vice_tesoureiro'
            ? 'O Vice-Tesoureiro só pode regularizar quotas quando autorizado previamente pelo Tesoureiro.'
            : 'Apenas a Tesouraria ou perfis autorizados podem regularizar quotas.',
      };
    }

    const uniqueIds = Array.from(new Set(data.memberIds || [])).filter(Boolean);
    if (uniqueIds.length === 0) {
      return { success: false, error: 'Selecione pelo menos um membro para regularização em lote.' };
    }

    const fixedCents = Math.round(Number(data.fixedAmountInCents || 0));
    if (data.amountMode === 'fixed_amount' && (Number.isNaN(fixedCents) || fixedCents <= 0)) {
      return { success: false, error: 'O montante fixo por membro deve ser superior a zero.' };
    }

    const now = getNowISOString();
    const lockCheck = isDateInLockedFiscalPeriod(curState.monthlyClosings, now);
    if (lockCheck.locked) {
      return {
        success: false,
        error: `O mês fiscal ${lockCheck.month}/${lockCheck.year} encontra-se encerrado. Solicite a reabertura à Direção para regularizar quotas neste período.`,
      };
    }

    const quotaConfig = resolveQuotaConfig(curState.settings, curState.fees);
    const targetAccount =
      (data.accountId && curState.accounts.find((a) => a.id === data.accountId)) ||
      resolveFeeTargetAccount({
        feeDefinitionId: quotaConfig.activeQuotaFeeId || DEFAULT_QUOTA_FEE_ID,
        fees: curState.fees,
        accounts: curState.accounts,
        settings: curState.settings,
        paymentMethod: data.paymentMethod,
      }) ||
      curState.accounts.find((a) => a.active) ||
      curState.accounts[0];
    if (!targetAccount) {
      return {
        success: false,
        error: 'Conta financeira institucional de destino não encontrada.',
      };
    }

    const feeId = quotaConfig.activeQuotaFeeId || DEFAULT_QUOTA_FEE_ID;
    let quotaFee =
      curState.fees.find((f) => f.id === feeId) ||
      curState.fees.find((f) => f.category === 'quota_diaria') ||
      curState.fees.find((f) => f.category === 'quota_mensal');

    const createdFeeToAdd: FeeDefinition | null = quotaFee
      ? null
      : {
          id: feeId,
          title:
            quotaConfig.frequency === 'mensal'
              ? 'Quota Regular (Mensal)'
              : 'Quota Regular (Cada Domingo)',
          category: quotaConfig.frequency === 'mensal' ? 'quota_mensal' : 'quota_diaria',
          periodicity: quotaConfig.frequency === 'mensal' ? 'mensal' : 'diaria',
          amountInCents: quotaConfig.amountInCents,
          targetCategory: 'todas',
          active: true,
          year: curState.settings.currentYear,
        };
    if (!quotaFee && createdFeeToAdd) {
      quotaFee = createdFeeToAdd;
    }

    const currentYear = curState.settings.currentYear;
    const todayISO = getTodayISODate();
    const accumulatedNumbers = [...curState.receipts.map((r) => r.receiptNumber)];
    const generatedReceipts: PaymentReceipt[] = [];
    let skippedCount = 0;
    let totalAmountInCents = 0;

    for (const memberId of uniqueIds) {
      const member = curState.members.find((m) => m.id === memberId || m.manualNumber === memberId);
      if (!member) {
        skippedCount++;
        continue;
      }

      let paidCents = fixedCents;
      if (data.amountMode === 'debt_balance') {
        const summary = calculateMemberQuotaSummary(
          member,
          quotaConfig,
          curState.fees,
          curState.receipts,
          todayISO,
          curState.quotaWaivers || [],
          curState.quotaExemptions || []
        );
        paidCents = summary.balanceDueInCents;
      }

      if (paidCents <= 0) {
        skippedCount++;
        continue;
      }

      const receiptNumber = generateNextDocumentNumber('REC', currentYear, accumulatedNumbers);
      accumulatedNumbers.push(receiptNumber);

      const receiptSplit = resolveInflowAccountCredits({
        amountInCents: paidCents,
        targetAccountId: targetAccount.id,
        accounts: curState.accounts,
        splitConfig: curState.settings.accountSplitConfig,
      });

      const newReceipt: PaymentReceipt = {
        id: receiptNumber,
        receiptNumber,
        memberId: member.id,
        memberName: member.fullName,
        feeDefinitionId: quotaFee!.id,
        feeTitle: quotaFee!.title,
        periodLabel:
          data.periodLabel?.trim() ||
          `Regularização em Lote (${quotaConfig.frequency === 'domingo' ? 'Domingos' : 'Mensal'} ${currentYear})`,
        amountPaidInCents: paidCents,
        paymentMethod: data.paymentMethod,
        referenceOrProof: data.referenceOrProof?.trim() || undefined,
        treasurerUserId: currentUser.id,
        treasurerName: currentUser.name,
        treasurerRole: currentUser.role,
        paidAt: now,
        status: 'confirmado',
        notes: data.notes?.trim() || `Regularização em lote registada por ${currentUser.name}.`,
        accountId: receiptSplit.primaryAccountId,
        accountName: receiptSplit.primaryAccountName,
        ...(receiptSplit.isSplitApplied ? { splitAllocations: receiptSplit.allocations } : {}),
      };

      generatedReceipts.push(newReceipt);
      totalAmountInCents += paidCents;
    }

    if (generatedReceipts.length === 0) {
      return {
        success: false,
        error: 'Nenhum dos membros selecionados possuía saldo devedor elegível para regularização.',
      };
    }

    commitState(
      (prev) => {
        const allAllocations = generatedReceipts.flatMap((rec) =>
          resolveInflowAccountCredits({
            amountInCents: rec.amountPaidInCents,
            targetAccountId: targetAccount.id,
            accounts: prev.accounts,
            splitConfig: prev.settings.accountSplitConfig,
          }).allocations
        );
        const intermediateState: ClubDatabaseState = {
          ...prev,
          updatedAt: now,
          fees: createdFeeToAdd ? [createdFeeToAdd, ...prev.fees] : prev.fees,
          receipts: [...generatedReceipts, ...prev.receipts],
          accounts: applyCreditsToTreasuryAccounts(prev.accounts, allAllocations),
        };
        const unlocked = unlockConditionedReconfirmationsInState(
          intermediateState,
          generatedReceipts.map((r) => r.memberId),
          currentUser,
          now,
          { receiptNumbers: generatedReceipts.map((r) => r.receiptNumber) }
        );
        return {
          ...intermediateState,
          members: unlocked.members,
          users: unlocked.users,
          enrollmentCertificates: unlocked.enrollmentCertificates,
          notifications: unlocked.notifications,
          auditLogs: unlocked.auditLogs,
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    for (const rec of generatedReceipts) {
      const targetMember = curState.members.find((m) => m.id === rec.memberId);
      const linkedUser = curState.users.find(
        (u) =>
          u.linkedMemberId === rec.memberId ||
          (targetMember?.manualNumber && u.manualNumber === targetMember.manualNumber)
      );
      if (linkedUser) {
        addNotification({
          title: 'Quota Regularizada com Sucesso',
          message: `O recibo ${rec.receiptNumber} no valor de ${formatKz(rec.amountPaidInCents)} foi emitido e creditado na sua conta de quotas.`,
          category: 'financial',
          targetModule: 'member_portal',
          recipientUserId: linkedUser.id,
          targetMemberId: rec.memberId,
          isConfidential: true,
          priority: 'normal',
        });
      }
    }

    logAction(
      'treasury',
      'REGULARIZACAO_QUOTAS_LOTE',
      `Regularização em lote para ${generatedReceipts.length} membro(s) · Total ${formatKz(totalAmountInCents)} (Conta: ${targetAccount.name})`,
      generatedReceipts[0].receiptNumber,
      `${generatedReceipts.length} recibos`
    );

    return {
      success: true,
      count: generatedReceipts.length,
      skippedCount,
      totalAmountInCents,
      receipts: generatedReceipts,
    };
  };

  const waiveMemberQuotaDebt = (data: {
    memberId: string;
    reason: string;
    customAmountInCents?: number;
  }) => {
    if (!can('treasury', 'WAIVE_QUOTA_DEBT') && currentUser.role !== 'admin_tecnico') {
      return {
        success: false,
        error: 'Sem permissão na Grelha de Permissões para zerar dívidas de quotas.',
      };
    }

    const cleanReason = (data.reason || '').trim();
    if (cleanReason.length < 3) {
      return {
        success: false,
        error: 'Indique um motivo ou justificação (mínimo 3 caracteres) para zerar a dívida.',
      };
    }

    const member = state.members.find(
      (m) => m.id === data.memberId || m.manualNumber === data.memberId
    );
    if (!member) {
      return { success: false, error: 'Membro não encontrado para zerar dívida de quota.' };
    }

    const quotaConfig = resolveQuotaConfig(state.settings, state.fees);
    const currentWaivers = state.quotaWaivers || [];
    const summary = calculateMemberQuotaSummary(
      member,
      quotaConfig,
      state.fees,
      state.receipts,
      getTodayISODate(),
      currentWaivers,
      state.quotaExemptions || []
    );

    if (summary.balanceDueInCents <= 0) {
      return {
        success: false,
        error: `${member.fullName} não possui saldo em dívida para zerar.`,
      };
    }

    const targetAmountInCents =
      typeof data.customAmountInCents === 'number' && !Number.isNaN(data.customAmountInCents)
        ? Math.min(summary.balanceDueInCents, Math.max(0, Math.round(data.customAmountInCents)))
        : summary.balanceDueInCents;

    if (targetAmountInCents <= 0) {
      return {
        success: false,
        error: 'O montante a abater/zerar deve ser superior a zero.',
      };
    }

    const currentYear = state.settings.currentYear;
    const cycleYear = Number((quotaConfig.cycleStartDate || '').slice(0, 4)) || currentYear;
    const existingIds = currentWaivers.map((w) => w.id);
    const waiverId = generateNextDocumentNumber('ZRD', currentYear, existingIds);
    const now = getNowISOString();

    const newWaiver: QuotaDebtWaiver = {
      id: waiverId,
      memberId: member.id,
      memberName: member.fullName,
      amountWaivedInCents: targetAmountInCents,
      grossDueAtWaiverInCents: summary.grossDueInCents,
      paidAtWaiverInCents: summary.totalPaidInCents,
      previousBalanceInCents: summary.balanceDueInCents,
      cycleYear,
      reason: cleanReason,
      waivedByUserId: currentUser.id,
      waivedByName: currentUser.name,
      waivedByRole: currentUser.role,
      waivedAt: now,
    };

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'treasury',
      'ZERAR_DIVIDA_QUOTA',
      `Dívida de quotas de ${member.fullName} zerada/abatida em ${formatKz(targetAmountInCents)} (Saldo anterior: ${formatKz(summary.balanceDueInCents)}). Motivo: ${cleanReason}`,
      waiverId,
      member.fullName,
      cleanReason
    );

    const intermediateState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      quotaWaivers: [newWaiver, ...currentWaivers],
      auditLogs: [auditEntry, ...state.auditLogs],
    };
    const unlocked = unlockConditionedReconfirmationsInState(
      intermediateState,
      [member.id],
      currentUser,
      now
    );
    const nextState: ClubDatabaseState = {
      ...intermediateState,
      members: unlocked.members,
      users: unlocked.users,
      enrollmentCertificates: unlocked.enrollmentCertificates,
      notifications: unlocked.notifications,
      auditLogs: unlocked.auditLogs,
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);

    const linkedUser = state.users.find(
      (u) =>
        u.linkedMemberId === member.id ||
        (member.manualNumber && u.manualNumber === member.manualNumber)
    );
    if (linkedUser) {
      addNotification({
        title: 'Dívida de Quotas Zerada',
        message: `A sua dívida de quotas no valor de ${formatKz(targetAmountInCents)} foi zerada/regularizada por ${currentUser.name} (${cleanReason}).`,
        category: 'financial',
        targetModule: 'member_portal',
        recipientUserId: linkedUser.id,
        targetMemberId: member.id,
        isConfidential: true,
        priority: 'normal',
      });
    }

    return { success: true, waiver: newWaiver };
  };

  const waiveAllPendingQuotaDebts = (data: {
    memberIds: string[];
    reason: string;
  }) => {
    if (!can('treasury', 'WAIVE_QUOTA_DEBT') && currentUser.role !== 'admin_tecnico') {
      return {
        success: false,
        count: 0,
        totalWaivedInCents: 0,
        error: 'Sem permissão na Grelha de Permissões para zerar dívidas de quotas.',
      };
    }

    const cleanReason = (data.reason || '').trim();
    if (cleanReason.length < 3) {
      return {
        success: false,
        count: 0,
        totalWaivedInCents: 0,
        error: 'Indique um motivo ou justificação (mínimo 3 caracteres) para zerar as dívidas.',
      };
    }

    const quotaConfig = resolveQuotaConfig(state.settings, state.fees);
    const currentWaivers = [...(state.quotaWaivers || [])];
    const currentYear = state.settings.currentYear;
    const cycleYear = Number((quotaConfig.cycleStartDate || '').slice(0, 4)) || currentYear;
    const today = getTodayISODate();
    const now = getNowISOString();

    const targetIdsSet = new Set(data.memberIds);
    const newWaivers: QuotaDebtWaiver[] = [];
    const trackingIds = currentWaivers.map((w) => w.id);
    let totalWaivedInCents = 0;

    for (const member of state.members) {
      if (!targetIdsSet.has(member.id)) continue;
      const summary = calculateMemberQuotaSummary(
        member,
        quotaConfig,
        state.fees,
        state.receipts,
        today,
        currentWaivers,
        state.quotaExemptions || []
      );
      if (summary.balanceDueInCents <= 0) continue;

      const waiverId = generateNextDocumentNumber('ZRD', currentYear, trackingIds);
      trackingIds.push(waiverId);

      const waiver: QuotaDebtWaiver = {
        id: waiverId,
        memberId: member.id,
        memberName: member.fullName,
        amountWaivedInCents: summary.balanceDueInCents,
        grossDueAtWaiverInCents: summary.grossDueInCents,
        paidAtWaiverInCents: summary.totalPaidInCents,
        previousBalanceInCents: summary.balanceDueInCents,
        cycleYear,
        reason: cleanReason,
        waivedByUserId: currentUser.id,
        waivedByName: currentUser.name,
        waivedByRole: currentUser.role,
        waivedAt: now,
      };
      newWaivers.push(waiver);
      totalWaivedInCents += summary.balanceDueInCents;
    }

    if (newWaivers.length === 0) {
      return {
        success: false,
        count: 0,
        totalWaivedInCents: 0,
        error: 'Nenhum membro selecionado possui saldo em dívida para zerar.',
      };
    }

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'treasury',
      'ZERAR_DIVIDA_QUOTA_EM_LOTE',
      `Dívida de quotas zerada em lote para ${newWaivers.length} membro(s), totalizando ${formatKz(totalWaivedInCents)}. Motivo: ${cleanReason}`,
      newWaivers[0].id,
      `${newWaivers.length} membros`,
      cleanReason
    );

    const intermediateState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      quotaWaivers: [...newWaivers, ...currentWaivers],
      auditLogs: [auditEntry, ...state.auditLogs],
    };
    const unlocked = unlockConditionedReconfirmationsInState(
      intermediateState,
      newWaivers.map((w) => w.memberId),
      currentUser,
      now
    );
    const nextState: ClubDatabaseState = {
      ...intermediateState,
      members: unlocked.members,
      users: unlocked.users,
      enrollmentCertificates: unlocked.enrollmentCertificates,
      notifications: unlocked.notifications,
      auditLogs: unlocked.auditLogs,
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);

    return {
      success: true,
      count: newWaivers.length,
      totalWaivedInCents,
    };
  };

  const reverseQuotaDebtWaiver = (waiverId: string, reason: string) => {
    if (!can('treasury', 'WAIVE_QUOTA_DEBT') && currentUser.role !== 'admin_tecnico') {
      return {
        success: false,
        error: 'Sem permissão para reverter anulações/isenções de dívida de quotas.',
      };
    }

    const cleanReason = (reason || '').trim();
    if (cleanReason.length < 3) {
      return {
        success: false,
        error: 'Indique o motivo da reversão (mínimo 3 caracteres).',
      };
    }

    const currentWaivers = state.quotaWaivers || [];
    const target = currentWaivers.find((w) => w.id === waiverId);
    if (!target) {
      return { success: false, error: 'Registo de dívida zerada não encontrado.' };
    }
    if (target.isReversed) {
      return { success: false, error: 'Este registo já foi revertido anteriormente.' };
    }

    const now = getNowISOString();
    const updatedWaivers = currentWaivers.map((w) =>
      w.id === waiverId
        ? {
            ...w,
            isReversed: true,
            reversalReason: cleanReason,
            reversedAt: now,
            reversedByUserId: currentUser.id,
            reversedByName: currentUser.name,
          }
        : w
    );

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'treasury',
      'REVERSAO_DIVIDA_ZERADA',
      `Revertida a isenção/zero de dívida ${waiverId} de ${target.memberName} (${formatKz(target.amountWaivedInCents)}). Motivo: ${cleanReason}`,
      waiverId,
      target.memberName,
      cleanReason
    );

    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      quotaWaivers: updatedWaivers,
      auditLogs: [auditEntry, ...state.auditLogs],
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);

    return { success: true };
  };

  const createQuotaAgreement = (data: {
    memberId: string;
    installmentsCount: number;
    frequency: QuotaAgreementFrequency;
    firstDueDate: string;
    agreedTotalInCents?: number;
    notes?: string;
  }): { success: boolean; agreement?: QuotaPaymentAgreement; error?: string } => {
    const curState = stateRef.current;
    const isTreasuryActor = canRegularizeQuotas(
      currentUser.role,
      curState.settings.viceTreasurerConfig,
      curState.settings.permissionsMatrix
    );
    const linkedMember = getStrictLinkedMember(currentUser, curState.members);
    const isOwnPortalActor =
      can('member_portal', 'VIEW') && linkedMember && linkedMember.id === data.memberId;

    if (!isTreasuryActor && !isOwnPortalActor) {
      return {
        success: false,
        error: 'Sem permissão para criar ou propor acordo de pagamento parcelado.',
      };
    }

    const targetMember = curState.members.find((m) => m.id === data.memberId);
    if (!targetMember) {
      return { success: false, error: 'Membro não encontrado.' };
    }

    const existingAgreements = curState.quotaAgreements || [];
    const activeOrProposed = getActiveOrProposedAgreementForMember(existingAgreements, targetMember.id);
    if (activeOrProposed) {
      return {
        success: false,
        error:
          activeOrProposed.status === 'proposto'
            ? `Já existe uma proposta de acordo pendente (${activeOrProposed.id}) para este membro.`
            : `Este membro já possui um acordo parcelado ativo (${activeOrProposed.id}).`,
      };
    }

    const todayISO = getTodayISODate();
    const quotaConfig = resolveQuotaConfig(curState.settings, curState.fees);
    const summary = calculateMemberQuotaSummary(
      targetMember,
      quotaConfig,
      curState.fees,
      curState.receipts,
      todayISO,
      curState.quotaWaivers || [],
      curState.quotaExemptions || []
    );

    if (summary.balanceDueInCents <= 0) {
      return {
        success: false,
        error: 'Este membro não possui saldo de quotas em dívida para parcelar.',
      };
    }

    const count = Math.round(Number(data.installmentsCount || 0));
    if (!Number.isFinite(count) || count < 2 || count > 24) {
      return { success: false, error: 'O número de parcelas deve estar entre 2 e 24.' };
    }

    const agreedTotal =
      typeof data.agreedTotalInCents === 'number' && data.agreedTotalInCents > 0
        ? Math.round(data.agreedTotalInCents)
        : summary.balanceDueInCents;

    if (agreedTotal <= 0 || agreedTotal > summary.balanceDueInCents) {
      return {
        success: false,
        error: `O valor acordado deve ser superior a 0 Kz e não pode exceder a dívida atual (${formatKz(summary.balanceDueInCents)}).`,
      };
    }

    const cleanFirstDueDate = String(data.firstDueDate || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanFirstDueDate)) {
      return { success: false, error: 'Indique uma data válida para o 1.º vencimento.' };
    }

    const now = getNowISOString();
    const currentYear = curState.settings.currentYear || getAngolaCurrentYear();
    const agreementId = generateNextDocumentNumber(
      'ACQ',
      currentYear,
      existingAgreements.map((a) => a.id)
    );
    const installments = generateQuotaInstallmentSchedule({
      agreementId,
      totalAmountInCents: agreedTotal,
      installmentsCount: count,
      frequency: data.frequency,
      firstDueDate: cleanFirstDueDate,
    });

    const isDirectTreasury = isTreasuryActor;
    const newAgreement: QuotaPaymentAgreement = {
      id: agreementId,
      memberId: targetMember.id,
      memberName: targetMember.fullName,
      memberManualNumber: targetMember.manualNumber,
      totalDebtSnapshotInCents: summary.balanceDueInCents,
      agreedTotalInCents: agreedTotal,
      installmentsCount: count,
      frequency: data.frequency,
      firstDueDate: cleanFirstDueDate,
      installments,
      status: isDirectTreasury ? 'ativo' : 'proposto',
      origin: isDirectTreasury ? 'tesouraria' : 'portal_membro',
      ...(data.notes?.trim() ? { notes: data.notes.trim() } : {}),
      createdByUserId: currentUser.id,
      createdByName: currentUser.name,
      createdByRole: currentUser.role,
      createdAt: now,
      ...(isDirectTreasury
        ? {
            approvedByUserId: currentUser.id,
            approvedByName: currentUser.name,
            approvedAt: now,
          }
        : {}),
      updatedAt: now,
    };

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        quotaAgreements: [newAgreement, ...(prev.quotaAgreements || [])],
      }),
      { saveLocal: true, pushCloud: true }
    );

    if (isDirectTreasury) {
      const targetUser = curState.users.find(
        (u) =>
          u.linkedMemberId === targetMember.id ||
          (targetMember.manualNumber && u.manualNumber === targetMember.manualNumber)
      );
      if (targetUser) {
        addNotification({
          title: 'Acordo de Pagamento Parcelado Ativado',
          message: `A Tesouraria registou o acordo ${agreementId} em ${count}x (${formatKz(agreedTotal)}). A 1.ª parcela vence em ${formatDateAO(cleanFirstDueDate)}.`,
          category: 'financial',
          targetModule: 'member_portal',
          recipientUserId: targetUser.id,
          targetMemberId: targetMember.id,
          isConfidential: true,
          priority: 'normal',
        });
      }
      logAction(
        'treasury',
        'CRIACAO_ACORDO_PARCELADO',
        `Acordo ${agreementId} criado para ${targetMember.fullName} (${count}x de ${data.frequency}, total ${formatKz(agreedTotal)})`,
        agreementId,
        targetMember.fullName
      );
    } else {
      addNotification({
        title: 'Proposta de Acordo Parcelado Submetida',
        message: `${targetMember.fullName} (${targetMember.manualNumber}) propôs parcelar ${formatKz(agreedTotal)} em ${count}x (${data.frequency}).`,
        category: 'financial',
        targetModule: 'treasury',
        targetId: agreementId,
        recipientRoles: ['tesoureiro', 'vice_tesoureiro'],
        isConfidential: true,
        priority: 'alta',
      });
      logAction(
        'member_portal',
        'PROPOSTA_ACORDO_PARCELADO',
        `${targetMember.fullName} propôs acordo parcelado ${agreementId} (${count}x · ${formatKz(agreedTotal)})`,
        agreementId,
        targetMember.fullName
      );
    }

    return { success: true, agreement: newAgreement };
  };

  const approveQuotaAgreementProposal = (
    agreementId: string,
    notes?: string
  ): { success: boolean; agreement?: QuotaPaymentAgreement; error?: string } => {
    const curState = stateRef.current;
    if (
      !canRegularizeQuotas(
        currentUser.role,
        curState.settings.viceTreasurerConfig,
        curState.settings.permissionsMatrix
      )
    ) {
      return {
        success: false,
        error: 'Apenas a Tesouraria ou perfis autorizados podem aprovar propostas de acordo.',
      };
    }

    const existing = (curState.quotaAgreements || []).find((a) => a.id === agreementId);
    if (!existing) return { success: false, error: 'Acordo parcelado não encontrado.' };
    if (existing.status !== 'proposto') {
      return { success: false, error: 'Apenas acordos com estado Proposto podem ser aprovados.' };
    }

    const now = getNowISOString();
    const updatedAgreement: QuotaPaymentAgreement = {
      ...existing,
      status: 'ativo',
      approvedByUserId: currentUser.id,
      approvedByName: currentUser.name,
      approvedAt: now,
      ...(notes?.trim() ? { notes: notes.trim() } : {}),
      updatedAt: now,
    };

    commitState(
      (prev) => {
        const intermediateState: ClubDatabaseState = {
          ...prev,
          updatedAt: now,
          quotaAgreements: (prev.quotaAgreements || []).map((a) =>
            a.id === agreementId ? updatedAgreement : a
          ),
        };
        const unlocked = unlockConditionedReconfirmationsInState(
          intermediateState,
          [existing.memberId],
          currentUser,
          now
        );
        return {
          ...intermediateState,
          members: unlocked.members,
          users: unlocked.users,
          enrollmentCertificates: unlocked.enrollmentCertificates,
          notifications: unlocked.notifications,
          auditLogs: unlocked.auditLogs,
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    const linkedUser = curState.users.find((u) => u.linkedMemberId === existing.memberId);
    if (linkedUser) {
      addNotification({
        title: 'Acordo de Pagamento Parcelado Aprovado',
        message: `A Tesouraria aprovou o seu acordo ${existing.id} (${existing.installmentsCount}x · ${formatKz(existing.agreedTotalInCents)}). Já pode reportar as parcelas no Portal.`,
        category: 'financial',
        targetModule: 'member_portal',
        recipientUserId: linkedUser.id,
        targetMemberId: existing.memberId,
        isConfidential: true,
        priority: 'normal',
      });
    }

    logAction(
      'treasury',
      'APROVACAO_ACORDO_PARCELADO',
      `Proposta de acordo ${existing.id} (${existing.memberName}) aprovada por ${currentUser.name}`,
      existing.id,
      existing.memberName
    );

    return { success: true, agreement: updatedAgreement };
  };

  const rejectQuotaAgreementProposal = (
    agreementId: string,
    reason: string
  ): { success: boolean; error?: string } => {
    const curState = stateRef.current;
    if (
      !canRegularizeQuotas(
        currentUser.role,
        curState.settings.viceTreasurerConfig,
        curState.settings.permissionsMatrix
      )
    ) {
      return {
        success: false,
        error: 'Apenas a Tesouraria ou perfis autorizados podem recusar propostas de acordo.',
      };
    }

    const cleanReason = (reason || '').trim();
    if (cleanReason.length < 3) {
      return { success: false, error: 'Indique o motivo da recusa (mínimo 3 caracteres).' };
    }

    const existing = (curState.quotaAgreements || []).find((a) => a.id === agreementId);
    if (!existing) return { success: false, error: 'Acordo parcelado não encontrado.' };
    if (existing.status !== 'proposto') {
      return { success: false, error: 'Apenas acordos propostos podem ser recusados.' };
    }

    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        quotaAgreements: (prev.quotaAgreements || []).map((a) =>
          a.id === agreementId
            ? {
                ...a,
                status: 'rejeitado',
                rejectedByUserId: currentUser.id,
                rejectedByName: currentUser.name,
                rejectedAt: now,
                rejectionReason: cleanReason,
                updatedAt: now,
              }
            : a
        ),
      }),
      { saveLocal: true, pushCloud: true }
    );

    const linkedUser = curState.users.find((u) => u.linkedMemberId === existing.memberId);
    if (linkedUser) {
      addNotification({
        title: 'Proposta de Acordo Parcelado Recusada',
        message: `A proposta ${existing.id} foi recusada pela Tesouraria. Motivo: ${cleanReason}`,
        category: 'financial',
        targetModule: 'member_portal',
        recipientUserId: linkedUser.id,
        targetMemberId: existing.memberId,
        isConfidential: true,
        priority: 'alta',
      });
    }

    logAction(
      'treasury',
      'RECUSA_ACORDO_PARCELADO',
      `Proposta de acordo ${existing.id} (${existing.memberName}) recusada. Motivo: ${cleanReason}`,
      existing.id,
      existing.memberName,
      cleanReason
    );

    return { success: true };
  };

  const payQuotaAgreementInstallment = (data: {
    agreementId: string;
    installmentId?: string;
    installmentNumber?: number;
    amountPaidInCents?: number;
    paymentMethod: PaymentReceipt['paymentMethod'];
    accountId?: string;
    referenceOrProof?: string;
    notes?: string;
  }): {
    success: boolean;
    receipt?: PaymentReceipt;
    agreement?: QuotaPaymentAgreement;
    error?: string;
  } => {
    const curState = stateRef.current;
    if (
      !canRegularizeQuotas(
        currentUser.role,
        curState.settings.viceTreasurerConfig,
        curState.settings.permissionsMatrix
      )
    ) {
      return {
        success: false,
        error: 'Sem permissão na Tesouraria para receber parcelas de acordos.',
      };
    }

    const agreement = (curState.quotaAgreements || []).find((a) => a.id === data.agreementId);
    if (!agreement) return { success: false, error: 'Acordo parcelado não encontrado.' };
    if (agreement.status !== 'ativo') {
      return { success: false, error: 'Este acordo não está ativo para recebimento.' };
    }

    const targetInst =
      agreement.installments.find(
        (i: QuotaInstallment) =>
          i.status !== 'pago' &&
          ((data.installmentId && i.id === data.installmentId) ||
            (data.installmentNumber !== undefined && i.installmentNumber === data.installmentNumber))
      ) || agreement.installments.find((i: QuotaInstallment) => i.status !== 'pago');

    if (!targetInst) {
      return { success: false, error: 'Não existem parcelas pendentes neste acordo.' };
    }

    const paidCents = Math.round(Number(data.amountPaidInCents || targetInst.amountInCents));
    if (!Number.isFinite(paidCents) || paidCents <= 0) {
      return { success: false, error: 'O valor da parcela deve ser superior a zero.' };
    }

    const now = getNowISOString();
    const lockCheck = isDateInLockedFiscalPeriod(curState.monthlyClosings, now);
    if (lockCheck.locked) {
      return {
        success: false,
        error: `O mês fiscal ${lockCheck.month}/${lockCheck.year} encontra-se encerrado. Solicite a reabertura à Direção.`,
      };
    }

    const quotaConfig = resolveQuotaConfig(curState.settings, curState.fees);
    const feeId = quotaConfig.activeQuotaFeeId || DEFAULT_QUOTA_FEE_ID;
    let quotaFee =
      curState.fees.find((f) => f.id === feeId) ||
      curState.fees.find((f) => f.category === 'quota_diaria') ||
      curState.fees.find((f) => f.category === 'quota_mensal');

    const createdFeeToAdd: FeeDefinition | null = quotaFee
      ? null
      : {
          id: feeId,
          title:
            quotaConfig.frequency === 'mensal'
              ? 'Quota Regular (Mensal)'
              : 'Quota Regular (Cada Domingo)',
          category: quotaConfig.frequency === 'mensal' ? 'quota_mensal' : 'quota_diaria',
          periodicity: quotaConfig.frequency === 'mensal' ? 'mensal' : 'diaria',
          amountInCents: quotaConfig.amountInCents,
          targetCategory: 'todas',
          active: true,
          year: curState.settings.currentYear,
        };
    if (!quotaFee && createdFeeToAdd) {
      quotaFee = createdFeeToAdd;
    }

    const targetAccount =
      (data.accountId && curState.accounts.find((a) => a.id === data.accountId)) ||
      resolveFeeTargetAccount({
        feeDefinitionId: quotaFee?.id || feeId,
        fees: curState.fees,
        accounts: curState.accounts,
        settings: curState.settings,
        paymentMethod: data.paymentMethod,
      }) ||
      curState.accounts.find((a) => a.active) ||
      curState.accounts[0];
    if (!targetAccount) {
      return {
        success: false,
        error: 'Conta financeira institucional de destino não encontrada.',
      };
    }

    const currentYear = curState.settings.currentYear || getAngolaCurrentYear();
    const receiptNumber = generateNextDocumentNumber(
      'REC',
      currentYear,
      curState.receipts.map((r) => r.receiptNumber)
    );
    const splitResolution = resolveInflowAccountCredits({
      amountInCents: paidCents,
      targetAccountId: targetAccount.id,
      accounts: curState.accounts,
      splitConfig: curState.settings.accountSplitConfig,
    });

    const newReceipt: PaymentReceipt = {
      id: receiptNumber,
      receiptNumber,
      memberId: agreement.memberId,
      memberName: agreement.memberName,
      feeDefinitionId: quotaFee!.id,
      feeTitle: quotaFee!.title,
      periodLabel: `Acordo ${agreement.id} · Parcela ${targetInst.installmentNumber}/${agreement.installmentsCount}`,
      amountPaidInCents: paidCents,
      paymentMethod: data.paymentMethod,
      referenceOrProof: data.referenceOrProof?.trim() || undefined,
      treasurerUserId: currentUser.id,
      treasurerName: currentUser.name,
      treasurerRole: currentUser.role,
      paidAt: now,
      status: 'confirmado',
      notes:
        data.notes?.trim() ||
        `Recebimento da Parcela ${targetInst.installmentNumber}/${agreement.installmentsCount} do acordo ${agreement.id}.`,
      accountId: splitResolution.primaryAccountId,
      accountName: splitResolution.primaryAccountName,
      ...(splitResolution.isSplitApplied ? { splitAllocations: splitResolution.allocations } : {}),
      quotaAgreementId: agreement.id,
      quotaInstallmentId: targetInst.id,
      quotaInstallmentNumber: targetInst.installmentNumber,
    };

    const updatedAgreement = settleAgreementInstallment({
      agreement,
      installmentId: targetInst.id,
      installmentNumber: targetInst.installmentNumber,
      paidAt: now,
      paidAmountInCents: paidCents,
      paymentMethod: data.paymentMethod,
      receiptId: newReceipt.id,
      notes: data.notes?.trim(),
    });

    commitState(
      (prev) => {
        const liveSplit = resolveInflowAccountCredits({
          amountInCents: paidCents,
          targetAccountId: targetAccount.id,
          accounts: prev.accounts,
          splitConfig: prev.settings.accountSplitConfig,
        });
        const updatedAccounts = applyCreditsToTreasuryAccounts(prev.accounts, liveSplit.allocations);
        const nextFees = createdFeeToAdd ? [createdFeeToAdd, ...prev.fees] : prev.fees;
        const intermediateState: ClubDatabaseState = {
          ...prev,
          updatedAt: now,
          fees: nextFees,
          receipts: [newReceipt, ...prev.receipts],
          accounts: updatedAccounts,
          quotaAgreements: (prev.quotaAgreements || []).map((a) =>
            a.id === agreement.id ? updatedAgreement : a
          ),
        };
        const unlocked = unlockConditionedReconfirmationsInState(
          intermediateState,
          [agreement.memberId],
          currentUser,
          now,
          { receiptNumbers: [newReceipt.receiptNumber] }
        );
        return {
          ...intermediateState,
          members: unlocked.members,
          users: unlocked.users,
          enrollmentCertificates: unlocked.enrollmentCertificates,
          notifications: unlocked.notifications,
          auditLogs: unlocked.auditLogs,
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    const linkedUser = curState.users.find((u) => u.linkedMemberId === agreement.memberId);
    if (linkedUser) {
      addNotification({
        title:
          updatedAgreement.status === 'concluido'
            ? 'Acordo Parcelado Concluído (100% Liquidado)'
            : `Parcela ${targetInst.installmentNumber}/${agreement.installmentsCount} Confirmada`,
        message:
          updatedAgreement.status === 'concluido'
            ? `Recibo ${receiptNumber} (${formatKz(paidCents)}) emitido e o seu acordo ${agreement.id} foi integralmente quitado!`
            : `Recibo ${receiptNumber} (${formatKz(paidCents)}) emitido para a Parcela ${targetInst.installmentNumber}/${agreement.installmentsCount} do acordo ${agreement.id}.`,
        category: 'financial',
        targetModule: 'member_portal',
        recipientUserId: linkedUser.id,
        targetMemberId: agreement.memberId,
        isConfidential: true,
        priority: 'normal',
      });
    }

    logAction(
      'treasury',
      'PAGAMENTO_PARCELA_ACORDO',
      `Parcela ${targetInst.installmentNumber}/${agreement.installmentsCount} do acordo ${agreement.id} (${agreement.memberName}) recebida (${formatKz(paidCents)}) · Recibo ${receiptNumber}`,
      agreement.id,
      agreement.memberName
    );

    return { success: true, receipt: newReceipt, agreement: updatedAgreement };
  };

  const cancelQuotaAgreement = (
    agreementId: string,
    reason: string
  ): { success: boolean; error?: string } => {
    const curState = stateRef.current;
    const existing = (curState.quotaAgreements || []).find((a) => a.id === agreementId);
    if (!existing) return { success: false, error: 'Acordo parcelado não encontrado.' };

    const isTreasuryActor = canRegularizeQuotas(
      currentUser.role,
      curState.settings.viceTreasurerConfig,
      curState.settings.permissionsMatrix
    );
    const linkedMember = getStrictLinkedMember(currentUser, curState.members);
    const isMemberWithdrawingProposal =
      existing.status === 'proposto' &&
      linkedMember &&
      linkedMember.id === existing.memberId;

    if (!isTreasuryActor && !isMemberWithdrawingProposal) {
      return {
        success: false,
        error: 'Sem permissão para cancelar este acordo parcelado.',
      };
    }

    if (existing.status === 'concluido' || existing.status === 'cancelado') {
      return { success: false, error: 'Este acordo já foi concluído ou cancelado.' };
    }

    const cleanReason = (reason || '').trim();
    if (cleanReason.length < 3) {
      return { success: false, error: 'Indique o motivo do cancelamento (mínimo 3 caracteres).' };
    }

    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        quotaAgreements: (prev.quotaAgreements || []).map((a) =>
          a.id === agreementId
            ? {
                ...a,
                status: 'cancelado',
                cancelledByUserId: currentUser.id,
                cancelledByName: currentUser.name,
                cancelledAt: now,
                cancellationReason: cleanReason,
                updatedAt: now,
              }
            : a
        ),
      }),
      { saveLocal: true, pushCloud: true }
    );

    if (isTreasuryActor) {
      const linkedUser = curState.users.find((u) => u.linkedMemberId === existing.memberId);
      if (linkedUser) {
        addNotification({
          title: 'Acordo Parcelado Cancelado',
          message: `O acordo ${existing.id} foi cancelado pela Tesouraria. Motivo: ${cleanReason}`,
          category: 'financial',
          targetModule: 'member_portal',
          recipientUserId: linkedUser.id,
          targetMemberId: existing.memberId,
          isConfidential: true,
          priority: 'alta',
        });
      }
    }

    logAction(
      isTreasuryActor ? 'treasury' : 'member_portal',
      'CANCELAMENTO_ACORDO_PARCELADO',
      `Acordo ${existing.id} (${existing.memberName}) cancelado por ${currentUser.name}. Motivo: ${cleanReason}`,
      existing.id,
      existing.memberName,
      cleanReason
    );

    return { success: true };
  };

  const createQuotaExemption = (data: {
    memberId: string;
    kind: QuotaExemptionKind;
    discountPercent?: number;
    customUnitAmountInCents?: number;
    startDate: string;
    endDate: string;
    reason: string;
    sponsorName?: string;
    notes?: string;
  }): { success: boolean; exemption?: MemberQuotaExemption; error?: string } => {
    const curState = stateRef.current;
    if (
      !hasManageQuotaExemptionsPermission(
        currentUser.role,
        curState.settings.permissionsMatrix
      )
    ) {
      return {
        success: false,
        error: 'Sem permissão na Tesouraria/Direção para conceder bolsas ou isenções temporárias.',
      };
    }

    const member = curState.members.find(
      (m) => m.id === data.memberId || m.manualNumber === data.memberId
    );
    if (!member) {
      return { success: false, error: 'Membro não encontrado para atribuir bolsa ou isenção.' };
    }

    const startDate = String(data.startDate || '').slice(0, 10);
    const endDate = String(data.endDate || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      return { success: false, error: 'Indique datas válidas (início e término) para a vigência da bolsa/isenção.' };
    }
    if (endDate < startDate) {
      return { success: false, error: 'A data de término não pode ser anterior à data de início.' };
    }

    const cleanReason = (data.reason || '').trim();
    if (cleanReason.length < 3) {
      return { success: false, error: 'Indique o motivo ou fundamentação (mínimo 3 caracteres).' };
    }

    if (data.kind === 'desconto_percentual') {
      const pct = Number(data.discountPercent);
      if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
        return { success: false, error: 'O desconto percentual deve situar-se entre 1% e 100%.' };
      }
    }
    if (data.kind === 'valor_fixo') {
      const val = Math.round(Number(data.customUnitAmountInCents));
      if (!Number.isFinite(val) || val < 0) {
        return { success: false, error: 'Indique um valor unitário fixo válido em Kwanzas.' };
      }
    }

    const now = getNowISOString();
    const currentYear = curState.settings.currentYear || getAngolaCurrentYear();
    const existingExemptions = curState.quotaExemptions || [];
    const exemptionId = generateNextDocumentNumber(
      'BLQ',
      currentYear,
      existingExemptions.map((ex) => ex.id)
    );

    const newExemption: MemberQuotaExemption = {
      id: exemptionId,
      memberId: member.id,
      memberName: member.fullName,
      memberManualNumber: member.manualNumber,
      kind: data.kind,
      ...(data.discountPercent !== undefined ? { discountPercent: Number(data.discountPercent) } : {}),
      ...(data.customUnitAmountInCents !== undefined
        ? { customUnitAmountInCents: Math.max(0, Math.round(data.customUnitAmountInCents)) }
        : {}),
      startDate,
      endDate,
      reason: cleanReason,
      ...(data.sponsorName?.trim() ? { sponsorOrProgram: data.sponsorName.trim() } : {}),
      ...(data.notes?.trim() ? { notes: data.notes.trim() } : {}),
      status: 'ativa',
      createdByUserId: currentUser.id,
      createdByName: currentUser.name,
      createdByRole: currentUser.role,
      createdAt: now,
      updatedAt: now,
    };

    const kindLabel = QUOTA_EXEMPTION_KIND_LABELS[data.kind] || data.kind;
    commitState(
      (prev) => {
        const intermediateState: ClubDatabaseState = {
          ...prev,
          updatedAt: now,
          quotaExemptions: [newExemption, ...(prev.quotaExemptions || [])],
        };
        const unlocked = unlockConditionedReconfirmationsInState(
          intermediateState,
          [member.id],
          currentUser,
          now
        );
        return {
          ...intermediateState,
          members: unlocked.members,
          users: unlocked.users,
          enrollmentCertificates: unlocked.enrollmentCertificates,
          notifications: unlocked.notifications,
          auditLogs: unlocked.auditLogs,
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    const linkedUser = curState.users.find(
      (u) =>
        u.linkedMemberId === member.id ||
        (member.manualNumber && u.manualNumber === member.manualNumber)
    );
    if (linkedUser) {
      addNotification({
        title: `${kindLabel} Atribuída`,
        message: `Foi registada na sua ficha uma ${kindLabel} (${exemptionId}) válida de ${formatDateAO(startDate)} a ${formatDateAO(endDate)}.`,
        category: 'financial',
        targetModule: 'member_portal',
        recipientUserId: linkedUser.id,
        targetMemberId: member.id,
        isConfidential: true,
        priority: 'normal',
      });
    }

    logAction(
      'treasury',
      'CONCESSAO_BOLSA_ISENCAO',
      `${kindLabel} (${exemptionId}) atribuída a ${member.fullName} (${formatDateAO(startDate)} a ${formatDateAO(endDate)}). Motivo: ${cleanReason}`,
      exemptionId,
      member.fullName,
      cleanReason
    );

    return { success: true, exemption: newExemption };
  };

  const revokeQuotaExemption = (
    exemptionId: string,
    reason: string
  ): { success: boolean; error?: string } => {
    const curState = stateRef.current;
    if (
      !hasManageQuotaExemptionsPermission(
        currentUser.role,
        curState.settings.permissionsMatrix
      )
    ) {
      return {
        success: false,
        error: 'Sem permissão na Tesouraria/Direção para revogar bolsas ou isenções temporárias.',
      };
    }

    const existing = (curState.quotaExemptions || []).find((ex) => ex.id === exemptionId);
    if (!existing) {
      return { success: false, error: 'Registo de bolsa/isenção não encontrado.' };
    }
    if (existing.status !== 'ativa') {
      return { success: false, error: 'Apenas bolsas/isenções ativas podem ser revogadas.' };
    }

    const cleanReason = (reason || '').trim();
    if (cleanReason.length < 3) {
      return { success: false, error: 'Indique o motivo da revogação (mínimo 3 caracteres).' };
    }

    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        quotaExemptions: (prev.quotaExemptions || []).map((ex) =>
          ex.id === exemptionId
            ? {
                ...ex,
                status: 'revogada' as const,
                revokedByUserId: currentUser.id,
                revokedByName: currentUser.name,
                revokedAt: now,
                revocationReason: cleanReason,
                updatedAt: now,
              }
            : ex
        ),
      }),
      { saveLocal: true, pushCloud: true }
    );

    const linkedUser = curState.users.find((u) => u.linkedMemberId === existing.memberId);
    if (linkedUser) {
      addNotification({
        title: 'Bolsa / Isenção Revogada',
        message: `A sua bolsa/isenção (${existing.id}) foi encerrada em ${formatDateAO(now)}. Motivo: ${cleanReason}`,
        category: 'financial',
        targetModule: 'member_portal',
        recipientUserId: linkedUser.id,
        targetMemberId: existing.memberId,
        isConfidential: true,
        priority: 'normal',
      });
    }

    logAction(
      'treasury',
      'REVOGACAO_BOLSA_ISENCAO',
      `Bolsa/Isenção ${existing.id} (${existing.memberName}) revogada por ${currentUser.name}. Motivo: ${cleanReason}`,
      existing.id,
      existing.memberName,
      cleanReason
    );

    return { success: true };
  };

  const requestTemporaryLeave = (data: {
    memberId: string;
    category: TemporaryLeaveCategory;
    startDate: string;
    endDate: string;
    reason: string;
    notes?: string;
    attachmentFileName?: string;
    attachmentBase64?: string;
    pauseQuotasRequested?: boolean;
    autoApproveIfAllowed?: boolean;
  }): {
    success: boolean;
    leave?: MemberTemporaryLeave;
    exemption?: MemberQuotaExemption;
    error?: string;
  } => {
    const curState = stateRef.current;
    if (
      !hasRequestTemporaryLeavePermission(
        currentUser.role,
        curState.settings.permissionsMatrix
      )
    ) {
      return {
        success: false,
        error: 'Sem permissão na Secretaria/Direção para registar licenças temporárias.',
      };
    }

    const member = curState.members.find(
      (m) => m.id === data.memberId || m.manualNumber === data.memberId
    );
    if (!member) {
      return { success: false, error: 'Membro não encontrado para registar licença temporária.' };
    }

    const startDate = String(data.startDate || '').slice(0, 10);
    const endDate = String(data.endDate || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      return { success: false, error: 'Indique datas válidas de início e término para a licença.' };
    }
    if (endDate < startDate) {
      return { success: false, error: 'A data de término não pode ser anterior à data de início.' };
    }

    const cleanReason = (data.reason || '').trim();
    if (cleanReason.length < 3) {
      return { success: false, error: 'Indique o motivo/justificação da licença (mínimo 3 caracteres).' };
    }

    const overlapping = hasOverlappingTemporaryLeave(
      curState.temporaryLeaves,
      member,
      startDate,
      endDate
    );
    if (overlapping) {
      return {
        success: false,
        error: `Já existe uma licença (${overlapping.id}) ativa ou pendente para ${member.fullName} entre ${formatDateAO(overlapping.startDate)} e ${formatDateAO(overlapping.endDate)}.`,
      };
    }

    const pauseQuotasRequested = data.pauseQuotasRequested !== false;
    const canApproveDirectly =
      hasApproveTemporaryLeavePermission(currentUser.role, curState.settings.permissionsMatrix) &&
      Boolean(data.autoApproveIfAllowed);

    const now = getNowISOString();
    const currentYear = curState.settings.currentYear || getAngolaCurrentYear();
    const leaveId = generateNextDocumentNumber(
      'LIC',
      currentYear,
      (curState.temporaryLeaves || []).map((lv) => lv.id)
    );

    const initialStatus = !pauseQuotasRequested
      ? 'aprovada'
      : canApproveDirectly
      ? 'aprovada'
      : 'pendente_tesouraria';

    let newLeave: MemberTemporaryLeave = {
      id: leaveId,
      memberId: member.id,
      memberName: member.fullName,
      memberManualNumber: member.manualNumber,
      category: data.category,
      startDate,
      endDate,
      reason: cleanReason,
      ...(data.notes?.trim() ? { notes: data.notes.trim() } : {}),
      ...(data.attachmentFileName?.trim() && data.attachmentBase64?.trim()
        ? {
            attachmentFileName: data.attachmentFileName.trim(),
            attachmentBase64: data.attachmentBase64.trim(),
          }
        : {}),
      pauseQuotasRequested,
      status: initialStatus,
      requestedByUserId: currentUser.id,
      requestedByName: currentUser.name,
      requestedByRole: currentUser.role,
      requestedAt: now,
      ...(initialStatus === 'aprovada'
        ? {
            reviewedByUserId: currentUser.id,
            reviewedByName: currentUser.name,
            reviewedByRole: currentUser.role,
            reviewedAt: now,
            reviewNote: pauseQuotasRequested
              ? 'Aprovada automaticamente na criação com pausa de quotas.'
              : 'Licença administrativa registada sem pausa de quotas.',
          }
        : {}),
      updatedAt: now,
    };

    let createdExemption: MemberQuotaExemption | undefined;
    if (pauseQuotasRequested && canApproveDirectly) {
      const exemptionId = generateNextDocumentNumber(
        'BLQ',
        currentYear,
        (curState.quotaExemptions || []).map((ex) => ex.id)
      );
      createdExemption = buildExemptionFromApprovedLeave({
        leave: newLeave,
        exemptionId,
        reviewer: currentUser,
        nowISO: now,
      });
      newLeave = {
        ...newLeave,
        linkedExemptionId: exemptionId,
      };
    }

    commitState(
      (prev) => {
        const nextExemptions = createdExemption
          ? [createdExemption, ...(prev.quotaExemptions || [])]
          : prev.quotaExemptions || [];
        const intermediateState: ClubDatabaseState = {
          ...prev,
          updatedAt: now,
          temporaryLeaves: [newLeave, ...(prev.temporaryLeaves || [])],
          quotaExemptions: nextExemptions,
        };
        if (createdExemption) {
          const unlocked = unlockConditionedReconfirmationsInState(
            intermediateState,
            [member.id],
            currentUser,
            now
          );
          return {
            ...intermediateState,
            members: unlocked.members,
            users: unlocked.users,
            enrollmentCertificates: unlocked.enrollmentCertificates,
            notifications: unlocked.notifications,
            auditLogs: unlocked.auditLogs,
          };
        }
        return intermediateState;
      },
      { saveLocal: true, pushCloud: true }
    );

    const catLabel = TEMPORARY_LEAVE_CATEGORY_LABELS[data.category] || data.category;
    const linkedUser = curState.users.find(
      (u) =>
        u.linkedMemberId === member.id ||
        (member.manualNumber && u.manualNumber === member.manualNumber)
    );

    if (initialStatus === 'pendente_tesouraria') {
      addNotification({
        title: 'Pedido de Pausa de Quotas (Licença Temporária)',
        message: `${currentUser.name} registou uma licença de ${catLabel} (${leaveId}) para ${member.fullName} (${formatDateAO(startDate)} a ${formatDateAO(endDate)}) e aguarda aprovação da Tesouraria para congelar as quotas.`,
        category: 'financial',
        targetModule: 'treasury',
        targetId: leaveId,
        recipientRoles: ['tesoureiro', 'diretor', 'admin_tecnico'],
        isConfidential: true,
        priority: 'alta',
      });
      if (linkedUser) {
        addNotification({
          title: 'Licença Temporária Registada',
          message: `O seu pedido de licença (${leaveId}, ${formatDateAO(startDate)} a ${formatDateAO(endDate)}) foi registado pela Secretaria e aguarda confirmação da Tesouraria para pausa de quotas.`,
          category: 'member',
          targetModule: 'member_portal',
          recipientUserId: linkedUser.id,
          targetMemberId: member.id,
          isConfidential: true,
          priority: 'normal',
        });
      }
    } else if (linkedUser) {
      addNotification({
        title: pauseQuotasRequested
          ? 'Licença Temporária Aprovada (Quotas Pausadas)'
          : 'Licença Temporária Registada',
        message: pauseQuotasRequested
          ? `A sua licença (${leaveId}, ${formatDateAO(startDate)} a ${formatDateAO(endDate)}) foi aprovada com pausa automática de quotas (${createdExemption?.id || ''}).`
          : `A sua licença administrativa (${leaveId}, ${formatDateAO(startDate)} a ${formatDateAO(endDate)}) foi registada.`,
        category: pauseQuotasRequested ? 'financial' : 'member',
        targetModule: 'member_portal',
        recipientUserId: linkedUser.id,
        targetMemberId: member.id,
        isConfidential: true,
        priority: 'normal',
      });
    }

    logAction(
      'members',
      'REGISTO_LICENCA_TEMPORARIA',
      `Licença temporária (${leaveId}) · ${catLabel} registada para ${member.fullName} (${formatDateAO(startDate)} a ${formatDateAO(endDate)}). Estado: ${initialStatus}${createdExemption ? ` · Pausa automática ${createdExemption.id}` : ''}. Motivo: ${cleanReason}`,
      leaveId,
      member.fullName,
      cleanReason
    );

    return { success: true, leave: newLeave, exemption: createdExemption };
  };

  const approveTemporaryLeave = (
    leaveId: string,
    reviewNote?: string
  ): {
    success: boolean;
    leave?: MemberTemporaryLeave;
    exemption?: MemberQuotaExemption;
    error?: string;
  } => {
    const curState = stateRef.current;
    if (
      !hasApproveTemporaryLeavePermission(
        currentUser.role,
        curState.settings.permissionsMatrix
      )
    ) {
      return {
        success: false,
        error: 'Apenas a Tesouraria, Direção ou Administrador Técnico pode aprovar a pausa de quotas da licença.',
      };
    }

    const existing = (curState.temporaryLeaves || []).find((lv) => lv.id === leaveId);
    if (!existing) {
      return { success: false, error: 'Pedido de licença temporária não encontrado.' };
    }
    if (existing.status !== 'pendente_tesouraria') {
      return { success: false, error: 'Apenas licenças pendentes da Tesouraria podem ser aprovadas.' };
    }

    const now = getNowISOString();
    const currentYear = curState.settings.currentYear || getAngolaCurrentYear();
    const cleanNote = (reviewNote || '').trim();

    let createdExemption: MemberQuotaExemption | undefined;
    let updatedLeave: MemberTemporaryLeave = {
      ...existing,
      status: 'aprovada',
      reviewedByUserId: currentUser.id,
      reviewedByName: currentUser.name,
      reviewedByRole: currentUser.role,
      reviewedAt: now,
      ...(cleanNote ? { reviewNote: cleanNote } : {}),
      updatedAt: now,
    };

    if (existing.pauseQuotasRequested) {
      const exemptionId = generateNextDocumentNumber(
        'BLQ',
        currentYear,
        (curState.quotaExemptions || []).map((ex) => ex.id)
      );
      createdExemption = buildExemptionFromApprovedLeave({
        leave: existing,
        exemptionId,
        reviewer: currentUser,
        nowISO: now,
      });
      updatedLeave = {
        ...updatedLeave,
        linkedExemptionId: exemptionId,
      };
    }

    commitState(
      (prev) => {
        const intermediateState: ClubDatabaseState = {
          ...prev,
          updatedAt: now,
          temporaryLeaves: (prev.temporaryLeaves || []).map((lv) =>
            lv.id === leaveId ? updatedLeave : lv
          ),
          quotaExemptions: createdExemption
            ? [createdExemption, ...(prev.quotaExemptions || [])]
            : prev.quotaExemptions || [],
        };
        if (createdExemption) {
          const unlocked = unlockConditionedReconfirmationsInState(
            intermediateState,
            [existing.memberId],
            currentUser,
            now
          );
          return {
            ...intermediateState,
            members: unlocked.members,
            users: unlocked.users,
            enrollmentCertificates: unlocked.enrollmentCertificates,
            notifications: unlocked.notifications,
            auditLogs: unlocked.auditLogs,
          };
        }
        return intermediateState;
      },
      { saveLocal: true, pushCloud: true }
    );

    const linkedUser = curState.users.find(
      (u) =>
        u.linkedMemberId === existing.memberId ||
        (existing.memberManualNumber && u.manualNumber === existing.memberManualNumber)
    );
    if (linkedUser) {
      addNotification({
        title: 'Licença Aprovada · Quotas Pausadas',
        message: `A Tesouraria aprovou a sua licença (${existing.id}) de ${formatDateAO(existing.startDate)} a ${formatDateAO(existing.endDate)}. A cobrança de quotas foi pausada automaticamente neste período${createdExemption ? ` (${createdExemption.id})` : ''}.`,
        category: 'financial',
        targetModule: 'member_portal',
        recipientUserId: linkedUser.id,
        targetMemberId: existing.memberId,
        isConfidential: true,
        priority: 'normal',
      });
    }

    if (existing.requestedByUserId && existing.requestedByUserId !== currentUser.id) {
      addNotification({
        title: 'Pausa de Quotas Aprovada pela Tesouraria',
        message: `A licença temporária ${existing.id} (${existing.memberName}) foi aprovada por ${currentUser.name}${createdExemption ? ` com isenção automática ${createdExemption.id}` : ''}.`,
        category: 'member',
        targetModule: 'members',
        recipientUserId: existing.requestedByUserId,
        targetId: existing.id,
        priority: 'normal',
      });
    }

    logAction(
      'treasury',
      'APROVACAO_LICENCA_PAUSA_QUOTAS',
      `Licença ${existing.id} (${existing.memberName}) aprovada por ${currentUser.name} (${formatDateAO(existing.startDate)} a ${formatDateAO(existing.endDate)})${createdExemption ? ` · Isenção automática ${createdExemption.id}` : ''}.`,
      existing.id,
      existing.memberName,
      cleanNote || undefined
    );

    return { success: true, leave: updatedLeave, exemption: createdExemption };
  };

  const rejectTemporaryLeave = (
    leaveId: string,
    reason: string
  ): { success: boolean; error?: string } => {
    const curState = stateRef.current;
    const canReq = hasRequestTemporaryLeavePermission(
      currentUser.role,
      curState.settings.permissionsMatrix
    );
    const canApp = hasApproveTemporaryLeavePermission(
      currentUser.role,
      curState.settings.permissionsMatrix
    );

    const existing = (curState.temporaryLeaves || []).find((lv) => lv.id === leaveId);
    if (!existing) {
      return { success: false, error: 'Pedido de licença temporária não encontrado.' };
    }
    if (existing.status === 'pendente_secretaria') {
      if (!canReq && !canApp) {
        return {
          success: false,
          error: 'Sem permissão para rejeitar pedidos de licença enviados pelo Portal.',
        };
      }
    } else if (existing.status === 'pendente_tesouraria') {
      if (!canApp) {
        return {
          success: false,
          error: 'Apenas a Tesouraria, Direção ou Administrador Técnico pode rejeitar pedidos de pausa de quotas.',
        };
      }
    } else {
      return { success: false, error: 'Apenas licenças pendentes podem ser rejeitadas.' };
    }

    const cleanReason = (reason || '').trim();
    if (cleanReason.length < 3) {
      return { success: false, error: 'Indique o motivo da rejeição (mínimo 3 caracteres).' };
    }

    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        temporaryLeaves: (prev.temporaryLeaves || []).map((lv) =>
          lv.id === leaveId
            ? {
                ...lv,
                status: 'rejeitada' as const,
                reviewedByUserId: currentUser.id,
                reviewedByName: currentUser.name,
                reviewedByRole: currentUser.role,
                reviewedAt: now,
                reviewNote: cleanReason,
                updatedAt: now,
              }
            : lv
        ),
      }),
      { saveLocal: true, pushCloud: true }
    );

    if (existing.requestedByUserId && existing.requestedByUserId !== currentUser.id) {
      addNotification({
        title: 'Licença / Pausa de Quotas Rejeitada',
        message: `A Tesouraria recusou a pausa de quotas da licença ${existing.id} (${existing.memberName}). Motivo: ${cleanReason}`,
        category: 'financial',
        targetModule: 'members',
        recipientUserId: existing.requestedByUserId,
        targetId: existing.id,
        priority: 'alta',
      });
    }

    const linkedUser = curState.users.find(
      (u) =>
        u.linkedMemberId === existing.memberId ||
        (existing.memberManualNumber && u.manualNumber === existing.memberManualNumber)
    );
    if (linkedUser) {
      addNotification({
        title: 'Pedido de Licença Não Aprovado',
        message: `O pedido de licença com pausa de quotas (${existing.id}) foi rejeitado pela Tesouraria. Motivo: ${cleanReason}`,
        category: 'financial',
        targetModule: 'member_portal',
        recipientUserId: linkedUser.id,
        targetMemberId: existing.memberId,
        isConfidential: true,
        priority: 'normal',
      });
    }

    logAction(
      'treasury',
      'REJEICAO_LICENCA_TEMPORARIA',
      `Licença ${existing.id} (${existing.memberName}) rejeitada por ${currentUser.name}. Motivo: ${cleanReason}`,
      existing.id,
      existing.memberName,
      cleanReason
    );

    return { success: true };
  };

  const endOrCancelTemporaryLeave = (
    leaveId: string,
    mode: 'encerrar' | 'cancelar',
    reason: string,
    effectiveEndDate?: string
  ): { success: boolean; leave?: MemberTemporaryLeave; error?: string } => {
    const curState = stateRef.current;
    const canReq = hasRequestTemporaryLeavePermission(
      currentUser.role,
      curState.settings.permissionsMatrix
    );
    const canApp = hasApproveTemporaryLeavePermission(
      currentUser.role,
      curState.settings.permissionsMatrix
    );
    if (!canReq && !canApp) {
      return {
        success: false,
        error: 'Sem permissão para encerrar ou cancelar licenças temporárias.',
      };
    }

    const existing = (curState.temporaryLeaves || []).find((lv) => lv.id === leaveId);
    if (!existing) {
      return { success: false, error: 'Registo de licença temporária não encontrado.' };
    }
    if (mode === 'encerrar' && existing.status !== 'aprovada') {
      return { success: false, error: 'Apenas licenças aprovadas podem ser encerradas por regresso.' };
    }
    if (
      mode === 'cancelar' &&
      existing.status !== 'pendente_secretaria' &&
      existing.status !== 'pendente_tesouraria' &&
      existing.status !== 'aprovada'
    ) {
      return { success: false, error: 'Esta licença já não se encontra ativa ou pendente.' };
    }

    const cleanReason = (reason || '').trim();
    if (cleanReason.length < 3) {
      return { success: false, error: 'Indique o motivo (mínimo 3 caracteres).' };
    }

    const now = getNowISOString();
    const today = getTodayISODate();
    let finalEndDate = existing.endDate;
    let shouldRevokeExemption = mode === 'cancelar';

    if (mode === 'encerrar') {
      const requestedDate = (effectiveEndDate || today).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) {
        return { success: false, error: 'Indique uma data válida de encerramento.' };
      }
      if (requestedDate < existing.startDate) {
        shouldRevokeExemption = true;
        finalEndDate = existing.startDate;
      } else {
        finalEndDate = requestedDate < existing.endDate ? requestedDate : existing.endDate;
      }
    }

    const updatedLeave: MemberTemporaryLeave = {
      ...existing,
      status: mode === 'encerrar' ? 'encerrada' : 'cancelada',
      endDate: finalEndDate,
      endedEarlyAt: now,
      endedEarlyByUserId: currentUser.id,
      endedEarlyByName: currentUser.name,
      endedEarlyReason: cleanReason,
      updatedAt: now,
    };

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        temporaryLeaves: (prev.temporaryLeaves || []).map((lv) =>
          lv.id === leaveId ? updatedLeave : lv
        ),
        quotaExemptions: existing.linkedExemptionId
          ? (prev.quotaExemptions || []).map((ex) => {
              if (ex.id !== existing.linkedExemptionId || ex.status !== 'ativa') return ex;
              if (shouldRevokeExemption) {
                return {
                  ...ex,
                  status: 'revogada' as const,
                  revokedByUserId: currentUser.id,
                  revokedByName: currentUser.name,
                  revokedAt: now,
                  revocationReason:
                    mode === 'cancelar'
                      ? `Licença ${existing.id} cancelada: ${cleanReason}`
                      : `Licença ${existing.id} encerrada antes do início: ${cleanReason}`,
                  updatedAt: now,
                };
              }
              return {
                ...ex,
                endDate: finalEndDate,
                notes: `${ex.notes ? `${ex.notes} ` : ''}Vigência ajustada pelo regresso antecipado (${formatDateAO(finalEndDate)}): ${cleanReason}`,
                updatedAt: now,
              };
            })
          : prev.quotaExemptions || [],
      }),
      { saveLocal: true, pushCloud: true }
    );

    const linkedUser = curState.users.find(
      (u) =>
        u.linkedMemberId === existing.memberId ||
        (existing.memberManualNumber && u.manualNumber === existing.memberManualNumber)
    );
    if (linkedUser) {
      addNotification({
        title:
          mode === 'encerrar'
            ? 'Licença Encerrada (Regresso)'
            : 'Licença Temporária Cancelada',
        message:
          mode === 'encerrar'
            ? `A sua licença (${existing.id}) foi encerrada em ${formatDateAO(finalEndDate)}. A cobrança normal de quotas retoma após esta data.`
            : `A sua licença (${existing.id}) foi cancelada. Motivo: ${cleanReason}`,
        category: 'financial',
        targetModule: 'member_portal',
        recipientUserId: linkedUser.id,
        targetMemberId: existing.memberId,
        isConfidential: true,
        priority: 'normal',
      });
    }

    if (existing.linkedExemptionId) {
      addNotification({
        title:
          mode === 'encerrar'
            ? 'Regresso de Licença · Pausa de Quotas Ajustada'
            : 'Licença Cancelada · Pausa de Quotas Revogada',
        message: `${currentUser.name} ${mode === 'encerrar' ? `encerrou a licença ${existing.id} em ${formatDateAO(finalEndDate)}` : `cancelou a licença ${existing.id}`} (${existing.memberName}). Isenção ${existing.linkedExemptionId} ${shouldRevokeExemption ? 'revogada' : `encerrada em ${formatDateAO(finalEndDate)}`}.`,
        category: 'financial',
        targetModule: 'treasury',
        targetId: existing.linkedExemptionId,
        recipientRoles: ['tesoureiro', 'diretor', 'admin_tecnico'],
        priority: 'normal',
      });
    }

    logAction(
      canApp ? 'treasury' : 'members',
      mode === 'encerrar' ? 'ENCERRAMENTO_LICENCA_TEMPORARIA' : 'CANCELAMENTO_LICENCA_TEMPORARIA',
      `Licença ${existing.id} (${existing.memberName}) ${mode === 'encerrar' ? `encerrada em ${formatDateAO(finalEndDate)}` : 'cancelada'} por ${currentUser.name}. Motivo: ${cleanReason}`,
      existing.id,
      existing.memberName,
      cleanReason
    );

    return { success: true, leave: updatedLeave };
  };

  const submitMemberTemporaryLeaveRequest = (data: {
    category: TemporaryLeaveCategory;
    startDate: string;
    endDate: string;
    reason: string;
    notes?: string;
    attachmentFileName?: string;
    attachmentBase64?: string;
    pauseQuotasRequested?: boolean;
  }): { success: boolean; leave?: MemberTemporaryLeave; error?: string } => {
    const curState = stateRef.current;
    const member = getStrictLinkedMember(currentUser, curState.members || []);
    if (!member) {
      return {
        success: false,
        error: 'A sua conta não está vinculada a uma ficha de membro ativa.',
      };
    }

    const startDate = String(data.startDate || '').slice(0, 10);
    const endDate = String(data.endDate || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      return { success: false, error: 'Indique datas válidas de início e regresso previsto.' };
    }
    if (endDate < startDate) {
      return { success: false, error: 'A data de regresso não pode ser anterior ao início.' };
    }

    const cleanReason = (data.reason || '').trim();
    if (cleanReason.length < 3) {
      return { success: false, error: 'Explique o motivo do pedido (mínimo 3 caracteres).' };
    }

    const overlapping = hasOverlappingTemporaryLeave(
      curState.temporaryLeaves,
      member,
      startDate,
      endDate
    );
    if (overlapping) {
      return {
        success: false,
        error: `Já tem uma licença (${overlapping.id}) ativa ou em análise entre ${formatDateAO(overlapping.startDate)} e ${formatDateAO(overlapping.endDate)}.`,
      };
    }

    const now = getNowISOString();
    const currentYear = curState.settings.currentYear || getAngolaCurrentYear();
    const leaveId = generateNextDocumentNumber(
      'LIC',
      currentYear,
      (curState.temporaryLeaves || []).map((lv) => lv.id)
    );

    const newLeave: MemberTemporaryLeave = {
      id: leaveId,
      memberId: member.id,
      memberName: member.fullName,
      memberManualNumber: member.manualNumber,
      category: data.category,
      startDate,
      endDate,
      reason: cleanReason,
      ...(data.notes?.trim() ? { notes: data.notes.trim() } : {}),
      ...(data.attachmentFileName?.trim() && data.attachmentBase64?.trim()
        ? {
            attachmentFileName: data.attachmentFileName.trim(),
            attachmentBase64: data.attachmentBase64.trim(),
          }
        : {}),
      requestedByMemberPortal: true,
      pauseQuotasRequested: data.pauseQuotasRequested !== false,
      status: 'pendente_secretaria',
      requestedByUserId: currentUser.id,
      requestedByName: member.fullName,
      requestedByRole: currentUser.role,
      requestedAt: now,
      updatedAt: now,
    };

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        temporaryLeaves: [newLeave, ...(prev.temporaryLeaves || [])],
      }),
      { saveLocal: true, pushCloud: true }
    );

    addNotification({
      title: 'Novo Pedido de Licença (Portal do Membro)',
      message: `${member.fullName} pediu licença temporária (${leaveId}) de ${formatDateAO(startDate)} a ${formatDateAO(endDate)}. Aguarda validação da Secretaria.`,
      category: 'member',
      targetModule: 'members',
      targetId: leaveId,
      recipientRoles: ['secretario', 'vice_secretario', 'diretor', 'admin_tecnico'],
      priority: 'normal',
    });

    logAction(
      'members',
      'PEDIDO_LICENCA_PORTAL',
      `${member.fullName} submeteu pedido de licença temporária ${leaveId} (${formatDateAO(startDate)} a ${formatDateAO(endDate)}) pelo Portal.`,
      leaveId,
      member.fullName,
      cleanReason
    );

    return { success: true, leave: newLeave };
  };

  const forwardTemporaryLeaveToTreasury = (
    leaveId: string,
    note?: string
  ): { success: boolean; leave?: MemberTemporaryLeave; error?: string } => {
    const curState = stateRef.current;
    if (
      !hasRequestTemporaryLeavePermission(
        currentUser.role,
        curState.settings.permissionsMatrix
      )
    ) {
      return {
        success: false,
        error: 'Sem permissão na Secretaria para validar e encaminhar licenças.',
      };
    }

    const existing = (curState.temporaryLeaves || []).find((lv) => lv.id === leaveId);
    if (!existing) {
      return { success: false, error: 'Pedido de licença não encontrado.' };
    }
    if (existing.status !== 'pendente_secretaria') {
      return {
        success: false,
        error: 'Apenas pedidos vindos do Portal a aguardar a Secretaria podem ser encaminhados.',
      };
    }

    const now = getNowISOString();
    const cleanNote = note?.trim();
    const nextStatus: MemberTemporaryLeave['status'] = existing.pauseQuotasRequested
      ? 'pendente_tesouraria'
      : 'aprovada';

    const updatedLeave: MemberTemporaryLeave = {
      ...existing,
      status: nextStatus,
      forwardedByUserId: currentUser.id,
      forwardedByName: currentUser.name,
      forwardedAt: now,
      ...(cleanNote ? { reviewNote: cleanNote } : {}),
      ...(nextStatus === 'aprovada'
        ? {
            reviewedByUserId: currentUser.id,
            reviewedByName: currentUser.name,
            reviewedByRole: currentUser.role,
            reviewedAt: now,
          }
        : {}),
      updatedAt: now,
    };

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        temporaryLeaves: (prev.temporaryLeaves || []).map((lv) =>
          lv.id === leaveId ? updatedLeave : lv
        ),
      }),
      { saveLocal: true, pushCloud: true }
    );

    if (nextStatus === 'pendente_tesouraria') {
      addNotification({
        title: 'Licença Validada · Pausa de Quotas Pendente',
        message: `A Secretaria validou o pedido ${existing.id} de ${existing.memberName} (${formatDateAO(existing.startDate)} a ${formatDateAO(existing.endDate)}). Aguarda confirmação da Tesouraria.`,
        category: 'financial',
        targetModule: 'treasury',
        targetId: existing.id,
        recipientRoles: ['tesoureiro', 'diretor', 'admin_tecnico'],
        priority: 'normal',
      });
    } else {
      const memberLinkedUser = curState.users.find(
        (u) => u.linkedMemberId === existing.memberId || u.id === existing.requestedByUserId
      );
      addNotification({
        title: 'Licença Temporária Aprovada',
        message: `A sua licença ${existing.id} (${formatDateAO(existing.startDate)} a ${formatDateAO(existing.endDate)}) foi aprovada pela Secretaria.`,
        category: 'member',
        targetModule: 'member_portal',
        targetId: existing.id,
        recipientUserId: memberLinkedUser?.id || existing.memberId,
        targetMemberId: existing.memberId,
        recipientRoles: ['membro'],
        priority: 'normal',
      });
    }

    logAction(
      'members',
      nextStatus === 'pendente_tesouraria'
        ? 'ENCAMINHAMENTO_LICENCA_TESOURARIA'
        : 'APROVACAO_LICENCA_ADMINISTRATIVA',
      `${currentUser.name} validou o pedido ${existing.id} (${existing.memberName}) e ${
        nextStatus === 'pendente_tesouraria'
          ? 'encaminhou à Tesouraria para pausa de quotas'
          : 'aprovou administrativamente'
      }.`,
      existing.id,
      existing.memberName,
      cleanNote
    );

    return { success: true, leave: updatedLeave };
  };

  const extendTemporaryLeave = (
    leaveId: string,
    newEndDate: string,
    note?: string
  ): { success: boolean; leave?: MemberTemporaryLeave; error?: string } => {
    const curState = stateRef.current;
    const canReq = hasRequestTemporaryLeavePermission(
      currentUser.role,
      curState.settings.permissionsMatrix
    );
    const canApp = hasApproveTemporaryLeavePermission(
      currentUser.role,
      curState.settings.permissionsMatrix
    );
    if (!canReq && !canApp) {
      return {
        success: false,
        error: 'Sem permissão para prorrogar licenças temporárias.',
      };
    }

    const existing = (curState.temporaryLeaves || []).find((lv) => lv.id === leaveId);
    if (!existing) {
      return { success: false, error: 'Licença temporária não encontrada.' };
    }
    if (
      existing.status !== 'aprovada' &&
      existing.status !== 'pendente_tesouraria' &&
      existing.status !== 'pendente_secretaria'
    ) {
      return {
        success: false,
        error: 'Apenas licenças ativas ou pendentes podem ser prorrogadas.',
      };
    }

    const cleanEnd = String(newEndDate || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanEnd)) {
      return { success: false, error: 'Indique uma nova data de regresso válida.' };
    }
    if (cleanEnd <= existing.endDate) {
      return {
        success: false,
        error: `A nova data deve ser posterior ao regresso atual (${formatDateAO(existing.endDate)}).`,
      };
    }

    const member = curState.members.find((m) => m.id === existing.memberId);
    if (member) {
      const overlap = hasOverlappingTemporaryLeave(
        curState.temporaryLeaves,
        member,
        existing.startDate,
        cleanEnd,
        existing.id
      );
      if (overlap) {
        return {
          success: false,
          error: `A prorrogação colide com outra licença (${overlap.id}) entre ${formatDateAO(overlap.startDate)} e ${formatDateAO(overlap.endDate)}.`,
        };
      }
    }

    const now = getNowISOString();
    const cleanNote = note?.trim();
    const updatedLeave: MemberTemporaryLeave = {
      ...existing,
      extendedFromDate: existing.extendedFromDate || existing.endDate,
      endDate: cleanEnd,
      extendedAt: now,
      extendedByUserId: currentUser.id,
      extendedByName: currentUser.name,
      ...(cleanNote ? { extensionNote: cleanNote } : {}),
      updatedAt: now,
    };

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        temporaryLeaves: (prev.temporaryLeaves || []).map((lv) =>
          lv.id === leaveId ? updatedLeave : lv
        ),
        quotaExemptions: existing.linkedExemptionId
          ? (prev.quotaExemptions || []).map((ex) =>
              ex.id === existing.linkedExemptionId && ex.status === 'ativa'
                ? {
                    ...ex,
                    endDate: cleanEnd,
                    notes: `${ex.notes ? `${ex.notes} | ` : ''}Prorrogada até ${formatDateAO(cleanEnd)} por ${currentUser.name}${cleanNote ? ` (${cleanNote})` : ''}.`,
                    updatedAt: now,
                  }
                : ex
            )
          : prev.quotaExemptions || [],
      }),
      { saveLocal: true, pushCloud: true }
    );

    if (existing.linkedExemptionId) {
      addNotification({
        title: 'Licença Prorrogada · Pausa de Quotas Estendida',
        message: `${currentUser.name} prorrogou a licença ${existing.id} (${existing.memberName}) de ${formatDateAO(existing.endDate)} para ${formatDateAO(cleanEnd)}. A pausa de quotas (${existing.linkedExemptionId}) foi ajustada automaticamente.`,
        category: 'financial',
        targetModule: 'treasury',
        targetId: existing.linkedExemptionId,
        recipientRoles: ['tesoureiro', 'diretor', 'admin_tecnico'],
        priority: 'normal',
      });
    }

    const memberLinkedUserExt = curState.users.find(
      (u) => u.linkedMemberId === existing.memberId || u.id === existing.requestedByUserId
    );
    addNotification({
      title: 'Licença Temporária Prorrogada',
      message: `A sua licença ${existing.id} foi prorrogada até ${formatDateAO(cleanEnd)}${
        existing.linkedExemptionId ? ' com a pausa de quotas atualizada automaticamente.' : '.'
      }`,
      category: 'member',
      targetModule: 'member_portal',
      targetId: existing.id,
      recipientUserId: memberLinkedUserExt?.id || existing.memberId,
      targetMemberId: existing.memberId,
      recipientRoles: ['membro'],
      priority: 'normal',
    });

    logAction(
      canApp ? 'treasury' : 'members',
      'PRORROGACAO_LICENCA_TEMPORARIA',
      `Licença ${existing.id} (${existing.memberName}) prorrogada de ${formatDateAO(existing.endDate)} para ${formatDateAO(cleanEnd)} por ${currentUser.name}.`,
      existing.id,
      existing.memberName,
      cleanNote
    );

    return { success: true, leave: updatedLeave };
  };

  const computeActivityExpenseAggregates = (
    activityId: string,
    linkedExpenseId: string | undefined,
    expensesList: ExpenseRequest[]
  ) => {
    const linked = expensesList.filter(
      (e) => e.activityId === activityId || (linkedExpenseId && e.id === linkedExpenseId)
    );
    const activeNonRejected = linked.filter(
      (e) => e.status !== 'rejeitado' && e.status !== 'cancelado'
    );
    const costApprovedInCents = linked
      .filter((e) => e.status === 'aprovado' || e.status === 'pago')
      .reduce((sum, e) => sum + e.amountInCents, 0);
    const costPaidInCents = linked
      .filter((e) => e.status === 'pago')
      .reduce((sum, e) => sum + e.amountInCents, 0);
    const totalRequestedInCents = activeNonRejected.reduce((sum, e) => sum + e.amountInCents, 0);
    return { costApprovedInCents, costPaidInCents, totalRequestedInCents };
  };

  const createExpense = (data: {
    title: string;
    description: string;
    category: string;
    amountInCents: number;
    accountId?: string;
    activityId?: string;
    invoiceFileName?: string;
    invoiceBase64?: string;
  }) => {
    if (!can('treasury', 'VIEW') && !can('treasury', 'CREATE')) {
      return { success: false, error: 'Sem autorização para solicitar despesas financeiras.' };
    }
    if (!Number.isFinite(data.amountInCents) || data.amountInCents <= 0) {
      return { success: false, error: 'O montante da despesa deve ser superior a zero.' };
    }
    const curState = stateRef.current;
    let seq = curState.expenses.length + 1;
    let newId = `EXP-${curState.settings.currentYear}-${seq.toString().padStart(3, '0')}`;
    while (curState.expenses.some((e) => e.id === newId)) {
      seq++;
      newId = `EXP-${curState.settings.currentYear}-${seq.toString().padStart(3, '0')}`;
    }

    const now = getNowISOString();
    const newExp: ExpenseRequest = {
      id: newId,
      activityId: data.activityId || undefined,
      title: data.title,
      description: data.description,
      category: data.category,
      amountInCents: data.amountInCents,
      requestedByUserId: currentUser.id,
      requestedByName: currentUser.name,
      accountId: data.accountId,
      invoiceFileName: data.invoiceFileName,
      invoiceBase64: data.invoiceBase64,
      status: 'solicitado',
      createdAt: now,
    };

    commitState(
      (prev) => {
        const updatedExpenses = [newExp, ...prev.expenses];
        const updatedActivities = data.activityId
          ? prev.activities.map((a) => {
              if (a.id !== data.activityId) return a;
              const agg = computeActivityExpenseAggregates(a.id, a.expenseRequestId || newId, updatedExpenses);
              return {
                ...a,
                hasCost: true,
                expenseRequestId: a.expenseRequestId || newId,
                costEstimatedInCents: Math.max(a.costEstimatedInCents || 0, agg.totalRequestedInCents),
              };
            })
          : prev.activities;
        return {
          ...prev,
          updatedAt: now,
          expenses: updatedExpenses,
          activities: updatedActivities,
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    const linkedActivityTitle = data.activityId
      ? curState.activities.find((a) => a.id === data.activityId)?.title
      : undefined;

    addNotification({
      title: `Nova Despesa: ${data.title}`,
      message: `${currentUser.name} solicitou despesa no valor de ${formatKz(data.amountInCents)} (${data.category})${linkedActivityTitle ? ` · Atividade: ${linkedActivityTitle}` : ''}.`,
      category: 'financial',
      targetModule: 'treasury',
      priority: 'normal',
    });

    logAction('treasury', 'SOLICITACAO_DESPESA', `Pedido de despesa: ${data.title}`, newId, data.title);
    return { success: true, expenseId: newId };
  };

  const approveExpense = (id: string, reason?: string) => {
    if (
      currentUser.role === 'vice_tesoureiro' ||
      !canApproveOrExecuteExpense(currentUser.role, 'approve', stateRef.current.settings.permissionsMatrix)
    ) {
      return {
        success: false,
        error:
          currentUser.role === 'vice_tesoureiro'
            ? 'Em nenhuma circunstância o Vice-Tesoureiro pode aprovar despesas.'
            : 'Apenas Diretor ou Tesoureiro podem aprovar despesas.',
      };
    }

    const curState = stateRef.current;
    const exp = curState.expenses.find((e) => e.id === id);
    if (!exp) return { success: false, error: 'Despesa não encontrada.' };

    const now = getNowISOString();
    // REGRA DE INTEGRIDADE: Se for solicitada pelo próprio utilizador, exige 2º aprovador independente!
    const isOwnRequest = exp.requestedByUserId === currentUser.id;

    if (isOwnRequest && !exp.approvedByUserId) {
      // Primeira aprovação em despesa própria: aguarda 2º aprovador
      commitState(
        (prev) => ({
          ...prev,
          updatedAt: now,
          expenses: prev.expenses.map((e) =>
            e.id === id
              ? {
                  ...e,
                  approvedByUserId: currentUser.id,
                  approvedByName: currentUser.name,
                  approvalReason: reason || 'Pré-aprovação própria; requer 2º aprovador independente.',
                }
              : e
          ),
        }),
        { saveLocal: true, pushCloud: true }
      );
      logAction('treasury', 'PRE_APROVACAO_DESPESA', `Despesa própria pré-aprovada. Aguarda segundo aprovador independente.`, id, exp.title);
      return { success: true, error: 'Despesa própria: registada primeira assinatura. Requer segundo aprovador independente.' };
    }

    // Se já tinha 1º aprovador ou é de outro utilizador
    commitState(
      (prev) => {
        const updatedExpenses = prev.expenses.map((e) =>
          e.id === id
            ? {
                ...e,
                status: 'aprovado' as const,
                approvedByUserId: e.approvedByUserId || currentUser.id,
                approvedByName: e.approvedByName || currentUser.name,
                secondApproverUserId: isOwnRequest ? undefined : currentUser.id,
                secondApproverName: isOwnRequest ? undefined : currentUser.name,
                approvalReason: reason || e.approvalReason || 'Despesa aprovada em conformidade orçamental.',
              }
            : e
        );

        const updatedActivities = prev.activities.map((a) => {
          if (a.expenseRequestId !== id && !(exp.activityId && a.id === exp.activityId)) {
            return a;
          }
          const agg = computeActivityExpenseAggregates(a.id, a.expenseRequestId, updatedExpenses);
          return {
            ...a,
            costApprovedInCents: agg.costApprovedInCents,
            costPaidInCents: agg.costPaidInCents,
          };
        });

        return { ...prev, updatedAt: now, expenses: updatedExpenses, activities: updatedActivities };
      },
      { saveLocal: true, pushCloud: true }
    );

    addNotification({
      title: 'Despesa Aprovada pela Direção/Tesouraria',
      message: `A despesa "${exp.title}" (${formatKz(exp.amountInCents)}) foi aprovada e aguarda liquidação.`,
      category: 'financial',
      targetModule: 'treasury',
      priority: 'alta',
    });

    logAction('treasury', 'APROVACAO_DESPESA', `Despesa aprovada`, id, exp.title);
    return { success: true };
  };

  const rejectExpense = (id: string, reason: string) => {
    if (
      currentUser.role === 'vice_tesoureiro' ||
      !canApproveOrExecuteExpense(currentUser.role, 'approve', stateRef.current.settings.permissionsMatrix)
    ) {
      return {
        success: false,
        error:
          currentUser.role === 'vice_tesoureiro'
            ? 'Em nenhuma circunstância o Vice-Tesoureiro pode aprovar ou rejeitar despesas.'
            : 'Apenas Diretor ou Tesoureiro podem rejeitar despesas.',
      };
    }
    const curState = stateRef.current;
    const exp = curState.expenses.find((e) => e.id === id);
    if (!exp) return { success: false, error: 'Despesa não encontrada.' };

    const now = getNowISOString();
    commitState(
      (prev) => {
        const updatedExpenses = prev.expenses.map((e) =>
          e.id === id ? { ...e, status: 'rejeitado' as const, approvalReason: reason || 'Despesa não autorizada.' } : e
        );
        const updatedActivities = prev.activities.map((a) => {
          if (a.expenseRequestId !== id && !(exp.activityId && a.id === exp.activityId)) {
            return a;
          }
          const agg = computeActivityExpenseAggregates(a.id, a.expenseRequestId, updatedExpenses);
          return {
            ...a,
            costApprovedInCents: agg.costApprovedInCents,
            costPaidInCents: agg.costPaidInCents,
          };
        });
        return {
          ...prev,
          updatedAt: now,
          expenses: updatedExpenses,
          activities: updatedActivities,
        };
      },
      { saveLocal: true, pushCloud: true }
    );
    logAction('treasury', 'REJEICAO_DESPESA', `Despesa rejeitada: ${reason}`, id, exp.title);
    return { success: true };
  };

  const payExpense = (
    id: string,
    accountId: string,
    proofUrl?: string,
    proofAttachment?: { fileName?: string; base64?: string }
  ) => {
    if (
      currentUser.role === 'vice_tesoureiro' ||
      !canApproveOrExecuteExpense(currentUser.role, 'pay', stateRef.current.settings.permissionsMatrix)
    ) {
      return {
        success: false,
        error:
          currentUser.role === 'vice_tesoureiro'
            ? 'Em nenhuma circunstância o Vice-Tesoureiro pode executar o pagamento de despesas.'
            : 'Sem autorização para efetuar pagamento de despesa.',
      };
    }

    const curState = stateRef.current;
    const exp = curState.expenses.find((e) => e.id === id);
    if (!exp) return { success: false, error: 'Despesa não encontrada.' };
    if (exp.status !== 'aprovado') {
      return { success: false, error: 'Apenas despesas com aprovação prévia podem ser pagas.' };
    }

    let targetAccountId = accountId;
    let account = curState.accounts.find((a) => a.id === targetAccountId);
    if (!account) {
      account = curState.accounts.find((a) => a.active) || curState.accounts[0];
      if (account) targetAccountId = account.id;
    }
    if (!account) return { success: false, error: 'Conta financeira não encontrada.' };
    if (account.currentBalanceInCents < exp.amountInCents) {
      return {
        success: false,
        error: `Saldo insuficiente na conta ${account.name}. Saldo disponível: ${(account.currentBalanceInCents / 100).toLocaleString('pt-AO')} Kz (Valor da despesa: ${(exp.amountInCents / 100).toLocaleString('pt-AO')} Kz).`,
      };
    }

    const now = getNowISOString();
    const periodLock = isDateInLockedFiscalPeriod(curState.monthlyClosings, now);
    if (periodLock.locked) {
      return {
        success: false,
        error: `O mês fiscal ${periodLock.month}/${periodLock.year} encontra-se encerrado. Solicite a reabertura à Direção para liquidar despesas neste período.`,
      };
    }

    commitState(
      (prev) => {
        const updatedExpenses = prev.expenses.map((e) =>
          e.id === id
            ? {
                ...e,
                status: 'pago' as const,
                accountId: targetAccountId,
                paymentProofUrl: proofAttachment?.fileName || proofUrl || 'Comprovativo_Pagamento.pdf',
                paymentProofFileName: proofAttachment?.fileName || e.paymentProofFileName,
                paymentProofBase64: proofAttachment?.base64 || e.paymentProofBase64,
                paidAt: now,
              }
            : e
        );

        const updatedAccounts = prev.accounts.map((a) =>
          a.id === targetAccountId
            ? {
                ...a,
                currentBalanceInCents: a.currentBalanceInCents - exp.amountInCents,
              }
            : a
        );

        const updatedActivities = prev.activities.map((a) => {
          if (a.expenseRequestId !== id && !(exp.activityId && a.id === exp.activityId)) {
            return a;
          }
          const agg = computeActivityExpenseAggregates(a.id, a.expenseRequestId, updatedExpenses);
          return {
            ...a,
            costApprovedInCents: agg.costApprovedInCents,
            costPaidInCents: agg.costPaidInCents,
          };
        });

        return {
          ...prev,
          updatedAt: now,
          expenses: updatedExpenses,
          accounts: updatedAccounts,
          activities: updatedActivities,
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    logAction('treasury', 'PAGAMENTO_DESPESA', `Pagamento da despesa ${exp.title} debitado na conta ${account.name}`, id, exp.title);
    return { success: true };
  };

  const closeFiscalMonth = (
    year: number,
    month: number,
    options?: {
      verifiedBalancesByAccountId?: Record<string, number>;
      reconciliationNotes?: string;
    }
  ) => {
    if (currentUser.role === 'vice_tesoureiro' || !can('treasury', 'ARCHIVE')) {
      return {
        success: false,
        error:
          currentUser.role === 'vice_tesoureiro'
            ? 'O Vice-Tesoureiro não tem autorização para executar o fecho mensal.'
            : 'Sem autorização para realizar o fecho mensal.',
      };
    }

    if (!Number.isInteger(year) || year < 2000 || !Number.isInteger(month) || month < 1 || month > 12) {
      return { success: false, error: 'Selecione um mês e ano fiscal válidos para executar o fecho.' };
    }

    if (isFiscalPeriodLocked(state.monthlyClosings, year, month)) {
      return { success: false, error: `O mês ${month}/${year} já se encontra encerrado.` };
    }

    const preview = calculateMonthlyReconciliationPreview({
      receipts: state.receipts,
      expenses: state.expenses,
      accounts: state.accounts,
      paymentProofs: state.paymentProofs,
      accountTransfers: state.accountTransfers,
      year,
      month,
      verifiedBalancesByAccountId: options?.verifiedBalancesByAccountId,
    });

    const trimmedNotes = (options?.reconciliationNotes || '').trim();
    if (preview.varianceInCents !== 0 && trimmedNotes.length < 5) {
      return {
        success: false,
        error:
          'Foi detetada uma divergência entre o saldo real conferido e o saldo do sistema. Registe uma justificação nas notas de reconciliação (mínimo 5 caracteres).',
      };
    }

    const previousClosingsForPeriod = state.monthlyClosings.filter(
      (c) => c.year === year && c.month === month
    ).length;
    const baseClosingId = `CLS-${year}-${month.toString().padStart(2, '0')}`;
    const closingId =
      previousClosingsForPeriod > 0
        ? `${baseClosingId}-R${previousClosingsForPeriod + 1}`
        : baseClosingId;

    const now = getNowISOString();

    const newClosing: MonthlyClosing = {
      id: closingId,
      year,
      month,
      totalIncomeInCents: preview.totalIncomeInCents,
      totalExpenseInCents: preview.totalExpenseInCents,
      closingBalanceInCents: preview.closingBalanceInCents,
      closedByUserId: currentUser.id,
      closedByName: currentUser.name,
      closedAt: now,
      receiptsCount: preview.receiptsCount,
      cancelledReceiptsCount: preview.cancelledReceiptsCount,
      expensesCount: preview.expensesCount,
      pendingProofsCount: preview.pendingProofsCount,
      pendingExpensesCount: preview.pendingExpensesCount,
      systemAccountsBalanceInCents: preview.systemAccountsBalanceInCents,
      reconciledPhysicalBalanceInCents: preview.reconciledPhysicalBalanceInCents,
      varianceInCents: preview.varianceInCents,
      reconciliationStatus: preview.reconciliationStatus,
      reconciliationNotes: trimmedNotes || undefined,
      accountSnapshots: preview.accountSnapshots,
    };

    const statusText =
      preview.reconciliationStatus === 'conciliado'
        ? 'Conciliado (0,00 Kz diferença)'
        : `Divergência de ${formatKz(preview.varianceInCents)}`;

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'treasury',
      'FECHO_MENSAL',
      `Fecho do mês fiscal ${month}/${year} concluído (${statusText}). Receitas: ${formatKz(preview.totalIncomeInCents)} · Despesas: ${formatKz(preview.totalExpenseInCents)} · Resultado: ${formatKz(preview.closingBalanceInCents)}`,
      closingId,
      `${month.toString().padStart(2, '0')}/${year}`,
      trimmedNotes || undefined
    );

    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      monthlyClosings: [newClosing, ...state.monthlyClosings],
      auditLogs: [auditEntry, ...state.auditLogs],
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);

    return { success: true, closing: newClosing };
  };

  const reopenFiscalMonth = (id: string, reason: string) => {
    if (currentUser.role === 'vice_tesoureiro' || !can('treasury', 'REOPEN')) {
      return {
        success: false,
        error:
          currentUser.role === 'vice_tesoureiro'
            ? 'O Vice-Tesoureiro não tem autorização para executar ou solicitar a reabertura de meses fiscais.'
            : 'Apenas a Direção Geral tem autorização para reabrir um mês fiscal encerrado.',
      };
    }
    const cleanReason = (reason || '').trim();
    if (cleanReason.length < 5) {
      return { success: false, error: 'É obrigatório fundamentar a reabertura do mês fiscal (mínimo 5 caracteres).' };
    }

    const targetClosing = state.monthlyClosings.find((c) => c.id === id);
    if (!targetClosing) {
      return { success: false, error: 'Registo de fecho fiscal não encontrado.' };
    }
    if (targetClosing.isReopened) {
      return { success: false, error: 'Este fecho fiscal já foi reaberto anteriormente.' };
    }

    const now = getNowISOString();

    const updatedClosings = state.monthlyClosings.map((c) => {
      if (c.id === id) {
        return {
          ...c,
          isReopened: true,
          reopenReason: cleanReason,
          reopenedByUserId: currentUser.id,
          reopenedByName: currentUser.name,
          reopenedAt: now,
        };
      }
      return c;
    });

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'treasury',
      'REABERTURA_MES_FISCAL',
      `Reabertura autorizada do fecho ${targetClosing.month}/${targetClosing.year} (${id}): ${cleanReason}`,
      id,
      `${targetClosing.month.toString().padStart(2, '0')}/${targetClosing.year}`,
      cleanReason
    );

    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      monthlyClosings: updatedClosings,
      auditLogs: [auditEntry, ...state.auditLogs],
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);

    return { success: true };
  };

  // --- ATIVIDADES ---
  const createActivity = (data: Omit<ClubActivity, 'id' | 'createdAt' | 'tasks' | 'attendees'>) => {
    if (!can('activities', 'CREATE')) {
      return { success: false, error: 'Sem permissão para agendar atividades.' };
    }

    const normalizedType = normalizeActivityType(data.type);
    if (!canViceSecretaryScheduleMeetings(currentUser.role) && normalizedType === 'reuniao_comissao') {
      return {
        success: false,
        error: 'O Vice-Secretário não tem autorização para marcar Reuniões da Comissão.',
      };
    }

    if (data.endDate && getActivityDateOnly(data.endDate) < getActivityDateOnly(data.startDate)) {
      return { success: false, error: 'A data de término não pode ser anterior à data de início.' };
    }

    const curState = stateRef.current;
    const now = getNowISOString();

    if (currentUser.role === 'vice_secretario') {
      const authReq = buildViceActivityAuthorization({
        actor: currentUser,
        mode: 'create',
        activityData: { ...data, type: normalizedType },
        existing: curState.viceSecretaryAuthorizations || [],
        nowISO: now,
      });
      const auditEntry = createAuditLog(
        currentUser.id,
        currentUser.name,
        currentUser.role,
        'activities',
        'CRIACAO_ATIVIDADE_VICE_PENDENTE',
        `Vice-Secretário (${currentUser.name}) marcou a atividade "${data.title}"; aguarda autorização do Secretário.`,
        authReq.id,
        data.title
      );
      commitState(
        (prev) => ({
          ...prev,
          updatedAt: now,
          viceSecretaryAuthorizations: [authReq, ...(prev.viceSecretaryAuthorizations || [])],
          auditLogs: [auditEntry, ...prev.auditLogs],
        }),
        { saveLocal: true, pushCloud: true }
      );
      addNotification({
        title: 'Nova Atividade Aguarda Autorização',
        message: `${currentUser.name} (Vice-Secretário) marcou "${data.title}" para ${formatDateAO(data.startDate)} e aguarda a sua autorização.`,
        category: 'member',
        targetModule: 'members',
        targetId: authReq.id,
        recipientRoles: ['secretario'],
        priority: 'alta',
      });
      return { success: true, pendingAuthorization: true };
    }

    const currentYr = curState.settings?.currentYear || getAngolaCurrentYear();

    let seq = curState.activities.length + 1;
    let newId = `ACT-${currentYr}-${seq.toString().padStart(3, '0')}`;
    while (curState.activities.some((a) => a.id === newId)) {
      seq++;
      newId = `ACT-${currentYr}-${seq.toString().padStart(3, '0')}`;
    }

    let generatedExpense: ExpenseRequest | null = null;
    let expenseId: string | undefined = undefined;

    if (data.costEstimatedInCents && data.costEstimatedInCents > 0) {
      let expSeq = curState.expenses.length + 1;
      expenseId = `EXP-${currentYr}-${expSeq.toString().padStart(3, '0')}`;
      while (curState.expenses.some((e) => e.id === expenseId)) {
        expSeq++;
        expenseId = `EXP-${currentYr}-${expSeq.toString().padStart(3, '0')}`;
      }
      generatedExpense = {
        id: expenseId,
        activityId: newId,
        title: `Custo de Atividade: ${data.title}`,
        description: `Orçamento e custo operacional solicitado para a atividade "${data.title}" (${data.department || 'Geral'}) em ${data.location}.`,
        category: 'Atividades e Eventos',
        amountInCents: data.costEstimatedInCents,
        requestedByUserId: currentUser.id,
        requestedByName: currentUser.name,
        status: 'solicitado',
        createdAt: now,
      };
    }

    const isCommissionMeeting = normalizeActivityType(data.type) === 'reuniao_comissao';
    const canAuthorizePortal = canManageActivityPortalVisibility(
      currentUser.role,
      curState.settings.permissionsMatrix
    );
    const allowPortalVisibility =
      isCommissionMeeting || (canAuthorizePortal ? Boolean(data.visibleInMemberPortal) : false);

    const automaticCommissionMemberIds = isCommissionMeeting
      ? resolveAutomaticCommissionMemberIds(curState.members, curState.users)
      : [];
    const customSelectedParticipantIds =
      isCommissionMeeting &&
      canManageCommissionParticipants(currentUser.role) &&
      Array.isArray(data.commissionParticipantIds)
        ? data.commissionParticipantIds.filter((id) => Boolean(id))
        : [];
    const mergedCommissionParticipantIds = isCommissionMeeting
      ? Array.from(new Set([...automaticCommissionMemberIds, ...customSelectedParticipantIds]))
      : undefined;

    const newActivity: ClubActivity = {
      ...data,
      stage: normalizeActivityStage(data.stage),
      department: data.department || 'Instrução Geral',
      id: newId,
      visibleInMemberPortal: allowPortalVisibility,
      memberPortalPublishedByName: allowPortalVisibility ? currentUser.name : undefined,
      memberPortalPublishedAt: allowPortalVisibility ? now : undefined,
      commissionParticipantIds: mergedCommissionParticipantIds,
      rsvps: [],
      tasks: [],
      attendees: [],
      expenseRequestId: expenseId,
      costEstimatedInCents: data.costEstimatedInCents || 0,
      costApprovedInCents: 0,
      costPaidInCents: 0,
      createdAt: now,
    };

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'activities',
      'CRIACAO_ATIVIDADE',
      `Nova atividade agendada: ${data.title}`,
      newId,
      data.title
    );

    const newNotif: ClubNotification = {
      id: `NOTIF-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      title: `Nova Atividade: ${data.title}`,
      message: `Agendada para ${formatDateAO(data.startDate)} no departamento ${data.department || 'Instrução Geral'}. Local: ${data.location}`,
      category: 'announcement',
      targetModule: 'activities',
      priority: 'normal',
      timestamp: now,
      read: false,
    };

    commitState(
      (prev) => {
        const updatedActivities = [newActivity, ...prev.activities.filter((a) => a.id !== newId)];
        const updatedExpenses = generatedExpense
          ? [generatedExpense, ...prev.expenses.filter((e) => e.id !== expenseId)]
          : prev.expenses;
        const updatedAuditLogs = generatedExpense
          ? [
              createAuditLog(
                currentUser.id,
                currentUser.name,
                currentUser.role,
                'treasury',
                'SOLICITACAO_DESPESA_AUTOMATICA',
                `Solicitação de custo gerada automaticamente para a atividade: ${data.title}`,
                generatedExpense.id,
                formatKz(data.costEstimatedInCents)
              ),
              auditEntry,
              ...prev.auditLogs,
            ]
          : [auditEntry, ...prev.auditLogs];

        return {
          ...prev,
          updatedAt: now,
          activities: updatedActivities,
          expenses: updatedExpenses,
          notifications: [newNotif, ...(prev.notifications || [])],
          auditLogs: updatedAuditLogs,
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    // Reproduzir feedback auditivo e nativo se o utilizador atual for destinatário
    const isTargetedForCurrent = isNotificationAuthorizedForUser(newNotif, currentUser);
    if (isTargetedForCurrent) {
      if (soundEnabled) {
        playNotificationSound();
      }
      showNativeNotification(newNotif.title, newNotif.message, { targetModule: newNotif.targetModule });
      addToast(newNotif.title, newNotif.message, 'info');
    }

    return { success: true, activity: newActivity, id: newId };
  };

  const updateActivity = (
    id: string,
    data: Partial<Omit<ClubActivity, 'id' | 'createdAt' | 'tasks' | 'attendees' | 'minute' | 'rsvps'>>
  ) => {
    if (!can('activities', 'EDIT')) {
      return { success: false, error: 'Sem permissão para editar atividades.' };
    }

    const curState = stateRef.current;
    const existing = curState.activities.find((a) => a.id === id);
    if (!existing) {
      return { success: false, error: 'Atividade não encontrada.' };
    }

    const nextTitle = (data.title !== undefined ? data.title : existing.title).trim();
    const nextLocation = (data.location !== undefined ? data.location : existing.location).trim();
    const nextStart = data.startDate !== undefined ? data.startDate : existing.startDate;
    const nextEnd = data.endDate !== undefined ? data.endDate : existing.endDate;

    if (!nextTitle) return { success: false, error: 'O título da atividade é obrigatório.' };
    if (!nextLocation) return { success: false, error: 'O local da atividade é obrigatório.' };
    if (!nextStart) return { success: false, error: 'A data de início é obrigatória.' };
    if (nextEnd && getActivityDateOnly(nextEnd) < getActivityDateOnly(nextStart)) {
      return { success: false, error: 'A data de término não pode ser anterior à data de início.' };
    }

    const nextTypeCheck = normalizeActivityType(data.type !== undefined ? data.type : existing.type);
    if (!canViceSecretaryScheduleMeetings(currentUser.role) && nextTypeCheck === 'reuniao_comissao') {
      return {
        success: false,
        error: 'O Vice-Secretário não pode marcar ou alterar Reuniões da Comissão.',
      };
    }

    const now = getNowISOString();
    if (currentUser.role === 'vice_secretario') {
      const authReq = buildViceActivityAuthorization({
        actor: currentUser,
        mode: 'update',
        activityData: data as Record<string, unknown>,
        targetActivity: existing,
        existing: curState.viceSecretaryAuthorizations || [],
        nowISO: now,
      });
      const auditEntry = createAuditLog(
        currentUser.id,
        currentUser.name,
        currentUser.role,
        'activities',
        'EDICAO_ATIVIDADE_VICE_PENDENTE',
        `Vice-Secretário (${currentUser.name}) submeteu alteração à atividade "${nextTitle}"; aguarda autorização do Secretário.`,
        authReq.id,
        nextTitle
      );
      commitState(
        (prev) => ({
          ...prev,
          updatedAt: now,
          viceSecretaryAuthorizations: [authReq, ...(prev.viceSecretaryAuthorizations || [])],
          auditLogs: [auditEntry, ...prev.auditLogs],
        }),
        { saveLocal: true, pushCloud: true }
      );
      addNotification({
        title: 'Alteração de Atividade Aguarda Autorização',
        message: `${currentUser.name} (Vice-Secretário) alterou a atividade "${nextTitle}" e aguarda a sua autorização.`,
        category: 'member',
        targetModule: 'members',
        targetId: authReq.id,
        recipientRoles: ['secretario'],
        priority: 'normal',
      });
      return { success: true, pendingAuthorization: true };
    }

    const currentYr = curState.settings?.currentYear || getAngolaCurrentYear();
    const canAuthorizePortal = canManageActivityPortalVisibility(
      currentUser.role,
      curState.settings.permissionsMatrix
    );
    const nextType = normalizeActivityType(data.type !== undefined ? data.type : existing.type);
    const isCommissionMeeting = nextType === 'reuniao_comissao';

    const nextVisibleInPortal = isCommissionMeeting
      ? true
      : data.visibleInMemberPortal !== undefined && canAuthorizePortal
      ? Boolean(data.visibleInMemberPortal)
      : Boolean(existing.visibleInMemberPortal);

    const automaticCommissionMemberIds = isCommissionMeeting
      ? resolveAutomaticCommissionMemberIds(curState.members, curState.users)
      : [];
    const nextCommissionParticipantIds = isCommissionMeeting
      ? Array.from(
          new Set([
            ...automaticCommissionMemberIds,
            ...(canManageCommissionParticipants(currentUser.role) &&
            Array.isArray(data.commissionParticipantIds)
              ? data.commissionParticipantIds.filter((pid) => Boolean(pid))
              : existing.commissionParticipantIds || []),
          ])
        )
      : undefined;

    const nextHasCost = data.hasCost !== undefined ? Boolean(data.hasCost) : Boolean(existing.hasCost);
    const nextEstimatedCost =
      nextHasCost && data.costEstimatedInCents !== undefined
        ? Math.max(0, data.costEstimatedInCents)
        : nextHasCost
        ? existing.costEstimatedInCents
        : 0;

    let updatedActivityResult: ClubActivity = existing;

    commitState(
      (prev) => {
        let updatedExpenses = prev.expenses;
        let nextExpenseId = existing.expenseRequestId;

        if (nextHasCost && nextEstimatedCost > 0) {
          const linkedExpense = prev.expenses.find(
            (e) => e.id === existing.expenseRequestId || e.activityId === existing.id
          );
          if (linkedExpense) {
            nextExpenseId = linkedExpense.id;
            if (linkedExpense.status === 'solicitado') {
              updatedExpenses = prev.expenses.map((e) =>
                e.id === linkedExpense.id
                  ? {
                      ...e,
                      title: `Custo de Atividade: ${nextTitle}`,
                      amountInCents: nextEstimatedCost,
                    }
                  : e
              );
            }
          } else {
            let expSeq = prev.expenses.length + 1;
            let newExpenseId = `EXP-${currentYr}-${expSeq.toString().padStart(3, '0')}`;
            while (prev.expenses.some((e) => e.id === newExpenseId)) {
              expSeq++;
              newExpenseId = `EXP-${currentYr}-${expSeq.toString().padStart(3, '0')}`;
            }
            nextExpenseId = newExpenseId;
            const createdExpense: ExpenseRequest = {
              id: newExpenseId,
              activityId: existing.id,
              title: `Custo de Atividade: ${nextTitle}`,
              description: `Orçamento operacional solicitado após edição da atividade "${nextTitle}" em ${nextLocation}.`,
              category: 'Atividades e Eventos',
              amountInCents: nextEstimatedCost,
              requestedByUserId: currentUser.id,
              requestedByName: currentUser.name,
              status: 'solicitado',
              createdAt: now,
            };
            updatedExpenses = [createdExpense, ...prev.expenses];
          }
        } else {
          // Se o custo foi desativado na edição, remove pedidos pendentes ainda em "solicitado"
          const linkedPending = prev.expenses.find(
            (e) =>
              (e.id === existing.expenseRequestId || e.activityId === existing.id) &&
              e.status === 'solicitado'
          );
          if (linkedPending) {
            updatedExpenses = prev.expenses.filter((e) => e.id !== linkedPending.id);
            if (nextExpenseId === linkedPending.id) {
              nextExpenseId = undefined;
            }
          } else if (!nextHasCost) {
            nextExpenseId = undefined;
          }
        }

        updatedActivityResult = {
          ...existing,
          ...data,
          stage: normalizeActivityStage(data.stage !== undefined ? data.stage : existing.stage),
          title: nextTitle,
          location: nextLocation,
          startDate: nextStart,
          endDate: nextEnd || undefined,
          department: (data.department !== undefined ? data.department : existing.department) || 'Instrução Geral',
          hasCost: nextHasCost && nextEstimatedCost > 0,
          costEstimatedInCents: nextEstimatedCost,
          expenseRequestId: nextExpenseId,
          visibleInMemberPortal: nextVisibleInPortal,
          commissionParticipantIds: nextCommissionParticipantIds,
          memberPortalPublishedByName:
            nextVisibleInPortal && !existing.visibleInMemberPortal
              ? currentUser.name
              : existing.memberPortalPublishedByName,
          memberPortalPublishedAt:
            nextVisibleInPortal && !existing.visibleInMemberPortal
              ? now
              : existing.memberPortalPublishedAt,
        };

        const auditEntry = createAuditLog(
          currentUser.id,
          currentUser.name,
          currentUser.role,
          'activities',
          'EDICAO_ATIVIDADE',
          `Atividade atualizada: ${updatedActivityResult.title}`,
          id,
          updatedActivityResult.title
        );

        return {
          ...prev,
          updatedAt: now,
          activities: prev.activities.map((a) => (a.id === id ? updatedActivityResult : a)),
          expenses: updatedExpenses,
          auditLogs: [auditEntry, ...prev.auditLogs],
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    return { success: true, activity: updatedActivityResult };
  };

  const updateActivityStage = (id: string, stage: ClubActivity['stage']) => {
    if (!can('activities', 'EDIT') && !can('associate_director', 'EDIT')) {
      return { success: false, error: 'Sem autorização para alterar a fase da atividade.' };
    }

    const normalizedStage = normalizeActivityStage(stage);
    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'activities',
      'MUDANCA_FASE',
      `Fase alterada para ${normalizedStage}`,
      id
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        activities: prev.activities.map((a) => (a.id === id ? { ...a, stage: normalizedStage } : a)),
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  const decideActivityApproval = (
    id: string,
    decision: 'aprovar' | 'devolver',
    notes?: string
  ) => {
    const curState = stateRef.current;
    if (!canManageActivityPortalVisibility(currentUser.role, curState.settings.permissionsMatrix)) {
      return { success: false, error: 'Apenas o Diretor ou responsável autorizado pode aprovar ou devolver atividades.' };
    }

    const target = curState.activities.find((a) => a.id === id);
    if (!target) {
      return { success: false, error: 'Atividade não encontrada.' };
    }

    if (decision === 'devolver' && !notes?.trim()) {
      return { success: false, error: 'Indique o parecer ou motivo ao devolver a atividade para ajustes.' };
    }

    const now = getNowISOString();
    const nextStage: ClubActivity['stage'] =
      decision === 'aprovar'
        ? normalizeActivityStage(target.stage)
        : 'preparacao';

    const updatedActivity: ClubActivity = {
      ...target,
      isApprovedByDirector: decision === 'aprovar',
      stage: nextStage,
      directorDecisionNotes: notes?.trim() || undefined,
      directorDecisionByName: currentUser.name,
      directorDecisionAt: now,
    };

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'activities',
      decision === 'aprovar' ? 'APROVACAO_ATIVIDADE' : 'DEVOLUCAO_ATIVIDADE',
      decision === 'aprovar'
        ? `Atividade aprovada pela Direção: ${target.title}`
        : `Atividade devolvida para preparação (${target.title}): ${notes?.trim()}`,
      id,
      target.title
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        activities: prev.activities.map((a) => (a.id === id ? updatedActivity : a)),
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  const toggleActivityPortalVisibility = (id: string, visible: boolean) => {
    const curState = stateRef.current;
    if (!canManageActivityPortalVisibility(currentUser.role, curState.settings.permissionsMatrix)) {
      return {
        success: false,
        error: 'Apenas o Diretor pode autorizar ou ocultar atividades no Portal do Membro.',
      };
    }

    const target = curState.activities.find((a) => a.id === id);
    if (!target) {
      return { success: false, error: 'Atividade não encontrada.' };
    }

    const now = getNowISOString();
    const updatedActivity: ClubActivity = {
      ...target,
      visibleInMemberPortal: visible,
      memberPortalPublishedByName: visible ? currentUser.name : target.memberPortalPublishedByName,
      memberPortalPublishedAt: visible ? now : target.memberPortalPublishedAt,
    };

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'activities',
      'VISIBILIDADE_PORTAL_ATIVIDADE',
      visible
        ? `Atividade autorizada no Portal do Membro pelo Diretor: ${target.title}`
        : `Atividade ocultada do Portal do Membro: ${target.title}`,
      id,
      target.title
    );

    const nextNotif: ClubNotification | null = visible
      ? {
          id: `NOTIF-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          title: `Agenda do Clube: ${target.title}`,
          message: `Nova atividade disponível no Portal do Membro para ${formatDateAO(target.startDate)} em ${target.location}.`,
          category: 'announcement',
          targetModule: 'member_portal',
          targetId: target.id,
          recipientRoles: ['membro', 'diretor', 'diretor_associado', 'secretario', 'tesoureiro', 'instrutor', 'capelao'],
          priority: 'normal',
          timestamp: now,
          read: false,
        }
      : null;

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        activities: prev.activities.map((a) => (a.id === id ? updatedActivity : a)),
        notifications: nextNotif ? [nextNotif, ...(prev.notifications || [])] : prev.notifications,
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  const deleteActivity = (id: string) => {
    if (!can('activities', 'ARCHIVE') && !can('activities', 'EDIT') && currentUser.role !== 'diretor' && currentUser.role !== 'admin_tecnico') {
      return { success: false, error: 'Sem autorização para eliminar atividades.' };
    }
    const curState = stateRef.current;
    const act = curState.activities.find((a) => a.id === id);
    if (!act) {
      return { success: false, error: 'Atividade não encontrada.' };
    }

    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'activities',
      'REMOCAO_ATIVIDADE',
      `Atividade eliminada: ${act.title}`,
      id,
      act.title
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        activities: prev.activities.filter((a) => a.id !== id),
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  const updateCommissionParticipants = (activityId: string, participantMemberIds: string[]) => {
    if (!canManageCommissionParticipants(currentUser.role)) {
      return {
        success: false,
        error: 'Apenas a Secretária ou o Diretor podem selecionar participantes para Reuniões da Comissão.',
      };
    }

    const curState = stateRef.current;
    const target = curState.activities.find((a) => a.id === activityId);
    if (!target) {
      return { success: false, error: 'Atividade não encontrada.' };
    }
    if (normalizeActivityType(target.type) !== 'reuniao_comissao') {
      return {
        success: false,
        error: 'A seleção de participantes restritos aplica-se apenas a Reuniões da Comissão.',
      };
    }

    const automaticIds = resolveAutomaticCommissionMemberIds(curState.members, curState.users);
    const cleanedCustomIds = Array.from(new Set((participantMemberIds || []).filter(Boolean)));
    const mergedIds = Array.from(new Set([...automaticIds, ...cleanedCustomIds]));
    const now = getNowISOString();

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'activities',
      'GESTAO_PARTICIPANTES_COMISSAO',
      `Lista de participantes da Reunião da Comissão "${target.title}" atualizada (${mergedIds.length} participante(s) autorizados).`,
      activityId,
      target.title
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        activities: prev.activities.map((a) =>
          a.id === activityId
            ? {
                ...a,
                commissionParticipantIds: mergedIds,
                visibleInMemberPortal: true,
                memberPortalPublishedByName: a.memberPortalPublishedByName || currentUser.name,
                memberPortalPublishedAt: a.memberPortalPublishedAt || now,
              }
            : a
        ),
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  const toggleAttendance = (activityId: string, memberId: string, present: boolean, notes?: string, justified?: boolean) => {
    if (!can('activities', 'EDIT')) return;

    const curState = stateRef.current;
    const targetAct = curState.activities.find((a) => a.id === activityId);
    if (!targetAct) return;

    if (normalizeActivityType(targetAct.type) === 'reuniao_comissao') {
      const targetMember = curState.members.find((m) => m.id === memberId);
      if (!targetMember || !isMemberSelectedForCommission(targetMember, null, targetAct, curState.users)) {
        return;
      }
    }

    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        activities: prev.activities.map((act) => {
          if (act.id === activityId) {
            const existing = act.attendees.filter((att) => att.memberId !== memberId);
            const nextEntry = {
              memberId,
              present,
              ...(justified && !present ? { justified: true } : {}),
              notes,
            };
            return {
              ...act,
              attendees: [...existing, nextEntry],
            };
          }
          return act;
        }),
      }),
      { saveLocal: true, pushCloud: true }
    );
  };

  const batchToggleAttendance = (
    activityId: string,
    memberIds: string[],
    present: boolean,
    notes?: string,
    justified?: boolean
  ) => {
    if (!can('activities', 'EDIT')) {
      return { success: false, error: 'Sem permissão para registar presenças.' };
    }
    if (!memberIds || memberIds.length === 0) {
      return { success: false, error: 'Nenhum membro selecionado para marcação em lote.' };
    }

    const curState = stateRef.current;
    const targetAct = curState.activities.find((a) => a.id === activityId);
    if (!targetAct) {
      return { success: false, error: 'Atividade não encontrada.' };
    }

    const eligibleMemberIds =
      normalizeActivityType(targetAct.type) === 'reuniao_comissao'
        ? memberIds.filter((mId) => {
            const m = curState.members.find((mem) => mem.id === mId);
            return Boolean(m && isMemberSelectedForCommission(m, null, targetAct, curState.users));
          })
        : memberIds;

    if (eligibleMemberIds.length === 0) {
      return {
        success: false,
        error: 'Nenhum dos membros indicados está selecionado para participar nesta Reunião da Comissão.',
      };
    }

    const now = getNowISOString();
    const actionLabel = present
      ? 'Presente'
      : justified
      ? 'Falta Justificada (Licença)'
      : 'Ausente';
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'activities',
      'CHAMADA_EM_LOTE',
      `Chamada em lote (${actionLabel}) aplicada a ${eligibleMemberIds.length} membro(s) em "${targetAct.title}".`,
      activityId,
      targetAct.title
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        activities: applyBatchAttendanceToActivities(
          prev.activities,
          activityId,
          eligibleMemberIds,
          present,
          notes,
          justified
        ),
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  const addTaskToActivity = (activityId: string, task: Omit<ClubActivity['tasks'][0], 'id'>) => {
    if (!can('activities', 'EDIT') && !can('associate_director', 'EDIT')) {
      return { success: false, error: 'Sem permissão para atribuir tarefas.' };
    }
    if (!task.title || !task.title.trim()) {
      return { success: false, error: 'A descrição da tarefa é obrigatória.' };
    }

    const taskId = `TSK-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const now = getNowISOString();
    const cleanTask = {
      ...task,
      title: task.title.trim(),
      id: taskId,
    };

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'activities',
      'CRIACAO_TAREFA',
      `Nova tarefa atribuída: ${cleanTask.title} (${cleanTask.assigneeName || 'Sem responsável'})`,
      taskId,
      cleanTask.title
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        activities: prev.activities.map((act) =>
          act.id === activityId
            ? { ...act, tasks: [...act.tasks, cleanTask] }
            : act
        ),
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  const updateTaskStatus = (activityId: string, taskId: string, status: ClubActivity['tasks'][0]['status']) => {
    if (!can('activities', 'EDIT') && !can('associate_director', 'EDIT')) {
      return { success: false, error: 'Sem permissão para atualizar estado de tarefas.' };
    }

    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'activities',
      'ALTERACAO_ESTADO_TAREFA',
      `Estado da tarefa atualizado para ${status}`,
      taskId
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        activities: prev.activities.map((act) =>
          act.id === activityId
            ? {
                ...act,
                tasks: act.tasks.map((t) => (t.id === taskId ? { ...t, status } : t)),
              }
            : act
        ),
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  const updateTaskInActivity = (
    activityId: string,
    taskId: string,
    updates: Partial<Omit<ActivityTask, 'id'>>
  ) => {
    if (!can('activities', 'EDIT') && !can('associate_director', 'EDIT')) {
      return { success: false, error: 'Sem permissão para editar tarefas.' };
    }
    if (updates.title !== undefined && !updates.title.trim()) {
      return { success: false, error: 'A descrição da tarefa não pode estar vazia.' };
    }

    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'activities',
      'EDICAO_TAREFA',
      `Tarefa atualizada na atividade`,
      taskId
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        activities: prev.activities.map((act) =>
          act.id === activityId
            ? {
                ...act,
                tasks: act.tasks.map((t) =>
                  t.id === taskId
                    ? {
                        ...t,
                        ...updates,
                        title: updates.title !== undefined ? updates.title.trim() : t.title,
                      }
                    : t
                ),
              }
            : act
        ),
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  const deleteTaskFromActivity = (activityId: string, taskId: string) => {
    if (!can('activities', 'EDIT') && !can('associate_director', 'EDIT')) {
      return { success: false, error: 'Sem permissão para eliminar tarefas.' };
    }

    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'activities',
      'REMOCAO_TAREFA',
      `Tarefa removida da atividade`,
      taskId
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        activities: prev.activities.map((act) =>
          act.id === activityId
            ? {
                ...act,
                tasks: act.tasks.filter((t) => t.id !== taskId),
              }
            : act
        ),
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  const saveMinuteToActivity = (
    activityId: string,
    minuteData: Omit<NonNullable<ClubActivity['minute']>, 'id' | 'minuteNumber'>,
    tasksToAdd?: Omit<ActivityTask, 'id'>[]
  ) => {
    if (!can('activities', 'CREATE')) {
      return { success: false, error: 'Sem permissão para redigir atas.' };
    }

    const curState = stateRef.current;
    const currentYear = curState.settings.currentYear;
    const targetActivity = curState.activities.find((a) => a.id === activityId);
    if (!targetActivity || !canActivityHaveMinute(targetActivity.type)) {
      return {
        success: false,
        error: 'Atas só podem ser redigidas quando o tipo de atividade for "Reunião da Comissão".',
      };
    }

    if (
      currentUser.role === 'vice_secretario' &&
      !canDraftActivityMinute(currentUser.role, targetActivity, curState.settings.permissionsMatrix)
    ) {
      return {
        success: false,
        error:
          'O Vice-Secretário só pode redigir uma ata após permissão prévia concedida pela Secretária para esta reunião.',
      };
    }

    const existingMinuteNumber = targetActivity.minute?.minuteNumber;
    const existingDocNumbers = curState.documents.map((d) => d.documentNumber);
    const minuteNumber =
      existingMinuteNumber ||
      generateNextDocumentNumber('ATA', currentYear, existingDocNumbers);
    const now = getNowISOString();

    const resolvedOfficers = resolveMinuteOfficers(curState.users, currentUser);
    const minuteStatus = minuteData.status || 'aprovada';

    const minute = {
      ...minuteData,
      status: minuteStatus,
      chairPerson: resolvedOfficers.chairPerson,
      secretary: resolvedOfficers.secretary,
      id: minuteNumber,
      minuteNumber,
    };

    const contentData = {
      chairPerson: resolvedOfficers.chairPerson,
      chairPersonUserId: resolvedOfficers.chairPersonUserId,
      secretary: resolvedOfficers.secretary,
      secretaryUserId: resolvedOfficers.secretaryUserId,
      local: minuteData.location,
      presentes: minuteData.attendeesCount,
      quorumMet: minuteData.quorumMet,
      minuteStatus,
      agenda: minuteData.agenda,
      deliberacao: minuteData.deliberations,
      deliberations: minuteData.deliberations,
    };

    const docTitle = `Ata da Reunião - ${targetActivity.title}`;

    const generatedTasks: ActivityTask[] = (tasksToAdd || [])
      .filter((t) => t.title && t.title.trim().length > 0)
      .map((t, index) => ({
        ...t,
        title: t.title.trim(),
        id: `TSK-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 5)}`,
      }));

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'activities',
      'EMISSAO_ATA',
      `${existingMinuteNumber ? `Ata ${minuteNumber} atualizada` : `Ata ${minuteNumber} redigida e anexada`} (${minuteStatus === 'rascunho' ? 'Rascunho' : 'Aprovada'})${generatedTasks.length > 0 ? ` com ${generatedTasks.length} tarefa(s) gerada(s)` : ''}`,
      activityId,
      minuteNumber
    );

    commitState(
      (prev) => {
        const existingOfficialDoc = prev.documents.find(
          (d) => d.documentNumber === minuteNumber
        );

        const officialDoc: OfficialDocument = existingOfficialDoc
          ? {
              ...existingOfficialDoc,
              title: docTitle,
              issuedByUserId: currentUser.id,
              issuedByName: currentUser.name,
              issuedByRole: currentUser.role,
              issuedAt: now,
              contentData,
            }
          : {
              id: `DOC-${Date.now()}`,
              documentNumber: minuteNumber,
              documentType: 'ata',
              title: docTitle,
              year: currentYear,
              issuedByUserId: currentUser.id,
              issuedByName: currentUser.name,
              issuedByRole: currentUser.role,
              issuedAt: now,
              contentData,
              isCancelled: false,
            };

        return {
          ...prev,
          updatedAt: now,
          activities: prev.activities.map((a) =>
            a.id === activityId
              ? {
                  ...a,
                  minute,
                  tasks: generatedTasks.length > 0 ? [...a.tasks, ...generatedTasks] : a.tasks,
                }
              : a
          ),
          documents: existingOfficialDoc
            ? prev.documents.map((d) =>
                d.documentNumber === minuteNumber ? officialDoc : d
              )
            : [officialDoc, ...prev.documents],
          auditLogs: [auditEntry, ...prev.auditLogs],
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    return { success: true, minuteNumber };
  };

  const submitActivityRsvp = (
    activityId: string,
    status: ActivityRsvpStatus,
    note?: string
  ) => {
    const curState = stateRef.current;
    const member = getStrictLinkedMember(currentUser, curState.members);
    if (!member) {
      return {
        success: false,
        error: 'A sua conta não está vinculada a nenhuma ficha oficial de membro.',
      };
    }

    const targetActivity = curState.activities.find((a) => a.id === activityId);
    if (!targetActivity) {
      return { success: false, error: 'Atividade não encontrada.' };
    }
    if (targetActivity.visibleInMemberPortal !== true) {
      return {
        success: false,
        error: 'Esta atividade não está autorizada pelo Diretor para visualização no Portal do Membro.',
      };
    }
    if (normalizeActivityStage(targetActivity.stage) === 'realizado') {
      return {
        success: false,
        error: 'Esta atividade já foi realizada.',
      };
    }

    const now = getNowISOString();
    const statusLabel =
      status === 'vou' ? 'Vou Participar' : status === 'talvez' ? 'Talvez' : 'Não Posso Ir';
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'member_portal',
      'CONFIRMACAO_PRESENCA_ATIVIDADE',
      `${member.fullName} confirmou "${statusLabel}" para "${targetActivity.title}"`,
      activityId,
      targetActivity.title
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        activities: prev.activities.map((act) => {
          if (act.id !== activityId) return act;
          const filtered = (act.rsvps || []).filter((r) => r.memberId !== member.id);
          return {
            ...act,
            rsvps: [
              ...filtered,
              {
                memberId: member.id,
                memberName: member.fullName,
                status,
                note: note?.trim() || undefined,
                updatedAt: now,
              },
            ],
          };
        }),
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  // --- FORMAÇÃO ---
  const updateTrainingProgress = (
    progressId: string,
    completedReqs: number[],
    notes?: string
  ) => {
    if (!can('training', 'EDIT')) {
      return { success: false, error: 'Apenas os instrutores podem registar requisitos concluídos.' };
    }

    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        trainingProgress: prev.trainingProgress.map((prg) =>
          prg.id === progressId
            ? {
                ...prg,
                completedRequirements: completedReqs,
                instructorValidated: true,
                observations: notes || prg.observations,
                updatedAt: now,
              }
            : prg
        ),
      }),
      { saveLocal: true, pushCloud: true }
    );

    logAction('training', 'ATUALIZACAO_REQUISITOS', `Progresso de formação atualizado pelo instrutor`, progressId);
    return { success: true };
  };

  const createTrainingProgress = (
    memberId: string,
    type: 'classe' | 'especialidade',
    targetId: string,
    targetTitle: string,
    totalRequirements: number
  ) => {
    if (!can('training', 'CREATE')) {
      return { success: false, error: 'Sem permissão para inscrever membro em módulo ou medalha.' };
    }

    const now = getNowISOString();
    const nextId = `PRG-${Date.now().toString().slice(-4)}-${Math.random().toString(36).slice(2, 5)}`;
    const newProgress: MemberTrainingProgress = {
      id: nextId,
      memberId,
      type,
      targetId,
      targetTitle,
      completedRequirements: [],
      totalRequirements,
      instructorUserId: currentUser.id,
      instructorName: currentUser.name,
      instructorValidated: false,
      finalAuthorizedApproval: false,
      updatedAt: now,
    };

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        trainingProgress: [newProgress, ...prev.trainingProgress],
      }),
      { saveLocal: true, pushCloud: true }
    );

    logAction('training', 'INICIO_CLASSE', `Membro inscrito em ${targetTitle}`, nextId, targetTitle);
    return { success: true };
  };

  const batchEnrollTrainingProgress = (data: {
    memberIds: string[];
    type: 'classe' | 'especialidade';
    targetId: string;
    targetTitle: string;
    totalRequirements: number;
    instructorUserId?: string;
    instructorName?: string;
  }) => {
    if (!can('training', 'CREATE') && !can('associate_director', 'EDIT')) {
      return { success: false, error: 'Sem permissão para inscrever membros em lote em módulos ou medalhas.' };
    }

    const uniqueMemberIds = Array.from(new Set((data.memberIds || []).filter(Boolean)));
    if (uniqueMemberIds.length === 0) {
      return { success: false, error: 'Selecione pelo menos um membro elegível para inscrição.' };
    }

    const curState = stateRef.current;
    const normalizedTitle = data.targetTitle.trim().toLowerCase();
    const alreadyEnrolledIds = new Set(
      curState.trainingProgress
        .filter(
          (tp) =>
            tp.type === data.type &&
            (tp.targetId === data.targetId || tp.targetTitle.trim().toLowerCase() === normalizedTitle)
        )
        .map((tp) => tp.memberId)
    );

    const eligibleIds = uniqueMemberIds.filter((id) => !alreadyEnrolledIds.has(id));
    const skippedCount = uniqueMemberIds.length - eligibleIds.length;
    if (eligibleIds.length === 0) {
      return {
        success: false,
        error: 'Todos os membros selecionados já estão inscritos neste módulo ou medalha.',
      };
    }

    const now = getNowISOString();
    const instructorUserId = data.instructorUserId || currentUser.id;
    const instructorName = data.instructorName || currentUser.name;

    const createdItems: MemberTrainingProgress[] = eligibleIds.map((memberId, idx) => ({
      id: `PRG-${Date.now().toString().slice(-4)}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      memberId,
      type: data.type,
      targetId: data.targetId,
      targetTitle: data.targetTitle,
      completedRequirements: [],
      totalRequirements: data.totalRequirements,
      instructorUserId,
      instructorName,
      instructorValidated: false,
      finalAuthorizedApproval: false,
      updatedAt: now,
    }));

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'training',
      'INSCRICAO_LOTE_FORMACAO',
      `Inscrição em lote em "${data.targetTitle}": ${createdItems.length} inscrito(s)${skippedCount > 0 ? `, ${skippedCount} já matriculado(s)` : ''} · Instrutor: ${instructorName}`,
      data.targetId,
      data.targetTitle
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        trainingProgress: [...createdItems, ...prev.trainingProgress],
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true, createdCount: createdItems.length, skippedCount };
  };

  const assignTrainingInstructor = (
    progressId: string,
    instructorUserId: string,
    instructorName: string
  ) => {
    if (!can('training', 'EDIT') && !can('associate_director', 'EDIT')) {
      return { success: false, error: 'Sem permissão para atribuir ou alterar o instrutor responsável.' };
    }

    const curState = stateRef.current;
    const target = curState.trainingProgress.find((p) => p.id === progressId);
    if (!target) {
      return { success: false, error: 'Registo de formação não encontrado.' };
    }

    const cleanName = instructorName.trim();
    if (!cleanName) {
      return { success: false, error: 'Selecione um instrutor válido.' };
    }

    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'training',
      'ATRIBUICAO_INSTRUTOR_FORMACAO',
      `Instrutor de "${target.targetTitle}" atualizado para ${cleanName}`,
      progressId,
      target.targetTitle
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        trainingProgress: prev.trainingProgress.map((p) =>
          p.id === progressId
            ? {
                ...p,
                instructorUserId,
                instructorName: cleanName,
                updatedAt: now,
              }
            : p
        ),
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  const batchUpdateTrainingRequirements = (data: {
    progressIds: string[];
    requirementNumber: number;
    completed: boolean;
    notes?: string;
  }) => {
    if (!can('training', 'EDIT') && !can('associate_director', 'EDIT')) {
      return { success: false, updatedCount: 0, error: 'Sem permissão para registar chamada curricular em lote.' };
    }

    const uniqueIds = Array.from(new Set((data.progressIds || []).filter(Boolean)));
    if (uniqueIds.length === 0) {
      return { success: false, updatedCount: 0, error: 'Selecione pelo menos um registo de membro.' };
    }

    const curState = stateRef.current;
    const now = getNowISOString();
    const { updatedList, updatedCount } = applyBatchTrainingRequirementUpdate(
      curState.trainingProgress,
      uniqueIds,
      data.requirementNumber,
      data.completed,
      now,
      data.notes
    );

    if (updatedCount === 0) {
      return {
        success: false,
        updatedCount: 0,
        error: 'Nenhuma alteração aplicada (os membros selecionados já possuem este estado ou investidura homologada).',
      };
    }

    const firstTarget = curState.trainingProgress.find((p) => uniqueIds.includes(p.id));
    const targetLabel = firstTarget?.targetTitle || 'Módulo/Medalha';
    const actionLabel = data.completed ? 'Concluído' : 'Pendente';

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'training',
      'CHAMADA_CURRICULAR_LOTE',
      `Chamada curricular em lote ("${targetLabel}", Requisito #${data.requirementNumber} → ${actionLabel}): ${updatedCount} membro(s) atualizado(s)`,
      firstTarget?.targetId || uniqueIds[0],
      targetLabel
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        trainingProgress: updatedList,
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true, updatedCount };
  };

  const approveFinalTraining = (progressId: string) => {
    if (
      !can('training', 'APPROVE') &&
      currentUser.role !== 'diretor' &&
      currentUser.role !== 'instrutor' &&
      currentUser.role !== 'admin_tecnico'
    ) {
      return { success: false, error: 'Apenas a Direção ou Instrutores autorizados têm permissão para aprovar investiduras.' };
    }

    const curState = stateRef.current;
    const item = curState.trainingProgress.find((p) => p.id === progressId);
    if (!item) return { success: false, error: 'Registo de formação não encontrado.' };

    const classObj = item.type === 'classe'
      ? curState.classes.find((c) => c.id === item.targetId || c.code === item.targetId || c.title?.toLowerCase() === item.targetTitle?.toLowerCase())
      : null;
    const specObj = item.type === 'especialidade'
      ? curState.specialties.find((s) => s.id === item.targetId || s.code === item.targetId || s.title?.toLowerCase() === item.targetTitle?.toLowerCase())
      : null;

    const actualReqs = (item.type === 'classe' ? classObj?.requirements : specObj?.requirements) || [];
    const totalCount = actualReqs.length > 0 ? actualReqs.length : (item.totalRequirements || 8);
    const allCompleted = Array.from({ length: totalCount }, (_, i) => i + 1);
    const now = getNowISOString();

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        trainingProgress: prev.trainingProgress.map((p) =>
          p.id === progressId
            ? {
                ...p,
                totalRequirements: totalCount,
                completedRequirements: allCompleted,
                instructorValidated: true,
                finalAuthorizedApproval: true,
                approvedByDirectorId: currentUser.id,
                approvedAt: now,
                updatedAt: now,
              }
            : p
        ),
      }),
      { saveLocal: true, pushCloud: true }
    );

    logAction(
      'training',
      'VALIDACAO_FINAL_INVESTIDURA',
      `Investidura autorizada e validada por ${currentUser.name} (${ROLE_LABELS[currentUser.role]?.label || currentUser.role}) para ${item.targetTitle} (Membro: ${item.memberId})`,
      progressId,
      item.targetTitle
    );
    return { success: true };
  };

  const revokeTrainingApproval = (progressId: string) => {
    if (
      !can('training', 'APPROVE') &&
      currentUser.role !== 'diretor' &&
      currentUser.role !== 'instrutor' &&
      currentUser.role !== 'admin_tecnico'
    ) {
      return { success: false, error: 'Apenas a Direção ou Instrutores autorizados têm permissão para reabrir aprovações de investidura.' };
    }

    const curState = stateRef.current;
    const item = curState.trainingProgress.find((p) => p.id === progressId);
    if (!item) return { success: false, error: 'Registo de formação não encontrado.' };

    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        trainingProgress: prev.trainingProgress.map((p) =>
          p.id === progressId
            ? {
                ...p,
                finalAuthorizedApproval: false,
                approvedByDirectorId: undefined,
                approvedAt: undefined,
                updatedAt: now,
              }
            : p
        ),
      }),
      { saveLocal: true, pushCloud: true }
    );

    logAction('training', 'REVOGACAO_INVESTIDURA', `Aprovação de investidura reaberta para reavaliação de ${item.targetTitle}`, progressId, item.targetTitle);
    return { success: true };
  };

  const deleteTrainingProgress = (progressId: string) => {
    if (
      !can('training', 'APPROVE') &&
      currentUser.role !== 'diretor' &&
      currentUser.role !== 'admin_tecnico'
    ) {
      return { success: false, error: 'Apenas a Direção possui permissão para retirar/desmatricular um membro do módulo ou medalha.' };
    }

    const curState = stateRef.current;
    const item = curState.trainingProgress.find((p) => p.id === progressId);
    if (!item) return { success: false, error: 'Registo de formação não encontrado.' };

    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        trainingProgress: prev.trainingProgress.filter((p) => p.id !== progressId),
      }),
      { saveLocal: true, pushCloud: true }
    );

    logAction('training', 'DESMATRICULA_CLASSE', `Membro desmatriculado/retirado de ${item.targetTitle}`, progressId, item.targetTitle);
    return { success: true };
  };

  const createTrainingClass = (data: {
    title: string;
    code?: string;
    minimumAge: number;
    requirements?: string[];
  }) => {
    if (!can('training', 'CREATE') && !can('training', 'ADMIN') && currentUser.role !== 'diretor' && currentUser.role !== 'instrutor' && currentUser.role !== 'admin_tecnico') {
      return { success: false, error: 'Apenas Diretores e Instrutores autorizados podem criar novos módulos.' };
    }
    if (!data.title.trim()) {
      return { success: false, error: 'O título do módulo é obrigatório.' };
    }

    const code = (data.code && data.code.trim()) 
      ? data.code.trim().toUpperCase() 
      : data.title.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 15);

    const reqs = data.requirements && data.requirements.length > 0 
      ? data.requirements.map(r => r.trim()).filter(Boolean)
      : [];

    const newClass: TrainingClass = {
      id: `CLS-${Date.now().toString().slice(-6)}`,
      code,
      title: data.title.trim(),
      minimumAge: Number(data.minimumAge) || 10,
      requirementsCount: reqs.length,
      requirements: reqs,
      active: true,
    };

    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        classes: [...prev.classes, newClass],
      }),
      { saveLocal: true, pushCloud: true }
    );

    logAction('training', 'CRIACAO_CLASSE', `Novo módulo criado: ${newClass.title} (${newClass.code}) com ${reqs.length} requisitos`, newClass.id, newClass.title);
    return { success: true, id: newClass.id };
  };

  const updateTrainingClass = (
    id: string,
    titleOrData: string | { title: string; code?: string; minimumAge?: number; requirements?: string[] },
    minimumAge?: number,
    requirementsCount?: number
  ) => {
    if (!can('training', 'EDIT') && !can('training', 'ADMIN') && currentUser.role !== 'diretor' && currentUser.role !== 'admin_tecnico' && currentUser.role !== 'instrutor') {
      return { success: false, error: 'Não possui permissão para editar módulos.' };
    }

    let title: string;
    let code: string | undefined;
    let minAge: number | undefined = minimumAge;
    let reqs: string[] | undefined;
    let reqCount: number | undefined = requirementsCount;

    if (typeof titleOrData === 'object' && titleOrData !== null) {
      title = titleOrData.title;
      code = titleOrData.code;
      minAge = titleOrData.minimumAge !== undefined ? titleOrData.minimumAge : minAge;
      reqs = titleOrData.requirements;
      if (reqs) {
        reqCount = reqs.length;
      }
    } else {
      title = titleOrData;
    }

    const now = getNowISOString();
    commitState(
      (prev) => {
        const exists = prev.classes.some((c) => c.id === id);
        let updatedClasses: TrainingClass[];

        if (exists) {
          updatedClasses = prev.classes.map((c) => {
            if (c.id === id) {
              const finalReqs = reqs !== undefined ? reqs.map(r => r.trim()).filter(Boolean) : c.requirements;
              const finalCount = finalReqs && finalReqs.length > 0 ? finalReqs.length : (reqCount !== undefined ? reqCount : c.requirementsCount);
              return {
                ...c,
                title: title.trim() || c.title,
                ...(code ? { code: code.trim().toUpperCase() } : {}),
                ...(minAge !== undefined ? { minimumAge: minAge } : {}),
                requirementsCount: finalCount,
                requirements: finalReqs,
              };
            }
            return c;
          });
        } else {
          const finalReqs = reqs !== undefined ? reqs.map(r => r.trim()).filter(Boolean) : [];
          const finalCount = finalReqs.length > 0 ? finalReqs.length : (reqCount || 8);
          const newClass: TrainingClass = {
            id,
            code: code ? code.trim().toUpperCase() : id,
            title: title.trim() || id,
            minimumAge: minAge || 10,
            requirementsCount: finalCount,
            requirements: finalReqs,
            active: true,
          };
          updatedClasses = [...prev.classes, newClass];
        }

        const updatedProgress = prev.trainingProgress.map((p) => {
          if (p.targetId === id || p.targetTitle.toLowerCase() === title.trim().toLowerCase()) {
            const cls = updatedClasses.find(c => c.id === id);
            const newTotal = cls ? cls.requirementsCount : (reqCount || p.totalRequirements);
            return {
              ...p,
              targetId: id,
              targetTitle: title.trim() || p.targetTitle,
              totalRequirements: newTotal,
            };
          }
          return p;
        });

        return {
          ...prev,
          updatedAt: now,
          classes: updatedClasses,
          trainingProgress: updatedProgress,
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    logAction('training', 'ATUALIZACAO_CLASSE', `Módulo atualizado: ${title}`, id, title);
    return { success: true };
  };

  const createSpecialtyHonor = (data: {
    title: string;
    code?: string;
    category: SpecialtyHonor['category'];
    requirements?: string[];
  }) => {
    if (!can('training', 'CREATE') && !can('training', 'ADMIN') && currentUser.role !== 'diretor' && currentUser.role !== 'instrutor' && currentUser.role !== 'admin_tecnico') {
      return { success: false, error: 'Apenas Diretores e Instrutores autorizados podem criar novas medalhas.' };
    }
    if (!data.title.trim()) {
      return { success: false, error: 'O título da medalha é obrigatório.' };
    }

    const code = (data.code && data.code.trim())
      ? data.code.trim().toUpperCase()
      : `ESP-${data.title.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 15)}`;

    const reqs = data.requirements && data.requirements.length > 0
      ? data.requirements.map(r => r.trim()).filter(Boolean)
      : [];

    const newSpecialty: SpecialtyHonor = {
      id: `ESP-${Date.now().toString().slice(-6)}`,
      code,
      title: data.title.trim(),
      category: data.category || 'habilidades',
      requirementsCount: reqs.length,
      requirements: reqs,
      active: true,
    };

    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        specialties: [...prev.specialties, newSpecialty],
      }),
      { saveLocal: true, pushCloud: true }
    );

    logAction('training', 'CRIACAO_ESPECIALIDADE', `Nova medalha criada: ${newSpecialty.title} (${newSpecialty.category}) com ${reqs.length} requisitos`, newSpecialty.id, newSpecialty.title);
    return { success: true, id: newSpecialty.id };
  };

  const updateSpecialtyHonor = (
    id: string,
    titleOrData: string | { title: string; code?: string; category?: SpecialtyHonor['category']; requirements?: string[] },
    category?: string,
    requirementsCount?: number
  ) => {
    if (!can('training', 'EDIT') && !can('training', 'ADMIN') && currentUser.role !== 'diretor' && currentUser.role !== 'admin_tecnico' && currentUser.role !== 'instrutor') {
      return { success: false, error: 'Não possui permissão para editar medalhas.' };
    }

    let title: string;
    let code: string | undefined;
    let cat: SpecialtyHonor['category'] | undefined = category as SpecialtyHonor['category'];
    let reqs: string[] | undefined;
    let reqCount: number | undefined = requirementsCount;

    if (typeof titleOrData === 'object' && titleOrData !== null) {
      title = titleOrData.title;
      code = titleOrData.code;
      cat = titleOrData.category || cat;
      reqs = titleOrData.requirements;
      if (reqs) {
        reqCount = reqs.length;
      }
    } else {
      title = titleOrData;
    }

    const now = getNowISOString();
    commitState(
      (prev) => {
        const exists = prev.specialties.some((s) => s.id === id);
        let updatedSpecialties: SpecialtyHonor[];

        if (exists) {
          updatedSpecialties = prev.specialties.map((s) => {
            if (s.id === id) {
              const finalReqs = reqs !== undefined ? reqs.map(r => r.trim()).filter(Boolean) : s.requirements;
              const finalCount = finalReqs && finalReqs.length > 0 ? finalReqs.length : (reqCount !== undefined ? reqCount : s.requirementsCount);
              return {
                ...s,
                title: title.trim() || s.title,
                ...(code ? { code: code.trim().toUpperCase() } : {}),
                ...(cat ? { category: cat } : {}),
                requirementsCount: finalCount,
                requirements: finalReqs,
              };
            }
            return s;
          });
        } else {
          const finalReqs = reqs !== undefined ? reqs.map(r => r.trim()).filter(Boolean) : [];
          const finalCount = finalReqs.length > 0 ? finalReqs.length : (reqCount || 6);
          const newSpec: SpecialtyHonor = {
            id,
            code: code ? code.trim().toUpperCase() : id,
            title: title.trim() || id,
            category: cat || 'habilidades',
            requirementsCount: finalCount,
            requirements: finalReqs,
            active: true,
          };
          updatedSpecialties = [...prev.specialties, newSpec];
        }

        const updatedProgress = prev.trainingProgress.map((p) => {
          if (p.targetId === id || p.targetTitle.toLowerCase() === title.trim().toLowerCase()) {
            const esp = updatedSpecialties.find(s => s.id === id);
            const newTotal = esp ? esp.requirementsCount : (reqCount || p.totalRequirements);
            return {
              ...p,
              targetId: id,
              targetTitle: title.trim() || p.targetTitle,
              totalRequirements: newTotal,
            };
          }
          return p;
        });

        return {
          ...prev,
          updatedAt: now,
          specialties: updatedSpecialties,
          trainingProgress: updatedProgress,
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    logAction('training', 'ATUALIZACAO_ESPECIALIDADE', `Formação/Medalha atualizada: ${title}`, id, title);
    return { success: true };
  };

  const deleteTrainingClass = (id: string) => {
    if (!can('training', 'ADMIN') && !can('training', 'EDIT') && !['diretor', 'admin_tecnico', 'instrutor', 'secretario'].includes(currentUser.role)) {
      return { success: false, error: 'Apenas Diretores, Secretários e Instrutores têm autorização para remover módulos.' };
    }
    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        classes: prev.classes.filter((c) => c.id !== id),
        trainingProgress: prev.trainingProgress.filter((p) => p.targetId !== id),
      }),
      { saveLocal: true, pushCloud: true }
    );
    logAction('training', 'REMOCAO_CLASSE', `Módulo removido: ${id}`, id);
    return { success: true };
  };

  const deleteSpecialtyHonor = (id: string) => {
    if (!can('training', 'ADMIN') && !can('training', 'EDIT') && !['diretor', 'admin_tecnico', 'instrutor', 'secretario'].includes(currentUser.role)) {
      return { success: false, error: 'Apenas Diretores, Secretários e Instrutores têm autorização para remover medalhas.' };
    }
    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        specialties: prev.specialties.filter((s) => s.id !== id),
        trainingProgress: prev.trainingProgress.filter((p) => p.targetId !== id),
      }),
      { saveLocal: true, pushCloud: true }
    );
    logAction('training', 'REMOCAO_ESPECIALIDADE', `Medalha removida: ${id}`, id);
    return { success: true };
  };

  const addUnit = (name: string, leaderUserId?: string) => {
    if (
      currentUser.role !== 'diretor' &&
      currentUser.role !== 'diretor_associado' &&
      currentUser.role !== 'secretario' &&
      currentUser.role !== 'admin_tecnico' &&
      !can('associate_director', 'EDIT')
    ) {
      return { success: false, error: 'Apenas a Direção e o Secretário podem adicionar novas equipas.' };
    }
    const trimmedName = name.trim();
    if (!trimmedName) {
      return { success: false, error: 'Informe o nome da equipa.' };
    }
    const duplicateUnit = state.settings.units.find(
      (u) => u.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicateUnit) {
      return { success: false, error: `Já existe uma equipa registada com o nome "${duplicateUnit.name}".` };
    }

    const sanitizedLeaderUserId =
      leaderUserId && !state.users.some((u) => u.id === leaderUserId && u.role === 'admin_tecnico')
        ? leaderUserId
        : undefined;

    const now = getNowISOString();
    const newUnit = {
      id: `UNT-${Date.now().toString().slice(-4)}`,
      name: trimmedName,
      leaderUserId: sanitizedLeaderUserId,
      active: true,
    };
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'settings',
      'CRIACAO_UNIDADE',
      `Equipa criada: ${trimmedName}`,
      newUnit.id,
      trimmedName
    );
    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      settings: {
        ...state.settings,
        units: [...state.settings.units, newUnit],
      },
      auditLogs: [auditEntry, ...state.auditLogs],
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);
    return { success: true };
  };

  const updateUnit = (id: string, name: string, leaderUserId?: string) => {
    if (
      currentUser.role !== 'diretor' &&
      currentUser.role !== 'diretor_associado' &&
      currentUser.role !== 'secretario' &&
      currentUser.role !== 'admin_tecnico' &&
      !can('associate_director', 'EDIT')
    ) {
      return { success: false, error: 'Apenas a Direção e o Secretário podem editar equipas.' };
    }
    const trimmedName = name.trim();
    if (!trimmedName) {
      return { success: false, error: 'Informe o nome da equipa.' };
    }
    const existingUnit = state.settings.units.find((u) => u.id === id);
    if (!existingUnit) {
      return { success: false, error: 'Equipa não encontrada.' };
    }
    const duplicateUnit = state.settings.units.find(
      (u) => u.id !== id && u.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicateUnit) {
      return { success: false, error: `Já existe outra equipa registada com o nome "${duplicateUnit.name}".` };
    }

    const sanitizedLeaderUserId =
      leaderUserId && !state.users.some((u) => u.id === leaderUserId && u.role === 'admin_tecnico')
        ? leaderUserId
        : undefined;

    const now = getNowISOString();
    const oldName = existingUnit.name;
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'settings',
      'ATUALIZACAO_UNIDADE',
      `Equipa atualizada: ${trimmedName}`,
      id,
      trimmedName
    );
    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      settings: {
        ...state.settings,
        units: state.settings.units.map((u) =>
          u.id === id
            ? { id: u.id, name: trimmedName, leaderUserId: sanitizedLeaderUserId, active: u.active !== false }
            : u
        ),
      },
      members:
        oldName && oldName !== trimmedName
          ? state.members.map((m) => (m.unitOrTeam === oldName ? { ...m, unitOrTeam: trimmedName, updatedAt: now } : m))
          : state.members,
      teamChatMessages:
        oldName && oldName !== trimmedName
          ? (state.teamChatMessages || []).map((msg) =>
              msg.unitId === id ? { ...msg, unitName: trimmedName } : msg
            )
          : state.teamChatMessages || [],
      teamTasks:
        oldName && oldName !== trimmedName
          ? (state.teamTasks || []).map((t) => (t.unitId === id ? { ...t } : t))
          : state.teamTasks || [],
      teamNotes:
        oldName && oldName !== trimmedName
          ? (state.teamNotes || []).map((n) => (n.unitId === id ? { ...n } : n))
          : state.teamNotes || [],
      teamAwards:
        oldName && oldName !== trimmedName
          ? (state.teamAwards || []).map((a) => (a.unitId === id ? { ...a } : a))
          : state.teamAwards || [],
      auditLogs: [auditEntry, ...state.auditLogs],
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);
    return { success: true };
  };

  const deleteUnit = (id: string) => {
    if (
      currentUser.role !== 'diretor' &&
      currentUser.role !== 'diretor_associado' &&
      currentUser.role !== 'secretario' &&
      currentUser.role !== 'admin_tecnico' &&
      !can('associate_director', 'EDIT')
    ) {
      return { success: false, error: 'Apenas a Direção e o Secretário podem remover equipas.' };
    }
    const target = state.settings.units.find((u) => u.id === id);
    if (!target) {
      return { success: false, error: 'Equipa não encontrada.' };
    }

    const now = getNowISOString();
    const unitName = target.name;
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'settings',
      'REMOCAO_UNIDADE',
      `Equipa removida: ${unitName}`,
      id,
      unitName
    );
    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      settings: {
        ...state.settings,
        units: state.settings.units.filter((u) => u.id !== id),
      },
      members: unitName
        ? state.members.map((m) => (m.unitOrTeam === unitName ? { ...m, unitOrTeam: undefined, updatedAt: now } : m))
        : state.members,
      teamChatMessages: (state.teamChatMessages || []).filter((msg) => msg.unitId !== id),
      teamTasks: (state.teamTasks || []).filter((t) => t.unitId !== id),
      teamNotes: (state.teamNotes || []).filter((n) => n.unitId !== id),
      teamAwards: (state.teamAwards || []).filter((a) => a.unitId !== id),
      auditLogs: [auditEntry, ...state.auditLogs],
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);
    return { success: true };
  };

  const assignMemberToUnit = (memberId: string, unitOrTeam?: string) => {
    const isAllowed =
      currentUser.role === 'secretario' ||
      currentUser.role === 'vice_secretario' ||
      currentUser.role === 'diretor' ||
      currentUser.role === 'diretor_associado' ||
      currentUser.role === 'admin_tecnico' ||
      can('members', 'EDIT') ||
      can('associate_director', 'EDIT');
    if (!isAllowed) {
      return { success: false, error: 'Apenas a Direção, Secretaria e Administração podem alocar membros em equipas.' };
    }
    const targetMember = state.members.find((m) => m.id === memberId);
    if (!targetMember) {
      return { success: false, error: 'Membro não encontrado.' };
    }
    if (isDirectionMember(targetMember, state.users) && unitOrTeam?.trim()) {
      return {
        success: false,
        error: 'Membros com cargo de Direção (Diretor, Diretor-associado ou Secretário) não fazem parte de equipas — na sua ficha consta automaticamente "Direção".',
      };
    }
    const now = getNowISOString();
    const trimmedTarget = unitOrTeam ? unitOrTeam.trim() : undefined;

    if (currentUser.role === 'vice_secretario') {
      const authReq = buildViceMemberUpdateAuthorization({
        actor: currentUser,
        targetMember,
        updates: { unitOrTeam: trimmedTarget || undefined },
        existing: stateRef.current.viceSecretaryAuthorizations || [],
        nowISO: now,
      });
      commitState(
        (prev) => ({
          ...prev,
          updatedAt: now,
          viceSecretaryAuthorizations: [authReq, ...(prev.viceSecretaryAuthorizations || [])],
        }),
        { saveLocal: true, pushCloud: true }
      );
      addNotification({
        title: 'Alocação de Equipa Aguarda Autorização',
        message: `${currentUser.name} (Vice-Secretário) propôs alocar ${targetMember.fullName} à equipa "${trimmedTarget || 'Nenhuma'}" e aguarda a sua autorização.`,
        category: 'member',
        targetModule: 'members',
        targetId: authReq.id,
        recipientRoles: ['secretario'],
        priority: 'normal',
      });
      return { success: true, pendingAuthorization: true };
    }

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'ALOCACAO_EQUIPA',
      `Membro ${targetMember.fullName} alocado à equipa: ${trimmedTarget || 'Nenhuma'}`,
      memberId,
      targetMember.fullName
    );
    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      members: state.members.map((m) =>
        m.id === memberId ? { ...m, unitOrTeam: trimmedTarget || undefined, updatedAt: now } : m
      ),
      auditLogs: [auditEntry, ...state.auditLogs],
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);
    return { success: true };
  };

  const updateMemberCategory = (memberId: string, category: MemberCategory) => {
    const isAllowed =
      currentUser.role === 'admin_tecnico' ||
      currentUser.role === 'secretario' ||
      currentUser.role === 'vice_secretario' ||
      currentUser.role === 'diretor' ||
      currentUser.role === 'diretor_associado' ||
      can('members', 'EDIT') ||
      can('associate_director', 'EDIT');
    if (!isAllowed) {
      return { success: false, error: 'Apenas a Direção, Administrador e Secretário podem editar as categorias dos membros.' };
    }
    const targetMember = state.members.find((m) => m.id === memberId);
    if (!targetMember) {
      return { success: false, error: 'Membro não encontrado.' };
    }
    const now = getNowISOString();

    if (currentUser.role === 'vice_secretario') {
      const authReq = buildViceMemberUpdateAuthorization({
        actor: currentUser,
        targetMember,
        updates: { category },
        existing: stateRef.current.viceSecretaryAuthorizations || [],
        nowISO: now,
      });
      commitState(
        (prev) => ({
          ...prev,
          updatedAt: now,
          viceSecretaryAuthorizations: [authReq, ...(prev.viceSecretaryAuthorizations || [])],
        }),
        { saveLocal: true, pushCloud: true }
      );
      addNotification({
        title: 'Alteração de Categoria Aguarda Autorização',
        message: `${currentUser.name} (Vice-Secretário) propôs alterar a categoria de ${targetMember.fullName} para "${category}" e aguarda autorização.`,
        category: 'member',
        targetModule: 'members',
        targetId: authReq.id,
        recipientRoles: ['secretario'],
        priority: 'normal',
      });
      return { success: true, pendingAuthorization: true };
    }

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'ALTERACAO_CATEGORIA',
      `Categoria do membro ${targetMember.fullName} alterada para: ${category}`,
      memberId,
      targetMember.fullName
    );
    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      members: state.members.map((m) => (m.id === memberId ? { ...m, category, updatedAt: now } : m)),
      auditLogs: [auditEntry, ...state.auditLogs],
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);
    return { success: true };
  };

  const batchAssignMembersToUnit = (memberIds: string[], unitOrTeam?: string) => {
    const isAllowed =
      currentUser.role === 'secretario' ||
      currentUser.role === 'diretor' ||
      currentUser.role === 'diretor_associado' ||
      currentUser.role === 'admin_tecnico' ||
      can('members', 'EDIT') ||
      can('associate_director', 'EDIT');
    if (!isAllowed) {
      return { success: false, error: 'Sem permissão para alocar membros em equipas em lote.' };
    }
    if (!memberIds || memberIds.length === 0) {
      return { success: false, error: 'Selecione pelo menos um membro.' };
    }

    const live = stateRef.current;
    const now = getNowISOString();
    const result = applyBatchAssignMembersToUnit(live.members, live.users, memberIds, unitOrTeam, now);
    if (result.updatedCount === 0) {
      return {
        success: false,
        error:
          result.skippedCount > 0
            ? 'Os membros selecionados já pertencem a esta equipa ou integram a Direção do Clube.'
            : 'Nenhum membro elegível encontrado.',
      };
    }

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'ALOCACAO_EQUIPA_LOTE',
      `Alocação em lote à equipa "${unitOrTeam?.trim() || 'Sem Equipa'}": ${result.updatedCount} atualizado(s)${result.skippedCount ? `, ${result.skippedCount} ignorado(s)` : ''}.`,
      undefined,
      unitOrTeam?.trim() || 'Sem Equipa'
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        members: applyBatchAssignMembersToUnit(prev.members, prev.users, memberIds, unitOrTeam, now).updatedMembers,
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true, updatedCount: result.updatedCount, skippedCount: result.skippedCount };
  };

  const batchUpdateMembersCategory = (memberIds: string[], category: MemberCategory) => {
    const isAllowed =
      currentUser.role === 'admin_tecnico' ||
      currentUser.role === 'secretario' ||
      currentUser.role === 'diretor' ||
      currentUser.role === 'diretor_associado' ||
      can('members', 'EDIT') ||
      can('associate_director', 'EDIT');
    if (!isAllowed) {
      return { success: false, error: 'Sem permissão para alterar categorias em lote.' };
    }
    if (!memberIds || memberIds.length === 0) {
      return { success: false, error: 'Selecione pelo menos um membro.' };
    }

    const live = stateRef.current;
    const now = getNowISOString();
    const result = applyBatchUpdateMembersCategory(live.members, memberIds, category, now);
    if (result.updatedCount === 0) {
      return { success: false, error: 'Todos os membros selecionados já possuem esta categoria.' };
    }

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'ALTERACAO_CATEGORIA_LOTE',
      `Categoria alterada em lote para "${category}": ${result.updatedCount} membro(s) atualizado(s).`,
      undefined,
      category
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        members: applyBatchUpdateMembersCategory(prev.members, memberIds, category, now).updatedMembers,
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true, updatedCount: result.updatedCount, skippedCount: result.skippedCount };
  };

  const batchUpdateMembersDocumentationStatus = (
    memberIds: string[],
    documentationStatus: MemberDocumentationStatus,
    missingDocumentsNote?: string
  ) => {
    const isAllowed =
      currentUser.role === 'secretario' ||
      currentUser.role === 'admin_tecnico' ||
      can('members', 'EDIT') ||
      currentUser.role === 'diretor' ||
      currentUser.role === 'diretor_associado';
    if (!isAllowed) {
      return { success: false, error: 'Sem autorização para definir a situação documental em lote.' };
    }
    if (!memberIds || memberIds.length === 0) {
      return { success: false, error: 'Selecione pelo menos um membro.' };
    }
    const cleanNote = (missingDocumentsNote || '').trim();
    if (documentationStatus === 'falta_documento' && cleanNote.length < 3) {
      return {
        success: false,
        error: 'Indique qual ou quais documentos estão em falta (mínimo 3 caracteres).',
      };
    }

    const live = stateRef.current;
    const now = getNowISOString();
    const result = applyBatchUpdateMembersDocumentationStatus(
      live.members,
      memberIds,
      documentationStatus,
      cleanNote,
      currentUser,
      now
    );
    if (result.updatedCount === 0) {
      return { success: false, error: 'Nenhum membro selecionado encontrado.' };
    }

    const statusDesc =
      documentationStatus === 'regularizado'
        ? 'Regularizado (documentação completa)'
        : `Falta de Documento (${cleanNote})`;

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'SITUACAO_DOCUMENTAL_LOTE',
      `Situação documental em lote definida como "${statusDesc}" para ${result.updatedCount} membro(s).`,
      undefined,
      statusDesc
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        members: applyBatchUpdateMembersDocumentationStatus(
          prev.members,
          memberIds,
          documentationStatus,
          cleanNote,
          currentUser,
          now
        ).updatedMembers,
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true, updatedCount: result.updatedCount, skippedCount: result.skippedCount };
  };

  const batchRenewMembersAnnual = (memberIds: string[], year: number) => {
    if (!can('members', 'ADMIN')) {
      return { success: false, error: 'Apenas a Direção ou Secretaria podem validar a renovação anual.' };
    }
    if (!memberIds || memberIds.length === 0) {
      return { success: false, error: 'Selecione pelo menos um membro.' };
    }

    const live = stateRef.current;
    const now = getNowISOString();
    const result = applyBatchRenewMembersAnnual(live.members, memberIds, year, now);
    if (result.updatedCount === 0) {
      return {
        success: false,
        error: `Nenhum membro ativo selecionado está elegível para renovação para o ano ${year}.`,
      };
    }

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'RENOVACAO_ANUAL_LOTE',
      `Renovação anual em lote para o ano ${year}: ${result.updatedCount} membro(s) atualizado(s).`,
      undefined,
      `Ano ${year}`
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        members: applyBatchRenewMembersAnnual(prev.members, memberIds, year, now).updatedMembers,
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true, updatedCount: result.updatedCount, skippedCount: result.skippedCount };
  };

  const deleteMember = (id: string, directionAuthorized?: boolean, reason?: string) => {
    // 1. Verificação na grelha de permissões (members: DELETE ou members: ADMIN)
    // Contas vinculadas são eliminadas automaticamente sem necessidade de autorização prévia do Administrador Técnico (audit: ADMIN)
    const hasDeletePerm = can('members', 'DELETE') || can('members', 'ADMIN');
    if (!hasDeletePerm) {
      return { success: false, error: 'Sem permissão na grelha (members: DELETE ou members: ADMIN) para eliminar definitivamente membros.' };
    }
    const isDirectorOrAdmin = currentUser.role === 'diretor' || currentUser.role === 'admin_tecnico';
    if (!isDirectorOrAdmin && !hasDeletePerm && !directionAuthorized) {
      return { success: false, error: 'A eliminação definitiva exige permissão na grelha ou autorização da Direção do Clube.' };
    }

    const now = getNowISOString();
    const target = state.members.find(m => m.id === id);
    if (!target) return { success: false, error: 'Membro não encontrado.' };
    const memberName = target.fullName;
    const cleanReason = reason?.trim();

    // Atualiza eventual pedido de autorização pendente/aprovado para executado
    const updatedRequests = (state.deletionRequests || []).map(r => {
      if (r.targetId === id && r.operationType === 'eliminacao' && (r.status === 'pendente' || r.status === 'aprovado') && !r.executedAt) {
        return {
          ...r,
          status: 'executado' as const,
          decidedByUserId: r.decidedByUserId || currentUser.id,
          decidedByName: r.decidedByName || currentUser.name,
          decidedAt: r.decidedAt || now,
          executedAt: now,
          executedByUserId: currentUser.id,
          executedByName: currentUser.name,
        };
      }
      return r;
    });

    // REGRA 2.4: Preserva integralmente recibos, movimentos financeiros, comprovativos e documentos oficiais
    // E elimina automaticamente qualquer conta de utilizador vinculada sem exigir autorização prévia do administrador
    const { updatedUsers, removedUsers } = removeLinkedAccountsForMember(state.users, target);
    if (removedUsers.length > 0) {
      removedUsers.forEach((u) => {
        removePushSubscription(u.id).catch(() => {});
      });
    }

    const auditEntries: AuditLogEntry[] = [
      createAuditLog(
        currentUser.id,
        currentUser.name,
        currentUser.role,
        'members',
        'ELIMINACAO_MEMBRO',
        `Membro eliminado definitivamente por ${currentUser.name} (${ROLE_LABELS[currentUser.role]?.label || currentUser.role}): ${memberName}`,
        id,
        memberName,
        cleanReason
      ),
      ...removedUsers.map((linkedUser) =>
        createAuditLog(
          currentUser.id,
          currentUser.name,
          currentUser.role,
          'audit',
          'ELIMINACAO_CONTA_VINCULADA',
          `Conta vinculada eliminada automaticamente (${linkedUser.email}) com a eliminação do membro ${memberName}, sem necessidade de autorização prévia do administrador.`,
          linkedUser.id,
          linkedUser.email,
          cleanReason
        )
      ),
    ];

    const { updatedEnrollmentRequests, removedRequests } = removeEnrollmentRequestsForDeletedMember(
      state.enrollmentRequests,
      target
    );

    if (removedRequests.length > 0 && auditEntries[0]) {
      auditEntries[0] = {
        ...auditEntries[0],
        details: `${auditEntries[0].details} Ficha(s) de inscrição associada(s) também eliminada(s) (${removedRequests.map((r) => r.protocolNumber).join(', ')}).`,
      };
    }

    const removedReqIds = new Set(removedRequests.map((r) => r.id));
    const updatedNotifications =
      removedReqIds.size > 0
        ? (state.notifications || []).filter((n) => !n.targetId || !removedReqIds.has(n.targetId))
        : state.notifications || [];

    const newState = {
      ...state,
      members: state.members.filter(m => m.id !== id),
      users: updatedUsers,
      deletionRequests: updatedRequests,
      enrollmentRequests: updatedEnrollmentRequests,
      notifications: updatedNotifications,
      auditLogs: [...auditEntries, ...state.auditLogs],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);
    return { success: true };
  };

  // --- DOCUMENTOS OFICIAIS ---
  const createOfficialDoc = (
    type: OfficialDocument['documentType'],
    title: string,
    content: Record<string, unknown>,
    issuedToName?: string,
    issuedToMemberId?: string
  ) => {
    if (!can('documents', 'CREATE')) {
      return { success: false, error: 'Sem permissão para emitir documentos oficiais.' };
    }

    const prefixMap: Record<OfficialDocument['documentType'], string> = {
      recibo: 'REC',
      mapa_financeiro: 'MAP',
      folha_presenca: 'PRE',
      ata: 'ATA',
      declaracao_membro: 'DEC',
      certificado: 'CRT',
      relatorio_anual: 'REL',
    };

    const prefix = prefixMap[type] || 'DOC';
    const year = state.settings.currentYear;
    const existingNums = state.documents.map((d) => d.documentNumber);
    const docNumber = generateNextDocumentNumber(prefix, year, existingNums);

    const finalIssuedToName = issuedToName && issuedToName.trim() ? issuedToName.trim() : (state.members[0]?.fullName || 'Membro do Clube');
    const finalIssuedToMemberId = issuedToMemberId && issuedToMemberId.trim() ? issuedToMemberId.trim() : state.members[0]?.id;

    const now = getNowISOString();
    const newDoc: OfficialDocument = {
      id: `DOC-${Date.now()}`,
      documentNumber: docNumber,
      documentType: type,
      title,
      year,
      issuedToName: finalIssuedToName,
      issuedToMemberId: finalIssuedToMemberId,
      issuedByUserId: currentUser.id,
      issuedByName: currentUser.name,
      issuedByRole: currentUser.role,
      issuedAt: now,
      contentData: content,
      isCancelled: false,
    };

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'documents',
      'EMISSAO_DOCUMENTO',
      `Emissão de documento ${docNumber}: ${title}`,
      docNumber,
      title
    );

    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      documents: [newDoc, ...state.documents],
      auditLogs: [auditEntry, ...state.auditLogs],
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);
    return { success: true, docNumber };
  };

  const cancelOfficialDoc = (id: string, reason: string) => {
    if (!can('documents', 'ARCHIVE')) {
      return { success: false, error: 'Sem autorização para anular documentos oficiais.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { success: false, error: 'Obrigatório especificar o motivo da anulação.' };
    }

    const targetDoc = state.documents.find((d) => d.id === id);
    if (!targetDoc) {
      return { success: false, error: 'Documento oficial não encontrado.' };
    }
    if (targetDoc.isCancelled) {
      return { success: false, error: 'Este documento já se encontra anulado.' };
    }

    const now = getNowISOString();
    const cleanReason = reason.trim();
    const updatedDocuments = state.documents.map((d) =>
      d.id === id
        ? {
            ...d,
            isCancelled: true,
            cancellationReason: cleanReason,
            cancelledAt: now,
          }
        : d
    );

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'documents',
      'ANULACAO_DOCUMENTO',
      `Documento ${targetDoc.documentNumber} anulado: ${cleanReason}`,
      id,
      targetDoc.documentNumber,
      cleanReason
    );

    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      documents: updatedDocuments,
      auditLogs: [auditEntry, ...state.auditLogs],
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);
    return { success: true };
  };

  // --- PORTAL DO MEMBRO & PEDIDOS ---
  // --- CIRCULARES ---
  const createCircular = (data: Omit<Circular, 'id' | 'publishedAt' | 'publishedByUserId' | 'publishedByName' | 'readBy'>) => {
    if (
      !can('requests', 'CREATE') &&
      currentUser.role !== 'diretor' &&
      currentUser.role !== 'diretor_associado' &&
      currentUser.role !== 'admin_tecnico' &&
      currentUser.role !== 'secretario'
    ) {
      return { success: false, error: 'Sem autorização para publicar circulares oficiais.' };
    }

    const now = getNowISOString();
    const newCircular: Circular = {
      ...data,
      id: `CIRC-${Date.now()}`,
      publishedAt: now,
      publishedByUserId: currentUser.id,
      publishedByName: currentUser.name,
      readBy: [],
    };

    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      circulars: [newCircular, ...state.circulars],
    };

    saveStateToStorage(nextState);
    setState(nextState);
    pushToFirestore(nextState);

    addNotification({
      title: `Circular Oficial: ${data.title}`,
      message: 'Uma nova circular oficial foi publicada. Consulte o Portal do Membro.',
      category: 'announcement',
      targetModule: 'member_portal',
      priority: data.priority === 'urgente' ? 'urgente' : data.priority === 'alta' ? 'alta' : 'normal',
    });

    logAction('requests', 'PUBLICACAO_CIRCULAR', `Circular publicada: ${data.title}`, newCircular.id, data.title);
    return { success: true };
  };

  const markCircularAsRead = (circularId: string) => {
    const linked = getStrictLinkedMember(currentUser, state.members);
    if (!linked) return;
    const memberId = linked.id;

    const circular = state.circulars.find(c => c.id === circularId);
    if (!circular || circular.readBy.includes(memberId)) return;

    const now = getNowISOString();
    const updatedCirculars = state.circulars.map(c => 
      c.id === circularId ? { ...c, readBy: [...c.readBy, memberId] } : c
    );

    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      circulars: updatedCirculars,
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);
  };

  const deleteCircular = (circularId: string) => {
    if (!can('requests', 'ADMIN') && currentUser.role !== 'admin_tecnico' && currentUser.role !== 'diretor' && currentUser.role !== 'secretario') {
      return;
    }

    const circular = state.circulars.find(c => c.id === circularId);
    if (!circular) return;

    const now = getNowISOString();
    const updatedCirculars = state.circulars.filter(c => c.id !== circularId);

    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      circulars: updatedCirculars,
    };

    saveStateToStorage(nextState);
    setState(nextState);
    pushToFirestore(nextState);

    logAction('requests', 'REMOCAO_CIRCULAR', `Circular removida: ${circular.title}`, circularId, circular.title);
  };



  // --- CAPELANIA DIGITAL ---
  const submitChaplaincyRequest = (data: {
    category: ChaplaincyCategory;
    subject: string;
    message: string;
    confidential: boolean;
  }) => {
    if (!can('chaplaincy', 'CREATE')) {
      return { success: false, error: 'Sem permissão para enviar pedidos de capelania.' };
    }
    if (!data.subject.trim() || !data.message.trim()) {
      return { success: false, error: 'O assunto e a mensagem são obrigatórios.' };
    }

    const curState = stateRef.current;
    const memberId = currentUser.linkedMemberId || currentUser.id;
    const member = curState.members.find((m) => m.id === memberId);
    const memberName = member ? member.fullName : currentUser.name;

    let seq = (curState.chaplaincyRequests || []).length + 1;
    let newId = `CHAP-${curState.settings.currentYear}-${seq.toString().padStart(3, '0')}`;
    while ((curState.chaplaincyRequests || []).some((r) => r.id === newId)) {
      seq++;
      newId = `CHAP-${curState.settings.currentYear}-${seq.toString().padStart(3, '0')}`;
    }

    const now = getNowISOString();
    const newReq: ChaplaincyRequest = {
      id: newId,
      memberId,
      memberName,
      category: data.category,
      subject: data.subject.trim(),
      message: data.message.trim(),
      confidential: data.confidential,
      status: 'pendente',
      createdAt: now,
    };

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        chaplaincyRequests: [newReq, ...(prev.chaplaincyRequests || [])],
      }),
      { saveLocal: true, pushCloud: true }
    );

    addNotification({
      title: 'Novo Pedido de Capelania Digital',
      message: `${memberName} enviou um pedido de apoio pastoral: "${data.subject}"`,
      category: 'request',
      targetModule: 'chaplaincy',
      recipientRoles: ['capelao', 'diretor'],
      isConfidential: true,
      priority: data.confidential ? 'urgente' : 'normal',
    });

    logAction('chaplaincy', 'ENVIO_PEDIDO_CAPELANIA', `Pedido de capelania submetido por ${memberName}: ${data.subject}`, newId, data.subject);
    return { success: true };
  };

  const respondToChaplaincyRequest = (
    requestId: string,
    status: ChaplaincyStatus,
    responseNotes: string
  ) => {
    if (!can('chaplaincy', 'APPROVE')) {
      return { success: false, error: 'Sem permissão para responder a pedidos de capelania.' };
    }
    if (!responseNotes.trim()) {
      return { success: false, error: 'É obrigatório escrever uma resposta ou nota de acompanhamento.' };
    }

    const curState = stateRef.current;
    const targetReq = (curState.chaplaincyRequests || []).find((r) => r.id === requestId);
    if (!targetReq) {
      return { success: false, error: 'Pedido de capelania não encontrado.' };
    }

    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        chaplaincyRequests: (prev.chaplaincyRequests || []).map((r) =>
          r.id === requestId
            ? {
                ...r,
                status,
                responseNotes: responseNotes.trim(),
                respondedBy: `${currentUser.name} (${ROLE_LABELS[currentUser.role]?.label || currentUser.role})`,
                respondedAt: now,
              }
            : r
        ),
      }),
      { saveLocal: true, pushCloud: true }
    );

    addNotification({
      title: `Pedido de Capelania Respondido`,
      message: `O Capelão / Diretor respondeu ao seu pedido confidencial de capelania: "${targetReq.subject || requestId}"`,
      category: 'request',
      targetModule: 'chaplaincy',
      recipientUserId: targetReq.memberId,
      isConfidential: true,
      priority: status === 'respondido' ? 'normal' : 'alta',
    });

    logAction('chaplaincy', 'RESPOSTA_CAPELANIA', `Pedido de capelania ${requestId} atualizado para ${status}`, requestId, responseNotes);
    return { success: true };
  };

  // --- SUGESTÕES À DIREÇÃO (CANAL CONFIDENCIAL MEMBRO ↔ DIRETOR) ---
  const submitMemberSuggestion = (data: {
    category: SuggestionCategory;
    subject: string;
    content: string;
    isAnonymous?: boolean;
  }) => {
    const liveState = stateRef.current;
    const linkedMember = getStrictLinkedMember(currentUser, liveState.members);
    if (!linkedMember) {
      return { success: false, error: 'Apenas utilizadores vinculados a um membro podem enviar sugestões pelo Portal do Membro.' };
    }
    if (!data.subject.trim() || !data.content.trim()) {
      return { success: false, error: 'O assunto e o conteúdo da sugestão são obrigatórios.' };
    }

    const memberId = linkedMember.id;
    const memberName = linkedMember.fullName || currentUser.name;
    const memberManualNumber = linkedMember.manualNumber;

    const year = liveState.settings.currentYear;
    const pattern = new RegExp(`^SUG-${year}-(\\d+)$`);
    let maxSeq = 0;
    for (const sug of liveState.suggestions || []) {
      const m = String(sug.id || '').match(pattern);
      if (m) {
        const parsed = parseInt(m[1], 10);
        if (parsed > maxSeq) maxSeq = parsed;
      }
    }
    const nextSeq = Math.max(maxSeq + 1, (liveState.suggestions || []).length + 1)
      .toString()
      .padStart(4, '0');
    const newId = `SUG-${year}-${nextSeq}`;
    const now = getNowISOString();

    const newSuggestion: MemberSuggestion = {
      id: newId,
      memberId,
      memberName,
      memberManualNumber,
      isAnonymous: Boolean(data.isAnonymous),
      category: data.category,
      subject: data.subject.trim(),
      content: data.content.trim(),
      status: 'pendente',
      viewedByDirector: false,
      createdAt: now,
      updatedAt: now,
    };

    commitState(
      (prev) => ({
        ...prev,
        suggestions: [newSuggestion, ...(prev.suggestions || [])],
        updatedAt: now,
      }),
      { saveLocal: true, pushCloud: true }
    );

    const authorLabel = data.isAnonymous ? 'Um membro (Confidencial/Anónimo)' : memberName;
    addNotification({
      title: '💡 Nova Sugestão de Membro à Direção',
      message: `${authorLabel} enviou uma nova sugestão confidencial: "${data.subject.trim()}". Acesse a aba da Direção no Portal do Membro para consultar.`,
      category: 'system',
      targetModule: 'member_portal',
      recipientRole: 'diretor',
      isConfidential: true,
      priority: 'alta',
    });

    addToast('Sugestão Enviada com Sucesso', 'A sua sugestão foi encaminhada confidencialmente ao Diretor do Clube.', 'success');
    logAction('member_portal', 'ENVIO_SUGESTAO_DIRECAO', `Sugestão confidencial enviada à Direção: ${data.subject.trim()}`, newId, data.subject.trim());
    return { success: true };
  };

  const markSuggestionAsViewed = (suggestionId: string) => {
    if (currentUser.role !== 'diretor' && currentUser.role !== 'admin_tecnico') {
      return { success: false, error: 'Apenas a Direção pode marcar sugestões como visualizadas.' };
    }

    const now = getNowISOString();
    let authorMemberId = '';
    let suggestionSubject = '';

    const updatedSuggestions = (state.suggestions || []).map((s) => {
      if (s.id === suggestionId) {
        authorMemberId = s.memberId;
        suggestionSubject = s.subject;
        return {
          ...s,
          viewedByDirector: true,
          viewedAt: now,
          viewedByDirectorName: currentUser.name,
          status: s.status === 'pendente' ? ('visualizado' as const) : s.status,
          updatedAt: now,
        };
      }
      return s;
    });

    const newState = {
      ...state,
      suggestions: updatedSuggestions,
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    if (authorMemberId) {
      addNotification({
        title: '👁️ Sugestão Visualizada pela Direção',
        message: `O Diretor visualizou a sua sugestão "${suggestionSubject}".`,
        category: 'member',
        targetModule: 'member_portal',
        recipientUserId: authorMemberId,
        isConfidential: true,
        priority: 'normal',
      });
    }

    addToast('Marcado como Visualizado', 'A sugestão foi sinalizada como visualizada pela Direção.', 'info');
    logAction('member_portal', 'VISUALIZACAO_SUGESTAO', `Diretor ${currentUser.name} visualizou a sugestão ${suggestionId}`, suggestionId, suggestionSubject);
    return { success: true };
  };

  const respondToSuggestion = (suggestionId: string, responseContent: string, markAsViewed: boolean = true) => {
    if (currentUser.role !== 'diretor' && currentUser.role !== 'admin_tecnico') {
      return { success: false, error: 'Apenas a Direção pode emitir respostas a sugestões dos membros.' };
    }

    const now = getNowISOString();
    let authorMemberId = '';
    let suggestionSubject = '';

    const updatedSuggestions = (state.suggestions || []).map((s) => {
      if (s.id === suggestionId) {
        authorMemberId = s.memberId;
        suggestionSubject = s.subject;
        const hasContent = Boolean(responseContent && responseContent.trim());
        return {
          ...s,
          responseContent: hasContent ? responseContent.trim() : undefined,
          respondedAt: hasContent ? now : undefined,
          respondedByDirectorName: hasContent ? currentUser.name : undefined,
          viewedByDirector: markAsViewed ? true : s.viewedByDirector,
          viewedAt: markAsViewed && !s.viewedAt ? now : s.viewedAt,
          viewedByDirectorName: markAsViewed && !s.viewedByDirectorName ? currentUser.name : s.viewedByDirectorName,
          status: hasContent ? ('respondido' as const) : (markAsViewed || s.viewedByDirector ? ('visualizado' as const) : ('pendente' as const)),
          updatedAt: now,
        };
      }
      return s;
    });

    const newState = {
      ...state,
      suggestions: updatedSuggestions,
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    if (authorMemberId && responseContent.trim()) {
      addNotification({
        title: '💬 Resposta do Diretor à sua Sugestão',
        message: `O Diretor respondeu à sua sugestão confidencial "${suggestionSubject}". Consulte a resposta no Portal do Membro.`,
        category: 'member',
        targetModule: 'member_portal',
        recipientUserId: authorMemberId,
        isConfidential: true,
        priority: 'alta',
      });
    }

    addToast('Resposta Guardada', 'A resposta confidencial do Diretor foi gravada com sucesso.', 'success');
    logAction('member_portal', 'RESPOSTA_SUGESTAO', `Diretor ${currentUser.name} respondeu à sugestão ${suggestionId}`, suggestionId, suggestionSubject);
    return { success: true };
  };

  const deleteSuggestion = (suggestionId: string) => {
    const target = (state.suggestions || []).find((s) => s.id === suggestionId);
    if (!target) return { success: false, error: 'Sugestão não encontrada.' };

    const isAuthor = target.memberId === (currentUser.linkedMemberId || currentUser.id);
    const isDirector = currentUser.role === 'diretor' || currentUser.role === 'admin_tecnico';

    if (!isAuthor && !isDirector) {
      return { success: false, error: 'Sem permissão para remover esta sugestão.' };
    }

    const now = getNowISOString();
    const newState = {
      ...state,
      suggestions: (state.suggestions || []).filter((s) => s.id !== suggestionId),
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    addToast('Sugestão Removida', 'A sugestão confidencial foi eliminada com sucesso.', 'info');
    logAction('member_portal', 'REMOCAO_SUGESTAO', `Sugestão ${suggestionId} eliminada`, suggestionId, target.subject);
    return { success: true };
  };

  const submitPortalRequest = (data: {
    category: MemberPortalRequest['category'];
    requestSubtype?: MemberPortalRequest['requestSubtype'];
    subject: string;
    details: string;
    proposedChanges?: MemberPortalRequest['proposedChanges'];
    attachmentFileName?: string;
    attachmentBase64?: string;
    attachmentTargetType?: MemberPortalRequest['attachmentTargetType'];
    attachmentDocumentTitle?: string;
    markDocumentationRegularized?: boolean;
    resubmittedFromRequestId?: string;
  }) => {
    if (!can('member_portal', 'VIEW')) {
      return { success: false, error: 'Sem permissão para submeter pedidos no Portal do Membro.' };
    }

    const curState = stateRef.current;
    const linkedMember = getStrictLinkedMember(currentUser, curState.members);
    if (!linkedMember) {
      return {
        success: false,
        error: 'Apenas utilizadores vinculados a um membro oficial podem submeter pedidos à Secretaria.',
      };
    }

    const subject = (data.subject || '').trim();
    const details = (data.details || '').trim();
    if (!subject) {
      return { success: false, error: 'Indique o assunto do pedido de atualização.' };
    }

    const cleanedChanges: MemberPortalRequest['proposedChanges'] | undefined = data.proposedChanges
      ? Object.entries(data.proposedChanges).reduce<NonNullable<MemberPortalRequest['proposedChanges']>>(
          (acc, [k, v]) => {
            if (typeof v === 'string' && v.trim()) {
              (acc as Record<string, string>)[k] = v.trim();
            }
            return acc;
          },
          {}
        )
      : undefined;

    const hasCleanedChanges = Boolean(cleanedChanges && Object.keys(cleanedChanges).length > 0);
    const hasAttachment = Boolean(data.attachmentBase64 && data.attachmentBase64.trim());
    if (!details && !hasCleanedChanges && !hasAttachment) {
      return { success: false, error: 'Indique os novos valores, detalhes ou anexe o documento solicitado.' };
    }

    const cleanFileName = (data.attachmentFileName || '').trim();
    const cleanDocTitle = (data.attachmentDocumentTitle || '').trim();
    const cleanResubmitId = (data.resubmittedFromRequestId || '').trim();

    const now = getNowISOString();
    const existingIds = (curState.requests || []).map((r) => r.id);
    const reqId = generateNextDocumentNumber('REQ', curState.settings.currentYear, existingIds);
    const assignedRole: RoleType = data.category === 'tesouraria' ? 'tesoureiro' : 'secretario';

    const newRequest: MemberPortalRequest = {
      id: reqId,
      memberId: linkedMember.id,
      memberName: linkedMember.fullName,
      category: data.category,
      ...(data.requestSubtype ? { requestSubtype: data.requestSubtype } : {}),
      subject,
      details:
        details ||
        (hasAttachment
          ? `Envio de documento para a Secretaria (${cleanFileName || 'Anexo'}).`
          : 'Solicitação de atualização cadastral conforme campos preenchidos.'),
      ...(cleanFileName ? { proofAttachmentName: cleanFileName, attachmentFileName: cleanFileName } : {}),
      ...(hasAttachment ? { attachmentBase64: data.attachmentBase64 } : {}),
      ...(hasAttachment && data.attachmentTargetType ? { attachmentTargetType: data.attachmentTargetType } : {}),
      ...(hasAttachment && cleanDocTitle ? { attachmentDocumentTitle: cleanDocTitle } : {}),
      ...(data.markDocumentationRegularized !== undefined
        ? { markDocumentationRegularized: Boolean(data.markDocumentationRegularized) }
        : {}),
      ...(cleanResubmitId ? { resubmittedFromRequestId: cleanResubmitId } : {}),
      ...(hasCleanedChanges && cleanedChanges ? { proposedChanges: cleanedChanges } : {}),
      status: 'pendente',
      assignedRole,
      history: [
        {
          status: 'pendente',
          updatedBy: linkedMember.fullName,
          updatedAt: now,
          note: cleanResubmitId
            ? `Pedido corrigido e reenviado em substituição de ${cleanResubmitId}.`
            : 'Pedido submetido pelo membro no Portal do Membro.',
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        requests: [newRequest, ...(prev.requests || [])],
      }),
      { saveLocal: true, pushCloud: true }
    );

    const notifTitle = cleanResubmitId
      ? 'Pedido Cadastral Corrigido e Reenviado'
      : data.requestSubtype === 'regularizacao_documental'
      ? 'Documento de Regularização Enviado'
      : data.requestSubtype === 'renovacao_bi'
      ? 'Atualização de B.I. Submetida'
      : 'Novo Pedido de Atualização Cadastral';

    addNotification({
      title: notifTitle,
      message: `${linkedMember.fullName} enviou (${subject}) para análise da Secretaria.`,
      category: data.category === 'tesouraria' ? 'financial' : 'request',
      targetModule: data.category === 'tesouraria' ? 'treasury' : 'members',
      priority: data.requestSubtype === 'regularizacao_documental' ? 'alta' : 'normal',
    });

    logAction(
      'member_portal',
      cleanResubmitId
        ? 'REENVIO_PEDIDO_CADASTRAL'
        : data.requestSubtype === 'regularizacao_documental'
        ? 'ENVIO_REGULARIZACAO_DOCUMENTAL'
        : 'PEDIDO_ATUALIZACAO_CADASTRAL',
      `Pedido ${reqId} submetido por ${linkedMember.fullName}: ${subject}${cleanResubmitId ? ` (reenvio de ${cleanResubmitId})` : ''}`,
      reqId,
      linkedMember.fullName
    );

    return { success: true, request: newRequest };
  };

  const respondToRequest = (
    requestId: string,
    status: MemberPortalRequest['status'],
    responseNotes: string,
    options?: { applyChanges?: boolean; markDocumentationRegularized?: boolean }
  ) => {
    const curState = stateRef.current;
    const req = (curState.requests || []).find((r) => r.id === requestId);
    if (!req) {
      return { success: false, error: 'Pedido não encontrado.' };
    }

    const canHandleSecretary =
      can('members', 'EDIT') ||
      currentUser.role === 'secretario' ||
      currentUser.role === 'vice_secretario' ||
      currentUser.role === 'diretor' ||
      currentUser.role === 'admin_tecnico';
    const canHandleTreasury =
      req.category === 'tesouraria' &&
      (can('treasury', 'APPROVE') || currentUser.role === 'tesoureiro');

    if (!canHandleSecretary && !canHandleTreasury) {
      return { success: false, error: 'Sem permissão para analisar ou responder a este pedido.' };
    }

    const cleanNotes = (responseNotes || '').trim();
    if (status === 'rejeitado' && !cleanNotes) {
      return { success: false, error: 'Indique o motivo da rejeição para conhecimento do membro.' };
    }

    const now = getNowISOString();
    const shouldApplyChanges =
      Boolean(options?.applyChanges) &&
      (status === 'aprovado' || status === 'concluido') &&
      hasApplicablePortalRequestChanges(req);
    const shouldRegularizeDocs =
      Boolean(options?.markDocumentationRegularized) &&
      (status === 'aprovado' || status === 'concluido');

    if (currentUser.role === 'vice_secretario') {
      const authReq = buildViceRequestReviewAuthorization({
        actor: currentUser,
        request: req,
        proposedStatus: status,
        responseNotes: cleanNotes,
        applyChanges: shouldApplyChanges,
        markDocumentationRegularized: shouldRegularizeDocs,
        existing: curState.viceSecretaryAuthorizations || [],
        nowISO: now,
      });
      const auditEntry = createAuditLog(
        currentUser.id,
        currentUser.name,
        currentUser.role,
        'members',
        'ANALISE_PEDIDO_VICE_PENDENTE',
        `Vice-Secretário (${currentUser.name}) analisou o pedido ${req.id} (${req.memberName}) com parecer "${status}"; aguarda autorização do Secretário.`,
        authReq.id,
        req.memberName
      );
      commitState(
        (prev) => ({
          ...prev,
          updatedAt: now,
          requests: (prev.requests || []).map((item) =>
            item.id === requestId
              ? {
                  ...item,
                  status: 'em_analise' as const,
                  assignedUserId: currentUser.id,
                  assignedUserName: currentUser.name,
                  history: [
                    ...(item.history || []),
                    {
                      status: 'em_analise' as const,
                      updatedBy: `${currentUser.name} (Vice-Secretário)`,
                      updatedAt: now,
                      note: `Análise preliminar registada (${status})${cleanNotes ? `: ${cleanNotes}` : ''}. Aguarda autorização obrigatória do Secretário.`,
                    },
                  ],
                  updatedAt: now,
                }
              : item
          ),
          viceSecretaryAuthorizations: [authReq, ...(prev.viceSecretaryAuthorizations || [])],
          auditLogs: [auditEntry, ...prev.auditLogs],
        }),
        { saveLocal: true, pushCloud: true }
      );
      addNotification({
        title: 'Análise de Pedido Aguarda Autorização',
        message: `${currentUser.name} (Vice-Secretário) analisou o pedido "${req.subject}" de ${req.memberName} e aguarda a sua autorização final.`,
        category: 'member',
        targetModule: 'members',
        targetId: authReq.id,
        recipientRoles: ['secretario'],
        priority: 'alta',
      });
      return { success: true, pendingAuthorization: true };
    }

    commitState(
      (prev) => {
        let nextMembers = prev.members;
        let nextUsers = prev.users;
        let appliedSummary: string[] = [];

        if (shouldApplyChanges || shouldRegularizeDocs) {
          const previousMember = prev.members.find((m) => m.id === req.memberId);
          nextMembers = prev.members.map((m) => {
            if (m.id !== req.memberId) return m;
            const res = applyPortalRequestToMember({
              member: m,
              request: req,
              applyChanges: shouldApplyChanges,
              markDocumentationRegularized: shouldRegularizeDocs,
              reviewer: {
                id: currentUser.id,
                name: currentUser.name,
                role: currentUser.role,
              },
              nowISO: now,
            });
            appliedSummary = res.appliedChanges;
            return res.updatedMember;
          });
          const updatedMember = nextMembers.find((m) => m.id === req.memberId);
          if (updatedMember) {
            nextUsers = syncMemberChangesToUsers(updatedMember, prev.users, previousMember);
          }
        }

        const historyNote =
          appliedSummary.length > 0
            ? `${cleanNotes ? `${cleanNotes} · ` : ''}Aplicado na ficha: ${appliedSummary.join(', ')}.`
            : cleanNotes || undefined;

        const nextRequests = (prev.requests || []).map((item) =>
          item.id === requestId
            ? {
                ...item,
                status,
                assignedUserId: currentUser.id,
                assignedUserName: currentUser.name,
                ...(cleanNotes ? { responseNotes: cleanNotes } : {}),
                history: [
                  ...(item.history || []),
                  {
                    status,
                    updatedBy: currentUser.name,
                    updatedAt: now,
                    ...(historyNote ? { note: historyNote } : {}),
                  },
                ],
                updatedAt: now,
              }
            : item
        );

        return {
          ...prev,
          updatedAt: now,
          requests: nextRequests,
          members: nextMembers,
          users: nextUsers,
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    const targetMember = curState.members.find((m) => m.id === req.memberId);
    const linkedUser = curState.users.find(
      (u) =>
        u.linkedMemberId === req.memberId ||
        (targetMember?.manualNumber && u.manualNumber === targetMember.manualNumber)
    );
    if (linkedUser) {
      const statusLabel =
        status === 'concluido'
          ? 'Concluído'
          : status === 'aprovado'
          ? 'Aprovado'
          : status === 'rejeitado'
          ? 'Rejeitado'
          : 'Em Análise';
      addNotification({
        title: `Pedido Cadastral ${statusLabel}`,
        message: `O seu pedido "${req.subject}" (${req.id}) foi atualizado por ${currentUser.name}${
          cleanNotes ? `: ${cleanNotes}` : '.'
        }`,
        category: 'request',
        targetModule: 'member_portal',
        recipientUserId: linkedUser.id,
        targetMemberId: req.memberId,
        isConfidential: true,
        priority: status === 'rejeitado' ? 'alta' : 'normal',
      });
    }

    logAction(
      'members',
      'RESPOSTA_PEDIDO_CADASTRAL',
      `Pedido ${req.id} (${req.memberName}) marcado como ${status}${shouldApplyChanges ? ' com aplicação automática na ficha' : ''}${shouldRegularizeDocs ? ' e documentação marcada como Regularizado' : ''}`,
      req.id,
      req.memberName
    );

    return { success: true };
  };

  const submitPaymentProof = (data: {
    feeDefinitionId: string;
    feeTitle: string;
    amountInCents: number;
    paymentMethod: PaymentProofReport['paymentMethod'];
    referenceCode: string;
    paymentDate: string;
    attachmentFileName: string;
    attachmentBase64?: string;
    accountId?: string;
    resubmittedFromProofId?: string;
    notes?: string;
    quotaAgreementId?: string;
    quotaInstallmentId?: string;
    quotaInstallmentNumber?: number;
  }) => {
    if (!can('member_portal', 'VIEW')) {
      return { success: false, error: 'Sem permissão para submeter comprovativos pelo Portal do Membro.' };
    }
    if (!Number.isFinite(data.amountInCents) || data.amountInCents <= 0) {
      return { success: false, error: 'Indique um valor pago válido superior a 0 Kz.' };
    }
    const liveState = stateRef.current;
    const linkedMember = getStrictLinkedMember(currentUser, liveState.members);
    if (!linkedMember) {
      return { success: false, error: 'Apenas utilizadores vinculados a um membro podem submeter comprovativos no Portal do Membro.' };
    }
    const memberId = linkedMember.id;
    const memberName = linkedMember.fullName || currentUser.name;

    const nextId = `PRF-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    const resolvedAccountDetail = resolveFeeTargetAccountDetail({
      feeDefinitionId: data.feeDefinitionId,
      fees: liveState.fees,
      accounts: liveState.accounts,
      settings: liveState.settings,
      paymentMethod: data.paymentMethod,
      fallbackAccountId: data.accountId,
    });
    const selectedAccount = resolvedAccountDetail.account || liveState.accounts[0];

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 8);
    const now = getNowISOString();
    const cleanRef =
      String(data.referenceCode || '').trim() ||
      `POR-${nextId.slice(4)}`;
    const cleanResubmittedFrom = String(data.resubmittedFromProofId || '').trim();
    const cleanNotes = String(data.notes || '').trim();

    const newProof: PaymentProofReport = {
      id: nextId,
      memberId,
      memberName,
      feeDefinitionId: data.feeDefinitionId,
      feeTitle: data.feeTitle,
      amountInCents: Math.round(data.amountInCents),
      paymentMethod: data.paymentMethod,
      referenceCode: cleanRef,
      paymentDate: data.paymentDate,
      attachmentFileName: data.attachmentFileName,
      ...(data.attachmentBase64 ? { attachmentBase64: data.attachmentBase64 } : {}),
      expiresAt: expiresAt.toISOString(),
      accountId: selectedAccount
        ? selectedAccount.id
        : (liveState.accounts.find((a) => a.active)?.id || liveState.accounts[0]?.id || ''),
      accountName: selectedAccount ? selectedAccount.name : (liveState.accounts[0]?.name || 'Conta Geral'),
      isVerifiedByTreasurer: false,
      status: 'submetido',
      ...(cleanResubmittedFrom ? { resubmittedFromProofId: cleanResubmittedFrom } : {}),
      ...(cleanNotes ? { notes: cleanNotes } : {}),
      ...(data.quotaAgreementId ? { quotaAgreementId: data.quotaAgreementId } : {}),
      ...(data.quotaInstallmentId ? { quotaInstallmentId: data.quotaInstallmentId } : {}),
      ...(data.quotaInstallmentNumber !== undefined
        ? { quotaInstallmentNumber: data.quotaInstallmentNumber }
        : {}),
      createdAt: now,
    };

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        paymentProofs: [newProof, ...prev.paymentProofs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    addNotification({
      title: cleanResubmittedFrom
        ? 'Comprovativo Corrigido Reenviado'
        : 'Comprovativo de Pagamento Enviado',
      message: `${memberName} ${cleanResubmittedFrom ? 'reenviou comprovativo corrigido de' : 'enviou comprovativo de'} ${data.feeTitle} (${formatKz(data.amountInCents)}). Ref: ${cleanRef}`,
      category: 'financial',
      targetModule: 'treasury',
      recipientRoles: ['tesoureiro', 'vice_tesoureiro'],
      isConfidential: true,
      priority: 'alta',
    });

    logAction(
      'member_portal',
      cleanResubmittedFrom ? 'REENVIO_COMPROVATIVO' : 'SUBMISSAO_COMPROVATIVO',
      `Comprovativo ${cleanResubmittedFrom ? 'reenviado' : 'enviado'} por ${memberName} (Ref: ${cleanRef}) para conta ${selectedAccount?.name || 'Geral'}`,
      nextId
    );
    return { success: true };
  };

  const verifyPaymentProof = (
    proofId: string,
    approve: boolean,
    rejectionReason?: string,
    targetAccountIdOverride?: string
  ): {
    success: boolean;
    enrollmentApprovedName?: string;
    escalatedToDirectorName?: string;
    reconfirmationApprovedName?: string;
    reconfirmationRejectedEscalatedName?: string;
    certificate?: EnrollmentCompletionCertificate;
    error?: string;
  } => {
    const liveState = stateRef.current;
    if (
      !canAnalyzeReportedReceipts(
        currentUser.role,
        liveState.settings.viceTreasurerConfig,
        liveState.settings.permissionsMatrix
      )
    ) {
      return {
        success: false,
        error:
          currentUser.role === 'vice_tesoureiro'
            ? 'O Vice-Tesoureiro só pode analisar recibos reportados se o Tesoureiro previamente permitir.'
            : 'Apenas a Tesouraria tem competência para validar comprovativos de pagamento.',
      };
    }

    const proof = liveState.paymentProofs.find((p) => p.id === proofId);
    if (!proof) return { success: false, error: 'Comprovativo não encontrado.' };
    if (proof.status === 'confirmado' || proof.isVerifiedByTreasurer) {
      return { success: false, error: 'Este comprovativo já foi validado anteriormente.' };
    }
    if (proof.status === 'rejeitado') {
      return { success: false, error: 'Este comprovativo já foi rejeitado.' };
    }

    const now = getNowISOString();
    const matchingEnrollment = (liveState.enrollmentRequests || []).find((req) => {
      if (!req || req.memberDeletedAt) return false;
      if (req.enrollmentFeeReported?.linkedProofId === proof.id) return true;
      const proto = String(req.protocolNumber || '').trim();
      if (!proto) return false;
      return (
        proof.enrollmentProtocol === proto ||
        proof.memberId === proto ||
        proof.memberId === `INS-${proto}`
      );
    });
    const matchingReconfMember = !matchingEnrollment
      ? (liveState.members || []).find(
          (m) =>
            m.reconfirmationFeeProofId === proof.id ||
            (Boolean(proof.isReconfirmationFee) &&
              (m.id === proof.memberId || m.manualNumber === proof.memberId))
        )
      : undefined;

    if (approve) {
      const lockCheck = isDateInLockedFiscalPeriod(liveState.monthlyClosings, now);
      if (lockCheck.locked) {
        return {
          success: false,
          error: `O mês fiscal ${lockCheck.month}/${lockCheck.year} encontra-se encerrado. Solicite a reabertura à Direção antes de validar comprovativos.`,
        };
      }

      const currentYear = liveState.settings.currentYear || getAngolaCurrentYear();
      let finalizedMemberFromEnrollment: Member | undefined;
      let isReactivationFromEnrollment = false;

      if (matchingEnrollment && matchingEnrollment.status === 'aguardando_tesouraria') {
        const savedApproval = matchingEnrollment.secretaryApprovalData;
        const activePeriodCfg = liveState.settings.enrollmentConfig;
        const activePeriodId =
          activePeriodCfg?.isOpen && activePeriodCfg.periodId ? activePeriodCfg.periodId : undefined;

        if (savedApproval?.reactivateMemberId) {
          const existingMember = liveState.members.find(
            (m) => m.id === savedApproval.reactivateMemberId
          );
          if (!existingMember) {
            return {
              success: false,
              error: 'Ficha de membro de reingresso associada a esta inscrição não foi encontrada.',
            };
          }
          const reactivated = buildReactivatedMemberFromEnrollment(
            matchingEnrollment,
            existingMember,
            currentYear,
            {
              category: savedApproval.category,
              unitOrTeam: savedApproval.unitOrTeam,
              documentationStatus: savedApproval.documentationStatus,
              missingDocumentsNote: savedApproval.missingDocumentsNote,
              updatedByName: matchingEnrollment.secretaryApprovedByName || currentUser.name,
              updatedByRole: matchingEnrollment.secretaryApprovedByRole || currentUser.role,
              activePeriodId,
            }
          );
          if (!reactivated.success || !reactivated.member) {
            return {
              success: false,
              error:
                reactivated.error ||
                'Não foi possível concluir a reativação automática da inscrição.',
            };
          }
          finalizedMemberFromEnrollment = reactivated.member;
          isReactivationFromEnrollment = true;
        } else {
          const built = buildApprovedMemberFromEnrollment(
            matchingEnrollment,
            liveState.members,
            currentYear,
            {
              manualNumber: savedApproval?.manualNumber,
              category: savedApproval?.category,
              unitOrTeam: savedApproval?.unitOrTeam,
              documentationStatus: savedApproval?.documentationStatus,
              missingDocumentsNote: savedApproval?.missingDocumentsNote,
              updatedByName: matchingEnrollment.secretaryApprovedByName || currentUser.name,
              updatedByRole: matchingEnrollment.secretaryApprovedByRole || currentUser.role,
            }
          );
          if (!built.success || !built.member) {
            return {
              success: false,
              error:
                built.error ||
                'Não foi possível concluir automaticamente o registo do membro após validação da taxa.',
            };
          }
          finalizedMemberFromEnrollment = {
            ...built.member,
            ...(activePeriodId ? { enrolledPeriodId: activePeriodId } : {}),
          };
        }
      }

      const existingRecNumbers = liveState.receipts.map((r) => r.receiptNumber);
      const settlement = proof.combinedQuotaSettlement?.includeOverdueQuotas
        ? proof.combinedQuotaSettlement
        : undefined;
      const baseFeeAmountInCents = settlement
        ? Math.max(0, Math.round(settlement.baseFeeAmountInCents || 0))
        : proof.amountInCents;
      const quotaAmountInCents = settlement
        ? Math.max(0, Math.round(settlement.quotaAmountInCents || 0))
        : 0;

      const resolvedProofAccount = resolveFeeTargetAccountDetail({
        feeDefinitionId: settlement?.baseFeeDefinitionId || proof.feeDefinitionId,
        fees: liveState.fees,
        accounts: liveState.accounts,
        settings: liveState.settings,
        paymentMethod: proof.paymentMethod,
        fallbackAccountId: proof.accountId,
      }).account;
      const stipulatedAccount =
        (targetAccountIdOverride
          ? liveState.accounts.find((a) => a.id === targetAccountIdOverride && a.active) ||
            liveState.accounts.find((a) => a.id === targetAccountIdOverride)
          : undefined) ||
        resolvedProofAccount ||
        liveState.accounts.find((a) => a.active) ||
        liveState.accounts[0];
      const stipulatedAccountId = stipulatedAccount?.id || proof.accountId || '';

      const quotaAccountDetail =
        settlement && quotaAmountInCents > 0
          ? resolveFeeTargetAccountDetail({
              feeDefinitionId: settlement.quotaFeeDefinitionId,
              fees: liveState.fees,
              accounts: liveState.accounts,
              settings: liveState.settings,
              paymentMethod: proof.paymentMethod,
              fallbackAccountId: stipulatedAccountId,
            })
          : undefined;
      const quotaAccount =
        (quotaAccountDetail?.isLinkedToRubric ? quotaAccountDetail.account : undefined) ||
        stipulatedAccount ||
        quotaAccountDetail?.account;
      const quotaAccountId = quotaAccount?.id || stipulatedAccountId;

      const isCashProof = proof.paymentMethod === 'numerario';
      const resolvedMemberId =
        finalizedMemberFromEnrollment?.id || matchingReconfMember?.id || proof.memberId;
      const resolvedMemberName =
        finalizedMemberFromEnrollment?.fullName || matchingReconfMember?.fullName || proof.memberName;

      let baseReceipt: PaymentReceipt | undefined;
      let quotaReceipt: PaymentReceipt | undefined;
      let accumulatedRecNumbers = [...existingRecNumbers];

      const proofSplit = resolveInflowAccountCredits({
        amountInCents: baseFeeAmountInCents,
        targetAccountId: stipulatedAccountId,
        accounts: liveState.accounts,
        splitConfig: liveState.settings.accountSplitConfig,
      });

      if (baseFeeAmountInCents > 0) {
        const receiptNumber = generateNextDocumentNumber('REC', currentYear, accumulatedRecNumbers);
        accumulatedRecNumbers = [...accumulatedRecNumbers, receiptNumber];
        const resolvedBaseFeeId = settlement?.baseFeeDefinitionId || proof.feeDefinitionId;
        const matchedActivityForProof = liveState.activities.find(
          (a) => a.feeDefinitionId && a.feeDefinitionId === resolvedBaseFeeId
        );
        baseReceipt = {
          id: receiptNumber,
          receiptNumber,
          memberId: resolvedMemberId,
          memberName: resolvedMemberName,
          feeDefinitionId: resolvedBaseFeeId,
          feeTitle: settlement?.baseFeeTitle || proof.feeTitle,
          periodLabel: isCashProof ? `Numerário · ${proof.referenceCode}` : `Ref: ${proof.referenceCode}`,
          amountPaidInCents: baseFeeAmountInCents,
          paymentMethod: proof.paymentMethod,
          referenceOrProof: proof.referenceCode,
          treasurerUserId: currentUser.id,
          treasurerName: currentUser.name,
          treasurerRole: currentUser.role,
          paidAt: now,
          status: 'confirmado',
          activityId: matchedActivityForProof?.id,
          notes: isCashProof
            ? `Recebimento em numerário confirmado presencialmente por ${currentUser.name} (Conta: ${proofSplit.primaryAccountName || proof.accountName || 'Geral'})`
            : `Comprovativo validado por ${currentUser.name} (Conta: ${proofSplit.primaryAccountName || proof.accountName || 'Geral'})`,
          accountId: proofSplit.primaryAccountId || stipulatedAccountId,
          accountName: proofSplit.primaryAccountName || stipulatedAccount?.name || proof.accountName,
          ...(proofSplit.isSplitApplied ? { splitAllocations: proofSplit.allocations } : {}),
          ...(proof.quotaAgreementId ? { quotaAgreementId: proof.quotaAgreementId } : {}),
          ...(proof.quotaInstallmentId ? { quotaInstallmentId: proof.quotaInstallmentId } : {}),
          ...(proof.quotaInstallmentNumber !== undefined
            ? { quotaInstallmentNumber: proof.quotaInstallmentNumber }
            : {}),
        };
      }

      if (settlement && quotaAmountInCents > 0) {
        const quotaRecNumber = generateNextDocumentNumber('REC', currentYear, accumulatedRecNumbers);
        accumulatedRecNumbers = [...accumulatedRecNumbers, quotaRecNumber];
        const quotaSplit = resolveInflowAccountCredits({
          amountInCents: quotaAmountInCents,
          targetAccountId: quotaAccountId,
          accounts: liveState.accounts,
          splitConfig: liveState.settings.accountSplitConfig,
        });
        quotaReceipt = {
          id: quotaRecNumber,
          receiptNumber: quotaRecNumber,
          memberId: resolvedMemberId,
          memberName: resolvedMemberName,
          feeDefinitionId: settlement.quotaFeeDefinitionId,
          feeTitle: settlement.quotaFeeTitle,
          periodLabel:
            settlement.quotaPeriodLabel ||
            `Liquidação Conjunta (${settlement.quotaPeriodsCount} período(s))`,
          amountPaidInCents: quotaAmountInCents,
          paymentMethod: proof.paymentMethod,
          referenceOrProof: proof.referenceCode,
          treasurerUserId: currentUser.id,
          treasurerName: currentUser.name,
          treasurerRole: currentUser.role,
          paidAt: now,
          status: 'confirmado',
          notes: `Quotas em atraso liquidadas em conjunto na reconfirmação (${settlement.quotaPeriodsCount} período(s)) · Validado por ${currentUser.name} (Conta: ${quotaSplit.primaryAccountName || quotaAccount?.name || 'Geral'}).`,
          accountId: quotaSplit.primaryAccountId || quotaAccountId,
          accountName: quotaSplit.primaryAccountName || quotaAccount?.name || proof.accountName,
          ...(quotaSplit.isSplitApplied ? { splitAllocations: quotaSplit.allocations } : {}),
        };
      }

      const generatedReceiptNumbers = [
        ...(baseReceipt ? [baseReceipt.receiptNumber] : []),
        ...(quotaReceipt ? [quotaReceipt.receiptNumber] : []),
      ];
      const generatedReceiptsSummary = generatedReceiptNumbers.join(' e ');
      let generatedCompletionCertificate: EnrollmentCompletionCertificate | undefined;

      commitState(
        (prev) => {
          const updatedProofs = prev.paymentProofs.map((p) => {
            if (p.id === proofId) {
              return {
                ...p,
                status: 'confirmado' as const,
                isVerifiedByTreasurer: true,
                verifiedByTreasurerId: currentUser.id,
                verifiedAt: now,
                accountId: stipulatedAccount?.id || p.accountId,
                accountName: stipulatedAccount?.name || p.accountName,
                linkedReceiptId: baseReceipt?.id || quotaReceipt?.id,
                ...(quotaReceipt ? { linkedQuotaReceiptId: quotaReceipt.id } : {}),
              };
            }
            return p;
          });

          let updatedAccounts = prev.accounts;
          if (baseFeeAmountInCents > 0) {
            const liveProofSplit = resolveInflowAccountCredits({
              amountInCents: baseFeeAmountInCents,
              targetAccountId: stipulatedAccount?.id || stipulatedAccountId,
              accounts: updatedAccounts,
              splitConfig: prev.settings.accountSplitConfig,
            });
            updatedAccounts = applyCreditsToTreasuryAccounts(updatedAccounts, liveProofSplit.allocations);
          }
          if (settlement && quotaAmountInCents > 0) {
            const liveQuotaSplit = resolveInflowAccountCredits({
              amountInCents: quotaAmountInCents,
              targetAccountId: quotaAccountId,
              accounts: updatedAccounts,
              splitConfig: prev.settings.accountSplitConfig,
            });
            updatedAccounts = applyCreditsToTreasuryAccounts(updatedAccounts, liveQuotaSplit.allocations);
          }

          let nextMembers = prev.members;
          let nextUsers = prev.users;
          let nextPaymentProofs = updatedProofs;
          const newlyCreatedReceipts: PaymentReceipt[] = [];
          if (quotaReceipt) newlyCreatedReceipts.push(quotaReceipt);
          if (baseReceipt) newlyCreatedReceipts.push(baseReceipt);
          let nextReceipts = [...newlyCreatedReceipts, ...prev.receipts];
          let nextEnrollments = prev.enrollmentRequests || [];

          if (matchingEnrollment) {
            if (finalizedMemberFromEnrollment && matchingEnrollment.status === 'aguardando_tesouraria') {
              nextMembers = isReactivationFromEnrollment
                ? prev.members.map((m) =>
                    m.id === finalizedMemberFromEnrollment!.id ? finalizedMemberFromEnrollment! : m
                  )
                : [finalizedMemberFromEnrollment, ...prev.members];
              const baseUsers = isReactivationFromEnrollment
                ? reactivateLinkedAccountsForMember(prev.users, finalizedMemberFromEnrollment)
                    .updatedUsers
                : prev.users;
              nextUsers = syncMemberChangesToUsers(finalizedMemberFromEnrollment, baseUsers);

              const relinked = relinkEnrollmentPaymentRecordsOnApproval({
                protocolNumber: matchingEnrollment.protocolNumber,
                linkedProofId: proofId,
                createdMember: finalizedMemberFromEnrollment,
                paymentProofs: updatedProofs,
                receipts: nextReceipts,
              });
              nextPaymentProofs = relinked.paymentProofs;
              nextReceipts = relinked.receipts;

              nextEnrollments = nextEnrollments.map((req) =>
                req.id === matchingEnrollment.id
                  ? {
                      ...req,
                      manualNumber: finalizedMemberFromEnrollment!.manualNumber,
                      category: finalizedMemberFromEnrollment!.category,
                      unitOrTeam: finalizedMemberFromEnrollment!.unitOrTeam,
                      status: 'aprovado' as const,
                      createdMemberId: finalizedMemberFromEnrollment!.id,
                      reviewedByUserId: req.secretaryApprovedByUserId || currentUser.id,
                      reviewedByName: req.secretaryApprovedByName || currentUser.name,
                      reviewedByRole:
                        req.secretaryApprovedByRole || (currentUser.role as RoleType),
                      reviewedAt: now,
                      decisionReason:
                        req.secretaryApprovalData?.reason ||
                        'Inscrição validada após aprovação da Secretaria e confirmação da taxa pela Tesouraria.',
                      treasuryValidationStatus: 'validado' as const,
                      treasuryValidatedAt: now,
                      treasuryValidatedByUserId: currentUser.id,
                      treasuryValidatedByName: currentUser.name,
                      treasuryRejectionReason: undefined,
                    }
                  : req
              );
            } else if (
              matchingEnrollment.status === 'pendente' ||
              matchingEnrollment.status === 'em_analise'
            ) {
              nextEnrollments = nextEnrollments.map((req) =>
                req.id === matchingEnrollment.id
                  ? {
                      ...req,
                      treasuryValidationStatus: 'validado' as const,
                      treasuryValidatedAt: now,
                      treasuryValidatedByUserId: currentUser.id,
                      treasuryValidatedByName: currentUser.name,
                      treasuryRejectionReason: undefined,
                    }
                  : req
              );
            }
          } else if (matchingReconfMember) {
            const hasPendingDataReview = (prev.reconfirmationRequests || []).some(
              (r) => r.memberId === matchingReconfMember.id && r.status === 'pendente'
            );
            const activePeriodId =
              proof.reconfirmationPeriodId || prev.settings.enrollmentConfig?.periodId;
            const updatesBaseReconfirmationFee =
              proof.id === matchingReconfMember.reconfirmationFeeProofId ||
              baseFeeAmountInCents > 0;

            nextMembers = prev.members.map((m) => {
              if (m.id !== matchingReconfMember.id) return m;
              if (!updatesBaseReconfirmationFee) {
                return {
                  ...m,
                  updatedAt: now,
                };
              }
              return {
                ...m,
                ...(hasPendingDataReview
                  ? {}
                  : {
                      status: 'ativo' as const,
                      archiveReason: undefined,
                      archivedAt: undefined,
                      lastReconfirmedPeriodId: activePeriodId || m.lastReconfirmedPeriodId,
                      lastReconfirmedAt: m.lastReconfirmedAt || now,
                    }),
                reconfirmationFeePeriodId: activePeriodId || m.reconfirmationFeePeriodId,
                reconfirmationFeeStatus: 'confirmado' as const,
                reconfirmationFeeRejectionReason: undefined,
                reconfirmationFeeDirectorDecision: undefined,
                reconfirmationFeeDirectorDecisionAt: undefined,
                reconfirmationFeeDirectorDecisionByUserId: undefined,
                reconfirmationFeeDirectorDecisionByName: undefined,
                reconfirmationFeeDirectorNote: undefined,
                updatedAt: now,
              };
            });

            if (updatesBaseReconfirmationFee && !hasPendingDataReview) {
              nextUsers = prev.users.map((u) => {
                if (
                  u.linkedMemberId === matchingReconfMember.id &&
                  !isInstitutionalAccountRecord(u) &&
                  !isPendingMemberAccountConfirmation(u) &&
                  u.accountApprovalStatus !== 'rejeitada'
                ) {
                  const { deactivatedByArchive: _removedFlag, ...rest } = u;
                  return { ...rest, active: true };
                }
                return u;
              });
            }
          }

          let nextEnrollmentCertificates = prev.enrollmentCertificates || [];
          const enrollmentCfgForCert = prev.settings.enrollmentConfig;
          const certPeriodLabel =
            enrollmentCfgForCert?.openDate && enrollmentCfgForCert?.closeDate
              ? `Ano ${currentYear} (${formatDateAO(enrollmentCfgForCert.openDate)} a ${formatDateAO(enrollmentCfgForCert.closeDate)})`
              : `Ano Social ${currentYear}`;

          if (matchingEnrollment && finalizedMemberFromEnrollment && matchingEnrollment.status === 'aguardando_tesouraria') {
            const treasuryEnrollCert = buildEnrollmentCompletionCertificate({
              type: 'inscricao',
              member: finalizedMemberFromEnrollment,
              existingCertificates: nextEnrollmentCertificates,
              year: currentYear,
              enrollmentProtocol: matchingEnrollment.protocolNumber,
              feeReceiptNumbers: generatedReceiptNumbers,
              feePaidAmountInCents: proof.amountInCents,
              issuedAt: now,
              validatedBy: {
                id: currentUser.id,
                name: currentUser.name,
                role: currentUser.role,
              },
              notes: isReactivationFromEnrollment
                ? `Reingresso validado pela Secretaria e taxa confirmada pela Tesouraria (Protocolo ${matchingEnrollment.protocolNumber}).`
                : `Inscrição validada pela Secretaria e taxa confirmada pela Tesouraria (Protocolo ${matchingEnrollment.protocolNumber}).`,
            });
            nextEnrollmentCertificates = upsertEnrollmentCompletionCertificate(
              nextEnrollmentCertificates,
              treasuryEnrollCert
            );
            generatedCompletionCertificate = treasuryEnrollCert;
          } else if (matchingReconfMember) {
            const hasPendingDataReview = (prev.reconfirmationRequests || []).some(
              (r) => r.memberId === matchingReconfMember.id && r.status === 'pendente'
            );
            const activePeriodId =
              proof.reconfirmationPeriodId || prev.settings.enrollmentConfig?.periodId;
            const updatesBaseReconfirmationFee =
              proof.id === matchingReconfMember.reconfirmationFeeProofId ||
              baseFeeAmountInCents > 0;
            const finalizedReconfMember = nextMembers.find(
              (m) => m.id === matchingReconfMember.id
            );

            if (updatesBaseReconfirmationFee && !hasPendingDataReview && finalizedReconfMember) {
              const treasuryReconfCert = buildEnrollmentCompletionCertificate({
                type: 'reconfirmacao',
                member: finalizedReconfMember,
                existingCertificates: nextEnrollmentCertificates,
                year: currentYear,
                reconfirmationPeriodId: activePeriodId,
                reconfirmationPeriodLabel: certPeriodLabel,
                feeReceiptNumbers: generatedReceiptNumbers,
                feePaidAmountInCents: proof.amountInCents,
                issuedAt: now,
                validatedBy: {
                  id: currentUser.id,
                  name: currentUser.name,
                  role: currentUser.role,
                },
                notes: settlement
                  ? 'Reconfirmação concluída após liquidação conjunta (Taxa + Quotas em atraso).'
                  : 'Reconfirmação concluída após validação da taxa pela Tesouraria.',
              });
              nextEnrollmentCertificates = upsertEnrollmentCompletionCertificate(
                nextEnrollmentCertificates,
                treasuryReconfCert
              );
              generatedCompletionCertificate = treasuryReconfCert;
            }
          }

          let nextQuotaAgreements = prev.quotaAgreements || [];
          let nextQuotaWaivers = prev.quotaWaivers || [];
          let nextNotifications = prev.notifications || [];
          let nextAuditLogs = prev.auditLogs || [];

          if (proof.quotaAgreementId && baseReceipt) {
            nextQuotaAgreements = nextQuotaAgreements.map((ag) => {
              if (ag.id !== proof.quotaAgreementId || ag.status !== 'ativo') return ag;
              return settleAgreementInstallment({
                agreement: ag,
                installmentId: proof.quotaInstallmentId,
                installmentNumber: proof.quotaInstallmentNumber,
                paidAt: now,
                paidAmountInCents: baseReceipt.amountPaidInCents,
                paymentMethod: proof.paymentMethod,
                receiptId: baseReceipt.id,
                proofId: proof.id,
                notes: proof.notes,
              });
            });
          }

          if (
            isReactivationFromEnrollment &&
            finalizedMemberFromEnrollment &&
            matchingEnrollment?.reentryFinancialResolution
          ) {
            const finApplied = applyReentryFinancialResolutionInState(
              {
                ...prev,
                members: nextMembers,
                receipts: nextReceipts,
                quotaWaivers: nextQuotaWaivers,
                quotaAgreements: nextQuotaAgreements,
                notifications: nextNotifications,
                auditLogs: nextAuditLogs,
              },
              finalizedMemberFromEnrollment,
              matchingEnrollment.reentryFinancialResolution,
              currentUser,
              now,
              matchingEnrollment.protocolNumber
            );
            nextQuotaWaivers = finApplied.quotaWaivers;
            nextQuotaAgreements = finApplied.quotaAgreements;
            nextNotifications = finApplied.notifications;
            nextAuditLogs = finApplied.auditLogs;
          }

          const intermediateState: ClubDatabaseState = {
            ...prev,
            updatedAt: now,
            members: nextMembers,
            users: nextUsers,
            paymentProofs: nextPaymentProofs,
            receipts: nextReceipts,
            accounts: updatedAccounts,
            enrollmentRequests: nextEnrollments,
            enrollmentCertificates: nextEnrollmentCertificates,
            quotaAgreements: nextQuotaAgreements,
            quotaWaivers: nextQuotaWaivers,
            notifications: nextNotifications,
            auditLogs: nextAuditLogs,
          };

          const unlocked = resolvedMemberId
            ? unlockConditionedReconfirmationsInState(
                intermediateState,
                [resolvedMemberId],
                currentUser,
                now,
                {
                  receiptNumbers: generatedReceiptNumbers,
                  ...(generatedCompletionCertificate && matchingReconfMember
                    ? { skipCertForMemberIds: [matchingReconfMember.id] }
                    : {}),
                }
              )
            : null;

          return unlocked
            ? {
                ...intermediateState,
                members: unlocked.members,
                users: unlocked.users,
                enrollmentCertificates: unlocked.enrollmentCertificates,
                notifications: unlocked.notifications,
                auditLogs: unlocked.auditLogs,
              }
            : intermediateState;
        },
        { saveLocal: true, pushCloud: true }
      );

      logAction(
        'treasury',
        'VALIDACAO_COMPROVATIVO',
        `${isCashProof ? 'Recebimento em numerário confirmado' : 'Comprovativo aprovado'}, recibo(s) ${generatedReceiptsSummary} gerado(s) e creditado(s)${
          settlement ? ' (Liquidação Conjunta: Taxa + Quotas em atraso)' : ''
        }${
          finalizedMemberFromEnrollment
            ? ` · Inscrição ${matchingEnrollment?.protocolNumber} concluída para ${finalizedMemberFromEnrollment.fullName}`
            : matchingReconfMember
            ? ` · Regularização confirmada para ${matchingReconfMember.fullName}`
            : ''
        }`,
        proofId,
        generatedReceiptNumbers[0]
      );

      if (finalizedMemberFromEnrollment) {
        addNotification({
          title: 'Inscrição Concluída após Validação da Tesouraria',
          message: `${isCashProof ? 'O recebimento em numerário' : 'O comprovativo'} da taxa de inscrição de ${finalizedMemberFromEnrollment.fullName} (${matchingEnrollment?.protocolNumber}) foi confirmado pela Tesouraria e o membro foi registado oficialmente (${finalizedMemberFromEnrollment.manualNumber}).`,
          category: 'member',
          targetModule: 'members',
          targetId: finalizedMemberFromEnrollment.id,
          recipientRoles: ['secretario', 'diretor'],
          priority: 'alta',
        });
      } else if (matchingReconfMember) {
        addNotification({
          title: settlement
            ? 'Liquidação Conjunta Confirmada pela Tesouraria'
            : isCashProof
            ? 'Taxa de Reconfirmação em Numerário Confirmada'
            : 'Taxa de Reconfirmação Confirmada pela Tesouraria',
          message: settlement
            ? `A Tesouraria confirmou a liquidação conjunta (Taxa + Quotas em atraso) de ${matchingReconfMember.fullName} (${matchingReconfMember.manualNumber}) e emitiu o(s) recibo(s) ${generatedReceiptsSummary}.`
            : `${isCashProof ? 'O recebimento presencial em numerário' : 'O comprovativo da taxa de reconfirmação'} de ${matchingReconfMember.fullName} (${matchingReconfMember.manualNumber}) foi aprovado pela Tesouraria e o acesso às credenciais foi desbloqueado.`,
          category: 'member',
          targetModule: 'members',
          targetId: matchingReconfMember.id,
          recipientRoles: ['secretario', 'diretor'],
          priority: 'normal',
        });
      } else if (
        matchingEnrollment &&
        (matchingEnrollment.status === 'pendente' || matchingEnrollment.status === 'em_analise')
      ) {
        addNotification({
          title: isCashProof
            ? 'Taxa em Numerário Confirmada pela Tesouraria'
            : 'Taxa de Inscrição Validada pela Tesouraria',
          message: `${isCashProof ? 'O recebimento em numerário' : 'O comprovativo de pagamento'} da taxa de inscrição de ${matchingEnrollment.fullName} (${matchingEnrollment.protocolNumber}) foi confirmado pela Tesouraria enquanto a ficha está em análise pela Secretaria.`,
          category: 'member',
          targetModule: 'members',
          targetId: matchingEnrollment.id,
          recipientRoles: ['secretario'],
          priority: 'normal',
        });
      }

      addNotification({
        title: isCashProof
          ? 'Entrega em Numerário Confirmada'
          : 'Comprovativo de Pagamento Validado',
        message: matchingReconfMember
          ? settlement
            ? `A Tesouraria confirmou a sua liquidação conjunta (Recibo(s): ${generatedReceiptsSummary}), regularizou as quotas em atraso e liberou o seu acesso ao sistema.`
            : isCashProof
            ? 'A Tesouraria confirmou o recebimento presencial da sua taxa de reconfirmação, emitiu o recibo oficial e liberou o seu acesso ao sistema.'
            : 'O seu comprovativo da taxa de reconfirmação foi aprovado pela Tesouraria e o acesso às suas credenciais foi desbloqueado.'
          : isCashProof
          ? `A Tesouraria confirmou o recebimento presencial de ${proof.feeTitle} em numerário e emitiu o recibo oficial.`
          : `O seu comprovativo de ${proof.feeTitle} foi conferido com sucesso e o recibo oficial emitido.`,
        category: 'financial',
        targetModule: 'member_portal',
        recipientUserId: finalizedMemberFromEnrollment?.id || matchingReconfMember?.id || proof.memberId,
        isConfidential: true,
        priority: 'normal',
      });

      return {
        success: true,
        enrollmentApprovedName: finalizedMemberFromEnrollment?.fullName,
        reconfirmationApprovedName: matchingReconfMember?.fullName,
        certificate: generatedCompletionCertificate,
      };
    }

    const cleanRejectReason =
      (rejectionReason || '').trim() || 'Comprovativo ilegível ou montante divergente.';
    const shouldEscalateToDirector = matchingEnrollment?.status === 'aguardando_tesouraria';

    commitState(
      (prev) => {
        const updatedProofs = prev.paymentProofs.map((p) =>
          p.id === proofId
            ? {
                ...p,
                status: 'rejeitado' as const,
                isVerifiedByTreasurer: false,
                rejectionReason: cleanRejectReason,
                verifiedByTreasurerId: currentUser.id,
                verifiedAt: now,
              }
            : p
        );

        const nextEnrollments = (prev.enrollmentRequests || []).map((req) => {
          if (!matchingEnrollment || req.id !== matchingEnrollment.id) return req;
          if (req.status === 'aguardando_tesouraria') {
            return {
              ...req,
              status: 'aguardando_diretor' as const,
              treasuryValidationStatus: 'recusado' as const,
              treasuryValidatedAt: now,
              treasuryValidatedByUserId: currentUser.id,
              treasuryValidatedByName: currentUser.name,
              treasuryRejectionReason: cleanRejectReason,
            };
          }
          if (req.status === 'pendente' || req.status === 'em_analise') {
            return {
              ...req,
              treasuryValidationStatus: 'recusado' as const,
              treasuryValidatedAt: now,
              treasuryValidatedByUserId: currentUser.id,
              treasuryValidatedByName: currentUser.name,
              treasuryRejectionReason: cleanRejectReason,
            };
          }
          return req;
        });

        const nextMembers = matchingReconfMember
          ? prev.members.map((m) =>
              m.id === matchingReconfMember.id
                ? {
                    ...m,
                    reconfirmationFeeStatus: 'recusado_tesouraria' as const,
                    reconfirmationFeeRejectionReason: cleanRejectReason,
                    reconfirmationFeeDirectorDecision: undefined,
                    reconfirmationFeeDirectorDecisionAt: undefined,
                    reconfirmationFeeDirectorDecisionByUserId: undefined,
                    reconfirmationFeeDirectorDecisionByName: undefined,
                    reconfirmationFeeDirectorNote: undefined,
                    updatedAt: now,
                  }
                : m
            )
          : prev.members;

        const nextUsers = matchingReconfMember
          ? prev.users.map((u) =>
              u.linkedMemberId === matchingReconfMember.id && !isInstitutionalAccountRecord(u)
                ? { ...u, active: false }
                : u
            )
          : prev.users;

        return {
          ...prev,
          updatedAt: now,
          members: nextMembers,
          users: nextUsers,
          paymentProofs: updatedProofs,
          enrollmentRequests: nextEnrollments,
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    logAction(
      'treasury',
      'REJEICAO_COMPROVATIVO',
      `Comprovativo rejeitado: ${cleanRejectReason}${
        shouldEscalateToDirector && matchingEnrollment
          ? ` · Inscrição ${matchingEnrollment.protocolNumber} encaminhada para decisão do Diretor`
          : matchingReconfMember
          ? ` · Taxa de reconfirmação de ${matchingReconfMember.fullName} recusada e encaminhada para decisão do Diretor`
          : ''
      }`,
      proofId,
      proofId,
      cleanRejectReason
    );

    if (shouldEscalateToDirector && matchingEnrollment) {
      addNotification({
        title: 'Comprovativo Recusado · Decisão Definitiva do Diretor',
        message: `O comprovativo da taxa de inscrição de ${matchingEnrollment.fullName} (${matchingEnrollment.protocolNumber}) foi recusado pela Tesouraria ("${cleanRejectReason}"). Aguarda decisão definitiva do Diretor (validar ou recusar inscrição).`,
        category: 'member',
        targetModule: 'members',
        targetId: matchingEnrollment.id,
        recipientRoles: ['diretor'],
        priority: 'urgente',
      });
    } else if (matchingReconfMember) {
      addNotification({
        title: 'Taxa de Reconfirmação Recusada · Decisão do Diretor',
        message: `O pagamento/comprovativo da taxa de reconfirmação de ${matchingReconfMember.fullName} (${matchingReconfMember.manualNumber}) foi recusado pela Tesouraria ("${cleanRejectReason}"). Aguarda decisão do Diretor para solicitar reenvio/numerário ou atenuar (liberar acesso).`,
        category: 'member',
        targetModule: 'members',
        targetId: matchingReconfMember.id,
        recipientRoles: ['diretor'],
        priority: 'urgente',
      });
    } else if (
      matchingEnrollment &&
      (matchingEnrollment.status === 'pendente' || matchingEnrollment.status === 'em_analise')
    ) {
      addNotification({
        title: 'Comprovativo de Inscrição Recusado pela Tesouraria',
        message: `O comprovativo da taxa de inscrição de ${matchingEnrollment.fullName} (${matchingEnrollment.protocolNumber}) foi recusado pela Tesouraria: ${cleanRejectReason}`,
        category: 'member',
        targetModule: 'members',
        targetId: matchingEnrollment.id,
        recipientRoles: ['secretario', 'diretor'],
        priority: 'alta',
      });
    }

    addNotification({
      title: 'Comprovativo Rejeitado pela Tesouraria',
      message: matchingReconfMember
        ? `O seu comprovativo/pagamento da taxa de reconfirmação foi recusado pela Tesouraria: ${cleanRejectReason}. A Direção irá analisar se solicita reenvio/pagamento presencial ou dispensa o pagamento.`
        : `O seu comprovativo de ${proof.feeTitle} foi rejeitado pela Tesouraria: ${cleanRejectReason}.`,
      category: 'financial',
      targetModule: 'member_portal',
      recipientUserId: matchingReconfMember?.id || proof.memberId,
      isConfidential: true,
      priority: 'urgente',
    });

    return {
      success: true,
      escalatedToDirectorName: shouldEscalateToDirector ? matchingEnrollment?.fullName : undefined,
      reconfirmationRejectedEscalatedName: matchingReconfMember?.fullName,
    };
  };

  const directorDecideReconfirmationRejectedFee = (
    memberId: string,
    decision: 'solicitar_reenvio' | 'atenuar_isento',
    note?: string
  ): {
    success: boolean;
    member?: Member;
    certificate?: EnrollmentCompletionCertificate;
    error?: string;
  } => {
    if (currentUser.role !== 'diretor' && currentUser.role !== 'admin_tecnico') {
      return {
        success: false,
        error:
          'Apenas o Diretor do Clube tem competência para decidir sobre taxas de reconfirmação recusadas pela Tesouraria.',
      };
    }

    const liveState = stateRef.current;
    const targetMember = (liveState.members || []).find((m) => m.id === memberId);
    if (!targetMember) {
      return { success: false, error: 'Ficha de membro não encontrada.' };
    }

    if (
      targetMember.reconfirmationFeeStatus !== 'recusado_tesouraria' &&
      targetMember.reconfirmationFeeStatus !== 'aguardando_reenvio' &&
      targetMember.reconfirmationFeeStatus !== 'pendente_tesouraria'
    ) {
      return {
        success: false,
        error: 'Este membro não possui uma taxa de reconfirmação pendente de decisão do Diretor.',
      };
    }

    const now = getNowISOString();
    const cleanNote = (note || '').trim();
    const activePeriodId =
      targetMember.reconfirmationFeePeriodId || liveState.settings.enrollmentConfig?.periodId;

    if (decision === 'solicitar_reenvio') {
      const resolvedNote =
        cleanNote ||
        'O Diretor solicitou que envie um novo comprovativo de pagamento ou realize a entrega presencial em numerário ao Tesoureiro através da aba "Consulta de estado de inscrição".';

      const updatedMember: Member = {
        ...targetMember,
        reconfirmationFeeStatus: 'aguardando_reenvio',
        reconfirmationFeeDirectorDecision: 'solicitar_reenvio',
        reconfirmationFeeDirectorDecisionAt: now,
        reconfirmationFeeDirectorDecisionByUserId: currentUser.id,
        reconfirmationFeeDirectorDecisionByName: currentUser.name,
        reconfirmationFeeDirectorNote: resolvedNote,
        updatedAt: now,
      };

      const nextMembers = liveState.members.map((m) => (m.id === memberId ? updatedMember : m));
      const nextUsers = liveState.users.map((u) =>
        u.linkedMemberId === memberId && !isInstitutionalAccountRecord(u)
          ? { ...u, active: false }
          : u
      );

      const auditEntry = createAuditLog(
        currentUser.id,
        currentUser.name,
        currentUser.role,
        'members',
        'DECISAO_DIRETOR_RECONFIRMACAO_REENVIO',
        `Diretor solicitou reenvio de comprovativo ou pagamento presencial da taxa de reconfirmação para ${updatedMember.fullName} (${updatedMember.manualNumber}).`,
        updatedMember.id,
        updatedMember.fullName,
        resolvedNote
      );

      const notif: ClubNotification = {
        id: `NOTIF-DIR-REENV-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: 'Reenvio de Taxa de Reconfirmação Solicitado',
        message: `${updatedMember.fullName} (${updatedMember.manualNumber}): O Diretor solicitou o reenvio do comprovativo ou entrega presencial ao Tesoureiro na aba "Consulta de estado de inscrição".`,
        timestamp: now,
        read: false,
        category: 'member',
        targetModule: 'members',
        targetId: updatedMember.id,
        recipientRoles: ['secretario', 'tesoureiro', 'membro'],
        recipientUserId: updatedMember.id,
        priority: 'alta',
      };

      const nextState: ClubDatabaseState = {
        ...liveState,
        members: nextMembers,
        users: nextUsers,
        notifications: [notif, ...(liveState.notifications || [])],
        auditLogs: [auditEntry, ...liveState.auditLogs],
        updatedAt: now,
      };

      setState(nextState);
      saveStateToStorage(nextState);
      pushToFirestore(nextState);
      return { success: true, member: updatedMember };
    }

    // decision === 'atenuar_isento'
    const hasPendingDataReview = (liveState.reconfirmationRequests || []).some(
      (r) => r.memberId === memberId && r.status === 'pendente'
    );
    const resolvedNote =
      cleanNote ||
      'Taxa de inscrição na reconfirmação atenuada (dispensada) pelo Diretor, liberando acesso imediato às credenciais do membro.';

    const updatedMember: Member = {
      ...targetMember,
      ...(hasPendingDataReview
        ? {}
        : {
            status: 'ativo' as const,
            archiveReason: undefined,
            archivedAt: undefined,
            lastReconfirmedPeriodId: activePeriodId || targetMember.lastReconfirmedPeriodId,
            lastReconfirmedAt: targetMember.lastReconfirmedAt || now,
          }),
      reconfirmationFeeStatus: 'isento_diretor',
      reconfirmationFeeDirectorDecision: 'atenuar_isento',
      reconfirmationFeeDirectorDecisionAt: now,
      reconfirmationFeeDirectorDecisionByUserId: currentUser.id,
      reconfirmationFeeDirectorDecisionByName: currentUser.name,
      reconfirmationFeeDirectorNote: resolvedNote,
      reconfirmationFeeRejectionReason: undefined,
      updatedAt: now,
    };

    const nextMembers = liveState.members.map((m) => (m.id === memberId ? updatedMember : m));
    const nextUsers = liveState.users.map((u) => {
      if (
        u.linkedMemberId === memberId &&
        !isInstitutionalAccountRecord(u) &&
        !isPendingMemberAccountConfirmation(u) &&
        u.accountApprovalStatus !== 'rejeitada'
      ) {
        const { deactivatedByArchive: _removedFlag, ...rest } = u;
        return { ...rest, active: true };
      }
      return u;
    });

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'DECISAO_DIRETOR_RECONFIRMACAO_ATENUAR',
      `Diretor atenuou (dispensou) o pagamento da taxa de reconfirmação de ${updatedMember.fullName} (${updatedMember.manualNumber}) e liberou o acesso de login.`,
      updatedMember.id,
      updatedMember.fullName,
      resolvedNote
    );

    const notif: ClubNotification = {
      id: `NOTIF-DIR-ATEN-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: 'Taxa de Reconfirmação Atenuada · Acesso Liberado',
      message: `O Diretor dispensou o pagamento da taxa de reconfirmação de ${updatedMember.fullName} (${updatedMember.manualNumber}). O acesso com as credenciais foi liberado.`,
      timestamp: now,
      read: false,
      category: 'member',
      targetModule: 'member_portal',
      targetId: updatedMember.id,
      recipientRoles: ['secretario', 'tesoureiro', 'membro'],
      recipientUserId: updatedMember.id,
      priority: 'alta',
    };

    let nextEnrollmentCertificates = liveState.enrollmentCertificates || [];
    let issuedDirectorReconfCert: EnrollmentCompletionCertificate | undefined;
    if (!hasPendingDataReview) {
      const dirYear = liveState.settings.currentYear || getAngolaCurrentYear();
      const enrollmentCfg = liveState.settings.enrollmentConfig;
      const dirPeriodLabel =
        enrollmentCfg?.openDate && enrollmentCfg?.closeDate
          ? `Ano ${dirYear} (${formatDateAO(enrollmentCfg.openDate)} a ${formatDateAO(enrollmentCfg.closeDate)})`
          : `Ano Social ${dirYear}`;
      issuedDirectorReconfCert = buildEnrollmentCompletionCertificate({
        type: 'reconfirmacao',
        member: updatedMember,
        existingCertificates: nextEnrollmentCertificates,
        year: dirYear,
        reconfirmationPeriodId: activePeriodId,
        reconfirmationPeriodLabel: dirPeriodLabel,
        isFeeExemptByDirector: true,
        issuedAt: now,
        validatedBy: {
          id: currentUser.id,
          name: currentUser.name,
          role: currentUser.role,
        },
        notes: resolvedNote,
      });
      nextEnrollmentCertificates = upsertEnrollmentCompletionCertificate(
        nextEnrollmentCertificates,
        issuedDirectorReconfCert
      );
    }

    const nextState: ClubDatabaseState = {
      ...liveState,
      members: nextMembers,
      users: nextUsers,
      enrollmentCertificates: nextEnrollmentCertificates,
      notifications: [notif, ...(liveState.notifications || [])],
      auditLogs: [auditEntry, ...liveState.auditLogs],
      updatedAt: now,
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);
    return {
      success: true,
      member: updatedMember,
      certificate: issuedDirectorReconfCert,
    };
  };

  const dispenseReconfirmationTreasuryCondition = (
    memberId: string,
    note: string
  ): {
    success: boolean;
    member?: Member;
    certificate?: EnrollmentCompletionCertificate;
    error?: string;
  } => {
    if (currentUser.role !== 'diretor' && currentUser.role !== 'admin_tecnico') {
      return {
        success: false,
        error: 'Apenas o Diretor ou Administrador Técnico pode dispensar a condicionante financeira na reconfirmação.',
      };
    }

    const liveState = stateRef.current;
    const targetMember = (liveState.members || []).find((m) => m.id === memberId);
    if (!targetMember) {
      return { success: false, error: 'Ficha de membro não encontrada.' };
    }
    if (targetMember.reconfirmationTreasuryConditionStatus !== 'aguardando_tesouraria') {
      return {
        success: false,
        error: 'Este membro não se encontra a aguardar liberação condicionada da Tesouraria na reconfirmação.',
      };
    }

    const cleanNote = (note || '').trim();
    if (cleanNote.length < 3) {
      return {
        success: false,
        error: 'Indique a justificação do Diretor para dispensar a condicionante (mínimo 3 caracteres).',
      };
    }

    const now = getNowISOString();
    const activePeriodId =
      targetMember.reconfirmationFeePeriodId || liveState.settings.enrollmentConfig?.periodId;
    const hasPendingDataReview = (liveState.reconfirmationRequests || []).some(
      (r) => r.memberId === memberId && r.status === 'pendente'
    );

    const updatedMember: Member = {
      ...targetMember,
      ...(hasPendingDataReview
        ? {}
        : {
            status: 'ativo' as const,
            archiveReason: undefined,
            archivedAt: undefined,
            lastReconfirmedPeriodId: activePeriodId || targetMember.lastReconfirmedPeriodId,
            lastReconfirmedAt: targetMember.lastReconfirmedAt || now,
          }),
      reconfirmationTreasuryConditionStatus: 'dispensado_diretor',
      reconfirmationTreasuryConditionReason: cleanNote,
      reconfirmationTreasuryConditionUpdatedAt: now,
      reconfirmationTreasuryConditionByName: currentUser.name,
      updatedAt: now,
    };

    const nextMembers = liveState.members.map((m) => (m.id === memberId ? updatedMember : m));
    const nextUsers = hasPendingDataReview
      ? liveState.users
      : liveState.users.map((u) => {
          if (
            u.linkedMemberId === memberId &&
            !isInstitutionalAccountRecord(u) &&
            !isPendingMemberAccountConfirmation(u) &&
            u.accountApprovalStatus !== 'rejeitada'
          ) {
            const { deactivatedByArchive: _removedFlag, ...rest } = u;
            return { ...rest, active: true };
          }
          return u;
        });

    let nextEnrollmentCertificates = liveState.enrollmentCertificates || [];
    let issuedCert: EnrollmentCompletionCertificate | undefined;
    if (!hasPendingDataReview) {
      const dirYear = liveState.settings.currentYear || getAngolaCurrentYear();
      const enrollmentCfg = liveState.settings.enrollmentConfig;
      const dirPeriodLabel =
        enrollmentCfg?.openDate && enrollmentCfg?.closeDate
          ? `Ano ${dirYear} (${formatDateAO(enrollmentCfg.openDate)} a ${formatDateAO(enrollmentCfg.closeDate)})`
          : `Ano Social ${dirYear}`;
      issuedCert = buildEnrollmentCompletionCertificate({
        type: 'reconfirmacao',
        member: updatedMember,
        existingCertificates: nextEnrollmentCertificates,
        year: dirYear,
        reconfirmationPeriodId: activePeriodId,
        reconfirmationPeriodLabel: dirPeriodLabel,
        isFeeExemptByDirector: true,
        issuedAt: now,
        validatedBy: {
          id: currentUser.id,
          name: currentUser.name,
          role: currentUser.role,
        },
        notes: `Condicionante financeira dispensada pelo Diretor: ${cleanNote}`,
      });
      nextEnrollmentCertificates = upsertEnrollmentCompletionCertificate(
        nextEnrollmentCertificates,
        issuedCert
      );
    }

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'DISPENSA_CONDICAO_TESOURARIA_RECONFIRMACAO',
      `Diretor dispensou a condicionante financeira de reconfirmação para ${updatedMember.fullName} (${updatedMember.manualNumber}): ${cleanNote}`,
      updatedMember.id,
      updatedMember.fullName,
      cleanNote
    );

    const notif: ClubNotification = {
      id: `NOTIF-DIR-COND-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: 'Condicionante de Reconfirmação Dispensada',
      message: `O Diretor dispensou a condicionante financeira da reconfirmação de ${updatedMember.fullName} (${updatedMember.manualNumber}). ${hasPendingDataReview ? 'Aguarda apenas análise da Secretaria.' : 'Acesso ao sistema liberado.'}`,
      timestamp: now,
      read: false,
      category: 'member',
      targetModule: 'member_portal',
      targetId: updatedMember.id,
      recipientRoles: ['secretario', 'tesoureiro', 'membro'],
      recipientUserId: updatedMember.id,
      priority: 'alta',
    };

    const nextState: ClubDatabaseState = {
      ...liveState,
      members: nextMembers,
      users: nextUsers,
      enrollmentCertificates: nextEnrollmentCertificates,
      notifications: [notif, ...(liveState.notifications || [])],
      auditLogs: [auditEntry, ...liveState.auditLogs],
      updatedAt: now,
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);

    return {
      success: true,
      member: updatedMember,
      certificate: issuedCert,
    };
  };

  const resubmitReconfirmationFeeFromLookup = async (
    memberId: string,
    feeData: Pick<
      MemberReconfirmationInput,
      | 'enrollmentFeePaymentMode'
      | 'enrollmentFeePaymentMethod'
      | 'enrollmentFeePaymentDate'
      | 'enrollmentFeeAccountId'
      | 'enrollmentFeeAccountName'
      | 'enrollmentFeeAttachmentFileName'
      | 'enrollmentFeeAttachmentBase64'
      | 'enrollmentFeeAttachmentQualityStatus'
      | 'enrollmentFeeAttachmentQualityNote'
      | 'enrollmentFeeNotes'
      | 'includeOverdueQuotasInPayment'
      | 'overdueQuotasAmountInCents'
      | 'overdueQuotasPeriodsCount'
      | 'overdueQuotasFeeDefinitionId'
      | 'overdueQuotasFeeTitle'
      | 'overdueQuotasPeriodLabel'
    >
  ): Promise<{ success: boolean; member?: Member; error?: string }> => {
    let baseState = state;
    if (db && (db as any).app) {
      try {
        let snap: any = null;
        try {
          snap = await getDocFromServer(doc(db, 'club_data', 'main_state'));
        } catch {
          snap = await getDoc(doc(db, 'club_data', 'main_state')).catch(() => null);
        }
        if (snap && snap.exists()) {
          const cloudData = snap.data() as ClubDatabaseState;
          if (cloudData) {
            baseState = normalizeCloudState(cloudData, state);
          }
        }
      } catch {
        // Continua com baseState local caso offline
      }
    }

    const targetMember = (baseState.members || []).find((m) => m.id === memberId);
    if (!targetMember) {
      return { success: false, error: 'Ficha de membro não encontrada.' };
    }
    if (targetMember.reconfirmationFeeStatus !== 'aguardando_reenvio') {
      return {
        success: false,
        error: 'O reenvio ou pagamento presencial da taxa só está disponível após solicitação do Diretor.',
      };
    }

    const mode = feeData.enrollmentFeePaymentMode;
    if (mode !== 'pagar_agora' && mode !== 'numerario_presencial') {
      return {
        success: false,
        error: 'Selecione enviar um novo comprovativo digital ou declarar entrega em numerário ao Tesoureiro.',
      };
    }

    if (
      mode === 'pagar_agora' &&
      (!String(feeData.enrollmentFeeAttachmentBase64 || '').trim() ||
        !String(feeData.enrollmentFeeAttachmentFileName || '').trim())
    ) {
      return {
        success: false,
        error: 'Anexe o novo comprovativo de pagamento antes de submeter.',
      };
    }

    const enrollmentCfg = baseState.settings.enrollmentConfig;
    const now = getNowISOString();
    const resolvedPeriodId = targetMember.reconfirmationFeePeriodId || enrollmentCfg?.periodId;
    const previousProof = (baseState.paymentProofs || []).find(
      (p) => p.id === targetMember.reconfirmationFeeProofId
    );
    const prevCombined = previousProof?.combinedQuotaSettlement?.includeOverdueQuotas
      ? previousProof.combinedQuotaSettlement
      : undefined;

    const baseFeeCents =
      prevCombined?.baseFeeAmountInCents ??
      enrollmentCfg?.enrollmentFeeAmountInCents ??
      targetMember.reconfirmationFeeAmountInCents ??
      0;

    const preserveCombined =
      feeData.includeOverdueQuotasInPayment ?? Boolean(prevCombined?.includeOverdueQuotas);

    const fullFeeInput: MemberReconfirmationInput = {
      ...buildQuickUnchangedReconfirmationInput(targetMember),
      ...feeData,
      enrollmentFeeAmountInCents: baseFeeCents,
      ...(preserveCombined && (feeData.overdueQuotasAmountInCents || prevCombined?.quotaAmountInCents)
        ? {
            includeOverdueQuotasInPayment: true,
            overdueQuotasAmountInCents:
              feeData.overdueQuotasAmountInCents ?? prevCombined?.quotaAmountInCents,
            overdueQuotasPeriodsCount:
              feeData.overdueQuotasPeriodsCount ?? prevCombined?.quotaPeriodsCount,
            overdueQuotasFeeDefinitionId:
              feeData.overdueQuotasFeeDefinitionId ?? prevCombined?.quotaFeeDefinitionId,
            overdueQuotasFeeTitle:
              feeData.overdueQuotasFeeTitle ?? prevCombined?.quotaFeeTitle,
            overdueQuotasPeriodLabel:
              feeData.overdueQuotasPeriodLabel ?? prevCombined?.quotaPeriodLabel,
          }
        : {}),
    };

    const newProof = buildReconfirmationFeeProofReport({
      member: targetMember,
      periodId: resolvedPeriodId,
      feeInput: fullFeeInput,
      enrollmentConfig: enrollmentCfg,
      accounts: baseState.accounts || [],
      fees: baseState.fees || [],
      settings: baseState.settings,
      nowISO: now,
      resubmittedFromProofId: targetMember.reconfirmationFeeProofId,
    });

    if (!newProof) {
      return {
        success: false,
        error: 'Não foi possível gerar o comprovativo para conferência da Tesouraria.',
      };
    }

    const updatedMember: Member = {
      ...targetMember,
      reconfirmationFeePeriodId: resolvedPeriodId,
      reconfirmationFeeStatus: 'pendente_tesouraria',
      reconfirmationFeePaymentMode: mode,
      reconfirmationFeeProofId: newProof.id,
      reconfirmationFeeRejectionReason: undefined,
      updatedAt: now,
    };

    const nextMembers = baseState.members.map((m) => (m.id === memberId ? updatedMember : m));
    const notif: ClubNotification = {
      id: `NOTIF-REC-RESUB-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title:
        mode === 'numerario_presencial'
          ? 'Reconfirmação: Entrega Presencial em Numerário Reportada'
          : 'Reconfirmação: Novo Comprovativo Reenviado',
      message:
        mode === 'numerario_presencial'
          ? `${updatedMember.fullName} (${updatedMember.manualNumber}) registou que entregará a taxa de reconfirmação (${formatKz(newProof.amountInCents)}) em numerário ao Tesoureiro após orientação do Diretor.`
          : `${updatedMember.fullName} (${updatedMember.manualNumber}) reenviou um novo comprovativo da taxa de reconfirmação (${formatKz(newProof.amountInCents)}) para conferência da Tesouraria.`,
      timestamp: now,
      read: false,
      category: 'financial',
      targetModule: 'treasury',
      targetId: newProof.id,
      recipientRoles: ['tesoureiro', 'vice_tesoureiro', 'diretor'],
      priority: 'alta',
    };

    const auditEntry = createAuditLog(
      updatedMember.id,
      updatedMember.fullName,
      'membro',
      'treasury',
      'REENVIO_TAXA_RECONFIRMACAO',
      `Membro submeteu ${mode === 'numerario_presencial' ? 'declaração de entrega presencial em numerário' : 'novo comprovativo digital'} (${newProof.id}) após solicitação do Diretor.`,
      newProof.id,
      updatedMember.fullName
    );

    const newState: ClubDatabaseState = {
      ...baseState,
      members: nextMembers,
      paymentProofs: [newProof, ...(baseState.paymentProofs || [])],
      notifications: [notif, ...(baseState.notifications || [])],
      auditLogs: [auditEntry, ...(baseState.auditLogs || [])],
      updatedAt: now,
    };

    setState(newState);
    saveStateToStorage(newState);
    await pushToFirestore(newState);

    return { success: true, member: updatedMember };
  };



  // --- UTILIZADORES & ADMINISTRAÇÃO ---
  const createUserAccount = (user: Omit<UserAccount, 'id' | 'createdAt'> & { password?: string }) => {
    if (!can('audit', 'ADMIN') && currentUser.role !== 'admin_tecnico') {
      return { success: false, error: 'Apenas o Administrador Técnico tem autorização para criar contas de utilizador.' };
    }

    const cleanPassword = (user.password || '').trim();
    if (!cleanPassword) {
      return { success: false, error: 'É obrigatório definir uma palavra-passe inicial para a conta.' };
    }

    const liveState = stateRef.current;
    const emailClean = user.email.trim().toLowerCase();
    const exists = liveState.users.some((u) => u.email.trim().toLowerCase() === emailClean);
    if (exists) {
      return { success: false, error: 'Já existe uma conta de acesso com este endereço de e-mail.' };
    }

    const isInstitutional = isInstitutionalAccountRecord({
      id: 'NEW',
      email: user.email,
      name: user.name,
      role: user.role,
    });
    const linkedMemberId = isInstitutional ? undefined : user.linkedMemberId;

    const nowISO = getNowISOString();
    let newId = `USR-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    while (liveState.users.some((u) => u.id === newId)) {
      newId = `USR-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    }

    const draftUser: UserAccount = {
      ...user,
      password: cleanPassword,
      id: newId,
      linkedMemberId,
      createdAt: nowISO,
    };

    const { syncedUser: newUser, updatedMembers } = syncUserWithLinkedMember(
      draftUser,
      liveState.members,
      nowISO,
      {
        name: user.name,
        email: user.email,
        phone: user.phone,
        manualNumber: user.manualNumber,
        linkedMemberChanged: Boolean(linkedMemberId && (!user.name || !user.email)),
      }
    );

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'audit',
      'CRIACAO_CONTA',
      `Conta criada para ${newUser.name} (${ROLE_LABELS[newUser.role]?.label || newUser.role})`,
      newId,
      newUser.email
    );

    commitState(
      (prev) => ({
        ...prev,
        users: [...prev.users, newUser],
        members: updatedMembers,
        auditLogs: [auditEntry, ...prev.auditLogs],
        updatedAt: nowISO,
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  const updateUserAccount = (userId: string, data: Partial<UserAccount> & { manualNumber?: string }, newPassword?: string) => {
    if (!can('audit', 'ADMIN') && currentUser.role !== 'admin_tecnico') {
      return { success: false, error: 'Apenas o Administrador Técnico tem autorização para atualizar dados de login dos utilizadores.' };
    }
    const targetUser = state.users.find(u => u.id === userId);
    if (!targetUser) return { success: false, error: 'Utilizador não encontrado.' };

    const effectiveRole = data.role || targetUser.role;
    const isInstitutional = isInstitutionalAccountRecord({
      id: targetUser.id,
      email: data.email ?? targetUser.email,
      name: data.name ?? targetUser.name,
      role: effectiveRole,
    });

    if (isInstitutional && data.linkedMemberId && data.linkedMemberId.trim() !== '') {
      return { success: false, error: 'A Conta Institucional é estritamente independente e não pode ser vinculada a nenhum membro.' };
    }

    const effectiveLinkedMemberId = isInstitutional 
      ? undefined 
      : (data.linkedMemberId === '' ? undefined : (data.linkedMemberId !== undefined ? data.linkedMemberId : targetUser.linkedMemberId));

    if (data.email && data.email.trim()) {
      const cleanEmail = data.email.trim().toLowerCase();
      const emailTaken = state.users.some(u => u.id !== userId && u.email.trim().toLowerCase() === cleanEmail);
      if (emailTaken) {
        return { success: false, error: 'Já existe outra conta de acesso com este endereço de e-mail.' };
      }
    }

    if (effectiveLinkedMemberId && data.manualNumber !== undefined && data.manualNumber.trim() !== '') {
      if (!isMemberNumberUnique(data.manualNumber.trim(), state.members, effectiveLinkedMemberId)) {
        return { success: false, error: `O Nº de Membro "${data.manualNumber.trim()}" já está atribuído a outro membro.` };
      }
    }

    const nowISO = getNowISOString();
    const isChangingPassword = newPassword !== undefined && newPassword.trim() !== '';
    const linkedMemberChanged = effectiveLinkedMemberId !== targetUser.linkedMemberId;

    const draftUser: UserAccount = {
      ...targetUser,
      ...data,
      linkedMemberId: effectiveLinkedMemberId,
      ...(isChangingPassword
        ? {
            password: newPassword!.trim(),
            passwordResetRequested: false,
            lastAdminPasswordResetAt: nowISO,
          }
        : {}),
    };
    if (isChangingPassword) {
      delete draftUser.lastPasswordChangedAt;
    }

    const { syncedUser, updatedMembers } = syncUserWithLinkedMember(
      draftUser,
      state.members,
      nowISO,
      {
        name: data.name,
        email: data.email,
        phone: data.phone,
        manualNumber: data.manualNumber,
        linkedMemberChanged,
      }
    );

    const updatedUsers = state.users.map(u => (u.id === userId ? syncedUser : u));

    const updatedCurrentUser =
      state.currentUser.id === userId ? syncedUser : state.currentUser;

    if (state.currentUser.id === userId) {
      syncStoredSessionUser(syncedUser);
    }

    const newState: ClubDatabaseState = {
      ...state,
      users: updatedUsers,
      members: updatedMembers,
      currentUser: updatedCurrentUser,
      updatedAt: nowISO,
    };
    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    logAction(
      'audit',
      isChangingPassword ? 'REDEFINICAO_SENHA' : 'ATUALIZACAO_CONTA_LOGIN',
      isChangingPassword
        ? `Palavra-passe atualizada pelo Administrador para ${syncedUser.name}; redefinição direta no Portal do Membro desbloqueada para o utilizador`
        : `Dados de login atualizados e sincronizados automaticamente para ${syncedUser.name}`,
      userId,
      syncedUser.email
    );
    return { success: true };
  };

  const toggleUserActive = (userId: string) => {
    if (!can('audit', 'ADMIN')) {
      return { success: false, error: 'Apenas o Administrador Técnico pode alterar o estado de contas.' };
    }
    const targetUser = state.users.find((u) => u.id === userId);
    if (!targetUser) {
      return { success: false, error: 'Conta de utilizador não encontrada.' };
    }
    const linkedMember = resolveLinkedMember(targetUser, state.members);
    if (!targetUser.active && linkedMember?.status === 'arquivado') {
      return {
        success: false,
        error: `Não é possível reativar a conta enquanto a ficha de ${linkedMember.fullName} estiver arquivada. Desarquive primeiro a ficha do membro.`,
      };
    }

    const nowISO = getNowISOString();
    const updated = state.users.map((u) => {
      if (u.id === userId) {
        const nextActive = !u.active;
        const { deactivatedByArchive: _clearedArchiveFlag, ...rest } = u;
        return {
          ...rest,
          active: nextActive,
          ...(nextActive && isPendingMemberAccountConfirmation(u)
            ? {
                accountApprovalStatus: 'aprovada' as const,
                accountApprovedByUserId: currentUser.id,
                accountApprovedByName: currentUser.name,
                accountApprovedAt: nowISO,
              }
            : {}),
        };
      }
      return u;
    });
    const newState = { ...state, users: updated, updatedAt: nowISO };
    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);
    logAction('audit', 'ALTERACAO_ESTADO_CONTA', `Estado da conta alternado para ${!targetUser.active ? 'Ativa' : 'Desativada'}`, userId, targetUser.email);
    return { success: true };
  };

  const deleteUserAccount = (userId: string) => {
    if (!can('audit', 'ADMIN') && currentUser.role !== 'admin_tecnico') {
      return { success: false, error: 'Apenas o Administrador Técnico tem autorização para eliminar contas de utilizador.' };
    }
    
    const user = state.users.find(u => u.id === userId);
    if (!user) return { success: false, error: 'Utilizador não encontrado.' };

    // Proteção da conta institucional técnica de segurança
    if (user.id === 'INST-001' || user.id === 'USR-ADMIN' || user.email.toLowerCase() === 'institucional@clubedalvorada.ao') {
      return { success: false, error: 'A conta institucional e técnica de segurança não pode ser eliminada.' };
    }

    // Remoção real e definitiva da conta de utilizador sem listas negras de bloqueio
    const updatedUsers = state.users.filter(u => u.id !== userId);

    // Revoga subscrição push se existir
    removePushSubscription(userId).catch(() => {});

    // Se a conta a ser eliminada for a conta atualmente com sessão neste dispositivo, transita para conta institucional
    const nextCurrentUser = currentUser.id === userId ? {
      id: 'INST-001',
      name: 'Conta Institucional',
      email: 'institucional@clubedalvorada.ao',
      role: 'admin_tecnico' as RoleType,
      active: true,
      createdAt: getNowISOString(),
    } : currentUser;

    const newState = { 
      ...state, 
      users: updatedUsers,
      currentUser: nextCurrentUser,
    };
    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);
    logAction('audit', 'ELIMINACAO_CONTA', `Conta de utilizador eliminada definitivamente pelo administrador: ${user.name} (${user.role})`, userId, user.email);
    return { success: true };
  };

  const grantJuniorTrainingAccess = (
    userId: string,
    roleType: JuniorTrainingRoleType,
    durationDays: number
  ) => {
    const isAdminActor = currentUser.role === 'admin_tecnico' || can('audit', 'ADMIN');
    if (!canGrantJuniorRole(currentUser.role, roleType, isAdminActor)) {
      return {
        success: false,
        error:
          roleType === 'diretor'
            ? 'Apenas o Administrador Técnico pode conceder acesso ao modo Diretor Júnior.'
            : 'Apenas o Diretor do Clube ou o Administrador Técnico podem conceder acesso aos modos Júnior.',
      };
    }

    const latestState = stateRef.current;
    const targetUser = latestState.users.find((u) => u.id === userId);
    if (!targetUser) {
      return { success: false, error: 'Utilizador não encontrado.' };
    }
    if (isInstitutionalAccountRecord(targetUser)) {
      return {
        success: false,
        error: 'A conta Institucional não pode receber modos de formação Júnior.',
      };
    }

    const clampedDays = Math.min(365, Math.max(1, Math.round(Number(durationDays) || 1)));
    const nowISO = getNowISOString();
    const expiresMs = Date.now() + clampedDays * 24 * 60 * 60 * 1000;
    const expiresAt = new Date(expiresMs).toISOString();

    const newGrant: JuniorTrainingGrant = {
      id: `JGR-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      roleType,
      userId: targetUser.id,
      userName: targetUser.name,
      userEmail: targetUser.email,
      grantedByUserId: currentUser.id,
      grantedByName: currentUser.name,
      expiresAt,
      createdAt: nowISO,
      active: true,
    };

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'audit',
      'CONCESSAO_MODO_JUNIOR',
      `Acesso ${roleType} Júnior concedido a ${targetUser.name} por ${clampedDays} dia(s).`,
      targetUser.id,
      targetUser.email
    );

    commitState(
      (prev) => {
        const filteredGrants = (prev.juniorTrainingGrants || []).filter(
          (g) => !(g.userId === targetUser.id && g.roleType === roleType)
        );
        return {
          ...prev,
          juniorTrainingGrants: [newGrant, ...filteredGrants],
          auditLogs: [auditEntry, ...prev.auditLogs],
          updatedAt: nowISO,
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  const revokeJuniorTrainingAccess = (grantId: string) => {
    const isAdminActor = currentUser.role === 'admin_tecnico' || can('audit', 'ADMIN');
    const isDirectorActor = currentUser.role === 'diretor';
    if (!isDirectorActor && !isAdminActor) {
      return { success: false, error: 'Apenas o Diretor ou Administrador podem revogar acessos de formação Júnior.' };
    }

    const nowISO = getNowISOString();
    const targetGrant = (stateRef.current.juniorTrainingGrants || []).find((g) => g.id === grantId);
    if (!targetGrant) {
      return { success: false, error: 'Autorização de formação Júnior não encontrada.' };
    }
    if (!canGrantJuniorRole(currentUser.role, targetGrant.roleType, isAdminActor)) {
      return { success: false, error: 'Apenas o Administrador Técnico pode revogar acesso ao modo Diretor Júnior.' };
    }

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'audit',
      'REVOGACAO_MODO_JUNIOR',
      `Acesso Júnior revogado (${targetGrant.roleType} — ${targetGrant.userName}).`,
      targetGrant.userId,
      targetGrant.userName || 'Júnior'
    );

    commitState(
      (prev) => ({
        ...prev,
        juniorTrainingGrants: (prev.juniorTrainingGrants || []).map((g) =>
          g.id === grantId ? { ...g, active: false } : g
        ),
        auditLogs: [auditEntry, ...prev.auditLogs],
        updatedAt: nowISO,
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  const recordJuniorTrainingProgress = (
    grantId: string,
    update: JuniorPerformanceUpdateInput
  ) => {
    const targetGrant = (stateRef.current.juniorTrainingGrants || []).find((g) => g.id === grantId);
    if (!targetGrant) {
      return { success: false, error: 'Autorização de formação Júnior não encontrada.' };
    }
    if (targetGrant.userId !== currentUser.id || !isJuniorGrantActive(targetGrant)) {
      return { success: false, error: 'Este acesso de formação Júnior não está ativo para o utilizador atual.' };
    }

    const nowISO = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        juniorTrainingGrants: (prev.juniorTrainingGrants || []).map((g) =>
          g.id === grantId && g.userId === currentUser.id && isJuniorGrantActive(g)
            ? {
                ...g,
                performance: mergeJuniorTrainingPerformance(g.performance, update, nowISO),
              }
            : g
        ),
        updatedAt: nowISO,
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  const createSelfServiceMemberAccount = async (
    memberId: string,
    password: string,
    confirmPassword: string
  ): Promise<{ success: boolean; account?: UserAccount; error?: string }> => {
    let baseState = state;

    if (db && (db as any).app) {
      try {
        let snap: any = null;
        try {
          snap = await getDocFromServer(doc(db, 'club_data', 'main_state'));
        } catch {
          snap = await getDoc(doc(db, 'club_data', 'main_state')).catch(() => null);
        }
        if (snap && snap.exists()) {
          const cloudData = snap.data() as ClubDatabaseState;
          if (cloudData) {
            baseState = normalizeCloudState(cloudData, state);
          }
        }
      } catch {
        // Segue com baseState local caso esteja offline
      }
    }

    const member = baseState.members.find((m) => m.id === memberId);
    const linkedRequest = (baseState.enrollmentRequests || []).find(
      (r) =>
        r.createdMemberId === memberId ||
        (member?.enrollmentProtocol && r.protocolNumber === member.enrollmentProtocol)
    );

    const nowISO = getNowISOString();
    const built = buildSelfServiceMemberAccount({
      member: member as Member,
      password,
      confirmPassword,
      existingUsers: baseState.users,
      request: linkedRequest,
      nowISO,
    });

    if (!built.success || !built.account) {
      return { success: false, error: built.error || 'Não foi possível criar a conta de login.' };
    }

    const activeMatrix = baseState.settings.permissionsMatrix || ROLE_PERMISSIONS_MATRIX;
    const approverRoles = (Object.keys(ROLE_LABELS) as RoleType[]).filter((r) =>
      hasApproveMemberAccountPermission(r, activeMatrix)
    );

    const newNotification: ClubNotification = {
      id: `NOTIF-ACC-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: 'Nova Conta de Login Aguarda Confirmação',
      message: `${built.account.name} (Matrícula: ${built.account.manualNumber}) criou as suas credenciais após validação da inscrição e aguarda confirmação do Diretor.`,
      timestamp: nowISO,
      read: false,
      category: 'system',
      targetModule: 'members',
      targetId: built.account.id,
      recipientRoles: approverRoles.length > 0 ? approverRoles : ['diretor', 'admin_tecnico'],
      priority: 'alta',
    };

    const auditEntry = createAuditLog(
      built.account.id,
      built.account.name,
      'membro',
      'audit',
      'CRIACAO_CONTA_AUTOSERVICO',
      `Membro ${built.account.name} (Matrícula: ${built.account.manualNumber}, E-mail: ${built.account.email}) criou credenciais de login vinculadas automaticamente à ficha ${member!.id} (aguarda confirmação do Diretor).`,
      built.account.id,
      built.account.email
    );

    const newState: ClubDatabaseState = {
      ...baseState,
      users: [...baseState.users, built.account],
      notifications: [newNotification, ...(baseState.notifications || [])],
      auditLogs: [auditEntry, ...(baseState.auditLogs || [])],
      updatedAt: nowISO,
    };

    setState(newState);
    saveStateToStorage(newState);
    await pushToFirestore(newState);

    return { success: true, account: built.account };
  };

  const approvePendingMemberAccount = (
    userId: string
  ): { success: boolean; account?: UserAccount; error?: string } => {
    const nowISO = getNowISOString();
    const res = confirmPendingMemberAccountService({
      userId,
      users: state.users,
      members: state.members,
      actor: currentUser,
      permissionsMatrix: state.settings.permissionsMatrix,
      nowISO,
    });

    if (!res.success || !res.confirmedUser || !res.updatedUsers) {
      return { success: false, error: res.error || 'Erro ao confirmar conta de login.' };
    }

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'audit',
      'CONFIRMACAO_CONTA_MEMBRO',
      `Conta de login de ${res.confirmedUser.name} (Matrícula: ${res.confirmedUser.manualNumber || 'S/N'} · E-mail: ${res.confirmedUser.email}) confirmada e ativada por ${currentUser.name}.`,
      res.confirmedUser.id,
      res.confirmedUser.email
    );

    const memberNotification: ClubNotification = {
      id: `NOTIF-ACC-OK-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: 'Conta de Login Confirmada e Ativa',
      message: `A sua conta de login foi confirmada pelo Diretor. Já pode iniciar sessão com o seu e-mail (${res.confirmedUser.email}) ou Nº de Matrícula (${res.confirmedUser.manualNumber || 'S/N'}).`,
      timestamp: nowISO,
      read: false,
      category: 'member',
      targetModule: 'member_portal',
      recipientUserId: res.confirmedUser.linkedMemberId || res.confirmedUser.id,
      isConfidential: true,
      priority: 'alta',
    };

    const newState: ClubDatabaseState = {
      ...state,
      users: res.updatedUsers,
      notifications: [memberNotification, ...(state.notifications || [])],
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: nowISO,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true, account: res.confirmedUser };
  };

  const rejectPendingMemberAccount = (
    userId: string,
    reason?: string
  ): { success: boolean; error?: string } => {
    const nowISO = getNowISOString();
    const res = rejectPendingMemberAccountService({
      userId,
      users: state.users,
      actor: currentUser,
      permissionsMatrix: state.settings.permissionsMatrix,
    });

    if (!res.success || !res.rejectedUser || !res.updatedUsers) {
      return { success: false, error: res.error || 'Erro ao recusar conta de login.' };
    }

    const cleanReason = (reason || '').trim() || 'Pedido de ativação recusado pelo responsável autorizado.';
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'audit',
      'RECUSA_CONTA_MEMBRO',
      `Solicitação de conta self-service de ${res.rejectedUser.name} (${res.rejectedUser.email}) recusada e removida; a ficha do membro permanece sem conta vinculada.`,
      res.rejectedUser.id,
      res.rejectedUser.email,
      cleanReason
    );

    const newState: ClubDatabaseState = {
      ...state,
      users: res.updatedUsers,
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: nowISO,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);

    return { success: true };
  };


  const updateUserRole = (userId: string, newRole: RoleType) => {
    const isAdmin = currentUser.role === 'admin_tecnico' || can('audit', 'ADMIN');
    const isDirector = currentUser.role === 'diretor';

    if (!isAdmin && !isDirector) {
      return { success: false, error: 'Apenas o Administrador e o Diretor têm autorização para gerir ou promover cargos.' };
    }

    const targetUser = state.users.find(u => u.id === userId);
    if (!targetUser) return { success: false, error: 'Utilizador não encontrado.' };
    if (!targetUser.active) {
      return { success: false, error: 'Não é possível promover ou alterar o cargo de um utilizador com conta desativada.' };
    }

    // Regras exclusivas para o Diretor:
    // O Diretor pode promover a todos os cargos, mas NÃO pode promover a administrador nem diretor,
    // e não pode alterar contas de Administrador ou outro Diretor.
    if (isDirector && !isAdmin) {
      if (newRole === 'admin_tecnico') {
        return { success: false, error: 'O Diretor não tem autorização para promover ao cargo de Administrador.' };
      }
      if (newRole === 'diretor') {
        return { success: false, error: 'O Diretor não tem autorização para promover ao cargo de Diretor. Esta ação é reservada ao Administrador.' };
      }
      if (targetUser.role === 'admin_tecnico') {
        return { success: false, error: 'O Diretor não pode alterar o cargo do Administrador Técnico.' };
      }
      if (targetUser.role === 'diretor') {
        return { success: false, error: 'O Diretor não pode alterar o cargo de outro Diretor.' };
      }
    }

    const nowISO = getNowISOString();
    const updatedUsers = state.users.map(u => (u.id === userId ? { ...u, role: newRole } : u));
    const updatedTargetUser = updatedUsers.find(u => u.id === userId);
    const updatedMembers = isDirectionRole(newRole)
      ? state.members.map((m) =>
          isDirectionMember(m, updatedUsers) && m.unitOrTeam
            ? { ...m, unitOrTeam: undefined, updatedAt: nowISO }
            : m
        )
      : state.members;
    const updatedCurrentUser =
      state.currentUser.id === userId && updatedTargetUser ? updatedTargetUser : state.currentUser;

    if (state.currentUser.id === userId && updatedTargetUser) {
      syncStoredSessionUser(updatedTargetUser);
    }

    const roleLabel = ROLE_LABELS[newRole]?.label || newRole;
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'audit',
      'ALTERACAO_CARGO',
      `${currentUser.role === 'diretor' ? 'Diretor' : 'Administrador'} alterou o cargo de ${targetUser.name} para ${roleLabel}`,
      userId,
      targetUser.name,
      roleLabel
    );

    const newState: ClubDatabaseState = {
      ...state,
      users: updatedUsers,
      members: updatedMembers,
      currentUser: updatedCurrentUser,
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: nowISO,
    };

    setState(newState);
    saveStateToStorage(newState);
    pushToFirestore(newState);
    return { success: true };
  };

  const updateSettings = (newSettings: Partial<ClubSettings>) => {
    if (!can('settings', 'EDIT') && currentUser.role !== 'admin_tecnico' && currentUser.role !== 'diretor') return;
    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'settings',
      'ATUALIZACAO_CONFIGURACAO',
      'Configurações do clube atualizadas'
    );
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        settings: { ...prev.settings, ...newSettings },
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );
  };

  const updateShareMessageTemplates = (
    templates: Partial<Record<'nova' | 'reconfirmacao' | 'estado' | 'portal' | 'protocolo', string>>
  ): { success: boolean; error?: string } => {
    const isProtocolOnlyOrIncluded = typeof templates.protocolo === 'string';
    const isProtocolEditorAllowed =
      currentUser.role === 'admin_tecnico' ||
      currentUser.role === 'diretor' ||
      currentUser.role === 'secretario';
    const allowed =
      isProtocolEditorAllowed ||
      (!isProtocolOnlyOrIncluded &&
        (can('settings', 'EDIT') || can('members', 'EDIT')));
    if (!allowed) {
      return {
        success: false,
        error: isProtocolOnlyOrIncluded
          ? 'Apenas o Secretário, Diretor ou Administrador Técnico podem editar a mensagem de protocolo.'
          : 'Sem permissão para atualizar os modelos de convite partilhados.',
      };
    }

    const sanitized: Partial<
      Record<'nova' | 'reconfirmacao' | 'estado' | 'portal' | 'protocolo', string>
    > = {};
    (['nova', 'reconfirmacao', 'estado', 'portal', 'protocolo'] as const).forEach((mode) => {
      const value = templates[mode];
      if (typeof value === 'string') {
        sanitized[mode] = value;
      }
    });

    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'settings',
      isProtocolOnlyOrIncluded && Object.keys(sanitized).length === 1
        ? 'ATUALIZACAO_MODELO_PROTOCOLO'
        : 'ATUALIZACAO_MODELOS_CONVITE',
      isProtocolOnlyOrIncluded && Object.keys(sanitized).length === 1
        ? 'Modelo personalizado da mensagem WhatsApp de protocolo atualizado e sincronizado na nuvem.'
        : 'Modelos personalizados de convite de inscrição/reconfirmação atualizados e sincronizados para a equipa.'
    );
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        settings: {
          ...prev.settings,
          shareMessageTemplates: {
            ...(prev.settings.shareMessageTemplates || {}),
            ...sanitized,
          },
        },
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true };
  };

  const openNewFiscalYear = (year: number) => {
    if (!can('settings', 'ADMIN')) {
      return { success: false, error: 'Apenas o Administrador Técnico tem autorização para abrir um novo ano fiscal.' };
    }
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      return { success: false, error: 'Informe um ano fiscal válido (entre 2000 e 2100).' };
    }
    if (year === state.settings.currentYear) {
      return { success: false, error: `O ano fiscal ${year} já se encontra ativo.` };
    }

    const rolledState = openNewFiscalYearService(state, year);
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'settings',
      'ABERTURA_ANO_FISCAL',
      `Novo ano fiscal aberto: ${year}`,
      String(year),
      `Ano Fiscal ${year}`
    );

    const nextState: ClubDatabaseState = {
      ...rolledState,
      auditLogs: [auditEntry, ...rolledState.auditLogs],
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);
    return { success: true };
  };

  const manualPasswordReset = (userId: string, newPassword: string) => {
    if (!can('audit', 'ADMIN')) {
      return { success: false, error: 'Apenas o Administrador Técnico pode redefinir palavras-passe.' };
    }
    const nowISO = getNowISOString();
    const applyAdminPasswordReset = (u: UserAccount): UserAccount => {
      const copy: UserAccount = {
        ...u,
        password: newPassword.trim(),
        passwordResetRequested: false,
        lastAdminPasswordResetAt: nowISO,
      };
      delete copy.lastPasswordChangedAt;
      return copy;
    };

    const updatedUsers = state.users.map(u => 
      u.id === userId ? applyAdminPasswordReset(u) : u
    );

    const updatedCurrentUser = state.currentUser.id === userId
      ? applyAdminPasswordReset(state.currentUser)
      : state.currentUser;

    if (state.currentUser.id === userId) {
      syncStoredSessionUser(updatedCurrentUser);
    }

    const newState: ClubDatabaseState = {
      ...state,
      users: updatedUsers,
      currentUser: updatedCurrentUser,
      updatedAt: nowISO,
    };

    setState(newState);
    pushToFirestore(newState);

    logAction('audit', 'REDEFINICAO_SENHA', `Palavra-passe redefinida pelo Administrador para o utilizador ${userId}; redefinição direta no Portal do Membro desbloqueada para o utilizador`, userId);
    return { success: true };
  };

  const requestPasswordReset = (identifier: string) => {
    const cleanId = identifier.trim();
    const cleanLower = cleanId.toLowerCase();
    let user = state.users.find(u => 
      u.email.toLowerCase() === cleanLower || 
      u.id.toLowerCase() === cleanLower ||
      u.linkedMemberId === cleanId ||
      (u.manualNumber && u.manualNumber.toLowerCase() === cleanLower)
    );
    
    if (!user) {
      const member = state.members.find(m => m.id === cleanId || m.manualNumber?.toLowerCase() === cleanLower || m.email?.toLowerCase() === cleanLower);
      if (member) {
        user = state.users.find(u => u.linkedMemberId === member.id);
      }
    }

    if (!user) {
      return { success: false, error: 'Utilizador não encontrado no sistema. Por favor contacte o Administrador.' };
    }

    const nowISO = getNowISOString();
    const updatedUsers = state.users.map(u => u.id === user!.id ? { ...u, passwordResetRequested: true } : u);
    const updatedCurrentUser = state.currentUser.id === user.id ? { ...state.currentUser, passwordResetRequested: true } : state.currentUser;
    const auditEntry = createAuditLog(
      user.id,
      user.name,
      user.role,
      'audit',
      'SOLICITACAO_REDEFINICAO_SENHA',
      `Solicitação de redefinição de senha para ${user.name}`,
      user.id,
      user.name
    );

    const newState: ClubDatabaseState = {
      ...state,
      users: updatedUsers,
      currentUser: updatedCurrentUser,
      auditLogs: [auditEntry, ...state.auditLogs],
      updatedAt: nowISO,
    };
    setState(newState);
    pushToFirestore(newState);
    return { success: true };
  };

  const selfResetPassword = (newPassword: string) => {
    if (!newPassword || newPassword.trim().length < 6) {
      return { success: false, error: 'A nova palavra-passe deve conter pelo menos 6 caracteres.' };
    }

    const user = state.users.find(u => u.id === currentUser.id);
    if (!user) {
      return { success: false, error: 'Conta de utilizador não encontrada.' };
    }

    const now = new Date();
    const nowISO = getNowISOString();
    const COOLDOWN_DAYS = 60; // 1 vez a cada 2 meses (aprox 60 dias)

    if (user.lastPasswordChangedAt) {
      const lastChanged = new Date(user.lastPasswordChangedAt).getTime();
      const diffMs = now.getTime() - lastChanged;
      const diffDays = diffMs / (1000 * 60 * 60 * 24);

      if (diffDays < COOLDOWN_DAYS) {
        const daysRemaining = Math.ceil(COOLDOWN_DAYS - diffDays);
        const nextAllowedDate = new Date(lastChanged + COOLDOWN_DAYS * 24 * 60 * 60 * 1000).toISOString();
        return {
          success: false,
          error: `A redefinição direta no portal só é permitida 1 vez a cada 2 meses. A última alteração ocorreu em ${formatDateAO(user.lastPasswordChangedAt)}. Próxima alteração disponível em ${formatDateAO(nextAllowedDate)} (faltam ${daysRemaining} dias). Para redefinir dentro deste intervalo, use o método definido pelo sistema (solicitação assistida ao Administrador Técnico).`,
          nextAllowedDate,
          daysRemaining,
        };
      }
    }

    const updatedUser: UserAccount = {
      ...user,
      password: newPassword.trim(),
      lastPasswordChangedAt: nowISO,
      passwordResetRequested: false,
    };
    delete updatedUser.lastAdminPasswordResetAt;

    syncStoredSessionUser(updatedUser);

    const newState: ClubDatabaseState = {
      ...state,
      users: state.users.map(u => u.id === user.id ? updatedUser : u),
      currentUser: updatedUser,
      updatedAt: nowISO,
    };

    setState(newState);
    pushToFirestore(newState);

    logAction('member_portal', 'REDEFINICAO_PROPRIA_SENHA', 'Utilizador redefiniu a sua própria senha com sucesso no Portal do Membro.', user.id, user.name);
    return { success: true };
  };

  const resetAllDemoData = () => {
    const fresh = resetToDemoData();
    setState(fresh);
    pushToFirestore(fresh);
  };

  const resetCleanSlate = () => {
    if (currentUser.role !== 'admin_tecnico' && !can('audit', 'ADMIN')) {
      return { success: false, error: 'Apenas o Administrador Técnico possui permissão para reiniciar o sistema do zero.' };
    }
    const currentPermissionsMatrix = stateRef.current?.settings?.permissionsMatrix;
    const clean = resetToCleanAdminOnlyState({
      ...currentUser,
      settings: currentPermissionsMatrix ? { permissionsMatrix: currentPermissionsMatrix } : undefined,
    } as any);
    cloudConfirmedEmptyRef.current = true;
    hasLoadedFromCloudRef.current = true;
    setState(clean);
    pushToFirestore(clean, { allowEmptyWrite: true });
    return { success: true };
  };

  const cleanStorageSpace = async () => {
    if (currentUser.role !== 'admin_tecnico' && !can('audit', 'ADMIN')) {
      return { success: false, error: 'Apenas o Administrador Técnico possui permissão para executar a limpeza de armazenamento do sistema.' };
    }
    if (!hasLoadedFromCloudRef.current) {
      return {
        success: false,
        error: 'A sincronização inicial com a nuvem ainda não foi concluída. Aguarde um instante antes de limpar os dados da nuvem para proteger módulos, medalhas e membros.',
      };
    }
    const cleaned = cleanSystemStorageSpace(stateRef.current, currentUser);
    stateRef.current = cleaned;
    setState(cleaned);
    const pushRes = await pushToFirestore(cleaned, { allowEmptyWrite: true });
    if (!pushRes.success && !pushRes.queuedOffline) {
      return { success: false, error: pushRes.error || 'Erro ao sincronizar limpeza na nuvem.' };
    }
    return { success: true };
  };

  const createTreasuryAccount = (data: Omit<TreasuryAccount, 'id' | 'currentBalanceInCents' | 'active'>) => {
    if (!can('treasury', 'CREATE_ACCOUNT')) {
      return { success: false, error: 'Não possui permissão para criar novas contas financeiras.' };
    }
    const now = getNowISOString();
    const newAccount: TreasuryAccount = {
      ...data,
      id: `ACC-${Date.now()}`,
      currentBalanceInCents: data.initialBalanceInCents,
      active: true,
    };
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'treasury',
      'CRIACAO_CONTA',
      `Nova conta financeira criada: ${data.name}`,
      newAccount.id,
      data.name
    );
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        accounts: [...prev.accounts, newAccount],
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true, id: newAccount.id };
  };

  const deleteTreasuryAccount = (id: string) => {
    if (!can('treasury', 'DELETE_ACCOUNT')) {
      return { success: false, error: 'Não possui permissão para remover contas financeiras.' };
    }
    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'treasury',
      'REMOCAO_CONTA',
      `Conta financeira removida: ${id}`,
      id,
      ''
    );
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        accounts: prev.accounts.filter((a) => a.id !== id),
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true };
  };

  const transferTreasuryFunds = (data: {
    fromAccountId: string;
    toAccountId: string;
    amountInCents: number;
    reason: string;
  }) => {
    if (currentUser.role === 'vice_tesoureiro' || (!can('treasury', 'TRANSFER_FUNDS') && currentUser.role !== 'admin_tecnico')) {
      return {
        success: false,
        error: 'Não possui permissão na Grelha de Permissões do Administrador para transferir saldos entre contas.',
      };
    }

    const cleanReason = (data.reason || '').trim();
    if (cleanReason.length < 3) {
      return {
        success: false,
        error: 'Indique um motivo ou descrição (mínimo 3 caracteres) para a transferência entre contas.',
      };
    }

    if (!data.fromAccountId || !data.toAccountId || data.fromAccountId === data.toAccountId) {
      return {
        success: false,
        error: 'Selecione contas de origem e destino diferentes.',
      };
    }

    const amount = Math.round(Number(data.amountInCents));
    if (!Number.isFinite(amount) || amount <= 0) {
      return {
        success: false,
        error: 'O montante da transferência deve ser superior a zero.',
      };
    }

    const liveState = stateRef.current;
    const fromAccount = liveState.accounts.find((a) => a.id === data.fromAccountId && a.active);
    const toAccount = liveState.accounts.find((a) => a.id === data.toAccountId && a.active);
    if (!fromAccount || !toAccount) {
      return {
        success: false,
        error: 'Uma das contas selecionadas não existe ou encontra-se inativa.',
      };
    }

    if (fromAccount.currentBalanceInCents < amount) {
      return {
        success: false,
        error: `Saldo insuficiente na conta ${fromAccount.name}. Saldo disponível: ${formatKz(fromAccount.currentBalanceInCents)}.`,
      };
    }

    const now = getNowISOString();
    const lockCheck = isDateInLockedFiscalPeriod(liveState.monthlyClosings, now);
    if (lockCheck.locked) {
      return {
        success: false,
        error: `O mês fiscal ${lockCheck.month}/${lockCheck.year} encontra-se encerrado. Solicite a reabertura antes de movimentar saldos.`,
      };
    }

    const existingTransfers = liveState.accountTransfers || [];
    const currentYear = liveState.settings.currentYear || getAngolaCurrentYear();
    const transferId = generateNextDocumentNumber(
      'TRF',
      currentYear,
      existingTransfers.map((t) => t.id)
    );

    const newTransfer: TreasuryAccountTransfer = {
      id: transferId,
      fromAccountId: fromAccount.id,
      fromAccountName: fromAccount.name,
      toAccountId: toAccount.id,
      toAccountName: toAccount.name,
      amountInCents: amount,
      reason: cleanReason,
      transferredByUserId: currentUser.id,
      transferredByName: currentUser.name,
      transferredByRole: currentUser.role,
      transferredAt: now,
    };

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'treasury',
      'TRANSFERENCIA_CONTAS',
      `Transferência ${transferId} de ${formatKz(amount)}: ${fromAccount.name} → ${toAccount.name}. Motivo: ${cleanReason}`,
      transferId,
      `${fromAccount.name} → ${toAccount.name}`,
      cleanReason
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        accounts: prev.accounts.map((acc) => {
          if (acc.id === fromAccount.id) {
            return { ...acc, currentBalanceInCents: acc.currentBalanceInCents - amount };
          }
          if (acc.id === toAccount.id) {
            return { ...acc, currentBalanceInCents: acc.currentBalanceInCents + amount };
          }
          return acc;
        }),
        accountTransfers: [newTransfer, ...(prev.accountTransfers || [])],
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true, transfer: newTransfer };
  };

  const updateAccountSplitConfig = (config: AccountSplitConfig) => {
    if (
      currentUser.role === 'vice_tesoureiro' ||
      (!can('treasury', 'CONFIGURE_ACCOUNT_SPLITS') && currentUser.role !== 'admin_tecnico')
    ) {
      return {
        success: false,
        error: 'Não possui permissão na Grelha de Permissões do Administrador para configurar a divisão percentual entre contas.',
      };
    }

    const liveState = stateRef.current;
    const activeAccounts = liveState.accounts.filter((a) => a.active);
    if (config.enabled && activeAccounts.length < 2) {
      return {
        success: false,
        error: 'São necessárias pelo menos 2 contas financeiras ativas para configurar a divisão percentual.',
      };
    }

    const generalAccountId =
      resolveGeneralAccountId(liveState.accounts, config) || activeAccounts[0]?.id;

    const sanitizedSplits = (config.splits || [])
      .filter((s) => activeAccounts.some((a) => a.id === s.accountId))
      .map((s) => ({
        accountId: s.accountId,
        percentage: Math.max(0, Math.min(100, Math.round(Number(s.percentage) * 100) / 100)),
      }));

    if (config.enabled) {
      const totalPct = sanitizedSplits.reduce((sum, s) => sum + s.percentage, 0);
      if (Math.abs(totalPct - 100) > 0.05) {
        return {
          success: false,
          error: `A soma das percentagens entre as contas deve totalizar exatamente 100% (atualmente: ${totalPct.toFixed(2).replace(/\.00$/, '')}%).`,
        };
      }
      if (!sanitizedSplits.some((s) => s.percentage > 0)) {
        return {
          success: false,
          error: 'Defina pelo menos uma conta com percentagem superior a 0%.',
        };
      }
    }

    const now = getNowISOString();
    const nextConfig: AccountSplitConfig = {
      enabled: Boolean(config.enabled),
      generalAccountId,
      splits: sanitizedSplits,
      updatedAt: now,
      updatedByUserId: currentUser.id,
      updatedByName: currentUser.name,
    };

    const generalAccountName =
      liveState.accounts.find((a) => a.id === generalAccountId)?.name || 'Conta Geral';
    const breakdownSummary = sanitizedSplits
      .filter((s) => s.percentage > 0)
      .map((s) => {
        const name = liveState.accounts.find((a) => a.id === s.accountId)?.name || s.accountId;
        return `${name}: ${s.percentage}%`;
      })
      .join(' · ');

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'treasury',
      'CONFIGURACAO_DIVISAO_CONTAS',
      nextConfig.enabled
        ? `Divisão automática ativada para entradas em ${generalAccountName} (${breakdownSummary}).`
        : `Divisão automática de entradas na Conta Geral (${generalAccountName}) desativada.`,
      generalAccountId || 'ACCOUNT_SPLIT_CONFIG',
      generalAccountName
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        settings: {
          ...prev.settings,
          accountSplitConfig: nextConfig,
        },
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true, config: nextConfig };
  };

  const updateDefaultInflowAccount = (accountId: string) => {
    if (
      currentUser.role === 'vice_tesoureiro' ||
      (!can('treasury', 'EDIT') &&
        !can('treasury', 'CONFIGURE_ACCOUNT_SPLITS') &&
        !can('treasury', 'CONFIGURE_QUOTAS') &&
        !can('treasury', 'CREATE_ACCOUNT') &&
        currentUser.role !== 'admin_tecnico')
    ) {
      return {
        success: false,
        error: 'Não possui permissão para definir a conta padrão onde os valores de entrada devem estar.',
      };
    }

    const liveState = stateRef.current;
    const targetAcc =
      liveState.accounts.find((a) => a.id === accountId && a.active) ||
      liveState.accounts.find((a) => a.id === accountId);
    if (!targetAcc) {
      return {
        success: false,
        error: 'Selecione uma conta financeira institucional válida e ativa.',
      };
    }

    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'treasury',
      'DEFINICAO_CONTA_PADRAO_ENTRADA',
      `Conta padrão de entradas definida para "${targetAcc.name}" por ${currentUser.name}.`,
      targetAcc.id,
      targetAcc.name
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        settings: {
          ...prev.settings,
          defaultInflowAccountId: targetAcc.id,
        },
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true, account: targetAcc };
  };

  const createFeeDefinition = (data: Omit<FeeDefinition, 'id'>) => {
    if (!can('treasury', 'CREATE_RUBRIC')) {
      return { success: false, error: 'Não possui permissão para criar novas rubricas financeiras.' };
    }
    const now = getNowISOString();
    const liveState = stateRef.current;
    const resolvedAccount =
      (data.accountId
        ? liveState.accounts.find((a) => a.id === data.accountId)
        : undefined) || resolveDefaultInflowAccount(liveState.accounts, liveState.settings);

    const newFee: FeeDefinition = {
      ...data,
      accountId: resolvedAccount?.id || undefined,
      accountName: resolvedAccount?.name || data.accountName || undefined,
      id: `FEE-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    };
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'treasury',
      'CRIACAO_RUBRICA',
      `Nova rubrica criada: ${data.title}${resolvedAccount ? ` (Conta de destino: ${resolvedAccount.name})` : ''}`,
      newFee.id,
      data.title
    );
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        fees: [...prev.fees, newFee],
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true, id: newFee.id };
  };

  const updateFeeDefinition = (id: string, data: Partial<FeeDefinition>) => {
    if (!can('treasury', 'CREATE_RUBRIC') && !can('treasury', 'EDIT') && !can('treasury', 'CONFIGURE_QUOTAS')) {
      return { success: false, error: 'Não possui permissão para atualizar rubricas financeiras.' };
    }
    const now = getNowISOString();
    const liveState = stateRef.current;
    const resolvedUpdates: Partial<FeeDefinition> = { ...data };
    if (data.accountId !== undefined) {
      if (!data.accountId) {
        resolvedUpdates.accountId = undefined;
        resolvedUpdates.accountName = undefined;
      } else {
        const matched = liveState.accounts.find((a) => a.id === data.accountId);
        resolvedUpdates.accountId = matched?.id || data.accountId;
        resolvedUpdates.accountName = matched?.name || data.accountName;
      }
    }

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'treasury',
      'ATUALIZACAO_RUBRICA',
      `Rubrica atualizada: ${data.title || id}${resolvedUpdates.accountName ? ` (Conta: ${resolvedUpdates.accountName})` : ''}`,
      id,
      data.title || ''
    );
    commitState(
      (prev) => {
        const activeQuotaId = resolveQuotaConfig(prev.settings, prev.fees).activeQuotaFeeId;
        const shouldSyncQuotaAmount =
          id === activeQuotaId && typeof resolvedUpdates.amountInCents === 'number' && resolvedUpdates.amountInCents >= 0;
        const shouldSyncQuotaAccount =
          id === activeQuotaId && data.accountId !== undefined;

        const updatedFees = prev.fees.map((f) => (f.id === id ? { ...f, ...resolvedUpdates } : f));
        const nextSettings =
          shouldSyncQuotaAmount || shouldSyncQuotaAccount
            ? {
                ...prev.settings,
                quotaConfig: {
                  ...resolveQuotaConfig(prev.settings, updatedFees),
                  ...(shouldSyncQuotaAmount
                    ? { amountInCents: Math.round(resolvedUpdates.amountInCents!) }
                    : {}),
                  ...(shouldSyncQuotaAccount
                    ? {
                        defaultAccountId: resolvedUpdates.accountId,
                        defaultAccountName: resolvedUpdates.accountName,
                      }
                    : {}),
                  updatedAt: now,
                  updatedByUserId: currentUser.id,
                  updatedByName: currentUser.name,
                },
              }
            : prev.settings;

        return {
          ...prev,
          updatedAt: now,
          fees: updatedFees,
          settings: nextSettings,
          auditLogs: [auditEntry, ...prev.auditLogs],
        };
      },
      { saveLocal: true, pushCloud: true }
    );
    return { success: true };
  };

  const deleteFeeDefinition = (id: string) => {
    if (!can('treasury', 'DELETE_RUBRIC')) {
      return { success: false, error: 'Não possui permissão para remover rubricas financeiras.' };
    }
    const live = stateRef.current;
    const targetFee = live.fees.find((f) => f.id === id);
    if (targetFee && isFixedQuotaRubric(targetFee, live.settings, live.fees)) {
      return {
        success: false,
        error: 'A Quota Regular é gerida exclusivamente na aba Quotas e não pode ser removida nas Rubricas Financeiras.',
      };
    }
    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'treasury',
      'REMOCAO_RUBRICA',
      `Rubrica removida: ${id}`,
      id,
      ''
    );
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        fees: prev.fees.filter((f) => f.id !== id),
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true };
  };

  const importBackupJson = (jsonData: string) => {
    if (!can('audit', 'ADMIN')) {
      return { success: false, error: 'Apenas o Administrador Técnico pode restaurar cópias de segurança.' };
    }

    try {
      const parsed = JSON.parse(jsonData);
      if (!parsed || !Array.isArray(parsed.members) || !Array.isArray(parsed.receipts) || !Array.isArray(parsed.users)) {
        return { success: false, error: 'Ficheiro de cópia de segurança inválido: estrutura incompleta.' };
      }

      const now = getNowISOString();
      const restoredUsers: UserAccount[] = parsed.users;
      const restoredMembersRaw: Member[] = verifyAndRepairMembersIntegrity(parsed.members).sanitizedMembers;
      const reconciled = reconcileUsersAndMembers(restoredUsers, restoredMembersRaw);
      const safeSettings = {
        ...(state.settings || {}),
        ...(parsed.settings || {}),
        permissionsMatrix: syncPermissionsMatrix(parsed.settings?.permissionsMatrix),
      };

      const resolvedCurrentUser =
        reconciled.users.find((u) => u.id === currentUser.id) ||
        reconciled.users.find((u) => u.role === 'admin_tecnico' && u.active) ||
        reconciled.users[0] ||
        currentUser;

      const normalizedState: ClubDatabaseState = {
        ...state,
        ...parsed,
        users: reconciled.users,
        members: reconciled.members,
        fees: Array.isArray(parsed.fees) ? parsed.fees : [],
        accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
        receipts: Array.isArray(parsed.receipts) ? parsed.receipts : [],
        expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
        monthlyClosings: Array.isArray(parsed.monthlyClosings) ? parsed.monthlyClosings : [],
        activities: Array.isArray(parsed.activities) ? parsed.activities : [],
        classes: Array.isArray(parsed.classes) ? parsed.classes : [],
        specialties: Array.isArray(parsed.specialties) ? parsed.specialties : [],
        trainingProgress: Array.isArray(parsed.trainingProgress) ? parsed.trainingProgress : [],
        documents: Array.isArray(parsed.documents) ? parsed.documents : [],
        circulars: Array.isArray(parsed.circulars) ? parsed.circulars : [],
        paymentProofs: Array.isArray(parsed.paymentProofs) ? parsed.paymentProofs : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        deletionRequests: Array.isArray(parsed.deletionRequests) ? parsed.deletionRequests : [],
        chaplaincyRequests: Array.isArray(parsed.chaplaincyRequests) ? parsed.chaplaincyRequests : [],
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
        messages: Array.isArray(parsed.messages) ? parsed.messages : [],
        associateDirectives: Array.isArray(parsed.associateDirectives) ? parsed.associateDirectives : [],
        teamEvaluations: Array.isArray(parsed.teamEvaluations) ? parsed.teamEvaluations : [],
        quotaWaivers: Array.isArray(parsed.quotaWaivers) ? parsed.quotaWaivers : [],
        quotaExemptions: Array.isArray(parsed.quotaExemptions) ? parsed.quotaExemptions : [],
        quotaAgreements: Array.isArray(parsed.quotaAgreements) ? parsed.quotaAgreements : [],
        temporaryLeaves: Array.isArray(parsed.temporaryLeaves) ? parsed.temporaryLeaves : [],
        musicItems: Array.isArray(parsed.musicItems) ? parsed.musicItems : [],
        enrollmentRequests: Array.isArray(parsed.enrollmentRequests) ? parsed.enrollmentRequests : [],
        reconfirmationRequests: Array.isArray(parsed.reconfirmationRequests) ? parsed.reconfirmationRequests : [],
        enrollmentCertificates: Array.isArray(parsed.enrollmentCertificates) ? parsed.enrollmentCertificates : [],
        requests: Array.isArray(parsed.requests) ? parsed.requests : [],
        viceSecretaryAuthorizations: Array.isArray(parsed.viceSecretaryAuthorizations) ? parsed.viceSecretaryAuthorizations : [],
        accountTransfers: Array.isArray(parsed.accountTransfers) ? parsed.accountTransfers : [],
        teamChatMessages: Array.isArray(parsed.teamChatMessages) ? parsed.teamChatMessages : [],
        teamTasks: Array.isArray(parsed.teamTasks) ? parsed.teamTasks : [],
        teamNotes: Array.isArray(parsed.teamNotes) ? parsed.teamNotes : [],
        teamAwards: Array.isArray(parsed.teamAwards) ? parsed.teamAwards : [],
        juniorTrainingGrants: Array.isArray(parsed.juniorTrainingGrants) ? parsed.juniorTrainingGrants : [],
        settings: safeSettings,
        currentUser: resolvedCurrentUser,
        updatedAt: now,
      };

      hasLoadedFromCloudRef.current = true;
      setState(normalizedState);
      saveStateToStorage(normalizedState);
      pushToFirestore(normalizedState, { allowEmptyWrite: true });
      logAction('audit', 'RESTAURACAO_BACKUP', 'Restauração integral de dados efetuada com sucesso');
      return { success: true };
    } catch {
      return { success: false, error: 'Erro ao interpretar JSON de restauro.' };
    }
  };

  const exportBackupJson = () => {
    logAction('audit', 'EXPORTACAO_BACKUP', 'Exportação de cópia de segurança do sistema');
    return JSON.stringify(state, null, 2);
  };


  // --- GABINETE EXCLUSIVO DO DIRETOR-ASSOCIADO: DIRETIVAS & AVALIAÇÕES DE EQUIPAS ---
  const createAssociateDirective = (data: {
    title: string;
    description: string;
    targetUnitName: string;
    assignedLeaderName?: string;
    priority: AssociateDirectivePriority;
    dueDate: string;
    checklistNotes?: string;
  }) => {
    if (!can('associate_director', 'CREATE')) {
      return { success: false, error: 'Sem permissão na grelha para emitir diretivas operacionais neste módulo.' };
    }
    if (!data.title.trim() || !data.description.trim()) {
      return { success: false, error: 'Preencha o título e a descrição da diretiva operacional.' };
    }

    const now = getNowISOString();
    const newDirective: AssociateDirective = {
      id: `DIR-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      title: data.title.trim(),
      description: data.description.trim(),
      targetUnitName: data.targetUnitName.trim() || 'Todas',
      assignedLeaderName: data.assignedLeaderName?.trim() || undefined,
      priority: data.priority,
      dueDate: data.dueDate,
      status: 'pendente',
      checklistNotes: data.checklistNotes?.trim() || undefined,
      createdByUserId: currentUser.id,
      createdByName: currentUser.name,
      createdAt: now,
      updatedAt: now,
    };

    const nextDirectives = [newDirective, ...(state.associateDirectives || [])];
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'associate_director',
      'EMISSAO_DIRETIVA_OPERACIONAL',
      `Diretiva emitida para ${newDirective.targetUnitName}: ${newDirective.title} (Prazo: ${formatDateAO(newDirective.dueDate)})`,
      newDirective.id,
      newDirective.title
    );

    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      associateDirectives: nextDirectives,
      auditLogs: [auditEntry, ...state.auditLogs],
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);

    return { success: true, directive: newDirective };
  };

  const updateAssociateDirectiveStatus = (
    id: string,
    status: AssociateDirectiveStatus,
    checklistNotes?: string
  ) => {
    const needsApprove = status === 'validado';
    if (needsApprove ? !can('associate_director', 'APPROVE') && !can('associate_director', 'EDIT') : !can('associate_director', 'EDIT')) {
      return { success: false, error: 'Sem permissão na grelha para atualizar ou validar esta diretiva.' };
    }

    const existing = (state.associateDirectives || []).find((d) => d.id === id);
    if (!existing) {
      return { success: false, error: 'Diretiva operacional não encontrada.' };
    }

    const now = getNowISOString();
    const updatedList = (state.associateDirectives || []).map((d) => {
      if (d.id !== id) return d;
      return {
        ...d,
        status,
        checklistNotes: checklistNotes !== undefined ? checklistNotes : d.checklistNotes,
        updatedAt: now,
        ...(status === 'validado'
          ? { validatedByName: currentUser.name, validatedAt: now }
          : {}),
      };
    });

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'associate_director',
      'ATUALIZACAO_DIRETIVA',
      `Estado da diretiva "${existing.title}" atualizado para ${status}`,
      id,
      existing.title
    );

    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      associateDirectives: updatedList,
      auditLogs: [auditEntry, ...state.auditLogs],
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);

    return { success: true };
  };

  // Módulo de Música e Louvor
  const createMusicItem = async (
    data: Omit<MusicItem, 'id' | 'createdAt'>
  ): Promise<{ success: boolean; item?: MusicItem; error?: string; warning?: string }> => {
    if (!can('music', 'CREATE')) {
      return { success: false, error: 'Sem permissão na grelha para adicionar hinos ao repertório.' };
    }
    const cleanTitle = (data.title || '').trim();
    if (!cleanTitle) {
      return { success: false, error: 'O título do hino/cântico é obrigatório.' };
    }

    let baseState = stateRef.current;
    if (
      db &&
      (db as any).app &&
      (!hasLoadedFromCloudRef.current || !Array.isArray(baseState.musicItems))
    ) {
      try {
        let snap: any = null;
        try {
          snap = await getDocFromServer(doc(db, 'club_data', 'main_state'));
        } catch {
          snap = await getDoc(doc(db, 'club_data', 'main_state')).catch(() => null);
        }
        if (snap && snap.exists()) {
          const cloudData = snap.data() as ClubDatabaseState;
          if (cloudData) {
            baseState = normalizeCloudState(cloudData, stateRef.current);
            hasLoadedFromCloudRef.current = true;
            cloudConfirmedEmptyRef.current = false;
          }
        } else if (snap && !snap.exists()) {
          hasLoadedFromCloudRef.current = true;
          cloudConfirmedEmptyRef.current = true;
        }
      } catch {
        // Continua com stateRef.current
      }
    }

    const now = getNowISOString();
    const newItem: MusicItem = {
      id: `MUS-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      title: cleanTitle,
      category: data.category || 'louvor_jovem',
      createdAt: now,
      ...(data.composer?.trim() ? { composer: data.composer.trim() } : {}),
      ...(data.keySignature?.trim() ? { keySignature: data.keySignature.trim() } : {}),
      ...(data.lyrics?.trim() ? { lyrics: data.lyrics.trim() } : {}),
      ...(data.chordChartUrl?.trim() ? { chordChartUrl: data.chordChartUrl.trim() } : {}),
      ...(data.audioUrl?.trim() ? { audioUrl: data.audioUrl.trim() } : {}),
    };

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'music',
      'CRIAR_HINO',
      `Registo de hino: ${newItem.title}`,
      newItem.id,
      newItem.title
    );

    const nextState: ClubDatabaseState = {
      ...baseState,
      updatedAt: now,
      musicItems: [newItem, ...(baseState.musicItems || [])],
      auditLogs: [auditEntry, ...(baseState.auditLogs || [])],
    };

    lastCloudStateRef.current = nextState;
    commitState(nextState, { saveLocal: true, pushCloud: false });

    const pushRes = await pushToFirestore(nextState, {
      allowEmptyWrite: cloudConfirmedEmptyRef.current,
    });

    if (!pushRes.success) {
      if (pushRes.queuedOffline) {
        return {
          success: true,
          item: newItem,
          warning: pushRes.error || 'Hino adicionado localmente e colocado em fila para envio ao Firestore.',
        };
      }
      lastCloudStateRef.current = baseState;
      commitState(baseState, { saveLocal: true, pushCloud: false });
      return {
        success: false,
        error: pushRes.error || 'Não foi possível gravar o hino no banco de dados Firestore.',
      };
    }

    return { success: true, item: newItem };
  };

  const updateMusicItem = async (
    id: string,
    data: Partial<MusicItem>
  ): Promise<{ success: boolean; item?: MusicItem; error?: string; warning?: string }> => {
    if (!can('music', 'EDIT')) {
      return { success: false, error: 'Sem permissão na grelha para editar este hino.' };
    }
    const baseState = stateRef.current;
    const list = baseState.musicItems || [];
    const existing = list.find((m) => m.id === id);
    if (!existing) return { success: false, error: 'Hino não encontrado no repertório.' };

    const now = getNowISOString();
    const nextTitle = data.title !== undefined ? data.title.trim() : existing.title;
    if (!nextTitle) {
      return { success: false, error: 'O título do hino/cântico é obrigatório.' };
    }

    const resolveOptionalField = (fieldKey: 'composer' | 'keySignature' | 'lyrics' | 'chordChartUrl' | 'audioUrl') => {
      if (Object.prototype.hasOwnProperty.call(data, fieldKey)) {
        const val = data[fieldKey];
        return typeof val === 'string' && val.trim() ? val.trim() : undefined;
      }
      return existing[fieldKey];
    };

    const composer = resolveOptionalField('composer');
    const keySignature = resolveOptionalField('keySignature');
    const lyrics = resolveOptionalField('lyrics');
    const chordChartUrl = resolveOptionalField('chordChartUrl');
    const audioUrl = resolveOptionalField('audioUrl');

    const updatedItem: MusicItem = {
      id: existing.id,
      title: nextTitle,
      category: data.category || existing.category,
      createdAt: existing.createdAt,
      ...(composer ? { composer } : {}),
      ...(keySignature ? { keySignature } : {}),
      ...(lyrics ? { lyrics } : {}),
      ...(chordChartUrl ? { chordChartUrl } : {}),
      ...(audioUrl ? { audioUrl } : {}),
    };

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'music',
      'EDITAR_HINO',
      `Atualização de hino: ${nextTitle}`,
      id,
      nextTitle
    );

    const nextState: ClubDatabaseState = {
      ...baseState,
      updatedAt: now,
      musicItems: list.map((m) => (m.id === id ? updatedItem : m)),
      auditLogs: [auditEntry, ...(baseState.auditLogs || [])],
    };

    lastCloudStateRef.current = nextState;
    commitState(nextState, { saveLocal: true, pushCloud: false });

    const pushRes = await pushToFirestore(nextState, {
      allowEmptyWrite: cloudConfirmedEmptyRef.current,
    });

    if (!pushRes.success) {
      if (pushRes.queuedOffline) {
        return {
          success: true,
          item: updatedItem,
          warning: pushRes.error || 'Alteração mantida localmente e em fila para envio ao Firestore.',
        };
      }
      lastCloudStateRef.current = baseState;
      commitState(baseState, { saveLocal: true, pushCloud: false });
      return {
        success: false,
        error: pushRes.error || 'Não foi possível gravar a atualização no Firestore.',
      };
    }

    return { success: true, item: updatedItem };
  };

  const deleteMusicItem = async (
    id: string
  ): Promise<{ success: boolean; error?: string; warning?: string }> => {
    if (!can('music', 'EDIT') && !can('music', 'CREATE')) {
      return { success: false, error: 'Sem permissão na grelha para remover hinos.' };
    }
    const baseState = stateRef.current;
    const existing = (baseState.musicItems || []).find((m) => m.id === id);
    if (!existing) return { success: false, error: 'Hino não encontrado no repertório.' };

    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'music',
      'REMOVER_HINO',
      `Remoção de hino do repertório: ${existing.title}`,
      id,
      existing.title
    );

    const nextState: ClubDatabaseState = {
      ...baseState,
      updatedAt: now,
      musicItems: (baseState.musicItems || []).filter((m) => m.id !== id),
      auditLogs: [auditEntry, ...(baseState.auditLogs || [])],
    };

    lastCloudStateRef.current = nextState;
    commitState(nextState, { saveLocal: true, pushCloud: false });

    const pushRes = await pushToFirestore(nextState, {
      allowEmptyWrite: cloudConfirmedEmptyRef.current,
    });

    if (!pushRes.success) {
      if (pushRes.queuedOffline) {
        return {
          success: true,
          warning: pushRes.error || 'Remoção registada localmente e em fila para envio ao Firestore.',
        };
      }
      lastCloudStateRef.current = baseState;
      commitState(baseState, { saveLocal: true, pushCloud: false });
      return {
        success: false,
        error: pushRes.error || 'Não foi possível remover o hino no Firestore.',
      };
    }

    return { success: true };
  };

  const deleteAssociateDirective = (id: string) => {
    if (!can('associate_director', 'EDIT')) {
      return { success: false, error: 'Sem permissão na grelha para eliminar diretivas.' };
    }
    const existing = (state.associateDirectives || []).find((d) => d.id === id);
    if (!existing) {
      return { success: false, error: 'Diretiva não encontrada.' };
    }

    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'associate_director',
      'REMOCAO_DIRETIVA',
      `Diretiva operacional removida: ${existing.title}`,
      id,
      existing.title
    );

    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      associateDirectives: (state.associateDirectives || []).filter((d) => d.id !== id),
      auditLogs: [auditEntry, ...state.auditLogs],
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);

    return { success: true };
  };

  const saveTeamEvaluation = (data: {
    unitId: string;
    unitName: string;
    periodLabel: string;
    disciplineScore: number;
    teamworkScore: number;
    punctualityScore: number;
    trainingCommitmentScore: number;
    observations?: string;
  }) => {
    if (!can('associate_director', 'CREATE') && !can('associate_director', 'EDIT')) {
      return { success: false, error: 'Sem permissão na grelha para registar avaliações de equipas.' };
    }
    const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
    const discipline = clamp(data.disciplineScore);
    const teamwork = clamp(data.teamworkScore);
    const punctuality = clamp(data.punctualityScore);
    const training = clamp(data.trainingCommitmentScore);
    const overallScore = Math.round((discipline + teamwork + punctuality + training) / 4);
    const now = getNowISOString();

    const newEval: TeamEvaluation = {
      id: `EVAL-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      unitId: data.unitId,
      unitName: data.unitName,
      periodLabel: data.periodLabel.trim() || `${state.settings.currentYear}`,
      disciplineScore: discipline,
      teamworkScore: teamwork,
      punctualityScore: punctuality,
      trainingCommitmentScore: training,
      overallScore,
      observations: data.observations?.trim() || undefined,
      evaluatedByUserId: currentUser.id,
      evaluatedByName: currentUser.name,
      evaluatedAt: now,
    };

    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'associate_director',
      'AVALIACAO_EQUIPA',
      `Equipa ${data.unitName} avaliada (${newEval.periodLabel}): Pontuação Global ${overallScore}%`,
      newEval.id,
      data.unitName
    );

    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      teamEvaluations: [newEval, ...(state.teamEvaluations || [])],
      auditLogs: [auditEntry, ...state.auditLogs],
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);

    return { success: true, evaluation: newEval };
  };

  const deleteTeamEvaluation = (id: string) => {
    if (!can('associate_director', 'EDIT')) {
      return { success: false, error: 'Sem permissão na grelha para remover avaliações.' };
    }
    const existing = (state.teamEvaluations || []).find((e) => e.id === id);
    if (!existing) {
      return { success: false, error: 'Avaliação não encontrada.' };
    }

    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'associate_director',
      'REMOCAO_AVALIACAO_EQUIPA',
      `Avaliação removida da equipa ${existing.unitName} (${existing.periodLabel})`,
      id,
      existing.unitName
    );

    const nextState: ClubDatabaseState = {
      ...state,
      updatedAt: now,
      teamEvaluations: (state.teamEvaluations || []).filter((e) => e.id !== id),
      auditLogs: [auditEntry, ...state.auditLogs],
    };

    setState(nextState);
    saveStateToStorage(nextState);
    pushToFirestore(nextState);

    return { success: true };
  };

  // --- MÓDULO MINHA EQUIPA & CHAT INTERNO ---
  const sendTeamChatMessage = (data: {
    unitId: string;
    content: string;
  }): { success: boolean; message?: TeamChatMessage; error?: string } => {
    if (!can('my_team', 'VIEW') || !can('my_team', 'CREATE')) {
      return { success: false, error: 'Sem permissão na grelha para enviar mensagens no chat da equipa.' };
    }

    const cleanContent = (data.content || '').trim();
    if (!cleanContent) {
      return { success: false, error: 'Escreva uma mensagem antes de enviar.' };
    }
    if (cleanContent.length > 1000) {
      return { success: false, error: 'A mensagem não pode exceder 1000 caracteres.' };
    }

    const live = stateRef.current;
    const unit = (live.settings.units || []).find((u) => u.id === data.unitId && u.active !== false);
    if (!unit) {
      return { success: false, error: 'Equipa não encontrada ou inativa.' };
    }

    const linkedMember = getStrictLinkedMember(currentUser, live.members);
    if (!canPostInTeamChat(unit, linkedMember, currentUser)) {
      return {
        success: false,
        error: 'Apenas os membros desta equipa ou o respetivo Líder atribuído podem interagir neste chat.',
      };
    }

    const now = getNowISOString();
    const newMsg: TeamChatMessage = {
      id: `TCHAT-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      unitId: unit.id,
      unitName: unit.name,
      senderUserId: currentUser.id,
      senderMemberId: linkedMember?.id,
      senderName: linkedMember?.fullName || currentUser.name,
      senderRole: currentUser.role,
      isTeamLeader: isAssignedTeamLeader(unit, currentUser),
      content: cleanContent,
      createdAt: now,
    };

    commitState(
      (prev) => {
        const existing = prev.teamChatMessages || [];
        if (existing.some((m) => m.id === newMsg.id)) return prev;
        return {
          ...prev,
          updatedAt: now,
          teamChatMessages: [...existing, newMsg],
        };
      },
      { saveLocal: true, pushCloud: true }
    );

    return { success: true, message: newMsg };
  };

  const deleteTeamChatMessage = (messageId: string): { success: boolean; error?: string } => {
    const live = stateRef.current;
    const targetMsg = (live.teamChatMessages || []).find((m) => m.id === messageId);
    if (!targetMsg) {
      return { success: false, error: 'Mensagem não encontrada no chat da equipa.' };
    }

    const unit = (live.settings.units || []).find((u) => u.id === targetMsg.unitId);
    if (!canDeleteTeamChatMessage(unit, currentUser)) {
      return {
        success: false,
        error: 'Apenas a Direção (Diretor, Secretário, Diretor-associado) ou o Líder desta equipa pode excluir mensagens para todos.',
      };
    }

    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'my_team',
      'EXCLUSAO_MSG_CHAT_EQUIPA',
      `Mensagem de ${targetMsg.senderName} excluída para todos no chat da equipa ${targetMsg.unitName}.`,
      targetMsg.id,
      targetMsg.unitName
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        teamChatMessages: (prev.teamChatMessages || []).filter((m) => m.id !== messageId),
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    return { success: true };
  };

  const createTeamTask = (data: {
    unitId: string;
    title: string;
    description?: string;
    assignedMemberName?: string;
    dueDate: string;
  }): { success: boolean; task?: TeamTask; error?: string } => {
    const live = stateRef.current;
    const unit = (live.settings.units || []).find((u) => u.id === data.unitId && u.active !== false);
    if (!unit) return { success: false, error: 'Equipa não encontrada.' };
    if (!isDirectionChatMonitor(currentUser.role) && !isAssignedTeamLeader(unit, currentUser)) {
      return { success: false, error: 'Apenas a Direção ou o Líder da Equipa podem criar tarefas.' };
    }
    const cleanTitle = (data.title || '').trim();
    if (!cleanTitle) return { success: false, error: 'O título da tarefa é obrigatório.' };

    const now = getNowISOString();
    const newTask: TeamTask = {
      id: `TTASK-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      unitId: unit.id,
      title: cleanTitle,
      description: data.description?.trim() || undefined,
      assignedMemberName: data.assignedMemberName?.trim() || undefined,
      dueDate: data.dueDate || getTodayISODate(),
      status: 'pendente',
      createdByName: currentUser.name,
      createdAt: now,
    };

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        teamTasks: [newTask, ...(prev.teamTasks || [])],
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true, task: newTask };
  };

  const updateTeamTaskStatus = (taskId: string, status: 'pendente' | 'concluido'): { success: boolean; error?: string } => {
    const live = stateRef.current;
    const task = (live.teamTasks || []).find((t) => t.id === taskId);
    if (!task) return { success: false, error: 'Tarefa não encontrada.' };
    const unit = (live.settings.units || []).find((u) => u.id === task.unitId);
    if (!isDirectionChatMonitor(currentUser.role) && !(unit ? isAssignedTeamLeader(unit, currentUser) : false)) {
      return { success: false, error: 'Sem permissão para atualizar esta tarefa.' };
    }

    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        teamTasks: (prev.teamTasks || []).map((t) => (t.id === taskId ? { ...t, status } : t)),
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true };
  };

  const deleteTeamTask = (taskId: string): { success: boolean; error?: string } => {
    const live = stateRef.current;
    const task = (live.teamTasks || []).find((t) => t.id === taskId);
    if (!task) return { success: false, error: 'Tarefa não encontrada.' };
    const unit = (live.settings.units || []).find((u) => u.id === task.unitId);
    if (!isDirectionChatMonitor(currentUser.role) && !(unit ? isAssignedTeamLeader(unit, currentUser) : false)) {
      return { success: false, error: 'Sem permissão para remover esta tarefa.' };
    }

    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        teamTasks: (prev.teamTasks || []).filter((t) => t.id !== taskId),
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true };
  };

  const createTeamNote = (data: {
    unitId: string;
    title: string;
    content: string;
  }): { success: boolean; note?: TeamNote; error?: string } => {
    const live = stateRef.current;
    const unit = (live.settings.units || []).find((u) => u.id === data.unitId && u.active !== false);
    if (!unit) return { success: false, error: 'Equipa não encontrada.' };
    if (!isDirectionChatMonitor(currentUser.role) && !(unit ? isAssignedTeamLeader(unit, currentUser) : false)) {
      return { success: false, error: 'Apenas a Direção ou o Líder da Equipa podem criar notas de campo.' };
    }
    const cleanTitle = (data.title || '').trim();
    const cleanContent = (data.content || '').trim();
    if (!cleanTitle || !cleanContent) return { success: false, error: 'Preencha o título e o conteúdo da nota.' };

    const now = getNowISOString();
    const newNote: TeamNote = {
      id: `TNOTE-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      unitId: unit.id,
      title: cleanTitle,
      content: cleanContent,
      authorName: currentUser.name,
      createdAt: now,
    };

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        teamNotes: [newNote, ...(prev.teamNotes || [])],
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true, note: newNote };
  };

  const deleteTeamNote = (noteId: string): { success: boolean; error?: string } => {
    const live = stateRef.current;
    const note = (live.teamNotes || []).find((n) => n.id === noteId);
    if (!note) return { success: false, error: 'Nota não encontrada.' };
    const unit = (live.settings.units || []).find((u) => u.id === note.unitId);
    if (!isDirectionChatMonitor(currentUser.role) && !(unit ? isAssignedTeamLeader(unit, currentUser) : false)) {
      return { success: false, error: 'Sem permissão para remover esta nota.' };
    }

    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        teamNotes: (prev.teamNotes || []).filter((n) => n.id !== noteId),
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true };
  };

  const createTeamAward = (data: {
    unitId: string;
    title: string;
    date: string;
    description?: string;
  }): { success: boolean; award?: TeamAward; error?: string } => {
    const live = stateRef.current;
    const unit = (live.settings.units || []).find((u) => u.id === data.unitId && u.active !== false);
    if (!unit) return { success: false, error: 'Equipa não encontrada.' };
    if (!isDirectionChatMonitor(currentUser.role) && !(unit ? isAssignedTeamLeader(unit, currentUser) : false)) {
      return { success: false, error: 'Apenas a Direção ou o Líder da Equipa podem registar conquistas.' };
    }
    const cleanTitle = (data.title || '').trim();
    if (!cleanTitle) return { success: false, error: 'O título da conquista é obrigatório.' };

    const now = getNowISOString();
    const newAward: TeamAward = {
      id: `TAWD-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      unitId: unit.id,
      title: cleanTitle,
      date: data.date || getTodayISODate(),
      description: data.description?.trim() || undefined,
    };

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        teamAwards: [newAward, ...(prev.teamAwards || [])],
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true, award: newAward };
  };

  const deleteTeamAward = (awardId: string): { success: boolean; error?: string } => {
    const live = stateRef.current;
    const award = (live.teamAwards || []).find((a) => a.id === awardId);
    if (!award) return { success: false, error: 'Conquista não encontrada.' };
    const unit = (live.settings.units || []).find((u) => u.id === award.unitId);
    if (!isDirectionChatMonitor(currentUser.role) && !(unit ? isAssignedTeamLeader(unit, currentUser) : false)) {
      return { success: false, error: 'Sem permissão para remover esta conquista.' };
    }

    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        teamAwards: (prev.teamAwards || []).filter((a) => a.id !== awardId),
      }),
      { saveLocal: true, pushCloud: true }
    );
    return { success: true };
  };

  // --- GESTÃO DE VICE-SECRETÁRIO E VICE-TESOUREIRO ---
  const decideViceSecretaryAuthorization = (
    authId: string,
    authorize: boolean,
    reason?: string
  ): { success: boolean; error?: string } => {
    if (!canUserAuthorizeViceSecretaryOp(currentUser.role)) {
      return {
        success: false,
        error: 'Apenas o Secretário tem autoridade para autorizar ou rejeitar operações do Vice-Secretário.',
      };
    }

    const curState = stateRef.current;
    const authReq = (curState.viceSecretaryAuthorizations || []).find((a) => a.id === authId);
    if (!authReq) {
      return { success: false, error: 'Solicitação de autorização não encontrada.' };
    }
    if (authReq.status !== 'pendente') {
      return { success: false, error: 'Esta solicitação já foi decidida anteriormente.' };
    }

    const now = getNowISOString();
    const cleanReason = (reason || '').trim();

    if (!authorize) {
      const rejectNote = cleanReason || 'Operação não autorizada pelo Secretário.';
      const auditEntry = createAuditLog(
        currentUser.id,
        currentUser.name,
        currentUser.role,
        'members',
        'REJEICAO_ATO_VICE_SECRETARIO',
        `Operação "${authReq.title}" submetida por ${authReq.requestedByName} rejeitada pelo Secretário: ${rejectNote}`,
        authReq.id,
        authReq.title,
        rejectNote
      );

      commitState(
        (prev) => ({
          ...prev,
          updatedAt: now,
          viceSecretaryAuthorizations: (prev.viceSecretaryAuthorizations || []).map((item) =>
            item.id === authId
              ? {
                  ...item,
                  status: 'rejeitado' as const,
                  decidedByUserId: currentUser.id,
                  decidedByName: currentUser.name,
                  decidedAt: now,
                  decisionReason: rejectNote,
                }
              : item
          ),
          requests:
            authReq.operationType === 'analise_pedido_atualizacao' && authReq.payload.requestId
              ? (prev.requests || []).map((reqItem) =>
                  reqItem.id === authReq.payload.requestId
                    ? {
                        ...reqItem,
                        status: 'pendente' as const,
                        history: [
                          ...(reqItem.history || []),
                          {
                            status: 'pendente' as const,
                            updatedBy: currentUser.name,
                            updatedAt: now,
                            note: `Parecer do Vice-Secretário não autorizado pelo Secretário (${rejectNote}). Pedido devolvido para reavaliação.`,
                          },
                        ],
                        updatedAt: now,
                      }
                    : reqItem
                )
              : prev.requests,
          auditLogs: [auditEntry, ...prev.auditLogs],
        }),
        { saveLocal: true, pushCloud: true }
      );

      addNotification({
        title: 'Operação Não Autorizada pelo Secretário',
        message: `A sua operação "${authReq.title}" foi rejeitada por ${currentUser.name}: ${rejectNote}`,
        category: 'member',
        targetModule: 'members',
        recipientUserId: authReq.requestedByUserId,
        recipientRoles: ['vice_secretario'],
        priority: 'alta',
      });

      return { success: true };
    }

    let updatedMembers = curState.members;
    let updatedUsers = curState.users;
    let updatedActivities = curState.activities;
    let updatedExpenses = curState.expenses;
    let updatedRequests = curState.requests || [];
    let memberToNotifyForRequest: {
      memberId: string;
      subject: string;
      reqId: string;
      status: MemberPortalRequest['status'];
      notes?: string;
    } | null = null;

    if (authReq.operationType === 'registo_membro' && authReq.payload.memberData) {
      const mData = authReq.payload.memberData as Omit<Member, 'id' | 'createdAt' | 'updatedAt'> & {
        manualNumber?: string;
      };
      const manualNum =
        (mData.manualNumber || '').trim() ||
        generateManualNumber(mData.identityCardNumber, mData.birthDate);
      if (!isMemberNumberUnique(manualNum, updatedMembers)) {
        return { success: false, error: `O número de matrícula "${manualNum}" já existe no cadastro.` };
      }
      const dup = findPotentialDuplicateMember(
        mData.identityCardNumber,
        mData.fullName,
        mData.birthDate,
        updatedMembers,
        mData.email,
        mData.phone
      );
      if (dup) {
        return {
          success: false,
          error: `Detetado duplicado no momento da autorização: "${dup.fullName}" já possui o B.I. ${dup.identityCardNumber}.`,
        };
      }
      const newId = generateNextMemberId(updatedMembers);
      const activeEnrollmentConfig = curState.settings.enrollmentConfig;
      const activePeriodId =
        activeEnrollmentConfig?.isOpen && activeEnrollmentConfig.periodId
          ? activeEnrollmentConfig.periodId
          : undefined;

      const rawNewMember: Member = {
        ...mData,
        manualNumber: manualNum,
        id: newId,
        enrolledPeriodId: mData.enrolledPeriodId || activePeriodId,
        createdAt: now,
        updatedAt: now,
      };
      const { sanitized: newMember } = sanitizeMemberIntegrity(rawNewMember);
      if (isDirectionMember(newMember, updatedUsers)) {
        newMember.unitOrTeam = undefined;
      }
      updatedMembers = [newMember, ...updatedMembers];
      updatedUsers = syncMemberChangesToUsers(newMember, updatedUsers);
    } else if (authReq.operationType === 'edicao_membro' && authReq.payload.memberId && authReq.payload.updates) {
      const targetId = String(authReq.payload.memberId);
      const updates = authReq.payload.updates as Partial<Member>;
      const targetMember = updatedMembers.find((m) => m.id === targetId);
      if (!targetMember) {
        return { success: false, error: 'O membro alvo desta edição já não existe na base de dados.' };
      }
      if (updates.manualNumber && !isMemberNumberUnique(updates.manualNumber, updatedMembers, targetId)) {
        return { success: false, error: `O número manual "${updates.manualNumber}" já se encontra atribuído.` };
      }
      let savedUpdatedMember: Member | undefined;
      updatedMembers = updatedMembers.map((m) => {
        if (m.id !== targetId) return m;
        const merged = { ...m, ...updates, updatedAt: now };
        const { sanitized } = sanitizeMemberIntegrity(merged);
        if (isDirectionMember(sanitized, updatedUsers)) {
          sanitized.unitOrTeam = undefined;
        }
        savedUpdatedMember = sanitized;
        return sanitized;
      });
      if (savedUpdatedMember) {
        updatedUsers = syncMemberChangesToUsers(savedUpdatedMember, updatedUsers, targetMember);
        if (savedUpdatedMember.status === 'arquivado') {
          updatedUsers = deactivateLinkedAccountsForMember(updatedUsers, savedUpdatedMember).updatedUsers;
        } else if (targetMember.status === 'arquivado' && savedUpdatedMember.status === 'ativo') {
          updatedUsers = reactivateLinkedAccountsForMember(updatedUsers, savedUpdatedMember).updatedUsers;
        }
      }
    } else if (
      authReq.operationType === 'situacao_documental_membro' &&
      authReq.payload.memberId &&
      authReq.payload.documentationStatus
    ) {
      const targetId = String(authReq.payload.memberId);
      const docStatus = authReq.payload.documentationStatus as MemberDocumentationStatus;
      const note = authReq.payload.missingDocumentsNote as string | undefined;
      updatedMembers = updatedMembers.map((m) =>
        m.id === targetId
          ? {
              ...m,
              documentationStatus: docStatus,
              missingDocumentsNote: docStatus === 'falta_documento' ? note : undefined,
              documentationUpdatedAt: now,
              documentationUpdatedByName: authReq.requestedByName,
              documentationUpdatedByRole: authReq.requestedByRole,
              updatedAt: now,
            }
          : m
      );
    } else if (authReq.operationType === 'marcacao_atividade' && authReq.payload.activityData) {
      const actData = authReq.payload.activityData as unknown as Omit<
        ClubActivity,
        'id' | 'createdAt' | 'tasks' | 'attendees'
      >;
      const actType = normalizeActivityType(actData.type);
      if (actType === 'reuniao_comissao') {
        return {
          success: false,
          error: 'O Vice-Secretário não pode marcar Reuniões da Comissão.',
        };
      }
      const currentYr = curState.settings?.currentYear || getAngolaCurrentYear();
      let seq = updatedActivities.length + 1;
      let newId = `ACT-${currentYr}-${seq.toString().padStart(3, '0')}`;
      while (updatedActivities.some((a) => a.id === newId)) {
        seq++;
        newId = `ACT-${currentYr}-${seq.toString().padStart(3, '0')}`;
      }
      let generatedExpense: ExpenseRequest | null = null;
      let expenseId: string | undefined = undefined;
      if (actData.costEstimatedInCents && actData.costEstimatedInCents > 0) {
        let expSeq = updatedExpenses.length + 1;
        expenseId = `EXP-${currentYr}-${expSeq.toString().padStart(3, '0')}`;
        while (updatedExpenses.some((e) => e.id === expenseId)) {
          expSeq++;
          expenseId = `EXP-${currentYr}-${expSeq.toString().padStart(3, '0')}`;
        }
        generatedExpense = {
          id: expenseId,
          activityId: newId,
          title: `Custo de Atividade: ${actData.title}`,
          description: `Orçamento e custo operacional solicitado para a atividade "${actData.title}" (${actData.department || 'Geral'}) em ${actData.location}.`,
          category: 'Atividades e Eventos',
          amountInCents: actData.costEstimatedInCents,
          requestedByUserId: authReq.requestedByUserId,
          requestedByName: authReq.requestedByName,
          status: 'solicitado',
          createdAt: now,
        };
      }
      const allowPortal = Boolean(actData.visibleInMemberPortal);
      const newActivity: ClubActivity = {
        ...actData,
        type: actType,
        stage: normalizeActivityStage(actData.stage),
        department: actData.department || 'Instrução Geral',
        id: newId,
        visibleInMemberPortal: allowPortal,
        memberPortalPublishedByName: allowPortal ? currentUser.name : undefined,
        memberPortalPublishedAt: allowPortal ? now : undefined,
        rsvps: [],
        tasks: [],
        attendees: [],
        expenseRequestId: expenseId,
        costEstimatedInCents: actData.costEstimatedInCents || 0,
        costApprovedInCents: 0,
        costPaidInCents: 0,
        createdAt: now,
      };
      updatedActivities = [newActivity, ...updatedActivities];
      if (generatedExpense) {
        updatedExpenses = [generatedExpense, ...updatedExpenses];
      }
    } else if (
      authReq.operationType === 'edicao_atividade' &&
      authReq.payload.activityId &&
      authReq.payload.activityData
    ) {
      const targetActId = String(authReq.payload.activityId);
      const actUpdates = authReq.payload.activityData as Partial<ClubActivity>;
      const existingAct = updatedActivities.find((a) => a.id === targetActId);
      if (!existingAct) {
        return { success: false, error: 'A atividade alvo desta alteração já não existe.' };
      }
      const nextActType = normalizeActivityType(actUpdates.type !== undefined ? actUpdates.type : existingAct.type);
      if (nextActType === 'reuniao_comissao') {
        return { success: false, error: 'Reuniões da Comissão não podem ser alteradas pelo Vice-Secretário.' };
      }
      const nextHasCost = actUpdates.hasCost !== undefined ? Boolean(actUpdates.hasCost) : Boolean(existingAct.hasCost);
      const nextEstimatedCost =
        nextHasCost && actUpdates.costEstimatedInCents !== undefined
          ? Math.max(0, actUpdates.costEstimatedInCents)
          : nextHasCost
          ? existingAct.costEstimatedInCents
          : 0;

      const updatedAct: ClubActivity = {
        ...existingAct,
        ...actUpdates,
        type: nextActType,
        stage: normalizeActivityStage(actUpdates.stage !== undefined ? actUpdates.stage : existingAct.stage),
        hasCost: nextHasCost && nextEstimatedCost > 0,
        costEstimatedInCents: nextEstimatedCost,
      };
      updatedActivities = updatedActivities.map((a) => (a.id === targetActId ? updatedAct : a));
    } else if (authReq.operationType === 'analise_pedido_atualizacao' && authReq.payload.requestId) {
      const reqId = String(authReq.payload.requestId);
      const targetReq = updatedRequests.find((r) => r.id === reqId);
      if (!targetReq) {
        return { success: false, error: 'O pedido de atualização alvo já não existe.' };
      }
      const finalStatus = (authReq.payload.status as MemberPortalRequest['status']) || 'aprovado';
      const finalNotes = String(authReq.payload.responseNotes || '').trim();
      const applyChanges =
        Boolean(authReq.payload.applyChanges) &&
        (finalStatus === 'aprovado' || finalStatus === 'concluido') &&
        hasApplicablePortalRequestChanges(targetReq);
      const regularizeDocs =
        Boolean(authReq.payload.markDocumentationRegularized) &&
        (finalStatus === 'aprovado' || finalStatus === 'concluido');

      let appliedSummary: string[] = [];
      if (applyChanges || regularizeDocs) {
        const previousMember = updatedMembers.find((m) => m.id === targetReq.memberId);
        updatedMembers = updatedMembers.map((m) => {
          if (m.id !== targetReq.memberId) return m;
          const res = applyPortalRequestToMember({
            member: m,
            request: targetReq,
            applyChanges,
            markDocumentationRegularized: regularizeDocs,
            reviewer: {
              id: authReq.requestedByUserId,
              name: `${authReq.requestedByName} (Autorizado por ${currentUser.name})`,
              role: currentUser.role,
            },
            nowISO: now,
          });
          appliedSummary = res.appliedChanges;
          return res.updatedMember;
        });
        const updatedMember = updatedMembers.find((m) => m.id === targetReq.memberId);
        if (updatedMember) {
          updatedUsers = syncMemberChangesToUsers(updatedMember, updatedUsers, previousMember);
        }
      }

      updatedRequests = updatedRequests.map((item) =>
        item.id === reqId
          ? {
              ...item,
              status: finalStatus,
              assignedUserId: authReq.requestedByUserId,
              assignedUserName: authReq.requestedByName,
              ...(finalNotes ? { responseNotes: finalNotes } : {}),
              history: [
                ...(item.history || []),
                {
                  status: finalStatus,
                  updatedBy: `${authReq.requestedByName} (Autorizado por ${currentUser.name})`,
                  updatedAt: now,
                  note:
                    appliedSummary.length > 0
                      ? `${finalNotes ? `${finalNotes} · ` : ''}Aplicado na ficha: ${appliedSummary.join(', ')} (Autorizado pelo Secretário)`
                      : finalNotes || 'Decisão autorizada pelo Secretário.',
                },
              ],
              updatedAt: now,
            }
          : item
      );

      memberToNotifyForRequest = {
        memberId: targetReq.memberId,
        subject: targetReq.subject,
        reqId: targetReq.id,
        status: finalStatus,
        notes: finalNotes,
      };
    }

    const opLabel = VICE_SECRETARY_OPERATION_LABELS[authReq.operationType] || authReq.operationType;
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'members',
      'AUTORIZACAO_ATO_VICE_SECRETARIO',
      `${opLabel} (${authReq.title}) executado por ${authReq.requestedByName} foi autorizado pelo Secretário ${currentUser.name}.`,
      authReq.id,
      authReq.title,
      cleanReason || undefined
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        members: updatedMembers,
        users: updatedUsers,
        activities: updatedActivities,
        expenses: updatedExpenses,
        requests: updatedRequests,
        viceSecretaryAuthorizations: (prev.viceSecretaryAuthorizations || []).map((item) =>
          item.id === authId
            ? {
                ...item,
                status: 'autorizado' as const,
                decidedByUserId: currentUser.id,
                decidedByName: currentUser.name,
                decidedAt: now,
                decisionReason: cleanReason || 'Autorizado e executado pela Secretaria.',
              }
            : item
        ),
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    addNotification({
      title: 'Operação Autorizada pelo Secretário',
      message: `A sua operação "${authReq.title}" foi autorizada e aplicada por ${currentUser.name}.`,
      category: 'member',
      targetModule: 'members',
      recipientUserId: authReq.requestedByUserId,
      recipientRoles: ['vice_secretario'],
      priority: 'normal',
    });

    if (memberToNotifyForRequest) {
      const targetMember = updatedMembers.find((m) => m.id === memberToNotifyForRequest!.memberId);
      const linkedUser = updatedUsers.find(
        (u) =>
          u.linkedMemberId === memberToNotifyForRequest!.memberId ||
          (targetMember?.manualNumber && u.manualNumber === targetMember.manualNumber)
      );
      if (linkedUser) {
        const statusLabel =
          memberToNotifyForRequest.status === 'concluido'
            ? 'Concluído'
            : memberToNotifyForRequest.status === 'aprovado'
            ? 'Aprovado'
            : memberToNotifyForRequest.status === 'rejeitado'
            ? 'Rejeitado'
            : 'Em Análise';
        addNotification({
          title: `Pedido Cadastral ${statusLabel}`,
          message: `O seu pedido "${memberToNotifyForRequest.subject}" (${memberToNotifyForRequest.reqId}) foi atualizado pela Secretaria${
            memberToNotifyForRequest.notes ? `: ${memberToNotifyForRequest.notes}` : '.'
          }`,
          category: 'request',
          targetModule: 'member_portal',
          recipientUserId: linkedUser.id,
          targetMemberId: memberToNotifyForRequest.memberId,
          isConfidential: true,
          priority: 'normal',
        });
      }
    }

    return { success: true };
  };

  const grantViceSecretaryMinutePermission = (
    activityId: string,
    granted: boolean
  ): { success: boolean; error?: string } => {
    if (!canUserManageViceMinutePermission(currentUser.role)) {
      return {
        success: false,
        error: 'Apenas a Secretária pode conceder ou revogar permissão ao Vice-Secretário para redigir atas.',
      };
    }

    const curState = stateRef.current;
    const targetActivity = curState.activities.find((a) => a.id === activityId);
    if (!targetActivity || !canActivityHaveMinute(targetActivity.type)) {
      return {
        success: false,
        error: 'Reunião da Comissão não encontrada para delegação de ata.',
      };
    }

    const now = getNowISOString();
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'activities',
      granted ? 'CONCESSAO_PERMISSAO_ATA_VICE' : 'REVOGACAO_PERMISSAO_ATA_VICE',
      `${granted ? 'Concedida' : 'Revogada'} ao Vice-Secretário permissão para redigir a ata da reunião "${targetActivity.title}".`,
      activityId,
      targetActivity.title
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        activities: prev.activities.map((a) =>
          a.id === activityId
            ? {
                ...a,
                viceMinutePermissionGranted: granted,
                viceMinutePermissionGrantedByUserId: granted ? currentUser.id : undefined,
                viceMinutePermissionGrantedByName: granted ? currentUser.name : undefined,
                viceMinutePermissionGrantedAt: granted ? now : undefined,
                ...(granted
                  ? { viceMinutePermissionRequestedAt: undefined, viceMinutePermissionRequestedByName: undefined }
                  : {}),
              }
            : a
        ),
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    addNotification({
      title: granted ? 'Permissão para Redigir Ata Concedida' : 'Permissão para Redigir Ata Revogada',
      message: granted
        ? `${currentUser.name} (Secretário) autorizou o Vice-Secretário a redigir a ata da reunião "${targetActivity.title}".`
        : `${currentUser.name} (Secretário) revogou a autorização para redigir a ata da reunião "${targetActivity.title}".`,
      category: 'member',
      targetModule: 'activities',
      targetId: activityId,
      recipientRoles: ['vice_secretario'],
      priority: granted ? 'alta' : 'normal',
    });

    return { success: true };
  };

  const requestViceSecretaryMinutePermission = (
    activityId: string
  ): { success: boolean; error?: string } => {
    if (currentUser.role !== 'vice_secretario') {
      return {
        success: false,
        error: 'Apenas o Vice-Secretário necessita solicitar permissão prévia para redigir atas.',
      };
    }

    const curState = stateRef.current;
    const targetActivity = curState.activities.find((a) => a.id === activityId);
    if (!targetActivity || !canActivityHaveMinute(targetActivity.type)) {
      return { success: false, error: 'Reunião da Comissão não encontrada.' };
    }
    if (targetActivity.viceMinutePermissionGranted) {
      return { success: false, error: 'Já possui autorização da Secretária para redigir esta ata.' };
    }

    const now = getNowISOString();
    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        activities: prev.activities.map((a) =>
          a.id === activityId
            ? {
                ...a,
                viceMinutePermissionRequestedAt: now,
                viceMinutePermissionRequestedByName: currentUser.name,
              }
            : a
        ),
      }),
      { saveLocal: true, pushCloud: true }
    );

    addNotification({
      title: 'Pedido de Permissão para Redigir Ata',
      message: `${currentUser.name} (Vice-Secretário) solicita permissão para redigir a ata da reunião "${targetActivity.title}".`,
      category: 'member',
      targetModule: 'activities',
      targetId: activityId,
      recipientRoles: ['secretario'],
      priority: 'alta',
    });

    return { success: true };
  };

  const updateViceTreasurerPermissions = (
    updates: Partial<ViceTreasurerDelegationConfig>
  ): { success: boolean; error?: string } => {
    if (!canUserManageViceTreasurerDelegation(currentUser.role)) {
      return {
        success: false,
        error: 'Apenas o Tesoureiro pode conceder ou revogar permissões delegáveis ao Vice-Tesoureiro.',
      };
    }

    const now = getNowISOString();
    const curState = stateRef.current;
    const prevCfg = resolveViceTreasurerDelegationConfig(curState.settings.viceTreasurerConfig);
    const nextCfg: ViceTreasurerDelegationConfig = {
      allowAnalyzeReportedReceipts:
        updates.allowAnalyzeReportedReceipts !== undefined
          ? Boolean(updates.allowAnalyzeReportedReceipts)
          : prevCfg.allowAnalyzeReportedReceipts,
      allowRegularizeQuotas:
        updates.allowRegularizeQuotas !== undefined
          ? Boolean(updates.allowRegularizeQuotas)
          : prevCfg.allowRegularizeQuotas,
      updatedAt: now,
      updatedByUserId: currentUser.id,
      updatedByName: currentUser.name,
    };

    const summary = `Analisar Comprovativos: ${nextCfg.allowAnalyzeReportedReceipts ? 'Permitido' : 'Bloqueado'} · Regularizar Quotas: ${nextCfg.allowRegularizeQuotas ? 'Permitido' : 'Bloqueado'}`;
    const auditEntry = createAuditLog(
      currentUser.id,
      currentUser.name,
      currentUser.role,
      'treasury',
      'GESTAO_PERMISSOES_VICE_TESOUREIRO',
      `Permissões do Vice-Tesoureiro atualizadas por ${currentUser.name}: ${summary}`,
      'vice_tesoureiro',
      'Vice-Tesoureiro'
    );

    commitState(
      (prev) => ({
        ...prev,
        updatedAt: now,
        settings: {
          ...prev.settings,
          viceTreasurerConfig: nextCfg,
        },
        auditLogs: [auditEntry, ...prev.auditLogs],
      }),
      { saveLocal: true, pushCloud: true }
    );

    addNotification({
      title: 'Permissões do Vice-Tesoureiro Atualizadas',
      message: `${currentUser.name} (Tesoureiro) atualizou as suas permissões: ${summary}`,
      category: 'financial',
      targetModule: 'treasury',
      recipientRoles: ['vice_tesoureiro'],
      priority: 'alta',
    });

    return { success: true };
  };

  return (
    <ClubContext.Provider
      value={{
        state,
        currentUser,
        setCurrentUser,
        switchRole,
        can,
        addMember,
        updateMember,
        archiveMember,
        unarchiveMember,
        renewMemberAnnual,
        requestMemberOperation,
        decideMemberOperationRequest,
        executeApprovedMemberOperation,
        uploadMemberPhoto,
        deleteMemberPhoto,
        submitEnrollmentRequest,
        resubmitEnrollmentRequest,
        markEnrollmentUnderReview,
        updateEnrollmentReviewMessage,
        updateEnrollmentReviewChecklist,
        requestEnrollmentDocuments,
        confirmEnrollmentDocumentsDelivered,
        cancelEnrollmentDocumentRequest,
        submitEnrollmentRequestedDocuments,
        toggleEnrollmentCandidateEdit: toggleEnrollmentCandidateEditAction,
        updateCandidateEnrollmentData,
        approveEnrollmentRequest,
        rejectEnrollmentRequest,
        reopenRejectedEnrollmentRequest,
        reactivateMemberFromEnrollment,
        directorDecideEnrollmentWithRejectedFee,
        batchMarkEnrollmentsUnderReview,
        batchApproveEnrollments,
        batchRequestEnrollmentDocuments,
        batchRejectEnrollments,
        updateMemberDocumentationStatus,
        reopenEnrollments,
        closeEnrollmentsImmediately,
        submitMemberReconfirmation,
        approveMemberReconfirmationRequest,
        rejectMemberReconfirmationRequest,
        directorDecideReconfirmationRejectedFee,
        dispenseReconfirmationTreasuryCondition,
        resubmitReconfirmationFeeFromLookup,
        finalizeEnrollmentPeriodIfEnded,
        exportEnrollmentReconfirmationList,
        createReceipt,
        cancelReceipt,
        updateQuotaConfig,
        regularizeMemberQuota,
        batchRegularizeQuotas,
        waiveMemberQuotaDebt,
        waiveAllPendingQuotaDebts,
        reverseQuotaDebtWaiver,
        createQuotaAgreement,
        approveQuotaAgreementProposal,
        rejectQuotaAgreementProposal,
        payQuotaAgreementInstallment,
        cancelQuotaAgreement,
        createQuotaExemption,
        revokeQuotaExemption,
        requestTemporaryLeave,
        submitMemberTemporaryLeaveRequest,
        forwardTemporaryLeaveToTreasury,
        extendTemporaryLeave,
        approveTemporaryLeave,
        rejectTemporaryLeave,
        endOrCancelTemporaryLeave,
        createExpense,
        approveExpense,
        rejectExpense,
        payExpense,
        closeFiscalMonth,
        reopenFiscalMonth,
        createActivity,
        updateActivity,
        updateActivityStage,
        decideActivityApproval,
        toggleActivityPortalVisibility,
        updateCommissionParticipants,
        deleteActivity,
        toggleAttendance,
        batchToggleAttendance,
        addTaskToActivity,
        updateTaskStatus,
        updateTaskInActivity,
        deleteTaskFromActivity,
        saveMinuteToActivity,
        submitActivityRsvp,
        updateTrainingProgress,
        createTrainingProgress,
        batchEnrollTrainingProgress,
        assignTrainingInstructor,
        batchUpdateTrainingRequirements,
        approveFinalTraining,
        revokeTrainingApproval,
        deleteTrainingProgress,
        createOfficialDoc,
        cancelOfficialDoc,
        submitPortalRequest,
        respondToRequest,
        submitPaymentProof,
        verifyPaymentProof,
        submitChaplaincyRequest,
        respondToChaplaincyRequest,
        submitMemberSuggestion,
        markSuggestionAsViewed,
        respondToSuggestion,
        deleteSuggestion,
        createCircular,
        markCircularAsRead,
        deleteCircular,
        addAnnouncement,
        addNotification,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        deleteNotification,
        clearAllNotifications,
        toasts,
        addToast,
        dismissToast,
        soundEnabled,
        toggleSoundEnabled,
        createFeeDefinition,
        updateFeeDefinition,
        deleteFeeDefinition,
        createTreasuryAccount,
        deleteTreasuryAccount,
        transferTreasuryFunds,
        updateAccountSplitConfig,
        updateDefaultInflowAccount,
        createUserAccount,
        createSelfServiceMemberAccount,
        approvePendingMemberAccount,
        rejectPendingMemberAccount,
        toggleUserActive,
        deleteUserAccount,
        updateSettings,
        updateShareMessageTemplates,
        openNewFiscalYear,
        manualPasswordReset,
        requestPasswordReset,
        selfResetPassword,
        resetAllDemoData,
        resetToCleanAdminOnlyState: resetCleanSlate,
        cleanSystemStorageSpace: cleanStorageSpace,
        importBackupJson,
        exportBackupJson,
        updateRolePermission,
        createTrainingClass,
        updateTrainingClass,
        deleteTrainingClass,
        createSpecialtyHonor,
        updateSpecialtyHonor,
        deleteSpecialtyHonor,
        addUnit,
        updateUnit,
        deleteUnit,
        assignMemberToUnit,
        batchAssignMembersToUnit,
        deleteMember,
        updateMemberCategory,
        decideViceSecretaryAuthorization,
        grantViceSecretaryMinutePermission,
        requestViceSecretaryMinutePermission,
        updateViceTreasurerPermissions,
        grantJuniorTrainingAccess,
        revokeJuniorTrainingAccess,
        recordJuniorTrainingProgress,
        batchUpdateMembersCategory,
        batchUpdateMembersDocumentationStatus,
        batchRenewMembersAnnual,
        updateUserRole,
        updateUserAccount,
        sendMessage,
        markMessageAsRead,
        replyToMessage,
        deleteMessage,
        syncFromCloud,
        forceSyncCloud,
        refreshFromCloud,
        runIntegrityVerification,
        createAssociateDirective,
        updateAssociateDirectiveStatus,
        deleteAssociateDirective,
        saveTeamEvaluation,
        deleteTeamEvaluation,
        createMusicItem,
        updateMusicItem,
        deleteMusicItem,
        sendTeamChatMessage,
        deleteTeamChatMessage,
        createTeamTask,
        updateTeamTaskStatus,
        deleteTeamTask,
        createTeamNote,
        deleteTeamNote,
        createTeamAward,
        deleteTeamAward,
        isQuotaExceeded,
        isCloudLoading,
        theme,
        toggleTheme,
      }}
    >
      {children}
    </ClubContext.Provider>
  );
};

export const useClub = () => {
  const context = useContext(ClubContext);
  if (!context) {
    throw new Error('useClub must be used within a ClubProvider');
  }
  return context;
};
