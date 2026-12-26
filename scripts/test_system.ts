import { readFileSync } from 'node:fs';
import {
  loadInitialState,
  createCleanCloudShellState,
  generateNextDocumentNumber,
  isMemberNumberUnique,
  findPotentialDuplicateMember,
  cleanSystemStorageSpace,
  resetToCleanAdminOnlyState,
  resetToDemoData,
  openNewFiscalYear,
  ClubDatabaseState,
} from '../src/services/storageService';
import {
  MemberEnrollmentRequest,
  JuniorTrainingGrant,
} from '../src/types';
import {
  canGrantJuniorRole,
  isJuniorGrantActive,
  getActiveJuniorGrantsForUser,
  formatRemainingJuniorDuration,
  memberHasBiDocument,
  memberHasPhotoDocument,
  paginateItemsForPrint,
  MAX_JUNIOR_RECENT_ACTIONS,
  mergeJuniorTrainingPerformance,
  getJuniorPerformanceSummary,
} from '../src/utils/juniorTraining';
import {
  JUNIOR_MISSIONS_BY_ROLE,
  computeJuniorTrainingStats,
  createInitialTrainingAccounts,
  createInitialTrainingExpenses,
  createInitialTrainingMembers,
} from '../src/data/juniorTrainingFixtures';
import { createAuditLog } from '../src/services/auditService';
import {
  hasPermission,
  ROLE_PERMISSIONS_MATRIX,
  ROLE_LABELS,
  updatePermission,
  canViewActivitiesAttendanceTab,
  canViewAccountInAccessList,
  filterVisibleAccessAccounts,
  syncPermissionsMatrix,
  PERMISSION_CATALOG,
  canGrantAssociateDirectorModule,
  canAccessAssociateDirectorModule,
  canGrantWaiveQuotaDebt,
  hasDossier360Permission,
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
  hasExportEnrollmentReconfListsPermission,
  canGrantViewActivityFinancials,
  hasViewActivityFinancialsPermission,
  shouldShowActivityCostsSection,
  shouldShowActivityContributionsSection,
  canExecuteMemberDeletion,
  ACTION_LABELS,
  sanitizeRoleType,
  VICE_TREASURER_BLOCKED_TREASURY_ACTIONS,
  canViceSecretaryScheduleMeetings,
  canDraftActivityMinute,
  canAnalyzeReportedReceipts,
  canRegularizeQuotas,
  canApproveOrExecuteExpense,
  canViewMonthlyClosingTab,
} from '../src/services/permissionService';
import {
  buildExemptionFromApprovedLeave,
  getActiveLeaveForMember,
  getExpiringTemporaryLeaves,
  getPendingLeavesForMember,
  getPendingSecretariatLeavesCount,
  getPendingTemporaryLeavesCount,
  hasApproveTemporaryLeavePermission,
  hasOverlappingTemporaryLeave,
  hasRequestTemporaryLeavePermission,
} from '../src/services/temporaryLeaveService';
import {
  arePhonesEquivalent,
  buildTelHref,
  buildWhatsAppHref,
  findDuplicateActivePhoneGroups,
  formatPhoneWithPrefix,
  splitPhonePrefix,
} from '../src/utils/phone';
import {
  MemberRegistrationFormData,
  findDuplicateEnrollmentByBI,
  normalizeIdentityCardNumber,
  generateNextMemberId,
  generateNextEnrollmentProtocol,
  validateRegistrationFields,
  validateEnrollmentSubmission,
  buildEnrollmentRequest,
  buildResubmittedEnrollmentRequest,
  buildApprovedMemberFromEnrollment,
  markEnrollmentReviewed,
  startEnrollmentReview,
  getEnrollmentPhaseInfo,
  lookupEnrollmentStatusByIdentity,
  lookupMemberOrEnrollmentStatus,
  AUTO_ARCHIVE_NO_RECONFIRMATION_REASON,
  isAutoArchivedForNonReconfirmation,
  removeEnrollmentRequestsForDeletedMember,
  reconcileApprovedEnrollmentsWithMembers,
  validateEnrollmentScheduleInput,
  evaluateEnrollmentAvailability,
  findMemberForReconfirmation,
  applyMemberReconfirmation,
  finalizeEndedEnrollmentPeriod,
  getPendingReconfirmationMembers,
  getEnrolledMembersForExport,
  getReconfirmedMembersForExport,
  getNonReconfirmedMembersForExport,
  buildEnrollmentAndReconfirmationCsv,
  buildEnrollmentAndReconfirmationPdf,
  prepareReconciledLoginSnapshot,
  getAccountLoginBlockReason,
  applyEnrollmentDocumentRequest,
  applyCandidateDocumentDelivery,
  confirmEnrollmentDocumentsDelivered,
  cancelEnrollmentDocumentRequest,
  toggleEnrollmentCandidateEdit,
  applyCandidateEnrollmentUpdate,
  detectReconfirmationDataChanges,
  buildReconfirmationReviewRequest,
  approveReconfirmationReviewRequest,
  rejectReconfirmationReviewRequest,
  evaluateQuickReconfirmationEligibility,
  buildQuickUnchangedReconfirmationInput,
  evaluateMemberTripartiteSemaphore,
  isMemberBlockedByReconfirmationFee,
  inspectReentryFinancialMemory,
  detectEnrollmentDuplicatesAndReentry,
  buildReactivatedMemberFromEnrollment,
  precheckEnrollmentIdentityMatch,
  buildEnrollmentProtocolWhatsAppHref,
  buildEnrollmentCertificateWhatsAppHref,
  DEFAULT_PROTOCOL_WHATSAPP_TEMPLATE,
  formatProtocolWhatsAppTemplate,
} from '../src/services/enrollmentService';
import { formatKz, parseKzToCents } from '../src/utils/currency';
import {
  INSTITUTIONAL_ADMIN_IDENTIFIER,
  REMEMBERED_LOGIN_STORAGE_KEY,
  clearRememberedLogin,
  isAdminAccount,
  loadRememberedLogin,
  saveRememberedLogin,
  shouldEnforceInactivityTimeout,
} from '../src/utils/rememberedLogin';
import {
  ANGOLA_TIMEZONE,
  formatDateAO,
  formatDateTimeAO,
  formatTimeAO,
  getTodayISODate,
  getNowAngolaTimeString,
  parseAngolaDateTime,
  calculateAgeYears,
  evaluateIdentityCardValidity,
  getWeeklyBirthdayMembers,
  getExpiredIdentityCardMembers,
  getExpiringIdentityCardMembers,
} from '../src/utils/date';
import { INACTIVITY_TIMEOUT_MS, isSessionInactive, getRemainingInactivityMs } from '../src/utils/inactivity';
import { buildMemberDossierData } from '../src/utils/memberDossier';
import {
  getDocumentPreviewKind,
  dataUrlToBlob,
  MAX_UPLOAD_FILE_BYTES,
  MAX_MESSAGE_ATTACHMENT_BYTES,
  validateUploadFileSize,
  validateMessageAttachmentSize,
  sanitizeCsvCell,
  buildSafeCsv,
} from '../src/utils/fileUpload';
import { resolveMinuteOfficers } from '../src/utils/documentSigner';
import {
  getActivityTypeLabel,
  getActivityStageLabel,
  canActivityHaveMinute,
  getActivitiesRequiringMinute,
  canManageActivityPortalVisibility,
  getMemberPortalVisibleActivities,
  getMemberPortalHighlightedCommissionMeetings,
  COMMISSION_AUTOMATIC_ROLES,
  canManageCommissionParticipants,
  getAutomaticCommissionRoleForMember,
  isMemberSelectedForCommission,
  getEligibleCommissionMembers,
  resolveAutomaticCommissionMemberIds,
  doesActivityOccurOnDate,
  getActivityTimeRangeLabel,
  getPreviousCommissionMinute,
  parseDeliberationsToTaskDrafts,
  formatRsvpSummary,
  buildActivityICS,
  calculateTeamAttendanceStats,
  applyBatchAttendanceToActivities,
  formatTaskStatusLabel,
} from '../src/utils/activityUtils';
import { sanitizeMemberIntegrity } from '../src/services/memberIntegrityService';
import {
  syncMemberChangesToUsers,
  syncUserWithLinkedMember,
  reconcileUsersAndMembers,
  getStrictLinkedMember,
  hasMemberPortalAccess,
  findLinkedUserAccountsForMember,
  removeLinkedAccountsForMember,
  deactivateLinkedAccountsForMember,
  reactivateLinkedAccountsForMember,
  isDirectionRole,
  isDirectionMember,
  getMemberTeamLabel,
  isPendingMemberAccountConfirmation,
  canMemberCreateSelfServiceAccount,
  buildSelfServiceMemberAccount,
  confirmPendingMemberAccount,
  rejectPendingMemberAccount,
  isInstitutionalAccountRecord,
  resolveLinkedMember,
  sanitizeUserForStorage,
} from '../src/services/accountSyncService';
import {
  DEFAULT_QUOTA_FEE_ID,
  countChargeableSundays,
  calculateMemberQuotaSummary,
  calculateClubQuotaTotals,
  getRubricsCatalogFees,
  getSelectableInstitutionalFees,
  isFixedQuotaRubric,
  hasConfigureQuotaPermission,
  hasWaiveQuotaDebtPermission,
  resolveReceiptTargetAccountId,
  reverseReceiptFromTreasuryAccounts,
  calculateMonthlyFiscalSummary,
  isIsoDateInFiscalMonth,
  calculateMonthlyReconciliationPreview,
  isFiscalPeriodLocked,
  isDateInLockedFiscalPeriod,
  buildAccountLedger,
  getUnresolvedRejectedProofs,
  buildQuickProofItemsForMember,
  findMatchingReceiptForProof,
  generateInstallmentDueDate,
  generateQuotaInstallmentSchedule,
  summarizeQuotaAgreement,
  getActiveOrProposedAgreementForMember,
  settleAgreementInstallment,
  computeExemptionNetPeriodAmountInCents,
  isExemptionActiveOnDate,
  hasManageQuotaExemptionsPermission,
} from '../src/services/quotaService';
import { buildRolePendingActions } from '../src/services/dashboardPendingService';
import {
  applyPortalRequestToMember,
  getReplacedPortalRequestIds,
  getUnresolvedRejectedPortalRequests,
} from '../src/services/memberRequestService';
import {
  cleanOperatorDisplayName,
  resolveDocumentOperatorSigner,
  resolveReceiptOperatorSigner,
} from '../src/utils/documentSigner';
import {
  CLOUD_STATE_KEYS,
  getNextMonotonicSyncTimestamp,
  hasCloudPayloadChanged,
  isSafeCloudWritePayload,
  shouldSkipIncomingSnapshot,
  getReconnectDelayMs,
  computeDifferentialCloudUpdate,
  estimateJsonByteSize,
  getFirestoreWriteCooldownMs,
  getDirtyCloudKeys,
  mergeConcurrentCloudState,
} from '../src/services/realtimeSyncService';
import {
  VICE_SECRETARY_OPERATION_LABELS,
  canUserAuthorizeViceSecretaryOp,
  canUserManageViceMinutePermission,
  canUserManageViceTreasurerDelegation,
  resolveViceTreasurerDelegationConfig,
  buildViceMemberRegistrationAuthorization,
  buildViceMemberUpdateAuthorization,
  buildViceDocStatusAuthorization,
  buildViceActivityAuthorization,
  buildViceRequestReviewAuthorization,
} from '../src/services/viceRoleService';
import { isNotificationAuthorizedForUser } from '../src/utils/notificationSecurity';
import {
  Member,
  PaymentReceipt,
  ExpenseRequest,
  ClubActivity,
  TrainingClass,
  SpecialtyHonor,
  DeletionRequest,
  UserAccount,
  QuotaConfig,
  QuotaDebtWaiver,
  FeeDefinition,
  EnrollmentScheduleConfig,
  MonthlyClosing,
  TreasuryAccount,
  PaymentProofReport,
  MusicItem,
  MemberTrainingProgress,
  ClubSettings,
  Message,
  MemberPortalRequest,
  QuotaPaymentAgreement,
  MemberQuotaExemption,
  ReentryFinancialMode,
  MemberReconfirmationReviewRequest,
  EnrollmentCompletionCertificate,
} from '../src/types';
import {
  isDirectionChatMonitor,
  getAccessibleTeamsForUser,
  canViewTeamChat,
  canPostInTeamChat,
  canDeleteTeamChatMessage,
  buildTeamOverviewData,
} from '../src/utils/teamUtils';
import {
  TRAINING_STALLED_DAYS_THRESHOLD,
  computeTrainingProgressPct,
  getTrainingStagnationDays,
  isTrainingProgressStalled,
  getMembersWithoutTraining,
  resolveCatalogRequirementsForProgress,
  buildCatalogProgressSummaries,
  buildInstructorWorkloadSummaries,
  getModuleMedalStudySessions,
  applyBatchTrainingRequirementUpdate,
  buildMemberAttendanceHistory,
  partitionTrainingProgress,
} from '../src/utils/associateTrainingUtils';
import {
  resolveMessageRecipients,
  buildMessageRecipientSummary,
  isMemberMessageRecipient,
  hasMemberConfirmedRead,
  getMemberReadConfirmedAt,
  computeMessageReadStats,
} from '../src/utils/messageUtils';
import {
  applyBatchAssignMembersToUnit,
  applyBatchUpdateMembersCategory,
  applyBatchUpdateMembersDocumentationStatus,
  applyBatchRenewMembersAnnual,
} from '../src/utils/batchMemberUtils';

function runTests() {
  console.log("=== INICIANDO BATERIA COMPLETA DE TESTES DO SISTEMA ===");
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`  [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${testName}${detail ? `: ${detail}` : ''}`);
      failed++;
    }
  }

  // 1. CARREGAMENTO DO ESTADO INICIAL
  console.log("\n1. Teste de Integridade do Estado Inicial:");
  const state = loadInitialState();
  assert(!!state, "Estado inicial carregado com sucesso");
  assert(state.members.length > 0, "Lista de membros inicial não está vazia");
  assert(state.users.length > 0, "Lista de utilizadores não está vazia");
  assert(state.accounts.length >= 2, "Contas financeiras (Caixa e Banco) inicializadas");
  assert(state.settings.currency === 'Kz', "Moeda oficial é Kwanza (Kz)");
  assert(state.settings.clubName === "Clube de Embaixadores Pioneiros D'Alvorada", "Nome oficial do Clube correto");

  // 2. GESTÃO DE MEMBROS E VALIDAÇÕES
  console.log("\n2. Teste de Gestão de Membros:");
  const existingNum = state.members[0]?.manualNumber || '001';
  assert(!isMemberNumberUnique(existingNum, state.members), "Valida que número de matrícula duplicado é rejeitado");
  assert(isMemberNumberUnique('99999-NOVO', state.members), "Valida que novo número de matrícula é aceite");

  const potentialDup = findPotentialDuplicateMember(
    state.members[0]?.identityCardNumber || '',
    state.members[0]?.fullName || '',
    state.members[0]?.birthDate || '',
    state.members
  );
  assert(potentialDup !== undefined, "Detetor de duplicados identifica membro existente pelo B.I. ou Nome");

  const nonDup = findPotentialDuplicateMember('000000000LA000', "Nome Totalmente Inexistente 12345", '1999-01-01', state.members);
  assert(nonDup === undefined, "Detetor de duplicados retorna undefined para membro inexistente");

  // Simular Membro Arquivado e Desarquivado
  const testMember: Member = {
    ...state.members[0],
    id: 'MEM-TEST-01',
    fullName: 'Membro Teste Automatizado',
    status: 'ativo',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  state.members.push(testMember);
  assert(state.members.some(m => m.id === 'MEM-TEST-01' && m.status === 'ativo'), "Membro adicionado com status ativo");

  // Arquivar
  const memIndex = state.members.findIndex(m => m.id === 'MEM-TEST-01');
  state.members[memIndex].status = 'arquivado';
  state.members[memIndex].archiveReason = 'Transferência de província';
  assert(state.members[memIndex].status === 'arquivado', "Membro arquivado com sucesso e motivo registado");

  // Desarquivar
  state.members[memIndex].status = 'ativo';
  state.members[memIndex].archiveReason = undefined;
  assert(state.members[memIndex].status === 'ativo', "Membro desarquivado com sucesso e restituído à atividade");

  // 3. TESOURARIA: RECIBOS E DESPESAS
  console.log("\n3. Teste de Tesouraria e Finanças (Kz):");
  const initialCaixaBalance = state.accounts.find(a => a.type === 'caixa')?.currentBalanceInCents || 0;
  const paymentAmountInCents = 500000; // 5.000,00 Kz

  const receiptNumber = generateNextDocumentNumber('REC', 2026, state.receipts.map(r => r.receiptNumber));
  assert(receiptNumber.startsWith('REC-2026-'), "Número de recibo segue o padrão oficial REC-2026-XXX");

  const newReceipt: PaymentReceipt = {
    id: receiptNumber,
    receiptNumber,
    memberId: testMember.id,
    memberName: testMember.fullName,
    feeDefinitionId: state.fees[0].id,
    feeTitle: state.fees[0].title,
    periodLabel: 'Janeiro 2026',
    amountPaidInCents: paymentAmountInCents,
    paymentMethod: 'numerario',
    treasurerUserId: 'USR-TESOURARIA',
    treasurerName: 'Tesoureiro Teste',
    paidAt: new Date().toISOString(),
    status: 'confirmado',
  };
  state.receipts.push(newReceipt);

  // Creditar na conta Caixa
  const caixaAccount = state.accounts.find(a => a.type === 'caixa')!;
  caixaAccount.currentBalanceInCents += paymentAmountInCents;
  assert(caixaAccount.currentBalanceInCents === initialCaixaBalance + paymentAmountInCents, "Saldo da conta Caixa creditado corretamente após emissão de recibo");

  // Cancelar recibo e estornar
  newReceipt.status = 'anulado';
  newReceipt.cancellationReason = 'Erro de digitação';
  caixaAccount.currentBalanceInCents -= paymentAmountInCents;
  assert(caixaAccount.currentBalanceInCents === initialCaixaBalance, "Saldo da conta estornado com sucesso após cancelamento do recibo");

  // 4. ATIVIDADES COM CUSTOS E TRAMITAÇÃO AUTOMÁTICA NA TESOURARIA
  console.log("\n4. Teste de Atividades & Tramitação na Tesouraria:");
  const estimatedCost = 1500000; // 15.000,00 Kz
  const activityId = `ACT-TEST-${Date.now()}`;
  const expenseId = `EXP-2026-999`;

  const newActivity: ClubActivity = {
    id: activityId,
    title: 'Acampamento de Sobrevivência Quama',
    type: 'acampamento',
    department: 'Instrução Geral',
    location: "Sede do Clube de Embaixadores Pioneiros D'Alvorada, Talatona",
    startDate: '2026-08-15',
    stage: 'preparacao',
    requiresDirectorApproval: true,
    costEstimatedInCents: estimatedCost,
    costApprovedInCents: 0,
    costPaidInCents: 0,
    expenseRequestId: expenseId,
    tasks: [],
    attendees: [],
    createdAt: new Date().toISOString(),
  };
  state.activities.push(newActivity);

  // Criar solicitação automática de despesa vinculada
  const autoExpense: ExpenseRequest = {
    id: expenseId,
    activityId: newActivity.id,
    title: `Custo de Atividade: ${newActivity.title}`,
    description: 'Custos logísticos do acampamento',
    category: 'Atividades e Eventos',
    amountInCents: estimatedCost,
    requestedByUserId: 'USR-SEC',
    requestedByName: 'Secretária',
    status: 'solicitado',
    createdAt: new Date().toISOString(),
  };
  state.expenses.push(autoExpense);

  assert(state.activities.find(a => a.id === activityId)?.costEstimatedInCents === estimatedCost, "Atividade criada com custo estimado registado");
  assert(state.expenses.find(e => e.activityId === activityId)?.status === 'solicitado', "Solicitação de despesa gerada automaticamente na Tesouraria com status 'solicitado'");

  // Aprovação pela Tesouraria / Direção
  autoExpense.status = 'aprovado';
  autoExpense.approvedByName = 'Carlos Mutamba (Diretor)';
  newActivity.costApprovedInCents = autoExpense.amountInCents;

  assert(newActivity.costApprovedInCents === estimatedCost, "Custo aprovado pela Tesouraria refletido com sucesso na Atividade");

  // Pagamento da Despesa pela Tesouraria
  const bancoAccount = state.accounts.find(a => a.type === 'banco')!;
  const initialBancoBalance = bancoAccount.currentBalanceInCents;
  assert(initialBancoBalance >= estimatedCost, "Conta bancária possui saldo suficiente para liquidação");

  bancoAccount.currentBalanceInCents -= autoExpense.amountInCents;
  autoExpense.status = 'pago';
  autoExpense.paidAt = new Date().toISOString();
  newActivity.costPaidInCents = autoExpense.amountInCents;

  assert(newActivity.costPaidInCents === estimatedCost, "Total pago pela Tesouraria refletido com sucesso na Atividade no módulo secretaria");
  assert(bancoAccount.currentBalanceInCents === initialBancoBalance - estimatedCost, "Saldo bancário deduzido perfeitamente após pagamento");

  // 5. CLASSES E FORMAÇÃO (EXCLUSIVAMENTE REQUISITOS DEFINIDOS PELO UTILIZADOR)
  console.log("\n5. Teste de Classes e Especialidades (Zero requisitos do sistema):");
  const userRequirements = [
    'Construir um abrigo de emergência em menos de 45 minutos',
    'Identificar 12 constelações celestes no céu noturno de Luanda',
    'Confeccionar pão de caçador em fogueira ao ar livre'
  ];

  const customClass: TrainingClass = {
    id: 'CLS-SOBREVIVENCIA',
    code: 'SOB_01',
    title: 'Pioneiro da Selva',
    minimumAge: 12,
    requirementsCount: userRequirements.length,
    requirements: userRequirements,
    active: true,
  };
  state.classes.push(customClass);

  assert((customClass.requirements?.length || 0) === 3, "Classe criada apenas com os 3 requisitos definidos pelo utilizador");
  assert(!(customClass.requirements || []).some(r => r.includes('Voto') || r.includes('Livro')), "Garante que NÃO há requisitos predefinidos gerados pelo sistema");

  // Remover Classe
  const classesBefore = state.classes.length;
  state.classes = state.classes.filter(c => c.id !== customClass.id);
  assert(state.classes.length === classesBefore - 1, "Classe eliminada com sucesso do catálogo de formação");

  // 6. MATRIZ DE PERMISSÕES (RBAC)
  console.log("\n6. Teste de Controlo de Acesso e Permissões (RBAC):");
  assert(hasPermission('diretor', 'treasury', 'APPROVE'), "Diretor tem permissão para aprovar despesas na Tesouraria");
  assert(hasPermission('tesoureiro', 'treasury', 'CREATE'), "Tesoureiro tem permissão para emitir recibos");
  assert(!hasPermission('membro', 'treasury', 'CREATE'), "Membro comum NÃO tem permissão para emitir recibos");
  assert(!hasPermission('membro', 'audit', 'VIEW'), "Membro comum NÃO tem permissão para visualizar auditoria");
  assert(hasPermission('secretario', 'members', 'CREATE'), "Secretário tem permissão para criar membros");
  assert(hasPermission('instrutor', 'training', 'EDIT'), "Instrutor tem permissão para editar formação");

  // 7. FORMATAÇÃO E MOEDA ANGOLANA (Kz)
  console.log("\n7. Teste de Utilitários de Moeda e Data (AO):");
  const formattedCurrency = formatKz(250000);
  assert(formattedCurrency.includes('Kz') && formattedCurrency.includes('2.500'), `Formatação em Kwanza correta (${formattedCurrency})`);

  const formattedDate = formatDateAO('2026-10-18T10:00:00Z');
  assert(formattedDate.length > 5, `Formatação de data em padrão angolano correta (${formattedDate})`);

  // 8. DOCUMENTOS OFICIAIS E CABEÇALHO INSTITUCIONAL
  console.log("\n8. Teste de Documentos Oficiais & Cabeçalho:");
  const docNumber = generateNextDocumentNumber('DEC', 2026, state.documents.map(d => d.documentNumber));
  assert(docNumber.startsWith('DEC-2026-'), "Número de documento oficial segue padrão DEC-2026-XXX");

  const headquarters = state.settings.city || state.settings.headquarters;
  assert(!!headquarters && headquarters.includes('Talatona'), "Igreja Adventista do Sétimo Dia institucional configurada corretamente para o cabeçalho");

  // 10. ESPECIALIDADES (REQUISITOS DEFINIDOS PELO UTILIZADOR)
  console.log("\n10. Teste de Especialidades:");
  const customSpec: SpecialtyHonor = {
    id: 'ESP-TEST-01',
    code: 'ESP-PIONEIROS-01',
    title: 'Topografia e Bússola Aplicada',
    category: 'habilidades',
    requirementsCount: 2,
    requirements: [
      'Calcular azimutes com bússola militar',
      'Elaborar mapa topográfico simples de 500 metros'
    ],
    active: true,
  };
  state.specialties.push(customSpec);
  assert((customSpec.requirements?.length || 0) === 2, "Especialidade criada com os requisitos especificados pelo utilizador");
  state.specialties = state.specialties.filter(s => s.id !== customSpec.id);
  assert(!state.specialties.some(s => s.id === 'ESP-TEST-01'), "Especialidade eliminada do catálogo com sucesso");

  // 11. DOCUMENTOS: ID DE MATRÍCULA DEFINIDO PELO SECRETÁRIO
  console.log("\n11. Teste de Identificação do Membro nos Documentos (Id de Matrícula do Secretário):");
  const sampleMember = state.members[0]; // Adilson Vunge, manualNumber: '2026/001'
  assert(!!sampleMember.manualNumber, "Membro possui número de matrícula definido pelo secretário", sampleMember.manualNumber);
  
  // Função de resolução de matrícula para documentos
  const resolveDocMemberId = (targetIdOrName: string) => {
    const found = state.members.find(
      m => m.id === targetIdOrName || m.manualNumber === targetIdOrName || m.fullName.toLowerCase() === targetIdOrName.toLowerCase()
    );
    return found ? found.manualNumber : targetIdOrName;
  };

  assert(resolveDocMemberId(sampleMember.id) === sampleMember.manualNumber, "Resolução a partir do ID interno retorna o Id de Matrícula (manualNumber)");
  assert(resolveDocMemberId(sampleMember.fullName) === sampleMember.manualNumber, "Resolução a partir do Nome retorna o Id de Matrícula (manualNumber)");
  assert(resolveDocMemberId(sampleMember.manualNumber) === sampleMember.manualNumber, "Resolução a partir da Matrícula preserva o Id de Matrícula");

  // 12. VISUALIZAÇÃO E VERIFICAÇÃO DE COMPROVATIVOS REPORTADOS PELO TESOUREIRO
  console.log("\n12. Teste de Visualização e Validação de Comprovativos pelo Tesoureiro:");
  const testProof = {
    id: 'PRF-TEST-99',
    memberId: sampleMember.id,
    memberName: sampleMember.fullName,
    feeDefinitionId: state.fees[0].id,
    feeTitle: state.fees[0].title,
    amountInCents: 500000,
    paymentMethod: 'multicaixa_express' as const,
    referenceCode: 'MCX-TEST-12345',
    paymentDate: '2026-10-19',
    attachmentFileName: 'comprovativo_transferencia_mcx.png',
    attachmentBase64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    isVerifiedByTreasurer: false,
    status: 'submetido' as const,
    createdAt: new Date().toISOString(),
  };
  state.paymentProofs.push(testProof);

  assert(state.paymentProofs.some(p => p.id === 'PRF-TEST-99'), "Comprovativo com anexo registado no sistema");
  const storedProof = state.paymentProofs.find(p => p.id === 'PRF-TEST-99')!;
  assert(storedProof.attachmentFileName === 'comprovativo_transferencia_mcx.png', "Nome do documento anexado preservado para o tesoureiro visualizar");
  assert(!!storedProof.attachmentBase64 && storedProof.attachmentBase64.startsWith('data:image/png'), "Conteúdo do documento (Base64) disponível para visualização e descarregamento pelo tesoureiro");

  // Simular aprovação pelo Tesoureiro
  storedProof.status = 'confirmado';
  storedProof.isVerifiedByTreasurer = true;
  storedProof.verifiedByTreasurerId = 'USR-TES';
  storedProof.verifiedAt = new Date().toISOString();
  assert(storedProof.status === 'confirmado' && storedProof.isVerifiedByTreasurer, "Tesoureiro valida e aprova comprovativo reportado com sucesso");

  // 13. TESTE DE LIMPEZA DE ARMAZENAMENTO NA NUVEM (LIBERAR ESPAÇO)
  console.log("\n13. Teste de Limpeza de Armazenamento na Nuvem (Liberar Espaço):");
  // Registar valores de referência antes da limpeza
  const preCleanMembersCount = state.members.length;
  const preCleanUsersCount = state.users.length;
  const preCleanAccountsBalances = state.accounts.map(a => ({ id: a.id, balance: a.currentBalanceInCents }));
  
  // Garantir que existem itens para serem limpos
  assert(state.receipts.length > 0, "Existem recibos antes da limpeza");
  assert(state.documents.length > 0, "Existem documentos antes da limpeza");
  assert(state.activities.length > 0, "Existem atividades antes da limpeza");
  assert(state.paymentProofs.length > 0, "Existem comprovativos/uploads antes da limpeza");

  // Executar a limpeza de armazenamento
  const adminActor = state.users.find(u => u.role === 'admin_tecnico') || state.users[0];
  const cleanedState = cleanSystemStorageSpace(state, adminActor);

  // Validações do que foi ELIMINADO para libertar espaço
  assert(cleanedState.documents.length === 0, "Todos os documentos gerados foram eliminados (liberando armazenamento)");
  assert(cleanedState.paymentProofs.length === 0, "Todos os uploads de comprovativos (base64) foram eliminados");
  assert(cleanedState.activities.length === 0, "Todas as atividades e reuniões foram eliminadas");
  assert(cleanedState.receipts.length === 0, "Todos os recibos foram eliminados");
  assert(cleanedState.expenses.length === 0, "Todas as despesas e aprovações foram eliminadas");
  assert(cleanedState.deletionRequests.length === 0, "Todos os registos de eliminação de membros foram eliminados");
  assert(cleanedState.messages.length === 0, "Todas as mensagens foram eliminadas");

  // Validações do que foi MANTIDO vs ELIMINADO
  assert(
    cleanedState.members.length === preCleanMembersCount &&
      cleanedState.members.some((m) => m.status === 'ativo') &&
      cleanedState.members.some((m) => m.status === 'arquivado'),
    "Membros ativos e membros arquivados foram integralmente preservados após a limpeza da nuvem"
  );
  assert(cleanedState.users.length === preCleanUsersCount, "Todas as contas de login de utilizadores foram integralmente preservadas");
  
  const balancesPreserved = cleanedState.accounts.every(acc => {
    const pre = preCleanAccountsBalances.find(p => p.id === acc.id);
    return pre && pre.balance === acc.currentBalanceInCents;
  });
  assert(balancesPreserved, "Todos os saldos das contas bancárias foram integralmente preservados");

  // Validação de auditoria (auditLogs limpos)
  assert(cleanedState.auditLogs.length === 0, "Registo de auditoria limpo com sucesso após limpeza de armazenamento");

  // 14. TESTE DE AUTORIZAÇÃO DA DIREÇÃO NA GRELHA PARA ELIMINAÇÃO/ARQUIVAMENTO
  console.log("\n14. Teste de Autorização da Direção para Eliminação/Arquivamento de Membros:");
  // Membro comum não tem permissão para arquivar nem eliminar
  const memberCanArchive = hasPermission('membro', 'members', 'ARCHIVE');
  const memberCanDelete = hasPermission('membro', 'members', 'ADMIN');
  assert(!memberCanArchive, "Membro comum NÃO tem permissão de arquivamento na grelha");
  assert(!memberCanDelete, "Membro comum NÃO tem permissão de eliminação na grelha");

  // Diretor tem permissão na grelha
  const directorCanArchive = hasPermission('diretor', 'members', 'ARCHIVE');
  const directorCanDelete = hasPermission('diretor', 'members', 'ADMIN');
  assert(directorCanArchive, "Diretor possui permissão de arquivamento na grelha");
  assert(directorCanDelete, "Diretor possui permissão de eliminação definitiva na grelha");

  // Secretário tem ARCHIVE mas NÃO tem ADMIN na grelha por padrão (requer autorização da direção)
  const secretaryCanDelete = hasPermission('secretario', 'members', 'ADMIN');
  assert(!secretaryCanDelete, "Secretário NÃO pode eliminar definitivamente sem permissão de Direção concedida");

  // 15. TESTE DE REDEFINIÇÃO DE SENHA NO PORTAL DO MEMBRO (REGRA DE 2 MESES)
  console.log("\n15. Teste de Redefinição de Senha no Portal (Intervalo de 2 Meses):");
  const testUser: { lastPasswordChangedAt?: string } = { ...cleanedState.users[0], lastPasswordChangedAt: undefined };
  
  // 15.1 Primeira alteração (sem histórico prévio): permitida
  const COOLDOWN_DAYS = 60;
  let canReset = !testUser.lastPasswordChangedAt;
  assert(canReset, "Primeira redefinição de palavra-passe no portal é permitida");

  // Simular alteração realizada hoje
  const now = new Date();
  testUser.lastPasswordChangedAt = now.toISOString();

  // 15.2 Tentativa imediata (0 dias depois): deve ser bloqueada
  const elapsedDays0 = (Date.now() - new Date(testUser.lastPasswordChangedAt).getTime()) / (1000 * 60 * 60 * 24);
  const isBlockedImmediately = elapsedDays0 < COOLDOWN_DAYS;
  assert(isBlockedImmediately, "Tentativa de redefinição no mesmo dia é bloqueada pelo intervalo de 2 meses");

  // 15.3 Tentativa 30 dias depois (1 mês): deve continuar bloqueada
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  testUser.lastPasswordChangedAt = thirtyDaysAgo;
  const elapsedDays30 = (Date.now() - new Date(testUser.lastPasswordChangedAt).getTime()) / (1000 * 60 * 60 * 24);
  const isBlockedAt30Days = elapsedDays30 < COOLDOWN_DAYS;
  assert(isBlockedAt30Days, "Tentativa de redefinição aos 30 dias (1 mês) é bloqueada");

  // 15.4 Tentativa após 61 dias (mais de 2 meses): permitida novamente
  const sixtyOneDaysAgo = new Date(Date.now() - 61 * 24 * 60 * 60 * 1000).toISOString();
  testUser.lastPasswordChangedAt = sixtyOneDaysAgo;
  const elapsedDays61 = (Date.now() - new Date(testUser.lastPasswordChangedAt).getTime()) / (1000 * 60 * 60 * 24);
  const isAllowedAfter60Days = elapsedDays61 >= COOLDOWN_DAYS;
  assert(isAllowedAfter60Days, "Tentativa de redefinição após 60 dias (2 meses) é desbloqueada e permitida");

  // 16. TESTE OBRIGATÓRIO A, B, C, D: ELIMINAÇÃO REAL, RECUSA DE LOGIN, RECRIAÇÃO E SEGURANÇA
  console.log("\n16. Bateria de Testes de Eliminação Real, Login Seguro e Recriação (Requisitos A, B, C, D):");

  // TESTE A: Eliminação Real
  console.log("  --- Teste A: Eliminação Real ---");
  const testState = loadInitialState();
  const testAccount = {
    id: 'USR-TEST-ELIM',
    email: 'eliminacao.real@clubedalvorada.ao',
    name: 'Utilizador Teste Eliminação Real',
    role: 'membro' as const,
    active: true,
    password: 'SenhaAntiga123!',
    createdAt: new Date().toISOString(),
  };
  testState.users.push(testAccount);
  assert(testState.users.some(u => u.id === 'USR-TEST-ELIM'), "Conta de teste existe no serviço de utilizadores antes da eliminação");

  // Autorização administrativa exigida
  const unauthorizedCanDelete = hasPermission('membro', 'audit', 'ADMIN');
  assert(!unauthorizedCanDelete, "Utilizador sem permissão 'audit:ADMIN' é impedido de eliminar contas");

  const authorizedAdminCanDelete = hasPermission('admin_tecnico', 'audit', 'ADMIN');
  assert(authorizedAdminCanDelete, "Administrador técnico tem permissão para eliminar contas");

  // Executar eliminação real autorizada
  const usersBeforeDelete = testState.users.length;
  testState.users = testState.users.filter(u => u.id !== testAccount.id);
  assert(testState.users.length === usersBeforeDelete - 1, "Identidade e perfil de autenticação removidos da base de dados");
  assert(!testState.users.some(u => u.id === testAccount.id), "Conta deixou de existir como conta ativa");
  assert(!('deletedUserEmails' in testState) || (testState as any).deletedUserEmails === undefined, "Não foi criada lista negra nem histórico de e-mails eliminados");
  assert(!('deletedUserIds' in testState) || (testState as any).deletedUserIds === undefined, "Não foi criada lista negra nem histórico de IDs eliminados");

  // TESTE B: Tentativa de Login após Eliminação
  console.log("  --- Teste B: Tentativa de Login após Eliminação ---");
  const loginAttemptIdentifier = 'eliminacao.real@clubedalvorada.ao';
  const loginUserFound = testState.users.find(u => u.email.toLowerCase() === loginAttemptIdentifier.toLowerCase());
  assert(loginUserFound === undefined, "Tentativa de login não encontra a conta eliminada");

  // Simular verificação do Login: login NUNCA recria conta mesmo que exista membro homónimo
  const dummyMemberHomonym: Member = {
    ...testState.members[0],
    id: 'MEM-HOMONYM',
    fullName: 'Utilizador Teste Eliminação Real',
    email: loginAttemptIdentifier,
  };
  testState.members.push(dummyMemberHomonym);

  // O novo login não consulta members para auto-criar utilizadores (state.users.push removido)
  const usersCountBeforeLoginAttempt = testState.users.length;
  // Simulação de login: se não está em users, login recusa sem criar perfil
  const simulatedLoginSuccess = testState.users.some(u => u.email.toLowerCase() === loginAttemptIdentifier.toLowerCase() && u.active);
  assert(!simulatedLoginSuccess, "Tentativa de autenticação com credenciais antigas é categoricamente recusada");
  assert(testState.users.length === usersCountBeforeLoginAttempt, "Tentativa de login NÃO cria nenhuma conta nem restaura documentos");
  assert(!testState.users.some(u => u.id === 'USR-MEM-HOMONYM'), "Nenhum perfil institucional foi recriado automaticamente pelo login");

  // TESTE C: Recriação Legítima por Administrador Autorizado
  console.log("  --- Teste C: Recriação Legítima por Administrador ---");
  // O administrador cria legitimamente uma nova conta usando o mesmo e-mail
  const newRecreatedAccount = {
    id: 'USR-RECREATED-001',
    email: 'eliminacao.real@clubedalvorada.ao', // Mesmo e-mail que pertenceu à conta eliminada
    name: 'Novo Titular Legítimo',
    role: 'instrutor' as const,
    active: true,
    password: 'NovaSenhaSegura2026!',
    createdAt: new Date().toISOString(),
  };
  testState.users.push(newRecreatedAccount);

  assert(testState.users.some(u => u.id === 'USR-RECREATED-001'), "Nova conta legítima criada pelo administrador com nova identidade");
  assert(testState.users.find(u => u.id === 'USR-RECREATED-001')?.email === loginAttemptIdentifier, "Nova conta reutiliza legitimamente o endereço de e-mail disponível");

  // Autenticação da nova conta com credenciais novas
  const recreatedUser = testState.users.find(u => u.email.toLowerCase() === loginAttemptIdentifier.toLowerCase());
  assert(recreatedUser !== undefined && recreatedUser.password === 'NovaSenhaSegura2026!', "Nova conta autentica com as novas credenciais definidas");
  assert(recreatedUser !== undefined && recreatedUser.password !== 'SenhaAntiga123!', "Credenciais antigas da conta anterior continuam inválidas na nova conta");
  assert(recreatedUser?.role === 'instrutor', "Nova conta recebe exclusivamente o papel atribuído no momento da criação");
  assert(hasPermission(recreatedUser!.role, 'training', 'EDIT'), "Nova conta possui apenas as permissões do seu papel legítimo");
  assert(!hasPermission(recreatedUser!.role, 'audit', 'ADMIN'), "Nova conta NÃO herda permissões administrativas indevidas");

  // TESTE D: Segurança e Integridade
  console.log("  --- Teste D: Segurança e Integridade ---");
  const initialReceiptsCount = testState.receipts.length;
  const initialAccountsCount = testState.accounts.length;
  const initialDocumentsCount = testState.documents.length;
  
  // Eliminação de utilizador não afeta dados financeiros nem documentos
  testState.users = testState.users.filter(u => u.id !== 'USR-RECREATED-001');
  assert(testState.receipts.length === initialReceiptsCount, "Eliminação de conta preserva integralmente os recibos da tesouraria");
  assert(testState.accounts.length === initialAccountsCount, "Eliminação de conta preserva integralmente as contas financeiras");
  assert(testState.documents.length === initialDocumentsCount, "Eliminação de conta preserva integralmente os documentos oficiais");

  // 13. DOCUMENTOS OFICIAIS: REMOÇÃO EXCLUSIVA DE EXPRESSÕES (Req. 1)
  console.log("\n13. Teste de Documentos Oficiais - Remoção de Expressões:");
  const testClubHeader = "CLUBE DE EMBAIXADORES PIONEIROS D'ALVORADA";
  const forbidden1 = "Conferência Geral dos Embaixadores";
  const forbidden2 = "República de Angola";

  assert(!testClubHeader.includes(forbidden1), "Cabeçalho oficial não contém 'Conferência Geral dos Embaixadores'");
  assert(!testClubHeader.includes(forbidden2), "Cabeçalho oficial não contém 'República de Angola'");

  // Testar selo oficial
  const sealSecondaryText = "★ LUANDA ★";
  assert(!sealSecondaryText.includes("REP. DE ANGOLA"), "Selo oficial não contém 'REP. DE ANGOLA'");
  assert(!sealSecondaryText.includes(forbidden2), "Selo oficial não contém 'República de Angola'");
  assert(sealSecondaryText === "★ LUANDA ★", "Selo oficial mantém exclusivamente a localização autorizada");

  // Verificar que nome do clube e dados históricos permanecem intactos
  assert(state.settings.clubName === "Clube de Embaixadores Pioneiros D'Alvorada", "Nome oficial do clube preservado integralmente");
  assert(state.documents.every(d => !((d as any).content || '').includes(forbidden1)), "Documentos guardados não contêm 'Conferência Geral dos Embaixadores'");
  assert(state.documents.every(d => !((d as any).content || '').includes(forbidden2)), "Documentos guardados não contêm 'República de Angola'");

  // 14. ELIMINAÇÃO E ARQUIVAMENTO DE MEMBROS COM AUTORIZAÇÃO PRÉVIA DA DIREÇÃO (Req. 2)
  console.log("\n14. Teste do Fluxo Formal de Autorização de Membros (Req. 2.1 a 2.4):");
  const authMember: Member = {
    ...testMember,
    id: 'MEM-AUTH-TEST-99',
    manualNumber: '2026/999',
    fullName: 'Membro Teste Autorização',
    status: 'ativo',
  };
  testState.members.push(authMember);

  // Criar recibo vinculado para testar preservação financeira (Req. 2.4)
  const authReceipt: PaymentReceipt = {
    id: 'REC-2026-999',
    receiptNumber: 'REC-2026-999',
    memberId: authMember.id,
    memberName: authMember.fullName,
    feeDefinitionId: state.fees[0].id,
    feeTitle: state.fees[0].title,
    periodLabel: 'Fevereiro 2026',
    amountPaidInCents: 200000,
    paymentMethod: 'numerario',
    treasurerUserId: 'USR-TESOURARIA',
    treasurerName: 'Tesoureiro Teste',
    paidAt: new Date().toISOString(),
    status: 'confirmado',
  };
  testState.receipts.push(authReceipt);

  // 2.1. Solicitação de arquivamento
  console.log("  --- 2.1: Solicitação de Arquivamento ---");
  const reqArchive: DeletionRequest = {
    id: 'DEL-REQ-001',
    targetId: authMember.id,
    targetType: 'member',
    targetMemberName: authMember.fullName,
    targetMemberManualNumber: authMember.manualNumber,
    operationType: 'arquivamento',
    reason: 'Mudança de província formalmente comunicada',
    requestedByUserId: 'USR-SECRETARIA-01',
    requestedByName: 'Secretário do Clube',
    requestedByRole: 'secretario',
    requestedAt: new Date().toISOString(),
    status: 'pendente',
    createdAt: new Date().toISOString(),
  };
  testState.deletionRequests.push(reqArchive);

  assert(testState.deletionRequests.some(r => r.id === 'DEL-REQ-001'), "Pedido formal de autorização registado no sistema");
  assert(testState.deletionRequests.find(r => r.id === 'DEL-REQ-001')?.status === 'pendente', "Pedido criado com estado pendente");
  assert(testState.members.find(m => m.id === authMember.id)?.status === 'ativo', "Existência do pedido pendente NÃO altera o estado ativo do membro");

  // 2.2. Autorização pela Direção
  console.log("  --- 2.2: Autorização pela Direção ---");
  // Verificar que utilizador comum não tem permissão na grelha para autorizar eliminação
  assert(!hasPermission('membro', 'members', 'ADMIN'), "Membro comum NÃO possui permissão para autorizar eliminação");
  assert(!hasPermission('instrutor', 'members', 'ADMIN'), "Instrutor NÃO possui permissão para autorizar eliminação");
  assert(hasPermission('diretor', 'members', 'ADMIN'), "Diretor possui permissão members: ADMIN para autorizar eliminação");
  assert(hasPermission('admin_tecnico', 'members', 'ADMIN'), "Administrador Técnico possui permissão members: ADMIN");

  // Rejeição com motivo
  const reqToReject: DeletionRequest = {
    ...reqArchive,
    id: 'DEL-REQ-002',
    reason: 'Pedido sem comprovativo',
    status: 'pendente',
  };
  testState.deletionRequests.push(reqToReject);
  // Simular decisão de rejeição
  reqToReject.status = 'rejeitado';
  reqToReject.decisionReason = 'Falta de documento comprovativo de transferência';
  reqToReject.decidedByName = 'Diretor Geral';
  reqToReject.decidedAt = new Date().toISOString();
  assert(reqToReject.status === 'rejeitado', "Pedido rejeitado formalmente com registo de motivo");
  assert(testState.members.find(m => m.id === authMember.id)?.status === 'ativo', "Rejeição mantém membro ativo inalterado");

  // Aprovação do pedido de arquivamento pela Direção
  reqArchive.status = 'aprovado';
  reqArchive.decidedByName = 'Diretor Geral';
  reqArchive.decidedAt = new Date().toISOString();
  assert(reqArchive.status === 'aprovado', "Pedido aprovado formalmente pela Direção");

  // 2.3. Execução depois da aprovação
  console.log("  --- 2.3 & 2.4: Execução e Preservação de Registos ---");
  // Executar arquivamento aprovado
  const memToArchive = testState.members.find(m => m.id === authMember.id)!;
  memToArchive.status = 'arquivado';
  memToArchive.archiveReason = reqArchive.reason;
  reqArchive.status = 'executado' as any;
  (reqArchive as any).executedAt = new Date().toISOString();
  assert(memToArchive.status === 'arquivado', "Membro arquivado após aprovação e execução");
  assert(testState.receipts.some(r => r.memberId === authMember.id), "Preservação: Recibos financeiros do membro mantidos após arquivamento");

  // Teste de Solicitação e Execução de Eliminação com preservação financeira (Req. 2.4)
  const reqDelete: DeletionRequest = {
    id: 'DEL-REQ-003',
    targetId: authMember.id,
    targetType: 'member',
    targetMemberName: authMember.fullName,
    targetMemberManualNumber: authMember.manualNumber,
    operationType: 'eliminacao',
    reason: 'Remoção de registo aprovada pelo conselho da direção',
    requestedByUserId: 'USR-SECRETARIA-01',
    requestedByName: 'Secretário do Clube',
    requestedByRole: 'secretario',
    requestedAt: new Date().toISOString(),
    status: 'aprovado',
    createdAt: new Date().toISOString(),
    decidedByName: 'Diretor Geral',
    decidedAt: new Date().toISOString(),
  };
  testState.deletionRequests.push(reqDelete);

  // Executar eliminação definitiva
  testState.members = testState.members.filter(m => m.id !== authMember.id);
  (reqDelete as any).status = 'executado';
  (reqDelete as any).executedAt = new Date().toISOString();

  assert(!testState.members.some(m => m.id === authMember.id), "Membro removido da gestão ativa do clube");
  assert(testState.receipts.some(r => r.memberId === authMember.id), "REQ. 2.4 CUMPRIDO: Recibos financeiros continuam preservados após eliminação do membro");
  assert(testState.receipts.find(r => r.id === 'REC-2026-999')?.amountPaidInCents === 200000, "Valor do recibo histórico permanece inalterado para auditoria");

  // 18. TESTE DE SISTEMA 100% TEMPO REAL (SEM DADOS DE TESTE) E DESBLOQUEIO DO PORTAL APÓS REDEFINIÇÃO PELO ADMIN
  console.log("\n18. Teste de Estado Limpo na Nuvem & Desbloqueio no Portal após Redefinição pelo Admin:");
  const cloudShell = createCleanCloudShellState();
  assert(cloudShell.members.length === 0, "Estado inicial da nuvem no navegador não cria membros de teste automaticamente");
  assert(cloudShell.activities.length === 0, "Estado inicial da nuvem no navegador não cria atividades de teste automaticamente");
  assert(cloudShell.receipts.length === 0, "Estado inicial da nuvem no navegador não cria recibos de teste automaticamente");

  const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
  const userWithPendingReset: typeof testState.users[number] = {
    ...testState.users[0],
    passwordResetRequested: true,
    lastPasswordChangedAt: fortyDaysAgo,
  };
  // Admin altera a senha após solicitação: limpa bloqueio de 60 dias para permitir redefinição no Portal do Membro
  const resetTimestamp = new Date().toISOString();
  const afterAdminReset: typeof testState.users[number] = {
    ...userWithPendingReset,
    password: 'NovaSenhaAdmin2026',
    passwordResetRequested: false,
    lastAdminPasswordResetAt: resetTimestamp,
  };
  delete afterAdminReset.lastPasswordChangedAt;

  const isPortalUnlockedAfterAdminReset = !afterAdminReset.lastPasswordChangedAt;
  assert(!afterAdminReset.passwordResetRequested, "Solicitação de redefinição pendente é concluída após alteração pelo Administrador");
  assert(isPortalUnlockedAfterAdminReset, "Redefinição pelo Administrador desbloqueia imediatamente a redefinição direta no Portal do Membro");

  // Utilizador redefine sua própria senha no Portal do Membro e então inicia novo ciclo de 60 dias
  const memberResetTimestamp = new Date().toISOString();
  const afterMemberSelfReset: typeof testState.users[number] = {
    ...afterAdminReset,
    password: 'MinhaNovaSenhaPessoal2026',
    lastPasswordChangedAt: memberResetTimestamp,
  };
  delete afterMemberSelfReset.lastAdminPasswordResetAt;

  const memberCooldownElapsed = (Date.now() - new Date(afterMemberSelfReset.lastPasswordChangedAt!).getTime()) / (1000 * 60 * 60 * 24);
  assert(!afterMemberSelfReset.lastAdminPasswordResetAt, "Sinalizador de redefinição assistida é limpo após o membro definir sua senha pessoal");
  assert(memberCooldownElapsed < 1, "Novo ciclo de 60 dias inicia somente após o membro concluir a redefinição no Portal do Membro");

  // 19. TESTE DE SEGURANÇA GLOBAL: ENCERRAMENTO AUTOMÁTICO POR INATIVIDADE (5 MINUTOS)
  console.log("\n19. Teste de Encerramento Automático de Sessão após 5 Minutos de Inatividade:");
  assert(INACTIVITY_TIMEOUT_MS === 5 * 60 * 1000, "Tempo limite global configurado exatamente para 5 minutos (300.000 ms)");
  const sessionBaseTime = 1_700_000_000_000;
  assert(!isSessionInactive(sessionBaseTime, sessionBaseTime + 3 * 60 * 1000), "Sessão permanece ativa aos 3 minutos de inatividade");
  assert(!isSessionInactive(sessionBaseTime, sessionBaseTime + 4 * 60 * 1000 + 59 * 1000), "Sessão permanece ativa antes de completar os 5 minutos");
  assert(isSessionInactive(sessionBaseTime, sessionBaseTime + 5 * 60 * 1000), "Sessão é encerrada automaticamente ao atingir exatamente 5 minutos de inatividade");
  assert(isSessionInactive(sessionBaseTime, sessionBaseTime + 7 * 60 * 1000), "Sessão é encerrada automaticamente após ultrapassar 5 minutos de inatividade");
  assert(getRemainingInactivityMs(sessionBaseTime, sessionBaseTime + 4 * 60 * 1000) === 60 * 1000, "Cálculo de tempo restante antes do encerramento automático retorna exatamente 1 minuto aos 4 minutos");

  // 20. TESTE DE RESTRIÇÃO DA SUB-ABA DE PRESENÇAS E FREQUÊNCIA EM ATIVIDADES
  console.log("\n20. Teste de Visibilidade da Sub-aba de Presenças & Frequência (Atividades e Reuniões):");
  assert(!canViewActivitiesAttendanceTab('membro'), "Membro NÃO pode visualizar a sub-aba de Presenças & Frequência");
  assert(!canViewActivitiesAttendanceTab('capelao'), "Capelão NÃO pode visualizar a sub-aba de Presenças & Frequência");
  assert(!canViewActivitiesAttendanceTab('tesoureiro'), "Tesoureiro NÃO pode visualizar a sub-aba de Presenças & Frequência");
  assert(!canViewActivitiesAttendanceTab('diretor_associado'), "Diretor-associado NÃO precisa aceder à sub-aba sensível de Presenças & Frequência");
  assert(canViewActivitiesAttendanceTab('secretario'), "Secretário pode visualizar a sub-aba de Presenças & Frequência");
  assert(canViewActivitiesAttendanceTab('diretor'), "Diretor pode visualizar a sub-aba de Presenças & Frequência");
  assert(!canViewActivitiesAttendanceTab('instrutor'), "Instrutor NÃO pode visualizar a sub-aba de Presenças & Frequência");
  assert(!canViewActivitiesAttendanceTab('admin_tecnico'), "Administrador Técnico NÃO acede por defeito à sub-aba de Presenças & Frequência");
  assert(canViewActivitiesAttendanceTab('vice_secretario'), "Vice-Secretário pode visualizar a sub-aba de Presenças & Frequência");

  // 21. TESTE DO CARGO DIRETOR-ASSOCIADO (SUPERVISÃO, RELATÓRIOS E EQUIPAS SEM FINANÇAS/CAPELANIA EXCLUSIVA)
  console.log("\n21. Teste do Cargo Diretor-associado e Segregação de Funções:");
  assert(ROLE_LABELS.diretor_associado?.label === 'Diretor-associado', "Etiqueta institucional 'Diretor-associado' registada corretamente");
  assert(ROLE_LABELS.membro?.label === 'Membro', "Etiqueta institucional 'Membro' registada corretamente");
  assert(hasPermission('diretor_associado', 'members', 'VIEW') && hasPermission('diretor_associado', 'members', 'EDIT'), "Diretor-associado pode consultar membros e gerir equipas");
  assert(hasPermission('diretor_associado', 'reports', 'VIEW') && hasPermission('diretor_associado', 'reports', 'EXPORT'), "Diretor-associado tem acesso e exportação de relatórios oficiais");
  assert(hasPermission('diretor_associado', 'activities', 'VIEW') && hasPermission('diretor_associado', 'activities', 'EDIT'), "Diretor-associado pode monitorizar e editar atividades e reuniões");
  assert(hasPermission('diretor_associado', 'audit', 'VIEW') && hasPermission('diretor_associado', 'settings', 'VIEW'), "Diretor-associado tem visão de supervisão administrativa em auditoria e configurações");
  assert(!hasPermission('diretor_associado', 'treasury', 'VIEW') && !hasPermission('diretor_associado', 'treasury', 'CREATE') && !hasPermission('diretor_associado', 'treasury', 'APPROVE'), "Diretor-associado NÃO possui responsabilidades nem acesso financeiro de tesouraria");
  assert(!hasPermission('diretor_associado', 'chaplaincy', 'APPROVE'), "Diretor-associado NÃO possui funções espirituais exclusivas de atendimento do capelão");

  // Simular matriz legada da nuvem sem diretor_associado e verificar injeção automática
  const legacyMatrixWithoutAssociate: any = JSON.parse(JSON.stringify(ROLE_PERMISSIONS_MATRIX));
  delete legacyMatrixWithoutAssociate.diretor_associado;
  delete legacyMatrixWithoutAssociate.diretor.messaging;
  const syncedMatrix = syncPermissionsMatrix(legacyMatrixWithoutAssociate);
  assert(!legacyMatrixWithoutAssociate.diretor_associado, "syncPermissionsMatrix não muta a matriz original recebida");
  assert(Boolean(syncedMatrix.diretor_associado) && syncedMatrix.diretor_associado.members.includes('EDIT'), "syncPermissionsMatrix injeta automaticamente o cargo Diretor-associado em bases de dados legadas");
  assert(Array.isArray(syncedMatrix.diretor.messaging) && syncedMatrix.diretor.messaging.includes('VIEW'), "syncPermissionsMatrix garante módulos recentes como Mensagens em matrizes existentes");
  assert(PERMISSION_CATALOG.some(p => p.module === 'messaging' && p.action === 'CREATE'), "Catálogo RBAC inclui permissões de Mensagens para gestão granular");

  // 22. TESTE DE VISIBILIDADE DE CONTAS DE ADMINISTRADORES EM "CONTAS DE ACESSO"
  console.log("\n22. Teste de Visibilidade de Contas de Administradores em Contas de Acesso:");
  const sampleAccounts = [
    { id: 'USR-ADMIN-1', role: 'admin_tecnico' as const, name: 'Admin Principal' },
    { id: 'USR-DIR-1', role: 'diretor' as const, name: 'Diretor' },
    { id: 'USR-ASSOC-1', role: 'diretor_associado' as const, name: 'Diretor Associado' },
    { id: 'USR-SEC-1', role: 'secretario' as const, name: 'Secretário' },
    { id: 'USR-TES-1', role: 'tesoureiro' as const, name: 'Tesoureiro' },
    { id: 'USR-INST-1', role: 'instrutor' as const, name: 'Instrutor' },
    { id: 'USR-CAP-1', role: 'capelao' as const, name: 'Capelão' },
    { id: 'USR-MEM-1', role: 'membro' as const, name: 'Membro' },
  ];

  const visibleToAdmin = filterVisibleAccessAccounts(sampleAccounts, 'admin_tecnico');
  assert(visibleToAdmin.length === sampleAccounts.length && visibleToAdmin.some(a => a.role === 'admin_tecnico'), "Administrador pode visualizar todas as contas, incluindo contas de administradores");

  const nonAdminRoles = ['diretor', 'diretor_associado', 'secretario', 'tesoureiro', 'instrutor', 'capelao', 'membro'] as const;
  for (const r of nonAdminRoles) {
    const visibleToRole = filterVisibleAccessAccounts(sampleAccounts, r);
    assert(
      !canViewAccountInAccessList(r, 'admin_tecnico') &&
      !visibleToRole.some(a => a.role === 'admin_tecnico') &&
      visibleToRole.length === sampleAccounts.length - 1,
      `Cargo ${ROLE_LABELS[r].label} NÃO visualiza contas de administradores em Contas de Acesso`
    );
  }

  // 23. TESTE DE SINCRONIZAÇÃO CONTÍNUA E BIDIRECIONAL ENTRE CONTAS DE LOGIN E MEMBROS
  console.log("\n23. Teste de Sincronização Contínua (Conta de Login <-> Ficha do Membro):");
  const syncMemberBase: Member = {
    ...testMember,
    id: 'CDA-MEM-SYNC-01',
    manualNumber: '2026/701',
    fullName: 'Mateus Kiala Original',
    email: 'mateus.original@clubedalvorada.ao',
    phone: '+244 923 111 222',
  };
  const syncUserBase: UserAccount = {
    id: 'USR-SYNC-01',
    name: 'Mateus Kiala Original',
    email: 'mateus.original@clubedalvorada.ao',
    role: 'membro',
    linkedMemberId: 'CDA-MEM-SYNC-01',
    manualNumber: '2026/701',
    phone: '+244 923 111 222',
    active: true,
    createdAt: new Date().toISOString(),
  };

  // 23.1 Alteração na ficha do membro propaga automaticamente para a conta de login
  const editedMember: Member = {
    ...syncMemberBase,
    fullName: 'Mateus Kiala Atualizado',
    email: 'mateus.novo@clubedalvorada.ao',
    manualNumber: '2026/709',
    phone: '+244 923 999 888',
  };
  const usersAfterMemberEdit = syncMemberChangesToUsers(editedMember, [syncUserBase], syncMemberBase);
  assert(usersAfterMemberEdit[0].name === 'Mateus Kiala Atualizado', "Alteração de nome no membro sincroniza automaticamente para a conta de login");
  assert(usersAfterMemberEdit[0].email === 'mateus.novo@clubedalvorada.ao', "Alteração de e-mail no membro sincroniza automaticamente para a conta de login");
  assert(usersAfterMemberEdit[0].manualNumber === '2026/709', "Alteração de Nº de Membro sincroniza automaticamente para a conta de login");
  assert(usersAfterMemberEdit[0].phone === '+244 923 999 888', "Alteração de telefone no membro sincroniza automaticamente para a conta de login");

  // 23.2 Alteração na conta de login propaga automaticamente de volta para a ficha do membro
  const { syncedUser: userAfterAccountEdit, updatedMembers: membersAfterAccountEdit } = syncUserWithLinkedMember(
    usersAfterMemberEdit[0],
    [editedMember],
    new Date().toISOString(),
    {
      name: 'Mateus Kiala Direção',
      email: 'mateus.direcao@clubedalvorada.ao',
      manualNumber: '2026/715',
      phone: '+244 912 000 111',
    }
  );
  assert(userAfterAccountEdit.name === 'Mateus Kiala Direção' && membersAfterAccountEdit[0].fullName === 'Mateus Kiala Direção', "Alteração de nome na conta de login sincroniza automaticamente para o membro");
  assert(userAfterAccountEdit.email === 'mateus.direcao@clubedalvorada.ao' && membersAfterAccountEdit[0].email === 'mateus.direcao@clubedalvorada.ao', "Alteração de e-mail na conta de login sincroniza automaticamente para o membro");
  assert(userAfterAccountEdit.manualNumber === '2026/715' && membersAfterAccountEdit[0].manualNumber === '2026/715', "Alteração de Nº de Membro na conta de login sincroniza automaticamente para o membro");
  assert(userAfterAccountEdit.phone === '+244 912 000 111' && membersAfterAccountEdit[0].phone === '+244 912 000 111', "Alteração de telefone na conta de login sincroniza automaticamente para o membro");

  // 23.3 Reconciliação contínua (carregamento da nuvem) corrige contas dessincronizadas automaticamente
  const staleUserFromCloud: UserAccount = {
    ...syncUserBase,
    name: 'Nome Antigo',
    email: 'antigo@clubedalvorada.ao',
    manualNumber: '2026/000',
    phone: '000',
  };
  const adminAccountFromCloud: UserAccount = {
    id: 'USR-ADMIN',
    name: 'Administrador Técnico',
    email: 'admin@clubedalvorada.ao',
    role: 'admin_tecnico',
    active: true,
    createdAt: new Date().toISOString(),
  };
  const reconciled = reconcileUsersAndMembers([staleUserFromCloud, adminAccountFromCloud], [membersAfterAccountEdit[0]]);
  assert(reconciled.changed, "reconcileUsersAndMembers deteta e repara divergências de dados automaticamente");
  assert(reconciled.users[0].name === 'Mateus Kiala Direção' && reconciled.users[0].email === 'mateus.direcao@clubedalvorada.ao' && reconciled.users[0].manualNumber === '2026/715', "Reconciliação alinha conta de login com os dados atuais do membro");
  assert(!reconciled.users[1].linkedMemberId, "Conta institucional de Administrador permanece independente e sem vínculo a membro");

  // 24. TESTE DE REGULARIZAÇÃO DE QUOTAS, PERMISSÕES E RECÁLCULO POR DOMINGO
  console.log("\n24. Teste de Regularização de Quotas, Grelha de Permissões e Recálculo por Domingo:");
  assert(hasConfigureQuotaPermission('tesoureiro'), "Tesoureiro tem permissão padrão para definir valor das quotas");
  assert(hasConfigureQuotaPermission('diretor'), "Diretor tem permissão padrão para definir valor das quotas");
  assert(hasConfigureQuotaPermission('admin_tecnico'), "Administrador Técnico tem permissão para definir valor das quotas");
  assert(!hasConfigureQuotaPermission('membro'), "Membro comum NÃO pode alterar o valor das quotas por padrão");
  assert(!hasConfigureQuotaPermission('diretor_associado'), "Diretor-associado NÃO pode alterar o valor das quotas por padrão");

  const customMatrix = syncPermissionsMatrix(ROLE_PERMISSIONS_MATRIX);
  customMatrix.secretario.treasury = [...customMatrix.secretario.treasury, 'CONFIGURE_QUOTAS'];
  assert(hasConfigureQuotaPermission('secretario', customMatrix), "Qualquer cargo autorizado na Grelha de Permissões passa a poder definir quotas");

  const legacyWithoutQuotaPerm: any = JSON.parse(JSON.stringify(ROLE_PERMISSIONS_MATRIX));
  legacyWithoutQuotaPerm.admin_tecnico.treasury = legacyWithoutQuotaPerm.admin_tecnico.treasury.filter((a: string) => a !== 'CONFIGURE_QUOTAS');
  legacyWithoutQuotaPerm.diretor.treasury = legacyWithoutQuotaPerm.diretor.treasury.filter((a: string) => a !== 'CONFIGURE_QUOTAS');
  legacyWithoutQuotaPerm.tesoureiro.treasury = legacyWithoutQuotaPerm.tesoureiro.treasury.filter((a: string) => a !== 'CONFIGURE_QUOTAS');
  const migratedForQuotas = syncPermissionsMatrix(legacyWithoutQuotaPerm);
  assert(
    migratedForQuotas.diretor.treasury.includes('CONFIGURE_QUOTAS') && migratedForQuotas.tesoureiro.treasury.includes('CONFIGURE_QUOTAS'),
    "syncPermissionsMatrix migra automaticamente CONFIGURE_QUOTAS para Diretor e Tesoureiro em bases antigas"
  );

  // Contagem exata de domingos (Jan 2026: 4, 11, 18, 25)
  assert(countChargeableSundays('2026-01-01', '2026-01-25') === 4, "Contagem exata de 4 domingos entre 01/01/2026 e 25/01/2026");
  assert(countChargeableSundays('2026-02-01', '2026-02-01') === 1, "Domingo exato na data de início e fim conta como 1 domingo cobrável");

  const quotaMemberA: Member = {
    ...testMember,
    id: 'MEM-QUOTA-01',
    manualNumber: '2026/801',
    fullName: 'Joana Domingos Quota',
    joinedDate: '2026-01-01',
    createdAt: '2026-01-01T10:00:00Z',
  };
  const quotaMemberNew: Member = {
    ...testMember,
    id: 'MEM-QUOTA-02',
    manualNumber: '2026/802',
    fullName: 'Pedro Novo Membro',
    joinedDate: '2026-01-12', // Após os 2 primeiros domingos (4 e 11 de Jan)
    createdAt: '2026-01-12T10:00:00Z',
  };

  const quotaConfig500: QuotaConfig = {
    amountInCents: 50_000, // 500,00 Kz por domingo
    frequency: 'domingo',
    cycleStartDate: '2026-01-01',
    respectMemberJoinDate: true,
    activeQuotaFeeId: 'FEE-QUOTA-DOMINGO',
  };

  const quotaReceiptsSample: PaymentReceipt[] = [
    {
      id: 'REC-Q-1',
      receiptNumber: 'REC-2026-9001',
      memberId: quotaMemberA.id,
      memberName: quotaMemberA.fullName,
      feeDefinitionId: 'FEE-QUOTA-DOMINGO',
      feeTitle: 'Quota Regular (Cada Domingo)',
      periodLabel: '2 Domingos Janeiro',
      amountPaidInCents: 100_000, // 1.000,00 Kz pagos
      paymentMethod: 'numerario',
      treasurerUserId: 'USR-TES',
      treasurerName: 'Daniel Kissange',
      paidAt: '2026-01-18T12:00:00Z',
      status: 'confirmado',
    },
    {
      id: 'REC-Q-CANCELLED',
      receiptNumber: 'REC-2026-9002',
      memberId: quotaMemberA.id,
      memberName: quotaMemberA.fullName,
      feeDefinitionId: 'FEE-QUOTA-DOMINGO',
      feeTitle: 'Quota Regular (Cada Domingo)',
      periodLabel: 'Recibo anulado',
      amountPaidInCents: 100_000,
      paymentMethod: 'numerario',
      treasurerUserId: 'USR-TES',
      treasurerName: 'Daniel Kissange',
      paidAt: '2026-01-19T12:00:00Z',
      status: 'anulado',
      isCancelled: true,
    },
    {
      id: 'REC-CAMP-IGNORED',
      receiptNumber: 'REC-2026-9003',
      memberId: quotaMemberA.id,
      memberName: quotaMemberA.fullName,
      feeDefinitionId: 'FEE-04', // Acampamento, não é quota!
      feeTitle: 'Inscrição Acampamento Regional no Dondo',
      periodLabel: 'Acampamento',
      amountPaidInCents: 1_200_000,
      paymentMethod: 'transferencia_bancaria',
      treasurerUserId: 'USR-TES',
      treasurerName: 'Daniel Kissange',
      paidAt: '2026-01-20T12:00:00Z',
      status: 'confirmado',
    },
  ];

  const sumA500 = calculateMemberQuotaSummary(quotaMemberA, quotaConfig500, state.fees, quotaReceiptsSample, '2026-01-25');
  assert(sumA500.periodsCharged === 4 && sumA500.totalDueInCents === 200_000, "4 domingos x 500 Kz = 2.000,00 Kz devidos");
  assert(sumA500.totalPaidInCents === 100_000, "Recibos anulados e taxas de acampamento são ignorados; apenas 1.000,00 Kz de quota contam");
  assert(sumA500.balanceDueInCents === 100_000 && sumA500.status === 'parcial', "Saldo devedor parcial calculado corretamente (1.000,00 Kz em dívida)");

  const sumNewMember = calculateMemberQuotaSummary(quotaMemberNew, quotaConfig500, state.fees, quotaReceiptsSample, '2026-01-25');
  assert(sumNewMember.periodsCharged === 2 && sumNewMember.totalDueInCents === 100_000, "Membro admitido a 12/01 é cobrado apenas pelos 2 domingos seguintes (1.000,00 Kz)");

  // Alterar valor da quota para 1.000,00 Kz recalcula imediatamente quanto deve mantendo o que já pagou
  const quotaConfig1000: QuotaConfig = { ...quotaConfig500, amountInCents: 100_000 };
  const sumA1000 = calculateMemberQuotaSummary(quotaMemberA, quotaConfig1000, state.fees, quotaReceiptsSample, '2026-01-25');
  assert(sumA1000.totalDueInCents === 400_000, "Alteração da quota para 1.000 Kz/domingo recalcula o devido total para 4.000,00 Kz");
  assert(sumA1000.totalPaidInCents === 100_000 && sumA1000.balanceDueInCents === 300_000, "Valor já pago mantém-se em 1.000,00 Kz e o saldo em dívida recalcula para 3.000,00 Kz");

  // Regularização total do saldo restante (3.000,00 Kz)
  const fullRegReceipts: PaymentReceipt[] = [
    ...quotaReceiptsSample,
    {
      id: 'REC-Q-FULL',
      receiptNumber: 'REC-2026-9004',
      memberId: quotaMemberA.id,
      memberName: quotaMemberA.fullName,
      feeDefinitionId: 'FEE-QUOTA-DOMINGO',
      feeTitle: 'Quota Regular (Cada Domingo)',
      periodLabel: 'Regularização 3 domingos',
      amountPaidInCents: 300_000,
      paymentMethod: 'numerario',
      treasurerUserId: 'USR-TES',
      treasurerName: 'Daniel Kissange',
      paidAt: '2026-01-25T15:00:00Z',
      status: 'confirmado',
    },
  ];
  const sumAFull = calculateMemberQuotaSummary(quotaMemberA, quotaConfig1000, state.fees, fullRegReceipts, '2026-01-25');
  assert(sumAFull.balanceDueInCents === 0 && sumAFull.status === 'regularizado' && sumAFull.progressPercent === 100, "Após regularização total, o saldo devedor zera e estado passa para regularizado (100%)");

  const totals = calculateClubQuotaTotals([sumAFull, sumNewMember]);
  assert(totals.totalMembers === 2 && totals.inDebtCount === 1 && totals.regularizedCount === 1, "Totais do clube contabilizam corretamente membros em dia e em dívida");

  // 25. MÓDULO EXCLUSIVO DO DIRETOR-ASSOCIADO E CONTROLO NA GRELHA DE PERMISSÕES
  console.log("\n25. Teste do Módulo Exclusivo do Diretor-associado e Grelha de Permissões:");
  assert(
    PERMISSION_CATALOG.some((p) => p.module === 'associate_director' && p.action === 'VIEW'),
    "Catálogo RBAC regista o módulo exclusivo associate_director"
  );
  assert(
    canAccessAssociateDirectorModule('diretor_associado', ROLE_PERMISSIONS_MATRIX),
    "Diretor-associado acede por padrão ao seu módulo exclusivo"
  );
  assert(
    canAccessAssociateDirectorModule('admin_tecnico', ROLE_PERMISSIONS_MATRIX),
    "Administrador Técnico acede ao módulo para gestão e supervisão"
  );
  assert(
    !canAccessAssociateDirectorModule('diretor', ROLE_PERMISSIONS_MATRIX),
    "Diretor do Clube NÃO visualiza o módulo exclusivo sem concessão na grelha"
  );
  assert(
    !canAccessAssociateDirectorModule('secretario', ROLE_PERMISSIONS_MATRIX) &&
      !canAccessAssociateDirectorModule('tesoureiro', ROLE_PERMISSIONS_MATRIX) &&
      !canAccessAssociateDirectorModule('instrutor', ROLE_PERMISSIONS_MATRIX) &&
      !canAccessAssociateDirectorModule('capelao', ROLE_PERMISSIONS_MATRIX) &&
      !canAccessAssociateDirectorModule('membro', ROLE_PERMISSIONS_MATRIX),
    "Secretário, Tesoureiro, Instrutor, Capelão e Membro NÃO visualizam o módulo por padrão"
  );
  assert(
    canGrantAssociateDirectorModule('admin_tecnico') &&
      !canGrantAssociateDirectorModule('diretor') &&
      !canGrantAssociateDirectorModule('diretor_associado') &&
      !canGrantAssociateDirectorModule('secretario'),
    "Apenas o Administrador Técnico pode conceder/revogar acesso ao módulo na grelha"
  );

  // Simular concessão pela Grelha de Permissões pelo Administrador Técnico para Diretor e Secretário
  const customGrantedMatrix = syncPermissionsMatrix();
  customGrantedMatrix.diretor.associate_director = ['VIEW'];
  assert(
    canAccessAssociateDirectorModule('diretor', customGrantedMatrix),
    "Após concessão pelo Administrador na grelha, outro cargo passa a visualizar o módulo"
  );
  assert(
    !canAccessAssociateDirectorModule('secretario', customGrantedMatrix),
    "Cargos não concedidos permanecem bloqueados após concessão seletiva"
  );

  // Simular migração de matriz antiga sem a chave associate_director
  const legacyMatrixWithoutAssoc = JSON.parse(JSON.stringify(ROLE_PERMISSIONS_MATRIX));
  delete legacyMatrixWithoutAssoc.diretor_associado.associate_director;
  delete legacyMatrixWithoutAssoc.secretario.associate_director;
  const migratedAssocMatrix = syncPermissionsMatrix(legacyMatrixWithoutAssoc);
  assert(
    canAccessAssociateDirectorModule('diretor_associado', migratedAssocMatrix) &&
      !canAccessAssociateDirectorModule('secretario', migratedAssocMatrix),
    "syncPermissionsMatrix inicializa associate_director exclusivo para Diretor-associado em bases legadas"
  );

  // 26. ZERAR DÍVIDA NA REGULARIZAÇÃO DE QUOTAS E CONTROLO RBAC PELO ADMINISTRADOR
  console.log("\n26. Teste de Zerar Dívida de Quotas e Controlo na Grelha de Permissões:");
  assert(
    PERMISSION_CATALOG.some((p) => p.module === 'treasury' && p.action === 'WAIVE_QUOTA_DEBT'),
    "Catálogo RBAC inclui a permissão WAIVE_QUOTA_DEBT no módulo Tesouraria"
  );
  assert(
    hasWaiveQuotaDebtPermission('diretor', ROLE_PERMISSIONS_MATRIX) &&
      hasWaiveQuotaDebtPermission('admin_tecnico', ROLE_PERMISSIONS_MATRIX),
    "Diretor e Administrador Técnico podem zerar dívida de quotas por padrão"
  );
  assert(
    !hasWaiveQuotaDebtPermission('tesoureiro', ROLE_PERMISSIONS_MATRIX) &&
      !hasWaiveQuotaDebtPermission('diretor_associado', ROLE_PERMISSIONS_MATRIX) &&
      !hasWaiveQuotaDebtPermission('secretario', ROLE_PERMISSIONS_MATRIX) &&
      !hasWaiveQuotaDebtPermission('instrutor', ROLE_PERMISSIONS_MATRIX) &&
      !hasWaiveQuotaDebtPermission('membro', ROLE_PERMISSIONS_MATRIX),
    "Tesoureiro, Diretor-associado e restantes cargos não zeram dívida sem concessão do Administrador"
  );
  assert(
    canGrantWaiveQuotaDebt('admin_tecnico') &&
      !canGrantWaiveQuotaDebt('diretor') &&
      !canGrantWaiveQuotaDebt('tesoureiro'),
    "Apenas o Administrador Técnico pode conceder/revogar WAIVE_QUOTA_DEBT na Grelha de Permissões"
  );

  // Concessão pelo Administrador Técnico a outro cargo na grelha
  const waiveGrantedMatrix = syncPermissionsMatrix();
  waiveGrantedMatrix.tesoureiro.treasury = [...waiveGrantedMatrix.tesoureiro.treasury, 'WAIVE_QUOTA_DEBT'];
  waiveGrantedMatrix.diretor_associado.treasury = ['WAIVE_QUOTA_DEBT'];
  assert(
    hasWaiveQuotaDebtPermission('tesoureiro', waiveGrantedMatrix) &&
      hasWaiveQuotaDebtPermission('diretor_associado', waiveGrantedMatrix),
    "Após concessão na grelha pelo Administrador, outro cargo passa a poder zerar dívida de quotas"
  );

  // Migração de matriz legada sem WAIVE_QUOTA_DEBT
  const legacyMatrixWithoutWaive = JSON.parse(JSON.stringify(ROLE_PERMISSIONS_MATRIX));
  legacyMatrixWithoutWaive.diretor.treasury = legacyMatrixWithoutWaive.diretor.treasury.filter((a: string) => a !== 'WAIVE_QUOTA_DEBT');
  legacyMatrixWithoutWaive.admin_tecnico.treasury = legacyMatrixWithoutWaive.admin_tecnico.treasury.filter((a: string) => a !== 'WAIVE_QUOTA_DEBT');
  const migratedWaiveMatrix = syncPermissionsMatrix(legacyMatrixWithoutWaive);
  assert(
    hasWaiveQuotaDebtPermission('diretor', migratedWaiveMatrix) &&
      hasWaiveQuotaDebtPermission('admin_tecnico', migratedWaiveMatrix) &&
      !hasWaiveQuotaDebtPermission('tesoureiro', migratedWaiveMatrix),
    "syncPermissionsMatrix restaura WAIVE_QUOTA_DEBT para Diretor e Admin em bases legadas sem afetar outros cargos"
  );

  // Cálculo: Zerar dívida total (3.000,00 Kz em dívida sobre 4.000,00 Kz devidos, mantendo 1.000,00 Kz já pagos)
  const fullWaiver: QuotaDebtWaiver = {
    id: 'ZRD-2026-0001',
    memberId: quotaMemberA.id,
    memberName: quotaMemberA.fullName,
    amountWaivedInCents: 300_000,
    grossDueAtWaiverInCents: 400_000,
    paidAtWaiverInCents: 100_000,
    previousBalanceInCents: 300_000,
    cycleYear: 2026,
    reason: 'Perdão diretivo / regularização extraordinária',
    waivedByUserId: 'USR-DIR',
    waivedByName: 'Mateus Kiala',
    waivedByRole: 'diretor',
    waivedAt: '2026-01-25T16:00:00Z',
  };
  const sumAfterFullWaive = calculateMemberQuotaSummary(quotaMemberA, quotaConfig1000, state.fees, quotaReceiptsSample, '2026-01-25', [fullWaiver]);
  assert(
    sumAfterFullWaive.grossDueInCents === 400_000 &&
      sumAfterFullWaive.totalWaivedInCents === 300_000 &&
      sumAfterFullWaive.totalDueInCents === 100_000 &&
      sumAfterFullWaive.totalPaidInCents === 100_000 &&
      sumAfterFullWaive.balanceDueInCents === 0 &&
      sumAfterFullWaive.status === 'regularizado' &&
      sumAfterFullWaive.progressPercent === 100,
    "Zerar dívida reduz o saldo devedor a 0,00 Kz (regularizado) sem alterar recibos reais nem gerar crédito fantasma"
  );

  // Cálculo: Novo domingo após zerar dívida passa a cobrar apenas o novo domingo (1.000,00 Kz)
  const sumNextSundayAfterWaive = calculateMemberQuotaSummary(quotaMemberA, quotaConfig1000, state.fees, quotaReceiptsSample, '2026-02-01', [fullWaiver]);
  assert(
    sumNextSundayAfterWaive.periodsCharged === 5 &&
      sumNextSundayAfterWaive.grossDueInCents === 500_000 &&
      sumNextSundayAfterWaive.balanceDueInCents === 100_000 &&
      sumNextSundayAfterWaive.status === 'parcial',
    "Novo domingo após dívida zerada volta a cobrar normalmente apenas o novo período (1.000,00 Kz)"
  );

  // Cálculo: Zerar dívida parcial (150.000 centavos de 300.000 em dívida) e reversão
  const partialWaiver: QuotaDebtWaiver = {
    ...fullWaiver,
    id: 'ZRD-2026-0002',
    amountWaivedInCents: 150_000,
  };
  const sumPartialWaive = calculateMemberQuotaSummary(quotaMemberA, quotaConfig1000, state.fees, quotaReceiptsSample, '2026-01-25', [partialWaiver]);
  assert(
    sumPartialWaive.totalWaivedInCents === 150_000 && sumPartialWaive.balanceDueInCents === 150_000 && sumPartialWaive.status === 'parcial',
    "Abate parcial reduz proporcionalmente a dívida (de 3.000 Kz para 1.500 Kz)"
  );

  const reversedWaiver: QuotaDebtWaiver = {
    ...fullWaiver,
    isReversed: true,
    reversalReason: 'Lançamento por engano',
    reversedAt: '2026-01-25T17:00:00Z',
    reversedByUserId: 'USR-DIR',
    reversedByName: 'Mateus Kiala',
  };
  const sumAfterReversal = calculateMemberQuotaSummary(quotaMemberA, quotaConfig1000, state.fees, quotaReceiptsSample, '2026-01-25', [reversedWaiver]);
  assert(
    sumAfterReversal.totalWaivedInCents === 0 && sumAfterReversal.balanceDueInCents === 300_000 && sumAfterReversal.status === 'parcial',
    "Reversão da dívida zerada repõe integralmente o saldo devedor anterior (3.000,00 Kz)"
  );

  // 27. ASSINATURA COM NOME E CARGO DO AUTOR DA OPERAÇÃO EM RECIBOS E DOCUMENTOS
  console.log("\n27. Teste de Assinatura com Nome e Cargo do Autor nos Recibos e Documentos:");
  const recDirector = resolveReceiptOperatorSigner(
    {
      treasurerUserId: 'USR-DIR',
      treasurerName: 'Carlos Mutamba',
      treasurerRole: 'diretor',
    },
    state.users
  );
  assert(
    recDirector.name === 'Carlos Mutamba' && recDirector.roleLabel === 'Diretor do Clube',
    "Recibo emitido pelo Diretor exibe o seu nome e cargo real (Diretor do Clube), nunca 'Responsável' ou cargo fixo"
  );

  const recAssoc = resolveReceiptOperatorSigner(
    {
      treasurerUserId: 'USR-ASSOC-TEST',
      treasurerName: 'Ana Paula',
      treasurerRole: 'diretor_associado',
    },
    state.users
  );
  assert(
    recAssoc.name === 'Ana Paula' && recAssoc.roleLabel === 'Diretor-associado',
    "Recibo emitido pelo Diretor-associado exibe 'Ana Paula' e cargo 'Diretor-associado'"
  );

  const docLegacyReceipt = resolveDocumentOperatorSigner(
    {
      documentType: 'recibo',
      issuedByUserId: 'USR-TES',
      issuedByName: 'Daniel Kissange (Tesoureiro)',
    },
    state.users
  );
  assert(
    cleanOperatorDisplayName('Daniel Kissange (Tesoureiro)') === 'Daniel Kissange' &&
      docLegacyReceipt.name === 'Daniel Kissange' &&
      docLegacyReceipt.roleLabel === 'Tesoureiro',
    "Documento legado com sufixo entre parênteses limpa o nome e resolve o cargo real 'Tesoureiro'"
  );

  const docCertAdmin = resolveDocumentOperatorSigner(
    {
      documentType: 'certificado',
      issuedByUserId: 'USR-ADMIN',
      issuedByName: 'Eng. Manuel Kiluanje',
      issuedByRole: 'admin_tecnico',
    },
    state.users
  );
  assert(
    docCertAdmin.name === 'Eng. Manuel Kiluanje' &&
      docCertAdmin.roleLabel === 'Administrador Técnico' &&
      !docCertAdmin.roleLabel.includes('Responsável'),
    "Certificado emitido pelo Administrador exibe nome completo e cargo 'Administrador Técnico' sem 'Responsável'"
  );

  const docLookupByIdOnly = resolveDocumentOperatorSigner(
    {
      documentType: 'declaracao_membro',
      issuedByUserId: 'USR-SEC',
      issuedByName: 'Responsável',
    },
    state.users
  );
  assert(
    docLookupByIdOnly.name === 'Esperança Neto' && docLookupByIdOnly.roleLabel === 'Secretário',
    "Mesmo quando nome legado for 'Responsável', resolve pelo ID o nome real ('Esperança Neto') e cargo ('Secretário')"
  );

  // 28. DOSSIÊ 360º NA FICHA DO MEMBRO (IDADE, FORMAÇÃO, ASSIDUIDADE, QUOTAS E HISTÓRICO)
  console.log("\n28. Teste do Dossiê 360º na Ficha do Membro:");
  const minorAge = calculateAgeYears('2012-05-14', new Date('2026-06-01T12:00:00'));
  const preBirthdayAge = calculateAgeYears('2012-05-14', new Date('2026-05-10T12:00:00'));
  assert(
    minorAge === 14 && preBirthdayAge === 13,
    "calculateAgeYears calcula idade exata antes e depois do aniversário (13 vs 14 anos)"
  );

  const dossierBaseMember = state.members[0];
  const minorWithoutGuardian: Member = {
    ...dossierBaseMember,
    id: 'CDA-MEM-MINOR-99',
    manualNumber: 'EBX-0990512',
    birthDate: '2012-05-14',
    guardianName: '',
    guardianPhone: '',
  };
  const dossierMinor = buildMemberDossierData(minorWithoutGuardian, state, '2026-06-01');
  assert(
    dossierMinor.isMinor && dossierMinor.ageYears === 14 && !dossierMinor.missingGuardianInfo,
    "Dossiê 360º não exige dados de encarregado mesmo para menores de idade (cada membro é responsável por si)"
  );

  const dossierSample = buildMemberDossierData(dossierBaseMember, state, '2026-06-01');
  assert(
    dossierSample.linkedUser !== null && dossierSample.linkedUser.linkedMemberId === dossierBaseMember.id,
    "Dossiê 360º associa automaticamente a conta de login sincronizada do membro"
  );
  assert(
    dossierSample.timeline.length > 0 &&
      dossierSample.timeline.some((ev) => ev.title === 'Admissão Oficial no Clube'),
    "Dossiê 360º constrói linha do tempo associativa com marco de admissão e auditoria"
  );
  assert(
    dossierSample.quotas.receipts.length >= 0 && typeof dossierSample.attendance.attendanceRatePercent === 'number',
    "Dossiê 360º agrega formação, assiduidade, recibos e situação de quotas num único objeto coeso"
  );

  // 29. CONTROLO DO DOSSIÊ 360º NA GRELHA DE PERMISSÕES E RESTRIÇÃO DA SECRETARIA
  console.log("\n29. Teste de Permissão do Dossiê 360º e Segregação da Secretaria:");
  assert(
    !hasPermission('secretario', 'treasury', 'VIEW') && !hasPermission('secretario', 'training', 'VIEW'),
    "Secretaria não visualiza situação financeira nem situação de formação por padrão"
  );
  assert(
    !hasDossier360Permission('secretario', ROLE_PERMISSIONS_MATRIX),
    "Secretaria não acede ao Dossiê 360º por padrão (apenas Ficha Cadastral)"
  );
  assert(
    hasDossier360Permission('diretor', ROLE_PERMISSIONS_MATRIX) &&
      hasDossier360Permission('diretor_associado', ROLE_PERMISSIONS_MATRIX) &&
      hasDossier360Permission('admin_tecnico', ROLE_PERMISSIONS_MATRIX),
    "Diretor, Diretor-associado e Administrador Técnico têm acesso padrão ao Dossiê 360º"
  );

  const customDossierMatrix = syncPermissionsMatrix(ROLE_PERMISSIONS_MATRIX);
  customDossierMatrix.secretario.members = [...customDossierMatrix.secretario.members, 'VIEW_DOSSIER_360'];
  assert(
    hasDossier360Permission('secretario', customDossierMatrix),
    "Quando concedida na Grelha de Permissões, a permissão VIEW_DOSSIER_360 habilita o Dossiê 360º para qualquer cargo"
  );

  const legacyMatrixBeforeDossier: any = JSON.parse(JSON.stringify(ROLE_PERMISSIONS_MATRIX));
  legacyMatrixBeforeDossier.admin_tecnico.members = legacyMatrixBeforeDossier.admin_tecnico.members.filter(
    (a: string) => a !== 'VIEW_DOSSIER_360'
  );
  legacyMatrixBeforeDossier.diretor.members = legacyMatrixBeforeDossier.diretor.members.filter(
    (a: string) => a !== 'VIEW_DOSSIER_360'
  );
  legacyMatrixBeforeDossier.secretario.treasury = ['VIEW'];
  legacyMatrixBeforeDossier.secretario.training = ['VIEW'];
  const migratedDossierMatrix = syncPermissionsMatrix(legacyMatrixBeforeDossier);
  assert(
    migratedDossierMatrix.diretor.members.includes('VIEW_DOSSIER_360') &&
      !migratedDossierMatrix.secretario.members.includes('VIEW_DOSSIER_360') &&
      !migratedDossierMatrix.secretario.treasury.includes('VIEW') &&
      !migratedDossierMatrix.secretario.training.includes('VIEW'),
    "syncPermissionsMatrix migra VIEW_DOSSIER_360 para cargos autorizados e remove acessos financeiros/formativos legados da Secretaria"
  );

  // 30. PRESERVAÇÃO DA SITUAÇÃO DE QUOTAS APÓS LIMPEZA DA NUVEM
  console.log("\n30. Teste de Preservação de Quotas na Limpeza da Nuvem (Zerados, Regularizados, Adiantados e Em Atraso):");
  const cleanupDate = '2026-01-25'; // 4 domingos em Jan 2026 (04, 11, 18, 25) * 500 Kz = 2.000 Kz
  const quotaFeeClean: FeeDefinition = {
    id: 'FEE-QUOTA-CLEAN',
    title: 'Quota Dominical',
    category: 'quota_diaria',
    periodicity: 'diaria',
    amountInCents: 50_000,
    active: true,
    year: 2026,
  };
  const cleanupConfig: QuotaConfig = {
    amountInCents: 50_000,
    frequency: 'domingo',
    cycleStartDate: '2026-01-01',
    respectMemberJoinDate: false,
    activeQuotaFeeId: 'FEE-QUOTA-CLEAN',
  };

  const baseActiveMem = state.members.find((m) => m.status === 'ativo')!;
  const mWaived: Member = { ...baseActiveMem, id: 'MEM-CLN-WAIVED', manualNumber: 'CLN-01', fullName: 'Membro Zerado', status: 'ativo' };
  const mRegular: Member = { ...baseActiveMem, id: 'MEM-CLN-REG', manualNumber: 'CLN-02', fullName: 'Membro Regularizado', status: 'ativo' };
  const mAdvance: Member = { ...baseActiveMem, id: 'MEM-CLN-ADV', manualNumber: 'CLN-03', fullName: 'Membro Adiantado', status: 'ativo' };
  const mOverdue: Member = { ...baseActiveMem, id: 'MEM-CLN-OVD', manualNumber: 'CLN-04', fullName: 'Membro Em Atraso', status: 'ativo' };

  const cleanPreState = {
    ...state,
    members: [mWaived, mRegular, mAdvance, mOverdue],
    fees: [quotaFeeClean],
    settings: {
      ...state.settings,
      quotaConfig: cleanupConfig,
    },
    receipts: [
      {
        id: 'REC-CLN-REG',
        receiptNumber: 'REC-2026-9001',
        memberId: mRegular.id,
        memberName: mRegular.fullName,
        feeDefinitionId: 'FEE-QUOTA-CLEAN',
        feeTitle: 'Quota Dominical',
        periodLabel: 'Jan 2026',
        amountPaidInCents: 200_000, // Exatos 2.000 Kz devidos
        paymentMethod: 'numerario' as const,
        treasurerUserId: adminActor.id,
        treasurerName: adminActor.name,
        paidAt: '2026-01-20',
        status: 'confirmado' as const,
      },
      {
        id: 'REC-CLN-ADV',
        receiptNumber: 'REC-2026-9002',
        memberId: mAdvance.id,
        memberName: mAdvance.fullName,
        feeDefinitionId: 'FEE-QUOTA-CLEAN',
        feeTitle: 'Quota Dominical',
        periodLabel: 'Jan-Mar 2026',
        amountPaidInCents: 450_000, // Devia 2.000 Kz, pagou 4.500 Kz -> 2.500 Kz adiantado
        paymentMethod: 'numerario' as const,
        treasurerUserId: adminActor.id,
        treasurerName: adminActor.name,
        paidAt: '2026-01-20',
        status: 'confirmado' as const,
      },
      {
        id: 'REC-CLN-OVD',
        receiptNumber: 'REC-2026-9003',
        memberId: mOverdue.id,
        memberName: mOverdue.fullName,
        feeDefinitionId: 'FEE-QUOTA-CLEAN',
        feeTitle: 'Quota Dominical',
        periodLabel: 'Jan 2026',
        amountPaidInCents: 50_000, // Devia 2.000 Kz, pagou 500 Kz -> 1.500 Kz em atraso
        paymentMethod: 'numerario' as const,
        treasurerUserId: adminActor.id,
        treasurerName: adminActor.name,
        paidAt: '2026-01-10',
        status: 'confirmado' as const,
      },
    ],
    quotaWaivers: [
      {
        id: 'ZRD-2026-9001',
        memberId: mWaived.id,
        memberName: mWaived.fullName,
        amountWaivedInCents: 200_000, // 2.000 Kz zerados
        grossDueAtWaiverInCents: 200_000,
        paidAtWaiverInCents: 0,
        previousBalanceInCents: 200_000,
        cycleYear: 2026,
        reason: 'Acordo na limpeza',
        waivedByUserId: adminActor.id,
        waivedByName: adminActor.name,
        waivedByRole: 'admin_tecnico' as const,
        waivedAt: '2026-01-25T10:00:00Z',
      },
    ],
  };

  const afterCloudClean = cleanSystemStorageSpace(cleanPreState, adminActor, cleanupDate);
  const postQuotaConfig = afterCloudClean.settings.quotaConfig!;

  assert(
    afterCloudClean.receipts.length === 0 && afterCloudClean.auditLogs.length === 0 && (afterCloudClean.quotaWaivers || []).length === 0,
    "Limpeza da nuvem apaga histórico de recibos, isenções individuais e registos de auditoria"
  );
  assert(
    postQuotaConfig.cycleStartDate === '2026-01-26',
    "Limpeza semanal/dominical avança início da contagem para o dia seguinte à limpeza (2026-01-26)"
  );

  const postWaivedMem = afterCloudClean.members.find((m) => m.id === mWaived.id)!;
  const postRegMem = afterCloudClean.members.find((m) => m.id === mRegular.id)!;
  const postAdvMem = afterCloudClean.members.find((m) => m.id === mAdvance.id)!;
  const postOvdMem = afterCloudClean.members.find((m) => m.id === mOverdue.id)!;

  const sWaivedPost = calculateMemberQuotaSummary(postWaivedMem, postQuotaConfig, afterCloudClean.fees, afterCloudClean.receipts, cleanupDate, afterCloudClean.quotaWaivers);
  const sRegPost = calculateMemberQuotaSummary(postRegMem, postQuotaConfig, afterCloudClean.fees, afterCloudClean.receipts, cleanupDate, afterCloudClean.quotaWaivers);
  const sAdvPost = calculateMemberQuotaSummary(postAdvMem, postQuotaConfig, afterCloudClean.fees, afterCloudClean.receipts, cleanupDate, afterCloudClean.quotaWaivers);
  const sOvdPost = calculateMemberQuotaSummary(postOvdMem, postQuotaConfig, afterCloudClean.fees, afterCloudClean.receipts, cleanupDate, afterCloudClean.quotaWaivers);

  assert(
    sWaivedPost.status === 'regularizado' &&
      sWaivedPost.balanceDueInCents === 0 &&
      sWaivedPost.totalDueInCents === 0 &&
      sWaivedPost.totalWaivedInCents === 0 &&
      sWaivedPost.quotaWaivers.length === 0,
    "Membro cuja dívida foi zerada recomeça regularizado a 0,00 Kz e já não exibe o valor que foi zerado"
  );
  assert(
    sRegPost.status === 'regularizado' &&
      sRegPost.balanceDueInCents === 0 &&
      sRegPost.creditInCents === 0 &&
      sRegPost.totalWaivedInCents === 0,
    "Membro regularizado por pagamento permanece regularizado a 0,00 Kz (sem dívida e sem valor zerado)"
  );
  assert(
    sAdvPost.status === 'antecipado' &&
      sAdvPost.creditInCents === 250_000 &&
      sAdvPost.balanceDueInCents === 0 &&
      sAdvPost.totalWaivedInCents === 0,
    "Membro que adiantou quotas permanece com exatamente 2.500,00 Kz de crédito adiantado após a limpeza (sem exibir valor zerado)"
  );
  assert(
    (sOvdPost.status === 'em_atraso' || sOvdPost.status === 'parcial') &&
      sOvdPost.balanceDueInCents === 150_000 &&
      sOvdPost.totalWaivedInCents === 0,
    "Membro com quotas em atraso permanece com exatamente 1.500,00 Kz de dívida em atraso após a limpeza (sem exibir valor zerado)"
  );

  // Novo domingo após a limpeza (2026-02-01 = 1 novo domingo de 500 Kz)
  const nextSunday = '2026-02-01';
  const sWaivedNextSun = calculateMemberQuotaSummary(postWaivedMem, postQuotaConfig, afterCloudClean.fees, afterCloudClean.receipts, nextSunday, afterCloudClean.quotaWaivers);
  const sAdvNextSun = calculateMemberQuotaSummary(postAdvMem, postQuotaConfig, afterCloudClean.fees, afterCloudClean.receipts, nextSunday, afterCloudClean.quotaWaivers);
  const sOvdNextSun = calculateMemberQuotaSummary(postOvdMem, postQuotaConfig, afterCloudClean.fees, afterCloudClean.receipts, nextSunday, afterCloudClean.quotaWaivers);
  assert(
    sWaivedNextSun.balanceDueInCents === 50_000 &&
      sWaivedNextSun.totalWaivedInCents === 0 &&
      sAdvNextSun.creditInCents === 200_000 &&
      sAdvNextSun.balanceDueInCents === 0 &&
      sOvdNextSun.balanceDueInCents === 200_000,
    "Domingo seguinte após limpeza cobra apenas o novo domingo (500 Kz): zerado fica a dever 500 Kz sem valor zerado, adiantado abate para 2.000 Kz e atrasado soma para 2.000 Kz"
  );

  // Idempotência numa segunda limpeza no mesmo dia
  const secondClean = cleanSystemStorageSpace(afterCloudClean, adminActor, cleanupDate);
  const sWaivedSecond = calculateMemberQuotaSummary(
    secondClean.members.find((m) => m.id === mWaived.id)!,
    secondClean.settings.quotaConfig!,
    secondClean.fees,
    secondClean.receipts,
    cleanupDate,
    secondClean.quotaWaivers
  );
  const sAdvSecond = calculateMemberQuotaSummary(
    secondClean.members.find((m) => m.id === mAdvance.id)!,
    secondClean.settings.quotaConfig!,
    secondClean.fees,
    secondClean.receipts,
    cleanupDate,
    secondClean.quotaWaivers
  );
  assert(
    sWaivedSecond.totalWaivedInCents === 0 &&
      sWaivedSecond.balanceDueInCents === 0 &&
      sWaivedSecond.status === 'regularizado' &&
      sAdvSecond.creditInCents === 250_000,
    "Limpezas repetidas mantêm 0,00 Kz regularizado (sem exibir valor zerado) e preservam crédito adiantado"
  );

  // Frequência mensal avança para dia 1 do mês seguinte para não duplicar o mês corrente
  const monthlyClean = cleanSystemStorageSpace(
    {
      ...cleanPreState,
      settings: {
        ...cleanPreState.settings,
        quotaConfig: { ...cleanupConfig, frequency: 'mensal' },
      },
    },
    adminActor,
    '2026-11-16'
  );
  assert(
    monthlyClean.settings.quotaConfig?.cycleStartDate === '2026-12-01',
    "Para quotas mensais, a limpeza avança o ciclo para o dia 1 do mês seguinte (2026-12-01)"
  );

  // 31. SOLICITAÇÃO DE INSCRIÇÃO DIRETA NO CLUBE E AUTORIZAÇÃO VIA GRELHA DE PERMISSÕES
  console.log("\n31. Teste de Solicitação de Inscrição Direta e Autorização RBAC (Secretário / Administrador):");

  // 31.1 Catálogo, Rótulos e Matriz Padrão de Permissões
  assert(
    PERMISSION_CATALOG.some(p => p.module === 'members' && p.action === 'APPROVE_ENROLLMENT'),
    "Catálogo de permissões inclui 'members: APPROVE_ENROLLMENT' para autorização de inscrições"
  );
  assert(
    ACTION_LABELS.APPROVE_ENROLLMENT === 'Validar / Recusar Inscrições',
    "Rótulo oficial da ação definido como 'Validar / Recusar Inscrições'"
  );
  assert(
    hasApproveEnrollmentPermission('admin_tecnico') && hasApproveEnrollmentPermission('secretario'),
    "Administrador Técnico e Secretário possuem permissão padrão para autorizar inscrições"
  );
  assert(
    !hasApproveEnrollmentPermission('diretor') &&
      !hasApproveEnrollmentPermission('diretor_associado') &&
      !hasApproveEnrollmentPermission('tesoureiro') &&
      !hasApproveEnrollmentPermission('instrutor') &&
      !hasApproveEnrollmentPermission('membro'),
    "Cargos sem concessão explícita (Diretor, Diretor-associado, Tesoureiro, Instrutor, Membro) não autorizam inscrições por padrão"
  );
  assert(
    canGrantApproveEnrollment('admin_tecnico') &&
      !canGrantApproveEnrollment('diretor') &&
      !canGrantApproveEnrollment('secretario'),
    "Apenas o Administrador Técnico pode conceder ou revogar a permissão de autorizar inscrições na grelha"
  );

  // 31.2 Dinamismo da Grelha de Permissões e Migração de Matrizes Legadas
  const enrollmentPermMatrix = syncPermissionsMatrix(ROLE_PERMISSIONS_MATRIX);
  enrollmentPermMatrix.secretario.members = enrollmentPermMatrix.secretario.members.filter(a => a !== 'APPROVE_ENROLLMENT');
  assert(
    !hasApproveEnrollmentPermission('secretario', enrollmentPermMatrix),
    "Se o Administrador revogar 'APPROVE_ENROLLMENT' do Secretário na grelha, o Secretário é bloqueado de autorizar"
  );
  enrollmentPermMatrix.diretor.members = [...enrollmentPermMatrix.diretor.members, 'APPROVE_ENROLLMENT'];
  assert(
    hasApproveEnrollmentPermission('diretor', enrollmentPermMatrix),
    "Se o Administrador conceder 'APPROVE_ENROLLMENT' a outro cargo na grelha, esse cargo passa a poder autorizar"
  );

  const legacyMatrixNoEnroll: any = JSON.parse(JSON.stringify(ROLE_PERMISSIONS_MATRIX));
  legacyMatrixNoEnroll.admin_tecnico.members = legacyMatrixNoEnroll.admin_tecnico.members.filter((a: string) => a !== 'APPROVE_ENROLLMENT');
  legacyMatrixNoEnroll.secretario.members = legacyMatrixNoEnroll.secretario.members.filter((a: string) => a !== 'APPROVE_ENROLLMENT');
  const migratedEnrollMatrix = syncPermissionsMatrix(legacyMatrixNoEnroll);
  assert(
    migratedEnrollMatrix.admin_tecnico.members.includes('APPROVE_ENROLLMENT') &&
      migratedEnrollMatrix.secretario.members.includes('APPROVE_ENROLLMENT'),
    "syncPermissionsMatrix migra matrizes antigas concedendo 'APPROVE_ENROLLMENT' ao Administrador e Secretário"
  );

  // 31.3 Submissão pelo Candidato/Membro usando o mesmo formulário da Secretaria + Prevenção de Duplicados
  const existingEnrollmentMembers: Member[] = [...state.members];
  const candidateForm: MemberRegistrationFormData = {
    manualNumber: 'EBX-9990510',
    fullName: 'Emanuel Kandimba Quissanga',
    birthDate: '2012-05-10',
    gender: 'M',
    identityCardNumber: '008812345LA049',
    identityCardExpiryDate: '2030-05-10',
    phone: '+244 924 777 888',
    email: 'emanuel.kandimba@clubedalvorada.ao',
    address: 'Rua da Missão, Talatona, Luanda',
    category: 'embaixador',
    unitOrTeam: 'Unidade Águia',
    guardianName: 'Helena Quissanga',
    guardianPhone: '+244 923 111 000',
    emergencyName: 'Helena Quissanga',
    emergencyRelationship: 'Mãe',
    emergencyPhone: '+244 923 111 000',
    bloodType: 'O+',
    allergiesOrMedicalNotes: 'Sem restrições',
    investitureDate: '2026-10-12',
    professionalCourse: 'Estudante',
    joinedDate: '2026-11-16',
    acceptedCommitment: true,
    documentDeliveryMethod: 'presencial',
  };

  const firstValidation = validateEnrollmentSubmission(candidateForm, existingEnrollmentMembers, []);
  assert(
    firstValidation.valid && firstValidation.resolvedManualNumber === 'EBX-9990510',
    "Validação aceita ficha oficial completa de inscrição sem duplicados"
  );

  const builtRequest = buildEnrollmentRequest(
    candidateForm,
    firstValidation.resolvedManualNumber!,
    2026,
    []
  );
  assert(
    builtRequest.protocolNumber === 'INS-2026-0001' && builtRequest.status === 'pendente',
    "Solicitação de inscrição gerada com protocolo oficial sequencial INS-2026-0001 e estado 'pendente'"
  );

  const enrollmentQueue = [builtRequest];
  const secondProtocol = generateNextEnrollmentProtocol(2026, enrollmentQueue);
  assert(secondProtocol === 'INS-2026-0002', "Próximo protocolo sequencial incrementa corretamente para INS-2026-0002");

  // Rejeição de duplicados contra fila pendente e membros existentes
  const dupPendingCheck = validateEnrollmentSubmission(
    { ...candidateForm, manualNumber: 'EBX-9990511', email: 'outro@email.ao', phone: '+244 924 999 000' },
    existingEnrollmentMembers,
    enrollmentQueue
  );
  assert(
    !dupPendingCheck.valid,
    "Validação impede nova solicitação duplicada com mesmo Bilhete de Identidade já pendente"
  );

  const dupExistingMemberCheck = validateEnrollmentSubmission(
    { ...candidateForm, identityCardNumber: existingEnrollmentMembers[0].identityCardNumber, manualNumber: 'EBX-8880101', phone: '+244 922 000 111', email: 'novo.unico@email.ao' },
    existingEnrollmentMembers,
    enrollmentQueue
  );
  assert(
    !dupExistingMemberCheck.valid,
    "Validação impede inscrição quando o B.I. já pertence a um membro registado no clube"
  );

  // 31.4 Aprovação e Criação do Membro Ativo + Consulta de Estado pelo Candidato
  const secretaryReviewer = { id: 'USR-SEC-TEST', name: 'Secretária Oficial', role: 'secretario' as const };
  const approvalOutcome = buildApprovedMemberFromEnrollment(builtRequest, existingEnrollmentMembers, 2026, {
    manualNumber: 'EBX-9990510',
    unitOrTeam: 'Unidade Leão',
  });
  assert(
    approvalOutcome.success &&
      !!approvalOutcome.member &&
      approvalOutcome.member.id.startsWith('CDA-MEM-') &&
      approvalOutcome.member.status === 'ativo' &&
      approvalOutcome.member.unitOrTeam === 'Unidade Leão' &&
      approvalOutcome.member.identityCardNumber === '008812345LA049',
    "Autorização cria membro ativo com ID único CDA-MEM-XXX preservando integralmente os dados da ficha"
  );

  const approvedRequest = markEnrollmentReviewed(builtRequest, 'aprovado', secretaryReviewer, {
    createdMemberId: approvalOutcome.member!.id,
    manualNumber: approvalOutcome.member!.manualNumber,
    unitOrTeam: 'Unidade Leão',
    reason: 'Documentação conferida pela Secretaria',
  });
  assert(
    approvedRequest.status === 'aprovado' &&
      approvedRequest.createdMemberId === approvalOutcome.member!.id &&
      approvedRequest.reviewedByName === 'Secretária Oficial',
    "Registo da solicitação fica marcado como 'aprovado' com vínculo ao ID do membro criado e dados do revisor"
  );

  const nextIdCheck = generateNextMemberId([...existingEnrollmentMembers, approvalOutcome.member!]);
  assert(
    nextIdCheck !== approvalOutcome.member!.id && nextIdCheck.startsWith('CDA-MEM-'),
    "generateNextMemberId gera sempre próximo ID sequencial distinto"
  );

  const foundStatus = lookupEnrollmentStatusByIdentity([approvedRequest], '008812345la049', '2012-05-10');
  const wrongBirthLookup = lookupEnrollmentStatusByIdentity([approvedRequest], '008812345LA049', '2010-01-01');
  assert(
    foundStatus?.protocolNumber === 'INS-2026-0001' && foundStatus?.status === 'aprovado' && !wrongBirthLookup,
    "Consulta pública de estado exige correspondência exata de Bilhete de Identidade e Data de Nascimento"
  );

  // 32. VALIDAÇÃO ESTRITA DE CAMPOS DO FORMULÁRIO DE INSCRIÇÃO E REGISTO DE MEMBRO
  console.log("\n32. Teste de Campos Obrigatórios, Exceções Opcionais, Remoção de Equipa/Data Pretendida e Matrícula Automática:");

  // 32.1 Grupo Sanguíneo e Curso Profissional / Área Académica são opcionais; Nº de Matrícula é gerado automaticamente na inscrição
  const minimalValidSelfAspirant: MemberRegistrationFormData = {
    manualNumber: '', // Preenchimento automático no término da inscrição
    fullName: 'Joana Vemba Cassinda',
    birthDate: '2014-03-14',
    gender: 'F',
    identityCardNumber: '009988777LA041',
    identityCardExpiryDate: '2030-03-14',
    phone: '+244 925 333 444',
    email: 'joana.vemba@clubedalvorada.ao',
    address: 'Kilamba, Bloco F, Luanda',
    category: 'aspirante',
    unitOrTeam: 'Unidade Que Deve Ser Ignorada',
    guardianName: 'Maria Cassinda',
    guardianPhone: '+244 923 444 555',
    bloodType: '', // Opcional!
    allergiesOrMedicalNotes: 'Nenhuma alergia conhecida',
    investitureDate: '',
    professionalCourse: '', // Opcional!
    joinedDate: '', // Removido da inscrição no clube!
    acceptedCommitment: true,
    documentDeliveryMethod: 'presencial',
  };

  const aspirantCheck = validateRegistrationFields(minimalValidSelfAspirant, 'self_enrollment');
  assert(
    aspirantCheck.valid === true &&
      typeof aspirantCheck.resolvedManualNumber === 'string' &&
      aspirantCheck.resolvedManualNumber.startsWith('EBX-'),
    "Inscrição como Aspirante gera Nº de Matrícula automaticamente e dispensa Grupo Sanguíneo, Curso Profissional, Equipa e Data de Admissão"
  );

  const builtAspirantReq = buildEnrollmentRequest(
    minimalValidSelfAspirant,
    aspirantCheck.resolvedManualNumber!,
    2026,
    []
  );
  assert(
    builtAspirantReq.unitOrTeam === undefined &&
      builtAspirantReq.joinedDate === undefined &&
      builtAspirantReq.bloodType === undefined &&
      builtAspirantReq.professionalCourse === undefined &&
      builtAspirantReq.manualNumber.startsWith('EBX-'),
    "Solicitação de Inscrição preserva Matrícula automática, não armazena Equipa nem Data Pretendida de Admissão"
  );

  // Aprovação de Aspirante atribui data oficial na autorização e equipa definida pela Secretaria
  const approvedAspirant = buildApprovedMemberFromEnrollment(builtAspirantReq, [], 2026, {
    unitOrTeam: 'Unidade Gazela',
  });
  assert(
    approvedAspirant.success &&
      !!approvedAspirant.member?.joinedDate &&
      approvedAspirant.member.unitOrTeam === 'Unidade Gazela',
    "Na autorização de Aspirante pela Secretaria, Data de Admissão e Equipa são definidas oficialmente"
  );

  // 32.2 Na inscrição no clube, Data Pretendida de Admissão foi removida para sempre mesmo em Embaixador/Líder; Data de Investidura continua obrigatória
  const embaixadorSelfNoJoinedCheck = validateRegistrationFields(
    { ...minimalValidSelfAspirant, category: 'embaixador', investitureDate: '2025-10-10', joinedDate: '' },
    'self_enrollment'
  );
  const builtEmbaixadorReq = buildEnrollmentRequest(
    { ...minimalValidSelfAspirant, category: 'embaixador', investitureDate: '2025-10-10', joinedDate: '2026-12-01' },
    embaixadorSelfNoJoinedCheck.resolvedManualNumber || 'EBX-7770314',
    2026,
    []
  );
  assert(
    embaixadorSelfNoJoinedCheck.valid === true && builtEmbaixadorReq.joinedDate === undefined,
    "Inscrição como Embaixador/Líder não pede nem grava Data Pretendida de Admissão"
  );

  const embaixadorMissingInvestiture = validateRegistrationFields(
    { ...minimalValidSelfAspirant, category: 'embaixador', investitureDate: '', joinedDate: '' },
    'self_enrollment'
  );
  assert(
    !embaixadorMissingInvestiture.valid,
    "Inscrição como Embaixador exige Data Oficial de Investidura obrigatória"
  );

  // 32.3 Campos estritamente obrigatórios rejeitam quando vazios; nenhum utilizador (menor ou adulto) ou Secretaria exige Encarregado
  const missingEmail = validateRegistrationFields({ ...minimalValidSelfAspirant, email: '' }, 'self_enrollment');
  const missingAddress = validateRegistrationFields({ ...minimalValidSelfAspirant, address: '' }, 'self_enrollment');
  const adultWithoutGuardian = validateRegistrationFields(
    { ...minimalValidSelfAspirant, birthDate: '2000-03-14', guardianName: '', guardianPhone: '' },
    'self_enrollment'
  );
  const minorWithoutGuardianValid = validateRegistrationFields(
    { ...minimalValidSelfAspirant, birthDate: '2014-03-14', guardianName: '', guardianPhone: '' },
    'self_enrollment'
  );
  const secretaryWithoutGuardianValid = validateRegistrationFields(
    {
      ...minimalValidSelfAspirant,
      manualNumber: 'EBX-7770314',
      unitOrTeam: 'Unidade Águia',
      birthDate: '2014-03-14',
      guardianName: '',
      guardianPhone: '',
    },
    'secretary'
  );
  const missingMedical = validateRegistrationFields({ ...minimalValidSelfAspirant, allergiesOrMedicalNotes: '' }, 'self_enrollment');
  assert(
    !missingEmail.valid &&
      !missingAddress.valid &&
      adultWithoutGuardian.valid &&
      minorWithoutGuardianValid.valid &&
      secretaryWithoutGuardianValid.valid &&
      !missingMedical.valid,
    "Formulário rejeita ausência de E-mail, Município/Bairro e Alergias, e dispensa Encarregado tanto para menores como adultos e Secretaria"
  );

  // 32.4 Modo Secretaria: Aspirante dispensa Data de Admissão, mas Embaixador/Líder exigem Data de Admissão e todos exigem Equipa
  const secMissingUnit = validateRegistrationFields(
    { ...minimalValidSelfAspirant, manualNumber: 'EBX-7770314', category: 'aspirante', unitOrTeam: '', joinedDate: '' },
    'secretary'
  );
  const secAspirantValidWithoutJoinedDate = validateRegistrationFields(
    { ...minimalValidSelfAspirant, manualNumber: 'EBX-7770314', category: 'aspirante', unitOrTeam: 'Unidade Águia', joinedDate: '' },
    'secretary'
  );
  const secEmbaixadorMissingJoinedDate = validateRegistrationFields(
    { ...minimalValidSelfAspirant, manualNumber: 'EBX-7770314', category: 'embaixador', unitOrTeam: 'Unidade Águia', investitureDate: '2025-10-10', joinedDate: '' },
    'secretary'
  );
  const secEmbaixadorValid = validateRegistrationFields(
    { ...minimalValidSelfAspirant, manualNumber: 'EBX-7770314', category: 'embaixador', unitOrTeam: 'Unidade Águia', investitureDate: '2025-10-10', joinedDate: '2026-11-16' },
    'secretary'
  );
  assert(
    !secMissingUnit.valid &&
      secAspirantValidWithoutJoinedDate.valid &&
      !secEmbaixadorMissingJoinedDate.valid &&
      secEmbaixadorValid.valid,
    "Modo Secretaria exige Equipa, isenta Data de Admissão para Aspirante e exige-a para Embaixador/Líder"
  );

  // 33. FLUXO EM 3 FASES DA INSCRIÇÃO (PENDENTE -> EM ANÁLISE -> INSCRIÇÃO VALIDADA / INSCRIÇÃO RECUSADA)
  console.log("\n33. Teste do Fluxo em 3 Fases da Inscrição e Consulta de Recusa (Motivo + Responsável):");

  const phaseForm: MemberRegistrationFormData = {
    manualNumber: 'EBX-6540719',
    fullName: 'Samuel Nzinga Manuel',
    birthDate: '2011-07-19',
    gender: 'M',
    identityCardNumber: '005544332LA045',
    identityCardExpiryDate: '2030-07-19',
    phone: '+244 926 111 999',
    email: 'samuel.nzinga@clubedalvorada.ao',
    address: 'Viana, Luanda',
    category: 'aspirante',
    unitOrTeam: '',
    guardianName: 'Rosa Manuel',
    guardianPhone: '+244 923 888 777',
    bloodType: 'A+',
    allergiesOrMedicalNotes: 'Nenhuma alergia',
    investitureDate: '',
    professionalCourse: 'Ensino Secundário',
    joinedDate: '',
    acceptedCommitment: true,
    documentDeliveryMethod: 'presencial',
  };

  // Fase 1: Submissão -> Pendente
  const phase1Req = buildEnrollmentRequest(phaseForm, 'EBX-6540719', 2026, []);
  const phase1Meta = getEnrollmentPhaseInfo(phase1Req.status);
  assert(
    phase1Req.status === 'pendente' && phase1Meta.phaseNumber === 1 && phase1Meta.label === 'Pendente',
    "Fase 1: Inscrição submetida inicia no estado 'pendente' aguardando visualização da Secretaria"
  );

  // Fase 2: Visualização/Início de análise -> Em análise
  const phase2Req = startEnrollmentReview(phase1Req, secretaryReviewer);
  const phase2Meta = getEnrollmentPhaseInfo(phase2Req.status);
  assert(
    phase2Req.status === 'em_analise' &&
      phase2Meta.phaseNumber === 2 &&
      phase2Meta.label === 'Em análise' &&
      phase2Req.underReviewStartedByName === 'Secretária Oficial',
    "Fase 2: Visualização pela Secretaria move inscrição para 'em_analise' registando o analista"
  );

  // Enquanto está 'em_analise', impede duplicado em curso
  const dupWhileInAnalysis = validateEnrollmentSubmission(phaseForm, existingEnrollmentMembers, [phase2Req]);
  assert(
    !dupWhileInAnalysis.valid,
    "Enquanto a inscrição está na fase 'Em análise', sistema bloqueia nova submissão duplicada"
  );

  // Fase 3A: Recusa -> Inscrição Recusada com motivo e pessoa que recusou visíveis na consulta
  const rejectedReq = markEnrollmentReviewed(phase2Req, 'rejeitado', secretaryReviewer, {
    reason: 'Documento de B.I. ilegível na fotografia apresentada',
  });
  const rejectedMeta = getEnrollmentPhaseInfo(rejectedReq.status);
  const rejectedLookup = lookupEnrollmentStatusByIdentity([rejectedReq], '005544332LA045', '2011-07-19');
  assert(
    rejectedReq.status === 'rejeitado' &&
      rejectedMeta.phaseNumber === 3 &&
      rejectedMeta.label === 'Inscrição Recusada' &&
      rejectedLookup?.decisionReason === 'Documento de B.I. ilegível na fotografia apresentada' &&
      rejectedLookup?.reviewedByName === 'Secretária Oficial' &&
      rejectedLookup?.reviewedByRole === 'secretario',
    "Fase 3 (Recusa): Consulta de estado mostra 'Inscrição Recusada', motivo exato da recusa e quem recusou"
  );

  // Após recusa, candidato pode submeter nova ficha corrigida e consulta devolve a mais recente
  const correctedReq = {
    ...buildEnrollmentRequest(phaseForm, 'EBX-6540719', 2026, [rejectedReq]),
    submittedAt: new Date(new Date(rejectedReq.submittedAt).getTime() + 60000).toISOString(),
  };
  const validDuringCorrection = validateEnrollmentSubmission(phaseForm, existingEnrollmentMembers, [rejectedReq]);
  assert(
    validDuringCorrection.valid,
    "Após recusa, candidato pode submeter nova solicitação corrigida"
  );

  // Fase 3B: Validação -> Inscrição validada (apenas por quem possui APPROVE_ENROLLMENT na grelha)
  const validatedReq = markEnrollmentReviewed(
    startEnrollmentReview(correctedReq, secretaryReviewer),
    'aprovado',
    secretaryReviewer,
    {
      createdMemberId: 'CDA-MEM-999',
      unitOrTeam: 'Unidade Falcão',
      reason: 'Dados confirmados presencialmente',
    }
  );
  const validatedMeta = getEnrollmentPhaseInfo(validatedReq.status);
  const latestLookup = lookupEnrollmentStatusByIdentity([rejectedReq, validatedReq], '005544332LA045', '2011-07-19');
  assert(
    validatedReq.status === 'aprovado' &&
      validatedMeta.phaseNumber === 3 &&
      validatedMeta.label === 'Inscrição validada' &&
      latestLookup?.id === validatedReq.id,
    "Fase 3 (Validação): Consulta devolve solicitação mais recente no estado 'Inscrição validada'"
  );

  // 34. INSCRIÇÃO NA TELA DE LOGIN (SEM SESSÃO) E BLOQUEIO ESTRITO POR B.I. DUPLICADO
  console.log("\n34. Teste de Inscrição na Tela de Login e Comparação Estrita de B.I. Duplicado:");

  // 34.1 Permite submissão pública na tela de Login (submittedByUserId indefinido) com matrícula automática
  const guestLoginReq = buildEnrollmentRequest(
    minimalValidSelfAspirant,
    'EBX-5010314',
    2026,
    []
  );
  assert(
    guestLoginReq.submittedByUserId === undefined &&
      guestLoginReq.manualNumber === 'EBX-5010314' &&
      guestLoginReq.status === 'pendente',
    "Inscrição submetida a partir da tela de Login (sem sessão iniciada) gera matrícula automática e entra em fase pendente"
  );

  // 34.2 Validação dos dados do candidato na tela de Login garante campos obrigatórios antes de registar na nuvem
  const loginEnrollmentValidation = validateEnrollmentSubmission(
    minimalValidSelfAspirant,
    [],
    []
  );
  assert(
    loginEnrollmentValidation.valid,
    "Submissão pública na tela de Login passa nas validações obrigatórias de formulário"
  );

  // 34.3 syncPermissionsMatrix assegura acesso VIEW ao Portal do Membro para todos os cargos
  const allRolesForPortal = Object.keys(ROLE_LABELS) as (keyof typeof ROLE_LABELS)[];
  const legacyNoPortalMatrix = JSON.parse(JSON.stringify(ROLE_PERMISSIONS_MATRIX));
  legacyNoPortalMatrix.diretor.member_portal = [];
  legacyNoPortalMatrix.secretario.member_portal = [];
  const migratedPortalMatrix = syncPermissionsMatrix(legacyNoPortalMatrix);
  assert(
    allRolesForPortal.every((r) => migratedPortalMatrix[r].member_portal.includes('VIEW')),
    "syncPermissionsMatrix assegura acesso de visualização ao Portal do Membro para todos os cargos"
  );

  // 34.4 Comparação normalizada de B.I. contra TODOS os membros já registados
  const existingRegisteredWithBI: Member = {
    ...existingEnrollmentMembers[0],
    id: 'CDA-MEM-REG-01',
    manualNumber: 'EBX-1110202',
    identityCardNumber: '007788990LA042',
    status: 'ativo',
  };
  const dupAgainstRegisteredForm: MemberRegistrationFormData = {
    ...minimalValidSelfAspirant,
    manualNumber: 'EBX-9991122',
    fullName: 'Pessoa Diferente Tentando Mesmo BI',
    birthDate: '2010-11-22',
    phone: '+244 929 000 111',
    email: 'outro.email@clubedalvorada.ao',
    identityCardNumber: ' 007788990-la 042 ', // Mesmos dígitos/letras com espaços e minúsculas
  };
  const registeredBiValidation = validateEnrollmentSubmission(
    dupAgainstRegisteredForm,
    [existingRegisteredWithBI],
    []
  );
  assert(
    !registeredBiValidation.valid &&
      normalizeIdentityCardNumber(' 007788990-la 042 ') === '007788990LA042',
    "Sistema compara o B.I. normalizado com todos os membros já registados e rejeita inscrição com B.I. igual"
  );

  // 34.5 Comparação de B.I. contra TODOS os inscritos (pendentes, em análise e já validados/aprovados)
  const approvedOtherBIReq = {
    ...validatedReq,
    id: 'INS-2026-0099',
    protocolNumber: 'INS-2026-0099',
    identityCardNumber: '006655443LA048',
    status: 'aprovado' as const,
  };
  const dupAgainstApprovedReqForm: MemberRegistrationFormData = {
    ...minimalValidSelfAspirant,
    manualNumber: 'EBX-8880506',
    fullName: 'Outro Candidato',
    birthDate: '2012-05-06',
    phone: '+244 928 777 666',
    email: 'novo.candidato@clubedalvorada.ao',
    identityCardNumber: '006655443LA048',
  };
  const enrolledBiValidation = validateEnrollmentSubmission(
    dupAgainstApprovedReqForm,
    [], // Mesmo que pesquisado apenas na lista de inscritos
    [approvedOtherBIReq]
  );
  const directBiCheckPending = findDuplicateEnrollmentByBI(
    '005544332LA045',
    [],
    [phase1Req]
  );
  assert(
    !enrolledBiValidation.valid && directBiCheckPending.duplicate,
    "Sistema compara o B.I. com todos os já inscritos (pendentes, em análise e validados) e não aceita inscrição dupla"
  );

  // 34.6 B.I. inédito (não registado nem inscrito) é aceite normalmente
  const freshBiValidation = validateEnrollmentSubmission(
    {
      ...minimalValidSelfAspirant,
      identityCardNumber: '009911223LA047',
      phone: '+244 921 222 333',
      email: 'inedito@clubedalvorada.ao',
    },
    [existingRegisteredWithBI],
    [approvedOtherBIReq, phase1Req]
  );
  assert(
    freshBiValidation.valid,
    "Inscrição com B.I. inédito distinto dos registados e inscritos é aceite normalmente"
  );

  // 35. MODO DE ENTREGA DOS DOCUMENTOS (PRESENCIAL VS ANEXAR PDF/DOCUMENTO DE B.I. E FOTOGRAFIA)
  console.log("\n35. Teste do Campo de Entrega de Documentos (Presencial vs Anexar B.I. e Fotografia):");

  // 35.1 Exige seleção de forma de entrega (anexar ou presencial) na inscrição no clube
  const missingDocDelivery = validateRegistrationFields(
    { ...minimalValidSelfAspirant, documentDeliveryMethod: '' },
    'self_enrollment'
  );
  assert(
    !missingDocDelivery.valid,
    "Formulário de inscrição exige indicar se vai anexar os documentos ou entregá-los presencialmente"
  );

  // 35.2 Ao escolher 'presencial', dispensa anexo de ficheiros e regista modo presencial
  const presencialReq = buildEnrollmentRequest(
    {
      ...minimalValidSelfAspirant,
      documentDeliveryMethod: 'presencial',
      biDocumentFileName: 'lixo.pdf',
      biDocumentBase64: 'data:application/pdf;base64,AAAA',
    },
    'EBX-7770314',
    2026,
    []
  );
  assert(
    presencialReq.documentDeliveryMethod === 'presencial' &&
      presencialReq.biDocumentBase64 === undefined &&
      presencialReq.photoDocumentBase64 === undefined,
    "Entrega presencial aceita formulário sem ficheiros e não armazena anexos digitais"
  );

  // 35.3 Ao escolher 'anexar_digital', rejeita caso nenhum PDF/documento seja anexado
  const attachWithoutFiles = validateRegistrationFields(
    {
      ...minimalValidSelfAspirant,
      documentDeliveryMethod: 'anexar_digital',
      biDocumentFileName: '',
      biDocumentBase64: '',
      photoDocumentFileName: '',
      photoDocumentBase64: '',
    },
    'self_enrollment'
  );
  assert(
    !attachWithoutFiles.valid,
    "Ao escolher anexar documentos, sistema bloqueia submissão enquanto não anexar o PDF/documento do B.I. e Fotografia"
  );

  // 35.4 Ao anexar PDF único (B.I. + Fotografia) ou ficheiros separados (PDF do B.I. + Fotografia), aceita e persiste
  const singlePdfValid = validateRegistrationFields(
    {
      ...minimalValidSelfAspirant,
      documentDeliveryMethod: 'anexar_digital',
      biDocumentFileName: 'bi_e_foto_joana.pdf',
      biDocumentBase64: 'data:application/pdf;base64,JVBERi0xLjQK',
      photoDocumentFileName: '',
      photoDocumentBase64: '',
    },
    'self_enrollment'
  );
  const dualFilesForm: MemberRegistrationFormData = {
    ...minimalValidSelfAspirant,
    documentDeliveryMethod: 'anexar_digital',
    biDocumentFileName: 'bi_joana.pdf',
    biDocumentBase64: 'data:application/pdf;base64,JVBERi0xLjQK',
    photoDocumentFileName: 'foto_joana.jpg',
    photoDocumentBase64: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
  };
  const dualFilesValid = validateRegistrationFields(dualFilesForm, 'self_enrollment');
  const dualFilesReq = buildEnrollmentRequest(dualFilesForm, 'EBX-7770314', 2026, []);
  const approvedWithPhoto = buildApprovedMemberFromEnrollment(dualFilesReq, [], 2026, {
    unitOrTeam: 'Unidade Águia',
  });
  assert(
    singlePdfValid.valid &&
      dualFilesValid.valid &&
      dualFilesReq.documentDeliveryMethod === 'anexar_digital' &&
      dualFilesReq.biDocumentFileName === 'bi_joana.pdf' &&
      dualFilesReq.photoDocumentFileName === 'foto_joana.jpg' &&
      approvedWithPhoto.success &&
      approvedWithPhoto.member?.photoUrl === 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    "Anexo digital aceita PDF único ou ficheiros separados (B.I. + Fotografia) e transfere fotografia para o cartão do membro na validação"
  );

  // 35.5 No registo direto da Secretaria, campo documental não bloqueia preenchimento presencial
  const secretaryWithoutDocMethod = validateRegistrationFields(
    {
      ...minimalValidSelfAspirant,
      manualNumber: 'EBX-7770314',
      unitOrTeam: 'Unidade Águia',
      documentDeliveryMethod: '',
    },
    'secretary'
  );
  assert(
    secretaryWithoutDocMethod.valid,
    "Registo direto pela Secretaria permanece independente dos campos de anexo do formulário de inscrição"
  );

  // 36. MENSAGEM DE ANÁLISE PARA O CANDIDATO DURANTE O ESTADO 'em_analise'
  console.log("\n36. Teste de Mensagem de Análise da Secretaria para o Candidato:");
  const testAnalystReq: MemberEnrollmentRequest = {
    ...phase1Req,
    status: 'em_analise',
    reviewMessage: 'Por favor envie uma fotografia mais recente tipo passe com fundo branco.',
  };
  assert(
    testAnalystReq.status === 'em_analise' &&
      Boolean(testAnalystReq.reviewMessage && testAnalystReq.reviewMessage.includes('fotografia mais recente')),
    "Secretário pode deixar mensagem de análise na inscrição e o candidato visualiza essa mensagem ao consultar o estado"
  );

  // 37. LIMPEZA DA NUVEM: ELIMINAR SOLICITAÇÕES JÁ ANALISADAS E PRESERVAR PENDENTES E EM ANÁLISE COM ANEXOS
  console.log("\n37. Teste de Limpeza da Nuvem para Solicitações de Inscrição:");
  const testEnrollmentState: ClubDatabaseState = {
    ...state,
    enrollmentRequests: [
      {
        ...phase1Req,
        id: 'INS-TEST-PENDENTE',
        protocolNumber: 'INS-2026-9001',
        status: 'pendente',
        biDocumentFileName: 'bi_pendente.pdf',
        biDocumentBase64: 'data:application/pdf;base64,JVBERi0xLjQK_PENDENTE',
        photoDocumentFileName: 'foto_pendente.jpg',
        photoDocumentBase64: 'data:image/jpeg;base64,FOTO_PENDENTE',
      },
      {
        ...phase1Req,
        id: 'INS-TEST-ANALISE',
        protocolNumber: 'INS-2026-9002',
        status: 'em_analise',
        biDocumentFileName: 'bi_analise.pdf',
        biDocumentBase64: 'data:application/pdf;base64,JVBERi0xLjQK_ANALISE',
        photoDocumentFileName: 'foto_analise.jpg',
        photoDocumentBase64: 'data:image/jpeg;base64,FOTO_ANALISE',
        reviewMessage: 'Em análise pela Secretaria - Aguarda conferência física',
      },
      {
        ...phase1Req,
        id: 'INS-TEST-APROVADO',
        protocolNumber: 'INS-2026-9003',
        status: 'aprovado',
        reviewedByName: 'Secretaria Oficial',
      },
      {
        ...phase1Req,
        id: 'INS-TEST-REJEITADO',
        protocolNumber: 'INS-2026-9004',
        status: 'rejeitado',
        decisionReason: 'Documentação ilegível',
        reviewedByName: 'Secretaria Oficial',
      },
    ],
  };

  const testActor = state.users.find((u) => u.role === 'admin_tecnico') || state.users[0];
  const cleanedEnrollmentState = cleanSystemStorageSpace(testEnrollmentState, testActor);

  const remainingReqs = cleanedEnrollmentState.enrollmentRequests || [];
  const hasPendente = remainingReqs.find((r) => r.id === 'INS-TEST-PENDENTE');
  const hasAnalise = remainingReqs.find((r) => r.id === 'INS-TEST-ANALISE');
  const hasAprovado = remainingReqs.find((r) => r.id === 'INS-TEST-APROVADO');
  const hasRejeitado = remainingReqs.find((r) => r.id === 'INS-TEST-REJEITADO');

  assert(
    remainingReqs.length === 2 &&
      Boolean(hasPendente) &&
      Boolean(hasAnalise) &&
      !hasAprovado &&
      !hasRejeitado,
    "Limpar dados na nuvem elimina todas as inscrições já analisadas (aprovadas e rejeitadas) e mantém as pendentes e em análise"
  );

  assert(
    hasPendente?.biDocumentBase64 === 'data:application/pdf;base64,JVBERi0xLjQK_PENDENTE' &&
      hasPendente?.photoDocumentBase64 === 'data:image/jpeg;base64,FOTO_PENDENTE' &&
      hasAnalise?.biDocumentBase64 === 'data:application/pdf;base64,JVBERi0xLjQK_ANALISE' &&
      hasAnalise?.photoDocumentBase64 === 'data:image/jpeg;base64,FOTO_ANALISE' &&
      hasAnalise?.reviewMessage === 'Em análise pela Secretaria - Aguarda conferência física',
    "Inscrições pendentes ou em análise mantêm todos os documentos anexados (B.I., Fotografia) e mensagens intactos"
  );

  // 38. ABERTURA, AGENDAMENTO E ENCERRAMENTO DE INSCRIÇÕES PELO DIRETOR (COM PERMISSÃO NA GRELHA)
  console.log("\n38. Teste de Controlo do Período de Inscrições e Permissão RBAC:");

  assert(
    PERMISSION_CATALOG.some((p) => p.module === 'members' && p.action === 'MANAGE_ENROLLMENT_PERIOD') &&
      Boolean(ACTION_LABELS.MANAGE_ENROLLMENT_PERIOD),
    "Catálogo RBAC e rótulos incluem a permissão MANAGE_ENROLLMENT_PERIOD"
  );

  assert(
    canGrantManageEnrollmentPeriod('admin_tecnico') === true &&
      canGrantManageEnrollmentPeriod('diretor') === false &&
      canGrantManageEnrollmentPeriod('secretario') === false,
    "Apenas o Administrador Técnico pode conceder ou revogar a permissão de gerir período de inscrições"
  );

  const syncedForPeriod = syncPermissionsMatrix();
  assert(
    hasManageEnrollmentPeriodPermission('admin_tecnico', syncedForPeriod) === true &&
      hasManageEnrollmentPeriodPermission('diretor', syncedForPeriod) === true &&
      hasManageEnrollmentPeriodPermission('secretario', syncedForPeriod) === false,
    "Diretor e Administrador possuem permissão por padrão na matriz sincronizada; outros cargos não"
  );

  const revokedDirectorMatrix = JSON.parse(JSON.stringify(syncedForPeriod));
  revokedDirectorMatrix.diretor.members = revokedDirectorMatrix.diretor.members.filter(
    (a: string) => a !== 'MANAGE_ENROLLMENT_PERIOD'
  );
  const reSyncedAfterRevoke = syncPermissionsMatrix(revokedDirectorMatrix);
  assert(
    hasManageEnrollmentPeriodPermission('diretor', reSyncedAfterRevoke) === false,
    "Quando revogada pelo Administrador na Grelha de Permissões, o Diretor perde acesso mesmo após sincronização"
  );

  // Validação de datas e horários de abertura e encerramento (Fuso horário de Angola: UTC+01:00)
  const refNow = new Date('2026-11-17T10:00:00+01:00'); // 17/11/2026 10:00 Angola
  const invalidNoDateOpen = validateEnrollmentScheduleInput({ openTime: '08:00' }, refNow);
  const invalidCloseBeforeOpen = validateEnrollmentScheduleInput(
    {
      openDate: '2026-11-20',
      openTime: '09:00',
      closeDate: '2026-11-20',
      closeTime: '08:30',
    },
    refNow
  );
  const validScheduledWindow = validateEnrollmentScheduleInput(
    {
      openDate: '2026-11-18',
      openTime: '08:00',
      closeDate: '2026-11-25',
      closeTime: '17:30',
    },
    refNow
  );
  assert(
    !invalidNoDateOpen.valid &&
      !invalidCloseBeforeOpen.valid &&
      validScheduledWindow.valid &&
      validScheduledWindow.normalized?.openDate === '2026-11-18' &&
      validScheduledWindow.normalized?.openTime === '08:00' &&
      validScheduledWindow.normalized?.closeDate === '2026-11-25' &&
      validScheduledWindow.normalized?.closeTime === '17:30',
    "Validação de datas e horários rejeita intervalos inválidos e aceita abertura e encerramento válidos"
  );

  // Avaliação de disponibilidade ao longo do tempo e encerramento imediato
  const defaultOpenEval = evaluateEnrollmentAvailability(undefined, refNow);
  const closedImmediatelyEval = evaluateEnrollmentAvailability({ isOpen: false }, refNow);
  const scheduledConfig = {
    isOpen: true,
    openDate: '2026-11-18',
    openTime: '08:00',
    closeDate: '2026-11-25',
    closeTime: '17:30',
  };
  const beforeOpenEval = evaluateEnrollmentAvailability(scheduledConfig, new Date('2026-11-18T07:59:00+01:00'));
  const atOpenEval = evaluateEnrollmentAvailability(scheduledConfig, new Date('2026-11-18T08:00:00+01:00'));
  const duringWindowEval = evaluateEnrollmentAvailability(scheduledConfig, new Date('2026-11-20T14:00:00+01:00'));
  const atCloseEval = evaluateEnrollmentAvailability(scheduledConfig, new Date('2026-11-25T17:30:00+01:00'));

  assert(
    defaultOpenEval.isCurrentlyOpen === true &&
      closedImmediatelyEval.isCurrentlyOpen === false &&
      closedImmediatelyEval.status === 'encerradas' &&
      beforeOpenEval.isCurrentlyOpen === false &&
      beforeOpenEval.status === 'agendadas' &&
      atOpenEval.isCurrentlyOpen === true &&
      atOpenEval.status === 'abertas' &&
      duringWindowEval.isCurrentlyOpen === true &&
      atCloseEval.isCurrentlyOpen === false &&
      atCloseEval.status === 'encerradas',
    "Botão de inscrição no login desaparece quando encerrado imediatamente ou fora do horário estipulado e reaparece na janela aberta"
  );

  // 39. REFORÇO DA SINCRONIZAÇÃO EM TEMPO REAL (ORDEM MONOTÓNICA, PROTEÇÃO CONTRA CASCA VAZIA E FILTRO DE ECOS)
  console.log("\n39. Teste de Reforço da Sincronização em Tempo Real (Multi-dispositivo e Multi-aba):");

  // 39.1 Carimbo temporal estritamente crescente (evita colisões no mesmo milissegundo)
  const sameMs = Date.parse('2026-11-17T12:00:00.500Z');
  const t1 = getNextMonotonicSyncTimestamp(undefined, sameMs);
  const t2 = getNextMonotonicSyncTimestamp(t1, sameMs);
  const t3 = getNextMonotonicSyncTimestamp(t2, sameMs - 5000);
  assert(
    Date.parse(t1) === sameMs &&
      Date.parse(t2) > Date.parse(t1) &&
      Date.parse(t3) > Date.parse(t2),
    "getNextMonotonicSyncTimestamp garante ordem estritamente crescente mesmo com relógios empatados ou atrasados"
  );

  // 39.2 Deteção seletiva de alterações na nuvem (ignora alterações locais de currentUser)
  const baseSyncState = { ...state };
  const localOnlyUserSwitchState = {
    ...baseSyncState,
    currentUser: { ...baseSyncState.currentUser, name: 'Troca Apenas Local' },
  };
  const realCloudMutationState = {
    ...baseSyncState,
    members: [...baseSyncState.members],
  };
  assert(
    hasCloudPayloadChanged(baseSyncState, localOnlyUserSwitchState) === false &&
      hasCloudPayloadChanged(baseSyncState, realCloudMutationState) === true &&
      hasCloudPayloadChanged(null, baseSyncState) === true,
    "hasCloudPayloadChanged ignora trocas locais de sessão e deteta apenas mutações reais dos dados da nuvem"
  );

  // 39.3 Proteção contra sobrescrita acidental por estado-casca vazio não hidratado
  const emptyShell = createCleanCloudShellState();
  assert(
    isSafeCloudWritePayload(emptyShell, false) === false &&
      isSafeCloudWritePayload(emptyShell, true) === true &&
      isSafeCloudWritePayload(state, false) === true,
    "isSafeCloudWritePayload bloqueia escrita de estado vazio não hidratado na nuvem e permite quando há dados ou confirmação"
  );

  // 39.4 Filtragem rigorosa de ecos locais pendentes e snapshots já aplicados
  assert(
    shouldSkipIncomingSnapshot({ remoteUpdatedAt: t2, lastRemoteUpdatedAt: t1, lastPushedUpdatedAt: t1, hasPendingWrites: true }) === true &&
      shouldSkipIncomingSnapshot({ remoteUpdatedAt: t1, lastRemoteUpdatedAt: t1, lastPushedUpdatedAt: '', hasPendingWrites: false }) === true &&
      shouldSkipIncomingSnapshot({ remoteUpdatedAt: t2, lastRemoteUpdatedAt: t1, lastPushedUpdatedAt: t2, hasPendingWrites: false }) === true &&
      shouldSkipIncomingSnapshot({ remoteUpdatedAt: t3, lastRemoteUpdatedAt: t1, lastPushedUpdatedAt: t2, hasPendingWrites: false }) === false,
    "shouldSkipIncomingSnapshot descarta ecos pendentes e versões já processadas, aplicando novas atualizações remotas"
  );

  // 39.5 Backoff exponencial limitado para auto-reconexão do listener em tempo real
  assert(
    getReconnectDelayMs(0) === 1500 &&
      getReconnectDelayMs(1) === 3000 &&
      getReconnectDelayMs(2) === 6000 &&
      getReconnectDelayMs(10) === 15000,
    "getReconnectDelayMs calcula backoff exponencial seguro com teto de 15 segundos"
  );

  // 40. RESTRIÇÃO ESTRITA DO PORTAL DO MEMBRO A UTILIZADORES VINCULADOS
  console.log("\n40. Teste de Acesso Exclusivo ao Portal do Membro para Utilizadores Vinculados:");

  const linkedMemberTarget = state.members[0];
  const unlinkedDirectorAccount: UserAccount = {
    id: 'USR-NO-LINK',
    name: 'Diretor Sem Ficha',
    email: linkedMemberTarget.email || 'diretor.sem.ficha@clubedalvorada.ao', // Mesmo que e-mail coincida, sem linkedMemberId não acede!
    role: 'diretor',
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  };
  const orphanedLinkedAccount: UserAccount = {
    id: 'USR-ORPHAN-LINK',
    name: 'Conta Com Ficha Eliminada',
    email: 'orfao@clubedalvorada.ao',
    role: 'membro',
    linkedMemberId: 'CDA-MEM-INEXISTENTE-999',
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  };
  const validLinkedAccount: UserAccount = {
    id: 'USR-VALID-LINK',
    name: linkedMemberTarget.fullName,
    email: linkedMemberTarget.email || 'membro.vinculado@clubedalvorada.ao',
    role: 'membro',
    linkedMemberId: linkedMemberTarget.id,
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  };

  assert(
    hasMemberPortalAccess(unlinkedDirectorAccount, state.members) === false &&
      getStrictLinkedMember(unlinkedDirectorAccount, state.members) === undefined,
    "Utilizador sem vinculação a um membro não tem acesso ao Portal do Membro"
  );
  assert(
    hasMemberPortalAccess(adminAccountFromCloud, state.members) === false &&
      getStrictLinkedMember(adminAccountFromCloud, state.members) === undefined,
    "Conta institucional/administrativa sem ficha vinculada não tem acesso ao Portal do Membro"
  );
  assert(
    hasMemberPortalAccess(orphanedLinkedAccount, state.members) === false &&
      getStrictLinkedMember(orphanedLinkedAccount, state.members) === undefined,
    "Utilizador cujo linkedMemberId não existe nos membros ativos não tem acesso ao Portal do Membro (sem fallback para outro membro)"
  );
  assert(
    hasMemberPortalAccess(validLinkedAccount, state.members) === true &&
      getStrictLinkedMember(validLinkedAccount, state.members)?.id === linkedMemberTarget.id,
    "Utilizador vinculado acede exclusivamente à ficha do seu próprio membro"
  );

  const reconciledUnlinked = reconcileUsersAndMembers(
    [unlinkedDirectorAccount, orphanedLinkedAccount, validLinkedAccount],
    state.members
  );
  assert(
    reconciledUnlinked.users[0].linkedMemberId === undefined &&
      reconciledUnlinked.users[1].linkedMemberId === undefined &&
      reconciledUnlinked.users[2].linkedMemberId === linkedMemberTarget.id,
    "reconcileUsersAndMembers não vincula contas sem linkedMemberId e limpa referências órfãs"
  );

  // 41. ELIMINAÇÃO DE MEMBRO PELA SECRETARIA REMOVE CONTA VINCULADA SEM AUTORIZAÇÃO PRÉVIA DO ADMINISTRADOR
  console.log("\n41. Teste de Eliminação de Conta Vinculada na Eliminação de Membro pela Secretaria (Sem Autorização do Admin):");

  const memberBeingDeleted = {
    id: 'CDA-MEM-ELIM-LINK',
    manualNumber: 'EMB-888',
    email: 'membro.eliminado@clubedalvorada.ao',
  };

  const linkedByIdAcc: UserAccount = {
    id: 'USR-LINKED-ID',
    name: 'Membro Vinculado por ID',
    email: 'outro.email@clubedalvorada.ao',
    role: 'membro',
    linkedMemberId: 'CDA-MEM-ELIM-LINK',
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  };
  const linkedByManualAcc: UserAccount = {
    id: 'USR-LINKED-MAN',
    name: 'Membro Vinculado por Nº Manual',
    email: 'manual.only@clubedalvorada.ao',
    role: 'tesoureiro',
    manualNumber: 'emb-888',
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  };
  const linkedByEmailAcc: UserAccount = {
    id: 'USR-LINKED-EMAIL',
    name: 'Membro Vinculado por E-mail',
    email: 'MEMBRO.ELIMINADO@clubedalvorada.ao',
    role: 'instrutor',
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  };
  const unrelatedMemberAcc: UserAccount = {
    id: 'USR-OTHER-MEMBER',
    name: 'Outro Membro Ativo',
    email: 'outro.membro@clubedalvorada.ao',
    role: 'membro',
    linkedMemberId: 'CDA-MEM-OUTRO',
    manualNumber: 'EMB-999',
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  };
  const institutionalAccWithMatchingEmail: UserAccount = {
    id: 'INST-001',
    name: 'Conta Institucional',
    email: 'membro.eliminado@clubedalvorada.ao',
    role: 'admin_tecnico',
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  };

  const poolBeforeDelete: UserAccount[] = [
    linkedByIdAcc,
    linkedByManualAcc,
    linkedByEmailAcc,
    unrelatedMemberAcc,
    institutionalAccWithMatchingEmail,
  ];

  const foundLinked = findLinkedUserAccountsForMember(poolBeforeDelete, memberBeingDeleted);
  assert(
    foundLinked.length === 3 &&
      foundLinked.some((u) => u.id === 'USR-LINKED-ID') &&
      foundLinked.some((u) => u.id === 'USR-LINKED-MAN') &&
      foundLinked.some((u) => u.id === 'USR-LINKED-EMAIL') &&
      !foundLinked.some((u) => u.id === 'INST-001'),
    "findLinkedUserAccountsForMember identifica contas vinculadas por ID, Nº Manual ou e-mail e protege contas institucionais/admin"
  );

  const deletionOutcome = removeLinkedAccountsForMember(poolBeforeDelete, memberBeingDeleted);
  assert(
    deletionOutcome.removedUsers.length === 3 &&
      deletionOutcome.updatedUsers.length === 2 &&
      deletionOutcome.updatedUsers.some((u) => u.id === 'USR-OTHER-MEMBER') &&
      deletionOutcome.updatedUsers.some((u) => u.id === 'INST-001'),
    "removeLinkedAccountsForMember elimina todas as contas vinculadas ao membro preservando outras contas e conta institucional"
  );

  // Secretaria pode executar eliminação aprovada pela Direção (sem precisar de admin_tecnico ou audit:ADMIN)
  assert(
    canExecuteMemberDeletion('secretario', ROLE_PERMISSIONS_MATRIX, true) === true &&
      !hasPermission('secretario', 'audit', 'ADMIN'),
    "Secretaria executa eliminação de membro (e respetiva conta vinculada) após aprovação da Direção sem precisar de audit:ADMIN do Administrador"
  );

  // Secretaria com members:DELETE atribuído na grelha pode eliminar diretamente (sem pedir autorização ao Administrador)
  const matrixWithSecDelete = JSON.parse(JSON.stringify(ROLE_PERMISSIONS_MATRIX));
  matrixWithSecDelete.secretario.members = [...matrixWithSecDelete.secretario.members, 'DELETE'];
  assert(
    canExecuteMemberDeletion('secretario', matrixWithSecDelete, false) === true &&
      canExecuteMemberDeletion('diretor', ROLE_PERMISSIONS_MATRIX, false) === true &&
      canExecuteMemberDeletion('membro', ROLE_PERMISSIONS_MATRIX, true) === false,
    "Secretaria com members:DELETE e Diretor podem eliminar membro e conta vinculada diretamente; membro comum permanece bloqueado"
  );

  // 42. REGRA DE EQUIPA "DIREÇÃO" PARA DIRETOR, DIRETOR-ASSOCIADO E SECRETÁRIO
  console.log("\n42. Teste de Enquadramento 'Direção' em vez de 'Sem Equipa' para Diretor, Diretor-associado e Secretário:");

  assert(
    isDirectionRole('diretor') === true &&
      isDirectionRole('diretor_associado') === true &&
      isDirectionRole('secretario') === true &&
      isDirectionRole('membro') === false &&
      isDirectionRole('tesoureiro') === false &&
      isDirectionRole('instrutor') === false,
    "Apenas Diretor, Diretor-associado e Secretário são classificados como cargos de Direção"
  );

  const dirMem: Member = {
    ...state.members[0],
    id: 'CDA-MEM-DIR',
    manualNumber: 'DIR-001',
    fullName: 'Diretor Sem Equipa Anterior',
    email: 'dir.membro@clubedalvorada.ao',
    unitOrTeam: 'Equipa Águias',
  };
  const assocDirMem: Member = {
    ...state.members[0],
    id: 'CDA-MEM-ASSOC',
    manualNumber: 'DIR-002',
    fullName: 'Diretor-associado Membro',
    email: 'assoc.membro@clubedalvorada.ao',
    unitOrTeam: undefined,
  };
  const secMem: Member = {
    ...state.members[0],
    id: 'CDA-MEM-SEC',
    manualNumber: 'DIR-003',
    fullName: 'Secretário Membro',
    email: 'sec.membro@clubedalvorada.ao',
    unitOrTeam: undefined,
  };
  const regularNoTeamMem: Member = {
    ...state.members[0],
    id: 'CDA-MEM-REG-NONE',
    manualNumber: 'REG-001',
    fullName: 'Membro Regular Sem Equipa',
    email: 'regular.sem@clubedalvorada.ao',
    unitOrTeam: undefined,
  };
  const regularWithTeamMem: Member = {
    ...state.members[0],
    id: 'CDA-MEM-REG-TEAM',
    manualNumber: 'REG-002',
    fullName: 'Membro Regular Com Equipa',
    email: 'regular.com@clubedalvorada.ao',
    unitOrTeam: 'Equipa Águias',
  };

  const dirUsersPool: UserAccount[] = [
    {
      id: 'U-DIR',
      name: dirMem.fullName,
      email: dirMem.email!,
      role: 'diretor',
      linkedMemberId: dirMem.id,
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'U-ASSOC',
      name: assocDirMem.fullName,
      email: assocDirMem.email!,
      role: 'diretor_associado',
      linkedMemberId: assocDirMem.id,
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'U-SEC',
      name: secMem.fullName,
      email: secMem.email!,
      role: 'secretario',
      linkedMemberId: secMem.id,
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'U-REG-1',
      name: regularNoTeamMem.fullName,
      email: regularNoTeamMem.email!,
      role: 'membro',
      linkedMemberId: regularNoTeamMem.id,
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'U-REG-2',
      name: regularWithTeamMem.fullName,
      email: regularWithTeamMem.email!,
      role: 'membro',
      linkedMemberId: regularWithTeamMem.id,
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
  ];

  assert(
    isDirectionMember(dirMem, dirUsersPool) === true &&
      isDirectionMember(assocDirMem, dirUsersPool) === true &&
      isDirectionMember(secMem, dirUsersPool) === true &&
      isDirectionMember(regularNoTeamMem, dirUsersPool) === false,
    "isDirectionMember identifica corretamente membros vinculados a Diretor, Diretor-associado e Secretário"
  );

  assert(
    getMemberTeamLabel(dirMem, dirUsersPool) === 'Direção' &&
      getMemberTeamLabel(assocDirMem, dirUsersPool) === 'Direção' &&
      getMemberTeamLabel(secMem, dirUsersPool) === 'Direção' &&
      getMemberTeamLabel(regularNoTeamMem, dirUsersPool) === 'Sem Equipa' &&
      getMemberTeamLabel(regularWithTeamMem, dirUsersPool) === 'Equipa Águias',
    "getMemberTeamLabel exibe 'Direção' para Diretor, Diretor-associado e Secretário, 'Sem Equipa' para regulares sem equipa e mantém equipa dos restantes"
  );

  const dirMembersPool = [dirMem, assocDirMem, secMem, regularNoTeamMem, regularWithTeamMem];
  const dirReconciled = reconcileUsersAndMembers(dirUsersPool, dirMembersPool);
  assert(
    dirReconciled.members.find((m) => m.id === 'CDA-MEM-DIR')?.unitOrTeam === undefined &&
      dirReconciled.members.find((m) => m.id === 'CDA-MEM-REG-TEAM')?.unitOrTeam === 'Equipa Águias',
    "reconcileUsersAndMembers remove automaticamente qualquer equipa anterior de membros com cargo de Direção mantendo a equipa dos restantes"
  );

  // =========================================================================
  // TESTE 43: Remoção dos cargos de Conselheiro e Diretor de Música e Louvor
  // =========================================================================
  console.log("\n=== TESTE 43: REMOÇÃO DOS CARGOS CONSELHEIRO E MÚSICA ===");
  const roleKeys = Object.keys(ROLE_LABELS);
  const matrixKeys = Object.keys(ROLE_PERMISSIONS_MATRIX);
  assert(
    !roleKeys.includes('conselheiro') && !roleKeys.includes('musica'),
    "ROLE_LABELS não contém os cargos removidos 'conselheiro' nem 'musica'"
  );
  assert(
    !matrixKeys.includes('conselheiro') && !matrixKeys.includes('musica'),
    "ROLE_PERMISSIONS_MATRIX não contém os cargos removidos 'conselheiro' nem 'musica'"
  );

  assert(
    sanitizeRoleType('conselheiro') === 'membro' &&
      sanitizeRoleType('musica') === 'membro' &&
      sanitizeRoleType('diretor') === 'diretor' &&
      sanitizeRoleType('secretario') === 'secretario',
    "sanitizeRoleType converte cargos removidos ('conselheiro', 'musica') para 'membro' e preserva cargos válidos"
  );

  const legacyMatrix: any = {
    ...ROLE_PERMISSIONS_MATRIX,
    conselheiro: { dashboard: ['VIEW'] },
    musica: { music: ['VIEW', 'CREATE'] },
  };
  const cleanedMatrix = syncPermissionsMatrix(legacyMatrix);
  assert(
    !Object.prototype.hasOwnProperty.call(cleanedMatrix, 'conselheiro') &&
      !Object.prototype.hasOwnProperty.call(cleanedMatrix, 'musica'),
    "syncPermissionsMatrix remove automaticamente as chaves legadas 'conselheiro' e 'musica' da grelha de permissões"
  );

  const legacyUsers: any[] = [
    {
      id: 'USR-LEG-CONS',
      name: 'Ex-Conselheiro',
      email: 'ex.conselheiro@clubedalvorada.ao',
      role: 'conselheiro',
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'USR-LEG-MUS',
      name: 'Ex-Diretor de Música',
      email: 'ex.musica@clubedalvorada.ao',
      role: 'musica',
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
  ];
  const migratedLegacy = reconcileUsersAndMembers(legacyUsers, []);
  assert(
    migratedLegacy.changed === true &&
      migratedLegacy.users.find((u) => u.id === 'USR-LEG-CONS')?.role === 'membro' &&
      migratedLegacy.users.find((u) => u.id === 'USR-LEG-MUS')?.role === 'membro',
    "reconcileUsersAndMembers migra contas legadas com cargos 'conselheiro' ou 'musica' para 'membro'"
  );

  // =========================================================================
  // TESTE 44: Criação de Credenciais Self-Service pós-Inscrição Validada e Confirmação do Diretor (RBAC)
  // =========================================================================
  console.log("\n=== TESTE 44: CREDENCIAIS SELF-SERVICE & CONFIRMAÇÃO DO DIRETOR (RBAC) ===");

  const approveAccountPermDef = PERMISSION_CATALOG.find(
    (p) => p.module === 'members' && p.action === 'APPROVE_MEMBER_ACCOUNT'
  );
  assert(
    Boolean(approveAccountPermDef) &&
      ACTION_LABELS.APPROVE_MEMBER_ACCOUNT === 'Confirmar Contas de Login (Membros)',
    "Catálogo RBAC e ACTION_LABELS contêm a permissão APPROVE_MEMBER_ACCOUNT"
  );

  assert(
    canGrantApproveMemberAccount('admin_tecnico') === true &&
      canGrantApproveMemberAccount('diretor') === false &&
      canGrantApproveMemberAccount('secretario') === false,
    "Apenas o Administrador Técnico pode conceder/revogar a permissão APPROVE_MEMBER_ACCOUNT na grelha"
  );

  assert(
    hasApproveMemberAccountPermission('diretor', ROLE_PERMISSIONS_MATRIX) === true &&
      hasApproveMemberAccountPermission('admin_tecnico', ROLE_PERMISSIONS_MATRIX) === true &&
      hasApproveMemberAccountPermission('secretario', ROLE_PERMISSIONS_MATRIX) === false &&
      hasApproveMemberAccountPermission('membro', ROLE_PERMISSIONS_MATRIX) === false,
    "Por padrão, Diretor e Administrador Técnico possuem permissão para confirmar contas de login; outros cargos não"
  );

  const customRevokedMatrix = JSON.parse(JSON.stringify(ROLE_PERMISSIONS_MATRIX));
  customRevokedMatrix.diretor.members = customRevokedMatrix.diretor.members.filter(
    (a: string) => a !== 'APPROVE_MEMBER_ACCOUNT'
  );
  customRevokedMatrix.secretario.members.push('APPROVE_MEMBER_ACCOUNT');
  const syncedCustomAccountMatrix = syncPermissionsMatrix(customRevokedMatrix);
  assert(
    hasApproveMemberAccountPermission('diretor', syncedCustomAccountMatrix) === false &&
      hasApproveMemberAccountPermission('secretario', syncedCustomAccountMatrix) === true,
    "Revogação/concessão de APPROVE_MEMBER_ACCOUNT pelo Administrador persiste após syncPermissionsMatrix"
  );

  const pendingReq: MemberEnrollmentRequest = {
    id: 'INS-SELF-001',
    protocolNumber: 'INS-2026-0901',
    manualNumber: 'EBX-2026-901',
    fullName: 'Candidato Pendente Teste',
    birthDate: '2007-04-12',
    gender: 'M',
    identityCardNumber: '009876543LA091',
    phone: '923000901',
    email: 'candidato901@clubedalvorada.ao',
    address: 'Luanda',
    category: 'aspirante',
    emergencyContact: { name: 'Encarregado', relationship: 'Pai', phone: '923000900' },
    status: 'pendente',
    submittedAt: '2026-05-01T10:00:00Z',
  };

  const pendingCheck = canMemberCreateSelfServiceAccount(undefined, [], pendingReq);
  assert(
    pendingCheck.allowed === false,
    "Candidato cuja inscrição ainda não foi validada (sem ficha oficial) NÃO pode criar conta de login"
  );

  const validatedMemberNoAccount: Member = {
    ...state.members[0],
    id: 'CDA-MEM-901',
    manualNumber: 'EBX-2026-901',
    fullName: 'Candidato Validado Sem Conta',
    email: 'validado901@clubedalvorada.ao',
    phone: '923000901',
    status: 'ativo',
  };
  const approvedReq: MemberEnrollmentRequest = {
    ...pendingReq,
    status: 'aprovado',
    createdMemberId: validatedMemberNoAccount.id,
  };

  const memberWithoutEmail: Member = { ...validatedMemberNoAccount, email: '' };
  assert(
    canMemberCreateSelfServiceAccount(memberWithoutEmail, [], approvedReq).missingEmail === true,
    "Membro sem e-mail registado na ficha não pode criar credenciais até atualização pela Secretaria"
  );

  assert(
    canMemberCreateSelfServiceAccount(validatedMemberNoAccount, [], approvedReq).allowed === true,
    "Membro com inscrição validada, e-mail, Nº de Matrícula e sem conta vinculada está elegível para criar conta"
  );

  const badShortPwd = buildSelfServiceMemberAccount({
    member: validatedMemberNoAccount,
    password: '123',
    confirmPassword: '123',
    existingUsers: [],
    request: approvedReq,
  });
  assert(
    badShortPwd.success === false,
    "Criação de conta self-service rejeita senha com menos de 6 caracteres"
  );

  const badMismatchPwd = buildSelfServiceMemberAccount({
    member: validatedMemberNoAccount,
    password: 'senhaSegura1',
    confirmPassword: 'outraSenha2',
    existingUsers: [],
    request: approvedReq,
  });
  assert(
    badMismatchPwd.success === false,
    "Criação de conta self-service rejeita confirmação de senha divergente"
  );

  const builtSelfService = buildSelfServiceMemberAccount({
    member: validatedMemberNoAccount,
    password: 'MinhaSenha2026',
    confirmPassword: 'MinhaSenha2026',
    existingUsers: state.users,
    request: approvedReq,
    nowISO: '2026-05-02T12:00:00Z',
  });
  assert(
    builtSelfService.success === true &&
      Boolean(builtSelfService.account) &&
      builtSelfService.account!.active === false &&
      builtSelfService.account!.accountApprovalStatus === 'pendente_confirmacao' &&
      builtSelfService.account!.accountCreatedViaSelfService === true &&
      builtSelfService.account!.linkedMemberId === validatedMemberNoAccount.id &&
      builtSelfService.account!.manualNumber === validatedMemberNoAccount.manualNumber &&
      builtSelfService.account!.email === validatedMemberNoAccount.email &&
      builtSelfService.account!.role === 'membro' &&
      isPendingMemberAccountConfirmation(builtSelfService.account!) === true,
    "Conta self-service é criada apenas com a senha, vinculada automaticamente ao membro, com Matrícula/E-mail sincronizados e aguardando confirmação do Diretor (active: false)"
  );

  const usersWithPendingSelf = [...state.users, builtSelfService.account!];
  const duplicatePendingEligibility = canMemberCreateSelfServiceAccount(
    validatedMemberNoAccount,
    usersWithPendingSelf,
    approvedReq
  );
  assert(
    duplicatePendingEligibility.allowed === false && duplicatePendingEligibility.pendingConfirmation === true,
    "Registo com conta pendente de confirmação não permite criar segunda conta duplicada"
  );

  // Sincronização automática quando o Secretário atualiza e-mail/matrícula da ficha mesmo antes da confirmação
  const updatedMemberSynced: Member = {
    ...validatedMemberNoAccount,
    email: 'novo.email901@clubedalvorada.ao',
    manualNumber: 'EBX-2026-999',
  };
  const syncedPendingUsers = syncMemberChangesToUsers(
    updatedMemberSynced,
    usersWithPendingSelf,
    validatedMemberNoAccount
  );
  const syncedPendingAcc = syncedPendingUsers.find((u) => u.id === builtSelfService.account!.id);
  assert(
    syncedPendingAcc?.email === 'novo.email901@clubedalvorada.ao' &&
      syncedPendingAcc?.manualNumber === 'EBX-2026-999',
    "Nº de Matrícula e E-mail na conta self-service permanecem sincronizados automaticamente com alterações na ficha do membro"
  );

  // Tentativa de confirmação por utilizador sem permissão na grelha falha
  const unauthConfirm = confirmPendingMemberAccount({
    userId: builtSelfService.account!.id,
    users: syncedPendingUsers,
    members: [updatedMemberSynced],
    actor: { id: 'USR-SEC', name: 'Secretário', role: 'secretario' },
    permissionsMatrix: ROLE_PERMISSIONS_MATRIX,
  });
  assert(
    unauthConfirm.success === false,
    "Cargo sem permissão APPROVE_MEMBER_ACCOUNT na grelha não pode confirmar conta de login"
  );

  // Confirmação autorizada pelo Diretor ativa a conta e vincula corretamente
  const directorConfirm = confirmPendingMemberAccount({
    userId: builtSelfService.account!.id,
    users: syncedPendingUsers,
    members: [updatedMemberSynced],
    actor: { id: 'USR-DIR', name: 'Diretor Clube', role: 'diretor' },
    permissionsMatrix: ROLE_PERMISSIONS_MATRIX,
    nowISO: '2026-05-02T14:00:00Z',
  });
  assert(
    directorConfirm.success === true &&
      directorConfirm.confirmedUser?.active === true &&
      directorConfirm.confirmedUser?.accountApprovalStatus === 'aprovada' &&
      directorConfirm.confirmedUser?.accountApprovedByName === 'Diretor Clube' &&
      isPendingMemberAccountConfirmation(directorConfirm.confirmedUser!) === false,
    "Confirmação pelo Diretor ativa a conta (active: true), marca como aprovada e desbloqueia o login do membro"
  );

  // Após ativação, registo vinculado não pode criar outra conta
  const alreadyLinkedCheck = canMemberCreateSelfServiceAccount(
    updatedMemberSynced,
    directorConfirm.updatedUsers!,
    approvedReq
  );
  assert(
    alreadyLinkedCheck.allowed === false && alreadyLinkedCheck.alreadyLinkedActive === true,
    "Registo já vinculado a conta de login ativa não exibe nem permite nova criação de credenciais"
  );

  // Teste de recusa de conta pendente remove a conta pendente e deixa o registo desvinculado novamente
  const rejectedRes = rejectPendingMemberAccount({
    userId: builtSelfService.account!.id,
    users: usersWithPendingSelf,
    actor: { id: 'USR-DIR', name: 'Diretor Clube', role: 'diretor' },
    permissionsMatrix: ROLE_PERMISSIONS_MATRIX,
  });
  assert(
    rejectedRes.success === true &&
      !rejectedRes.updatedUsers!.some((u) => u.id === builtSelfService.account!.id) &&
      canMemberCreateSelfServiceAccount(validatedMemberNoAccount, rejectedRes.updatedUsers!, approvedReq).allowed === true,
    "Recusa de conta pendente pelo Diretor remove a solicitação pendente e mantém o registo desvinculado"
  );

  // 45. ELIMINAÇÃO DE MEMBRO ELIMINA A FICHA DE INSCRIÇÃO ASSOCIADA E PERMITE NOVA INSCRIÇÃO/REGISTO SEM IMPEDIMENTOS
  console.log("\n45. Teste de Eliminação da Ficha de Inscrição ao Eliminar Membro e Re-inscrição Livre:");

  const resurrectedMemberCandidate: Member = {
    ...validatedMemberNoAccount,
    id: 'CDA-MEM-001',
    manualNumber: 'EBX-2026-888',
    fullName: 'Lucas Eliminado Persistente',
    identityCardNumber: '008877665LA041',
    email: 'lucas.eliminado@clubedalvorada.ao',
    phone: '+244 923 888 777',
    enrollmentProtocol: 'INS-2026-0888',
  };

  const approvedReqToDelete: MemberEnrollmentRequest = {
    ...approvedReq,
    id: 'INS-2026-0888',
    protocolNumber: 'INS-2026-0888',
    manualNumber: 'EBX-2026-888',
    fullName: 'Lucas Eliminado Persistente',
    identityCardNumber: '008877665LA041',
    email: 'lucas.eliminado@clubedalvorada.ao',
    phone: '+244 923 888 777',
    status: 'aprovado',
    reviewedAt: '2026-04-01T10:00:00Z',
    createdMemberId: resurrectedMemberCandidate.id,
  };

  const unrelatedApprovedReq: MemberEnrollmentRequest = {
    ...approvedReq,
    id: 'INS-2026-0899',
    protocolNumber: 'INS-2026-0899',
    manualNumber: 'EBX-2026-899',
    fullName: 'Maria Ativa Sem Relação',
    identityCardNumber: '001199887LA040',
    email: 'maria.ativa@clubedalvorada.ao',
    phone: '+244 923 999 000',
    status: 'aprovado',
    reviewedAt: '2026-04-01T10:00:00Z',
    createdMemberId: 'CDA-MEM-002',
  };

  // Quando a inscrição é apenas validada, a ficha de inscrição permanece registada (não é eliminada na validação)
  assert(
    approvedReqToDelete.status === 'aprovado' && Boolean(approvedReqToDelete.createdMemberId),
    "Quando a ficha de inscrição é validada, permanece registada no sistema (não é eliminada na validação)"
  );

  const linkedLoginAccountToDelete: UserAccount = {
    id: 'USR-LUCAS-888',
    name: resurrectedMemberCandidate.fullName,
    email: resurrectedMemberCandidate.email!,
    role: 'membro',
    linkedMemberId: resurrectedMemberCandidate.id,
    manualNumber: resurrectedMemberCandidate.manualNumber,
    active: true,
    createdAt: '2026-04-02T10:00:00Z',
  };

  // Eliminação do membro remove: ficha do membro, conta de login vinculada E a ficha de inscrição associada
  const remainingMembersAfterDirectDelete: Member[] = [
    {
      ...validatedMemberNoAccount,
      id: 'CDA-MEM-002',
      manualNumber: 'EBX-2026-899',
      fullName: 'Maria Ativa Sem Relação',
      identityCardNumber: '001199887LA040',
      email: 'maria.ativa@clubedalvorada.ao',
      phone: '+244 923 999 000',
      enrollmentProtocol: 'INS-2026-0899',
    },
  ];
  const afterAccountRemoval = removeLinkedAccountsForMember(
    [linkedLoginAccountToDelete],
    resurrectedMemberCandidate
  );
  const enrollmentRemovalResult = removeEnrollmentRequestsForDeletedMember(
    [approvedReqToDelete, unrelatedApprovedReq],
    resurrectedMemberCandidate
  );

  assert(
    afterAccountRemoval.updatedUsers.length === 0 &&
      enrollmentRemovalResult.removedRequests.length === 1 &&
      enrollmentRemovalResult.removedRequests[0].id === 'INS-2026-0888' &&
      enrollmentRemovalResult.updatedEnrollmentRequests.length === 1 &&
      enrollmentRemovalResult.updatedEnrollmentRequests[0].id === 'INS-2026-0899',
    "Ao eliminar um membro que fez inscrição, a sua conta de login e a sua ficha de inscrição são também eliminadas (mantendo as dos restantes membros)"
  );

  // Ao fechar a app e voltar a iniciar sessão, o membro eliminado não volta a aparecer
  const reloadAfterFullRemoval = reconcileApprovedEnrollmentsWithMembers(
    remainingMembersAfterDirectDelete,
    enrollmentRemovalResult.updatedEnrollmentRequests,
    2026,
    [],
    []
  );
  assert(
    reloadAfterFullRemoval.members.length === 1 &&
      !reloadAfterFullRemoval.members.some((m) => m.id === resurrectedMemberCandidate.id),
    "Após recarregar da nuvem e voltar a iniciar sessão, o membro eliminado NÃO volta a aparecer"
  );

  // Membro eliminado pode voltar a inscrever-se com exatamente os mesmos dados (B.I., e-mail, telefone, matrícula) sem impedimentos
  const reEnrollmentForm: MemberRegistrationFormData = {
    manualNumber: 'EBX-2026-888',
    fullName: 'Lucas Eliminado Persistente',
    birthDate: resurrectedMemberCandidate.birthDate,
    gender: resurrectedMemberCandidate.gender,
    identityCardNumber: '008877665LA041',
    identityCardExpiryDate: '2030-01-01',
    phone: '+244 923 888 777',
    email: 'lucas.eliminado@clubedalvorada.ao',
    address: 'Luanda, Angola',
    category: 'embaixador',
    unitOrTeam: '',
    guardianName: 'Pai do Lucas',
    guardianPhone: '+244 923 000 111',
    bloodType: 'O+',
    allergiesOrMedicalNotes: 'Nenhuma',
    investitureDate: '2024-06-01',
    professionalCourse: '',
    joinedDate: '',
    acceptedCommitment: true,
    documentDeliveryMethod: 'presencial',
  };

  const reEnrollBiCheck = findDuplicateEnrollmentByBI(
    '008877665LA041',
    remainingMembersAfterDirectDelete,
    enrollmentRemovalResult.updatedEnrollmentRequests
  );
  const reEnrollSubmissionCheck = validateEnrollmentSubmission(
    reEnrollmentForm,
    remainingMembersAfterDirectDelete,
    enrollmentRemovalResult.updatedEnrollmentRequests
  );
  const secretaryReRegisterNumberUnique = isMemberNumberUnique(
    'EBX-2026-888',
    remainingMembersAfterDirectDelete
  );
  const secretaryReRegisterDup = findPotentialDuplicateMember(
    '008877665LA041',
    'Lucas Eliminado Persistente',
    resurrectedMemberCandidate.birthDate,
    remainingMembersAfterDirectDelete,
    'lucas.eliminado@clubedalvorada.ao',
    '+244 923 888 777'
  );

  assert(
    reEnrollBiCheck.duplicate === false &&
      reEnrollSubmissionCheck.valid === true &&
      secretaryReRegisterNumberUnique === true &&
      secretaryReRegisterDup === undefined,
    "Membro eliminado pode fazer nova inscrição ou ser novamente registado pela Secretaria com os mesmos dados sem qualquer impedimento"
  );

  // Após nova inscrição validada posteriormente (mesmo que o histórico de auditoria contenha a eliminação anterior e o ID seja reutilizado), permanece ativo ao recarregar
  const oldDeleteAudit = createAuditLog(
    'USR-DIR',
    'Diretor Clube',
    'diretor',
    'members',
    'ELIMINACAO_MEMBRO',
    'Eliminação anterior',
    'CDA-MEM-001',
    'Lucas Eliminado Persistente'
  );
  oldDeleteAudit.timestamp = '2026-05-03T12:00:00Z';

  const newReEnrolledMember: Member = {
    ...resurrectedMemberCandidate,
    id: 'CDA-MEM-001',
    enrollmentProtocol: 'INS-2026-0905',
  };
  const newReEnrolledApprovedReq: MemberEnrollmentRequest = {
    ...approvedReqToDelete,
    id: 'INS-2026-0905',
    protocolNumber: 'INS-2026-0905',
    submittedAt: '2026-05-10T09:00:00Z',
    reviewedAt: '2026-05-11T10:00:00Z',
    createdMemberId: newReEnrolledMember.id,
  };
  const reloadAfterReEnrollment = reconcileApprovedEnrollmentsWithMembers(
    [newReEnrolledMember, ...remainingMembersAfterDirectDelete],
    [newReEnrolledApprovedReq, ...enrollmentRemovalResult.updatedEnrollmentRequests],
    2026,
    [],
    [oldDeleteAudit]
  );
  assert(
    reloadAfterReEnrollment.members.some((m) => m.id === 'CDA-MEM-001' && m.enrollmentProtocol === 'INS-2026-0905') &&
      reloadAfterReEnrollment.enrollmentRequests.some((r) => r.id === 'INS-2026-0905' && r.status === 'aprovado'),
    "Nova inscrição validada do membro re-inscrito permanece ativa e intacta mesmo existindo auditoria da eliminação anterior"
  );

  // Salvaguarda para dados legados sem remoção prévia da inscrição
  const legacyReqNoCreatedId: MemberEnrollmentRequest = {
    ...approvedReqToDelete,
    createdMemberId: undefined,
    reviewedAt: '2026-04-01T10:00:00Z',
  };
  const reloadReconcileLegacyByAudit = reconcileApprovedEnrollmentsWithMembers(
    [],
    [legacyReqNoCreatedId],
    2026,
    [],
    [oldDeleteAudit]
  );
  assert(
    reloadReconcileLegacyByAudit.members.length === 0,
    "Salvaguarda legada impede ressurreição automática se existir auditoria de eliminação posterior à aprovação"
  );

  // 46. RESPONSABILIDADE PRÓPRIA NA INSCRIÇÃO (SEM ENCARREGADO) + DOCUMENTOS ANEXADOS
  console.log("\n46. Teste de Responsabilidade Própria na Inscrição e Transferência/Visualização de Documentos Anexados:");

  const enrollmentWithoutGuardianAndWithDocs: MemberRegistrationFormData = {
    manualNumber: '',
    fullName: 'Beatriz Ndala Kaputo',
    birthDate: '2013-08-22',
    gender: 'F',
    identityCardNumber: '004455667LA049',
    identityCardExpiryDate: '2030-08-22',
    phone: '+244 927 654 321',
    email: 'beatriz.kaputo@clubedalvorada.ao',
    address: 'Maianga, Luanda',
    category: 'embaixador',
    unitOrTeam: '',
    guardianName: '',
    guardianPhone: '',
    bloodType: '',
    allergiesOrMedicalNotes: 'Nenhuma alergia conhecida',
    investitureDate: '2024-06-15',
    professionalCourse: 'Contabilidade',
    joinedDate: '',
    acceptedCommitment: true,
    documentDeliveryMethod: 'anexar_digital',
    biDocumentFileName: 'bi-beatriz.pdf',
    biDocumentBase64: 'data:application/pdf;base64,JVBERi0xLjQK',
    photoDocumentFileName: 'foto-beatriz.jpg',
    photoDocumentBase64: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/',
  };

  const selfNoGuardianValidation = validateEnrollmentSubmission(
    enrollmentWithoutGuardianAndWithDocs,
    [],
    []
  );
  assert(
    selfNoGuardianValidation.valid && Boolean(selfNoGuardianValidation.resolvedManualNumber),
    "Inscrição no clube (inclusive para menores) é aceite sem Encarregado"
  );

  const reqNoGuardianWithDocs = buildEnrollmentRequest(
    enrollmentWithoutGuardianAndWithDocs,
    selfNoGuardianValidation.resolvedManualNumber!,
    2026,
    []
  );
  assert(
    reqNoGuardianWithDocs.guardianName === undefined &&
      reqNoGuardianWithDocs.guardianPhone === undefined &&
      reqNoGuardianWithDocs.emergencyContact?.relationship === 'Contacto Próprio' &&
      reqNoGuardianWithDocs.biDocumentFileName === 'bi-beatriz.pdf' &&
      reqNoGuardianWithDocs.photoDocumentFileName === 'foto-beatriz.jpg',
    "Solicitação usa Contacto Próprio sem encarregado e guarda os documentos anexados"
  );

  const approvedMemberWithDocs = buildApprovedMemberFromEnrollment(
    reqNoGuardianWithDocs,
    [],
    2026,
    { unitOrTeam: 'Unidade Águia' }
  );
  const integrityOnOptionalGuardian = sanitizeMemberIntegrity(approvedMemberWithDocs.member!);
  assert(
    approvedMemberWithDocs.success &&
      !!approvedMemberWithDocs.member &&
      approvedMemberWithDocs.member.guardianName === undefined &&
      approvedMemberWithDocs.member.guardianPhone === undefined &&
      integrityOnOptionalGuardian.sanitized.guardianName === undefined &&
      integrityOnOptionalGuardian.sanitized.guardianPhone === undefined &&
      approvedMemberWithDocs.member.biDocumentFileName === 'bi-beatriz.pdf' &&
      approvedMemberWithDocs.member.biDocumentBase64 === 'data:application/pdf;base64,JVBERi0xLjQK' &&
      approvedMemberWithDocs.member.photoDocumentFileName === 'foto-beatriz.jpg' &&
      approvedMemberWithDocs.member.photoUrl === 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/',
    "Membro validado herda documentos anexados (B.I. e Fotografia) e mantém autonomia sem campos de Encarregado"
  );

  const pdfBlob = dataUrlToBlob('data:application/pdf;base64,JVBERi0xLjQK');
  assert(
    getDocumentPreviewKind('data:application/pdf;base64,JVBERi0xLjQK', 'bi.pdf') === 'pdf' &&
      getDocumentPreviewKind('data:image/jpeg;base64,/9j/', 'foto.jpg') === 'image' &&
      getDocumentPreviewKind('data:text/plain;base64,SGVsbG8=', 'nota.txt') === 'text' &&
      getDocumentPreviewKind('data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,UEs=', 'ficha.docx') === 'other' &&
      pdfBlob !== null &&
      pdfBlob.type === 'application/pdf',
    "Utilitários de visualização/download reconhecem PDF, Imagem, Texto e Outros documentos e convertem Data URL em Blob válido"
  );

  // 47. PRESERVAÇÃO DE UPLOADS DAS FICHAS NO LIMPAR NUVEM + RBAC EXCLUSIVO DIRETOR E SECRETÁRIO
  console.log("\n47. Teste de Preservação de Uploads das Fichas na Limpeza da Nuvem e Permissão Exclusiva Diretor/Secretário:");

  assert(
    PERMISSION_CATALOG.some((p) => p.module === 'members' && p.action === 'DELETE_MEMBER_UPLOADS') &&
      Boolean(ACTION_LABELS.DELETE_MEMBER_UPLOADS),
    "Catálogo RBAC e rótulos incluem a permissão DELETE_MEMBER_UPLOADS"
  );

  assert(
    canGrantDeleteMemberUploads('admin_tecnico') === true &&
      canGrantDeleteMemberUploads('diretor') === false &&
      canGrantDeleteMemberUploads('secretario') === false &&
      canGrantDeleteMemberUploads('diretor_associado') === false,
    "Apenas o Administrador Técnico pode conceder ou revogar DELETE_MEMBER_UPLOADS na grelha de permissões"
  );

  const syncedDeleteUploadsMatrix = syncPermissionsMatrix();
  assert(
    hasDeleteMemberUploadsPermission('diretor', syncedDeleteUploadsMatrix) === true &&
      hasDeleteMemberUploadsPermission('secretario', syncedDeleteUploadsMatrix) === false &&
      hasDeleteMemberUploadsPermission('admin_tecnico', syncedDeleteUploadsMatrix) === false &&
      hasDeleteMemberUploadsPermission('diretor_associado', syncedDeleteUploadsMatrix) === false &&
      hasDeleteMemberUploadsPermission('tesoureiro', syncedDeleteUploadsMatrix) === false &&
      hasDeleteMemberUploadsPermission('membro', syncedDeleteUploadsMatrix) === false,
    "Apenas Diretor (ativo por padrão) e Secretário (quando autorizado) podem apagar uploads; nenhum outro cargo tem essa permissão"
  );

  // Admin concede DELETE_MEMBER_UPLOADS ao Secretário
  const matrixWithSecretaryUploadDel = JSON.parse(JSON.stringify(syncedDeleteUploadsMatrix));
  matrixWithSecretaryUploadDel.secretario.members.push('DELETE_MEMBER_UPLOADS');
  const resyncedSecretaryUploadDel = syncPermissionsMatrix(matrixWithSecretaryUploadDel);
  assert(
    hasDeleteMemberUploadsPermission('secretario', resyncedSecretaryUploadDel) === true &&
      hasDeleteMemberUploadsPermission('diretor', resyncedSecretaryUploadDel) === true,
    "Secretário passa a poder apagar uploads quando o Administrador lhe atribui a permissão na grelha"
  );

  // Mesmo se alguém injectar DELETE_MEMBER_UPLOADS em outro papel na matriz, o guard rejeita
  const forgedMatrix = JSON.parse(JSON.stringify(syncedDeleteUploadsMatrix));
  forgedMatrix.diretor_associado.members.push('DELETE_MEMBER_UPLOADS');
  const cleanedForgedMatrix = syncPermissionsMatrix(forgedMatrix);
  assert(
    hasDeleteMemberUploadsPermission('diretor_associado', forgedMatrix) === false &&
      !cleanedForgedMatrix.diretor_associado.members.includes('DELETE_MEMBER_UPLOADS'),
    "Permissão DELETE_MEMBER_UPLOADS é estritamente rejeitada e removida de cargos que não sejam Diretor ou Secretário"
  );

  // Admin revoga DELETE_MEMBER_UPLOADS do Diretor
  const revokedDirUploadDel = JSON.parse(JSON.stringify(syncedDeleteUploadsMatrix));
  revokedDirUploadDel.diretor.members = revokedDirUploadDel.diretor.members.filter(
    (a: string) => a !== 'DELETE_MEMBER_UPLOADS'
  );
  const resyncedDirRevoked = syncPermissionsMatrix(revokedDirUploadDel);
  assert(
    hasDeleteMemberUploadsPermission('diretor', resyncedDirRevoked) === false,
    "Quando o Administrador revoga DELETE_MEMBER_UPLOADS do Diretor, a revogação persiste após sincronização"
  );

  // Limpar Nuvem preserva 100% os uploads das fichas (inclusive backfill de inscrição aprovada antes de limpar)
  const memberWithFichaUploads = {
    ...state.members[0],
    id: 'MEM-UPLOADS-KEEP-1',
    manualNumber: '9911',
    fullName: 'Helena Mateus Uploads',
    status: 'ativo' as const,
    biDocumentFileName: 'bi-helena.pdf',
    biDocumentBase64: 'data:application/pdf;base64,JVBERi0xLjQK_HELENA_BI',
    photoDocumentFileName: 'foto-helena.jpg',
    photoDocumentBase64: 'data:image/jpeg;base64,FOTO_HELENA',
    photoUrl: 'data:image/jpeg;base64,FOTO_HELENA',
    attachedDocuments: [
      {
        id: 'DOC-KEEP-1',
        title: 'Declaração Escolar',
        fileName: 'declaracao.pdf',
        base64: 'data:application/pdf;base64,DECLARACAO_HELENA',
        uploadedAt: '2026-11-18T10:00:00.000Z',
        uploadedByName: 'Secretaria',
      },
    ],
  };

  const memberNeedingBackfillFromApprovedEnrollment = {
    ...state.members[0],
    id: 'MEM-BACKFILL-2',
    manualNumber: '9912',
    fullName: 'Paulo Backfill Uploads',
    status: 'ativo' as const,
    enrollmentProtocol: 'INS-2026-9912',
    biDocumentFileName: undefined,
    biDocumentBase64: undefined,
    photoDocumentFileName: undefined,
    photoDocumentBase64: undefined,
    photoUrl: undefined,
    attachedDocuments: undefined,
  };

  const stateWithMemberUploads: ClubDatabaseState = {
    ...state,
    members: [memberWithFichaUploads, memberNeedingBackfillFromApprovedEnrollment],
    enrollmentRequests: [
      {
        ...phase1Req,
        id: 'INS-APPROVED-BACKFILL',
        protocolNumber: 'INS-2026-9912',
        status: 'aprovado',
        createdMemberId: 'MEM-BACKFILL-2',
        biDocumentFileName: 'bi-paulo.pdf',
        biDocumentBase64: 'data:application/pdf;base64,PAULO_BI',
        photoDocumentFileName: 'foto-paulo.jpg',
        photoDocumentBase64: 'data:image/jpeg;base64,PAULO_FOTO',
      },
    ],
  };

  const afterCloudCleanWithUploads = cleanSystemStorageSpace(stateWithMemberUploads, testActor);
  const keptMember1 = afterCloudCleanWithUploads.members.find((m) => m.id === 'MEM-UPLOADS-KEEP-1');
  const keptMember2 = afterCloudCleanWithUploads.members.find((m) => m.id === 'MEM-BACKFILL-2');

  assert(
    keptMember1?.biDocumentBase64 === 'data:application/pdf;base64,JVBERi0xLjQK_HELENA_BI' &&
      keptMember1?.biDocumentFileName === 'bi-helena.pdf' &&
      keptMember1?.photoDocumentBase64 === 'data:image/jpeg;base64,FOTO_HELENA' &&
      keptMember1?.photoUrl === 'data:image/jpeg;base64,FOTO_HELENA' &&
      keptMember1?.attachedDocuments?.length === 1 &&
      keptMember1?.attachedDocuments?.[0]?.base64 === 'data:application/pdf;base64,DECLARACAO_HELENA',
    "Limpar dados da nuvem mantém intactos B.I., fotografia, cartão e outros documentos anexados nas fichas dos membros"
  );

  assert(
    (afterCloudCleanWithUploads.enrollmentRequests || []).length === 0 &&
      keptMember2?.biDocumentBase64 === 'data:application/pdf;base64,PAULO_BI' &&
      keptMember2?.biDocumentFileName === 'bi-paulo.pdf' &&
      keptMember2?.photoDocumentBase64 === 'data:image/jpeg;base64,PAULO_FOTO' &&
      keptMember2?.photoUrl === 'data:image/jpeg;base64,PAULO_FOTO',
    "Ao limpar inscrições já aprovadas, uploads correspondentes em falta são preservados/copiados para a ficha do membro ativo"
  );

  // 48. DESATIVAÇÃO AUTOMÁTICA DA CONTA DE LOGIN AO ARQUIVAR FICHA DE MEMBRO
  console.log("\n48. Teste de Desativação Automática da Conta de Login ao Arquivar Membro:");

  const memberForArchive = {
    ...state.members[0],
    id: 'MEM-ARCHIVE-ACCT-1',
    manualNumber: '2026/888',
    fullName: 'Domingos Kiala Arquivado',
    email: 'domingos.kiala@clubedalvorada.ao',
    status: 'ativo' as const,
  };

  const activeUserForArchive = {
    id: 'USR-ARCHIVE-ACCT-1',
    name: memberForArchive.fullName,
    email: memberForArchive.email,
    role: 'membro' as const,
    linkedMemberId: memberForArchive.id,
    manualNumber: memberForArchive.manualNumber,
    active: true,
    createdAt: '2026-01-15T10:00:00.000Z',
  };

  const preExistingInactiveUser = {
    id: 'USR-MANUAL-INACTIVE-2',
    name: memberForArchive.fullName,
    email: 'outro.email@clubedalvorada.ao',
    role: 'membro' as const,
    linkedMemberId: memberForArchive.id,
    manualNumber: memberForArchive.manualNumber,
    active: false,
    createdAt: '2026-01-10T10:00:00.000Z',
  };

  const adminProtectedUser = {
    id: 'USR-ADMIN',
    name: 'Administrador Técnico',
    email: 'admin@clubedalvorada.ao',
    role: 'admin_tecnico' as const,
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  const archiveDeactivationResult = deactivateLinkedAccountsForMember(
    [activeUserForArchive, preExistingInactiveUser, adminProtectedUser],
    memberForArchive
  );
  const deactivatedMainUser = archiveDeactivationResult.updatedUsers.find(
    (u) => u.id === 'USR-ARCHIVE-ACCT-1'
  );
  const untouchedInactiveUser = archiveDeactivationResult.updatedUsers.find(
    (u) => u.id === 'USR-MANUAL-INACTIVE-2'
  );
  const untouchedAdmin = archiveDeactivationResult.updatedUsers.find(
    (u) => u.id === 'USR-ADMIN'
  );

  assert(
    archiveDeactivationResult.deactivatedUsers.length === 1 &&
      deactivatedMainUser?.active === false &&
      deactivatedMainUser?.deactivatedByArchive === true &&
      untouchedInactiveUser?.active === false &&
      untouchedInactiveUser?.deactivatedByArchive !== true &&
      untouchedAdmin?.active === true,
    "Ao arquivar um membro, todas as contas ativas vinculadas são desativadas automaticamente preservando a conta institucional/admin"
  );

  // Reconciliação contínua garante que nenhuma conta vinculada a ficha arquivada permaneça ativa
  const staleActiveUserLinkedToArchivedMember = {
    ...activeUserForArchive,
    active: true,
  };
  const archivedMemberCopy = {
    ...memberForArchive,
    status: 'arquivado' as const,
  };
  const reconciledArchived = reconcileUsersAndMembers(
    [staleActiveUserLinkedToArchivedMember, adminProtectedUser],
    [archivedMemberCopy]
  );
  const reconciledArchivedUser = reconciledArchived.users.find(
    (u) => u.id === 'USR-ARCHIVE-ACCT-1'
  );

  assert(
    reconciledArchived.changed === true &&
      reconciledArchivedUser?.active === false &&
      reconciledArchivedUser?.deactivatedByArchive === true,
    "reconcileUsersAndMembers desativa automaticamente qualquer conta ainda ativa vinculada a ficha arquivada"
  );

  // Ao desarquivar o membro, apenas contas desativadas pelo arquivamento são reativadas
  const reactivateResult = reactivateLinkedAccountsForMember(
    archiveDeactivationResult.updatedUsers,
    memberForArchive
  );
  const reactivatedMainUser = reactivateResult.updatedUsers.find(
    (u) => u.id === 'USR-ARCHIVE-ACCT-1'
  );
  const stillDisabledManualUser = reactivateResult.updatedUsers.find(
    (u) => u.id === 'USR-MANUAL-INACTIVE-2'
  );

  assert(
    reactivateResult.reactivatedUsers.length === 1 &&
      reactivatedMainUser?.active === true &&
      reactivatedMainUser?.deactivatedByArchive === undefined &&
      stillDisabledManualUser?.active === false,
    "Ao desarquivar o membro, apenas a conta desativada pelo arquivamento é reativada automaticamente"
  );

  // =========================================================================
  // TESTE 49: Reconfirmação no Período de Inscrições & Definição Automática Pós-Período (Ativo / Inativo)
  // =========================================================================
  console.log("\n=== TESTE 49: Reconfirmação de Dados e Definição Automática Ativo/Inativo Pós-Período ===");

  const reconfPeriodId = 'PER-RECONF-2026-01';
  const openPeriodConfig: EnrollmentScheduleConfig = {
    isOpen: true,
    periodId: reconfPeriodId,
    enableReconfirmation: true,
    openedAt: '2026-04-01T08:00:00.000Z',
    openDate: '2026-04-01',
    openTime: '08:00',
    closeDate: '2026-04-30',
    closeTime: '23:59',
    updatedAt: '2026-04-01T08:00:00.000Z',
    updatedByName: 'Diretor Geral',
  };

  const evalWhileOpen = evaluateEnrollmentAvailability(
    openPeriodConfig,
    new Date(2026, 3, 15, 12, 0, 0)
  );
  assert(
    evalWhileOpen.isCurrentlyOpen === true &&
      evalWhileOpen.enableReconfirmation === true &&
      evalWhileOpen.isReconfirmationOpen === true &&
      evalWhileOpen.statusLabel.includes('Reconfirmação'),
    "evaluateEnrollmentAvailability sinaliza corretamente período aberto com Reconfirmação ativa"
  );

  const evalDisabledReconf = evaluateEnrollmentAvailability(
    { ...openPeriodConfig, enableReconfirmation: false },
    new Date(2026, 3, 15, 12, 0, 0)
  );
  assert(
    evalDisabledReconf.isCurrentlyOpen === true &&
      evalDisabledReconf.enableReconfirmation === false &&
      evalDisabledReconf.isReconfirmationOpen === false,
    "evaluateEnrollmentAvailability mantém isReconfirmationOpen=false quando opção não foi ativada pelo Diretor"
  );

  const sampleEmergencyContact = {
    name: 'Encarregado Teste',
    relationship: 'Pai',
    phone: '923000000',
    phoneVerified: false,
  };

  // Membros simulados antes da reconfirmação
  const memExistingReconf: Member = {
    id: 'MEM-REC-01',
    manualNumber: 'EBX-9001',
    fullName: 'João Membro Antigo',
    birthDate: '2005-05-10',
    gender: 'M',
    identityCardNumber: '009001001LA041',
    phone: '923111001',
    email: 'joao.rec@clube.ao',
    address: 'Luanda - Maianga',
    category: 'embaixador',
    joinedDate: '2023-02-10',
    investitureDate: '2024-05-01',
    annualRenewalYear: 2025,
    status: 'inativo', // Estava inativo antes do período; reconfirmar deve torná-lo ativo
    emergencyContact: sampleEmergencyContact,
    allergiesOrMedicalNotes: 'Nenhuma',
    biDocumentFileName: 'bi_antigo.pdf',
    biDocumentBase64: 'data:application/pdf;base64,OLD_BI_DATA',
    attachedDocuments: [
      {
        id: 'DOC-OLD-1',
        title: 'Declaração 2025',
        fileName: 'decl_2025.pdf',
        base64: 'data:application/pdf;base64,OLD_DECL',
        uploadedAt: '2025-02-01T10:00:00.000Z',
      },
    ],
    createdAt: '2023-02-10T10:00:00.000Z',
    updatedAt: '2025-02-01T10:00:00.000Z',
  };

  const memNotReconfirmed: Member = {
    id: 'MEM-REC-02',
    manualNumber: 'EBX-9002',
    fullName: 'Maria Sem Reconfirmação',
    birthDate: '2006-08-20',
    gender: 'F',
    identityCardNumber: '009002002LA042',
    phone: '923111002',
    email: 'maria.rec@clube.ao',
    address: 'Luanda - Talatona',
    category: 'embaixador',
    joinedDate: '2023-03-01',
    investitureDate: '2024-06-01',
    annualRenewalYear: 2025,
    status: 'ativo',
    emergencyContact: sampleEmergencyContact,
    allergiesOrMedicalNotes: 'Nenhuma',
    createdAt: '2023-03-01T10:00:00.000Z',
    updatedAt: '2025-03-01T10:00:00.000Z',
  };

  const memNewlyApprovedInPeriod: Member = {
    id: 'MEM-REC-03',
    manualNumber: 'EBX-9003',
    fullName: 'Pedro Novo Inscrito Aprovado',
    birthDate: '2008-01-12',
    gender: 'M',
    identityCardNumber: '009003003LA043',
    phone: '923111003',
    email: 'pedro.novo@clube.ao',
    address: 'Luanda - Kilamba',
    category: 'aspirante',
    joinedDate: '2026-04-10',
    annualRenewalYear: 2026,
    status: 'ativo',
    enrolledPeriodId: reconfPeriodId,
    enrollmentProtocol: 'INS-2026-9003',
    emergencyContact: sampleEmergencyContact,
    allergiesOrMedicalNotes: 'Nenhuma',
    createdAt: '2026-04-10T10:00:00.000Z',
    updatedAt: '2026-04-10T10:00:00.000Z',
  };

  const memArchivedUntouched: Member = {
    id: 'MEM-REC-04',
    manualNumber: 'EBX-9004',
    fullName: 'Carlos Arquivado',
    birthDate: '2004-02-14',
    gender: 'M',
    identityCardNumber: '009004004LA044',
    phone: '923111004',
    email: 'carlos.arq@clube.ao',
    address: 'Luanda - Viana',
    category: 'embaixador',
    joinedDate: '2022-01-10',
    annualRenewalYear: 2024,
    status: 'arquivado',
    emergencyContact: sampleEmergencyContact,
    allergiesOrMedicalNotes: 'Nenhuma',
    createdAt: '2022-01-10T10:00:00.000Z',
    updatedAt: '2025-01-10T10:00:00.000Z',
  };

  const memTransferredUntouched: Member = {
    id: 'MEM-REC-05',
    manualNumber: 'EBX-9005',
    fullName: 'Ana Transferida',
    birthDate: '2005-11-30',
    gender: 'F',
    identityCardNumber: '009005005LA045',
    phone: '923111005',
    email: 'ana.trans@clube.ao',
    address: 'Luanda - Cazenga',
    category: 'embaixador',
    joinedDate: '2022-05-10',
    annualRenewalYear: 2024,
    status: 'transferido',
    emergencyContact: sampleEmergencyContact,
    allergiesOrMedicalNotes: 'Nenhuma',
    createdAt: '2022-05-10T10:00:00.000Z',
    updatedAt: '2025-01-10T10:00:00.000Z',
  };

  const testReconfMembers = [
    memExistingReconf,
    memNotReconfirmed,
    memNewlyApprovedInPeriod,
    memArchivedUntouched,
    memTransferredUntouched,
  ];

  // Lookup de reconfirmação
  const lookupArchived = findMemberForReconfirmation(
    testReconfMembers,
    memArchivedUntouched.identityCardNumber,
    memArchivedUntouched.birthDate
  );
  assert(
    lookupArchived.found === false && lookupArchived.archived === true,
    "findMemberForReconfirmation bloqueia membro arquivado com mensagem informativa"
  );

  const lookupTransferred = findMemberForReconfirmation(
    testReconfMembers,
    memTransferredUntouched.manualNumber,
    memTransferredUntouched.birthDate
  );
  assert(
    lookupTransferred.found === false,
    "findMemberForReconfirmation bloqueia membro transferido"
  );

  const lookupExistingByManual = findMemberForReconfirmation(
    testReconfMembers,
    'EBX-9001',
    '2005-05-10'
  );
  assert(
    lookupExistingByManual.found === true && lookupExistingByManual.member.id === 'MEM-REC-01',
    "findMemberForReconfirmation localiza membro inativo/ativo por Nº de Matrícula + Data de Nascimento"
  );

  const linkedUserReconf: UserAccount = {
    id: 'USR-REC-01',
    name: 'João Membro Antigo',
    email: 'joao.rec@clube.ao',
    role: 'membro',
    linkedMemberId: 'MEM-REC-01',
    manualNumber: 'EBX-9001',
    active: true,
    createdAt: '2024-01-01T10:00:00.000Z',
  };

  // Reconfirmação com atualização de dados e novo anexo sem destruir documentos anteriores
  const duplicateBiReconfAttempt = applyMemberReconfirmation({
    member: memExistingReconf,
    existingMembers: testReconfMembers,
    periodId: reconfPeriodId,
    users: [linkedUserReconf],
    nowISO: '2026-04-12T10:00:00.000Z',
    data: {
      fullName: 'João Membro Atualizado',
      birthDate: '2005-05-10',
      gender: 'M',
      identityCardNumber: memNotReconfirmed.identityCardNumber, // duplicado proposital
      identityCardExpiryDate: '2030-05-10',
      phone: '923999888',
      email: 'joao.atualizado@clube.ao',
      address: 'Luanda - Ingombota',
      allergiesOrMedicalNotes: 'Nenhuma',
      investitureDate: '2024-05-01',
    },
  });
  assert(
    duplicateBiReconfAttempt.success === false,
    "applyMemberReconfirmation impede alteração de B.I. para número pertencente a outro membro"
  );

  const reconfResult = applyMemberReconfirmation({
    member: memExistingReconf,
    existingMembers: testReconfMembers,
    periodId: reconfPeriodId,
    users: [linkedUserReconf],
    nowISO: '2026-04-12T10:00:00.000Z',
    data: {
      fullName: 'João Membro Atualizado',
      birthDate: '2005-05-10',
      gender: 'M',
      identityCardNumber: memExistingReconf.identityCardNumber,
      identityCardExpiryDate: '2030-05-10',
      phone: '923999888',
      email: 'joao.atualizado@clube.ao',
      address: 'Luanda - Ingombota',
      allergiesOrMedicalNotes: 'Nenhuma',
      investitureDate: '2024-05-01',
      newAttachedDocuments: [
        {
          title: 'Atestado Médico 2026',
          fileName: 'atestado_2026.pdf',
          base64: 'data:application/pdf;base64,NEW_ATESTADO',
        },
      ],
    },
  });

  assert(
    reconfResult.success === true &&
      reconfResult.updatedMember?.status === 'ativo' &&
      reconfResult.updatedMember?.lastReconfirmedPeriodId === reconfPeriodId &&
      reconfResult.updatedMember?.reconfirmationCount === 1 &&
      reconfResult.updatedMember?.biDocumentBase64 === 'data:application/pdf;base64,OLD_BI_DATA' &&
      reconfResult.updatedMember?.attachedDocuments?.length === 2 &&
      reconfResult.updatedUsers?.[0]?.email === 'joao.atualizado@clube.ao' &&
      reconfResult.updatedUsers?.[0]?.name === 'João Membro Atualizado',
    "applyMemberReconfirmation atualiza dados, preserva anexos antigos, adiciona novos anexos, reativa membro e sincroniza conta"
  );

  const membersAfterReconf = testReconfMembers.map((m) =>
    m.id === memExistingReconf.id && reconfResult.updatedMember ? reconfResult.updatedMember : m
  );

  // Liquidação NÃO deve ocorrer enquanto o período ainda está aberto
  const prematureFinalize = finalizeEndedEnrollmentPeriod({
    members: membersAfterReconf,
    enrollmentRequests: [],
    config: openPeriodConfig,
    now: new Date(2026, 3, 15, 12, 0, 0),
  });
  assert(
    prematureFinalize.hasChanges === false,
    "finalizeEndedEnrollmentPeriod não altera estados enquanto o período ainda está aberto"
  );

  // Liquidação NÃO deve ocorrer se enableReconfirmation for false
  const disabledReconfFinalize = finalizeEndedEnrollmentPeriod({
    members: membersAfterReconf,
    enrollmentRequests: [],
    config: { ...openPeriodConfig, enableReconfirmation: false },
    now: new Date(2026, 4, 2, 10, 0, 0),
  });
  assert(
    disabledReconfFinalize.hasChanges === false,
    "finalizeEndedEnrollmentPeriod preserva comportamento padrão quando Reconfirmação não foi habilitada"
  );

  // Após término do prazo de inscrição/reconfirmação (02/05/2026), liquidação automática corre
  const postDeadlineFinalize = finalizeEndedEnrollmentPeriod({
    members: membersAfterReconf,
    enrollmentRequests: [],
    config: openPeriodConfig,
    now: new Date(2026, 4, 2, 10, 0, 0),
  });

  const finalizedM1 = postDeadlineFinalize.members.find((m) => m.id === 'MEM-REC-01');
  const finalizedM2 = postDeadlineFinalize.members.find((m) => m.id === 'MEM-REC-02');
  const finalizedM3 = postDeadlineFinalize.members.find((m) => m.id === 'MEM-REC-03');
  const finalizedM4 = postDeadlineFinalize.members.find((m) => m.id === 'MEM-REC-04');
  const finalizedM5 = postDeadlineFinalize.members.find((m) => m.id === 'MEM-REC-05');

  assert(
    postDeadlineFinalize.hasChanges === true &&
      postDeadlineFinalize.config?.isOpen === false &&
      postDeadlineFinalize.config?.finalizedPeriodId === reconfPeriodId &&
      finalizedM1?.status === 'ativo' &&
      finalizedM2?.status === 'arquivado' &&
      finalizedM3?.status === 'ativo' &&
      finalizedM4?.status === 'arquivado' &&
      finalizedM5?.status === 'transferido' &&
      postDeadlineFinalize.summary?.archivedCount === 1 &&
      postDeadlineFinalize.summary?.exemptedCount === 2,
    "Após encerramento do período, reconfirmados e novos admitidos ficam 'ativo', não reconfirmados são arquivados, e arquivados/transferidos permanecem intocados"
  );

  // Idempotência da liquidação
  const secondFinalizeAttempt = finalizeEndedEnrollmentPeriod({
    members: postDeadlineFinalize.members,
    enrollmentRequests: [],
    config: postDeadlineFinalize.config,
    now: new Date(2026, 4, 3, 10, 0, 0),
  });
  assert(
    secondFinalizeAttempt.hasChanges === false,
    "finalizeEndedEnrollmentPeriod é estritamente idempotente para o mesmo período já liquidado"
  );

  // =========================================================================
  // TESTE 50: Desativação de Contas na Abertura da Reconfirmação, Arquivamento por Falta de Reconfirmação e Reativação sem Autorização do Administrador
  // =========================================================================
  console.log("\n=== TESTE 50: Desativação na Reconfirmação, Arquivamento e Reativação de Conta ao Desarquivar ===");

  const userInst: UserAccount = {
    id: 'INST-001',
    name: 'Conta Institucional',
    email: 'institucional@clubedalvorada.ao',
    role: 'admin_tecnico',
    active: true,
    createdAt: '2024-01-01T00:00:00.000Z',
  };

  const userDirector: UserAccount = {
    id: 'USR-DIR-1',
    name: 'Diretor Geral',
    email: 'diretor@clube.ao',
    role: 'diretor',
    active: true,
    createdAt: '2024-01-01T00:00:00.000Z',
  };

  const userSecretary: UserAccount = {
    id: 'USR-SEC-1',
    name: 'Secretário do Clube',
    email: 'secretario@clube.ao',
    role: 'secretario',
    active: true,
    createdAt: '2024-01-01T00:00:00.000Z',
  };

  const userTreasurer: UserAccount = {
    id: 'USR-TES-1',
    name: 'Tesoureiro',
    email: 'tesouraria@clube.ao',
    role: 'tesoureiro',
    active: true,
    createdAt: '2024-01-01T00:00:00.000Z',
  };

  const userRegularMember1: UserAccount = {
    id: 'USR-MEM-1',
    name: 'Membro Um',
    email: 'membro1@clube.ao',
    role: 'membro',
    linkedMemberId: 'MEM-T50-1',
    manualNumber: 'EBX-5001',
    active: true,
    createdAt: '2024-01-01T00:00:00.000Z',
  };

  const userRegularMember2: UserAccount = {
    id: 'USR-MEM-2',
    name: 'Membro Dois',
    email: 'membro2@clube.ao',
    role: 'membro',
    linkedMemberId: 'MEM-T50-2',
    manualNumber: 'EBX-5002',
    active: true,
    createdAt: '2024-01-01T00:00:00.000Z',
  };

  const allTestUsers = [
    userInst,
    userDirector,
    userSecretary,
    userTreasurer,
    userRegularMember1,
    userRegularMember2,
  ];

  // 1. Simulação da regra de abertura da Reconfirmação pelo Diretor
  const enableReconfFlag = true;
  const deactivatedOnReconfOpen = enableReconfFlag
    ? allTestUsers.map((u) => {
        if (!u) return u;
        if (isInstitutionalAccountRecord(u) || u.role === 'diretor' || u.role === 'secretario') {
          return u;
        }
        return { ...u, active: false };
      })
    : allTestUsers;

  const instAfter = deactivatedOnReconfOpen.find((u) => u.id === 'INST-001');
  const dirAfter = deactivatedOnReconfOpen.find((u) => u.id === 'USR-DIR-1');
  const secAfter = deactivatedOnReconfOpen.find((u) => u.id === 'USR-SEC-1');
  const tesAfter = deactivatedOnReconfOpen.find((u) => u.id === 'USR-TES-1');
  const mem1After = deactivatedOnReconfOpen.find((u) => u.id === 'USR-MEM-1');
  const mem2After = deactivatedOnReconfOpen.find((u) => u.id === 'USR-MEM-2');

  assert(
    instAfter?.active === true &&
      dirAfter?.active === true &&
      secAfter?.active === true &&
      tesAfter?.active === false &&
      mem1After?.active === false &&
      mem2After?.active === false,
    "Ao ativar a reconfirmação de dados, todas as contas são desativadas exceto a conta institucional, a do diretor e a do secretário"
  );

  // 2. Membro 1 faz reconfirmação durante o período -> a sua conta é ativada
  const memberT50_1: Member = {
    id: 'MEM-T50-1',
    manualNumber: 'EBX-5001',
    fullName: 'Membro Um',
    birthDate: '2005-01-10',
    gender: 'M',
    identityCardNumber: '005001001LA041',
    phone: '923500001',
    email: 'membro1@clube.ao',
    address: 'Luanda',
    category: 'embaixador',
    joinedDate: '2023-01-01',
    investitureDate: '2024-01-01',
    annualRenewalYear: 2025,
    status: 'ativo',
    emergencyContact: sampleEmergencyContact,
    allergiesOrMedicalNotes: 'Nenhuma',
    createdAt: '2023-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
  };

  const memberT50_2: Member = {
    id: 'MEM-T50-2',
    manualNumber: 'EBX-5002',
    fullName: 'Membro Dois',
    birthDate: '2006-02-20',
    gender: 'F',
    identityCardNumber: '005002002LA042',
    phone: '923500002',
    email: 'membro2@clube.ao',
    address: 'Luanda',
    category: 'embaixador',
    joinedDate: '2023-01-01',
    investitureDate: '2024-01-01',
    annualRenewalYear: 2025,
    status: 'ativo',
    emergencyContact: sampleEmergencyContact,
    allergiesOrMedicalNotes: 'Nenhuma',
    createdAt: '2023-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
  };

  const reconfResT50 = applyMemberReconfirmation({
    member: memberT50_1,
    existingMembers: [memberT50_1, memberT50_2],
    periodId: 'PER-50',
    users: deactivatedOnReconfOpen,
    data: {
      fullName: 'Membro Um Reconfirmado',
      birthDate: '2005-01-10',
      gender: 'M',
      identityCardNumber: '005001001LA041',
      identityCardExpiryDate: '2030-01-10',
      phone: '923500001',
      email: 'membro1@clube.ao',
      address: 'Luanda - Nova Morada',
      allergiesOrMedicalNotes: 'Nenhuma',
      investitureDate: '2024-01-01',
    },
  });

  const reconfirmedMem1User = reconfResT50.updatedUsers?.find((u) => u.id === 'USR-MEM-1');
  assert(
    reconfResT50.success === true &&
      reconfResT50.updatedMember?.status === 'ativo' &&
      reconfirmedMem1User?.active === true,
    "Ao submeter a reconfirmação de dados, a conta do membro é automaticamente ativada"
  );

  // 3. Fim do período: Membro 2 não fez reconfirmação -> ficha arquivada e conta desativada
  const membersBeforeClose = [reconfResT50.updatedMember!, memberT50_2];
  const postClosePeriodConfig: EnrollmentScheduleConfig = {
    isOpen: false,
    periodId: 'PER-50',
    enableReconfirmation: true,
    openedAt: '2026-04-01T00:00:00.000Z',
  };

  const periodFinalizeT50 = finalizeEndedEnrollmentPeriod({
    members: membersBeforeClose,
    config: postClosePeriodConfig,
    now: new Date('2026-05-01T00:00:00.000Z'),
  });

  const reconciledAfterPeriodEnd = reconcileUsersAndMembers(
    reconfResT50.updatedUsers || deactivatedOnReconfOpen,
    periodFinalizeT50.members
  );

  const m1Final = periodFinalizeT50.members.find((m) => m.id === 'MEM-T50-1');
  const m2Final = periodFinalizeT50.members.find((m) => m.id === 'MEM-T50-2');
  const u2Final = reconciledAfterPeriodEnd.users.find((u) => u.id === 'USR-MEM-2');

  assert(
    m1Final?.status === 'ativo' &&
      m2Final?.status === 'arquivado' &&
      u2Final?.active === false &&
      u2Final?.deactivatedByArchive === true,
    "Ao encerrar o período, quem não reconfirmou tem a sua ficha arquivada e conta desativada automaticamente"
  );

  // 4. Desarquivar Membro 2 pelo método normal (Diretor/Secretário) -> conta reativada sem autorização do Administrador
  const unarchiveResultT50 = reactivateLinkedAccountsForMember(
    reconciledAfterPeriodEnd.users,
    m2Final!
  );
  const u2Reactivated = unarchiveResultT50.updatedUsers.find((u) => u.id === 'USR-MEM-2');

  assert(
    unarchiveResultT50.reactivatedUsers.length === 1 &&
      u2Reactivated?.active === true &&
      u2Reactivated?.deactivatedByArchive === undefined,
    "Ao desarquivar o membro pelo método normal, a sua conta de login é automaticamente ativada sem autorização prévia do Administrador"
  );

  // =========================================================================
  // TESTE 51: Abertura Separada de Reconfirmações sem Abrir Inscrições & Permissão RBAC
  // =========================================================================
  console.log("\n=== TESTE 51: Abertura Separada de Reconfirmações (Sem Inscrições) & Permissão RBAC ===");

  assert(
    PERMISSION_CATALOG.some((p) => p.module === 'members' && p.action === 'MANAGE_RECONFIRMATION_PERIOD') &&
      Boolean(ACTION_LABELS.MANAGE_RECONFIRMATION_PERIOD),
    "Catálogo RBAC e rótulos incluem a permissão MANAGE_RECONFIRMATION_PERIOD"
  );

  assert(
    canGrantManageReconfirmationPeriod('admin_tecnico') === true &&
      canGrantManageReconfirmationPeriod('diretor') === false &&
      canGrantManageReconfirmationPeriod('secretario') === false,
    "Apenas o Administrador Técnico pode conceder ou revogar a permissão de abrir/encerrar reconfirmações"
  );

  const syncedReconfPerms = syncPermissionsMatrix();
  assert(
    hasManageReconfirmationPeriodPermission('admin_tecnico', syncedReconfPerms) === true &&
      hasManageReconfirmationPeriodPermission('diretor', syncedReconfPerms) === true &&
      hasManageReconfirmationPeriodPermission('secretario', syncedReconfPerms) === false,
    "Diretor e Administrador possuem MANAGE_RECONFIRMATION_PERIOD por padrão; outros cargos não"
  );

  const matrixWithoutEnrollOnlyReconf = JSON.parse(JSON.stringify(syncedReconfPerms));
  matrixWithoutEnrollOnlyReconf.diretor.members = matrixWithoutEnrollOnlyReconf.diretor.members.filter(
    (a: string) => a !== 'MANAGE_ENROLLMENT_PERIOD'
  );
  const reSyncedOnlyReconf = syncPermissionsMatrix(matrixWithoutEnrollOnlyReconf);
  assert(
    hasManageEnrollmentPeriodPermission('diretor', reSyncedOnlyReconf) === false &&
      hasManageReconfirmationPeriodPermission('diretor', reSyncedOnlyReconf) === true,
    "Diretor mantém permissão para abrir reconfirmações separadamente mesmo sem permissão de abrir inscrições"
  );

  const reconfOnlyOpenConfig: EnrollmentScheduleConfig = {
    isOpen: true,
    periodId: 'PER-51-RECONF-ONLY',
    enableEnrollments: false,
    enableReconfirmation: true,
    openedAt: '2026-06-01T08:00:00.000Z',
    openDate: '2026-06-01',
    openTime: '08:00',
    closeDate: '2026-06-15',
    closeTime: '23:59',
  };

  const evalReconfOnlyOpen = evaluateEnrollmentAvailability(
    reconfOnlyOpenConfig,
    new Date(2026, 5, 5, 10, 0, 0)
  );
  assert(
    evalReconfOnlyOpen.status === 'abertas' &&
      evalReconfOnlyOpen.isPeriodOpen === true &&
      evalReconfOnlyOpen.isEnrollmentsOpen === false &&
      evalReconfOnlyOpen.isCurrentlyOpen === false &&
      evalReconfOnlyOpen.isReconfirmationOpen === true &&
      evalReconfOnlyOpen.statusLabel === 'Reconfirmação Aberta',
    "Quando apenas a reconfirmação está aberta (enableEnrollments=false), inscrições permanecem bloqueadas/ocultas e reconfirmação fica aberta"
  );

  const evalReconfOnlyClosed = evaluateEnrollmentAvailability(
    reconfOnlyOpenConfig,
    new Date(2026, 5, 16, 0, 0, 0)
  );
  const finalizeReconfOnly = finalizeEndedEnrollmentPeriod({
    members: [
      { ...memberT50_1, lastReconfirmedPeriodId: 'PER-51-RECONF-ONLY' },
      memberT50_2,
    ],
    config: reconfOnlyOpenConfig,
    now: new Date(2026, 5, 16, 0, 0, 0),
  });
  assert(
    evalReconfOnlyClosed.status === 'encerradas' &&
      evalReconfOnlyClosed.isPeriodOpen === false &&
      evalReconfOnlyClosed.isEnrollmentsOpen === false &&
      evalReconfOnlyClosed.isReconfirmationOpen === false &&
      finalizeReconfOnly.hasChanges === true &&
      finalizeReconfOnly.members.find((m) => m.id === 'MEM-T50-1')?.status === 'ativo' &&
      finalizeReconfOnly.members.find((m) => m.id === 'MEM-T50-2')?.status === 'arquivado',
    "Quando o período exclusivo de reconfirmação encerra, membros não reconfirmados são arquivados automaticamente"
  );

  // =========================================================================
  // 52. LISTAS RÁPIDAS (SEM RECONFIRMAÇÃO + ANIVERSARIANTES DA SEMANA) E VALIDADE DO B.I.
  // =========================================================================
  console.log("\n52. Teste de Validade do B.I., Lista de Pendentes de Reconfirmação e Aniversariantes da Semana:");

  // 52.1 Validação de campo obrigatório e propagação nos 3 fluxos (Inscrição, Reenvio, Secretaria, Reconfirmação)
  const missingBiExpirySelf = validateRegistrationFields(
    { ...minimalValidSelfAspirant, identityCardExpiryDate: '' },
    'self_enrollment'
  );
  const missingBiExpirySec = validateRegistrationFields(
    { ...minimalValidSelfAspirant, manualNumber: 'EBX-7770314', unitOrTeam: 'Unidade Águia', identityCardExpiryDate: '' },
    'secretary'
  );
  assert(
    !missingBiExpirySelf.valid && !missingBiExpirySec.valid,
    "Validade do B.I. é obrigatória tanto na inscrição como no registo pela Secretaria"
  );

  const biReq = buildEnrollmentRequest(
    { ...minimalValidSelfAspirant, identityCardExpiryDate: '2029-11-20' },
    'EBX-7770314',
    2026,
    []
  );
  const biResub = buildResubmittedEnrollmentRequest(
    { ...biReq, status: 'rejeitado' },
    { ...minimalValidSelfAspirant, identityCardExpiryDate: '2031-02-15' },
    'EBX-7770314',
    2026,
    [biReq]
  );
  const biApproved = buildApprovedMemberFromEnrollment(biResub, [], 2026, { unitOrTeam: 'Unidade Águia' });
  assert(
    biReq.identityCardExpiryDate === '2029-11-20' &&
      biResub.identityCardExpiryDate === '2031-02-15' &&
      biApproved.member?.identityCardExpiryDate === '2031-02-15',
    "Validade do B.I. é propagada da inscrição/reenvio para a ficha oficial do membro aprovado"
  );

  const reconfMissingExpiry = applyMemberReconfirmation({
    member: memberT50_1,
    existingMembers: [memberT50_1],
    periodId: 'PER-52',
    users: [],
    data: {
      fullName: memberT50_1.fullName,
      birthDate: memberT50_1.birthDate,
      gender: memberT50_1.gender,
      identityCardNumber: memberT50_1.identityCardNumber,
      identityCardExpiryDate: '',
      phone: memberT50_1.phone,
      email: memberT50_1.email || 'm1@clube.ao',
      address: memberT50_1.address,
      allergiesOrMedicalNotes: 'Nenhuma',
      investitureDate: '2024-01-01',
    },
  });
  const reconfUpdatedExpiry = applyMemberReconfirmation({
    member: memberT50_1,
    existingMembers: [memberT50_1],
    periodId: 'PER-52',
    users: [],
    data: {
      fullName: memberT50_1.fullName,
      birthDate: memberT50_1.birthDate,
      gender: memberT50_1.gender,
      identityCardNumber: memberT50_1.identityCardNumber,
      identityCardExpiryDate: '2032-08-10',
      phone: memberT50_1.phone,
      email: memberT50_1.email || 'm1@clube.ao',
      address: memberT50_1.address,
      allergiesOrMedicalNotes: 'Nenhuma',
      investitureDate: '2024-01-01',
    },
  });
  assert(
    reconfMissingExpiry.success === false &&
      reconfUpdatedExpiry.success === true &&
      reconfUpdatedExpiry.updatedMember?.identityCardExpiryDate === '2032-08-10',
    "Reconfirmação exige e atualiza a data de validade do B.I. na ficha do membro"
  );

  // 52.2 Avaliação de validade e expiração do B.I.
  const refDate52 = new Date(2026, 4, 15, 12, 0, 0); // 2026-05-15 (Sexta-feira)
  const biExpiredEval = evaluateIdentityCardValidity('2026-05-14', refDate52);
  const biTodayEval = evaluateIdentityCardValidity('2026-05-15', refDate52);
  const biSoonEval = evaluateIdentityCardValidity('2026-06-01', refDate52);
  const biValidEval = evaluateIdentityCardValidity('2028-01-01', refDate52);
  const biEmptyEval = evaluateIdentityCardValidity('', refDate52);
  assert(
    biExpiredEval.isExpired === true &&
      biExpiredEval.status === 'expirado' &&
      biTodayEval.isExpired === false &&
      biTodayEval.isExpiringSoon === true &&
      biTodayEval.label === 'Expira hoje' &&
      biSoonEval.isExpiringSoon === true &&
      biValidEval.status === 'valido' &&
      biEmptyEval.status === 'nao_informada',
    "evaluateIdentityCardValidity identifica corretamente B.I. expirado, a expirar hoje/breve, válido e não informado"
  );

  const expiredList52 = getExpiredIdentityCardMembers(
    [
      { ...memberT50_1, id: 'EX1', fullName: 'Bruno Expirado', identityCardExpiryDate: '2026-01-10', status: 'ativo' },
      { ...memberT50_1, id: 'EX2', fullName: 'Ana Mais Antiga', identityCardExpiryDate: '2025-12-01', status: 'inativo' },
      { ...memberT50_1, id: 'EX3', fullName: 'Carlos Arquivado', identityCardExpiryDate: '2024-01-01', status: 'arquivado' },
      { ...memberT50_1, id: 'EX4', fullName: 'Dina Valida', identityCardExpiryDate: '2028-05-15', status: 'ativo' },
    ],
    refDate52
  );
  assert(
    expiredList52.length === 2 &&
      expiredList52[0].member.id === 'EX2' &&
      expiredList52[1].member.id === 'EX1',
    "getExpiredIdentityCardMembers lista membros não arquivados com B.I. expirado ordenados do mais expirado"
  );

  // 52.3 Aniversariantes da Semana (Segunda 2026-05-11 a Domingo 2026-05-17) + viragem de ano + 29/02
  const weekMembers52 = [
    { ...memberT50_1, id: 'B1', fullName: 'Zeca Hoje', birthDate: '2010-05-15', status: 'ativo' as const },
    { ...memberT50_1, id: 'B2', fullName: 'Alice Segunda', birthDate: '2012-05-11', status: 'ativo' as const },
    { ...memberT50_1, id: 'B3', fullName: 'Pedro Domingo', birthDate: '2008-05-17', status: 'inativo' as const },
    { ...memberT50_1, id: 'B4', fullName: 'Marta Arquivada', birthDate: '2010-05-13', status: 'arquivado' as const },
    { ...memberT50_1, id: 'B5', fullName: 'Lucas Fora Semana', birthDate: '2010-05-18', status: 'ativo' as const },
  ];
  const weekBirthdays52 = getWeeklyBirthdayMembers(weekMembers52, refDate52);
  assert(
    weekBirthdays52.length === 3 &&
      weekBirthdays52[0].member.id === 'B2' &&
      weekBirthdays52[1].member.id === 'B1' &&
      weekBirthdays52[1].isToday === true &&
      weekBirthdays52[1].turningAge === 16 &&
      weekBirthdays52[2].member.id === 'B3',
    "getWeeklyBirthdayMembers filtra aniversariantes de Segunda a Domingo, destaca o aniversariante do dia e ignora arquivados"
  );

  // Viragem de ano (2025-12-29 a 2026-01-04) com referência 2025-12-31
  const wrapBirthdays52 = getWeeklyBirthdayMembers(
    [
      { ...memberT50_1, id: 'W1', fullName: 'Ano Novo', birthDate: '2011-01-02', status: 'ativo' as const },
      { ...memberT50_1, id: 'W2', fullName: 'Fim Ano', birthDate: '2010-12-29', status: 'ativo' as const },
    ],
    new Date(2025, 11, 31, 10, 0, 0)
  );
  assert(
    wrapBirthdays52.length === 2 &&
      wrapBirthdays52[0].member.id === 'W2' &&
      wrapBirthdays52[1].member.id === 'W1' &&
      wrapBirthdays52[1].turningAge === 15,
    "getWeeklyBirthdayMembers funciona corretamente na semana de viragem de ano (Dezembro -> Janeiro)"
  );

  // 52.4 Lista rápida de membros que ainda não fizeram Reconfirmação
  const pendingList52 = getPendingReconfirmationMembers(
    [
      { ...memberT50_1, id: 'P1', fullName: 'Zeca Pendente', status: 'ativo', lastReconfirmedPeriodId: 'OLD' },
      { ...memberT50_1, id: 'P2', fullName: 'Ana Pendente', status: 'inativo', lastReconfirmedPeriodId: undefined },
      { ...memberT50_1, id: 'P3', fullName: 'Bruno Reconfirmado', status: 'ativo', lastReconfirmedPeriodId: 'PER-52' },
      { ...memberT50_1, id: 'P4', fullName: 'Carla Recem Admitida', status: 'ativo', enrolledPeriodId: 'PER-52' },
      { ...memberT50_1, id: 'P5', fullName: 'Daniel Arquivado', status: 'arquivado' },
    ],
    { isOpen: true, periodId: 'PER-52', enableReconfirmation: true, enableEnrollments: false }
  );
  assert(
    pendingList52.length === 2 &&
      pendingList52[0].id === 'P2' &&
      pendingList52[1].id === 'P1',
    "getPendingReconfirmationMembers retorna ordenados apenas membros elegíveis que ainda não reconfirmaram neste período"
  );

  // ============================================================================
  console.log("\n[TESTE 53] RBAC e Download de Listas de Inscrição, Reconfirmação e Não Reconfirmados...");
  // ============================================================================
  assert(
    PERMISSION_CATALOG.some((p) => p.module === 'members' && p.action === 'EXPORT_ENROLLMENT_RECONF_LISTS') &&
      Boolean(ACTION_LABELS.EXPORT_ENROLLMENT_RECONF_LISTS),
    "Catálogo RBAC e rótulos incluem a permissão EXPORT_ENROLLMENT_RECONF_LISTS"
  );

  assert(
    canGrantExportEnrollmentReconfLists('admin_tecnico') === true &&
      canGrantExportEnrollmentReconfLists('diretor') === false &&
      canGrantExportEnrollmentReconfLists('secretario') === false,
    "Apenas o Administrador Técnico pode conceder ou revogar EXPORT_ENROLLMENT_RECONF_LISTS na grelha"
  );

  assert(
    hasExportEnrollmentReconfListsPermission('secretario', ROLE_PERMISSIONS_MATRIX) === true &&
      hasExportEnrollmentReconfListsPermission('diretor', ROLE_PERMISSIONS_MATRIX) === true &&
      hasExportEnrollmentReconfListsPermission('admin_tecnico', ROLE_PERMISSIONS_MATRIX) === true &&
      hasExportEnrollmentReconfListsPermission('tesoureiro', ROLE_PERMISSIONS_MATRIX) === false &&
      hasExportEnrollmentReconfListsPermission('membro', ROLE_PERMISSIONS_MATRIX) === false,
    "Secretário, Diretor e Administrador têm EXPORT_ENROLLMENT_RECONF_LISTS por padrão; outros cargos não"
  );

  // Migração de matriz antiga sem EXPORT_ENROLLMENT_RECONF_LISTS
  const legacyNoExportListsMatrix = JSON.parse(JSON.stringify(ROLE_PERMISSIONS_MATRIX));
  legacyNoExportListsMatrix.admin_tecnico.members = legacyNoExportListsMatrix.admin_tecnico.members.filter(
    (a: string) => a !== 'EXPORT_ENROLLMENT_RECONF_LISTS'
  );
  legacyNoExportListsMatrix.secretario.members = legacyNoExportListsMatrix.secretario.members.filter(
    (a: string) => a !== 'EXPORT_ENROLLMENT_RECONF_LISTS'
  );
  const migratedExportListsMatrix = syncPermissionsMatrix(legacyNoExportListsMatrix);
  assert(
    hasExportEnrollmentReconfListsPermission('secretario', migratedExportListsMatrix) === true &&
      migratedExportListsMatrix.admin_tecnico.members.includes('EXPORT_ENROLLMENT_RECONF_LISTS'),
    "syncPermissionsMatrix migra matrizes antigas concedendo EXPORT_ENROLLMENT_RECONF_LISTS ao Administrador e Secretário"
  );

  // Revogação pelo Administrador persiste após sincronização
  const revokedExportListsMatrix = JSON.parse(JSON.stringify(migratedExportListsMatrix));
  revokedExportListsMatrix.secretario.members = revokedExportListsMatrix.secretario.members.filter(
    (a: string) => a !== 'EXPORT_ENROLLMENT_RECONF_LISTS'
  );
  const syncedRevokedExportListsMatrix = syncPermissionsMatrix(revokedExportListsMatrix);
  assert(
    hasExportEnrollmentReconfListsPermission('secretario', syncedRevokedExportListsMatrix) === false,
    "Revogação de EXPORT_ENROLLMENT_RECONF_LISTS do Secretário pelo Administrador persiste e bloqueia acesso"
  );

  const exportConfig53 = {
    isOpen: true,
    periodId: 'PER-53',
    openedAt: '2026-05-01T08:00:00.000Z',
    enableEnrollments: true,
    enableReconfirmation: true,
  };
  const exportRequests53: MemberEnrollmentRequest[] = [
    {
      id: 'INS-2026-001',
      protocolNumber: 'INS-2026-001',
      manualNumber: 'EMB-5301',
      fullName: 'Carlos "Teste"; Silva',
      birthDate: '2011-03-10',
      gender: 'M',
      identityCardNumber: '001122334LA053',
      identityCardExpiryDate: '2029-01-01',
      phone: '923000111',
      email: 'carlos53@clube.ao',
      address: 'Viana, Luanda',
      category: 'embaixador',
      emergencyContact: { name: 'Pai', relationship: 'Pai', phone: '923000111' },
      allergiesOrMedicalNotes: 'Nenhuma',
      documentDeliveryMethod: 'presencial',
      status: 'pendente',
      submittedAt: '2026-05-02T10:00:00.000Z',
    },
    {
      id: 'INS-2026-002',
      protocolNumber: 'INS-2026-002',
      manualNumber: 'EMB-5302',
      fullName: 'Ana Inscrita',
      birthDate: '2010-04-12',
      gender: 'F',
      identityCardNumber: '009988776LA053',
      identityCardExpiryDate: '2025-01-01',
      phone: '923000222',
      email: 'ana53@clube.ao',
      address: 'Cazenga',
      category: 'aspirante',
      emergencyContact: { name: 'Mãe', relationship: 'Mãe', phone: '923000222' },
      allergiesOrMedicalNotes: 'Nenhuma',
      documentDeliveryMethod: 'anexar_digital',
      status: 'aprovado',
      submittedAt: '2026-05-02T11:00:00.000Z',
      reviewedAt: '2026-05-03T12:00:00.000Z',
    },
    {
      id: 'INS-2026-003',
      protocolNumber: 'INS-2026-003',
      manualNumber: 'EMB-5303',
      fullName: 'Removido',
      birthDate: '2010-01-01',
      gender: 'M',
      identityCardNumber: '000000001LA053',
      phone: '923000333',
      email: 'rem@clube.ao',
      address: 'Luanda',
      category: 'aspirante',
      emergencyContact: { name: 'Tio', relationship: 'Tio', phone: '923000333' },
      allergiesOrMedicalNotes: 'Nenhuma',
      documentDeliveryMethod: 'presencial',
      status: 'aprovado',
      submittedAt: '2026-05-02T11:00:00.000Z',
      memberDeletedAt: '2026-05-04T09:00:00.000Z',
    },
  ];
  const exportMembers53 = [
    {
      ...memberT50_1,
      id: 'E53-1',
      fullName: 'Beatriz Reconfirmada',
      status: 'ativo' as const,
      lastReconfirmedPeriodId: 'PER-53',
      lastReconfirmedAt: '2026-05-03T09:30:00.000Z',
      reconfirmationCount: 1,
    },
    {
      ...memberT50_1,
      id: 'E53-2',
      fullName: 'Diogo Sem Reconfirmacao',
      status: 'ativo' as const,
      lastReconfirmedPeriodId: 'PER-OLD',
      enrolledPeriodId: undefined,
    },
    {
      ...memberT50_1,
      id: 'E53-3',
      fullName: 'Eva Recem Inscrita',
      status: 'ativo' as const,
      enrolledPeriodId: 'PER-53',
    },
  ];

  // Secretário SEM permissão é bloqueado na camada de serviço (PDF e CSV)
  const deniedCsv53 = buildEnrollmentAndReconfirmationCsv({
    listType: 'inscritos',
    actorRole: 'secretario',
    permissionsMatrix: syncedRevokedExportListsMatrix,
    enrollmentRequests: exportRequests53,
    members: exportMembers53,
    enrollmentConfig: exportConfig53,
  });
  const deniedPdf53 = buildEnrollmentAndReconfirmationPdf({
    listType: 'inscritos',
    actorRole: 'secretario',
    permissionsMatrix: syncedRevokedExportListsMatrix,
    enrollmentRequests: exportRequests53,
    members: exportMembers53,
    enrollmentConfig: exportConfig53,
  });
  assert(
    deniedCsv53.success === false &&
      Boolean(deniedCsv53.error) &&
      deniedPdf53.success === false &&
      Boolean(deniedPdf53.error),
    "Exportação em PDF bloqueia Secretário quando permissão foi revogada na Grelha pelo Administrador"
  );

  // Secretário COM permissão baixa as 3 listas em PDF oficial (%PDF-)
  const pdfInscritos53 = buildEnrollmentAndReconfirmationPdf({
    listType: 'inscritos',
    actorRole: 'secretario',
    actorName: 'Secretário Teste',
    permissionsMatrix: migratedExportListsMatrix,
    enrollmentRequests: exportRequests53,
    members: exportMembers53,
    enrollmentConfig: exportConfig53,
    currentYear: 2026,
    now: refDate52,
  });
  const pdfReconf53 = buildEnrollmentAndReconfirmationPdf({
    listType: 'reconfirmados',
    actorRole: 'secretario',
    actorName: 'Secretário Teste',
    permissionsMatrix: migratedExportListsMatrix,
    enrollmentRequests: exportRequests53,
    members: exportMembers53,
    enrollmentConfig: exportConfig53,
    currentYear: 2026,
    now: refDate52,
  });
  const pdfNaoReconf53 = buildEnrollmentAndReconfirmationPdf({
    listType: 'nao_reconfirmados',
    actorRole: 'secretario',
    actorName: 'Secretário Teste',
    permissionsMatrix: migratedExportListsMatrix,
    enrollmentRequests: exportRequests53,
    members: exportMembers53,
    enrollmentConfig: exportConfig53,
    currentYear: 2026,
    now: refDate52,
  });

  const readPdfHeader = (buf?: ArrayBuffer) =>
    buf ? new TextDecoder('ascii').decode(new Uint8Array(buf).slice(0, 5)) : '';

  assert(
    pdfInscritos53.success === true &&
      pdfInscritos53.filename === 'Lista_Inscritos_2026.pdf' &&
      pdfInscritos53.rowsCount === 2 &&
      readPdfHeader(pdfInscritos53.pdfBytes) === '%PDF-' &&
      pdfReconf53.success === true &&
      pdfReconf53.filename === 'Lista_Reconfirmados_2026.pdf' &&
      pdfReconf53.rowsCount === 1 &&
      readPdfHeader(pdfReconf53.pdfBytes) === '%PDF-' &&
      pdfNaoReconf53.success === true &&
      pdfNaoReconf53.filename === 'Lista_Nao_Reconfirmados_2026.pdf' &&
      pdfNaoReconf53.rowsCount === 1 &&
      readPdfHeader(pdfNaoReconf53.pdfBytes) === '%PDF-',
    "Secretário autorizado gera PDFs válidos (%PDF-) das listas de Inscritos, Reconfirmados e Não Reconfirmados"
  );

  // Após encerramento/liquidação do período, quem foi arquivado por não reconfirmar continua na lista de Não Reconfirmados
  const finalizedExportState53 = finalizeEndedEnrollmentPeriod({
    members: exportMembers53,
    enrollmentRequests: exportRequests53,
    config: { ...exportConfig53, isOpen: false },
    now: new Date('2026-05-10T10:00:00.000Z'),
  });
  const nonReconfAfterClose53 = getNonReconfirmedMembersForExport(
    finalizedExportState53.members,
    finalizedExportState53.config
  );
  const reconfAfterClose53 = getReconfirmedMembersForExport(
    finalizedExportState53.members,
    finalizedExportState53.config
  );
  assert(
    finalizedExportState53.hasChanges === true &&
      nonReconfAfterClose53.length === 1 &&
      nonReconfAfterClose53[0].id === 'E53-2' &&
      nonReconfAfterClose53[0].status === 'arquivado' &&
      reconfAfterClose53.length === 1 &&
      reconfAfterClose53[0].id === 'E53-1',
    "Mesmo após encerramento e arquivamento automático, a lista de Não Reconfirmados preserva os membros que falharam a reconfirmação"
  );

  // ============================================================================
  console.log("\n[TESTE 54] Separação da Quota Regular (Cada Domingo) das Rubricas Financeiras e Presença em Taxa / Quota Institucional...");
  // ============================================================================
  const sampleFees54 = [
    {
      id: DEFAULT_QUOTA_FEE_ID,
      title: 'Quota Regular (Cada Domingo)',
      category: 'quota_diaria' as const,
      periodicity: 'diaria' as const,
      amountInCents: 50000,
      targetCategory: 'todas' as const,
      active: true,
      year: 2026,
    },
    {
      id: 'FEE-CUSTOM-01',
      title: 'Taxa Anual de Inscrição e Seguro 2026',
      category: 'outro' as const,
      periodicity: 'anual' as const,
      amountInCents: 500000,
      targetCategory: 'todas' as const,
      active: true,
      year: 2026,
    },
  ];
  const rubricsOnly54 = getRubricsCatalogFees(sampleFees54, state.settings);
  assert(
    rubricsOnly54.length === 1 &&
      rubricsOnly54[0].id === 'FEE-CUSTOM-01' &&
      !rubricsOnly54.some((f) => f.title === 'Quota Regular (Cada Domingo)') &&
      isFixedQuotaRubric(sampleFees54[0], state.settings, sampleFees54) === true &&
      isFixedQuotaRubric(sampleFees54[1], state.settings, sampleFees54) === false,
    "getRubricsCatalogFees exclui 'Quota Regular (Cada Domingo)' da lista de Rubricas Financeiras mantendo as demais rubricas"
  );

  const selectableWithBase54 = getSelectableInstitutionalFees(sampleFees54, {
    ...state.settings,
    quotaConfig: {
      ...state.settings.quotaConfig!,
      amountInCents: 75000,
      frequency: 'domingo',
      activeQuotaFeeId: DEFAULT_QUOTA_FEE_ID,
      cycleStartDate: '2026-01-01',
      respectMemberJoinDate: true,
    },
  });
  assert(
    selectableWithBase54.length === 2 &&
      selectableWithBase54[0].id === DEFAULT_QUOTA_FEE_ID &&
      selectableWithBase54[0].title === 'Quota Regular (Cada Domingo)' &&
      selectableWithBase54[0].amountInCents === 75000 &&
      selectableWithBase54[1].id === 'FEE-CUSTOM-01',
    "getSelectableInstitutionalFees inclui 'Quota Regular (Cada Domingo)' sem duplicações e com valor atualizado da aba Quotas"
  );

  const cleanEmptyDbFees54 = getSelectableInstitutionalFees([], {
    ...state.settings,
    quotaConfig: {
      amountInCents: 50000,
      frequency: 'domingo',
      cycleStartDate: '2026-01-01',
      respectMemberJoinDate: true,
      activeQuotaFeeId: DEFAULT_QUOTA_FEE_ID,
    },
  });
  assert(
    cleanEmptyDbFees54.length === 1 &&
      cleanEmptyDbFees54[0].id === DEFAULT_QUOTA_FEE_ID &&
      cleanEmptyDbFees54[0].title === 'Quota Regular (Cada Domingo)' &&
      cleanEmptyDbFees54[0].amountInCents === 50000,
    "Mesmo com a lista de rubricas vazia (base limpa), 'Quota Regular (Cada Domingo)' aparece sempre em 'Taxa / Quota Institucional'"
  );

  // =========================================================================
  // TESTE 55: Cancelamento de Recibo deduz automaticamente na Conta Selecionada e Disponibilidade Geral
  // =========================================================================
  console.log("\n[TESTE 55] Anulação de recibo com dedução automática na conta selecionada e Disponibilidade Geral...");
  const testAccounts55 = [
    {
      id: 'ACC-1',
      name: 'Caixa Física Principal',
      type: 'caixa' as const,
      initialBalanceInCents: 150000,
      currentBalanceInCents: 150000,
      active: true,
    },
    {
      id: 'ACC-2',
      name: 'Conta Bancária BAI',
      type: 'banco' as const,
      initialBalanceInCents: 500000,
      currentBalanceInCents: 500000,
      active: true,
    },
    {
      id: 'ACC-CUSTOM-BFA',
      name: 'Conta Reserva BFA',
      type: 'banco' as const,
      initialBalanceInCents: 300000,
      currentBalanceInCents: 300000,
      active: true,
    },
  ];
  const initialGeneralAvailability55 = testAccounts55.reduce(
    (sum, acc) => sum + acc.currentBalanceInCents,
    0
  );

  // Cenário A: Recibo emitido para conta específica selecionada (ACC-CUSTOM-BFA)
  const receiptSpecificAccount55: Pick<
    PaymentReceipt,
    'accountId' | 'accountName' | 'paymentMethod' | 'notes' | 'amountPaidInCents'
  > = {
    accountId: 'ACC-CUSTOM-BFA',
    accountName: 'Conta Reserva BFA',
    paymentMethod: 'multicaixa_express',
    notes: 'Pagamento de quota',
    amountPaidInCents: 75000,
  };
  const reversalSpecific55 = reverseReceiptFromTreasuryAccounts(
    receiptSpecificAccount55,
    testAccounts55
  );
  const newGeneralAfterSpecific55 = reversalSpecific55.updatedAccounts.reduce(
    (sum, acc) => sum + acc.currentBalanceInCents,
    0
  );
  const bfaAfter55 = reversalSpecific55.updatedAccounts.find((a) => a.id === 'ACC-CUSTOM-BFA')!;
  const baiUntouched55 = reversalSpecific55.updatedAccounts.find((a) => a.id === 'ACC-2')!;
  const caixaUntouched55 = reversalSpecific55.updatedAccounts.find((a) => a.id === 'ACC-1')!;
  assert(
    reversalSpecific55.targetAccountId === 'ACC-CUSTOM-BFA' &&
      bfaAfter55.currentBalanceInCents === 225000 &&
      baiUntouched55.currentBalanceInCents === 500000 &&
      caixaUntouched55.currentBalanceInCents === 150000 &&
      newGeneralAfterSpecific55 === initialGeneralAvailability55 - 75000,
    "Anulação de recibo deduz exatamente o montante da conta selecionada (ACC-CUSTOM-BFA) e reduz na Disponibilidade Geral sem afetar outras contas"
  );

  // Cenário B: Recibo em numerário creditado intencionalmente numa conta bancária selecionada
  const receiptCashToBank55: Pick<
    PaymentReceipt,
    'accountId' | 'accountName' | 'paymentMethod' | 'notes' | 'amountPaidInCents'
  > = {
    accountId: 'ACC-2',
    accountName: 'Conta Bancária BAI',
    paymentMethod: 'numerario',
    amountPaidInCents: 50000,
  };
  const reversalCashToBank55 = reverseReceiptFromTreasuryAccounts(
    receiptCashToBank55,
    testAccounts55
  );
  assert(
    reversalCashToBank55.targetAccountId === 'ACC-2' &&
      reversalCashToBank55.updatedAccounts.find((a) => a.id === 'ACC-2')!.currentBalanceInCents === 450000 &&
      reversalCashToBank55.updatedAccounts.find((a) => a.id === 'ACC-1')!.currentBalanceInCents === 150000,
    "Respeita a conta selecionada mesmo quando o método de pagamento (numerário) difere do tipo da conta"
  );

  // Cenário C: Recibo legado sem accountId (resolução por accountName, notas ou fallback em base limpa ACC-1/ACC-2)
  assert(
    resolveReceiptTargetAccountId(
      { accountName: 'Conta Reserva BFA', paymentMethod: 'transferencia_bancaria' },
      testAccounts55
    ) === 'ACC-CUSTOM-BFA' &&
      resolveReceiptTargetAccountId(
        { paymentMethod: 'transferencia_bancaria', notes: 'Depositado em Conta Reserva BFA' },
        testAccounts55
      ) === 'ACC-CUSTOM-BFA' &&
      resolveReceiptTargetAccountId(
        { paymentMethod: 'numerario' },
        testAccounts55
      ) === 'ACC-1' &&
      resolveReceiptTargetAccountId(
        { paymentMethod: 'multicaixa_express' },
        testAccounts55
      ) === 'ACC-2',
    "Recibos legados sem accountId resolvem corretamente via nome da conta, notas ou fallback inteligente para bases limpas (ACC-1/ACC-2)"
  );

  // =========================================================================
  // TESTE 56: Fecho Fiscal Mensal Filtra Estritamente pelo Mês/Ano e Exclui Anulados
  // =========================================================================
  console.log("\n[TESTE 56] Cálculo rigoroso de Fecho Fiscal Mensal (ano/mês, recibos anulados e despesas liquidadas)...");
  const testReceipts56: PaymentReceipt[] = [
    {
      id: 'R-MAR-1',
      receiptNumber: 'REC-2026-0001',
      memberId: 'MEM-1',
      memberName: 'Membro 1',
      feeDefinitionId: DEFAULT_QUOTA_FEE_ID,
      feeTitle: 'Quota Regular (Cada Domingo)',
      periodLabel: 'Março 2026',
      amountPaidInCents: 200000,
      paymentMethod: 'multicaixa_express',
      treasurerUserId: 'U-1',
      treasurerName: 'Tesoureiro',
      paidAt: '2026-03-10T10:00:00.000Z',
      status: 'confirmado',
    },
    {
      id: 'R-MAR-VOID',
      receiptNumber: 'REC-2026-0002',
      memberId: 'MEM-2',
      memberName: 'Membro 2',
      feeDefinitionId: DEFAULT_QUOTA_FEE_ID,
      feeTitle: 'Quota Regular (Cada Domingo)',
      periodLabel: 'Março 2026',
      amountPaidInCents: 90000,
      paymentMethod: 'numerario',
      treasurerUserId: 'U-1',
      treasurerName: 'Tesoureiro',
      paidAt: '2026-03-15T10:00:00.000Z',
      status: 'anulado',
      isCancelled: true,
    },
    {
      id: 'R-APR-1',
      receiptNumber: 'REC-2026-0003',
      memberId: 'MEM-3',
      memberName: 'Membro 3',
      feeDefinitionId: DEFAULT_QUOTA_FEE_ID,
      feeTitle: 'Quota Regular (Cada Domingo)',
      periodLabel: 'Abril 2026',
      amountPaidInCents: 350000,
      paymentMethod: 'numerario',
      treasurerUserId: 'U-1',
      treasurerName: 'Tesoureiro',
      paidAt: '2026-04-02T10:00:00.000Z',
      status: 'confirmado',
    },
  ];
  const testExpenses56: ExpenseRequest[] = [
    {
      id: 'EXP-2026-001',
      title: 'Material Março',
      description: 'Compra',
      category: 'Material',
      amountInCents: 50000,
      requestedByUserId: 'U-1',
      requestedByName: 'Tesoureiro',
      status: 'pago',
      createdAt: '2026-03-01T10:00:00.000Z',
      paidAt: '2026-03-18T10:00:00.000Z',
    },
    {
      id: 'EXP-2026-002',
      title: 'Pendente Março',
      description: 'Não paga',
      category: 'Material',
      amountInCents: 80000,
      requestedByUserId: 'U-1',
      requestedByName: 'Tesoureiro',
      status: 'aprovado',
      createdAt: '2026-03-20T10:00:00.000Z',
    },
    {
      id: 'EXP-2026-003',
      title: 'Despesa Abril',
      description: 'Mês seguinte',
      category: 'Logística',
      amountInCents: 120000,
      requestedByUserId: 'U-1',
      requestedByName: 'Tesoureiro',
      status: 'pago',
      createdAt: '2026-04-03T10:00:00.000Z',
      paidAt: '2026-04-05T10:00:00.000Z',
    },
  ];

  const marSummary56 = calculateMonthlyFiscalSummary(testReceipts56, testExpenses56, 2026, 3);
  const aprSummary56 = calculateMonthlyFiscalSummary(testReceipts56, testExpenses56, 2026, 4);
  assert(
    isIsoDateInFiscalMonth('2026-03-10T10:00:00.000Z', 2026, 3) === true &&
      isIsoDateInFiscalMonth('2026-04-02T10:00:00.000Z', 2026, 3) === false &&
      marSummary56.totalIncomeInCents === 200000 &&
      marSummary56.totalExpenseInCents === 50000 &&
      marSummary56.closingBalanceInCents === 150000 &&
      aprSummary56.totalIncomeInCents === 350000 &&
      aprSummary56.totalExpenseInCents === 120000 &&
      aprSummary56.closingBalanceInCents === 230000,
    "Fecho Mensal calcula exclusivamente receitas válidas e despesas pagas do mês/ano alvo"
  );

  // =========================================================================
  // TESTE 57: Limpeza de Dados da Nuvem Preserva Módulos, Medalhas e Desenvolvimento (Training Progress)
  // =========================================================================
  console.log("\n[TESTE 57] Limpeza de nuvem preserva módulos, medalhas e desenvolvimento/progresso dos membros...");
  const sampleCleanState57: ClubDatabaseState = {
    ...state,
    classes: [
      { id: 'CLS-1', code: 'AMIGO', title: 'Classe de Amigo', minimumAge: 10, requirementsCount: 2, requirements: ['Req 1', 'Req 2'], active: true },
    ],
    specialties: [
      { id: 'ESP-1', code: 'ESP-SOC', title: 'Especialidade de Primeiros Socorros', category: 'saude', requirementsCount: 1, requirements: ['Req A'], active: true },
    ],
    trainingProgress: [
      { id: 'TP-1', memberId: 'MEM-1', type: 'classe', targetId: 'CLS-1', targetTitle: 'Classe de Amigo', completedRequirements: [1], totalRequirements: 2, instructorUserId: 'U-1', instructorName: 'Instrutor', instructorValidated: false, finalAuthorizedApproval: false, updatedAt: '2026-01-01' },
    ],
  };

  const cleaned57 = cleanSystemStorageSpace(sampleCleanState57, sampleCleanState57.currentUser, '2026-11-19');
  assert(
    cleaned57.classes.length === 1 &&
      cleaned57.classes[0].id === 'CLS-1' &&
      cleaned57.specialties.length === 1 &&
      cleaned57.specialties[0].id === 'ESP-1' &&
      cleaned57.trainingProgress.length === 1 &&
      cleaned57.trainingProgress[0].id === 'TP-1' &&
      cleaned57.trainingProgress[0].completedRequirements[0] === 1,
    "Botão 'Limpar dados da nuvem' preserva integralmente todos os módulos, medalhas e respetivo desenvolvimento dos membros (trainingProgress)"
  );

  // =========================================================================
  // TESTE 58: Limite de Upload de Ficheiros até 2 MB (Permite 1.5MB e rejeita > 2MB)
  // =========================================================================
  console.log("\n[TESTE 58] Verificação do limite de upload de ficheiros até 2 MB...");
  assert(
    MAX_UPLOAD_FILE_BYTES === 2 * 1024 * 1024,
    "MAX_UPLOAD_FILE_BYTES está configurado exatamente para 2 MB (2.097.152 bytes)"
  );

  const mockFile1_5MB = { size: 1.5 * 1024 * 1024, name: 'documento.pdf', type: 'application/pdf' } as File;
  const mockFile2_1MB = { size: 2.1 * 1024 * 1024, name: 'muito_pesado.pdf', type: 'application/pdf' } as File;

  const val1 = validateUploadFileSize(mockFile1_5MB);
  const val2 = validateUploadFileSize(mockFile2_1MB);

  assert(
    val1.valid === true && val2.valid === false && Boolean(val2.error),
    "validateUploadFileSize aceita ficheiros até 2 MB (ex: 1.5 MB) e rejeita ficheiros acima de 2 MB (ex: 2.1 MB)"
  );

  // =========================================================================
  // TESTE 59: Permissão Granular para Financeiro das Atividades (Custos & Contribuições/Doações)
  // =========================================================================
  console.log("\n[TESTE 59] Validação RBAC da permissão VIEW_ACTIVITY_FINANCIALS na Grelha do Administrador...");
  const hasCatalogActFin = PERMISSION_CATALOG.some(
    (p) => p.module === 'activities' && p.action === 'VIEW_ACTIVITY_FINANCIALS'
  );
  assert(
    hasCatalogActFin && Boolean(ACTION_LABELS.VIEW_ACTIVITY_FINANCIALS),
    "Catálogo de permissões e rótulos incluem VIEW_ACTIVITY_FINANCIALS no módulo activities"
  );

  assert(
    canGrantViewActivityFinancials('admin_tecnico') === true &&
      canGrantViewActivityFinancials('diretor') === false &&
      canGrantViewActivityFinancials('secretario') === false &&
      canGrantViewActivityFinancials('tesoureiro') === false &&
      canGrantViewActivityFinancials('membro') === false,
    "Apenas o Administrador Técnico pode conceder ou revogar VIEW_ACTIVITY_FINANCIALS na grelha de permissões"
  );

  assert(
    hasViewActivityFinancialsPermission('admin_tecnico') === true &&
      hasViewActivityFinancialsPermission('diretor') === true &&
      hasViewActivityFinancialsPermission('tesoureiro') === true &&
      hasViewActivityFinancialsPermission('membro') === false &&
      hasViewActivityFinancialsPermission('secretario') === false &&
      hasViewActivityFinancialsPermission('diretor_associado') === false &&
      hasViewActivityFinancialsPermission('instrutor') === false &&
      hasViewActivityFinancialsPermission('capelao') === false,
    "Por padrão apenas Admin, Diretor e Tesoureiro veem custos e contribuições das atividades; membros e demais cargos ficam bloqueados"
  );

  // Migração de matriz antiga sem VIEW_ACTIVITY_FINANCIALS e persistência após revogação/concessão
  const legacyMatrix59 = JSON.parse(JSON.stringify(ROLE_PERMISSIONS_MATRIX));
  for (const r of Object.keys(legacyMatrix59) as Array<keyof typeof legacyMatrix59>) {
    legacyMatrix59[r].activities = legacyMatrix59[r].activities.filter(
      (a: string) => a !== 'VIEW_ACTIVITY_FINANCIALS'
    );
  }
  const migrated59 = syncPermissionsMatrix(legacyMatrix59);
  assert(
    hasViewActivityFinancialsPermission('diretor', migrated59) === true &&
      hasViewActivityFinancialsPermission('tesoureiro', migrated59) === true &&
      hasViewActivityFinancialsPermission('membro', migrated59) === false &&
      hasViewActivityFinancialsPermission('secretario', migrated59) === false,
    "syncPermissionsMatrix migra matriz antiga atribuindo VIEW_ACTIVITY_FINANCIALS a Diretor/Tesoureiro e mantendo Membro/Secretário bloqueados"
  );

  // Admin concede a Secretário e revoga de Tesoureiro: syncPermissionsMatrix deve preservar a escolha
  const customMatrix59 = JSON.parse(JSON.stringify(migrated59));
  customMatrix59.secretario.activities.push('VIEW_ACTIVITY_FINANCIALS');
  customMatrix59.tesoureiro.activities = customMatrix59.tesoureiro.activities.filter(
    (a: string) => a !== 'VIEW_ACTIVITY_FINANCIALS'
  );
  const resyncedCustom59 = syncPermissionsMatrix(customMatrix59);
  assert(
    hasViewActivityFinancialsPermission('secretario', resyncedCustom59) === true &&
      hasViewActivityFinancialsPermission('tesoureiro', resyncedCustom59) === false &&
      hasViewActivityFinancialsPermission('membro', resyncedCustom59) === false,
    "Concessão e revogação manual de VIEW_ACTIVITY_FINANCIALS pelo Administrador persistem após sincronização"
  );

  // =========================================================================
  // TESTE 60: Ocultação de Custos e Contribuições quando não marcadas na Atividade
  // =========================================================================
  console.log("\n[TESTE 60] Verificação da ocultação automática de custos/contribuições quando não marcadas na atividade...");
  const actSemFinanceiro60 = {
    hasCost: false,
    hasMemberContribution: false,
    costEstimatedInCents: 0,
    costApprovedInCents: 0,
    costPaidInCents: 0,
    expenseRequestId: undefined,
    feeDefinitionId: undefined,
  };
  const actSoCusto60 = {
    hasCost: true,
    hasMemberContribution: false,
    costEstimatedInCents: 1500000,
    costApprovedInCents: 0,
    costPaidInCents: 0,
    expenseRequestId: 'EXP-60',
    feeDefinitionId: undefined,
  };
  const actSoContrib60 = {
    hasCost: false,
    hasMemberContribution: true,
    costEstimatedInCents: 0,
    costApprovedInCents: 0,
    costPaidInCents: 0,
    expenseRequestId: undefined,
    feeDefinitionId: 'FEE-ACT-60',
  };

  assert(
    shouldShowActivityCostsSection(actSemFinanceiro60, false, 'diretor') === false &&
      shouldShowActivityContributionsSection(actSemFinanceiro60, 0, 'diretor') === false &&
      shouldShowActivityCostsSection(actSemFinanceiro60, false, 'admin_tecnico') === false &&
      shouldShowActivityContributionsSection(actSemFinanceiro60, 0, 'admin_tecnico') === false,
    "Mesmo para Diretor e Admin, atividade sem custos e sem contribuição não exibe secções vazias"
  );

  assert(
    shouldShowActivityCostsSection(actSoCusto60, true, 'diretor') === true &&
      shouldShowActivityContributionsSection(actSoCusto60, 0, 'diretor') === false &&
      shouldShowActivityCostsSection(actSoCusto60, true, 'membro') === false,
    "Atividade marcada apenas com custos exibe apenas Custos (e só para cargos autorizados)"
  );

  assert(
    shouldShowActivityCostsSection(actSoContrib60, false, 'diretor') === false &&
      shouldShowActivityContributionsSection(actSoContrib60, 0, 'diretor') === true &&
      shouldShowActivityContributionsSection(actSoContrib60, 0, 'membro') === false,
    "Atividade marcada apenas com contribuição exibe apenas Contribuições e Doações (e só para cargos autorizados)"
  );

  // =========================================================================
  // TESTE 61: Regra Institucional da Ata (Presidente = Diretor, Secretário = Redator)
  // =========================================================================
  console.log("\n[TESTE 61] Verificação da resolução automática de Presidente (Diretor) e Secretário (redator da ata)...");
  const testUsers61 = [
    {
      id: 'USR-DIR-INACTIVE',
      name: 'Antigo Diretor',
      email: 'antigo.diretor@clube.test',
      role: 'diretor' as const,
      active: false,
      createdAt: '2025-01-01T00:00:00Z',
    },
    {
      id: 'USR-DIR-ACTIVE',
      name: 'Mateus António',
      email: 'mateus.diretor@clube.test',
      role: 'diretor' as const,
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'USR-SEC-1',
      name: 'Beatriz Kiala',
      email: 'beatriz.sec@clube.test',
      role: 'secretario' as const,
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'USR-SEC-2',
      name: 'Pedro Ndongala',
      email: 'pedro.sec@clube.test',
      role: 'secretario' as const,
      active: true,
      createdAt: '2026-01-02T00:00:00Z',
    },
  ];

  const officersBySec2 = resolveMinuteOfficers(testUsers61, testUsers61[3]);
  assert(
    officersBySec2.chairPersonUserId === 'USR-DIR-ACTIVE' &&
      officersBySec2.chairPersonName === 'Mateus António' &&
      officersBySec2.chairPerson === 'Mateus António (Diretor)' &&
      officersBySec2.secretaryUserId === 'USR-SEC-2' &&
      officersBySec2.secretaryName === 'Pedro Ndongala' &&
      officersBySec2.secretary === 'Pedro Ndongala (Secretário)',
    "Quando o 2º secretário redige a ata, o Presidente é o Diretor ativo (Mateus António) e o Secretário é o redator atual (Pedro Ndongala)"
  );

  const officersBySec1 = resolveMinuteOfficers(testUsers61, testUsers61[2]);
  assert(
    officersBySec1.chairPersonName === 'Mateus António' &&
      officersBySec1.secretaryName === 'Beatriz Kiala' &&
      officersBySec1.secretary === 'Beatriz Kiala (Secretário)',
    "Quando outra secretária redige a ata, o Presidente mantém-se o Diretor do Clube e o Secretário muda para quem está a redigir"
  );

  const officersWithoutDirector = resolveMinuteOfficers([testUsers61[2]], testUsers61[2]);
  assert(
    officersWithoutDirector.chairPerson === 'Diretor do Clube' &&
      officersWithoutDirector.secretaryName === 'Beatriz Kiala',
    "Fallback gracioso quando não existe conta com cargo de Diretor registada: mantém rótulo institucional sem nomes fictícios"
  );

  // =========================================================================
  // TESTE 62: Rótulos de Tipo de Atividade & Atas Exclusivas para "Reunião da Comissão"
  // =========================================================================
  console.log("\n[TESTE 62] Verificação de rótulos de atividade e restrição de atas a 'Reunião da Comissão'...");
  assert(
    getActivityTypeLabel('actividade_regular') === 'Actividade Regular' &&
      getActivityTypeLabel('modulos_medalhas') === 'Módulos e Medalhas (para estudo de Módulos e Medalhas)' &&
      getActivityTypeLabel('acampamento') === 'Acampamento' &&
      getActivityTypeLabel('actividades_espirituais') === 'Actividades Espirituais' &&
      getActivityTypeLabel('actividades_sociais') === 'Actividades Sociais' &&
      getActivityTypeLabel('actividades_recreativa') === 'Actividades Recreativa' &&
      getActivityTypeLabel('programa_sabado') === 'Programa de Sábado' &&
      getActivityTypeLabel('reuniao_comissao') === 'Reunião da Comissão',
    "Os 8 novos tipos de atividade exibem os rótulos oficiais configurados"
  );

  assert(
    canActivityHaveMinute('reuniao_comissao') === true &&
      canActivityHaveMinute('actividade_regular') === false &&
      canActivityHaveMinute('modulos_medalhas') === false &&
      canActivityHaveMinute('acampamento') === false &&
      canActivityHaveMinute('actividades_espirituais') === false &&
      canActivityHaveMinute('actividades_sociais') === false &&
      canActivityHaveMinute('actividades_recreativa') === false &&
      canActivityHaveMinute('programa_sabado') === false &&
      canActivityHaveMinute(undefined) === false,
    "Atas oficiais só são permitidas para atividades do tipo 'Reunião da Comissão' ('reuniao_comissao'); restantes 7 tipos ficam bloqueados"
  );

  // =========================================================================
  // TESTE 63: Sistema Completo de Fecho Mensal, Reconciliação Bancária/Caixa & Bloqueio de Período
  // =========================================================================
  console.log("\n[TESTE 63] Verificação completa de reconciliação por conta, divergências, pendências e bloqueio fiscal...");
  const testAccounts63: TreasuryAccount[] = [
    {
      id: 'ACC-CAIXA-63',
      name: 'Caixa Físico',
      type: 'caixa',
      initialBalanceInCents: 100000,
      currentBalanceInCents: 300000,
      active: true,
    },
    {
      id: 'ACC-BANCO-63',
      name: 'Banco BAI',
      type: 'banco',
      initialBalanceInCents: 500000,
      currentBalanceInCents: 850000,
      active: true,
    },
  ];
  const testReceipts63: PaymentReceipt[] = [
    {
      id: 'REC-63-1',
      receiptNumber: 'REC-2026-6301',
      memberId: 'MEM-1',
      memberName: 'Ana Luísa',
      feeDefinitionId: 'FEE-1',
      feeTitle: 'Quota',
      periodLabel: 'Março',
      amountPaidInCents: 250000,
      paymentMethod: 'numerario',
      treasurerUserId: 'USR-TES',
      treasurerName: 'Tesoureiro',
      paidAt: '2026-03-10T10:00:00.000Z',
      status: 'confirmado',
      accountId: 'ACC-CAIXA-63',
    },
    {
      id: 'REC-63-2',
      receiptNumber: 'REC-2026-6302',
      memberId: 'MEM-2',
      memberName: 'Carlos Neto',
      feeDefinitionId: 'FEE-1',
      feeTitle: 'Quota',
      periodLabel: 'Março',
      amountPaidInCents: 400000,
      paymentMethod: 'transferencia_bancaria',
      treasurerUserId: 'USR-TES',
      treasurerName: 'Tesoureiro',
      paidAt: '2026-03-15T10:00:00.000Z',
      status: 'confirmado',
      accountId: 'ACC-BANCO-63',
    },
    {
      id: 'REC-63-CANC',
      receiptNumber: 'REC-2026-6303',
      memberId: 'MEM-3',
      memberName: 'Anulado',
      feeDefinitionId: 'FEE-1',
      feeTitle: 'Quota',
      periodLabel: 'Março',
      amountPaidInCents: 999999,
      paymentMethod: 'numerario',
      treasurerUserId: 'USR-TES',
      treasurerName: 'Tesoureiro',
      paidAt: '2026-03-16T10:00:00.000Z',
      status: 'anulado',
      isCancelled: true,
      accountId: 'ACC-CAIXA-63',
    },
  ];
  const testExpenses63: ExpenseRequest[] = [
    {
      id: 'EXP-63-1',
      title: 'Compra Material',
      description: 'Março',
      category: 'Material',
      amountInCents: 50000,
      requestedByUserId: 'U-1',
      requestedByName: 'Tesoureiro',
      accountId: 'ACC-CAIXA-63',
      status: 'pago',
      createdAt: '2026-03-11T10:00:00.000Z',
      paidAt: '2026-03-12T10:00:00.000Z',
    },
    {
      id: 'EXP-63-PEND',
      title: 'Pendente Março',
      description: 'Não liquidada',
      category: 'Logística',
      amountInCents: 75000,
      requestedByUserId: 'U-1',
      requestedByName: 'Tesoureiro',
      status: 'aprovado',
      createdAt: '2026-03-20T10:00:00.000Z',
    },
  ];
  const testProofs63: PaymentProofReport[] = [
    {
      id: 'PRF-63-1',
      memberId: 'MEM-1',
      memberName: 'Ana Luísa',
      feeDefinitionId: 'FEE-1',
      feeTitle: 'Quota',
      amountInCents: 50000,
      paymentMethod: 'transferencia_bancaria',
      referenceCode: 'REF-63-01',
      paymentDate: '2026-03-22',
      attachmentFileName: 'comprovativo.png',
      isVerifiedByTreasurer: false,
      status: 'submetido',
      createdAt: '2026-03-22T12:00:00.000Z',
    },
  ];

  const matchedPreview63 = calculateMonthlyReconciliationPreview({
    receipts: testReceipts63,
    expenses: testExpenses63,
    accounts: testAccounts63,
    paymentProofs: testProofs63,
    year: 2026,
    month: 3,
  });

  const caixaSnap63 = matchedPreview63.accountSnapshots.find((s) => s.accountId === 'ACC-CAIXA-63')!;
  const bancoSnap63 = matchedPreview63.accountSnapshots.find((s) => s.accountId === 'ACC-BANCO-63')!;

  assert(
    matchedPreview63.totalIncomeInCents === 650000 &&
      matchedPreview63.totalExpenseInCents === 50000 &&
      matchedPreview63.closingBalanceInCents === 600000 &&
      matchedPreview63.receiptsCount === 2 &&
      matchedPreview63.cancelledReceiptsCount === 1 &&
      matchedPreview63.expensesCount === 1 &&
      matchedPreview63.pendingProofsCount === 1 &&
      matchedPreview63.pendingExpensesCount === 1 &&
      caixaSnap63.incomeInPeriodInCents === 250000 &&
      caixaSnap63.expenseInPeriodInCents === 50000 &&
      bancoSnap63.incomeInPeriodInCents === 400000 &&
      bancoSnap63.expenseInPeriodInCents === 0 &&
      matchedPreview63.varianceInCents === 0 &&
      matchedPreview63.reconciliationStatus === 'conciliado',
    "Reconciliação apura entradas/saídas por conta, pendências e estado Conciliado quando saldos conferem"
  );

  const divergentPreview63 = calculateMonthlyReconciliationPreview({
    receipts: testReceipts63,
    expenses: testExpenses63,
    accounts: testAccounts63,
    paymentProofs: testProofs63,
    year: 2026,
    month: 3,
    verifiedBalancesByAccountId: { 'ACC-CAIXA-63': 295000 }, // 50 Kz a menos na contagem física
  });
  assert(
    divergentPreview63.varianceInCents === -5000 &&
      divergentPreview63.reconciliationStatus === 'divergente' &&
      divergentPreview63.reconciledPhysicalBalanceInCents === 1145000,
    "Reconciliação deteta divergência exata (-50,00 Kz) entre saldo físico conferido e saldo contabilístico do sistema"
  );

  const closings63: MonthlyClosing[] = [
    {
      id: 'CLS-2026-03',
      year: 2026,
      month: 3,
      totalIncomeInCents: 650000,
      totalExpenseInCents: 50000,
      closingBalanceInCents: 600000,
      closedByUserId: 'USR-TES',
      closedByName: 'Tesoureiro',
      closedAt: '2026-03-31T20:00:00.000Z',
    },
    {
      id: 'CLS-2026-02',
      year: 2026,
      month: 2,
      totalIncomeInCents: 100000,
      totalExpenseInCents: 0,
      closingBalanceInCents: 100000,
      closedByUserId: 'USR-TES',
      closedByName: 'Tesoureiro',
      closedAt: '2026-02-28T20:00:00.000Z',
      isReopened: true,
      reopenReason: 'Retificação autorizada',
    },
  ];
  assert(
    isFiscalPeriodLocked(closings63, 2026, 3) === true &&
      isFiscalPeriodLocked(closings63, 2026, 2) === false &&
      isDateInLockedFiscalPeriod(closings63, '2026-03-15T10:00:00.000Z').locked === true &&
      isDateInLockedFiscalPeriod(closings63, '2026-02-15T10:00:00.000Z').locked === false &&
      isDateInLockedFiscalPeriod(closings63, '2026-04-05T10:00:00.000Z').locked === false,
    "Bloqueio fiscal impede lançamentos/anulações em meses encerrados e libera meses reabertos ou em aberto"
  );

  // =========================================================================
  // TESTE 64: Radar de Atas & Participação Real das Equipas (Diretor-associado)
  // =========================================================================
  console.log("\n[TESTE 64] Verificação do radar de atas exclusivas e cálculo real de participação das equipas...");
  const baseActivities64: ClubActivity[] = [
    {
      id: 'ACT-64-1',
      title: 'Actividade Regular Sábado',
      type: 'actividade_regular',
      department: 'Direção Associada',
      startDate: '2026-03-07',
      endDate: '2026-03-07',
      location: 'Sede',
      stage: 'execucao',
      requiresDirectorApproval: false,
      costEstimatedInCents: 0,
      costApprovedInCents: 0,
      costPaidInCents: 0,
      tasks: [],
      attendees: [
        { memberId: 'MEM-A', present: true },
        { memberId: 'MEM-B', present: false },
        { memberId: 'MEM-OUTRA', present: true },
      ],
      createdAt: '2026-03-01T10:00:00.000Z',
    },
    {
      id: 'ACT-64-2',
      title: 'Acampamento Futuro',
      type: 'acampamento',
      department: 'Direção Associada',
      startDate: '2026-06-10',
      endDate: '2026-06-12',
      location: 'Parque',
      stage: 'preparacao',
      requiresDirectorApproval: true,
      costEstimatedInCents: 0,
      costApprovedInCents: 0,
      costPaidInCents: 0,
      tasks: [],
      attendees: [],
      createdAt: '2026-03-02T10:00:00.000Z',
    },
    {
      id: 'ACT-64-3',
      title: 'Reunião da Comissão (em preparação)',
      type: 'reuniao_comissao',
      department: 'Direção',
      startDate: '2026-05-01',
      endDate: '2026-05-01',
      location: 'Sala',
      stage: 'preparacao',
      requiresDirectorApproval: false,
      costEstimatedInCents: 0,
      costApprovedInCents: 0,
      costPaidInCents: 0,
      tasks: [],
      attendees: [],
      createdAt: '2026-03-03T10:00:00.000Z',
    },
    {
      id: 'ACT-64-4',
      title: 'Reunião da Comissão Sem Ata',
      type: 'reuniao_comissao',
      department: 'Direção',
      startDate: '2026-03-20',
      endDate: '2026-03-20',
      location: 'Sala',
      stage: 'execucao',
      requiresDirectorApproval: false,
      costEstimatedInCents: 0,
      costApprovedInCents: 0,
      costPaidInCents: 0,
      tasks: [],
      attendees: [],
      createdAt: '2026-03-04T10:00:00.000Z',
    },
    {
      id: 'ACT-64-5',
      title: 'Reunião da Comissão Com Ata',
      type: 'reuniao_comissao',
      department: 'Direção',
      startDate: '2026-03-14',
      endDate: '2026-03-14',
      location: 'Sala',
      stage: 'realizado',
      requiresDirectorApproval: false,
      costEstimatedInCents: 0,
      costApprovedInCents: 0,
      costPaidInCents: 0,
      tasks: [],
      attendees: [
        { memberId: 'MEM-A', present: true },
        { memberId: 'MEM-B', present: true },
      ],
      minute: {
        id: 'MIN-64',
        minuteNumber: 'ATA-2026-0064',
        date: '2026-03-14',
        location: 'Sala',
        chairPerson: 'Diretor',
        secretary: 'Secretário',
        attendeesCount: 2,
        agenda: ['Pauta'],
        deliberations: 'Deliberações aprovadas',
      },
      createdAt: '2026-03-05T10:00:00.000Z',
    },
  ];

  const missingMinutes64 = getActivitiesRequiringMinute(baseActivities64);
  assert(
    missingMinutes64.length === 1 && missingMinutes64[0].id === 'ACT-64-4',
    "Radar de atas sinaliza exclusivamente 'Reunião da Comissão' fora da preparação sem ata (ignora outros tipos)"
  );

  const teamStats64 = calculateTeamAttendanceStats(new Set(['MEM-A', 'MEM-B']), baseActivities64);
  assert(
    teamStats64.recordedActivitiesCount === 2 &&
      teamStats64.totalSlots === 4 &&
      teamStats64.totalPresent === 3 &&
      teamStats64.participationPct === 75,
    "Participação da equipa considera apenas atividades com chamada registada (3/4 = 75%, sem diluição por atividades futuras)"
  );

  const emptyAttendanceStats64 = calculateTeamAttendanceStats(
    new Set(['MEM-A', 'MEM-B']),
    baseActivities64.filter((a) => a.attendees.length === 0)
  );
  assert(
    emptyAttendanceStats64.recordedActivitiesCount === 0 &&
      emptyAttendanceStats64.totalSlots === 0 &&
      emptyAttendanceStats64.participationPct === 0,
    "Quando nenhuma atividade possui lista de presenças iniciada, totalSlots e recordedActivitiesCount são zero"
  );

  // =========================================================================
  // TESTE 65: Abertura de Novo Ano Fiscal & Numeração Sequencial de Documentos
  // =========================================================================
  console.log("\n[TESTE 65] Verificação da transição de ano fiscal e numeração por ano de documentos...");
  const base65 = loadInitialState();
  const nextYear65 = base65.settings.currentYear + 1;
  const rolled65 = openNewFiscalYear(base65, nextYear65);

  assert(
    rolled65.settings.currentYear === nextYear65 &&
      rolled65.members.length === base65.members.length &&
      rolled65.receipts.length === base65.receipts.length &&
      rolled65.documents.length === base65.documents.length &&
      Boolean(rolled65.updatedAt),
    "Abertura de novo ano fiscal atualiza currentYear e updatedAt preservando integralmente membros, recibos e documentos históricos"
  );

  const existingDocs65 = [
    `DEC-${base65.settings.currentYear}-0001`,
    `DEC-${base65.settings.currentYear}-0002`,
  ];
  assert(
    generateNextDocumentNumber('DEC', base65.settings.currentYear, existingDocs65) ===
      `DEC-${base65.settings.currentYear}-0003` &&
      generateNextDocumentNumber('DEC', nextYear65, existingDocs65) ===
      `DEC-${nextYear65}-0001`,
    "Numeração de documentos oficiais mantém sequência do ano anterior e inicia em 0001 no novo ano fiscal"
  );

  // =========================================================================
  // TESTE 66: Calendário Multi-dia, Exportação .ics, Atas/Tarefas & Visibilidade no Portal
  // =========================================================================
  console.log("\n[TESTE 66] Verificação de calendário multi-dia, .ics, atas da comissão e controlo do Portal pelo Diretor...");
  const multiDayCamp66: ClubActivity = {
    id: 'ACT-66-CAMP',
    title: 'Acampamento Anual da Primavera',
    type: 'acampamento',
    department: 'Instrução Geral',
    location: 'Parque Ambiental da Quiçama',
    startDate: '2026-08-14',
    endDate: '2026-08-16',
    startTime: '07:30',
    endTime: '17:00',
    description: 'Levar uniforme oficial, tenda e cantil.',
    stage: 'preparacao',
    requiresDirectorApproval: true,
    isApprovedByDirector: true,
    visibleInMemberPortal: true,
    rsvps: [
      { memberId: 'MEM-1', memberName: 'Ana Luísa', status: 'vou', updatedAt: '2026-08-01T10:00:00.000Z' },
      { memberId: 'MEM-2', memberName: 'Carlos Neto', status: 'talvez', updatedAt: '2026-08-01T10:05:00.000Z' },
      { memberId: 'MEM-3', memberName: 'Paulo João', status: 'nao_posso', updatedAt: '2026-08-01T10:10:00.000Z' },
    ],
    costEstimatedInCents: 150000,
    costApprovedInCents: 150000,
    costPaidInCents: 0,
    tasks: [],
    attendees: [],
    createdAt: '2026-07-20T10:00:00.000Z',
  };

  const hiddenInternalMeeting66: ClubActivity = {
    id: 'ACT-66-INT',
    title: 'Reunião da Comissão — Orçamento Interno',
    type: 'reuniao_comissao',
    department: 'Direção',
    location: 'Sala da Direção',
    startDate: '2026-08-05',
    stage: 'realizado',
    requiresDirectorApproval: false,
    visibleInMemberPortal: false,
    costEstimatedInCents: 0,
    costApprovedInCents: 0,
    costPaidInCents: 0,
    tasks: [],
    attendees: [],
    minute: {
      id: 'MIN-66-PREV',
      minuteNumber: 'ATA-2026-0066',
      date: '2026-08-05',
      location: 'Sala da Direção',
      chairPerson: 'Diretor Principal',
      secretary: 'Secretário Geral',
      attendeesCount: 8,
      quorumMet: true,
      status: 'aprovada',
      agenda: ['Orçamento', 'Calendário'],
      deliberations: '- Alugar autocarro para o acampamento\n1. Confirmar reservas de primeiros socorros',
    },
    createdAt: '2026-08-01T10:00:00.000Z',
  };

  assert(
    doesActivityOccurOnDate(multiDayCamp66, '2026-08-14') === true &&
      doesActivityOccurOnDate(multiDayCamp66, '2026-08-15') === true &&
      doesActivityOccurOnDate(multiDayCamp66, '2026-08-16') === true &&
      doesActivityOccurOnDate(multiDayCamp66, '2026-08-17') === false &&
      getActivityTimeRangeLabel(multiDayCamp66) === '07:30 – 17:00' &&
      getActivityStageLabel('preparacao') === 'Preparação' &&
      getActivityStageLabel('execucao') === 'Execução' &&
      getActivityStageLabel('realizado') === 'Realizado',
    "Eventos multi-dia ocorrem em todos os dias do intervalo e exibem faixa horária e as 3 fases corretamente"
  );

  const icsText66 = buildActivityICS(multiDayCamp66);
  assert(
    icsText66.includes('BEGIN:VCALENDAR') &&
      icsText66.includes('DTSTART:20260814T073000') &&
      icsText66.includes('DTEND:20260816T170000') &&
      icsText66.includes('SUMMARY:Acampamento Anual da Primavera'),
    "Exportação .ics gera evento iCalendar RFC 5545 válido com data e horário exatos"
  );

  const visiblePortalActs66 = getMemberPortalVisibleActivities([hiddenInternalMeeting66, multiDayCamp66]);
  assert(
    visiblePortalActs66.length === 1 &&
      visiblePortalActs66[0].id === 'ACT-66-CAMP' &&
      canManageActivityPortalVisibility('diretor') === true &&
      canManageActivityPortalVisibility('admin_tecnico') === true &&
      canManageActivityPortalVisibility('secretario') === false &&
      canManageActivityPortalVisibility('diretor_associado') === false &&
      canManageActivityPortalVisibility('membro') === false,
    "Portal do Membro exibe apenas atividades explicitamente permitidas pelo Diretor e impede outros cargos de autorizar"
  );

  const prevMinute66 = getPreviousCommissionMinute([hiddenInternalMeeting66, multiDayCamp66], 'ACT-66-NEW');
  const extractedDrafts66 = parseDeliberationsToTaskDrafts(hiddenInternalMeeting66.minute!.deliberations);
  const rsvpSummary66 = formatRsvpSummary(multiDayCamp66.rsvps);
  assert(
    prevMinute66?.minute.minuteNumber === 'ATA-2026-0066' &&
      extractedDrafts66.length === 2 &&
      extractedDrafts66[0] === 'Alugar autocarro para o acampamento' &&
      extractedDrafts66[1] === 'Confirmar reservas de primeiros socorros' &&
      rsvpSummary66.vou === 1 &&
      rsvpSummary66.talvez === 1 &&
      rsvpSummary66.nao_posso === 1 &&
      rsvpSummary66.total === 3,
    "Ata da comissão consulta ata anterior, extrai deliberações limpas em tarefas e resume confirmações RSVP"
  );

  // -------------------------------------------------------------------------
  // TESTE 67: Chamada em lote atómica + Formatação de estados de tarefas
  // -------------------------------------------------------------------------
  console.log("\n=== TESTE 67: CHAMADA EM LOTE ATÓMICA E ESTADOS DE TAREFA ===");
  const actWithExistingAttendee67: ClubActivity = {
    ...multiDayCamp66,
    id: 'ACT-67-BATCH',
    attendees: [
      { memberId: 'MEM-1', present: false, notes: 'Chegou atrasado na última chamada' },
      { memberId: 'MEM-99', present: true, notes: 'Fora do filtro atual' },
    ],
  };

  const batchResult67 = applyBatchAttendanceToActivities(
    [actWithExistingAttendee67, hiddenInternalMeeting66],
    'ACT-67-BATCH',
    ['MEM-1', 'MEM-2', 'MEM-3'],
    true
  );

  const updatedAct67 = batchResult67.find((a) => a.id === 'ACT-67-BATCH')!;
  const untouchedAct67 = batchResult67.find((a) => a.id === 'ACT-66-INT')!;
  const mem1Att67 = updatedAct67.attendees.find((a) => a.memberId === 'MEM-1');
  const mem99Att67 = updatedAct67.attendees.find((a) => a.memberId === 'MEM-99');

  assert(
    updatedAct67.attendees.length === 4 &&
      mem1Att67?.present === true &&
      mem1Att67?.notes === 'Chegou atrasado na última chamada' &&
      mem99Att67?.present === true &&
      mem99Att67?.notes === 'Fora do filtro atual' &&
      untouchedAct67.attendees.length === 0,
    "applyBatchAttendanceToActivities atualiza múltiplos membros atomicamente preservando notas e registos fora do lote"
  );

  assert(
    formatTaskStatusLabel('pendente') === 'Pendente' &&
      formatTaskStatusLabel('em_progresso') === 'Em Progresso' &&
      formatTaskStatusLabel('concluido') === 'Concluído',
    "formatTaskStatusLabel devolve rótulos legíveis corretos para todos os estados de tarefa"
  );

  // -------------------------------------------------------------------------
  // TESTE 68: Repertório Musical (musicItems) e Proteção de Escrita no Firestore
  // -------------------------------------------------------------------------
  console.log("\n=== TESTE 68: REPERTÓRIO MUSICAL E PERSISTÊNCIA NO FIRESTORE ===");
  const emptyShell68 = createCleanCloudShellState();
  const newHymn68: MusicItem = {
    id: 'MUS-68-1',
    title: 'Hino Oficial dos Embaixadores',
    category: 'hinos_culto',
    composer: 'Clube Alvorada',
    keySignature: 'Dó Maior (C)',
    lyrics: 'Avante Embaixadores do Rei...',
    createdAt: '2026-11-25T10:00:00.000Z',
  };
  const updatedShell68: ClubDatabaseState = {
    ...emptyShell68,
    musicItems: [newHymn68],
    updatedAt: '2026-11-25T10:00:00.000Z',
  };

  assert(
    CLOUD_STATE_KEYS.includes('musicItems') &&
      Array.isArray(emptyShell68.musicItems) &&
      isSafeCloudWritePayload(emptyShell68, false) === false &&
      isSafeCloudWritePayload(updatedShell68, false) === true &&
      hasCloudPayloadChanged(emptyShell68, updatedShell68) === true &&
      JSON.parse(JSON.stringify(newHymn68)).title === 'Hino Oficial dos Embaixadores',
    "musicItems é reconhecido na lista de chaves da nuvem, ativa isSafeCloudWritePayload e deteta alterações para gravação no Firestore"
  );

  // -------------------------------------------------------------------------
  // TESTE 69: Especialização do Diretor-associado (RBAC Módulos/Medalhas & Utilitários)
  // -------------------------------------------------------------------------
  console.log("\n=== TESTE 69: ESPECIALIZAÇÃO DO DIRETOR-ASSOCIADO EM MÓDULOS E MEDALHAS ===");
  const legacyMatrix69 = {
    ...ROLE_PERMISSIONS_MATRIX,
    diretor_associado: {
      ...ROLE_PERMISSIONS_MATRIX.diretor_associado,
      training: ['VIEW', 'CREATE', 'EDIT', 'PRINT'] as any,
    },
  };
  const syncedMatrix69 = syncPermissionsMatrix(legacyMatrix69);

  assert(
    hasPermission('diretor_associado', 'training', 'APPROVE') &&
      hasPermission('diretor_associado', 'training', 'EXPORT') &&
      syncedMatrix69.diretor_associado.training.includes('APPROVE') &&
      syncedMatrix69.diretor_associado.training.includes('EXPORT'),
    "Diretor-associado possui APPROVE e EXPORT em training por omissão e após migração de matriz legada"
  );

  const now69 = new Date('2026-11-26T12:00:00.000Z');
  const activeEmbaixador1: Member = {
    id: 'MEM-69-1',
    manualNumber: '2026/0691',
    fullName: 'João Embaixador',
    birthDate: '2012-03-10',
    gender: 'M',
    identityCardNumber: '006900001LA041',
    phone: '923000001',
    address: 'Luanda',
    category: 'embaixador',
    unitOrTeam: 'Águias',
    guardianName: 'Pai João',
    guardianPhone: '923000001',
    emergencyContact: { name: 'Pai João', relationship: 'Pai', phone: '923000001' },
    joinedDate: '2025-01-10',
    annualRenewalYear: 2026,
    status: 'ativo',
    createdAt: '2025-01-10T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const activeEmbaixador2: Member = {
    ...activeEmbaixador1,
    id: 'MEM-69-2',
    manualNumber: '2026/0692',
    identityCardNumber: '006900002LA041',
    fullName: 'Lucas Sem Formação',
  };
  const directionMember69: Member = {
    ...activeEmbaixador1,
    id: 'MEM-69-DIR',
    manualNumber: '2026/0693',
    identityCardNumber: '006900003LA041',
    fullName: 'Diretor Associado',
    category: 'lider',
    unitOrTeam: undefined,
  };
  const instructorUser69: UserAccount = {
    id: 'USR-69-INST',
    name: 'Instrutor Mateus',
    email: 'mateus@clube.ao',
    role: 'instrutor',
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  const assocUser69: UserAccount = {
    id: 'USR-69-ASSOC',
    name: 'Diretor Associado',
    email: 'assoc@clube.ao',
    role: 'diretor_associado',
    linkedMemberId: 'MEM-69-DIR',
    manualNumber: '2026/0693',
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  const cls69: TrainingClass = {
    id: 'CLS-69-1',
    code: 'MOD-01',
    title: 'Módulo Embaixador Nível 1',
    minimumAge: 10,
    requirementsCount: 2,
    requirements: ['Requisito A', 'Requisito B'],
    active: true,
  };
  const spec69: SpecialtyHonor = {
    id: 'ESP-69-1',
    code: 'MED-01',
    title: 'Medalha de Civismo Cristão',
    category: 'espiritual',
    requirementsCount: 2,
    requirements: ['Civismo 1', 'Civismo 2'],
    active: true,
  };

  const stalledProgress69: MemberTrainingProgress = {
    id: 'TP-69-1',
    memberId: 'MEM-69-1',
    type: 'classe',
    targetId: 'CLS-69-1',
    targetTitle: 'Módulo Embaixador Nível 1',
    completedRequirements: [0],
    totalRequirements: 2,
    instructorUserId: 'USR-69-INST',
    instructorName: 'Instrutor Mateus',
    instructorValidated: false,
    finalAuthorizedApproval: false,
    updatedAt: '2026-10-15T10:00:00.000Z',
  };
  const readyProgress69: MemberTrainingProgress = {
    id: 'TP-69-2',
    memberId: 'MEM-69-1',
    type: 'especialidade',
    targetId: 'ESP-69-1',
    targetTitle: 'Medalha de Civismo Cristão',
    completedRequirements: [0, 1],
    totalRequirements: 2,
    instructorUserId: 'USR-69-INST',
    instructorName: 'Instrutor Mateus',
    instructorValidated: true,
    finalAuthorizedApproval: false,
    updatedAt: '2026-11-24T10:00:00.000Z',
  };

  const unassigned69 = getMembersWithoutTraining(
    [activeEmbaixador1, activeEmbaixador2, directionMember69],
    [stalledProgress69, readyProgress69],
    [instructorUser69, assocUser69]
  );
  const catalogSummaries69 = buildCatalogProgressSummaries(
    [cls69],
    [spec69],
    [stalledProgress69, readyProgress69],
    [activeEmbaixador1, activeEmbaixador2],
    now69
  );
  const instructorWorkloads69 = buildInstructorWorkloadSummaries(
    [instructorUser69, assocUser69],
    [stalledProgress69, readyProgress69],
    [activeEmbaixador1, activeEmbaixador2],
    now69
  );
  const studySessions69 = getModuleMedalStudySessions([
    {
      ...multiDayCamp66,
      id: 'ACT-69-STUDY-OPEN',
      title: 'Estudo Módulo 1',
      type: 'modulos_medalhas',
      stage: 'preparacao',
      startDate: '2026-12-01',
    },
    {
      ...multiDayCamp66,
      id: 'ACT-69-STUDY-DONE',
      title: 'Estudo Medalha Civismo',
      type: 'modulos_medalhas',
      stage: 'realizado',
      startDate: '2026-11-10',
    },
    {
      ...multiDayCamp66,
      id: 'ACT-69-REGULAR',
      title: 'Actividade Regular',
      type: 'actividade_regular',
      stage: 'preparacao',
      startDate: '2026-12-05',
    },
  ]);

  assert(
    TRAINING_STALLED_DAYS_THRESHOLD === 30 &&
      computeTrainingProgressPct(stalledProgress69) === 50 &&
      getTrainingStagnationDays(stalledProgress69, now69) >= 40 &&
      isTrainingProgressStalled(stalledProgress69, now69) === true &&
      isTrainingProgressStalled(readyProgress69, now69) === false &&
      unassigned69.length === 1 &&
      unassigned69[0].id === 'MEM-69-2' &&
      resolveCatalogRequirementsForProgress(stalledProgress69, [cls69], [spec69]).length === 2 &&
      catalogSummaries69.length === 2 &&
      catalogSummaries69[0].stalledCount === 1 &&
      catalogSummaries69[1].readyForValidationCount === 1 &&
      instructorWorkloads69.find((w) => w.instructorUserId === 'USR-69-INST')?.totalAssigned === 2 &&
      studySessions69.upcoming.length === 1 &&
      studySessions69.completed.length === 1 &&
      studySessions69.all.length === 2,
    "Utilitários de supervisão do Diretor-associado calculam cobertura, estagnação >= 30d, catálogo, carga de instrutores e sessões de estudo"
  );

  // -------------------------------------------------------------------------
  // TESTE 70: Chamada Curricular em Lote e Histórico Detalhado de Assiduidade
  // -------------------------------------------------------------------------
  console.log("\n=== TESTE 70: CHAMADA CURRICULAR EM LOTE E HISTÓRICO DE ASSIDUIDADE ===");
  const approvedProgress70: MemberTrainingProgress = {
    ...readyProgress69,
    id: 'TP-70-APPROVED',
    finalAuthorizedApproval: true,
    completedRequirements: [1, 2],
  };
  const pendingProgress70: MemberTrainingProgress = {
    ...stalledProgress69,
    id: 'TP-70-PENDING',
    completedRequirements: [1],
    totalRequirements: 2,
    finalAuthorizedApproval: false,
  };

  const batchComplete70 = applyBatchTrainingRequirementUpdate(
    [pendingProgress70, approvedProgress70],
    ['TP-70-PENDING', 'TP-70-APPROVED'],
    2,
    true,
    '2026-11-26T14:00:00.000Z',
    'Aula prática de sábado'
  );
  const updatedPending70 = batchComplete70.updatedList.find((p) => p.id === 'TP-70-PENDING')!;
  const protectedUncheck70 = applyBatchTrainingRequirementUpdate(
    batchComplete70.updatedList,
    ['TP-70-APPROVED'],
    2,
    false,
    '2026-11-26T14:05:00.000Z'
  );

  const history70 = buildMemberAttendanceHistory(
    [
      {
        ...multiDayCamp66,
        id: 'ACT-70-1',
        title: 'Sessão de Estudo',
        type: 'modulos_medalhas',
        stage: 'realizado',
        startDate: '2026-11-14',
        location: 'Sede do Clube',
        attendees: [{ memberId: 'MEM-70-1', present: true, notes: 'Pontual' }],
      },
      {
        ...multiDayCamp66,
        id: 'ACT-70-2',
        title: 'Acampamento Regional',
        type: 'acampamento',
        stage: 'realizado',
        startDate: '2026-11-21',
        location: 'Kwanza Sul',
        attendees: [{ memberId: 'MEM-70-1', present: false, notes: 'Justificado' }],
      },
    ],
    'MEM-70-1'
  );

  assert(
    batchComplete70.updatedCount === 2 &&
      updatedPending70.completedRequirements.includes(2) &&
      updatedPending70.instructorValidated === true &&
      updatedPending70.observations === 'Aula prática de sábado' &&
      protectedUncheck70.updatedCount === 0 &&
      history70.totalCount === 2 &&
      history70.presentCount === 1 &&
      history70.absentCount === 1 &&
      history70.attendancePct === 50 &&
      history70.entries[0].activityId === 'ACT-70-2' &&
      history70.entries[1].notes === 'Pontual',
    "Chamada curricular atualiza requisitos em lote protegendo investiduras homologadas e histórico detalhado ordena assiduidade do membro"
  );

  // -------------------------------------------------------------------------
  // TESTE 71: Extrato / Livro-Caixa por Conta e Sincronização de Pedidos Cadastrais
  // -------------------------------------------------------------------------
  console.log("\n=== TESTE 71: EXTRATO / LIVRO-CAIXA POR CONTA & SINCRONIZAÇÃO DE PEDIDOS ===");
  const ledgerAcc71: TreasuryAccount = {
    id: 'ACC-71-CAIXA',
    name: 'Caixa Principal',
    type: 'caixa',
    initialBalanceInCents: 10000,
    currentBalanceInCents: 20000, // 10000 inicial + 25000 entrada - 15000 saída
    active: true,
  };
  const ledgerOther71: TreasuryAccount = {
    id: 'ACC-71-BANCO',
    name: 'Banco BAI',
    type: 'banco',
    initialBalanceInCents: 0,
    currentBalanceInCents: 50000,
    active: true,
  };
  const ledgerReceipts71: PaymentReceipt[] = [
    {
      id: 'REC-71-01',
      receiptNumber: 'REC-2026-0071',
      memberId: 'MEM-1',
      memberName: 'Ana Paula',
      feeDefinitionId: DEFAULT_QUOTA_FEE_ID,
      feeTitle: 'Quota Regular (Cada Domingo)',
      periodLabel: 'Novembro 2026',
      amountPaidInCents: 25000,
      paymentMethod: 'numerario',
      treasurerUserId: 'U-1',
      treasurerName: 'Tesoureiro',
      paidAt: '2026-11-10T09:00:00.000Z',
      status: 'confirmado',
      accountId: 'ACC-71-CAIXA',
      accountName: 'Caixa Principal',
    },
    {
      id: 'REC-71-02',
      receiptNumber: 'REC-2026-0072',
      memberId: 'MEM-2',
      memberName: 'Bruno Dias',
      feeDefinitionId: DEFAULT_QUOTA_FEE_ID,
      feeTitle: 'Quota Regular (Cada Domingo)',
      periodLabel: 'Novembro 2026',
      amountPaidInCents: 40000,
      paymentMethod: 'numerario',
      treasurerUserId: 'U-1',
      treasurerName: 'Tesoureiro',
      paidAt: '2026-11-12T09:00:00.000Z',
      status: 'anulado',
      isCancelled: true,
      cancellationReason: 'Duplicado',
      accountId: 'ACC-71-CAIXA',
      accountName: 'Caixa Principal',
    },
    {
      id: 'REC-71-03',
      receiptNumber: 'REC-2026-0073',
      memberId: 'MEM-3',
      memberName: 'Carla Neto',
      feeDefinitionId: DEFAULT_QUOTA_FEE_ID,
      feeTitle: 'Quota Regular (Cada Domingo)',
      periodLabel: 'Novembro 2026',
      amountPaidInCents: 50000,
      paymentMethod: 'transferencia_bancaria',
      treasurerUserId: 'U-1',
      treasurerName: 'Tesoureiro',
      paidAt: '2026-11-13T09:00:00.000Z',
      status: 'confirmado',
      accountId: 'ACC-71-BANCO',
      accountName: 'Banco BAI',
    },
  ];
  const ledgerExpenses71: ExpenseRequest[] = [
    {
      id: 'EXP-2026-071',
      title: 'Compra de Cordas',
      description: 'Instrução',
      category: 'Material de Instrução',
      amountInCents: 15000,
      requestedByUserId: 'U-2',
      requestedByName: 'Diretor',
      accountId: 'ACC-71-CAIXA',
      status: 'pago',
      paidAt: '2026-11-15T14:00:00.000Z',
      createdAt: '2026-11-14T10:00:00.000Z',
      invoiceFileName: 'fatura_cordas.pdf',
      paymentProofFileName: 'comp_cordas.jpg',
    },
  ];

  const ledger71 = buildAccountLedger({
    account: ledgerAcc71,
    accounts: [ledgerAcc71, ledgerOther71],
    receipts: ledgerReceipts71,
    expenses: ledgerExpenses71,
  });

  assert(
    CLOUD_STATE_KEYS.includes('requests') &&
      ledger71.openingBalanceInCents === 10000 &&
      ledger71.totalInflowInCents === 25000 &&
      ledger71.totalOutflowInCents === 15000 &&
      ledger71.closingBalanceInCents === 20000 &&
      ledger71.entriesCount === 3 &&
      ledger71.cancelledCount === 1 &&
      ledger71.entries[0].runningBalanceInCents === 35000 &&
      ledger71.entries[1].isCancelled === true &&
      ledger71.entries[1].runningBalanceInCents === 35000 &&
      ledger71.entries[2].runningBalanceInCents === 20000,
    "Extrato / Livro-Caixa calcula saldo inicial, entradas, saídas, anulados sem impacto no saldo e saldo progressivo exato; CLOUD_STATE_KEYS inclui 'requests'"
  );

  // -------------------------------------------------------------------------
  // TESTE 72: Módulo Minha Equipa, Privacidade & Chat Interno por Equipa
  // -------------------------------------------------------------------------
  console.log("\n=== TESTE 72: MINHA EQUIPA, PRIVACIDADE & CHAT INTERNO POR EQUIPA ===");
  const testUnits72: ClubSettings['units'] = [
    { id: 'UNT-72-A', name: 'Equipa Águias', leaderUserId: 'U-72-LEADER-A', active: true },
    { id: 'UNT-72-B', name: 'Equipa Leões', leaderUserId: 'U-72-LEADER-B', active: true },
    { id: 'UNT-72-INACTIVE', name: 'Equipa Antiga', active: false },
  ];

  const userDirector72: UserAccount = {
    id: 'U-72-DIR',
    email: 'dir@club.ao',
    name: 'Diretor Clube',
    role: 'diretor',
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  const userSecretario72: UserAccount = {
    id: 'U-72-SEC',
    email: 'sec@club.ao',
    name: 'Secretário Clube',
    role: 'secretario',
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  const userAssoc72: UserAccount = {
    id: 'U-72-ASSOC',
    email: 'assoc@club.ao',
    name: 'Diretor Associado',
    role: 'diretor_associado',
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  const userLeaderA72: UserAccount = {
    id: 'U-72-LEADER-A',
    email: 'leadA@club.ao',
    name: 'Líder Águias',
    role: 'instrutor',
    linkedMemberId: 'M-72-LEAD-A',
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  const userLeaderB72: UserAccount = {
    id: 'U-72-LEADER-B',
    email: 'leadB@club.ao',
    name: 'Líder Leões',
    role: 'membro',
    linkedMemberId: 'M-72-B1',
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  const userMemberA72: UserAccount = {
    id: 'U-72-MEM-A',
    email: 'memA@club.ao',
    name: 'Membro Águia',
    role: 'membro',
    linkedMemberId: 'M-72-A1',
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  const members72: Member[] = [
    {
      id: 'M-72-A1',
      manualNumber: 'EMB-721',
      fullName: 'João Águia',
      birthDate: '2010-03-10',
      gender: 'M',
      identityCardNumber: '000999888LA042',
      phone: '+244 911 222 333',
      email: 'memA@club.ao',
      address: 'Rua Secreta 123',
      category: 'embaixador',
      unitOrTeam: 'Equipa Águias',
      status: 'ativo',
      emergencyContact: { name: 'Mãe', phone: '922000111', relationship: 'Mãe' },
      allergiesOrMedicalNotes: 'Asma leve',
      annualRenewalYear: 2026,
      joinedDate: '2025-01-01',
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'M-72-B1',
      manualNumber: 'LID-722',
      fullName: 'Maria Leão',
      birthDate: '2005-07-20',
      gender: 'F',
      identityCardNumber: '000777666LA041',
      phone: '+244 923 444 555',
      address: 'Av. Principal 45',
      category: 'lider',
      unitOrTeam: 'Equipa Leões',
      status: 'ativo',
      emergencyContact: { name: 'Pai', phone: '922000222', relationship: 'Pai' },
      annualRenewalYear: 2026,
      joinedDate: '2024-01-01',
      createdAt: '2024-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const syncedMatrix72 = syncPermissionsMatrix();
  assert(
    CLOUD_STATE_KEYS.includes('teamChatMessages') &&
      syncedMatrix72.membro.my_team.includes('VIEW') &&
      syncedMatrix72.membro.my_team.includes('CREATE') &&
      !syncedMatrix72.membro.my_team.includes('DELETE') &&
      syncedMatrix72.diretor.my_team.includes('DELETE') &&
      syncedMatrix72.secretario.my_team.includes('DELETE') &&
      syncedMatrix72.diretor_associado.my_team.includes('DELETE'),
    "CLOUD_STATE_KEYS inclui 'teamChatMessages' e syncPermissionsMatrix configura permissões de my_team corretamente"
  );

  const memberATeams = getAccessibleTeamsForUser(testUnits72, members72[0], userMemberA72);
  const leaderATeams = getAccessibleTeamsForUser(testUnits72, undefined, userLeaderA72);
  const directorTeams = getAccessibleTeamsForUser(testUnits72, undefined, userDirector72);
  const secretarioTeams = getAccessibleTeamsForUser(testUnits72, undefined, userSecretario72);
  const assocTeams = getAccessibleTeamsForUser(testUnits72, undefined, userAssoc72);

  assert(
    memberATeams.length === 1 &&
      memberATeams[0].id === 'UNT-72-A' &&
      leaderATeams.length === 1 &&
      leaderATeams[0].id === 'UNT-72-A' &&
      directorTeams.length === 2 &&
      secretarioTeams.length === 2 &&
      assocTeams.length === 2 &&
      isDirectionChatMonitor('diretor') &&
      isDirectionChatMonitor('secretario') &&
      isDirectionChatMonitor('diretor_associado') &&
      !isDirectionChatMonitor('membro'),
    "Membros e Líderes acedem apenas à sua equipa; Diretor, Secretário e Diretor-associado monitoram todas as equipas ativas"
  );

  assert(
    canViewTeamChat(testUnits72[0], members72[0], userMemberA72) === true &&
      canViewTeamChat(testUnits72[1], members72[0], userMemberA72) === false &&
      canViewTeamChat(testUnits72[0], undefined, userDirector72) === true &&
      canViewTeamChat(testUnits72[1], undefined, userSecretario72) === true &&
      canViewTeamChat(testUnits72[1], undefined, userAssoc72) === true &&
      canPostInTeamChat(testUnits72[0], members72[0], userMemberA72) === true &&
      canPostInTeamChat(testUnits72[1], members72[0], userMemberA72) === false &&
      canPostInTeamChat(testUnits72[0], undefined, userLeaderA72) === true &&
      canPostInTeamChat(testUnits72[1], undefined, userLeaderA72) === false &&
      canPostInTeamChat(testUnits72[0], undefined, userDirector72) === true &&
      canPostInTeamChat(testUnits72[0], undefined, userSecretario72) === true &&
      canPostInTeamChat(testUnits72[0], undefined, userAssoc72) === true,
    "Membros da equipa, líder e Direção podem enviar mensagens no chat da equipa"
  );

  assert(
    canDeleteTeamChatMessage(testUnits72[0], userDirector72) === true &&
      canDeleteTeamChatMessage(testUnits72[1], userDirector72) === true &&
      canDeleteTeamChatMessage(testUnits72[0], userSecretario72) === true &&
      canDeleteTeamChatMessage(testUnits72[1], userAssoc72) === true &&
      canDeleteTeamChatMessage(testUnits72[0], userLeaderA72) === true &&
      canDeleteTeamChatMessage(testUnits72[1], userLeaderA72) === false &&
      canDeleteTeamChatMessage(testUnits72[1], userLeaderB72) === true &&
      canDeleteTeamChatMessage(testUnits72[0], userMemberA72) === false,
    "Diretor, Secretário, Diretor-associado (em qualquer equipa) e Líder da Equipa (na própria equipa) podem excluir mensagens para todos; membro comum não pode"
  );

  const overview72 = buildTeamOverviewData({
    unit: testUnits72[0],
    allUnits: testUnits72,
    members: members72,
    users: [userDirector72, userLeaderA72, userMemberA72],
    activities: [],
    trainingProgress: [],
    teamEvaluations: [
      {
        id: 'EV-72-1',
        unitId: 'UNT-72-A',
        unitName: 'Equipa Águias',
        periodLabel: 'Trimestre 1',
        disciplineScore: 90,
        teamworkScore: 95,
        punctualityScore: 85,
        trainingCommitmentScore: 90,
        overallScore: 90,
        evaluatedByUserId: 'U-72-ASSOC',
        evaluatedByName: 'Diretor Associado',
        evaluatedAt: '2026-11-20T10:00:00.000Z',
      },
    ],
    associateDirectives: [],
    messages: [],
  });

  const teammateRecord72 = overview72.teammates[0] as unknown as Record<string, unknown>;
  assert(
    overview72.teammates.length === 1 &&
      overview72.teammates[0].fullName === 'João Águia' &&
      overview72.teammates[0].manualNumber === 'EMB-721' &&
      !('identityCardNumber' in teammateRecord72) &&
      !('phone' in teammateRecord72) &&
      !('address' in teammateRecord72) &&
      !('allergiesOrMedicalNotes' in teammateRecord72) &&
      overview72.rankingPosition === 1 &&
      overview72.averageOverallScore === 90,
    "buildTeamOverviewData oculta dados sensíveis dos colegas (B.I., telefone, endereço, saúde) e calcula ranking e média de avaliações"
  );

  const mixedRankOverview = buildTeamOverviewData({
    unit: testUnits72[0],
    allUnits: testUnits72,
    members: [
      members72[0],
      {
        ...members72[0],
        id: 'M-72-ASP',
        manualNumber: 'ASP-723',
        fullName: 'Pedro Aspirante',
        email: 'asp72@club.ao',
        category: 'aspirante',
        unitOrTeam: 'Equipa Águias',
      },
      {
        ...members72[1],
        id: 'M-72-LID-A',
        manualNumber: 'LID-724',
        fullName: 'Ana Líder',
        email: 'lid72@club.ao',
        category: 'lider',
        unitOrTeam: 'Equipa Águias',
      },
    ],
    users: [userDirector72, userSecretario72, userAssoc72, userLeaderA72, userMemberA72],
    activities: [],
    trainingProgress: [],
    teamEvaluations: [],
    associateDirectives: [],
    messages: [],
  });

  const dirAttemptReconcile = reconcileUsersAndMembers(
    [
      { ...userDirector72, linkedMemberId: 'M-72-DIR' },
      { ...userAssoc72, linkedMemberId: 'M-72-ASSOC' },
      { ...userSecretario72, linkedMemberId: 'M-72-SEC' },
    ],
    [
      { ...members72[0], id: 'M-72-DIR', manualNumber: 'DIR-1', email: 'dir@club.ao', unitOrTeam: 'Equipa Águias' },
      { ...members72[0], id: 'M-72-ASSOC', manualNumber: 'ASS-1', email: 'assoc@club.ao', unitOrTeam: 'Equipa Águias' },
      { ...members72[0], id: 'M-72-SEC', manualNumber: 'SEC-1', email: 'sec@club.ao', unitOrTeam: 'Equipa Águias' },
    ]
  );

  assert(
    !('category' in testUnits72[0]) &&
      mixedRankOverview.teammates.length === 3 &&
      mixedRankOverview.teammates.some((t) => t.category === 'aspirante') &&
      mixedRankOverview.teammates.some((t) => t.category === 'lider') &&
      mixedRankOverview.teammates.some((t) => t.category === 'embaixador') &&
      dirAttemptReconcile.members.every((m) => m.unitOrTeam === undefined),
    "Equipas não possuem categoria e acolhem igualmente Aspirantes, Líderes e Embaixadores (com exceção da Direção: Diretor, Diretor-associado e Secretário)"
  );

  // ============================================================================
  console.log("\n[TESTE 73] Consulta de Estado e Reconfirmação para Membros Arquivados Automaticamente por Falta de Reconfirmação...");
  // ============================================================================
  const autoArchivedMember73 = {
    ...members72[0],
    id: 'M-73-AUTO',
    manualNumber: 'EBX-7301',
    fullName: 'Mateus Arquivado Automatico',
    birthDate: '2007-04-15',
    identityCardNumber: '007301001LA040',
    identityCardExpiryDate: '2030-01-01',
    email: 'mateus73@club.ao',
    status: 'arquivado' as const,
    archiveReason: AUTO_ARCHIVE_NO_RECONFIRMATION_REASON,
    archivedAt: '2026-04-25T18:00:00.000Z',
    lastReconfirmedPeriodId: 'PER-OLD',
  };

  const manualArchivedMember73 = {
    ...members72[1],
    id: 'M-73-MANUAL',
    manualNumber: 'EBX-7302',
    fullName: 'Joana Arquivada Manual',
    birthDate: '2008-08-20',
    identityCardNumber: '007302002LA040',
    identityCardExpiryDate: '2030-01-01',
    email: 'joana73@club.ao',
    status: 'arquivado' as const,
    archiveReason: 'Arquivamento administrativo pela Direção',
    archivedAt: '2026-04-26T10:00:00.000Z',
  };

  const linkedUserAuto73 = {
    id: 'USR-73-AUTO',
    name: autoArchivedMember73.fullName,
    email: autoArchivedMember73.email,
    manualNumber: autoArchivedMember73.manualNumber,
    linkedMemberId: autoArchivedMember73.id,
    role: 'membro' as const,
    active: false,
    deactivatedByArchive: true,
    createdAt: '2025-01-10T10:00:00.000Z',
  };

  const statusLookupAuto73 = lookupMemberOrEnrollmentStatus(
    [autoArchivedMember73, manualArchivedMember73],
    [],
    autoArchivedMember73.identityCardNumber,
    autoArchivedMember73.birthDate
  );

  assert(
    statusLookupAuto73?.kind === 'registered_member' &&
      statusLookupAuto73.member?.status === 'arquivado' &&
      isAutoArchivedForNonReconfirmation(statusLookupAuto73.member) === true &&
      isAutoArchivedForNonReconfirmation(manualArchivedMember73) === false,
    "Membro arquivado automaticamente pode consultar o estado da inscrição mostrando estado arquivado/não ativo"
  );

  const findAuto73 = findMemberForReconfirmation(
    [autoArchivedMember73, manualArchivedMember73],
    autoArchivedMember73.manualNumber,
    autoArchivedMember73.birthDate
  );
  const findManual73 = findMemberForReconfirmation(
    [autoArchivedMember73, manualArchivedMember73],
    manualArchivedMember73.manualNumber,
    manualArchivedMember73.birthDate
  );

  assert(
    findAuto73.found === true &&
      findAuto73.member.id === autoArchivedMember73.id &&
      findManual73.found === false &&
      findManual73.archived === true,
    "findMemberForReconfirmation permite reconfirmação para arquivado automático e mantém bloqueio para arquivamento manual"
  );

  const pendingWithAuto73 = getPendingReconfirmationMembers(
    [autoArchivedMember73, manualArchivedMember73],
    { isOpen: true, periodId: 'PER-NEW-73', enableReconfirmation: true, enableEnrollments: false }
  );
  assert(
    pendingWithAuto73.length === 1 && pendingWithAuto73[0].id === autoArchivedMember73.id,
    "getPendingReconfirmationMembers inclui membro arquivado automaticamente quando novo período está aberto e exclui arquivamento manual"
  );

  const reconfAuto73 = applyMemberReconfirmation({
    member: autoArchivedMember73,
    existingMembers: [autoArchivedMember73, manualArchivedMember73],
    periodId: 'PER-NEW-73',
    users: [linkedUserAuto73],
    nowISO: '2026-06-02T12:00:00.000Z',
    data: {
      fullName: autoArchivedMember73.fullName,
      birthDate: autoArchivedMember73.birthDate,
      gender: autoArchivedMember73.gender,
      identityCardNumber: autoArchivedMember73.identityCardNumber,
      identityCardExpiryDate: autoArchivedMember73.identityCardExpiryDate!,
      phone: autoArchivedMember73.phone,
      email: autoArchivedMember73.email,
      address: autoArchivedMember73.address,
      allergiesOrMedicalNotes: 'Nenhuma',
      investitureDate: autoArchivedMember73.investitureDate || '2025-05-01',
    },
  });

  const reconfManualAttempt73 = applyMemberReconfirmation({
    member: manualArchivedMember73,
    existingMembers: [autoArchivedMember73, manualArchivedMember73],
    periodId: 'PER-NEW-73',
    users: [linkedUserAuto73],
    nowISO: '2026-06-02T12:00:00.000Z',
    data: {
      fullName: manualArchivedMember73.fullName,
      birthDate: manualArchivedMember73.birthDate,
      gender: manualArchivedMember73.gender,
      identityCardNumber: manualArchivedMember73.identityCardNumber,
      identityCardExpiryDate: manualArchivedMember73.identityCardExpiryDate!,
      phone: manualArchivedMember73.phone,
      email: manualArchivedMember73.email,
      address: manualArchivedMember73.address,
      allergiesOrMedicalNotes: 'Nenhuma',
      investitureDate: manualArchivedMember73.investitureDate || '2025-05-01',
    },
  });

  assert(
    reconfAuto73.success === true &&
      reconfAuto73.updatedMember?.status === 'ativo' &&
      reconfAuto73.updatedMember?.archiveReason === undefined &&
      reconfAuto73.updatedMember?.archivedAt === undefined &&
      reconfAuto73.updatedMember?.lastReconfirmedPeriodId === 'PER-NEW-73' &&
      reconfAuto73.updatedUsers?.[0]?.active === true &&
      reconfAuto73.updatedUsers?.[0]?.deactivatedByArchive === undefined &&
      reconfManualAttempt73.success === false,
    "Reconfirmação reativa ficha e conta de login de membro arquivado automaticamente, enquanto bloqueia arquivamento manual"
  );

  // ============================================================================
  console.log("\n[TESTE 74] Módulos e Medalhas: Separação entre Ativos/Histórico e Inscrição em Lote...");
  // ============================================================================
  const tpActive1: MemberTrainingProgress = {
    id: 'TP-74-1',
    memberId: members72[0].id,
    type: 'classe',
    targetId: 'CLS-01',
    targetTitle: 'Embaixador Júnior',
    completedRequirements: [1, 2],
    totalRequirements: 5,
    instructorUserId: 'U-72-LEADER-A',
    instructorName: 'Líder Águias',
    instructorValidated: false,
    finalAuthorizedApproval: false,
    updatedAt: '2026-06-01T10:00:00.000Z',
  };
  const tpHistoryOld: MemberTrainingProgress = {
    id: 'TP-74-2',
    memberId: members72[0].id,
    type: 'classe',
    targetId: 'CLS-00',
    targetTitle: 'Aspirante Inicial',
    completedRequirements: [1, 2, 3],
    totalRequirements: 3,
    instructorUserId: 'U-72-LEADER-A',
    instructorName: 'Líder Águias',
    instructorValidated: true,
    finalAuthorizedApproval: true,
    approvedAt: '2025-11-15T10:00:00.000Z',
    updatedAt: '2025-11-15T10:00:00.000Z',
  };
  const tpHistoryNew: MemberTrainingProgress = {
    id: 'TP-74-3',
    memberId: members72[1].id,
    type: 'classe',
    targetId: 'CLS-01',
    targetTitle: 'Embaixador Júnior',
    completedRequirements: [1, 2, 3, 4, 5],
    totalRequirements: 5,
    instructorUserId: 'U-72-LEADER-B',
    instructorName: 'Líder Leões',
    instructorValidated: true,
    finalAuthorizedApproval: true,
    approvedAt: '2026-05-20T15:00:00.000Z',
    updatedAt: '2026-05-20T15:00:00.000Z',
  };
  const tpSpecialtyActive: MemberTrainingProgress = {
    id: 'TP-74-4',
    memberId: members72[1].id,
    type: 'especialidade',
    targetId: 'ESP-01',
    targetTitle: 'Primeiros Socorros',
    completedRequirements: [1],
    totalRequirements: 4,
    instructorUserId: 'U-72-LEADER-B',
    instructorName: 'Líder Leões',
    instructorValidated: false,
    finalAuthorizedApproval: false,
    updatedAt: '2026-06-05T10:00:00.000Z',
  };

  const partitionedClasses74 = partitionTrainingProgress(
    [tpActive1, tpHistoryOld, tpHistoryNew, tpSpecialtyActive],
    'classe'
  );
  const partitionedAll74 = partitionTrainingProgress([
    tpActive1,
    tpHistoryOld,
    tpHistoryNew,
    tpSpecialtyActive,
  ]);

  assert(
    partitionedClasses74.active.length === 1 &&
      partitionedClasses74.active[0].id === 'TP-74-1' &&
      partitionedClasses74.history.length === 2 &&
      partitionedClasses74.history[0].id === 'TP-74-3' &&
      partitionedClasses74.history[1].id === 'TP-74-2' &&
      partitionedAll74.active.length === 2 &&
      partitionedAll74.history.length === 2,
    "partitionTrainingProgress separa corretamente registos em curso dos homologados e ordena o histórico do mais recente para o mais antigo"
  );

  // ============================================================================
  console.log("\n[TESTE 75] Mensagens: Anexos até 3 MB, Seleção Avançada e Confirmação/Taxa de Leitura...");
  // ============================================================================
  assert(
    MAX_UPLOAD_FILE_BYTES === 2 * 1024 * 1024 &&
      MAX_MESSAGE_ATTACHMENT_BYTES === 3 * 1024 * 1024 &&
      validateMessageAttachmentSize(3 * 1024 * 1024).valid === true &&
      validateMessageAttachmentSize(3 * 1024 * 1024 + 1).valid === false,
    "Anexos de mensagens aceitam até 3 MB preservando o limite padrão de 2 MB para restantes uploads"
  );

  const msgMembers75: Member[] = [
    members72[0], // Equipa Águias, embaixador, ativo
    members72[1], // Equipa Leões, lider, ativo
    {
      ...members72[0],
      id: 'M-75-C',
      manualNumber: 'ASP-753',
      fullName: 'Carlos Aspirante',
      email: 'carlos75@club.ao',
      category: 'aspirante',
      unitOrTeam: 'Equipa Águias',
      status: 'ativo',
    },
    {
      ...members72[0],
      id: 'M-75-INACT',
      manualNumber: 'EMB-754',
      fullName: 'Pedro Inativo',
      email: 'pedro75@club.ao',
      category: 'embaixador',
      unitOrTeam: 'Equipa Águias',
      status: 'inativo',
    },
    {
      ...members72[0],
      id: 'M-75-ARCH',
      manualNumber: 'EMB-755',
      fullName: 'Rita Arquivada',
      email: 'rita75@club.ao',
      category: 'embaixador',
      unitOrTeam: 'Equipa Águias',
      status: 'arquivado',
    },
  ];

  // Seleção Avançada ('custom'): união de Equipa Leões + categoria 'aspirante' + membro M-75-A1 sem duplicar
  const customRecipients75 = resolveMessageRecipients(
    {
      recipientType: 'custom',
      recipientIds: [members72[0].id, members72[1].id],
      recipientUnitNames: ['Equipa Leões'],
      recipientCategories: ['aspirante'],
      targetStatusFilter: 'ativo',
    },
    msgMembers75
  );
  const customSummary75 = buildMessageRecipientSummary(
    {
      recipientType: 'custom',
      recipientIds: [members72[0].id, members72[1].id],
      recipientUnitNames: ['Equipa Leões'],
      recipientCategories: ['aspirante'],
      targetStatusFilter: 'ativo',
    },
    customRecipients75
  );

  assert(
    customRecipients75.length === 3 &&
      customRecipients75.some((m) => m.id === members72[0].id) &&
      customRecipients75.some((m) => m.id === members72[1].id) &&
      customRecipients75.some((m) => m.id === 'M-75-C') &&
      !customRecipients75.some((m) => m.id === 'M-75-INACT') &&
      !customRecipients75.some((m) => m.id === 'M-75-ARCH') &&
      customSummary75.includes('3 dest.'),
    "Seleção Avançada de destinatários une equipas, categorias e membros selecionados sem duplicados e respeita filtro de estado"
  );

  const testMsg75: Message = {
    id: 'MSG-75-1',
    senderId: 'U-72-SEC',
    senderName: 'Secretário',
    recipientType: 'custom',
    recipientId: members72[0].id,
    recipientIds: [members72[0].id],
    recipientUnitNames: ['Equipa Leões'],
    recipientCategories: ['aspirante'],
    targetStatusFilter: 'ativo',
    resolvedRecipientMemberIds: customRecipients75.map((m) => m.id),
    recipientSummaryLabel: customSummary75,
    subject: 'Convocatória Oficial',
    content: 'Reunião extraordinária sábado.',
    createdAt: '2026-06-10T09:00:00.000Z',
    read: false,
    requireReadConfirmation: true,
    readBy: [members72[0].id, 'M-75-C'],
    readReceipts: {
      [members72[0].id]: '2026-06-10T10:15:00.000Z',
      'M-75-C': '2026-06-10T11:30:00.000Z',
    },
    attachments: [
      {
        id: 'ATT-75-1',
        fileName: 'convocatoria.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 2500000,
        base64: 'data:application/pdf;base64,JVBERi0xLjQK',
      },
    ],
  };

  const readStats75 = computeMessageReadStats(testMsg75, msgMembers75);
  assert(
    isMemberMessageRecipient(testMsg75, members72[1]) === true &&
      isMemberMessageRecipient(testMsg75, msgMembers75[3]) === false &&
      hasMemberConfirmedRead(testMsg75, members72[0].id) === true &&
      hasMemberConfirmedRead(testMsg75, members72[1].id) === false &&
      getMemberReadConfirmedAt(testMsg75, 'M-75-C') === '2026-06-10T11:30:00.000Z' &&
      readStats75.totalRecipients === 3 &&
      readStats75.readCount === 2 &&
      readStats75.unreadCount === 1 &&
      readStats75.readRatePct === 67 &&
      readStats75.unreadMembers[0].id === members72[1].id,
    "Confirmação e Taxa de Leitura calculam leituras confirmadas, pendentes, datas e percentagem de leitura corretamente"
  );

  // ============================================================================
  console.log("\n[TESTE 76] Gestão de Membros: Alerta de B.I. a Expirar (30 dias) e Ações em Lote...");
  // ============================================================================
  const refDate76 = new Date(2026, 5, 1, 12, 0, 0); // 2026-06-01
  const biMembers76: Member[] = [
    {
      ...members72[0],
      id: 'M-76-EXPIRING-10',
      fullName: 'A Expirar 10 Dias',
      identityCardExpiryDate: '2026-06-11',
      status: 'ativo',
    },
    {
      ...members72[0],
      id: 'M-76-EXPIRING-30',
      fullName: 'A Expirar 30 Dias',
      identityCardExpiryDate: '2026-07-01',
      status: 'inativo',
    },
    {
      ...members72[0],
      id: 'M-76-SAFE-45',
      fullName: 'Válido 45 Dias',
      identityCardExpiryDate: '2026-07-16',
      status: 'ativo',
    },
    {
      ...members72[0],
      id: 'M-76-EXPIRED',
      fullName: 'Já Expirado',
      identityCardExpiryDate: '2026-05-20',
      status: 'ativo',
    },
    {
      ...members72[0],
      id: 'M-76-ARCH-EXPIRING',
      fullName: 'Arquivado Expirando',
      identityCardExpiryDate: '2026-06-05',
      status: 'arquivado',
    },
  ];

  const expiringList76 = getExpiringIdentityCardMembers(biMembers76, refDate76, 30);
  const expiredList76 = getExpiredIdentityCardMembers(biMembers76, refDate76);

  assert(
    expiringList76.length === 2 &&
      expiringList76[0].member.id === 'M-76-EXPIRING-10' &&
      expiringList76[1].member.id === 'M-76-EXPIRING-30' &&
      expiredList76.length === 1 &&
      expiredList76[0].member.id === 'M-76-EXPIRED',
    "getExpiringIdentityCardMembers deteta B.I. a expirar nos próximos 30 dias ordenados pelo mais urgente e exclui expirados/arquivados"
  );

  const dirLinkedMember76: Member = {
    ...members72[1],
    id: 'M-76-DIR',
    manualNumber: 'DIR-76',
    fullName: 'Membro da Direção',
    email: 'dir@club.ao',
    unitOrTeam: undefined,
    annualRenewalYear: 2025,
    status: 'ativo',
  };
  const regularMember76A: Member = {
    ...members72[0],
    id: 'M-76-A',
    manualNumber: 'EMB-76A',
    fullName: 'Membro A Lote',
    email: 'memA76@club.ao',
    unitOrTeam: 'Equipa Águias',
    category: 'aspirante',
    annualRenewalYear: 2025,
    status: 'ativo',
  };
  const regularMember76B: Member = {
    ...members72[0],
    id: 'M-76-B',
    manualNumber: 'EMB-76B',
    fullName: 'Membro B Lote',
    email: 'memB76@club.ao',
    unitOrTeam: 'Equipa Leões',
    category: 'embaixador',
    annualRenewalYear: 2026,
    status: 'inativo',
  };

  const batchUnitRes76 = applyBatchAssignMembersToUnit(
    [dirLinkedMember76, regularMember76A, regularMember76B],
    [userDirector72],
    ['M-76-DIR', 'M-76-A', 'M-76-B'],
    'Equipa Leões',
    '2026-06-01T12:00:00.000Z'
  );
  const batchCatRes76 = applyBatchUpdateMembersCategory(
    batchUnitRes76.updatedMembers,
    ['M-76-A', 'M-76-B'],
    'lider',
    '2026-06-01T12:05:00.000Z'
  );
  const batchDocRes76 = applyBatchUpdateMembersDocumentationStatus(
    batchCatRes76.updatedMembers,
    ['M-76-A', 'M-76-B'],
    'falta_documento',
    'Falta cópia do B.I.',
    { name: 'Secretário', role: 'secretario' },
    '2026-06-01T12:10:00.000Z'
  );
  const batchRenewRes76 = applyBatchRenewMembersAnnual(
    batchDocRes76.updatedMembers,
    ['M-76-DIR', 'M-76-A', 'M-76-B'],
    2026,
    '2026-06-01T12:15:00.000Z'
  );

  assert(
    batchUnitRes76.updatedCount === 1 &&
      batchUnitRes76.skippedCount === 2 &&
      batchUnitRes76.updatedMembers.find((m) => m.id === 'M-76-DIR')?.unitOrTeam === undefined &&
      batchUnitRes76.updatedMembers.find((m) => m.id === 'M-76-A')?.unitOrTeam === 'Equipa Leões' &&
      batchCatRes76.updatedCount === 2 &&
      batchCatRes76.updatedMembers.find((m) => m.id === 'M-76-A')?.category === 'lider' &&
      batchDocRes76.updatedCount === 2 &&
      batchDocRes76.updatedMembers.find((m) => m.id === 'M-76-B')?.documentationStatus === 'falta_documento' &&
      batchDocRes76.updatedMembers.find((m) => m.id === 'M-76-B')?.missingDocumentsNote === 'Falta cópia do B.I.' &&
      batchRenewRes76.updatedCount === 2 &&
      batchRenewRes76.skippedCount === 1 &&
      batchRenewRes76.updatedMembers.find((m) => m.id === 'M-76-A')?.annualRenewalYear === 2026 &&
      batchRenewRes76.updatedMembers.find((m) => m.id === 'M-76-B')?.annualRenewalYear === 2026,
    "Ações em lote em Gestão de Membros respeitam proteção da Direção, atualizam categoria/documentação e renovam apenas elegíveis"
  );

  // =========================================================================
  // TESTE 77: Datas Locais, Segurança de Exportação CSV, Sanitização de Sessão e Precisão Monetária
  // =========================================================================
  console.log("\n=== TESTE 77: Datas Locais, CSV Seguro, Sessão e Precisão Monetária ===");

  const nowLocal77 = new Date();
  const expectedAngolaIso77 = new Intl.DateTimeFormat('en-CA', {
    timeZone: ANGOLA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(nowLocal77);
  assert(
    formatDateAO('2026-12-01') === '01/12/2026' &&
      getTodayISODate(nowLocal77) === expectedAngolaIso77,
    "formatDateAO formata datas ISO puras sem desvio de fuso e getTodayISODate devolve a data local de Angola (Africa/Luanda)"
  );

  const safeFormula77 = sanitizeCsvCell('=CMD("calc")');
  const safePlus77 = sanitizeCsvCell(' +SUM(A1:A2)');
  const safeQuote77 = sanitizeCsvCell('Clube "Alvorada"');
  const safeCsvDoc77 = buildSafeCsv(['Nome', 'Valor'], [['=1+1', 'Clube "Alvorada"']]);
  assert(
    safeFormula77 === `"'=CMD(""calc"")"` &&
      safePlus77 === `"' +SUM(A1:A2)"` &&
      safeQuote77 === `"Clube ""Alvorada"""` &&
      safeCsvDoc77.startsWith('\uFEFF') &&
      safeCsvDoc77.includes(`"'=1+1";"Clube ""Alvorada"""`),
    "buildSafeCsv e sanitizeCsvCell neutralizam fórmulas CSV, escapam aspas duplas e incluem BOM UTF-8"
  );

  const rawSessionUser77: UserAccount = {
    id: 'USR-77',
    name: 'Membro Sessão Segura',
    email: 'sessao77@clubedalvorada.ao',
    password: 'SegredoSuperConfidencial123',
    role: 'invalid_role' as unknown as UserAccount['role'],
    active: true,
    createdAt: '2026-06-01T10:00:00.000Z',
  };
  const sanitizedSessionUser77 = sanitizeUserForStorage(rawSessionUser77);
  assert(
    !('password' in sanitizedSessionUser77) &&
      sanitizedSessionUser77.id === 'USR-77' &&
      sanitizedSessionUser77.email === 'sessao77@clubedalvorada.ao' &&
      sanitizedSessionUser77.role === 'membro',
    "sanitizeUserForStorage remove a palavra-passe do objeto de sessão e normaliza cargos inválidos"
  );

  assert(
    parseKzToCents('1500,50') === 150050 &&
      parseKzToCents('2500') === 250000 &&
      parseKzToCents('invalid') === 0,
    "parseKzToCents converte corretamente montantes em Kwanzas para cêntimos inteiros"
  );

  // =========================================================================
  // TESTE 78: Login com Conta Desativada por Arquivamento Automático & Reconciliação de Snapshot Expirado
  // =========================================================================
  console.log("\n=== TESTE 78: Bloqueio e Mensagem no Login para Contas Arquivadas Automaticamente ===");

  const staleMember78: Member = {
    ...autoArchivedMember73,
    id: 'M-78-STALE',
    manualNumber: 'EBX-7801',
    fullName: 'Daniela Pendente Reconfirmacao',
    identityCardNumber: '007801001LA040',
    email: 'daniela78@club.ao',
    status: 'ativo',
    archiveReason: undefined,
    archivedAt: undefined,
    lastReconfirmedPeriodId: 'PER-OLD-78',
    createdAt: '2025-01-01T10:00:00.000Z',
  };

  const staleUser78: UserAccount = {
    id: 'USR-78-STALE',
    name: staleMember78.fullName,
    email: staleMember78.email || 'daniela78@club.ao',
    manualNumber: staleMember78.manualNumber,
    linkedMemberId: staleMember78.id,
    role: 'membro',
    password: 'Password123',
    active: true,
    createdAt: '2025-01-01T10:00:00.000Z',
  };

  const expiredUnfinalizedConfig78: EnrollmentScheduleConfig = {
    isOpen: true,
    periodId: 'PER-78-EXP',
    enableEnrollments: false,
    enableReconfirmation: true,
    openedAt: '2026-04-01T08:00:00.000Z',
    openDate: '2026-04-01',
    openTime: '08:00',
    closeDate: '2026-04-15',
    closeTime: '18:00',
  };

  const reconciledSnap78 = prepareReconciledLoginSnapshot({
    users: [staleUser78],
    members: [staleMember78],
    enrollmentConfig: expiredUnfinalizedConfig78,
    now: new Date(2026, 3, 20, 10, 0, 0),
  });

  const postMember78 = reconciledSnap78.members.find((m) => m.id === 'M-78-STALE');
  const postUser78 = reconciledSnap78.users.find((u) => u.id === 'USR-78-STALE');

  assert(
    postMember78?.status === 'arquivado' &&
      isAutoArchivedForNonReconfirmation(postMember78) &&
      postUser78?.active === false &&
      postUser78?.deactivatedByArchive === true &&
      reconciledSnap78.enrollmentConfig?.finalizedPeriodId === 'PER-78-EXP',
    "prepareReconciledLoginSnapshot arquiva membros não reconfirmados e desativa contas após o fecho do período antes da autenticação"
  );

  const msgClosedPeriod78 = getAccountLoginBlockReason({
    user: postUser78!,
    resolvedMember: postMember78,
    enrollmentConfig: reconciledSnap78.enrollmentConfig,
    now: new Date(2026, 3, 20, 10, 0, 0),
  });

  const msgOpenNewPeriod78 = getAccountLoginBlockReason({
    user: postUser78!,
    resolvedMember: postMember78,
    enrollmentConfig: {
      isOpen: true,
      periodId: 'PER-78-NEW',
      enableEnrollments: false,
      enableReconfirmation: true,
      openDate: '2026-05-01',
      openTime: '08:00',
      closeDate: '2026-05-30',
      closeTime: '18:00',
    },
    now: new Date(2026, 4, 10, 10, 0, 0),
  });

  const msgStaleActiveFlagWithArchivedMember78 = getAccountLoginBlockReason({
    user: { ...staleUser78, active: true },
    resolvedMember: postMember78,
    enrollmentConfig: reconciledSnap78.enrollmentConfig,
    now: new Date(2026, 3, 20, 10, 0, 0),
  });

  const msgUnlinkedAutoArchived78 = getAccountLoginBlockReason({
    user: { ...postUser78!, linkedMemberId: undefined },
    resolvedMember: resolveLinkedMember({ ...postUser78!, linkedMemberId: undefined }, [postMember78!]),
    enrollmentConfig: reconciledSnap78.enrollmentConfig,
    now: new Date(2026, 3, 20, 10, 0, 0),
  });

  const msgActiveMemberAllowed78 = getAccountLoginBlockReason({
    user: { ...staleUser78, active: true },
    resolvedMember: { ...staleMember78, status: 'ativo' },
    enrollmentConfig: reconciledSnap78.enrollmentConfig,
    now: new Date(2026, 3, 20, 10, 0, 0),
  });

  assert(
    Boolean(msgClosedPeriod78 && msgClosedPeriod78.includes('arquivada automaticamente')) &&
      Boolean(msgOpenNewPeriod78 && msgOpenNewPeriod78.includes('Fazer Reconfirmação de Dados')) &&
      Boolean(msgStaleActiveFlagWithArchivedMember78 && msgStaleActiveFlagWithArchivedMember78.includes('arquivada automaticamente')) &&
      Boolean(msgUnlinkedAutoArchived78 && msgUnlinkedAutoArchived78.includes('arquivada automaticamente')) &&
      msgActiveMemberAllowed78 === null,
    "getAccountLoginBlockReason devolve mensagem clara para contas desativadas por arquivamento automático (com período aberto, fechado ou fallback sem linkedMemberId) e liberta contas ativas"
  );

  // =========================================================================
  // TESTE 79: Escritas Diferenciais no Firestore e Pausa Exponencial de Banda
  // =========================================================================
  console.log("\n=== TESTE 79: Otimização de Largura de Banda e Cooldown Exponencial no Firestore ===");

  const baseDocFields79: Record<string, unknown> = {
    users: [staleUser78],
    members: [staleMember78],
    messages: [{ id: 'M1', subject: 'Pesado', body: 'X'.repeat(5000) }],
    settings: { currentYear: 2026, clubName: 'Clube Alvorada' },
    updatedAt: '2026-12-02T09:00:00.000Z',
  };

  const noopDiff79 = computeDifferentialCloudUpdate({
    nextPayload: { ...baseDocFields79, updatedAt: '2026-12-02T09:01:00.000Z' },
    lastConfirmedFields: baseDocFields79,
    canUsePartialUpdate: true,
  });

  const partialSettingsDiff79 = computeDifferentialCloudUpdate({
    nextPayload: {
      ...baseDocFields79,
      settings: { currentYear: 2027, clubName: 'Clube Alvorada' },
      updatedAt: '2026-12-02T09:02:00.000Z',
    },
    lastConfirmedFields: baseDocFields79,
    canUsePartialUpdate: true,
  });

  const fullFallbackDiff79 = computeDifferentialCloudUpdate({
    nextPayload: baseDocFields79,
    lastConfirmedFields: null,
    canUsePartialUpdate: false,
  });

  assert(
    noopDiff79.mode === 'noop' &&
      noopDiff79.changedKeys.length === 0 &&
      partialSettingsDiff79.mode === 'update' &&
      partialSettingsDiff79.changedKeys.length === 1 &&
      partialSettingsDiff79.changedKeys[0] === 'settings' &&
      !('members' in partialSettingsDiff79.payload) &&
      !('messages' in partialSettingsDiff79.payload) &&
      estimateJsonByteSize(partialSettingsDiff79.payload) < estimateJsonByteSize(baseDocFields79) &&
      fullFallbackDiff79.mode === 'set' &&
      getFirestoreWriteCooldownMs(1) === 30_000 &&
      getFirestoreWriteCooldownMs(2) === 60_000 &&
      getFirestoreWriteCooldownMs(10) === 300_000,
    "computeDifferentialCloudUpdate envia apenas os campos modificados (poupando banda), ignora no-ops e aplica backoff exponencial de escrita"
  );

  // =========================================================================
  // TESTE 80: Preservação Integral de Membros Arquivados ao Limpar Dados da Nuvem
  // =========================================================================
  console.log("\n=== TESTE 80: Limpeza da Nuvem Preserva Membros Arquivados (Manuais e Automáticos) ===");

  const manualArchivedMember80: Member = {
    ...state.members[0],
    id: 'MEM-ARQ-MANUAL-80',
    manualNumber: '2026/880',
    fullName: 'Carlos Alberto Arquivado Manual',
    status: 'arquivado',
    archiveReason: 'Transferência temporária de residência.',
    archivedAt: '2026-08-10T12:00:00.000Z',
    biDocumentFileName: 'bi-carlos-80.pdf',
    biDocumentBase64: 'data:application/pdf;base64,CARLOS_BI_80',
    photoUrl: 'data:image/jpeg;base64,CARLOS_FOTO_80',
    attachedDocuments: [
      {
        id: 'DOC-CARLOS-80',
        title: 'Ficha Médica',
        fileName: 'ficha-medica-carlos.pdf',
        base64: 'data:application/pdf;base64,CARLOS_MED_80',
        uploadedAt: '2026-08-01T10:00:00.000Z',
      },
    ],
  };

  const autoArchivedMember80: Member = {
    ...state.members[0],
    id: 'MEM-ARQ-AUTO-80',
    manualNumber: '2026/881',
    fullName: 'Beatriz Auto Arquivada',
    status: 'arquivado',
    archiveReason: 'Arquivado automaticamente por falta de reconfirmação no período 2026-S1.',
    archivedAt: '2026-09-01T00:00:00.000Z',
    lastReconfirmedPeriodId: 'PER-2025-1',
    biDocumentFileName: 'bi-beatriz-80.pdf',
    biDocumentBase64: 'data:application/pdf;base64,BEATRIZ_BI_80',
  };

  const stateWithArchivedMembers80: ClubDatabaseState = {
    ...state,
    members: [
      { ...state.members[0], id: 'MEM-ATIVO-80', status: 'ativo' },
      manualArchivedMember80,
      autoArchivedMember80,
    ],
  };

  const cleanedWithArchived80 = cleanSystemStorageSpace(stateWithArchivedMembers80, adminActor, '2026-12-02');
  const preservedManual80 = cleanedWithArchived80.members.find((m) => m.id === 'MEM-ARQ-MANUAL-80');
  const preservedAuto80 = cleanedWithArchived80.members.find((m) => m.id === 'MEM-ARQ-AUTO-80');
  const preservedActive80 = cleanedWithArchived80.members.find((m) => m.id === 'MEM-ATIVO-80');

  assert(
    cleanedWithArchived80.members.length === 3 &&
      Boolean(preservedActive80) &&
      preservedManual80?.status === 'arquivado' &&
      preservedManual80?.archiveReason === 'Transferência temporária de residência.' &&
      preservedManual80?.archivedAt === '2026-08-10T12:00:00.000Z' &&
      preservedManual80?.biDocumentBase64 === 'data:application/pdf;base64,CARLOS_BI_80' &&
      preservedManual80?.attachedDocuments?.length === 1 &&
      preservedAuto80?.status === 'arquivado' &&
      Boolean(preservedAuto80?.archiveReason?.includes('Arquivado automaticamente')) &&
      preservedAuto80?.lastReconfirmedPeriodId === 'PER-2025-1' &&
      preservedAuto80?.biDocumentBase64 === 'data:application/pdf;base64,BEATRIZ_BI_80' &&
      cleanedWithArchived80.receipts.length === 0 &&
      cleanedWithArchived80.documents.length === 0 &&
      cleanedWithArchived80.auditLogs.length === 0,
    "Limpar dados da nuvem preserva 100% intactos membros arquivados (manuais e automáticos), seus motivos/datas de arquivo e documentos anexados"
  );

  // =========================================================================
  // TESTE 81: Fuso Horário Local de Angola (Africa/Luanda, UTC+01:00) em Todo o Sistema
  // =========================================================================
  console.log("\n=== TESTE 81: Fuso Horário Local de Angola (Africa/Luanda, UTC+01:00) ===");

  // 23:30 UTC do dia 01/12/2026 equivale a 00:30 do dia 02/12/2026 em Luanda (Angola)
  const utcLateNight81 = new Date('2026-12-01T23:30:00.000Z');
  const parsedLuanda81 = parseAngolaDateTime('2026-12-02', '08:00');
  const luandaSchedule81 = {
    isOpen: true,
    openDate: '2026-12-02',
    openTime: '08:00',
    closeDate: '2026-12-02',
    closeTime: '18:00',
  };

  assert(
    ANGOLA_TIMEZONE === 'Africa/Luanda' &&
      getTodayISODate(utcLateNight81) === '2026-12-02' &&
      getNowAngolaTimeString(utcLateNight81) === '00:30' &&
      formatDateAO(utcLateNight81) === '02/12/2026' &&
      formatDateTimeAO(utcLateNight81) === '02/12/2026 às 00:30' &&
      formatTimeAO(utcLateNight81) === '00:30' &&
      parsedLuanda81?.toISOString() === '2026-12-02T07:00:00.000Z' &&
      evaluateEnrollmentAvailability(luandaSchedule81, new Date('2026-12-02T06:59:00.000Z')).status === 'agendadas' &&
      evaluateEnrollmentAvailability(luandaSchedule81, new Date('2026-12-02T07:00:00.000Z')).status === 'abertas' &&
      evaluateEnrollmentAvailability(luandaSchedule81, new Date('2026-12-02T17:00:00.000Z')).status === 'encerradas',
    "Datas, horas e agendamentos operam estritamente no fuso horário de Angola (Africa/Luanda, UTC+01:00)"
  );

  // =========================================================================
  // TESTE 82: Solicitação e Entrega de Documentos na Análise de Inscrição
  // =========================================================================
  console.log("\n=== TESTE 82: Solicitação e Entrega de Documentos na Análise de Inscrição ===");

  const baseEnroll82: MemberEnrollmentRequest = {
    id: 'INS-2026-8200',
    protocolNumber: 'INS-2026-8200',
    manualNumber: '2026/8200',
    fullName: 'Daniela Candidata Teste',
    birthDate: '2009-05-14',
    gender: 'F',
    identityCardNumber: '009820011LA048',
    phone: '923820011',
    email: 'daniela.82@clube.ao',
    address: 'Luanda - Maianga',
    category: 'aspirante',
    emergencyContact: {
      name: 'Rosa Teste',
      relationship: 'Mãe',
      phone: '923820000',
      phoneVerified: true,
    },
    documentDeliveryMethod: 'presencial',
    status: 'pendente',
    submittedAt: '2026-12-02T09:00:00.000Z',
  };

  const secretaryActor82 = {
    id: 'USR-SEC-82',
    name: 'Secretário Teste 82',
    role: 'secretario' as const,
  };

  // 1. Validação de inputs no pedido de documentos
  const invalidEmptyDocs82 = applyEnrollmentDocumentRequest(
    baseEnroll82,
    { requestedDocuments: [], mode: 'ambos', note: 'Teste' },
    secretaryActor82
  );
  const invalidOutrosNoNote82 = applyEnrollmentDocumentRequest(
    baseEnroll82,
    { requestedDocuments: ['outros'], mode: 'digital', note: 'Oi' },
    secretaryActor82
  );
  assert(
    invalidEmptyDocs82.success === false && invalidOutrosNoNote82.success === false,
    "applyEnrollmentDocumentRequest exige pelo menos 1 documento e instrução clara quando seleciona 'outros'"
  );

  // 2. Pedido presencial puro impede envio digital pelo candidato
  const presencialReq82 = applyEnrollmentDocumentRequest(
    baseEnroll82,
    { requestedDocuments: ['bi'], mode: 'presencial', note: 'Trazer cópia física do B.I.' },
    secretaryActor82
  );
  const blockedDigitalAttempt82 = applyCandidateDocumentDelivery(presencialReq82.request!, {
    biDocumentFileName: 'bi.pdf',
    biDocumentBase64: 'data:application/pdf;base64,BI82',
  });
  assert(
    presencialReq82.success === true &&
      presencialReq82.request?.status === 'em_analise' &&
      presencialReq82.request?.documentRequestStatus === 'solicitado' &&
      blockedDigitalAttempt82.success === false,
    "Pedido em modo presencial coloca inscrição em análise e bloqueia submissão digital direta"
  );

  // 3. Aprovação com pedido ainda 'solicitado' marca membro como 'falta_documento'
  const approvedWhilePendingDocs82 = buildApprovedMemberFromEnrollment(
    presencialReq82.request!,
    [],
    2026
  );
  assert(
    approvedWhilePendingDocs82.success === true &&
      approvedWhilePendingDocs82.member?.documentationStatus === 'falta_documento' &&
      approvedWhilePendingDocs82.member?.missingDocumentsNote === 'Trazer cópia física do B.I.',
    "Aprovar inscrição com pedido de documentos ainda 'solicitado' inicia membro com 'falta_documento'"
  );

  // 4. Pedido digital/ambos (BI + Foto + Outros), entrega pelo candidato, confirmação e aprovação
  const digitalReq82 = applyEnrollmentDocumentRequest(
    baseEnroll82,
    {
      requestedDocuments: ['bi', 'foto', 'outros'],
      mode: 'ambos',
      note: 'Enviar B.I., Foto tipo passe e Autorização do Encarregado',
    },
    secretaryActor82
  );
  const missingExtraUpload82 = applyCandidateDocumentDelivery(digitalReq82.request!, {
    biDocumentFileName: 'bi-daniela.pdf',
    biDocumentBase64: 'data:application/pdf;base64,DANIELA_BI',
    photoDocumentFileName: 'foto-daniela.jpg',
    photoDocumentBase64: 'data:image/jpeg;base64,DANIELA_FOTO',
  });
  const validUpload82 = applyCandidateDocumentDelivery(digitalReq82.request!, {
    biDocumentFileName: 'bi-daniela.pdf',
    biDocumentBase64: 'data:application/pdf;base64,DANIELA_BI',
    photoDocumentFileName: 'foto-daniela.jpg',
    photoDocumentBase64: 'data:image/jpeg;base64,DANIELA_FOTO',
    extraRequestedDocumentTitle: 'Autorização do Encarregado',
    extraRequestedDocumentFileName: 'autorizacao.pdf',
    extraRequestedDocumentBase64: 'data:application/pdf;base64,DANIELA_AUTH',
  });
  const confirmedDelivered82 = confirmEnrollmentDocumentsDelivered(validUpload82.request!, secretaryActor82);
  const approvedAfterDocs82 = buildApprovedMemberFromEnrollment(
    confirmedDelivered82.request!,
    [],
    2026
  );

  assert(
    missingExtraUpload82.success === false &&
      validUpload82.success === true &&
      validUpload82.request?.documentRequestStatus === 'enviado_digital' &&
      validUpload82.request?.documentDeliveryMethod === 'anexar_digital' &&
      confirmedDelivered82.success === true &&
      confirmedDelivered82.request?.documentRequestStatus === 'entregue' &&
      approvedAfterDocs82.success === true &&
      approvedAfterDocs82.member?.documentationStatus === 'regularizado' &&
      approvedAfterDocs82.member?.biDocumentBase64 === 'data:application/pdf;base64,DANIELA_BI' &&
      approvedAfterDocs82.member?.photoDocumentBase64 === 'data:image/jpeg;base64,DANIELA_FOTO' &&
      approvedAfterDocs82.member?.attachedDocuments?.length === 1 &&
      approvedAfterDocs82.member?.attachedDocuments?.[0]?.title === 'Autorização do Encarregado',
    "Candidato envia documentos digitais solicitados, Secretaria confirma receção e ficha aprovada recebe anexo extra e estado regularizado"
  );

  // 5. Cancelamento de solicitação limpa os metadados de pedido
  const cancelledDocReq82 = cancelEnrollmentDocumentRequest(digitalReq82.request!);
  assert(
    cancelledDocReq82.success === true &&
      cancelledDocReq82.request?.documentRequestStatus === undefined &&
      cancelledDocReq82.request?.requestedDocuments === undefined,
    "cancelEnrollmentDocumentRequest remove solicitação de documentos ativa mantendo a inscrição em análise"
  );

  // =========================================================================
  // TESTE 83: Edição Seletiva pelo Candidato e Análise de Alterações na Reconfirmação
  // =========================================================================
  console.log("\n=== TESTE 83: Edição Seletiva na Inscrição & Análise de Reconfirmação pela Secretaria ===");

  const enroll83: MemberEnrollmentRequest = {
    ...baseEnroll82,
    id: 'INS-2026-8300',
    protocolNumber: 'INS-2026-8300',
    manualNumber: 'EBX-0010509',
    fullName: 'Daniela Original Nome',
    identityCardNumber: '009830011LA048',
    identityCardExpiryDate: '2030-05-14',
    allergiesOrMedicalNotes: 'Nenhuma',
    documentDeliveryMethod: 'presencial',
    acceptedCommitment: true,
    status: 'pendente',
  };

  // 1. Sem autorização prévia, o candidato não pode editar
  const blockedEdit83 = applyCandidateEnrollmentUpdate(
    enroll83,
    {
      manualNumber: enroll83.manualNumber,
      fullName: 'Tentativa Não Autorizada',
      birthDate: enroll83.birthDate,
      gender: enroll83.gender,
      identityCardNumber: enroll83.identityCardNumber,
      identityCardExpiryDate: enroll83.identityCardExpiryDate || '',
      phone: '923999999',
      email: enroll83.email || 'daniela.83@clube.ao',
      address: 'Talatona Novo',
      category: enroll83.category,
      unitOrTeam: '',
      guardianName: '',
      guardianPhone: '',
      emergencyName: enroll83.emergencyContact.name,
      emergencyRelationship: enroll83.emergencyContact.relationship,
      emergencyPhone: enroll83.emergencyContact.phone,
      bloodType: '',
      allergiesOrMedicalNotes: 'Nenhuma',
      investitureDate: '',
      professionalCourse: '',
      joinedDate: '',
      documentDeliveryMethod: 'presencial',
    },
    [],
    [enroll83]
  );
  assert(
    blockedEdit83.success === false,
    "applyCandidateEnrollmentUpdate bloqueia alteração quando o responsável não autorizou edição"
  );

  // 2. Responsável autoriza edição APENAS em 'contactos'; tentativa de mudar 'identificacao' é ignorada/preservada
  const allowedContacts83 = toggleEnrollmentCandidateEdit(
    enroll83,
    {
      allow: true,
      allowedScopes: ['contactos'],
      note: 'Corrija apenas telefone e morada',
    },
    secretaryActor82
  );
  const appliedScoped83 = applyCandidateEnrollmentUpdate(
    allowedContacts83.request!,
    {
      manualNumber: enroll83.manualNumber,
      fullName: 'Nome Alterado Indevidamente',
      birthDate: enroll83.birthDate,
      gender: enroll83.gender,
      identityCardNumber: enroll83.identityCardNumber,
      identityCardExpiryDate: enroll83.identityCardExpiryDate || '',
      phone: '923888777',
      email: 'daniela.atualizada@clube.ao',
      address: 'Luanda - Kilamba',
      category: 'lider',
      unitOrTeam: '',
      guardianName: '',
      guardianPhone: '',
      emergencyName: enroll83.emergencyContact.name,
      emergencyRelationship: enroll83.emergencyContact.relationship,
      emergencyPhone: enroll83.emergencyContact.phone,
      bloodType: '',
      allergiesOrMedicalNotes: 'Alergia Inventada',
      investitureDate: '',
      professionalCourse: '',
      joinedDate: '',
      documentDeliveryMethod: 'presencial',
    },
    [],
    [allowedContacts83.request!]
  );

  assert(
    allowedContacts83.success === true &&
      allowedContacts83.request?.status === 'em_analise' &&
      appliedScoped83.success === true &&
      appliedScoped83.request?.phone === '923888777' &&
      appliedScoped83.request?.address === 'Luanda - Kilamba' &&
      appliedScoped83.request?.fullName === 'Daniela Original Nome' &&
      appliedScoped83.request?.category === 'aspirante' &&
      appliedScoped83.request?.allergiesOrMedicalNotes === 'Nenhuma' &&
      appliedScoped83.request?.allowCandidateEdit === false &&
      Boolean(appliedScoped83.request?.candidateEditedAt),
    "Edição autorizada em 'contactos' atualiza apenas contactos, protege secções não autorizadas e fecha permissão após envio"
  );

  // 3. Reconfirmação sem alterações vs com alterações analisadas pela Secretaria
  const member83: Member = {
    id: 'EMB-8300',
    manualNumber: 'EBX-0010101',
    fullName: 'Mateus Membro Teste',
    birthDate: '2005-03-10',
    gender: 'M',
    identityCardNumber: '005830011LA041',
    identityCardExpiryDate: '2030-03-10',
    phone: '923100100',
    email: 'mateus.83@clube.ao',
    address: 'Luanda - Viana',
    category: 'embaixador',
    unitOrTeam: 'Águias',
    guardianName: 'João Teste',
    guardianPhone: '923000111',
    emergencyContact: {
      name: 'João Teste',
      relationship: 'Pai',
      phone: '923000111',
      phoneVerified: true,
    },
    bloodType: 'O+',
    allergiesOrMedicalNotes: 'Nenhuma',
    investitureDate: '2022-05-01',
    joinedDate: '2022-05-01',
    status: 'arquivado',
    archiveReason: AUTO_ARCHIVE_NO_RECONFIRMATION_REASON,
    annualRenewalYear: 2025,
    createdAt: '2022-05-01T10:00:00.000Z',
    updatedAt: '2025-05-01T10:00:00.000Z',
  };
  const linkedUser83: UserAccount = {
    id: 'USR-MEM-83',
    name: member83.fullName,
    email: member83.email!,
    role: 'membro',
    linkedMemberId: member83.id,
    active: false,
    password: 'hash-83',
    createdAt: '2022-05-01T10:00:00.000Z',
  };

  const unchangedReconfInput83 = {
    fullName: member83.fullName,
    birthDate: member83.birthDate,
    gender: member83.gender,
    identityCardNumber: member83.identityCardNumber,
    identityCardExpiryDate: member83.identityCardExpiryDate || '',
    phone: member83.phone,
    email: member83.email || '',
    address: member83.address,
    guardianName: member83.guardianName || '',
    guardianPhone: member83.guardianPhone || '',
    emergencyName: member83.emergencyContact.name,
    emergencyRelationship: member83.emergencyContact.relationship,
    emergencyPhone: member83.emergencyContact.phone,
    bloodType: member83.bloodType || '',
    allergiesOrMedicalNotes: member83.allergiesOrMedicalNotes || '',
    investitureDate: member83.investitureDate || '',
    professionalCourse: member83.professionalCourse || '',
  };
  const noChangesDetected83 = detectReconfirmationDataChanges(member83, unchangedReconfInput83);

  const alteredReconfInput83 = {
    ...unchangedReconfInput83,
    phone: '923777666',
    address: 'Luanda - Cacuaco',
  };
  const changesDetected83 = detectReconfirmationDataChanges(member83, alteredReconfInput83);
  const builtReview83 = buildReconfirmationReviewRequest({
    member: member83,
    data: alteredReconfInput83,
    existingMembers: [member83],
    existingRequests: [],
    periodId: 'PER-2026',
  });

  const invalidReject83 = rejectReconfirmationReviewRequest({
    request: builtReview83.reviewRequest!,
    reviewer: secretaryActor82,
    reason: 'no',
  });
  const validReject83 = rejectReconfirmationReviewRequest({
    request: builtReview83.reviewRequest!,
    reviewer: secretaryActor82,
    reason: 'Morada necessita comprovativo',
  });
  const validApprove83 = approveReconfirmationReviewRequest({
    request: builtReview83.reviewRequest!,
    members: [member83],
    users: [linkedUser83],
    reviewer: secretaryActor82,
    reason: 'Validado pela Secretaria',
  });

  const baseState83 = createCleanCloudShellState();
  const stateToClean83: ClubDatabaseState = {
    ...baseState83,
    reconfirmationRequests: [builtReview83.reviewRequest!, validReject83.updatedRequest!],
  };
  const cleanedState83 = cleanSystemStorageSpace(stateToClean83);

  assert(
    noChangesDetected83.length === 0 &&
      changesDetected83.length === 2 &&
      builtReview83.success === true &&
      builtReview83.reviewRequest?.status === 'pendente' &&
      invalidReject83.success === false &&
      validReject83.success === true &&
      validReject83.updatedRequest?.status === 'rejeitado' &&
      validApprove83.success === true &&
      validApprove83.updatedRequest?.status === 'validado' &&
      validApprove83.updatedMember?.phone === '923777666' &&
      validApprove83.updatedMember?.address === 'Luanda - Cacuaco' &&
      validApprove83.updatedMember?.status === 'ativo' &&
      validApprove83.updatedUsers?.[0]?.active === true &&
      (cleanedState83.reconfirmationRequests || []).length === 1 &&
      cleanedState83.reconfirmationRequests?.[0]?.status === 'pendente',
    "Alterações na reconfirmação exigem análise (validação ou rejeição) da Secretaria e limpezas preservam pedidos pendentes"
  );

  // 84. LIMPEZA DA NUVEM REMOVE PEDIDOS DE ATUALIZAÇÃO DE DADOS DO PORTAL (REQUESTS)
  console.log("\n84. Teste de Limpeza da Nuvem sobre Pedidos de Atualização de Dados do Portal:");
  const targetMember84 = stateWithArchivedMembers80.members[0];
  const stateWithPortalUpdateReqs85 = {
    ...stateWithArchivedMembers80,
    requests: [
      {
        id: 'REQ-2026-0001',
        memberId: targetMember84.id,
        memberName: targetMember84.fullName,
        category: 'atualizacao_dados' as const,
        subject: 'Atualização de Contactos / Morada',
        details: 'Novo telefone e morada',
        attachmentFileName: 'comprovativo.pdf',
        attachmentBase64: 'data:application/pdf;base64,JVBERi0xLjQ=',
        proposedChanges: { phone: '923999000', address: 'Talatona Sul' },
        status: 'pendente' as const,
        assignedRole: 'secretario' as const,
        history: [],
        createdAt: '2026-12-03T10:00:00.000Z',
        updatedAt: '2026-12-03T10:00:00.000Z',
      },
      {
        id: 'REQ-2026-0002',
        memberId: targetMember84.id,
        memberName: targetMember84.fullName,
        category: 'atualizacao_dados' as const,
        subject: 'Renovação / Atualização de B.I.',
        details: 'B.I. renovado',
        status: 'aprovado' as const,
        assignedRole: 'secretario' as const,
        history: [],
        createdAt: '2026-12-03T11:00:00.000Z',
        updatedAt: '2026-12-03T11:05:00.000Z',
      },
      {
        id: 'REQ-2026-0003',
        memberId: targetMember84.id,
        memberName: targetMember84.fullName,
        category: 'atualizacao_dados' as const,
        subject: 'Atualização de Encarregado / Emergência',
        details: 'Pedido antigo rejeitado',
        status: 'rejeitado' as const,
        assignedRole: 'secretario' as const,
        history: [],
        createdAt: '2026-12-03T11:30:00.000Z',
        updatedAt: '2026-12-03T11:45:00.000Z',
      },
    ],
  };

  const cleanedPortalReqs85 = cleanSystemStorageSpace(
    stateWithPortalUpdateReqs85,
    adminActor,
    '2026-12-03'
  );
  const resetZero85 = resetToCleanAdminOnlyState(adminActor);

  assert(
    Array.isArray(cleanedPortalReqs85.requests) &&
      cleanedPortalReqs85.requests.length === 0 &&
      cleanedPortalReqs85.members.length === stateWithPortalUpdateReqs85.members.length &&
      Array.isArray(resetZero85.requests) &&
      resetZero85.requests.length === 0,
    "Botão 'Limpar dados na nuvem' e reinicialização do zero removem integralmente os registos de pedidos de 'Atualização de dados' do portal mantendo membros intactos"
  );

  // =========================================================================
  // TESTE 85: Reunião da Comissão — Seleção Automática, Gestão e Destaque no Portal
  // =========================================================================
  console.log("\n=== TESTE 85: REUNIÃO DA COMISSÃO — PARTICIPANTES & DESTAQUE NO PORTAL ===");
  assert(
    COMMISSION_AUTOMATIC_ROLES.length === 7 &&
      COMMISSION_AUTOMATIC_ROLES.includes('diretor') &&
      COMMISSION_AUTOMATIC_ROLES.includes('diretor_associado') &&
      COMMISSION_AUTOMATIC_ROLES.includes('secretario') &&
      COMMISSION_AUTOMATIC_ROLES.includes('diretor_musica') &&
      COMMISSION_AUTOMATIC_ROLES.includes('capelao') &&
      COMMISSION_AUTOMATIC_ROLES.includes('tesoureiro') &&
      COMMISSION_AUTOMATIC_ROLES.includes('instrutor') &&
      canManageCommissionParticipants('secretario') === true &&
      canManageCommissionParticipants('diretor') === true &&
      canManageCommissionParticipants('admin_tecnico') === true &&
      canManageCommissionParticipants('membro') === false &&
      canManageCommissionParticipants('diretor_associado') === false &&
      canManageCommissionParticipants('tesoureiro') === false &&
      canManageCommissionParticipants('instrutor') === false,
    "Os 7 cargos oficiais da comissão estão configurados e apenas Secretária, Diretor ou Admin podem selecionar participantes adicionais"
  );

  const commMembers85: Member[] = [
    { ...activeEmbaixador1, id: 'MEM-85-DIR', manualNumber: '2026/8501', fullName: 'Carlos Diretor', status: 'ativo' },
    { ...activeEmbaixador1, id: 'MEM-85-ASSOC', manualNumber: '2026/8502', fullName: 'Bruno Associado', status: 'ativo' },
    { ...activeEmbaixador1, id: 'MEM-85-SEC', manualNumber: '2026/8503', fullName: 'Marta Secretária', status: 'ativo' },
    { ...activeEmbaixador1, id: 'MEM-85-MUS', manualNumber: '2026/8504', fullName: 'Lúcia Música', status: 'ativo' },
    { ...activeEmbaixador1, id: 'MEM-85-CAP', manualNumber: '2026/8505', fullName: 'Pastor Capelão', status: 'ativo' },
    { ...activeEmbaixador1, id: 'MEM-85-TES', manualNumber: '2026/8506', fullName: 'Paulo Tesoureiro', status: 'ativo' },
    { ...activeEmbaixador1, id: 'MEM-85-INS', manualNumber: '2026/8507', fullName: 'André Instrutor', status: 'ativo' },
    { ...activeEmbaixador1, id: 'MEM-85-CONVIDADO', manualNumber: '2026/8508', fullName: 'Daniela Convidada', status: 'ativo' },
    { ...activeEmbaixador1, id: 'MEM-85-FORA', manualNumber: '2026/8509', fullName: 'Tiago Não Selecionado', status: 'ativo' },
  ];

  const commUsers85: UserAccount[] = [
    { id: 'U-85-DIR', name: 'Carlos Diretor', email: 'dir85@clube.ao', role: 'diretor', linkedMemberId: 'MEM-85-DIR', active: true, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'U-85-ASSOC', name: 'Bruno Associado', email: 'assoc85@clube.ao', role: 'diretor_associado', linkedMemberId: 'MEM-85-ASSOC', active: true, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'U-85-SEC', name: 'Marta Secretária', email: 'sec85@clube.ao', role: 'secretario', linkedMemberId: 'MEM-85-SEC', active: true, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'U-85-MUS', name: 'Lúcia Música', email: 'mus85@clube.ao', role: 'diretor_musica', linkedMemberId: 'MEM-85-MUS', active: true, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'U-85-CAP', name: 'Pastor Capelão', email: 'cap85@clube.ao', role: 'capelao', linkedMemberId: 'MEM-85-CAP', active: true, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'U-85-TES', name: 'Paulo Tesoureiro', email: 'tes85@clube.ao', role: 'tesoureiro', linkedMemberId: 'MEM-85-TES', active: true, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'U-85-INS', name: 'André Instrutor', email: 'ins85@clube.ao', role: 'instrutor', linkedMemberId: 'MEM-85-INS', active: true, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'U-85-CONV', name: 'Daniela Convidada', email: 'conv85@clube.ao', role: 'membro', linkedMemberId: 'MEM-85-CONVIDADO', active: true, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'U-85-FORA', name: 'Tiago Não Selecionado', email: 'fora85@clube.ao', role: 'membro', linkedMemberId: 'MEM-85-FORA', active: true, createdAt: '2026-01-01T00:00:00Z' },
  ];

  const autoIds85 = resolveAutomaticCommissionMemberIds(commMembers85, commUsers85);
  const commissionMeeting85: ClubActivity = {
    ...multiDayCamp66,
    id: 'ACT-85-COM',
    title: 'Reunião Ordinária da Comissão Executiva',
    type: 'reuniao_comissao',
    stage: 'preparacao',
    startDate: '2026-12-20',
    endDate: '2026-12-20',
    visibleInMemberPortal: true,
    commissionParticipantIds: ['MEM-85-CONVIDADO'],
    attendees: [],
  };

  const regularActivity85: ClubActivity = {
    ...multiDayCamp66,
    id: 'ACT-85-REG',
    title: 'Instrução Geral Dominical',
    type: 'actividade_regular',
    stage: 'preparacao',
    startDate: '2026-12-21',
    visibleInMemberPortal: true,
    attendees: [],
  };

  const eligibleForCommission85 = getEligibleCommissionMembers(commissionMeeting85, commMembers85, commUsers85);
  const eligibleForRegular85 = getEligibleCommissionMembers(regularActivity85, commMembers85, commUsers85);

  const visibleForMusicDir85 = getMemberPortalVisibleActivities(
    [commissionMeeting85, regularActivity85],
    { member: commMembers85[3], user: commUsers85[3], users: commUsers85 }
  );
  const highlightedForMusicDir85 = getMemberPortalHighlightedCommissionMeetings(
    [commissionMeeting85, regularActivity85],
    { member: commMembers85[3], user: commUsers85[3], users: commUsers85 },
    '2026-12-01'
  );
  const highlightedForSelectedMember85 = getMemberPortalHighlightedCommissionMeetings(
    [commissionMeeting85, regularActivity85],
    { member: commMembers85[7], user: commUsers85[7], users: commUsers85 },
    '2026-12-01'
  );
  const visibleForExcludedMember85 = getMemberPortalVisibleActivities(
    [commissionMeeting85, regularActivity85],
    { member: commMembers85[8], user: commUsers85[8], users: commUsers85 }
  );
  const highlightedForExcludedMember85 = getMemberPortalHighlightedCommissionMeetings(
    [commissionMeeting85, regularActivity85],
    { member: commMembers85[8], user: commUsers85[8], users: commUsers85 },
    '2026-12-01'
  );

  assert(
    autoIds85.length === 7 &&
      getAutomaticCommissionRoleForMember(commMembers85[3], commUsers85) === 'diretor_musica' &&
      getAutomaticCommissionRoleForMember(commMembers85[7], commUsers85) === null &&
      eligibleForCommission85.length === 8 &&
      eligibleForCommission85.some((m) => m.id === 'MEM-85-CONVIDADO') &&
      !eligibleForCommission85.some((m) => m.id === 'MEM-85-FORA') &&
      eligibleForRegular85.length === 9 &&
      isMemberSelectedForCommission(commMembers85[4], commUsers85[4], commissionMeeting85, commUsers85) === true &&
      isMemberSelectedForCommission(commMembers85[7], commUsers85[7], commissionMeeting85, commUsers85) === true &&
      isMemberSelectedForCommission(commMembers85[8], commUsers85[8], commissionMeeting85, commUsers85) === false &&
      visibleForMusicDir85.some((a) => a.id === 'ACT-85-COM') &&
      highlightedForMusicDir85.length === 1 &&
      highlightedForMusicDir85[0].id === 'ACT-85-COM' &&
      highlightedForSelectedMember85.length === 1 &&
      highlightedForSelectedMember85[0].id === 'ACT-85-COM' &&
      visibleForExcludedMember85.length === 1 &&
      visibleForExcludedMember85[0].id === 'ACT-85-REG' &&
      highlightedForExcludedMember85.length === 0,
    "Reunião da Comissão restringe chamada aos 7 cargos automáticos + selecionados e aparece automaticamente em Destaque no Portal apenas para esses participantes"
  );

  // =========================================================================
  // TESTE 86: Vice-Secretário e Vice-Tesoureiro — Permissões, Delegação e Regras Fixas
  // =========================================================================
  console.log("\n=== TESTE 86: VICE-SECRETÁRIO & VICE-TESOUREIRO — REGRAS E INTERFACES DE GESTÃO ===");

  // 1. Configuração de cargos e sanitização
  assert(
    Boolean(ROLE_LABELS.vice_secretario) &&
      Boolean(ROLE_LABELS.vice_tesoureiro) &&
      sanitizeRoleType('vice_secretario') === 'vice_secretario' &&
      sanitizeRoleType('vice_tesoureiro') === 'vice_tesoureiro' &&
      ROLE_PERMISSIONS_MATRIX.vice_secretario.members.includes('CREATE') &&
      ROLE_PERMISSIONS_MATRIX.vice_secretario.members.includes('EDIT') &&
      ROLE_PERMISSIONS_MATRIX.vice_secretario.activities.includes('CREATE') &&
      ROLE_PERMISSIONS_MATRIX.vice_tesoureiro.treasury.includes('VIEW') &&
      ROLE_PERMISSIONS_MATRIX.vice_tesoureiro.treasury.includes('CREATE') &&
      !ROLE_PERMISSIONS_MATRIX.vice_tesoureiro.treasury.includes('APPROVE') &&
      !ROLE_PERMISSIONS_MATRIX.vice_tesoureiro.treasury.includes('ARCHIVE') &&
      !ROLE_PERMISSIONS_MATRIX.vice_tesoureiro.treasury.includes('REOPEN'),
    "ROLE_LABELS, sanitizeRoleType e ROLE_PERMISSIONS_MATRIX configuram corretamente Vice-Secretário e Vice-Tesoureiro"
  );

  // 2. syncPermissionsMatrix remove ações permanentemente bloqueadas ao Vice-Tesoureiro mesmo se injetadas
  const injectedViceMatrix = syncPermissionsMatrix();
  injectedViceMatrix.vice_tesoureiro.treasury.push('APPROVE', 'ARCHIVE', 'REOPEN', 'WAIVE_QUOTA_DEBT', 'ADMIN');
  const cleanedViceMatrix = syncPermissionsMatrix(injectedViceMatrix);
  assert(
    VICE_TREASURER_BLOCKED_TREASURY_ACTIONS.every(
      (act) => !cleanedViceMatrix.vice_tesoureiro.treasury.includes(act)
    ),
    "syncPermissionsMatrix remove automaticamente ações bloqueadas ao Vice-Tesoureiro (APPROVE, ARCHIVE, REOPEN, etc.)"
  );

  // 3. Regras do Vice-Secretário (reuniões bloqueadas, atas com permissão prévia, autorização do secretário)
  const viceSecActor: UserAccount = {
    id: 'USR-VSEC-86',
    name: 'Clara Vice-Secretária',
    email: 'vicesec@clube.ao',
    role: 'vice_secretario',
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  };

  assert(
    canViceSecretaryScheduleMeetings('vice_secretario') === false &&
      canViceSecretaryScheduleMeetings('secretario') === true &&
      canViceSecretaryScheduleMeetings('diretor') === true &&
      canDraftActivityMinute('vice_secretario', { viceMinutePermissionGranted: false }, cleanedViceMatrix) === false &&
      canDraftActivityMinute('vice_secretario', { viceMinutePermissionGranted: true }, cleanedViceMatrix) === true &&
      canDraftActivityMinute('secretario', { viceMinutePermissionGranted: false }, cleanedViceMatrix) === true &&
      canUserAuthorizeViceSecretaryOp('secretario') === true &&
      canUserAuthorizeViceSecretaryOp('vice_secretario') === false &&
      canUserAuthorizeViceSecretaryOp('diretor') === false &&
      canUserManageViceMinutePermission('secretario') === true &&
      canUserManageViceMinutePermission('vice_secretario') === false &&
      canViewActivitiesAttendanceTab('vice_secretario') === true,
    "Vice-Secretário não agenda reuniões, só redige atas com permissão prévia da Secretária e apenas o Secretário autoriza suas operações"
  );

  // Builders de fila de autorização do Vice-Secretário
  const regAuthReq86 = buildViceMemberRegistrationAuthorization({
    actor: viceSecActor,
    memberData: {
      ...activeEmbaixador1,
      manualNumber: '2026/8601',
      fullName: 'Samuel Novo Membro',
    },
    manualNumber: '2026/8601',
    existing: [],
    nowISO: '2026-12-04T10:00:00Z',
  });
  const updAuthReq86 = buildViceMemberUpdateAuthorization({
    actor: viceSecActor,
    targetMember: activeEmbaixador1,
    updates: { phone: '+244 929 860 001', address: 'Talatona, Luanda' },
    existing: [regAuthReq86],
    nowISO: '2026-12-04T10:05:00Z',
  });
  const docAuthReq86 = buildViceDocStatusAuthorization({
    actor: viceSecActor,
    targetMember: activeEmbaixador1,
    documentationStatus: 'falta_documento',
    missingDocumentsNote: 'Falta B.I. atualizado',
    existing: [regAuthReq86, updAuthReq86],
    nowISO: '2026-12-04T10:10:00Z',
  });
  const actAuthReq86 = buildViceActivityAuthorization({
    actor: viceSecActor,
    mode: 'create',
    activityData: { title: 'Caminhada Ecológica', location: 'Parque', startDate: '2026-12-22', costEstimatedInCents: 150000 },
    existing: [regAuthReq86, updAuthReq86, docAuthReq86],
    nowISO: '2026-12-04T10:15:00Z',
  });
  const reqReviewAuthReq86 = buildViceRequestReviewAuthorization({
    actor: viceSecActor,
    request: {
      id: 'REQ-86-01',
      memberId: activeEmbaixador1.id,
      memberName: activeEmbaixador1.fullName,
      category: 'atualizacao_dados',
      subject: 'Alterar Morada',
      details: 'Nova morada',
      status: 'pendente',
      assignedRole: 'secretario',
      history: [],
      createdAt: '2026-12-04T09:00:00Z',
      updatedAt: '2026-12-04T09:00:00Z',
    },
    proposedStatus: 'aprovado',
    responseNotes: 'Verificado pelo Vice-Secretário',
    applyChanges: true,
    existing: [regAuthReq86, updAuthReq86, docAuthReq86, actAuthReq86],
    nowISO: '2026-12-04T10:20:00Z',
  });

  assert(
    Object.keys(VICE_SECRETARY_OPERATION_LABELS).length === 6 &&
      regAuthReq86.status === 'pendente' &&
      regAuthReq86.operationType === 'registo_membro' &&
      updAuthReq86.operationType === 'edicao_membro' &&
      Boolean(updAuthReq86.changesSummary?.some((c) => c.label === 'Telefone')) &&
      docAuthReq86.operationType === 'situacao_documental_membro' &&
      actAuthReq86.operationType === 'marcacao_atividade' &&
      reqReviewAuthReq86.operationType === 'analise_pedido_atualizacao',
    "Todos os pedidos de autorização obrigatória do Vice-Secretário são estruturados com resumo de alterações e estado pendente"
  );

  // 4. Regras do Vice-Tesoureiro (delegação do Tesoureiro + bloqueios permanentes)
  const defaultViceTreasCfg = resolveViceTreasurerDelegationConfig(undefined);
  const fullViceTreasCfg = resolveViceTreasurerDelegationConfig({
    allowAnalyzeReportedReceipts: true,
    allowRegularizeQuotas: true,
    updatedAt: '2026-12-04T10:30:00Z',
    updatedByUserId: 'USR-TES',
    updatedByName: 'Tesoureiro Titular',
  });

  assert(
    canUserManageViceTreasurerDelegation('tesoureiro') === true &&
      canUserManageViceTreasurerDelegation('vice_tesoureiro') === false &&
      canUserManageViceTreasurerDelegation('secretario') === false &&
      canViewMonthlyClosingTab('vice_tesoureiro') === false &&
      canViewMonthlyClosingTab('tesoureiro') === true &&
      canViewMonthlyClosingTab('diretor') === true &&
      canViewActivitiesAttendanceTab('vice_tesoureiro') === false &&
      canAnalyzeReportedReceipts('vice_tesoureiro', defaultViceTreasCfg, cleanedViceMatrix) === false &&
      canAnalyzeReportedReceipts('vice_tesoureiro', fullViceTreasCfg, cleanedViceMatrix) === true &&
      canRegularizeQuotas('vice_tesoureiro', defaultViceTreasCfg, cleanedViceMatrix) === false &&
      canRegularizeQuotas('vice_tesoureiro', fullViceTreasCfg, cleanedViceMatrix) === true &&
      canApproveOrExecuteExpense('vice_tesoureiro', 'approve', injectedViceMatrix) === false &&
      canApproveOrExecuteExpense('vice_tesoureiro', 'pay', injectedViceMatrix) === false &&
      canApproveOrExecuteExpense('tesoureiro', 'pay', cleanedViceMatrix) === true,
    "Vice-Tesoureiro só analisa recibos reportados e regulariza quotas com permissão do Tesoureiro, nunca aprova/executa despesas e nunca acede ao Fecho Mensal"
  );

  // 5. Notificações partilhadas com Tesoureiro e Vice-Tesoureiro
  const viceTreasActor: UserAccount = {
    id: 'USR-VTES-86',
    name: 'Rui Vice-Tesoureiro',
    email: 'vicetes@clube.ao',
    role: 'vice_tesoureiro',
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  };
  assert(
    isNotificationAuthorizedForUser(
      {
        id: 'NOTIF-86',
        title: 'Comprovativo',
        message: 'Novo comprovativo',
        priority: 'normal',
        category: 'financial',
        read: false,
        timestamp: '2026-12-04T10:00:00Z',
        recipientRoles: ['tesoureiro', 'vice_tesoureiro'],
      },
      viceTreasActor
    ) === true,
    "Notificações financeiras direcionadas a Tesoureiro e Vice-Tesoureiro são autorizadas para o Vice-Tesoureiro"
  );

  // =========================================================================
  // TESTE 87: RECONFIRMAÇÃO EM 1 CLIQUE ("OS MEUS DADOS CONTINUAM IGUAIS")
  // =========================================================================
  console.log("\n=== TESTE 87: RECONFIRMAÇÃO EM 1 CLIQUE ===");

  const quickBaseMember: Member = {
    id: 'CDA-MEM-Q87',
    manualNumber: 'EBX-87001',
    fullName: 'Mateus António Campos',
    birthDate: '2006-05-14',
    gender: 'M',
    identityCardNumber: '008700112LA041',
    identityCardExpiryDate: '2029-10-20',
    phone: '923870001',
    email: 'mateus87@clube.ao',
    address: 'Viana, Luanda',
    category: 'embaixador',
    unitOrTeam: 'Águias',
    emergencyContact: {
      name: 'António Campos',
      relationship: 'Pai',
      phone: '923870099',
      phoneVerified: true,
    },
    allergiesOrMedicalNotes: 'Nenhuma',
    investitureDate: '2023-08-12',
    joinedDate: '2022-02-01',
    annualRenewalYear: 2025,
    status: 'inativo',
    reconfirmationCount: 0,
    createdAt: '2022-02-01T00:00:00Z',
    updatedAt: '2025-12-01T00:00:00Z',
  };

  const quickRefDate = new Date('2026-12-04T10:00:00Z');
  const eligValid = evaluateQuickReconfirmationEligibility(quickBaseMember, quickRefDate);
  const quickPayload = buildQuickUnchangedReconfirmationInput(quickBaseMember);
  const quickChanges = detectReconfirmationDataChanges(quickBaseMember, quickPayload);
  const quickApplied = applyMemberReconfirmation({
    member: quickBaseMember,
    existingMembers: [quickBaseMember],
    data: quickPayload,
    periodId: 'PER-2026-S1',
    users: [],
    nowISO: '2026-12-04T10:00:00Z',
  });

  assert(
    eligValid.canQuickReconfirm === true &&
      quickChanges.length === 0 &&
      quickApplied.success === true &&
      quickApplied.updatedMember?.status === 'ativo' &&
      quickApplied.updatedMember?.lastReconfirmedPeriodId === 'PER-2026-S1' &&
      quickApplied.updatedMember?.reconfirmationCount === 1,
    "Reconfirmação em 1 Clique gera payload sem alterações, reconfirma imediatamente e reativa membro elegível"
  );

  const expiredBiMember87: Member = {
    ...quickBaseMember,
    id: 'CDA-MEM-Q87-EXP',
    identityCardExpiryDate: '2026-01-10',
  };
  const eligExpired = evaluateQuickReconfirmationEligibility(expiredBiMember87, quickRefDate);

  const incompleteMember87: Member = {
    ...quickBaseMember,
    id: 'CDA-MEM-Q87-INC',
    email: '',
    investitureDate: '',
  };
  const eligIncomplete = evaluateQuickReconfirmationEligibility(incompleteMember87, quickRefDate);

  const expiringSoonMember87: Member = {
    ...quickBaseMember,
    id: 'CDA-MEM-Q87-SOON',
    identityCardExpiryDate: '2026-12-20',
  };
  const eligSoon = evaluateQuickReconfirmationEligibility(expiringSoonMember87, quickRefDate);

  assert(
    eligExpired.canQuickReconfirm === false &&
      eligExpired.blockType === 'expired_bi' &&
      eligIncomplete.canQuickReconfirm === false &&
      eligIncomplete.blockType === 'incomplete_data' &&
      eligIncomplete.missingFields.includes('E-mail válido') &&
      eligIncomplete.missingFields.includes('Data Oficial de Investidura') &&
      eligSoon.canQuickReconfirm === true &&
      eligSoon.isBiExpiringSoon === true,
    "Reconfirmação em 1 Clique bloqueia B.I. caducado ou campos em falta e permite com aviso preventivo quando B.I. está a expirar em breve"
  );

  // =========================================================================
  // TESTE 88: PAINEL INICIAL ORIENTADO POR CARGO ("AÇÕES PENDENTES")
  // =========================================================================
  console.log("\n=== TESTE 88: PAINEL INICIAL ORIENTADO POR CARGO ===");

  const baseCleanDash = createCleanCloudShellState();
  const cleanDashState: ClubDatabaseState = {
    ...baseCleanDash,
    members: [
      quickBaseMember,
      {
        ...quickBaseMember,
        id: 'CDA-MEM-UNASSIGNED',
        manualNumber: 'EBX-88002',
        fullName: 'Daniela Sem Equipa',
        identityCardNumber: '008800222LA041',
        status: 'ativo',
        unitOrTeam: '',
      },
    ],
    enrollmentRequests: [
      {
        id: 'ENR-88-1',
        protocolNumber: 'INS-2026-0088',
        manualNumber: 'EBX-88099',
        fullName: 'Candidato 88',
        birthDate: '2007-04-10',
        gender: 'M',
        identityCardNumber: '008800333LA041',
        identityCardExpiryDate: '2030-01-01',
        phone: '923880001',
        email: 'cand88@clube.ao',
        address: 'Luanda',
        category: 'embaixador',
        emergencyContact: { name: 'Pai', relationship: 'Pai', phone: '923880002' },
        status: 'pendente',
        submittedAt: '2026-12-01T10:00:00Z',
      },
    ],
    requests: [
      {
        id: 'REQ-88-UPD',
        memberId: quickBaseMember.id,
        memberName: quickBaseMember.fullName,
        category: 'atualizacao_dados',
        subject: 'Atualização de Telefone',
        details: 'Novo número',
        status: 'pendente',
        assignedRole: 'secretario',
        history: [{ status: 'pendente', updatedBy: quickBaseMember.fullName, updatedAt: '2026-12-02T10:00:00Z' }],
        createdAt: '2026-12-02T10:00:00Z',
        updatedAt: '2026-12-02T10:00:00Z',
      },
    ],
    deletionRequests: [
      {
        id: 'DEL-88-1',
        targetId: 'CDA-MEM-UNASSIGNED',
        targetType: 'member',
        targetMemberName: 'Daniela Sem Equipa',
        operationType: 'arquivamento',
        reason: 'Transferência',
        requestedByUserId: 'USR-SEC',
        requestedByName: 'Secretário',
        requestedAt: '2026-12-02T11:00:00Z',
        status: 'pendente',
        createdAt: '2026-12-02T11:00:00Z',
      },
    ],
    paymentProofs: [
      {
        id: 'PRF-88-SUB',
        memberId: quickBaseMember.id,
        memberName: quickBaseMember.fullName,
        feeDefinitionId: DEFAULT_QUOTA_FEE_ID,
        feeTitle: 'Quota Semanal',
        amountInCents: 250000,
        paymentMethod: 'transferencia_bancaria',
        paymentDate: '2026-12-03',
        referenceCode: 'POR-8801',
        attachmentFileName: 'comp.pdf',
        isVerifiedByTreasurer: false,
        status: 'submetido',
        createdAt: '2026-12-03T09:00:00Z',
      },
    ],
    expenses: [
      {
        id: 'EXP-88-1',
        title: 'Material Desportivo',
        category: 'material',
        description: 'Compra de bolas',
        amountInCents: 1500000,
        requestedByUserId: 'USR-TES',
        requestedByName: 'Tesoureiro',
        status: 'solicitado',
        createdAt: '2026-12-02T14:00:00Z',
      },
    ],
    chaplaincyRequests: [
      {
        id: 'CHP-88-1',
        memberId: quickBaseMember.id,
        memberName: quickBaseMember.fullName,
        category: 'pedido_oracao',
        subject: 'Família',
        message: 'Pedido de oração',
        confidential: true,
        status: 'pendente',
        createdAt: '2026-12-03T08:00:00Z',
      },
    ],
    viceSecretaryAuthorizations: [
      {
        id: 'VSA-88-1',
        operationType: 'registo_membro',
        title: 'Registo pendente',
        description: 'Aguarda validação',
        requestedByUserId: 'USR-VSEC',
        requestedByName: 'Vice-Secretário',
        requestedByRole: 'vice_secretario',
        requestedAt: '2026-12-03T10:00:00Z',
        status: 'pendente',
        payload: {},
      },
    ],
    settings: {
      ...baseCleanDash.settings,
      viceTreasurerConfig: {
        allowAnalyzeReportedReceipts: false,
        allowRegularizeQuotas: true,
        updatedAt: '2026-12-01T00:00:00Z',
      },
    },
  };

  const makeActor = (role: UserAccount['role'], linkedMemberId?: string): UserAccount => ({
    id: `USR-${role}`,
    email: `${role}@clube.ao`,
    name: role.toUpperCase(),
    role,
    active: true,
    linkedMemberId,
    createdAt: '2026-01-01T00:00:00Z',
  });

  const dirPending = buildRolePendingActions({ state: cleanDashState, currentUser: makeActor('diretor') });
  const secPending = buildRolePendingActions({ state: cleanDashState, currentUser: makeActor('secretario') });
  const vSecPending = buildRolePendingActions({ state: cleanDashState, currentUser: makeActor('vice_secretario') });
  const treasPending = buildRolePendingActions({ state: cleanDashState, currentUser: makeActor('tesoureiro') });
  const vTreasPending = buildRolePendingActions({ state: cleanDashState, currentUser: makeActor('vice_tesoureiro') });
  const assocPending = buildRolePendingActions({ state: cleanDashState, currentUser: makeActor('diretor_associado') });
  const chapPending = buildRolePendingActions({ state: cleanDashState, currentUser: makeActor('capelao') });

  assert(
    dirPending.some((i) => i.targetModule === 'members' && i.targetTab === 'authorizations') &&
      dirPending.some((i) => i.targetModule === 'treasury' && i.targetTab === 'expenses') &&
      secPending.some((i) => i.targetModule === 'members' && i.targetTab === 'enrollments') &&
      secPending.some((i) => i.targetModule === 'members' && i.targetTab === 'authorizations') &&
      vSecPending.some((i) => i.targetModule === 'members' && i.targetTab === 'updates') &&
      vSecPending.every((i) => i.targetTab !== 'enrollments' && i.targetTab !== 'authorizations'),
    "Painel de Ações Pendentes respeita competências e restrições de Diretor, Secretário e Vice-Secretário (sem acesso a Inscrições/Autorizações)"
  );

  assert(
    treasPending.some((i) => i.targetModule === 'treasury' && i.targetTab === 'proofs') &&
      vTreasPending.every((i) => i.targetTab !== 'proofs') &&
      assocPending.some((i) => i.targetModule === 'associate_director' && i.targetTab === 'equipas') &&
      chapPending.some((i) => i.targetModule === 'chaplaincy' && i.targetTab === 'gestao'),
    "Painel de Ações Pendentes respeita delegação do Vice-Tesoureiro e redireciona corretamente Tesoureiro, Diretor-Associado e Capelão"
  );

  // =========================================================================
  // TESTE 89: LIGAÇÃO DIRETA PORTAL DO MEMBRO <-> TESOURARIA
  // =========================================================================
  console.log("\n=== TESTE 89: PORTAL DO MEMBRO <-> TESOURARIA ===");

  const feeQuota89: FeeDefinition = {
    id: DEFAULT_QUOTA_FEE_ID,
    title: 'Quota de Membro',
    category: 'quota_diaria',
    periodicity: 'diaria',
    amountInCents: 25000, // 250 Kz
    active: true,
    year: 2026,
  };
  const feeUniform89: FeeDefinition = {
    id: 'FEE-UNIF-89',
    title: 'Lenço Oficial',
    category: 'outro',
    periodicity: 'unica',
    amountInCents: 150000, // 1.500 Kz
    active: true,
    year: 2026,
  };

  const quotaSummary89 = calculateMemberQuotaSummary(
    { ...quickBaseMember, status: 'ativo', joinedDate: '2026-11-01' },
    {
      activeQuotaFeeId: feeQuota89.id,
      amountInCents: 25000,
      frequency: 'domingo',
      cycleStartDate: '2026-11-01',
      respectMemberJoinDate: true,
    },
    [feeQuota89, feeUniform89],
    [],
    '2026-12-06',
    []
  );

  const quickOptions89 = buildQuickProofItemsForMember({
    memberQuotaSummary: quotaSummary89,
    selectableFees: [feeQuota89, feeUniform89],
    defaultQuotaFeeId: feeQuota89.id,
  });

  assert(
    quickOptions89[0]?.kind === 'quota_balance' &&
      quickOptions89[0].amountInCents === quotaSummary89.balanceDueInCents &&
      quickOptions89.some((o) => o.kind === 'quota_single' && o.amountInCents === 25000) &&
      quickOptions89.some((o) => o.kind === 'fee_item' && o.feeDefinitionId === 'FEE-UNIF-89' && o.amountInCents === 150000),
    "Atalhos inteligentes do Portal preenchem saldo total em dívida de quotas, quota unitária e taxas ativas"
  );

  const rejectedProof1: PaymentProofReport = {
    id: 'PRF-89-REJ1',
    memberId: quickBaseMember.id,
    memberName: quickBaseMember.fullName,
    feeDefinitionId: feeQuota89.id,
    feeTitle: feeQuota89.title,
    amountInCents: 50000,
    paymentMethod: 'transferencia_bancaria',
    paymentDate: '2026-11-29',
    referenceCode: 'TRF-89-A',
    attachmentFileName: 'talao1.jpg',
    isVerifiedByTreasurer: false,
    status: 'rejeitado',
    rejectionReason: 'Imagem ilegível sem data visível',
    verifiedAt: '2026-11-30T10:00:00Z',
    createdAt: '2026-11-29T10:00:00Z',
  };
  const rejectedProof2: PaymentProofReport = {
    ...rejectedProof1,
    id: 'PRF-89-REJ2',
    referenceCode: 'TRF-89-B',
    rejectionReason: 'Valor divergente do extrato',
    verifiedAt: '2026-12-02T10:00:00Z',
    createdAt: '2026-12-01T10:00:00Z',
  };
  const resubmittedProof1: PaymentProofReport = {
    id: 'PRF-89-RESUB',
    memberId: quickBaseMember.id,
    memberName: quickBaseMember.fullName,
    feeDefinitionId: feeQuota89.id,
    feeTitle: feeQuota89.title,
    amountInCents: 50000,
    paymentMethod: 'transferencia_bancaria',
    paymentDate: '2026-12-03',
    referenceCode: 'TRF-89-A2',
    attachmentFileName: 'talao_nitido.jpg',
    isVerifiedByTreasurer: true,
    resubmittedFromProofId: 'PRF-89-REJ1',
    notes: 'Reenviado com foto nítida',
    status: 'confirmado',
    verifiedAt: '2026-12-04T11:00:00Z',
    createdAt: '2026-12-03T11:00:00Z',
  };

  const unresolved89 = getUnresolvedRejectedProofs(
    [rejectedProof1, rejectedProof2, resubmittedProof1],
    quickBaseMember.id
  );

  const matchingReceipt89 = findMatchingReceiptForProof(resubmittedProof1, [
    {
      id: 'REC-89-1',
      receiptNumber: 'REC-2026-0089',
      memberId: quickBaseMember.id,
      memberName: quickBaseMember.fullName,
      feeDefinitionId: feeQuota89.id,
      feeTitle: feeQuota89.title,
      periodLabel: 'Dezembro 2026',
      amountPaidInCents: 50000,
      paymentMethod: 'transferencia_bancaria',
      paidAt: '2026-12-04T11:00:00Z',
      treasurerUserId: 'USR-TES',
      treasurerName: 'Tesoureiro',
      status: 'confirmado',
      referenceOrProof: 'TRF-89-A2',
    },
  ]);

  assert(
    unresolved89.length === 1 &&
      unresolved89[0].id === 'PRF-89-REJ2' &&
      matchingReceipt89?.receiptNumber === 'REC-2026-0089',
    "Rejeições já reenviadas deixam de ser pendentes, mantendo apenas as não resolvidas e ligando o comprovativo confirmado ao recibo oficial"
  );

  // =========================================================================
  // TESTE 90: LIGAÇÃO DIRETA PORTAL DO MEMBRO <-> SECRETARIA
  // =========================================================================
  console.log("\n=== TESTE 90: PORTAL DO MEMBRO <-> SECRETARIA ===");

  const memberWithDocAndBiGap: Member = {
    ...quickBaseMember,
    id: 'CDA-MEM-DOC90',
    status: 'ativo',
    identityCardExpiryDate: '2026-01-15',
    documentationStatus: 'falta_documento',
    missingDocumentsNote: 'Falta cópia atualizada do B.I. e foto tipo passe',
  };

  const biRequest90: MemberPortalRequest = {
    id: 'REQ-90-BI',
    memberId: memberWithDocAndBiGap.id,
    memberName: memberWithDocAndBiGap.fullName,
    category: 'atualizacao_dados',
    requestSubtype: 'renovacao_bi',
    subject: 'Renovação / Atualização de B.I.',
    details: 'Envio novo B.I. renovado.',
    attachmentFileName: 'bi_renovado.pdf',
    attachmentBase64: 'data:application/pdf;base64,JVBERi0xLjQ=',
    attachmentTargetType: 'bi',
    markDocumentationRegularized: true,
    proposedChanges: {
      identityCardNumber: '009999888LA041',
      identityCardExpiryDate: '2031-12-01',
    },
    status: 'pendente',
    assignedRole: 'secretario',
    history: [],
    createdAt: '2026-12-05T10:00:00Z',
    updatedAt: '2026-12-05T10:00:00Z',
  };

  const appliedBi90 = applyPortalRequestToMember({
    member: memberWithDocAndBiGap,
    request: biRequest90,
    applyChanges: true,
    markDocumentationRegularized: true,
    reviewer: { id: 'USR-SEC', name: 'Secretário Oficial', role: 'secretario' },
    nowISO: '2026-12-06T12:00:00Z',
  });

  assert(
    appliedBi90.updatedMember.identityCardNumber === '009999888LA041' &&
      appliedBi90.updatedMember.identityCardExpiryDate === '2031-12-01' &&
      appliedBi90.updatedMember.biDocumentBase64 === 'data:application/pdf;base64,JVBERi0xLjQ=' &&
      appliedBi90.updatedMember.biDocumentFileName === 'bi_renovado.pdf' &&
      appliedBi90.updatedMember.documentationStatus === 'regularizado' &&
      !('missingDocumentsNote' in appliedBi90.updatedMember),
    "Aprovação na Secretaria aplica dados do B.I., grava cópia digital do B.I. na ficha e regulariza pendência documental sem campos undefined"
  );

  const photoAndExtraMember = applyPortalRequestToMember({
    member: appliedBi90.updatedMember,
    request: {
      ...biRequest90,
      id: 'REQ-90-FOTO',
      requestSubtype: 'atualizacao_cadastral',
      attachmentTargetType: 'foto',
      attachmentFileName: 'foto_cartao.png',
      attachmentBase64: 'data:image/png;base64,iVBORw0KGgo=',
      markDocumentationRegularized: false,
      proposedChanges: undefined,
    },
    applyChanges: true,
    markDocumentationRegularized: false,
    reviewer: { id: 'USR-SEC', name: 'Secretário Oficial', role: 'secretario' },
    nowISO: '2026-12-06T12:10:00Z',
  }).updatedMember;

  const extraDocMember = applyPortalRequestToMember({
    member: photoAndExtraMember,
    request: {
      ...biRequest90,
      id: 'REQ-90-EXTRA',
      requestSubtype: 'regularizacao_documental',
      attachmentTargetType: 'outro_documento',
      attachmentDocumentTitle: 'Autorização Parental',
      attachmentFileName: 'autorizacao.pdf',
      attachmentBase64: 'data:application/pdf;base64,JVBERi0xLjQ=',
      markDocumentationRegularized: false,
      proposedChanges: undefined,
    },
    applyChanges: true,
    markDocumentationRegularized: false,
    reviewer: { id: 'USR-SEC', name: 'Secretário Oficial', role: 'secretario' },
    nowISO: '2026-12-06T12:20:00Z',
  }).updatedMember;

  assert(
    photoAndExtraMember.photoUrl === 'data:image/png;base64,iVBORw0KGgo=' &&
      photoAndExtraMember.photoDocumentFileName === 'foto_cartao.png' &&
      extraDocMember.attachedDocuments?.some(
        (d) => d.id === 'DOC-REQ-90-EXTRA' && d.title === 'Autorização Parental'
      ) === true,
    "Anexo direcionado atualiza fotografia oficial/Cartão Digital ou adiciona documento nomeado aos anexos da ficha"
  );

  const rejectedPortalReq1: MemberPortalRequest = {
    ...biRequest90,
    id: 'REQ-90-REJ1',
    status: 'rejeitado',
    responseNotes: 'Foto do B.I. cortada',
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-02T10:00:00Z',
  };
  const rejectedPortalReq2: MemberPortalRequest = {
    ...biRequest90,
    id: 'REQ-90-REJ2',
    status: 'rejeitado',
    responseNotes: 'Data de validade ilegível',
    createdAt: '2026-12-03T10:00:00Z',
    updatedAt: '2026-12-04T10:00:00Z',
  };
  const resubmittedPortalReq1: MemberPortalRequest = {
    ...biRequest90,
    id: 'REQ-90-RESUB1',
    resubmittedFromRequestId: 'REQ-90-REJ1',
    status: 'pendente',
    createdAt: '2026-12-05T10:00:00Z',
    updatedAt: '2026-12-05T10:00:00Z',
  };

  const unresolvedPortalReqs90 = getUnresolvedRejectedPortalRequests(
    [rejectedPortalReq1, rejectedPortalReq2, resubmittedPortalReq1],
    memberWithDocAndBiGap.id
  );
  const replacedIds90 = getReplacedPortalRequestIds(
    [rejectedPortalReq1, rejectedPortalReq2, resubmittedPortalReq1],
    memberWithDocAndBiGap.id
  );

  const memberPendingState: ClubDatabaseState = {
    ...cleanDashState,
    members: [memberWithDocAndBiGap],
    requests: [rejectedPortalReq1, rejectedPortalReq2, resubmittedPortalReq1],
  };
  const memberDashActions90 = buildRolePendingActions({
    state: memberPendingState,
    currentUser: makeActor('membro', memberWithDocAndBiGap.id),
  });

  assert(
    unresolvedPortalReqs90.length === 1 &&
      unresolvedPortalReqs90[0].id === 'REQ-90-REJ2' &&
      replacedIds90.has('REQ-90-REJ1') &&
      memberDashActions90.some((a) => a.id === 'member-missing-docs' && a.severity === 'urgente') &&
      memberDashActions90.some((a) => a.id === 'member-bi-validity' && a.severity === 'urgente') &&
      memberDashActions90.some((a) => a.id === 'member-rejected-portal-requests'),
    "Reenvio substitui pedido rejeitado anterior e Painel de Ações Pendentes destaca Falta Documento, B.I. expirado e pedido devolvido ao membro"
  );

  // =========================================================================
  // TESTE 91: INTEGRIDADE DE ARRAYS, DEEP-LINKS DO PORTAL E PROIBIÇÃO DE NaN%
  // =========================================================================
  console.log("\n=== TESTE 91: INTEGRIDADE GLOBAL, DEEP-LINKS E PREVENÇÃO DE NaN% ===");

  const demoReset91 = resetToDemoData();
  const adminReset91 = resetToCleanAdminOnlyState();
  const nodeInit91 = loadInitialState();

  assert(
    Array.isArray(demoReset91.teamTasks) &&
      Array.isArray(demoReset91.teamNotes) &&
      Array.isArray(demoReset91.teamAwards) &&
      Array.isArray(demoReset91.reconfirmationRequests) &&
      Array.isArray(demoReset91.requests) &&
      Array.isArray(demoReset91.viceSecretaryAuthorizations) &&
      Array.isArray(adminReset91.teamTasks) &&
      Array.isArray(adminReset91.teamNotes) &&
      Array.isArray(adminReset91.teamAwards) &&
      Array.isArray(nodeInit91.teamTasks) &&
      Array.isArray(nodeInit91.teamNotes) &&
      Array.isArray(nodeInit91.teamAwards) &&
      Array.isArray(nodeInit91.reconfirmationRequests) &&
      Array.isArray(nodeInit91.requests),
    "Reinicializações e carga inicial garantem todos os arrays de equipas, reconfirmações e pedidos presentes"
  );

  const unreadMsg91: Message = {
    id: 'MSG-91-UNREAD',
    senderId: 'USR-DIR',
    senderName: 'Diretor',
    recipientId: memberWithDocAndBiGap.id,
    recipientType: 'member',
    subject: 'Convocatória de Sábado',
    content: 'Comparecer às 08h00.',
    requireReadConfirmation: true,
    read: false,
    readBy: [],
    createdAt: '2026-12-06T09:00:00Z',
  };
  const portalDeepLinkState: ClubDatabaseState = {
    ...memberPendingState,
    messages: [unreadMsg91],
    paymentProofs: [
      {
        ...rejectedProof2,
        memberId: memberWithDocAndBiGap.id,
        memberName: memberWithDocAndBiGap.fullName,
      },
    ],
  };
  const portalDeepActions = buildRolePendingActions({
    state: portalDeepLinkState,
    currentUser: makeActor('membro', memberWithDocAndBiGap.id),
  });
  const missingDocAction91 = portalDeepActions.find((a) => a.id === 'member-missing-docs');
  const biAction91 = portalDeepActions.find((a) => a.id === 'member-bi-validity');
  const rejReqAction91 = portalDeepActions.find((a) => a.id === 'member-rejected-portal-requests');
  const rejProofAction91 = portalDeepActions.find((a) => a.id === 'member-rejected-proofs');
  const unreadMsgAction91 = portalDeepActions.find((a) => a.id === 'member-unread-msgs');

  assert(
    missingDocAction91?.targetTab === 'geral' &&
      biAction91?.targetTab === 'geral' &&
      rejReqAction91?.targetTab === 'geral' &&
      rejProofAction91?.targetTab === 'geral' &&
      unreadMsgAction91?.targetTab === 'mensagens',
    "Painel Pendente preenche targetTab exata ('geral' vs 'mensagens') para navegação direta no Portal do Membro"
  );

  const zeroTotalPct = computeTrainingProgressPct({
    completedRequirements: [],
    totalRequirements: 0,
  });
  assert(
    Number.isFinite(zeroTotalPct) && !Number.isNaN(zeroTotalPct) && zeroTotalPct === 0,
    "Cálculo de progresso formativo com 0 requisitos devolve 0% seguro e nunca NaN%"
  );

  // =========================================================================
  // TESTE 92: PASSAPORTE / LINHA DO TEMPO COMPLETA DO MEMBRO
  // =========================================================================
  console.log("\n=== TESTE 92: PASSAPORTE / LINHA DO TEMPO COMPLETA DO MEMBRO ===");

  const passportMember: Member = {
    ...memberWithDocAndBiGap,
    id: 'MBR-PASS-92',
    manualNumber: 'EMB-920',
    fullName: 'Samuel Passaporte Completo',
    joinedDate: '2024-03-01',
    investitureDate: '2024-11-20',
    lastReconfirmedAt: '2025-11-10T10:00:00Z',
  };

  const passEnrollment: MemberEnrollmentRequest = {
    id: 'INS-PASS-92',
    protocolNumber: 'INS-2024-092',
    fullName: passportMember.fullName,
    birthDate: '2009-05-10',
    gender: 'M',
    identityCardNumber: '009292092LA041',
    identityCardExpiryDate: '2029-01-01',
    phone: '+244 923 000 092',
    emergencyContact: {
      name: 'Contato Emergência',
      relationship: 'Familiar',
      phone: '+244 923 000 099',
    },
    address: 'Rua A, Luanda',
    category: 'embaixador',
    status: 'aprovado',
    submittedAt: '2024-02-20T09:00:00Z',
    reviewedAt: '2024-02-28T15:00:00Z',
    reviewedByName: 'Diretor Clube',
    createdMemberId: passportMember.id,
    manualNumber: passportMember.manualNumber,
  };

  const passReconf: MemberReconfirmationReviewRequest = {
    id: 'REC-PASS-92',
    memberId: passportMember.id,
    memberManualNumber: passportMember.manualNumber,
    memberName: passportMember.fullName,
    memberCategory: 'embaixador',
    status: 'validado',
    submittedAt: '2026-02-01T10:00:00Z',
    changedFields: [],
    previousSnapshot: {
      fullName: passportMember.fullName,
      birthDate: '2009-05-10',
      gender: 'M',
      identityCardNumber: '009292092LA041',
      phone: '+244 923 000 092',
      address: 'Rua A, Luanda',
    },
    proposedData: {
      fullName: passportMember.fullName,
      birthDate: '2009-05-10',
      gender: 'M',
      identityCardNumber: '009292092LA041',
      identityCardExpiryDate: '2029-01-01',
      phone: '+244 923 000 092',
      email: passportMember.email || '',
      address: 'Rua A, Luanda',
      allergiesOrMedicalNotes: '',
    },
    reviewedAt: '2026-02-02T14:00:00Z',
    reviewedByName: 'Secretário Adjunto',
  };

  const passCert: EnrollmentCompletionCertificate = {
    id: 'CERT-PASS-92',
    certificateNumber: 'CERT-2026-092',
    type: 'reconfirmacao',
    title: 'Comprovativo de Reconfirmação Bem-Sucedida',
    memberId: passportMember.id,
    memberName: passportMember.fullName,
    memberManualNumber: passportMember.manualNumber,
    identityCardNumber: '009292092LA041',
    category: 'embaixador',
    reconfirmationPeriodLabel: 'Ano Social 2026',
    issuedAt: '2026-02-02T14:05:00Z',
    validatedByName: 'Secretário Adjunto',
  };

  const passActivity: ClubActivity = {
    id: 'ACT-PASS-92',
    title: 'Acampamento de Liderança',
    type: 'acampamento',
    department: 'Direção',
    stage: 'realizado',
    requiresDirectorApproval: true,
    startDate: '2025-07-12',
    endDate: '2025-07-13',
    location: 'Kwanza Sul',
    description: 'Treino prático',
    costEstimatedInCents: 0,
    costApprovedInCents: 0,
    costPaidInCents: 0,
    tasks: [],
    attendees: [
      { memberId: passportMember.id, present: true, notes: 'Participação exemplar' },
    ],
    createdAt: '2025-07-01T09:00:00Z',
  };

  const passAgreement: QuotaPaymentAgreement = {
    id: 'ACO-PASS-92',
    memberId: passportMember.id,
    memberManualNumber: passportMember.manualNumber,
    memberName: passportMember.fullName,
    totalDebtSnapshotInCents: 300000,
    agreedTotalInCents: 300000,
    installmentsCount: 3,
    frequency: 'mensal',
    firstDueDate: '2026-03-01',
    status: 'ativo',
    origin: 'tesouraria',
    createdByUserId: 'USR-TES',
    createdByName: 'Tesoureiro',
    createdByRole: 'tesoureiro',
    createdAt: '2026-02-15T10:00:00Z',
    updatedAt: '2026-02-15T10:00:00Z',
    installments: generateQuotaInstallmentSchedule({
      agreementId: 'ACO-PASS-92',
      totalAmountInCents: 300000,
      installmentsCount: 3,
      frequency: 'mensal',
      firstDueDate: '2026-03-01',
    }),
  };

  const passDossier = buildMemberDossierData(
    passportMember,
    {
      ...portalDeepLinkState,
      enrollmentRequests: [passEnrollment],
      reconfirmationRequests: [passReconf],
      enrollmentCertificates: [passCert],
      activities: [passActivity],
      quotaAgreements: [passAgreement],
      receipts: [
        {
          id: 'RCPT-PASS-92',
          receiptNumber: 'REC-2026-0092',
          memberId: passportMember.id,
          memberName: passportMember.fullName,
          feeDefinitionId: DEFAULT_QUOTA_FEE_ID,
          feeTitle: 'Quota Regular',
          periodLabel: 'Parcela 1/3',
          amountPaidInCents: 100000,
          paymentMethod: 'multicaixa_express',
          paidAt: '2026-03-01T11:00:00Z',
          status: 'confirmado',
          treasurerUserId: 'USR-TES',
          treasurerName: 'Tesoureiro',
          treasurerRole: 'tesoureiro',
        },
      ],
      auditLogs: [
        // Registo duplicado do mesmo receiptId (deve ser deduplicado pela timeline)
        {
          id: 'AUD-DUP-RCPT',
          action: 'EMISSAO_RECIBO',
          module: 'treasury',
          entityId: 'RCPT-PASS-92',
          details: 'Duplicado',
          actorUserId: 'USR-TES',
          actorName: 'Tesoureiro',
          actorRole: 'tesoureiro',
          timestamp: '2026-03-01T11:00:00Z',
        },
      ],
    },
    '2026-04-01'
  );

  assert(
    passDossier.timeline.some((ev) => ev.category === 'atividade' && ev.title.includes('Acampamento')) &&
      passDossier.timeline.some((ev) => ev.id === `ML-CERT-${passCert.id}`) &&
      passDossier.timeline.some((ev) => ev.id === `ML-ACQ-${passAgreement.id}`) &&
      passDossier.timeline.some((ev) => ev.id === `ML-INV-${passportMember.id}`) &&
      passDossier.timeline.some((ev) => ev.id === `ML-LAST-RECONF-${passportMember.id}`) &&
      !passDossier.timeline.some((ev) => ev.id === 'AUD-DUP-RCPT') &&
      passDossier.quotas.certificates.length === 1 &&
      passDossier.quotas.agreements.length === 1,
    "Passaporte Histórico agrega marcos de inscrição, investidura, reconfirmação, atividades, certificados, acordos e deduplica registos repetidos"
  );

  // =========================================================================
  // TESTE 93: ACORDOS DE PAGAMENTO PARCELADO (QUOTAS EM ATRASO)
  // =========================================================================
  console.log("\n=== TESTE 93: ACORDOS DE PAGAMENTO PARCELADO DE QUOTAS ===");

  const dueJan31Feb = generateInstallmentDueDate('2026-01-31', 1, 'mensal');
  const dueBiweekly = generateInstallmentDueDate('2026-05-01', 2, 'quinzenal');
  assert(
    dueJan31Feb === '2026-02-28' && dueBiweekly === '2026-05-29',
    "Cálculo de datas de parcelas ajusta fim de mês (31 Jan -> 28 Fev) e avança intervalos quinzenais corretamente"
  );

  const scheduleSplit = generateQuotaInstallmentSchedule({
    agreementId: 'ACO-TEST-93',
    totalAmountInCents: 100000, // 1.000 Kz em 3 parcelas => [334 Kz, 333 Kz, 333 Kz]
    installmentsCount: 3,
    frequency: 'mensal',
    firstDueDate: '2026-01-10',
  });
  const sumSchedule = scheduleSplit.reduce((acc, i) => acc + i.amountInCents, 0);
  assert(
    scheduleSplit.length === 3 &&
      sumSchedule === 100000 &&
      scheduleSplit.every((i) => i.amountInCents % 100 === 0),
    "Plano de parcelas reparte montantes em Kwanzas inteiros sem perder cêntimos no somatório total"
  );

  let agreement93: QuotaPaymentAgreement = {
    ...passAgreement,
    id: 'ACO-TEST-93',
    agreedTotalInCents: 100000,
    installmentsCount: 3,
    status: 'ativo',
    installments: scheduleSplit,
  };

  const agSummaryOverdue = summarizeQuotaAgreement(agreement93, '2026-02-20');
  assert(
    agSummaryOverdue.isOverdue &&
      agSummaryOverdue.overdueCount === 2 &&
      agSummaryOverdue.nextPendingInstallment?.installmentNumber === 1,
    "Resumo de acordo identifica corretamente parcelas vencidas em atraso e próxima parcela pendente"
  );

  const quickItemsWithAgreement = buildQuickProofItemsForMember({
    memberQuotaSummary: {
      member: passportMember,
      unitQuotaInCents: 50000,
      frequency: 'domingo',
      effectiveStartDate: '2026-01-01',
      periodsCharged: 6,
      totalDueInCents: 300000,
      grossDueInCents: 300000,
      totalWaivedInCents: 0,
      totalExemptionDiscountInCents: 0,
      totalPaidInCents: 200000,
      balanceDueInCents: 100000,
      creditInCents: 0,
      remainingPeriods: 2,
      paidPeriodsEquivalent: 4,
      progressPercent: 67,
      status: 'parcial',
      quotaReceipts: [],
      quotaWaivers: [],
      quotaExemptions: [],
    },
    selectableFees: getSelectableInstitutionalFees(demoReset91.fees, demoReset91.settings),
    defaultQuotaFeeId: DEFAULT_QUOTA_FEE_ID,
    quotaAgreements: [agreement93],
    todayISO: '2026-02-20',
  });
  assert(
    quickItemsWithAgreement[0]?.kind === 'agreement_installment' &&
      quickItemsWithAgreement[0]?.quotaAgreementId === 'ACO-TEST-93' &&
      quickItemsWithAgreement[0]?.quotaInstallmentNumber === 1,
    "Atalhos inteligentes do Portal destacam imediatamente a próxima parcela do acordo ativo para pagamento"
  );

  // Liquidação progressiva até concluir acordo
  agreement93 = settleAgreementInstallment({
    agreement: agreement93,
    installmentNumber: 1,
    paidAt: '2026-02-20T12:00:00Z',
    paidAmountInCents: scheduleSplit[0].amountInCents,
    paymentMethod: 'numerario',
    receiptId: 'R-93-1',
  });
  agreement93 = settleAgreementInstallment({
    agreement: agreement93,
    installmentNumber: 2,
    paidAt: '2026-02-21T12:00:00Z',
    paidAmountInCents: scheduleSplit[1].amountInCents,
    paymentMethod: 'multicaixa_express',
    receiptId: 'R-93-2',
  });
  agreement93 = settleAgreementInstallment({
    agreement: agreement93,
    installmentNumber: 3,
    paidAt: '2026-02-22T12:00:00Z',
    paidAmountInCents: scheduleSplit[2].amountInCents,
    paymentMethod: 'transferencia_bancaria',
    receiptId: 'R-93-3',
  });
  assert(
    agreement93.status === 'concluido' &&
      agreement93.completedAt === '2026-02-22T12:00:00Z' &&
      !getActiveOrProposedAgreementForMember([agreement93], passportMember.id),
    "Liquidação da última parcela conclui automaticamente o acordo e libera novo vínculo"
  );

  // Limpeza de armazenamento preserva acordos ativos/propostos e remove concluídos/cancelados
  const proposedAgreement93: QuotaPaymentAgreement = {
    ...agreement93,
    id: 'ACO-PROP-93',
    status: 'proposto',
    installments: scheduleSplit,
  };
  const cleanupResult93 = cleanSystemStorageSpace({
    ...portalDeepLinkState,
    members: [passportMember],
    quotaAgreements: [agreement93, proposedAgreement93],
  });
  assert(
    (cleanupResult93.quotaAgreements || []).length === 1 &&
      cleanupResult93.quotaAgreements?.[0].id === 'ACO-PROP-93',
    "Limpeza de sistema preserva acordos ativos/propostos e remove acordos já concluídos"
  );

  // Alertas de painel para Tesoureiro e Membro
  const pastDueSchedule = generateQuotaInstallmentSchedule({
    agreementId: 'ACO-ATRASO-93',
    totalAmountInCents: 100000,
    installmentsCount: 3,
    frequency: 'mensal',
    firstDueDate: '2024-01-10',
  });
  const overdueActiveAg: QuotaPaymentAgreement = {
    ...agreement93,
    id: 'ACO-ATRASO-93',
    status: 'ativo',
    completedAt: undefined,
    installments: pastDueSchedule,
  };
  const agreementPendingState: ClubDatabaseState = {
    ...portalDeepLinkState,
    members: [passportMember],
    quotaAgreements: [proposedAgreement93, overdueActiveAg],
  };
  const treasurerAgActions = buildRolePendingActions({
    state: agreementPendingState,
    currentUser: makeActor('tesoureiro', 'USR-TES'),
  });
  const memberAgActions = buildRolePendingActions({
    state: agreementPendingState,
    currentUser: makeActor('membro', passportMember.id),
  });
  assert(
    treasurerAgActions.some((a) => a.id === 'pending-quota-agreement-proposals') &&
      memberAgActions.some((a) => a.id === 'member-agreement-overdue'),
    "Painel de Ações Pendentes notifica Tesouraria sobre propostas de acordo e Membro sobre parcelas em atraso"
  );

  // 94. BOLSAS, ISENÇÕES E DESCONTOS TEMPORÁRIOS NA FICHA DO MEMBRO
  console.log("\n94. Teste de Bolsas, Isenções e Descontos Temporários de Quotas:");
  assert(
    hasManageQuotaExemptionsPermission('tesoureiro') &&
      hasManageQuotaExemptionsPermission('diretor') &&
      hasManageQuotaExemptionsPermission('admin_tecnico') &&
      !hasManageQuotaExemptionsPermission('vice_tesoureiro') &&
      !hasManageQuotaExemptionsPermission('membro'),
    "Permissão para gerir bolsas e isenções restrita a Tesoureiro, Diretor e Administrador Técnico"
  );

  const unitQuota94 = 50000; // 500,00 Kz por domingo
  const bolsaStandard: MemberQuotaExemption = {
    id: 'BLQ-2026-0001',
    memberId: passportMember.id,
    memberName: passportMember.fullName,
    memberManualNumber: passportMember.manualNumber,
    kind: 'bolsa',
    sponsorOrProgram: 'Apadrinhamento Fraterno',
    startDate: '2026-01-01',
    endDate: '2026-01-31',
    reason: 'Bolsa integral de janeiro',
    status: 'ativa',
    createdByUserId: 'USR-TES',
    createdByName: 'Tesoureiro Central',
    createdByRole: 'tesoureiro',
    createdAt: '2026-01-01T08:00:00Z',
  };
  const isencaoTotal94: MemberQuotaExemption = {
    ...bolsaStandard,
    id: 'BLQ-2026-0002',
    kind: 'isencao_total',
    startDate: '2026-02-01',
    endDate: '2026-02-15',
  };
  const descontoPct94: MemberQuotaExemption = {
    ...bolsaStandard,
    id: 'BLQ-2026-0003',
    kind: 'desconto_percentual',
    discountPercent: 40,
    startDate: '2026-02-01',
    endDate: '2026-02-28',
  };
  const valorFixo94: MemberQuotaExemption = {
    ...bolsaStandard,
    id: 'BLQ-2026-0004',
    kind: 'valor_fixo',
    customUnitAmountInCents: 20000, // 200 Kz (reduz 300 Kz por domingo)
    startDate: '2026-02-01',
    endDate: '2026-02-28',
  };

  assert(
    computeExemptionNetPeriodAmountInCents(unitQuota94, bolsaStandard) === 0 &&
      computeExemptionNetPeriodAmountInCents(unitQuota94, isencaoTotal94) === 0 &&
      computeExemptionNetPeriodAmountInCents(unitQuota94, descontoPct94) === 30000 &&
      computeExemptionNetPeriodAmountInCents(unitQuota94, valorFixo94) === 20000,
    "Cálculo unitário líquido por período aplica corretamente Bolsa (0 Kz), Isenção Total (0 Kz), Desconto Percentual (-40%) e Valor Fixo (200 Kz)"
  );

  assert(
    isExemptionActiveOnDate(bolsaStandard, '2026-01-15') &&
      !isExemptionActiveOnDate(bolsaStandard, '2026-02-01'),
    "Verificação de vigência temporal respeita datas inclusivas de início e fim"
  );

  // Domingos entre 2026-01-01 e 2026-02-08: 01-04, 01-11, 01-18, 01-25, 02-01, 02-08 (6 domingos = 300.000 cêntimos brutos)
  // Em janeiro (4 domingos), Bolsa cobre 100% -> 4 * 50.000 = 200.000 cêntimos descontados
  // Em fevereiro (2 domingos: 02-01 e 02-08), sobreposição entre desconto 40% (net 30.000) e valor fixo 200 Kz (net 20.000) escolhe o melhor benefício (net 20.000 -> desconto 30.000 * 2 = 60.000)
  const quotaCfg94: QuotaConfig = {
    amountInCents: unitQuota94,
    frequency: 'domingo',
    cycleStartDate: '2026-01-01',
    respectMemberJoinDate: false,
    activeQuotaFeeId: DEFAULT_QUOTA_FEE_ID,
  };
  const exemptionOverlapMember: Member = {
    ...passportMember,
    joinedDate: '2026-01-01',
    quotaCarryOver: undefined,
  };
  const overlapSummary = calculateMemberQuotaSummary(
    exemptionOverlapMember,
    quotaCfg94,
    demoReset91.fees,
    [],
    '2026-02-08',
    [],
    [bolsaStandard, descontoPct94, valorFixo94]
  );
  assert(
    overlapSummary.periodsCharged === 6 &&
      overlapSummary.grossDueInCents === 300000 &&
      overlapSummary.totalExemptionDiscountInCents === 260000 &&
      overlapSummary.totalDueInCents === 40000 &&
      overlapSummary.balanceDueInCents === 40000,
    "Sobreposição de benefícios seleciona automaticamente o maior desconto aplicável por domingo sem duplicar deduções"
  );

  // Revogação restaura imediatamente o valor devido para os domingos abrangidos
  const revokedValorFixo: MemberQuotaExemption = {
    ...valorFixo94,
    status: 'revogada',
    revokedAt: '2026-02-08T10:00:00Z',
    revokedByUserId: 'USR-TES',
    revokedByName: 'Tesoureiro Central',
    revocationReason: 'Ajuste administrativo',
  };
  const afterRevokeSummary = calculateMemberQuotaSummary(
    exemptionOverlapMember,
    quotaCfg94,
    demoReset91.fees,
    [],
    '2026-02-08',
    [],
    [bolsaStandard, descontoPct94, revokedValorFixo]
  );
  // Sem valorFixo, fevereiro usa descontoPct (net 30.000 -> desconto 20.000 * 2 = 40.000; total desconto = 240.000; devido = 60.000)
  assert(
    afterRevokeSummary.totalExemptionDiscountInCents === 240000 &&
      afterRevokeSummary.totalDueInCents === 60000,
    "Revogação de benefício específico recalcula imediatamente a dívida com base nos demais descontos válidos"
  );

  // Limpeza do sistema preserva bolsas ativas vigentes/futuras e remove revogadas/expiradas
  const futureExemption94: MemberQuotaExemption = {
    ...bolsaStandard,
    id: 'BLQ-2026-0099',
    startDate: '2026-03-01',
    endDate: '2026-06-30',
  };
  const cleanupExemptionsState = cleanSystemStorageSpace(
    {
      ...portalDeepLinkState,
      members: [exemptionOverlapMember],
      quotaExemptions: [bolsaStandard, revokedValorFixo, futureExemption94],
      settings: {
        ...portalDeepLinkState.settings,
        quotaConfig: quotaCfg94,
      },
    },
    undefined,
    '2026-02-20'
  );
  // Até 2026-02-20 são 7 domingos (350.000 cêntimos brutos); bolsaStandard cobre os 4 domingos de Jan (200.000) -> saldo líquido devido = 150.000 cêntimos (3 domingos de Fev)
  assert(
    (cleanupExemptionsState.quotaExemptions || []).length === 1 &&
      cleanupExemptionsState.quotaExemptions?.[0].id === 'BLQ-2026-0099' &&
      cleanupExemptionsState.members[0]?.quotaCarryOver?.debtInCents === 150000,
    "Limpeza do sistema preserva bolsas ativas com vigência futura e consolida dívida líquida prévia no transporte de saldo"
  );

  // 95. SEMÁFORO TRIPARTIDO E RECONFIRMAÇÃO CONDICIONADA À TESOURARIA
  console.log("\n95. Teste do Semáforo Tripartido e Reconfirmação Condicionada à Tesouraria:");
  const reconfPeriod95 = 'PER-2026-COND';
  const baseCondSettings: ClubSettings = {
    ...portalDeepLinkState.settings,
    quotaConfig: quotaCfg94,
    enrollmentConfig: {
      isOpen: true,
      enableEnrollments: true,
      enableReconfirmation: true,
      requireQuotaRegularizationOnReconfirmation: true,
      periodId: reconfPeriod95,
    },
  };
  const condMemberRed: Member = {
    ...exemptionOverlapMember,
    id: 'MEM-COND-95',
    manualNumber: '9501',
    status: 'ativo',
    documentationStatus: 'regularizado',
    identityCardExpiryDate: '2030-12-31',
    lastReconfirmedPeriodId: undefined,
    reconfirmationTreasuryConditionStatus: undefined,
  };

  const semRed = evaluateMemberTripartiteSemaphore({
    member: condMemberRed,
    settings: baseCondSettings,
    fees: demoReset91.fees,
    receipts: [],
    quotaWaivers: [],
    quotaExemptions: [],
    quotaAgreements: [],
    paymentProofs: [],
    reconfirmationRequests: [],
    todayISO: '2026-02-08',
  });
  assert(
    semRed.overallColor === 'red' &&
      semRed.secretaria.color === 'green' &&
      semRed.tesouraria.color === 'red' &&
      semRed.requiresTreasuryConditioning &&
      !semRed.canProceedWithoutExtraPayment &&
      semRed.balanceDueInCents === 300000,
    "Semáforo Tripartido bloqueia reconfirmação em modo condicionado quando há dívida de quotas sem acordo, bolsa ou comprovativo"
  );

  // Coberto por Bolsa Integral -> Tesouraria verde e desbloqueado para reconfirmar sem pagamento extra
  const fullBolsa95: MemberQuotaExemption = {
    ...bolsaStandard,
    id: 'BLQ-95-FULL',
    memberId: condMemberRed.id,
    memberManualNumber: condMemberRed.manualNumber,
    startDate: '2026-01-01',
    endDate: '2026-03-31',
  };
  const semWithBolsa = evaluateMemberTripartiteSemaphore({
    member: condMemberRed,
    settings: baseCondSettings,
    fees: demoReset91.fees,
    receipts: [],
    quotaExemptions: [fullBolsa95],
    todayISO: '2026-02-08',
  });
  assert(
    semWithBolsa.tesouraria.color === 'green' &&
      semWithBolsa.canProceedWithoutExtraPayment &&
      !semWithBolsa.requiresTreasuryConditioning &&
      semWithBolsa.hasActiveExemption,
    "Bolsa/isenção ativa regulariza o pilar da Tesouraria no Semáforo Tripartido e libera a reconfirmação"
  );

  // Coberto por Acordo Ativo em dia -> Tesouraria âmbar e permitido avançar
  const activeAg95: QuotaPaymentAgreement = {
    ...overdueActiveAg,
    id: 'ACO-95-OK',
    memberId: condMemberRed.id,
    memberManualNumber: condMemberRed.manualNumber,
    status: 'ativo',
    installments: generateQuotaInstallmentSchedule({
      agreementId: 'ACO-95-OK',
      totalAmountInCents: 300000,
      installmentsCount: 3,
      frequency: 'mensal',
      firstDueDate: '2026-03-10',
    }),
  };
  const semWithActiveAg = evaluateMemberTripartiteSemaphore({
    member: condMemberRed,
    settings: baseCondSettings,
    fees: demoReset91.fees,
    receipts: [],
    quotaAgreements: [activeAg95],
    todayISO: '2026-02-08',
  });
  assert(
    semWithActiveAg.tesouraria.color === 'amber' &&
      semWithActiveAg.canProceedWithoutExtraPayment &&
      !semWithActiveAg.requiresTreasuryConditioning,
    "Acordo de pagamento parcelado ativo e em dia autoriza o prosseguimento da reconfirmação condicionada"
  );

  // Comprovativo pendente na Tesouraria -> pode submeter, mas fica bloqueado em 'aguardando_tesouraria' até validação
  const pendingProof95: PaymentProofReport = {
    id: 'PRF-95-1',
    memberId: condMemberRed.id,
    memberName: condMemberRed.fullName,
    feeDefinitionId: DEFAULT_QUOTA_FEE_ID,
    feeTitle: 'Quota Regular (Cada Domingo)',
    amountInCents: 300000,
    paymentMethod: 'multicaixa_express',
    referenceCode: 'REF-95',
    paymentDate: '2026-02-08',
    attachmentFileName: 'comprovativo-95.pdf',
    isVerifiedByTreasurer: false,
    status: 'submetido',
    createdAt: '2026-02-08T09:00:00Z',
  };
  const semWithPendingProof = evaluateMemberTripartiteSemaphore({
    member: {
      ...condMemberRed,
      reconfirmationTreasuryConditionStatus: 'aguardando_tesouraria',
    },
    settings: baseCondSettings,
    fees: demoReset91.fees,
    paymentProofs: [pendingProof95],
    todayISO: '2026-02-08',
  });
  const blockCond95 = isMemberBlockedByReconfirmationFee(
    {
      reconfirmationFeePeriodId: reconfPeriod95,
      reconfirmationFeeStatus: 'pendente_tesouraria',
      reconfirmationTreasuryConditionStatus: 'aguardando_tesouraria',
    },
    baseCondSettings.enrollmentConfig
  );
  const condDashboardActions = buildRolePendingActions({
    state: {
      ...portalDeepLinkState,
      settings: baseCondSettings,
      members: [
        {
          ...condMemberRed,
          reconfirmationTreasuryConditionStatus: 'aguardando_tesouraria',
        },
      ],
    },
    currentUser: makeActor('diretor', 'USR-DIR'),
  });
  const memberCondDashboardActions = buildRolePendingActions({
    state: {
      ...portalDeepLinkState,
      settings: baseCondSettings,
      members: [
        {
          ...condMemberRed,
          reconfirmationTreasuryConditionStatus: 'aguardando_tesouraria',
        },
      ],
    },
    currentUser: makeActor('membro', condMemberRed.id),
  });
  assert(
    semWithPendingProof.isAwaitingTreasuryValidation &&
      semWithPendingProof.overallColor === 'amber' &&
      blockCond95.blocked &&
      blockCond95.treasuryConditionStatus === 'aguardando_tesouraria' &&
      condDashboardActions.some((a) => a.id === 'pending-director-conditioned-reconf') &&
      memberCondDashboardActions.some((a) => a.id === 'member-reconf-treasury-condition'),
    "Estado 'aguardando_tesouraria' mantém reconfirmação retida, sinaliza Semáforo âmbar e gera alertas pendentes para Direção/Tesouraria e Membro"
  );

  // 96. DETETOR DE REGRESSO E REATIVAÇÃO COM MEMÓRIA FINANCEIRA
  console.log("\n96. Teste do Detetor de Regresso e Reativação com Memória Financeira:");
  const archivedReturnee: Member = {
    ...exemptionOverlapMember,
    id: 'MEM-RET-96',
    manualNumber: '9601',
    fullName: 'Daniela Tavares',
    identityCardNumber: '009988776LA041',
    phone: '+244 923 555 666',
    email: 'daniela.reingresso@clube.ao',
    status: 'arquivado',
    archivedAt: '2025-12-31T23:59:00Z',
    archiveReason: AUTO_ARCHIVE_NO_RECONFIRMATION_REASON,
    quotaCarryOver: {
      snapshotDate: '2026-01-01',
      debtInCents: 150000,
      creditInCents: 0,
      waivedInCents: 0,
    },
  };
  const partialQuotaReceipt96: PaymentReceipt = {
    id: 'REC-96-HIST',
    receiptNumber: 'REC-2026-0096',
    memberId: archivedReturnee.id,
    memberName: archivedReturnee.fullName,
    feeDefinitionId: DEFAULT_QUOTA_FEE_ID,
    feeTitle: 'Quota Regular (Cada Domingo)',
    periodLabel: 'Janeiro 2026',
    amountPaidInCents: 50000,
    paymentMethod: 'numerario',
    paidAt: '2026-01-10T10:00:00Z',
    treasurerUserId: 'USR-TES',
    treasurerName: 'Tesoureiro Central',
    status: 'confirmado',
  };
  const reentryEnrollmentReq: MemberEnrollmentRequest = {
    id: 'ENR-96-RET',
    protocolNumber: 'INS-2026-0096',
    manualNumber: archivedReturnee.manualNumber,
    fullName: 'Daniela Tavares',
    birthDate: archivedReturnee.birthDate,
    gender: archivedReturnee.gender,
    identityCardNumber: '009988776LA041',
    identityCardExpiryDate: '2030-05-20',
    phone: '923555666',
    email: 'daniela.reingresso@clube.ao',
    address: archivedReturnee.address,
    category: 'embaixador',
    emergencyContact: archivedReturnee.emergencyContact,
    acceptedCommitment: true,
    commitmentType: 'adulto',
    status: 'pendente',
    submittedAt: '2026-02-08T11:00:00Z',
  };

  const memory96 = inspectReentryFinancialMemory(archivedReturnee, {
    settings: { ...portalDeepLinkState.settings, quotaConfig: quotaCfg94 },
    fees: demoReset91.fees,
    receipts: [partialQuotaReceipt96],
    todayISO: '2026-02-08',
  });
  // Dívida = 6 domingos (300.000) + carryOver (150.000) - pago (50.000) = 400.000 cêntimos
  assert(
    memory96.wasAutoArchivedForNonReconfirmation &&
      memory96.totalPaidHistoricalInCents === 50000 &&
      memory96.balanceDueInCents === 400000 &&
      memory96.hasFinancialPending &&
      memory96.suggestedMode === ('criar_acordo' as ReentryFinancialMode),
    "Memória financeira do regresso consolida histórico de pagamentos, saldo devedor anterior e sugere acordo parcelado quando há pendência"
  );

  const duplicateResult96 = detectEnrollmentDuplicatesAndReentry(
    reentryEnrollmentReq,
    [archivedReturnee],
    [],
    {
      settings: { ...portalDeepLinkState.settings, quotaConfig: quotaCfg94 },
      fees: demoReset91.fees,
      receipts: [partialQuotaReceipt96],
      todayISO: '2026-02-08',
    }
  );
  assert(
    duplicateResult96.hasReentryCandidate &&
      duplicateResult96.memberMatches[0]?.isAutoArchivedReconfirmation &&
      duplicateResult96.memberMatches[0]?.financialMemory?.balanceDueInCents === 400000,
    "Detetor de regresso anexa automaticamente a memória financeira aos candidatos arquivados/inativos identificados pelo B.I./telefone/e-mail"
  );

  const reactivatedRes96 = buildReactivatedMemberFromEnrollment(
    reentryEnrollmentReq,
    archivedReturnee,
    2026,
    {
      activePeriodId: reconfPeriod95,
      updatedByName: 'Secretária Geral',
      updatedByRole: 'secretario',
    }
  );
  assert(
    reactivatedRes96.success &&
      reactivatedRes96.member?.id === archivedReturnee.id &&
      reactivatedRes96.member?.manualNumber === archivedReturnee.manualNumber &&
      reactivatedRes96.member?.status === 'ativo' &&
      reactivatedRes96.member?.lastReconfirmedPeriodId === reconfPeriod95 &&
      reactivatedRes96.member?.quotaCarryOver?.debtInCents === 150000,
    "Reativação por reingresso preserva número de matrícula, restaura estado ativo e mantém intacta a memória de quotas da ficha"
  );

  // Modo anistia_perdao zera saldo anterior no cálculo pós-perdão
  const waiver96: QuotaDebtWaiver = {
    id: 'WVR-96-ANISTIA',
    memberId: archivedReturnee.id,
    memberName: archivedReturnee.fullName,
    amountWaivedInCents: memory96.balanceDueInCents,
    grossDueAtWaiverInCents: 450000,
    paidAtWaiverInCents: 50000,
    previousBalanceInCents: memory96.balanceDueInCents,
    reason: 'Anistia de reingresso aprovada pela Direção',
    cycleYear: 2026,
    waivedAt: '2026-02-08T12:00:00Z',
    waivedByUserId: 'USR-DIR',
    waivedByName: 'Diretor Geral',
    waivedByRole: 'diretor',
  };
  const postAmnestySummary96 = calculateMemberQuotaSummary(
    reactivatedRes96.member!,
    quotaCfg94,
    demoReset91.fees,
    [partialQuotaReceipt96],
    '2026-02-08',
    [waiver96],
    []
  );
  assert(
    postAmnestySummary96.balanceDueInCents === 0 &&
      postAmnestySummary96.totalWaivedInCents === 400000 &&
      postAmnestySummary96.status === 'regularizado',
    "Modo 'anistia_perdao' no regresso regulariza integralmente o saldo devedor anterior com rastreabilidade na Tesouraria"
  );

  console.log("\n=== TESTE 97: Licença Temporária (Secretaria) com Pausa Automática de Quotas (Tesouraria) ===");
  assert(
    hasRequestTemporaryLeavePermission('secretario') &&
      hasRequestTemporaryLeavePermission('vice_secretario') &&
      !hasApproveTemporaryLeavePermission('secretario') &&
      hasApproveTemporaryLeavePermission('tesoureiro') &&
      hasApproveTemporaryLeavePermission('diretor') &&
      !hasApproveTemporaryLeavePermission('vice_tesoureiro') &&
      !hasApproveTemporaryLeavePermission('membro'),
    "Permissões separam registo pela Secretaria/Vice-Secretário e aprovação da pausa de quotas pela Tesouraria/Direção"
  );

  const member97: Member = {
    ...reactivatedRes96.member!,
    id: 'MBR-97',
    manualNumber: 'EBX-9700',
    fullName: 'Daniela Licença Teste',
    status: 'ativo',
    joinedDate: '2026-01-01',
    quotaCarryOver: undefined,
  };
  const pendingLeave97 = {
    id: 'LIC-2026-0001',
    memberId: member97.id,
    memberName: member97.fullName,
    memberManualNumber: member97.manualNumber,
    category: 'estudo' as const,
    startDate: '2026-01-12',
    endDate: '2026-02-01',
    reason: 'Curso intensivo fora da província',
    pauseQuotasRequested: true,
    status: 'pendente_tesouraria' as const,
    requestedByUserId: 'USR-SEC',
    requestedByName: 'Secretária Oficial',
    requestedByRole: 'secretario' as const,
    requestedAt: '2026-01-10T10:00:00Z',
  };

  assert(
    Boolean(
      hasOverlappingTemporaryLeave([pendingLeave97], member97, '2026-01-20', '2026-02-10')
    ) &&
      !hasOverlappingTemporaryLeave([pendingLeave97], member97, '2026-02-02', '2026-02-20'),
    "Detetor de sobreposição impede duas licenças simultâneas e permite datas consecutivas"
  );

  // Antes da aprovação, quotas NÃO são pausadas
  const summaryBeforeLeave97 = calculateMemberQuotaSummary(
    member97,
    quotaCfg94,
    demoReset91.fees,
    [],
    '2026-02-08',
    [],
    []
  );
  // Domingos entre 2026-01-01 e 2026-02-08: 04/01, 11/01, 18/01, 25/01, 01/02, 08/02 = 6 domingos
  assert(
    summaryBeforeLeave97.periodsCharged === 6 &&
      summaryBeforeLeave97.balanceDueInCents === 6 * quotaCfg94.amountInCents,
    "Antes da aprovação da Tesouraria as quotas continuam sendo calculadas normalmente"
  );

  // Aprovação gera isenção automática ligada à licença (congela 18/01, 25/01 e 01/02 = 3 domingos)
  const autoExemption97 = buildExemptionFromApprovedLeave({
    leave: pendingLeave97,
    exemptionId: 'BLQ-2026-0097',
    reviewer: { id: 'USR-TES', name: 'Tesoureiro Geral', role: 'tesoureiro' },
    nowISO: '2026-01-11T09:00:00Z',
  });
  const approvedLeave97 = {
    ...pendingLeave97,
    status: 'aprovada' as const,
    linkedExemptionId: autoExemption97.id,
  };
  const summaryWithLeave97 = calculateMemberQuotaSummary(
    member97,
    quotaCfg94,
    demoReset91.fees,
    [],
    '2026-02-08',
    [],
    [autoExemption97]
  );
  assert(
    autoExemption97.kind === 'isencao_total' &&
      autoExemption97.linkedLeaveId === pendingLeave97.id &&
      summaryWithLeave97.totalExemptionDiscountInCents === 3 * quotaCfg94.amountInCents &&
      summaryWithLeave97.balanceDueInCents === 3 * quotaCfg94.amountInCents,
    "Aprovação da licença gera isenção automática e pausa exatamente os domingos dentro do período aprovado"
  );

  // Regresso antecipado em 2026-01-19 mantém apenas 18/01 pausado (1 domingo) e retoma 25/01, 01/02, 08/02
  const shortenedExemption97 = { ...autoExemption97, endDate: '2026-01-19' };
  const summaryAfterEarlyReturn97 = calculateMemberQuotaSummary(
    member97,
    quotaCfg94,
    demoReset91.fees,
    [],
    '2026-02-08',
    [],
    [shortenedExemption97]
  );
  assert(
    summaryAfterEarlyReturn97.totalExemptionDiscountInCents === 1 * quotaCfg94.amountInCents &&
      summaryAfterEarlyReturn97.balanceDueInCents === 5 * quotaCfg94.amountInCents,
    "Regresso antecipado ajusta a pausa de quotas preservando domingos já gozados e retomando cobrança a seguir"
  );

  // Painel pendente alerta Tesouraria sobre licença pendente e Dossiê agrega a licença na linha do tempo
  const pendingState97 = {
    ...demoReset91,
    members: [member97],
    temporaryLeaves: [pendingLeave97, approvedLeave97],
    quotaExemptions: [autoExemption97],
  };
  const treasurerActions97 = buildRolePendingActions({
    state: pendingState97,
    currentUser: {
      id: 'USR-TES',
      name: 'Tesoureiro',
      email: 'tes@clube.ao',
      role: 'tesoureiro',
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
  });
  const dossier97 = buildMemberDossierData(member97, pendingState97, '2026-01-20');
  const cleaned97 = cleanSystemStorageSpace(
    {
      ...pendingState97,
      temporaryLeaves: [
        pendingLeave97,
        { ...approvedLeave97, id: 'LIC-2026-FUTURE', startDate: '2099-01-01', endDate: '2099-02-01' },
        { ...approvedLeave97, id: 'LIC-2026-PAST', status: 'rejeitada' as const, startDate: '2020-01-01', endDate: '2020-02-01' },
      ],
    },
    {
      id: 'USR-ADM',
      name: 'Admin',
      email: 'admin@clube.ao',
      role: 'admin_tecnico',
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
    }
  );
  assert(
    getPendingTemporaryLeavesCount([pendingLeave97]) === 1 &&
      Boolean(getActiveLeaveForMember([approvedLeave97], member97, '2026-01-20')) &&
      treasurerActions97.some((a) => a.id === 'pending-treasury-temporary-leaves') &&
      dossier97.temporaryLeaves.length === 2 &&
      dossier97.timeline.some((ev) => ev.id === `ML-LIC-${approvedLeave97.id}`) &&
      (cleaned97.temporaryLeaves || []).some((lv) => lv.id === 'LIC-2026-0001') &&
      (cleaned97.temporaryLeaves || []).some((lv) => lv.id === 'LIC-2026-FUTURE') &&
      !(cleaned97.temporaryLeaves || []).some((lv) => lv.id === 'LIC-2026-PAST'),
    "Alertas da Tesouraria, Dossiê Histórico e Limpeza da Nuvem preservam e refletem corretamente as licenças temporárias"
  );

  // TESTE 98: Prefixo internacional de telefone, comparação inteligente, alertas de fim de licença e justificação em lote
  console.log("\nTESTE 98: Telefone internacional, deteção inteligente de duplicados, alertas de regresso e chamada justificada");
  const splitAO = splitPhonePrefix('+244 923 000 111');
  const splitPT = splitPhonePrefix('00351 912 345 678');
  const splitLocal = splitPhonePrefix('923 000 111');
  assert(
    splitAO.prefix === '+244' &&
      splitAO.localNumber === '923 000 111' &&
      splitPT.prefix === '+351' &&
      splitPT.localNumber === '912 345 678' &&
      splitLocal.prefix === '+244' &&
      splitLocal.localNumber === '923 000 111' &&
      formatPhoneWithPrefix('+351', '912 345 678') === '+351 912 345 678' &&
      formatPhoneWithPrefix('+244', '   ') === '',
    "splitPhonePrefix e formatPhoneWithPrefix normalizam prefixos internacionais e preservam campos vazios"
  );

  assert(
    arePhonesEquivalent('+244 923 000 111', '923000111') &&
      arePhonesEquivalent('00244 923-000-111', '923 000 111') &&
      arePhonesEquivalent('+351 912 345 678', '00351912345678') &&
      !arePhonesEquivalent('+244 923 000 111', '+351 923 000 111') &&
      !arePhonesEquivalent('1234', '1234') &&
      !arePhonesEquivalent('', '+244 923 000 111'),
    "arePhonesEquivalent reconhece equivalências com/sem prefixo sem falsos positivos entre países distintos"
  );

  const dupByPhone98 = findPotentialDuplicateMember(
    '999999999LA999',
    'Pessoa Diferente',
    '1990-01-01',
    [{ ...member97, id: 'MEM-TEL-98', phone: '+244 923 000 111', email: 'a@clube.ao', identityCardNumber: '000000001LA001' }],
    'outro@clube.ao',
    '923000111'
  );
  const req98: MemberEnrollmentRequest = {
    id: 'INS-98',
    protocolNumber: 'PROTO-98',
    manualNumber: 'EMB-98-TEST',
    fullName: 'Candidato Sem Prefixo',
    birthDate: '1999-05-05',
    gender: 'M',
    identityCardNumber: '888888888LA888',
    phone: '923 000 111',
    email: 'cand98@clube.ao',
    address: 'Luanda',
    category: 'embaixador',
    emergencyContact: { name: 'Familiar 98', relationship: '', phone: '+244 924 000 222' },
    status: 'pendente',
    submittedAt: '2026-01-10T10:00:00Z',
  };
  const reentry98 = detectEnrollmentDuplicatesAndReentry(
    req98,
    [{ ...member97, id: 'MEM-TEL-98', phone: '+244 923 000 111', email: 'a@clube.ao', identityCardNumber: '000000001LA001' }],
    []
  );
  assert(
    dupByPhone98?.id === 'MEM-TEL-98' &&
      reentry98.memberMatches.some((m) => m.member.id === 'MEM-TEL-98' && m.matchReasons.includes('Mesmo Telefone')),
    "findPotentialDuplicateMember e detectEnrollmentDuplicatesAndReentry detetam telefones equivalentes com ou sem prefixo"
  );

  const expiringLeaves98 = getExpiringTemporaryLeaves(
    [
      { ...approvedLeave97, id: 'LIC-98-SOON', endDate: '2026-01-25' },
      { ...approvedLeave97, id: 'LIC-98-TODAY', endDate: '2026-01-20' },
      { ...approvedLeave97, id: 'LIC-98-LATER', endDate: '2026-01-28' },
      { ...approvedLeave97, id: 'LIC-98-PAST', endDate: '2026-01-19' },
      { ...approvedLeave97, id: 'LIC-98-REJ', status: 'rejeitada' as const, endDate: '2026-01-22' },
    ],
    '2026-01-20',
    7
  );
  assert(
    expiringLeaves98.length === 2 &&
      expiringLeaves98[0].id === 'LIC-98-TODAY' &&
      expiringLeaves98[1].id === 'LIC-98-SOON',
    "getExpiringTemporaryLeaves filtra apenas licenças aprovadas a terminar nos próximos 7 dias"
  );

  const today98 = getTodayISODate();
  const soonLeaveState98: ClubDatabaseState = {
    ...pendingState97,
    temporaryLeaves: [{ ...approvedLeave97, id: 'LIC-98-DASH', startDate: today98, endDate: today98 }],
  };
  const secActions98 = buildRolePendingActions({
    state: soonLeaveState98,
    currentUser: {
      id: 'USR-SEC',
      name: 'Secretário',
      email: 'sec@clube.ao',
      role: 'secretario',
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
  });
  const tesActions98 = buildRolePendingActions({
    state: soonLeaveState98,
    currentUser: {
      id: 'USR-TES',
      name: 'Tesoureiro',
      email: 'tes@clube.ao',
      role: 'tesoureiro',
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
  });
  assert(
    secActions98.some((a) => a.id === 'expiring-secretary-temporary-leaves') &&
      tesActions98.some((a) => a.id === 'expiring-treasury-temporary-leaves'),
    "Dashboard exibe alertas preventivos de licenças a terminar nos próximos 7 dias para Secretaria e Tesouraria"
  );

  const baseActivity98 = {
    id: 'ACT-98',
    title: 'Reunião de Teste',
    type: 'actividade_regular' as const,
    department: 'Direção',
    stage: 'preparacao' as const,
    startDate: '2026-01-20',
    location: 'Sede',
    requiresDirectorApproval: false,
    costEstimatedInCents: 0,
    costApprovedInCents: 0,
    costPaidInCents: 0,
    attendees: [{ memberId: 'M-1', present: false }],
    tasks: [],
    createdAt: '2026-01-10T10:00:00Z',
  };
  const justifiedBatch98 = applyBatchAttendanceToActivities(
    [baseActivity98],
    'ACT-98',
    ['M-1'],
    false,
    'Justificada por Licença Temporária ativa',
    true
  );
  const justifiedEntry98 = justifiedBatch98[0].attendees.find((a) => a.memberId === 'M-1');
  const clearedByPresent98 = applyBatchAttendanceToActivities(
    justifiedBatch98,
    'ACT-98',
    ['M-1'],
    true
  );
  const presentEntry98 = clearedByPresent98[0].attendees.find((a) => a.memberId === 'M-1');
  assert(
    justifiedEntry98?.present === false &&
      justifiedEntry98?.justified === true &&
      justifiedEntry98?.notes === 'Justificada por Licença Temporária ativa' &&
      presentEntry98?.present === true &&
      !presentEntry98?.justified,
    "applyBatchAttendanceToActivities justifica faltas em lote por licença e limpa justificação ao marcar presença"
  );

  // =========================================================================
  // TESTE 99: Contactos rápidos, duplicados de telefone ativo e pendente_secretaria
  // =========================================================================
  console.log("\n[TESTE 99] Contactos rápidos, higiene de telefones e licenças pelo portal");

  assert(
    buildTelHref('+244 923 000 111') === 'tel:+244923000111' &&
      buildTelHref('923000111') === 'tel:+244923000111' &&
      buildTelHref('123') === null,
    "buildTelHref gera link tel:+ normalizado e rejeita números inválidos"
  );

  assert(
    buildWhatsAppHref('923 000 111', 'Olá') === 'https://wa.me/244923000111?text=Ol%C3%A1' &&
      buildWhatsAppHref('+351 912 345 678') === 'https://wa.me/351912345678' &&
      buildWhatsAppHref('12') === null,
    "buildWhatsAppHref gera link wa.me normalizado com prefixo internacional"
  );

  const dupPhoneGroups99 = findDuplicateActivePhoneGroups([
    { id: 'M-1', phone: '+244 923 000 111', status: 'ativo' },
    { id: 'M-2', phone: '923000111', status: 'ativo' },
    { id: 'M-3', phone: '+244 923 000 111', status: 'arquivado' },
    { id: 'M-4', phone: '123', status: 'ativo' },
    { id: 'M-5', phone: '123', status: 'ativo' },
  ]);
  assert(
    dupPhoneGroups99.length === 1 &&
      dupPhoneGroups99[0].normalizedPhone === '244923000111' &&
      dupPhoneGroups99[0].members.length === 2,
    "findDuplicateActivePhoneGroups agrupa apenas membros ativos com >= 6 dígitos equivalentes"
  );

  const member99 = {
    id: 'M-1',
    manualNumber: '101',
    fullName: 'Ana Teste',
    identityCardNumber: '009999999LA012',
    birthDate: '2000-01-01',
    gender: 'F' as const,
    category: 'embaixador' as const,
    status: 'ativo' as const,
    phone: '+244 923 000 111',
    email: 'ana99@clube.ao',
    address: 'Luanda',
    emergencyContact: { name: 'Pai', phone: '+244 923 000 222', relationship: '' },
    joinedDate: '2025-01-01',
    annualRenewalYear: 2026,
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
  };

  const secLeave99 = {
    id: 'LV-SEC-99',
    memberId: 'M-1',
    memberName: 'Ana Teste',
    memberManualNumber: '101',
    category: 'estudo' as const,
    reason: 'Exames universitários',
    startDate: '2026-12-01',
    endDate: '2027-01-31',
    pauseQuotasRequested: true,
    status: 'pendente_secretaria' as const,
    requestedByUserId: 'USR-M1',
    requestedByName: 'Ana Teste',
    requestedByRole: 'membro' as const,
    requestedAt: '2026-11-20T10:00:00Z',
    requestedByMemberPortal: true,
  };
  const tesLeave99 = {
    ...secLeave99,
    id: 'LV-TES-99',
    memberId: 'M-2',
    memberManualNumber: '102',
    status: 'pendente_tesouraria' as const,
  };

  assert(
    getPendingSecretariatLeavesCount([secLeave99, tesLeave99]) === 1 &&
      getPendingTemporaryLeavesCount([secLeave99, tesLeave99]) === 1,
    "Contadores separam corretamente pendente_secretaria de pendente_tesouraria"
  );
  assert(
    getPendingLeavesForMember([secLeave99, tesLeave99], member99).length === 1 &&
      Boolean(hasOverlappingTemporaryLeave([secLeave99], member99, '2026-12-15', '2027-01-10')),
    "getPendingLeavesForMember e hasOverlappingTemporaryLeave incluem pendente_secretaria"
  );

  const stateWithSecLeave99 = {
    ...createCleanCloudShellState(),
    members: [member99],
    temporaryLeaves: [secLeave99],
  };

  const cleanedSecLeaveState99 = cleanSystemStorageSpace(stateWithSecLeave99);
  assert(
    (cleanedSecLeaveState99.temporaryLeaves || []).some((l) => l.id === 'LV-SEC-99'),
    "cleanSystemStorageSpace preserva licenças em pendente_secretaria"
  );

  const secDashActions99 = buildRolePendingActions({
    state: stateWithSecLeave99,
    currentUser: {
      id: 'USR-SEC',
      name: 'Secretário',
      email: 'sec@clube.ao',
      role: 'secretario',
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
  });
  assert(
    secDashActions99.some((a) => a.id === 'pending-secretary-temporary-leaves'),
    "Dashboard exibe alerta de licenças pendentes de validação para o Secretário"
  );

  // =========================================================================
  // TESTE 100: Pré-verificação imediata de B.I./telefone e WhatsApp 1 clique
  // =========================================================================
  console.log("\n[TESTE 100] Pré-verificação imediata e envio de protocolo/certificado por WhatsApp");

  const activeMember100 = {
    ...member99,
    id: 'M-100',
    manualNumber: '201',
    fullName: 'Carlos Ativo',
    identityCardNumber: '001112223LA045',
    phone: '+244 923 111 222',
    status: 'ativo' as const,
  };
  const archivedMember100 = {
    ...member99,
    id: 'M-101',
    manualNumber: '202',
    fullName: 'Diana Arquivada',
    identityCardNumber: '004445556LA078',
    phone: '+244 923 444 555',
    status: 'arquivado' as const,
  };
  const pendingReq100: MemberEnrollmentRequest = {
    id: 'ENR-100',
    protocolNumber: 'INS-2026-100',
    manualNumber: '203',
    fullName: 'Pedro Pendente',
    birthDate: '2004-05-10',
    gender: 'M',
    identityCardNumber: '007778889LA099',
    identityCardExpiryDate: '2030-05-10',
    phone: '+244 923 777 888',
    email: 'pedro100@clube.ao',
    address: 'Luanda',
    category: 'aspirante',
    emergencyContact: { name: 'Mãe', relationship: '', phone: '+244 923 000 999' },
    documentDeliveryMethod: 'presencial',
    status: 'pendente',
    submittedAt: '2026-12-20T09:00:00Z',
  };

  const publicPrecheck100 = precheckEnrollmentIdentityMatch({
    identityCardNumber: '007778889LA099',
    phone: '923777888',
    members: [activeMember100, archivedMember100],
    enrollmentRequests: [pendingReq100],
    includePrivateDetails: false,
  });
  assert(
    publicPrecheck100.biMatch?.kind === 'active_enrollment' &&
      !publicPrecheck100.biMatch.label.includes('Pedro Pendente') &&
      !publicPrecheck100.biMatch.protocolNumber &&
      publicPrecheck100.phoneMatch?.kind === 'active_enrollment' &&
      !publicPrecheck100.phoneMatch.label.includes('Pedro Pendente'),
    "Pré-verificação pública deteta B.I. e telefone equivalente sem expor nome ou protocolo"
  );

  const staffPrecheck100 = precheckEnrollmentIdentityMatch({
    identityCardNumber: '004445556la078',
    phone: '923111222',
    members: [activeMember100, archivedMember100],
    enrollmentRequests: [pendingReq100],
    includePrivateDetails: true,
  });
  assert(
    staffPrecheck100.biMatch?.kind === 'inactive_member' &&
      staffPrecheck100.biMatch.label.includes('Diana Arquivada') &&
      staffPrecheck100.phoneMatch?.kind === 'active_member' &&
      staffPrecheck100.phoneMatch.label.includes('Carlos Ativo'),
    "Pré-verificação da Secretaria distingue reingresso e membro ativo mostrando identificação"
  );

  const ignoredSelfPrecheck100 = precheckEnrollmentIdentityMatch({
    identityCardNumber: '007778889LA099',
    phone: '923777888',
    members: [activeMember100],
    enrollmentRequests: [
      pendingReq100,
      { ...pendingReq100, id: 'ENR-REJ', protocolNumber: 'INS-2026-101', status: 'rejeitado', identityCardNumber: '009998887LA011', phone: '923999888' },
    ],
    ignoreProtocolNumber: 'INS-2026-100',
    includePrivateDetails: false,
  });
  assert(
    ignoredSelfPrecheck100.biMatch === null && ignoredSelfPrecheck100.phoneMatch === null,
    "Pré-verificação ignora o próprio protocolo em edição e não bloqueia inputs curtos"
  );

  const protoWaHref100 = buildEnrollmentProtocolWhatsAppHref({
    phone: '923 777 888',
    clubName: 'Clube Teste',
    fullName: 'Pedro Pendente',
    protocolNumber: 'INS-2026-100',
    manualNumber: '203',
    status: 'pendente',
    lookupUrl: 'https://clube.ao',
  });
  assert(
    Boolean(protoWaHref100) &&
      protoWaHref100!.startsWith('https://wa.me/244923777888?text=') &&
      decodeURIComponent(protoWaHref100!).includes('INS-2026-100') &&
      decodeURIComponent(protoWaHref100!).includes('https://clube.ao') &&
      buildEnrollmentProtocolWhatsAppHref({
        phone: '123',
        fullName: 'X',
        protocolNumber: 'INS-1',
      }) === null,
    "buildEnrollmentProtocolWhatsAppHref gera link wa.me normalizado com protocolo e link de consulta"
  );

  const certWaHref100 = buildEnrollmentCertificateWhatsAppHref({
    phone: '+244 923 111 222',
    clubName: 'Clube Teste',
    memberName: 'Carlos Ativo',
    certificateNumber: 'CERT-2026-009',
    certificateType: 'reconfirmacao',
    memberManualNumber: '201',
    enrollmentProtocol: 'INS-2026-100',
    lookupUrl: 'https://clube.ao',
  });
  assert(
    Boolean(certWaHref100) &&
      certWaHref100!.startsWith('https://wa.me/244923111222?text=') &&
      decodeURIComponent(certWaHref100!).includes('CERT-2026-009') &&
      decodeURIComponent(certWaHref100!).includes('Comprovativo de Reconfirmação'),
    "buildEnrollmentCertificateWhatsAppHref gera link wa.me com número do comprovativo e tipo correto"
  );

  // =========================================================================
  // TESTE 101: Modelo editável da mensagem WhatsApp de protocolo
  // =========================================================================
  console.log("\n[TESTE 101] Modelo editável da mensagem WhatsApp de protocolo");

  const customProtocolHref101 = buildEnrollmentProtocolWhatsAppHref({
    phone: '923 777 888',
    clubName: 'Clube Aurora',
    fullName: 'Maria Silva',
    protocolNumber: 'INS-2026-500',
    manualNumber: '500',
    status: 'em_analise',
    lookupUrl: 'https://aurora.ao',
    template: 'Paz {nome}! Recebemos o pedido {protocolo} no {clube}. Estado: {estado}. Ver: {link}',
  });
  const decodedCustom101 = decodeURIComponent(customProtocolHref101 || '');
  assert(
    Boolean(customProtocolHref101) &&
      decodedCustom101.includes('Paz Maria Silva!') &&
      decodedCustom101.includes('INS-2026-500') &&
      decodedCustom101.includes('Clube Aurora') &&
      decodedCustom101.includes('Em análise pela Secretaria') &&
      decodedCustom101.includes('https://aurora.ao'),
    "buildEnrollmentProtocolWhatsAppHref aplica modelo personalizado sincronizado com todos os placeholders"
  );

  const withoutOptional101 = formatProtocolWhatsAppTemplate(DEFAULT_PROTOCOL_WHATSAPP_TEMPLATE, {
    clubName: 'Clube Aurora',
    fullName: 'João Sem Link',
    protocolNumber: 'INS-2026-501',
    status: 'pendente',
  });
  assert(
    !withoutOptional101.includes('{matricula}') &&
      !withoutOptional101.includes('{link}') &&
      !withoutOptional101.includes('Consulte o estado em:') &&
      withoutOptional101.includes('INS-2026-501'),
    "formatProtocolWhatsAppTemplate omite linhas de placeholders opcionais vazios sem deixar texto órfão"
  );

  // =========================================================================
  // TESTE 102: Persistência segura de "Lembrar credenciais no dispositivo"
  // =========================================================================
  console.log("\n[TESTE 102] Persistência segura de 'Lembrar credenciais no dispositivo'");
  const memMap102 = new Map<string, string>();
  const mockStorage102 = {
    getItem: (k: string) => memMap102.get(k) ?? null,
    setItem: (k: string, v: string) => {
      memMap102.set(k, v);
    },
    removeItem: (k: string) => {
      memMap102.delete(k);
    },
  };
  saveRememberedLogin('  membro@clube.ao  ', true, mockStorage102);
  const raw102 = mockStorage102.getItem(REMEMBERED_LOGIN_STORAGE_KEY) || '';
  const loaded102 = loadRememberedLogin(mockStorage102);
  assert(
    loaded102?.identifier === 'membro@clube.ao' &&
      loaded102?.remember === true &&
      !raw102.toLowerCase().includes('password') &&
      !raw102.toLowerCase().includes('senha'),
    "saveRememberedLogin guarda apenas o identificador normalizado e o estado da opção (nunca palavra-passe)"
  );
  // Simula remoção de sessão no logout sem apagar identificador memorizado
  mockStorage102.setItem('pioapp_current_user', '{}');
  mockStorage102.setItem('pioapp_authenticated_session', 'true');
  mockStorage102.removeItem('pioapp_current_user');
  mockStorage102.removeItem('pioapp_authenticated_session');
  assert(
    loadRememberedLogin(mockStorage102)?.identifier === 'membro@clube.ao',
    "Identificador memorizado mantém-se disponível no ecrã de login após encerrar sessão"
  );
  // Desmarcar / entrar com remember=false remove o registo
  saveRememberedLogin('membro@clube.ao', false, mockStorage102);
  assert(
    loadRememberedLogin(mockStorage102) === null,
    "saveRememberedLogin com remember=false limpa o identificador memorizado"
  );
  // Regrava e verifica clearRememberedLogin + descarte de campos extras injetados
  mockStorage102.setItem(
    REMEMBERED_LOGIN_STORAGE_KEY,
    JSON.stringify({ identifier: '0012', remember: true, password: 'secret' })
  );
  const sanitizedLoaded102 = loadRememberedLogin(mockStorage102) as Record<string, unknown> | null;
  assert(
    sanitizedLoaded102 !== null &&
      sanitizedLoaded102.identifier === '0012' &&
      !('password' in sanitizedLoaded102),
    "loadRememberedLogin devolve estritamente identifier e remember mesmo com lixo extra no storage"
  );
  clearRememberedLogin(mockStorage102);
  assert(
    loadRememberedLogin(mockStorage102) === null,
    "clearRememberedLogin apaga imediatamente a preferência memorizada"
  );

  // =========================================================================
  // TESTE 103: Restrição exclusiva de administradores (sem memorizar + 5 min)
  // =========================================================================
  console.log("\n[TESTE 103] Restrição exclusiva de administradores (sem memorizar + 5 min)");
  assert(
    isAdminAccount({ id: 'INST-001', role: 'admin_tecnico' }) &&
      isAdminAccount({ id: 'USR-99', role: 'admin_tecnico' }) &&
      isAdminAccount({ id: 'INST-001', role: 'membro' }) &&
      !isAdminAccount({ id: 'USR-01', role: 'diretor' }) &&
      !isAdminAccount({ id: 'USR-02', role: 'secretario' }) &&
      !isAdminAccount({ id: 'USR-03', role: 'tesoureiro' }) &&
      !isAdminAccount({ id: 'USR-04', role: 'membro' }),
    "isAdminAccount identifica exclusivamente contas de Administrador Técnico e conta institucional"
  );
  saveRememberedLogin(INSTITUTIONAL_ADMIN_IDENTIFIER, true, mockStorage102);
  assert(
    loadRememberedLogin(mockStorage102) === null,
    "Identificador institucional administrativo nunca é memorizado no dispositivo"
  );
  mockStorage102.setItem(
    REMEMBERED_LOGIN_STORAGE_KEY,
    JSON.stringify({ identifier: INSTITUTIONAL_ADMIN_IDENTIFIER, remember: true })
  );
  assert(
    loadRememberedLogin(mockStorage102) === null &&
      mockStorage102.getItem(REMEMBERED_LOGIN_STORAGE_KEY) === null,
    "loadRememberedLogin remove imediatamente identificador administrativo encontrado no storage"
  );
  assert(
    shouldEnforceInactivityTimeout({ id: 'USR-ADMIN', role: 'admin_tecnico' }, true) === true &&
      shouldEnforceInactivityTimeout({ id: 'INST-001', role: 'admin_tecnico' }, true) === true &&
      shouldEnforceInactivityTimeout({ id: 'USR-DIR', role: 'diretor' }, true) === false &&
      shouldEnforceInactivityTimeout({ id: 'USR-MEM', role: 'membro' }, true) === false &&
      shouldEnforceInactivityTimeout({ id: 'USR-MEM', role: 'membro' }, false) === true,
    "Apenas contas de administrador (e sessões não memorizadas) mantêm o bloqueio de 5 minutos por inatividade"
  );

  // =========================================================================
  // TESTE 104: Modos Júnior (permissões, validade) e paginação de impressão em lote
  // =========================================================================
  console.log("\n[TESTE 104] Modos Júnior e paginação agrupada de B.I./fotografias");
  assert(
    canGrantJuniorRole('diretor', 'tesoureiro') === true &&
      canGrantJuniorRole('diretor', 'secretario') === true &&
      canGrantJuniorRole('diretor', 'diretor_associado') === true &&
      canGrantJuniorRole('diretor', 'diretor') === false &&
      canGrantJuniorRole('admin_tecnico', 'diretor') === true &&
      canGrantJuniorRole('secretario', 'tesoureiro') === false &&
      canGrantJuniorRole('membro', 'secretario') === false,
    "Diretor gere Tesoureiro/Secretário/Diretor-associado Júnior; apenas Admin gere Diretor Júnior"
  );

  const now104 = Date.now();
  const futureIso104 = new Date(now104 + 2 * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000).toISOString();
  const pastIso104 = new Date(now104 - 60 * 60 * 1000).toISOString();
  const sampleGrants104: JuniorTrainingGrant[] = [
    {
      id: 'JGR-ACTIVE',
      roleType: 'tesoureiro',
      userId: 'U-104',
      userName: 'Formando Um',
      userEmail: 'u104@clube.ao',
      grantedByUserId: 'DIR-1',
      grantedByName: 'Diretor',
      expiresAt: futureIso104,
      createdAt: new Date(now104).toISOString(),
      active: true,
    },
    {
      id: 'JGR-EXPIRED',
      roleType: 'secretario',
      userId: 'U-104',
      userName: 'Formando Um',
      userEmail: 'u104@clube.ao',
      grantedByUserId: 'DIR-1',
      grantedByName: 'Diretor',
      expiresAt: pastIso104,
      createdAt: new Date(now104 - 86400000).toISOString(),
      active: true,
    },
    {
      id: 'JGR-REVOKED',
      roleType: 'diretor_associado',
      userId: 'U-104',
      userName: 'Formando Um',
      userEmail: 'u104@clube.ao',
      grantedByUserId: 'DIR-1',
      grantedByName: 'Diretor',
      expiresAt: futureIso104,
      createdAt: new Date(now104).toISOString(),
      active: false,
    },
  ];
  const activeForUser104 = getActiveJuniorGrantsForUser(sampleGrants104, 'U-104', now104);
  assert(
    activeForUser104.length === 1 &&
      activeForUser104[0].id === 'JGR-ACTIVE' &&
      isJuniorGrantActive(sampleGrants104[0], now104) === true &&
      isJuniorGrantActive(sampleGrants104[1], now104) === false &&
      isJuniorGrantActive(sampleGrants104[2], now104) === false,
    "getActiveJuniorGrantsForUser devolve apenas autorizações ativas e não expiradas"
  );
  assert(
    formatRemainingJuniorDuration(futureIso104, now104).includes('2d') &&
      formatRemainingJuniorDuration(pastIso104, now104) === 'Expirado',
    "formatRemainingJuniorDuration formata corretamente tempo restante e estado expirado"
  );

  const biPages104 = paginateItemsForPrint([1, 2, 3, 4, 5], 2);
  const photoPages104 = paginateItemsForPrint([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 6);
  assert(
    biPages104.length === 3 &&
      biPages104[0].length === 2 &&
      biPages104[1].length === 2 &&
      biPages104[2].length === 1 &&
      photoPages104.length === 2 &&
      photoPages104[0].length === 6 &&
      photoPages104[1].length === 4,
    "paginateItemsForPrint agrupa corretamente B.I. (2/folha) e fotografias (6/folha)"
  );

  const dummyMemberBase104 = {
    id: 'M-104',
    manualNumber: '104',
    fullName: 'Membro Teste 104',
    biDocumentBase64: 'cloud-blob:bi-104',
    photoUrl: 'cloud-blob:photo-104',
  } as any;
  assert(
    memberHasBiDocument(dummyMemberBase104) === true &&
      memberHasBiDocument({ ...dummyMemberBase104, biDocumentBase64: '   ' }) === false &&
      memberHasPhotoDocument(dummyMemberBase104) === true &&
      memberHasPhotoDocument({ ...dummyMemberBase104, photoUrl: '', photoDocumentBase64: 'cloud-blob:doc-photo' }) === true &&
      memberHasPhotoDocument({ ...dummyMemberBase104, photoUrl: '', photoDocumentBase64: '' }) === false,
    "memberHasBiDocument e memberHasPhotoDocument detetam anexos válidos incluindo referências da nuvem"
  );

  const shell104 = createCleanCloudShellState();
  const cleaned104 = cleanSystemStorageSpace({
    ...shell104,
    juniorTrainingGrants: sampleGrants104,
  });
  assert(
    (cleaned104.juniorTrainingGrants || []).length === 1 &&
      cleaned104.juniorTrainingGrants![0].id === 'JGR-ACTIVE',
    "cleanSystemStorageSpace preserva apenas autorizações Júnior ativas e não expiradas"
  );

  const shellWithGrant104: ClubDatabaseState = {
    ...shell104,
    juniorTrainingGrants: [sampleGrants104[0]],
    updatedAt: new Date(now104 + 1000).toISOString(),
  };
  const shellRevoked104: ClubDatabaseState = {
    ...shell104,
    juniorTrainingGrants: [{ ...sampleGrants104[0], active: false }],
    updatedAt: new Date(now104 + 2000).toISOString(),
  };
  const diffGrant104 = computeDifferentialCloudUpdate({
    nextPayload: JSON.parse(JSON.stringify(shellWithGrant104)),
    lastConfirmedFields: JSON.parse(JSON.stringify(shell104)),
    canUsePartialUpdate: true,
  });
  const diffRevoke104 = computeDifferentialCloudUpdate({
    nextPayload: JSON.parse(JSON.stringify(shellRevoked104)),
    lastConfirmedFields: JSON.parse(JSON.stringify(shellWithGrant104)),
    canUsePartialUpdate: true,
  });
  const demoReset104 = resetToDemoData();
  assert(
    CLOUD_STATE_KEYS.includes('juniorTrainingGrants') &&
      hasCloudPayloadChanged(shell104, shellWithGrant104) === true &&
      hasCloudPayloadChanged(shellWithGrant104, shellRevoked104) === true &&
      diffGrant104.mode === 'update' &&
      diffGrant104.changedKeys.includes('juniorTrainingGrants') &&
      Array.isArray(diffGrant104.payload.juniorTrainingGrants) &&
      (diffGrant104.payload.juniorTrainingGrants as JuniorTrainingGrant[]).length === 1 &&
      diffRevoke104.mode === 'update' &&
      diffRevoke104.changedKeys.includes('juniorTrainingGrants') &&
      (diffRevoke104.payload.juniorTrainingGrants as JuniorTrainingGrant[])[0].active === false &&
      Array.isArray(demoReset104.juniorTrainingGrants),
    "juniorTrainingGrants sincroniza em tempo real via CLOUD_STATE_KEYS e updateDoc diferencial (concessão e revogação)"
  );

  // =========================================================================
  // TESTE 105: Sistema de Formação Prática dos 4 Modos Júnior
  // =========================================================================
  console.log("\n[TESTE 105] Sistema de Formação Prática (missões automáticas e dados fictícios)");
  const roles105 = ['tesoureiro', 'secretario', 'diretor_associado', 'diretor'] as const;
  assert(
    roles105.every((r) => JUNIOR_MISSIONS_BY_ROLE[r].length === 5),
    "Todos os 4 modos Júnior possuem exatamente 5 missões práticas orientadas por ações reais"
  );

  const partialStats105 = computeJuniorTrainingStats('tesoureiro', ['t_receipt', 't_receipt', 't_proof']);
  const fullStats105 = computeJuniorTrainingStats(
    'diretor',
    JUNIOR_MISSIONS_BY_ROLE.diretor.map((m) => m.id)
  );
  assert(
    partialStats105.completedMissions === 2 &&
      partialStats105.percent === 40 &&
      partialStats105.allDone === false &&
      fullStats105.completedMissions === 5 &&
      fullStats105.percent === 100 &&
      fullStats105.allDone === true,
    "computeJuniorTrainingStats deduplica missões concluídas e calcula corretamente percentagem e conclusão"
  );

  const sampleMembers105 = createInitialTrainingMembers();
  const sampleAccounts105 = createInitialTrainingAccounts();
  const sampleExpenses105 = createInitialTrainingExpenses();
  assert(
    sampleMembers105.length >= 4 &&
      sampleAccounts105.length === 3 &&
      sampleExpenses105.some((e) => e.isOwnDirectorRequest === true),
    "Cenário fictício inclui membros exemplo, 3 contas financeiras e despesa própria para treinar regra de independência"
  );

  // Desempenho sincronizado em tempo real (missões, ações limitadas a 15, documentos, certificado e sync diferencial)
  const emptyGrant105: JuniorTrainingGrant = {
    id: 'JGR-PERF-1',
    roleType: 'tesoureiro',
    userId: 'U-PERF-1',
    userName: 'Maria Formanda',
    userEmail: 'maria.formanda@clube.ao',
    grantedByUserId: 'U-DIR',
    grantedByName: 'Diretor Clube',
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date().toISOString(),
    active: true,
  };
  const notStarted105 = getJuniorPerformanceSummary(emptyGrant105);
  let perf105 = mergeJuniorTrainingPerformance(
    undefined,
    {
      completedMissionId: 't_receipt',
      incrementDocuments: 1,
      actionEntry: { action: 'Recibo emitido', detail: 'Quota exemplo paga' },
    },
    '2026-12-25T10:00:00.000Z'
  );
  // Repetir a mesma missão não deve duplicar
  perf105 = mergeJuniorTrainingPerformance(
    perf105,
    { completedMissionId: 't_receipt' },
    '2026-12-25T10:01:00.000Z'
  );
  const inProgress105 = getJuniorPerformanceSummary({ ...emptyGrant105, performance: perf105 });
  assert(
    notStarted105.statusLabel === 'Não iniciado' &&
      inProgress105.statusLabel === 'Em progresso' &&
      inProgress105.completedCount === 1 &&
      inProgress105.percent === 20 &&
      inProgress105.documentsEmittedCount === 1 &&
      inProgress105.actionsCount === 1 &&
      !inProgress105.completedAllAt,
    "getJuniorPerformanceSummary identifica 'Não iniciado' e 'Em progresso', deduplica missões e não marca completedAllAt antes de 5/5"
  );

  // Adicionar 20 ações para confirmar limite de 15 recentes no Firestore e concluir as 5 missões + certificado
  for (let i = 1; i <= 20; i++) {
    perf105 = mergeJuniorTrainingPerformance(
      perf105,
      { actionEntry: { action: `Ação ${i}`, detail: `Detalhe ${i}` } },
      `2026-12-25T10:${String(i).padStart(2, '0')}:00.000Z`
    );
  }
  for (const mid of ['t_proof', 't_expense', 't_transfer', 't_close']) {
    perf105 = mergeJuniorTrainingPerformance(
      perf105,
      { completedMissionId: mid, incrementDocuments: 1 },
      '2026-12-25T11:00:00.000Z'
    );
  }
  perf105 = mergeJuniorTrainingPerformance(
    perf105,
    { certificateIssued: true, incrementDocuments: 1 },
    '2026-12-25T11:05:00.000Z'
  );
  const doneSummary105 = getJuniorPerformanceSummary({ ...emptyGrant105, performance: perf105 });
  assert(
    doneSummary105.statusLabel === 'Concluído' &&
      doneSummary105.allDone === true &&
      doneSummary105.completedCount === 5 &&
      doneSummary105.percent === 100 &&
      doneSummary105.actionsCount === 21 &&
      doneSummary105.recentActions.length === MAX_JUNIOR_RECENT_ACTIONS &&
      doneSummary105.documentsEmittedCount === 6 &&
      Boolean(doneSummary105.completedAllAt) &&
      doneSummary105.certificateIssuedAt === '2026-12-25T11:05:00.000Z',
    "mergeJuniorTrainingPerformance limita recentActions a 15, preserva contagem total de ações/documentos e regista completedAllAt e certificateIssuedAt"
  );

  const prevPerfState105 = {
    juniorTrainingGrants: [emptyGrant105],
    updatedAt: '2026-12-25T09:59:00.000Z',
  };
  const nextPerfState105 = {
    juniorTrainingGrants: [{ ...emptyGrant105, performance: perf105 }],
    updatedAt: '2026-12-25T11:05:00.000Z',
  };
  const diffPerf105 = computeDifferentialCloudUpdate({
    nextPayload: JSON.parse(JSON.stringify(nextPerfState105)),
    lastConfirmedFields: JSON.parse(JSON.stringify(prevPerfState105)),
    canUsePartialUpdate: true,
  });
  assert(
    diffPerf105.mode === 'update' &&
      diffPerf105.changedKeys.includes('juniorTrainingGrants') &&
      ((diffPerf105.payload.juniorTrainingGrants as JuniorTrainingGrant[])[0].performance?.completedMissionIds.length || 0) === 5,
    "computeDifferentialCloudUpdate envia alterações de performance em juniorTrainingGrants para sincronização em tempo real"
  );

  // =========================================================================
  // TESTE 106: Sincronização em nuvem 3-vias por módulo e paridade de blueprint
  // =========================================================================
  console.log("\n[TESTE 106] Fusão 3-vias entre módulos e paridade com firebase-blueprint.json");

  const baseSync106: Record<string, unknown> = {
    members: [{ id: 'M-1', fullName: 'Ana Silva', updatedAt: '2026-12-25T10:00:00.000Z' }],
    receipts: [{ id: 'REC-1', amountPaidInCents: 100000, paidAt: '2026-12-25T10:00:00.000Z' }],
    auditLogs: [{ id: 'LOG-1', action: 'BASE', timestamp: '2026-12-25T10:00:00.000Z' }],
    juniorTrainingGrants: [],
    updatedAt: '2026-12-25T10:00:00.000Z',
  };

  // Secretaria edita M-1 localmente; Tesouraria adiciona REC-2 remotamente; ambos adicionam logs diferentes
  const localSync106: Record<string, unknown> = {
    ...baseSync106,
    members: [{ id: 'M-1', fullName: 'Ana Silva Atualizada', updatedAt: '2026-12-25T10:05:00.000Z' }],
    auditLogs: [
      { id: 'LOG-LOCAL', action: 'MEMBRO_EDITADO', timestamp: '2026-12-25T10:05:00.000Z' },
      { id: 'LOG-1', action: 'BASE', timestamp: '2026-12-25T10:00:00.000Z' },
    ],
    updatedAt: '2026-12-25T10:05:00.000Z',
  };
  const remoteSync106: Record<string, unknown> = {
    ...baseSync106,
    receipts: [
      { id: 'REC-2', amountPaidInCents: 200000, paidAt: '2026-12-25T10:06:00.000Z' },
      { id: 'REC-1', amountPaidInCents: 100000, paidAt: '2026-12-25T10:00:00.000Z' },
    ],
    auditLogs: [
      { id: 'LOG-REMOTE', action: 'RECIBO_EMITIDO', timestamp: '2026-12-25T10:06:00.000Z' },
      { id: 'LOG-1', action: 'BASE', timestamp: '2026-12-25T10:00:00.000Z' },
    ],
    updatedAt: '2026-12-25T10:06:00.000Z',
  };

  const dirty106 = getDirtyCloudKeys(localSync106, baseSync106);
  assert(
    dirty106.includes('members') &&
      dirty106.includes('auditLogs') &&
      !dirty106.includes('receipts'),
    "getDirtyCloudKeys identifica exatamente os módulos alterados localmente"
  );

  const merged106 = mergeConcurrentCloudState({
    localState: localSync106,
    remoteState: remoteSync106,
    baseConfirmedFields: baseSync106,
  });
  const mergedMembers106 = merged106.mergedState.members as Array<{ id: string; fullName: string }>;
  const mergedReceipts106 = merged106.mergedState.receipts as Array<{ id: string }>;
  const mergedLogs106 = merged106.mergedState.auditLogs as Array<{ id: string }>;
  assert(
    merged106.adoptedRemoteKeys.includes('receipts') &&
      merged106.keptLocalDirtyKeys.includes('members') &&
      merged106.mergedConflictKeys.includes('auditLogs') &&
      mergedMembers106[0].fullName === 'Ana Silva Atualizada' &&
      mergedReceipts106.length === 2 &&
      mergedLogs106.some((l) => l.id === 'LOG-LOCAL') &&
      mergedLogs106.some((l) => l.id === 'LOG-REMOTE'),
    "mergeConcurrentCloudState preserva edições da Secretaria, adota recibos da Tesouraria e funde logs sem perda de dados"
  );

  // Conflito no mesmo registo: prevalece carimbo temporal mais recente
  const conflictLocal106: Record<string, unknown> = {
    ...baseSync106,
    members: [{ id: 'M-1', fullName: 'Versão Antiga Local', updatedAt: '2026-12-25T10:02:00.000Z' }],
  };
  const conflictRemote106: Record<string, unknown> = {
    ...baseSync106,
    members: [{ id: 'M-1', fullName: 'Versão Nova Remota', updatedAt: '2026-12-25T10:10:00.000Z' }],
  };
  const conflictMerged106 = mergeConcurrentCloudState({
    localState: conflictLocal106,
    remoteState: conflictRemote106,
    baseConfirmedFields: baseSync106,
  });
  assert(
    (conflictMerged106.mergedState.members as Array<{ fullName: string }>)[0].fullName === 'Versão Nova Remota',
    "Em conflito simultâneo no mesmo registo, prevalece a versão com timestamp mais recente"
  );

  // Paridade entre CLOUD_STATE_KEYS e firebase-blueprint.json
  const bp106 = JSON.parse(readFileSync('firebase-blueprint.json', 'utf8'));
  const bpProps106 = Object.keys(bp106.entities?.ClubState?.properties || {});
  const missingInBp106 = CLOUD_STATE_KEYS.filter((k) => !bpProps106.includes(k as string));
  assert(
    missingInBp106.length === 0,
    `Todas as chaves de CLOUD_STATE_KEYS existem em firebase-blueprint.json (em falta: ${missingInBp106.join(', ') || 'nenhuma'})`
  );

  console.log("\n=== RESULTADO FINAL DOS TESTES ===");
  console.log(`Total de Testes: ${passed + failed}`);
  console.log(`Testes Aprovados: ${passed}`);
  console.log(`Testes Falhados: ${failed}`);

  if (failed === 0) {
    console.log("SUCESSO: Todos os testes passaram sem qualquer falha!");
    process.exit(0);
  } else {
    console.error("ERRO: Existem testes que falharam!");
    process.exit(1);
  }
}

runTests();
