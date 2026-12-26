/**
 * Tipos e Definições de Dados do Sistema de Gestão do Clube de Embaixadores Pioneiros D'Alvorada
 * Moeda: Kwanza (Kz) - Valores financeiros armazenados em cêntimos inteiros para evitar imprecisões binárias.
 */

export type RoleType = 
  | 'admin_tecnico' 
  | 'diretor' 
  | 'diretor_associado'
  | 'secretario' 
  | 'vice_secretario'
  | 'tesoureiro' 
  | 'vice_tesoureiro'
  | 'instrutor' 
  | 'membro'
  | 'capelao'
  | 'diretor_musica';

export type PermissionAction =
  | 'VIEW'
  | 'CREATE'
  | 'EDIT'
  | 'APPROVE'
  | 'EXPORT'
  | 'PRINT'
  | 'ARCHIVE'
  | 'DELETE'
  | 'REOPEN'
  | 'ADMIN'
  | 'CREATE_ACCOUNT'
  | 'DELETE_ACCOUNT'
  | 'CREATE_RUBRIC'
  | 'DELETE_RUBRIC'
  | 'CONFIGURE_QUOTAS'
  | 'WAIVE_QUOTA_DEBT'
  | 'VIEW_DOSSIER_360'
  | 'APPROVE_ENROLLMENT'
  | 'MANAGE_ENROLLMENT_PERIOD'
  | 'MANAGE_RECONFIRMATION_PERIOD'
  | 'APPROVE_MEMBER_ACCOUNT'
  | 'DELETE_MEMBER_UPLOADS'
  | 'EXPORT_ENROLLMENT_RECONF_LISTS'
  | 'VIEW_ACTIVITY_FINANCIALS'
  | 'TRANSFER_FUNDS'
  | 'CONFIGURE_ACCOUNT_SPLITS';

export type ModuleName =
  | 'dashboard'
  | 'associate_director'
  | 'members'
  | 'treasury'
  | 'activities'
  | 'training'
  | 'documents'
  | 'member_portal'
  | 'requests'
  | 'reports'
  | 'settings'
  | 'audit'
  | 'chaplaincy'
  | 'suggestions'
  | 'messaging'
  | 'inventory'
  | 'awards'
  | 'music'
  | 'my_team';

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  role: RoleType;
  linkedMemberId?: string;
  manualNumber?: string;
  active: boolean;
  phone?: string;
  password?: string;
  lastLogin?: string;
  createdAt: string;
  passwordResetRequested?: boolean;
  lastPasswordChangedAt?: string;
  lastAdminPasswordResetAt?: string;
  accountApprovalStatus?: 'aprovada' | 'pendente_confirmacao' | 'rejeitada';
  accountCreatedViaSelfService?: boolean;
  accountApprovedByUserId?: string;
  accountApprovedByName?: string;
  accountApprovedAt?: string;
  deactivatedByArchive?: boolean;
}

export type JuniorTrainingRoleType = 'tesoureiro' | 'secretario' | 'diretor_associado' | 'diretor';

export interface JuniorTrainingPerformanceAction {
  action: string;
  detail: string;
  timestamp: string;
}

export interface JuniorTrainingPerformance {
  completedMissionIds: string[];
  documentsEmittedCount: number;
  actionsCount: number;
  recentActions?: JuniorTrainingPerformanceAction[];
  lastActivityAt?: string;
  completedAllAt?: string;
  certificateIssuedAt?: string;
}

export interface JuniorTrainingGrant {
  id: string;
  roleType: JuniorTrainingRoleType;
  userId: string;
  userName: string;
  userEmail: string;
  grantedByUserId: string;
  grantedByName: string;
  expiresAt: string; // AAAA-MM-DDTHH:mm:ss.sssZ
  createdAt: string;
  active: boolean;
  performance?: JuniorTrainingPerformance;
}

export type MemberCategory = 
  | 'embaixador'
  | 'lider' 
  | 'aspirante';

export type MemberStatus = 
  | 'ativo' 
  | 'inativo' 
  | 'arquivado' 
  | 'transferido';

export type MemberDocumentationStatus = 'regularizado' | 'falta_documento';

export interface EmergencyContact {
  name: string;
  relationship: string;
  phone: string;
  phoneVerified?: boolean;
}

export interface MemberQuotaCarryOver {
  snapshotDate: string; // Data (AAAA-MM-DD) da consolidação após limpeza na nuvem
  debtInCents: number; // Saldo em dívida transportado
  creditInCents: number; // Crédito adiantado transportado
  waivedInCents: number; // Total de dívidas zeradas preservado para exibição
}

export interface MemberAttachedDocument {
  id: string;
  title: string;
  fileName: string;
  base64: string;
  uploadedAt: string;
  uploadedByName?: string;
}

export interface Member {
  id: string; // ID interno auto-gerado (ex: PioApp-MEM-001)
  manualNumber: string; // Número de membro manual exclusivo (ex: 2026/012)
  fullName: string;
  birthDate: string; // AAAA-MM-DD
  gender: 'M' | 'F';
  identityCardNumber: string; // B.I. Angolano (ex: 007849312LA041)
  identityCardExpiryDate?: string; // Data de validade do B.I. (AAAA-MM-DD)
  phone: string;
  email?: string;
  address: string; // Município/Bairro (ex: Luanda, Talatona)
  category: MemberCategory;
  unitOrTeam?: string; // Nome da Unidade / Patrulha (ex: Águias, Leões)
  guardianName?: string; // Encarregado de Educação (para menores)
  guardianPhone?: string;
  guardianValidated?: boolean;
  emergencyContact: EmergencyContact;
  bloodType?: string;
  allergiesOrMedicalNotes?: string;
  joinedDate: string;
  annualRenewalYear: number;
  status: MemberStatus;
  archiveReason?: string;
  archivedAt?: string;
  photoUrl?: string;
  biDocumentFileName?: string;
  biDocumentBase64?: string;
  photoDocumentFileName?: string;
  photoDocumentBase64?: string;
  attachedDocuments?: MemberAttachedDocument[];
  investitureDate?: string; // Data oficial de investidura (AAAA-MM-DD) para Embaixador ou Líder
  professionalCourse?: string; // Curso profissional que o membro está fazendo ou fez
  quotaCarryOver?: MemberQuotaCarryOver; // Saldo consolidado após limpeza da nuvem
  documentationStatus?: MemberDocumentationStatus; // Definido pelo Secretário: regularizado ou falta_documento
  missingDocumentsNote?: string; // Descrição dos documentos em falta quando documentationStatus === 'falta_documento'
  documentationUpdatedAt?: string;
  documentationUpdatedByName?: string;
  documentationUpdatedByRole?: RoleType;
  enrollmentProtocol?: string; // Protocolo de inscrição que originou o registo automático na Secretaria
  enrolledPeriodId?: string; // Identificador do período em que o membro foi admitido/aprovado
  lastReconfirmedPeriodId?: string; // Último período de inscrições em que o membro reconfirmou os dados
  acceptedCommitment?: boolean;
  commitmentType?: 'adolescente' | 'adulto';
  commitmentAcceptedAt?: string;
  lastReconfirmedAt?: string; // Data/hora da última reconfirmação de dados e documentos
  reconfirmationCount?: number; // Quantidade de reconfirmações realizadas
  reconfirmationFeePeriodId?: string;
  reconfirmationFeeStatus?:
    | 'pendente_tesouraria'
    | 'confirmado'
    | 'recusado_tesouraria'
    | 'aguardando_reenvio'
    | 'isento_diretor';
  reconfirmationFeePaymentMode?: 'pagar_agora' | 'numerario_presencial' | 'pagar_depois';
  reconfirmationFeeProofId?: string;
  reconfirmationFeeAmountInCents?: number;
  reconfirmationFeeRejectionReason?: string;
  reconfirmationFeeDirectorDecision?: 'solicitar_reenvio' | 'atenuar_isento';
  reconfirmationFeeDirectorDecisionAt?: string;
  reconfirmationFeeDirectorDecisionByUserId?: string;
  reconfirmationFeeDirectorDecisionByName?: string;
  reconfirmationFeeDirectorNote?: string;
  reconfirmationTreasuryConditionStatus?:
    | 'regular'
    | 'aguardando_tesouraria'
    | 'liberado_tesouraria'
    | 'dispensado_diretor';
  reconfirmationTreasuryConditionReason?: string;
  reconfirmationTreasuryConditionUpdatedAt?: string;
  reconfirmationTreasuryConditionByName?: string;
  createdAt: string;
  updatedAt: string;
}

export type FeePeriodicity = 'diaria' | 'mensal' | 'trimestral' | 'semestral' | 'anual' | 'unica';

export type FeeCategory = 'quota_diaria' | 'quota_mensal' | 'contribuicao_atividade' | 'doacao' | 'outro';

export interface FeeDefinition {
  id: string;
  title: string;
  category: FeeCategory;
  periodicity: FeePeriodicity;
  amountInCents: number; // Em cêntimos de Kz (ex: 250000 = 2.500,00 Kz)
  targetCategory?: MemberCategory | 'todas';
  accountId?: string; // Conta institucional de destino associada à rubrica
  accountName?: string; // Nome da conta institucional de destino
  active: boolean;
  year: number;
}

export type PaymentMethod = 
  | 'multicaixa_express' 
  | 'transferencia_bancaria' 
  | 'transferencia'
  | 'deposito_bancario' 
  | 'numerario';

export type PaymentStatus = 'pendente' | 'confirmado' | 'anulado';

export interface ReceiptSplitAllocation {
  accountId: string;
  accountName: string;
  amountInCents: number;
}

export interface PaymentReceipt {
  id: string;
  receiptNumber: string; // ex: REC-2026-0001
  memberId: string;
  memberName: string;
  feeDefinitionId: string;
  feeTitle: string;
  periodLabel: string; // ex: "Março 2026"
  amountPaidInCents: number; // Em cêntimos de Kz
  paymentMethod: PaymentMethod;
  referenceOrProof?: string;
  treasurerUserId: string;
  treasurerName: string;
  treasurerRole?: RoleType;
  paidAt: string; // Data real de pagamento
  status: PaymentStatus;
  notes?: string;
  isCancelled?: boolean;
  cancellationReason?: string;
  cancelledAt?: string;
  cancelledByUserId?: string;
  activityId?: string;
  accountId?: string;
  accountName?: string;
  splitAllocations?: ReceiptSplitAllocation[];
  quotaAgreementId?: string;
  quotaInstallmentId?: string;
  quotaInstallmentNumber?: number;
}

export interface TreasuryAccount {
  id: string;
  name: string; // ex: "Caixa Geral", "Banco BFA - CC", "Banco BAI", "Fundo de Acampamento"
  accountNumber?: string;
  type: 'caixa' | 'banco' | 'fundo';
  initialBalanceInCents: number;
  currentBalanceInCents: number;
  active: boolean;
}

export interface TreasuryAccountTransfer {
  id: string;
  fromAccountId: string;
  fromAccountName: string;
  toAccountId: string;
  toAccountName: string;
  amountInCents: number;
  reason: string;
  transferredByUserId: string;
  transferredByName: string;
  transferredByRole: RoleType;
  transferredAt: string;
}

export interface AccountSplitAllocationConfig {
  accountId: string;
  percentage: number;
}

export interface AccountSplitConfig {
  enabled: boolean;
  generalAccountId?: string;
  splits: AccountSplitAllocationConfig[];
  updatedAt?: string;
  updatedByUserId?: string;
  updatedByName?: string;
}

export type ExpenseStatus = 
  | 'solicitado' 
  | 'aprovado' 
  | 'rejeitado' 
  | 'pago' 
  | 'cancelado';

export interface ExpenseRequest {
  id: string;
  activityId?: string;
  title: string;
  description: string;
  category: string;
  amountInCents: number;
  requestedByUserId: string;
  requestedByName: string;
  accountId?: string;
  status: ExpenseStatus;
  approvalReason?: string;
  approvedByUserId?: string;
  approvedByName?: string;
  secondApproverUserId?: string; // Exceção: despesa própria exige 2º aprovador
  secondApproverName?: string;
  paymentProofUrl?: string;
  invoiceFileName?: string;
  invoiceBase64?: string;
  paymentProofFileName?: string;
  paymentProofBase64?: string;
  paidAt?: string;
  createdAt: string;
}

export interface MonthlyClosingAccountSnapshot {
  accountId: string;
  accountName: string;
  accountType: TreasuryAccount['type'];
  incomeInPeriodInCents: number;
  expenseInPeriodInCents: number;
  netMovementInPeriodInCents: number;
  systemBalanceInCents: number;
  verifiedBalanceInCents: number;
  differenceInCents: number;
}

export interface MonthlyClosing {
  id: string;
  year: number;
  month: number;
  totalIncomeInCents: number;
  totalExpenseInCents: number;
  closingBalanceInCents: number;
  closedByUserId: string;
  closedByName: string;
  closedAt: string;
  isReopened?: boolean;
  reopenReason?: string;
  reopenedByUserId?: string;
  reopenedByName?: string;
  reopenedAt?: string;
  receiptsCount?: number;
  cancelledReceiptsCount?: number;
  expensesCount?: number;
  pendingProofsCount?: number;
  pendingExpensesCount?: number;
  systemAccountsBalanceInCents?: number;
  reconciledPhysicalBalanceInCents?: number;
  varianceInCents?: number;
  reconciliationStatus?: 'conciliado' | 'divergente';
  reconciliationNotes?: string;
  accountSnapshots?: MonthlyClosingAccountSnapshot[];
}

export type ActivityStage = 'preparacao' | 'execucao' | 'realizado';

export interface ActivityTask {
  id: string;
  title: string;
  assigneeName: string;
  assigneeUserId?: string;
  dueDate: string;
  priority: 'baixa' | 'media' | 'alta' | 'urgente';
  status: 'pendente' | 'em_progresso' | 'concluido';
}

export interface ActivityAttendanceRecord {
  memberId: string;
  present: boolean;
  justified?: boolean;
  notes?: string;
}

export type ActivityRsvpStatus = 'vou' | 'talvez' | 'nao_posso';

export interface ActivityRsvpRecord {
  memberId: string;
  memberName: string;
  status: ActivityRsvpStatus;
  note?: string;
  updatedAt: string;
}

export interface StructuredMinute {
  id: string;
  minuteNumber: string; // ex: ATA-2026-0001
  date: string;
  location: string;
  chairPerson: string;
  secretary: string;
  attendeesCount: number;
  presentMemberIds?: string[];
  quorumMet?: boolean;
  status?: 'rascunho' | 'aprovada';
  agenda: string[];
  deliberations: string;
  observations?: string;
}

export interface ClubActivity {
  id: string;
  title: string;
  type:
    | 'actividade_regular'
    | 'modulos_medalhas'
    | 'acampamento'
    | 'actividades_espirituais'
    | 'actividades_sociais'
    | 'actividades_recreativa'
    | 'programa_sabado'
    | 'reuniao_comissao';
  department: string;
  location: string;
  startDate: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  description?: string;
  stage: ActivityStage;
  requiresDirectorApproval: boolean;
  isApprovedByDirector?: boolean;
  directorDecisionNotes?: string;
  directorDecisionByName?: string;
  directorDecisionAt?: string;
  visibleInMemberPortal?: boolean;
  memberPortalPublishedByName?: string;
  memberPortalPublishedAt?: string;
  commissionParticipantIds?: string[];
  rsvps?: ActivityRsvpRecord[];
  hasCost?: boolean;
  hasMemberContribution?: boolean;
  costEstimatedInCents: number;
  costApprovedInCents: number;
  costPaidInCents: number;
  tasks: ActivityTask[];
  attendees: ActivityAttendanceRecord[];
  minute?: StructuredMinute;
  viceMinutePermissionGranted?: boolean;
  viceMinutePermissionGrantedByUserId?: string;
  viceMinutePermissionGrantedByName?: string;
  viceMinutePermissionGrantedAt?: string;
  viceMinutePermissionRequestedAt?: string;
  viceMinutePermissionRequestedByName?: string;
  feeDefinitionId?: string;
  expenseRequestId?: string;
  createdAt: string;
}

export interface TrainingClass {
  id: string;
  code: string; // ex: "AMIGO", "COMPANHEIRO", "GUIA"
  title: string;
  minimumAge: number;
  requirementsCount: number;
  requirements?: string[];
  active: boolean;
}

export interface SpecialtyHonor {
  id: string;
  code: string; // ex: "ESP-PRIMEIROS-SOCORROS"
  title: string;
  category: 'natureza' | 'habilidades' | 'saude' | 'artes' | 'espiritual' | 'adra';
  requirementsCount: number;
  requirements?: string[];
  active: boolean;
}

export interface MemberTrainingProgress {
  id: string;
  memberId: string;
  type: 'classe' | 'especialidade';
  targetId: string; // ID da classe ou especialidade
  targetTitle: string;
  completedRequirements: number[]; // números de requisitos concluídos (ex: [1, 2, 4])
  totalRequirements: number;
  instructorUserId: string;
  instructorName: string;
  instructorValidated: boolean;
  finalAuthorizedApproval: boolean; // Percentagem não aprova sozinha; exige validação final autorizada
  approvedByDirectorId?: string;
  approvedAt?: string;
  observations?: string;
  updatedAt: string;
}

export type DocumentType = 
  | 'recibo' 
  | 'mapa_financeiro' 
  | 'folha_presenca' 
  | 'ata' 
  | 'declaracao_membro' 
  | 'certificado' 
  | 'relatorio_anual';

export interface OfficialDocument {
  id: string;
  documentNumber: string; // ex: REC-2026-0001, ATA-2026-0002, DEC-2026-0005
  documentType: DocumentType;
  title: string;
  year: number;
  issuedToName?: string;
  issuedToMemberId?: string;
  issuedByUserId: string;
  issuedByName: string;
  issuedByRole?: RoleType;
  issuedAt: string;
  contentData: Record<string, unknown>;
  isCancelled: boolean;
  cancellationReason?: string;
  cancelledAt?: string;
  isRejected?: boolean;
  rejectionReason?: string;
  rejectedAt?: string;
  content?: Record<string, unknown>;
}

export type RequestCategory = 
  | 'atualizacao_dados' 
  | 'tesouraria';

export type RequestStatus = 
  | 'pendente' 
  | 'em_analise' 
  | 'aprovado' 
  | 'rejeitado' 
  | 'concluido';

export type MemberPortalRequestSubtype =
  | 'atualizacao_cadastral'
  | 'regularizacao_documental'
  | 'renovacao_bi';

export type MemberPortalAttachmentTargetType =
  | 'bi'
  | 'foto'
  | 'outro_documento';

export interface MemberPortalRequest {
  id: string;
  memberId: string;
  memberName: string;
  category: RequestCategory;
  requestSubtype?: MemberPortalRequestSubtype;
  subject: string;
  details: string;
  proofAttachmentName?: string;
  attachmentFileName?: string;
  attachmentBase64?: string;
  attachmentTargetType?: MemberPortalAttachmentTargetType;
  attachmentDocumentTitle?: string;
  markDocumentationRegularized?: boolean;
  resubmittedFromRequestId?: string;
  proposedChanges?: {
    phone?: string;
    address?: string;
    email?: string;
    guardianName?: string;
    guardianPhone?: string;
    identityCardNumber?: string;
    identityCardExpiryDate?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
  };
  status: RequestStatus;
  assignedRole: RoleType;
  assignedUserId?: string;
  assignedUserName?: string;
  responseNotes?: string;
  history: {
    status: RequestStatus;
    updatedBy: string;
    updatedAt: string;
    note?: string;
  }[];
  createdAt: string;
  updatedAt: string;
}

export interface CombinedQuotaSettlementDetail {
  includeOverdueQuotas: boolean;
  baseFeeAmountInCents: number;
  baseFeeDefinitionId: string;
  baseFeeTitle: string;
  quotaFeeDefinitionId: string;
  quotaFeeTitle: string;
  quotaAmountInCents: number;
  quotaPeriodsCount: number;
  quotaPeriodLabel?: string;
}

export interface PaymentProofReport {
  id: string;
  memberId: string;
  memberName: string;
  feeDefinitionId: string;
  feeTitle: string;
  amountInCents: number;
  paymentMethod: PaymentMethod;
  referenceCode: string;
  paymentDate: string;
  attachmentFileName: string;
  accountId?: string;
  accountName?: string;
  isVerifiedByTreasurer: boolean; // A submissão não é confirmação de pagamento até validação da tesouraria
  verifiedByTreasurerId?: string;
  verifiedAt?: string;
  status: 'submetido' | 'confirmado' | 'rejeitado';
  rejectionReason?: string;
  resubmittedFromProofId?: string;
  notes?: string;
  attachmentBase64?: string;
  enrollmentProtocol?: string; // Protocolo de inscrição quando o comprovativo foi submetido no ato da inscrição
  isReconfirmationFee?: boolean;
  reconfirmationPeriodId?: string;
  combinedQuotaSettlement?: CombinedQuotaSettlementDetail;
  linkedReceiptId?: string;
  linkedQuotaReceiptId?: string;
  quotaAgreementId?: string;
  quotaInstallmentId?: string;
  quotaInstallmentNumber?: number;
  expiresAt?: string;
  createdAt: string;
}

export interface ClubAnnouncement {
  id: string;
  title: string;
  content: string;
  urgency: 'normal' | 'importante' | 'urgente';
  targetAudience: 'todos' | 'lideranca' | 'pais' | 'embaixadores' | 'aspirantes';
  publishedByUserId: string;
  publishedByName: string;
  publishedAt: string;
  expiresAt?: string;
  active: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorUserId: string;
  actorName: string;
  actorRole: RoleType;
  module: ModuleName;
  action: string;
  entityId?: string;
  entityName?: string;
  details: string;
  reason?: string;
  ipAddress?: string;
}

export interface ClubNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  category: 'financial' | 'member' | 'training' | 'announcement' | 'system' | 'request';
  targetModule?: ModuleName;
  targetId?: string;
  recipientUserId?: string;
  targetMemberId?: string;
  recipientRole?: RoleType;
  recipientRoles?: RoleType[];
  priority?: 'normal' | 'alta' | 'urgente';
  isConfidential?: boolean;
}

export interface DeletionRequest {
  id: string;
  targetId: string;
  targetType: 'member' | 'user';
  targetMemberName?: string;
  targetMemberManualNumber?: string;
  operationType: 'arquivamento' | 'eliminacao';
  requestedByUserId: string;
  requestedByName?: string;
  requestedByRole?: RoleType;
  requestedAt: string;
  reason: string;
  status: 'pendente' | 'aprovado' | 'rejeitado' | 'executado';
  createdAt: string;
  decidedByUserId?: string;
  decidedByName?: string;
  decidedByRole?: RoleType;
  decidedAt?: string;
  decisionReason?: string;
  executedAt?: string;
  executedByUserId?: string;
  executedByName?: string;
}

export type QuotaBillingFrequency = 'domingo' | 'mensal';

export interface QuotaConfig {
  amountInCents: number; // Valor padrão da Quota em cêntimos de Kz (ex: 50000 = 500,00 Kz)
  categoryAmountsInCents?: Partial<Record<MemberCategory, number>>; // Valores opcionais por categoria
  frequency: QuotaBillingFrequency; // 'domingo' (cada domingo é cobrada a quota) ou 'mensal'
  cycleStartDate: string; // Data de início da contagem (AAAA-MM-DD)
  respectMemberJoinDate: boolean; // Se true, membros admitidos após cycleStartDate pagam a partir da admissão
  activeQuotaFeeId?: string; // ID da rubrica oficial vinculada às quotas
  defaultAccountId?: string; // Conta financeira onde os valores das quotas são alocados
  defaultAccountName?: string; // Nome da conta onde os valores das quotas são alocados
  updatedAt?: string;
  updatedByUserId?: string;
  updatedByName?: string;
}

export interface QuotaDebtWaiver {
  id: string; // ex: ZRD-2026-0001
  memberId: string;
  memberName: string;
  amountWaivedInCents: number; // Dívida zerada/perdoada em cêntimos de Kz
  grossDueAtWaiverInCents: number; // Total bruto devido no momento da operação
  paidAtWaiverInCents: number; // Total já pago no momento da operação
  previousBalanceInCents: number; // Saldo em dívida imediatamente antes de zerar
  cycleYear: number;
  reason: string;
  waivedByUserId: string;
  waivedByName: string;
  waivedByRole: RoleType;
  waivedAt: string;
  isReversed?: boolean;
  reversalReason?: string;
  reversedAt?: string;
  reversedByUserId?: string;
  reversedByName?: string;
}

export type QuotaExemptionKind = 'bolsa' | 'isencao_total' | 'desconto_percentual' | 'valor_fixo';
export type QuotaExemptionStatus = 'ativa' | 'revogada';

export interface MemberQuotaExemption {
  id: string; // ex: BLQ-2026-0001
  memberId: string;
  memberName: string;
  memberManualNumber: string;
  kind: QuotaExemptionKind;
  discountPercent?: number; // 1 a 100
  customUnitAmountInCents?: number; // Valor reduzido por período cobrado
  sponsorOrProgram?: string;
  startDate: string; // AAAA-MM-DD (inclusivo)
  endDate: string; // AAAA-MM-DD (inclusivo)
  reason: string;
  exemptEnrollmentFee?: boolean;
  status: QuotaExemptionStatus;
  createdByUserId: string;
  createdByName: string;
  createdByRole: RoleType;
  createdAt: string;
  revokedByUserId?: string;
  revokedByName?: string;
  revokedAt?: string;
  revocationReason?: string;
  linkedLeaveId?: string;
  notes?: string;
  updatedAt?: string;
}

export type TemporaryLeaveCategory =
  | 'viagem'
  | 'estudo'
  | 'saude'
  | 'trabalho'
  | 'familiar'
  | 'outro';

export type TemporaryLeaveStatus =
  | 'pendente_secretaria'
  | 'pendente_tesouraria'
  | 'aprovada'
  | 'rejeitada'
  | 'encerrada'
  | 'cancelada';

export interface MemberTemporaryLeave {
  id: string; // ex: LIC-2026-0001
  memberId: string;
  memberName: string;
  memberManualNumber: string;
  category: TemporaryLeaveCategory;
  startDate: string; // AAAA-MM-DD (inclusivo)
  endDate: string; // AAAA-MM-DD (inclusivo)
  reason: string;
  notes?: string;
  attachmentFileName?: string;
  attachmentBase64?: string;
  requestedByMemberPortal?: boolean;
  pauseQuotasRequested: boolean;
  status: TemporaryLeaveStatus;
  linkedExemptionId?: string;
  requestedByUserId: string;
  requestedByName: string;
  requestedByRole: RoleType;
  requestedAt: string;
  forwardedByUserId?: string;
  forwardedByName?: string;
  forwardedAt?: string;
  reviewedByUserId?: string;
  reviewedByName?: string;
  reviewedByRole?: RoleType;
  reviewedAt?: string;
  reviewNote?: string;
  extendedAt?: string;
  extendedByUserId?: string;
  extendedByName?: string;
  extendedFromDate?: string;
  extensionNote?: string;
  endedEarlyAt?: string;
  endedEarlyByUserId?: string;
  endedEarlyByName?: string;
  endedEarlyReason?: string;
  updatedAt?: string;
}

export type ReentryFinancialMode = 'preservar_saldo' | 'criar_acordo' | 'anistia_perdao';

export type QuotaAgreementFrequency = 'semanal' | 'quinzenal' | 'mensal';

export type QuotaAgreementStatus =
  | 'proposto'
  | 'ativo'
  | 'concluido'
  | 'cancelado'
  | 'rejeitado';

export type QuotaInstallmentStatus = 'pendente' | 'pago';

export interface QuotaInstallment {
  id: string;
  installmentNumber: number;
  dueDate: string; // YYYY-MM-DD
  amountInCents: number;
  status: QuotaInstallmentStatus;
  paidAt?: string;
  paidAmountInCents?: number;
  paymentMethod?: PaymentMethod;
  linkedReceiptId?: string;
  linkedProofId?: string;
  notes?: string;
}

export interface QuotaPaymentAgreement {
  id: string; // ex: ACQ-2026-0001
  memberId: string;
  memberName: string;
  memberManualNumber: string;
  totalDebtSnapshotInCents: number;
  agreedTotalInCents: number;
  installmentsCount: number;
  frequency: QuotaAgreementFrequency;
  firstDueDate: string; // YYYY-MM-DD
  installments: QuotaInstallment[];
  status: QuotaAgreementStatus;
  origin: 'tesouraria' | 'portal_membro';
  notes?: string;
  createdByUserId: string;
  createdByName: string;
  createdByRole: RoleType;
  createdAt: string;
  approvedByUserId?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectedByUserId?: string;
  rejectedByName?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  cancelledByUserId?: string;
  cancelledByName?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  completedAt?: string;
  updatedAt: string;
}

export interface EnrollmentScheduleConfig {
  isOpen: boolean;
  periodId?: string; // Identificador único do período de inscrições
  enableEnrollments?: boolean; // Permite novas inscrições no clube durante este período (predefinição: true quando omitido por compatibilidade)
  enableReconfirmation?: boolean; // Permite que membros registados/inscritos façam reconfirmação de dados e documentos
  openedAt?: string; // Timestamp da abertura deste período
  openDate?: string; // AAAA-MM-DD
  openTime?: string; // HH:mm
  closeDate?: string; // AAAA-MM-DD
  closeTime?: string; // HH:mm
  closedImmediatelyAt?: string;
  finalizedPeriodId?: string; // PeriodId já processado após encerramento (evita reprocessamento)
  finalizedAt?: string; // Timestamp da definição automática de ativos/inativos no fim do período
  finalizationSummary?: {
    activatedCount: number;
    archivedCount: number;
    keptActiveCount: number;
    exemptedCount: number;
  };
  enrollmentFeeEnabled?: boolean; // Ativa a cobrança/reporte da taxa de inscrição integrada no formulário
  enrollmentFeeRequired?: boolean; // Se true, obriga anexar comprovativo/referência no ato da inscrição; se false, permite pagar depois na Tesouraria
  enrollmentFeeDefinitionId?: string; // Rubrica de taxa vinculada na Tesouraria
  enrollmentFeeTitle?: string; // Designação exibida aos candidatos
  enrollmentFeeAmountInCents?: number; // Valor oficial da taxa de inscrição em cêntimos de Kz
  enrollmentFeeAccountId?: string; // Conta destino na Tesouraria
  enrollmentFeeAccountName?: string; // Nome da conta destino exibida na inscrição pública
  enrollmentFeeAccountNumber?: string; // IBAN / Nº de conta exibido ao candidato
  enrollmentFeeInstructions?: string; // Instruções de pagamento (ex: descrição da transferência)
  allowRejectedResubmissionAfterClose?: boolean; // Permite apenas a candidatos com inscrição recusada refazer/submeter após o encerramento do período (predefinição: true)
  requireQuotaRegularizationOnReconfirmation?: boolean; // Condiciona conclusão da reconfirmação à regularidade de quotas / acordo / bolsa na Tesouraria
  updatedAt?: string;
  updatedByUserId?: string;
  updatedByName?: string;
  updatedByRole?: RoleType;
}

export interface ViceTreasurerDelegationConfig {
  allowAnalyzeReportedReceipts: boolean;
  allowRegularizeQuotas: boolean;
  updatedAt?: string;
  updatedByUserId?: string;
  updatedByName?: string;
}

export type ViceSecretaryOperationType =
  | 'registo_membro'
  | 'edicao_membro'
  | 'situacao_documental_membro'
  | 'marcacao_atividade'
  | 'edicao_atividade'
  | 'analise_pedido_atualizacao';

export interface ViceSecretaryAuthorizationRequest {
  id: string;
  operationType: ViceSecretaryOperationType;
  title: string;
  description: string;
  requestedByUserId: string;
  requestedByName: string;
  requestedByRole: RoleType;
  requestedAt: string;
  status: 'pendente' | 'autorizado' | 'rejeitado';
  targetMemberId?: string;
  targetMemberName?: string;
  targetActivityId?: string;
  targetRequestId?: string;
  payload: Record<string, unknown>;
  changesSummary?: Array<{ label: string; beforeValue?: string; afterValue: string }>;
  decidedByUserId?: string;
  decidedByName?: string;
  decidedByRole?: RoleType;
  decidedAt?: string;
  decisionReason?: string;
}

export interface ClubSettings {
  clubName: string;
  headquarters?: string;
  address?: string;
  phone?: string;
  alternatePhone?: string;
  email?: string;
  city?: string;
  country?: string;
  currency?: string;
  currentYear: number;
  departments?: Array<{ id: string; name: string; leader: string; active: boolean }>;
  units: Array<{ id: string; name: string; leaderUserId?: string; active: boolean }>;
  memberCategories?: Partial<Record<MemberCategory, string>>;
  classes?: Array<{ id: string; name: string; requirementsCount: number; active: boolean }>;
  documentTemplates?: Record<string, string>;
  shareMessageTemplates?: Partial<Record<'nova' | 'reconfirmacao' | 'estado' | 'portal' | 'protocolo', string>>;
  permissionsMatrix?: Record<RoleType, Record<ModuleName, PermissionAction[]>>;
  quotaConfig?: QuotaConfig;
  enrollmentConfig?: EnrollmentScheduleConfig;
  viceTreasurerConfig?: ViceTreasurerDelegationConfig;
  accountSplitConfig?: AccountSplitConfig;
  defaultInflowAccountId?: string; // Conta padrão definida pelo Tesoureiro onde os valores de entrada devem estar
}

export type ChaplaincyCategory = 'pedido_oracao' | 'aconselhamento' | 'visita_apoio' | 'outro';
export type ChaplaincyStatus = 'pendente' | 'em_oracao' | 'respondido' | 'arquivado';

export interface ChaplaincyRequest {
  id: string;
  memberId: string;
  memberName: string;
  category: ChaplaincyCategory;
  subject: string;
  message: string;
  confidential: boolean;
  status: ChaplaincyStatus;
  createdAt: string;
  responseNotes?: string;
  respondedBy?: string;
  respondedAt?: string;
}

export type SuggestionStatus = 'pendente' | 'visualizado' | 'respondido';

export type SuggestionCategory = 
  | 'geral'
  | 'atividades'
  | 'lideranca'
  | 'material_espaco'
  | 'espiritual'
  | 'organizacao'
  | 'outro';

export interface MemberSuggestion {
  id: string;
  memberId: string;
  memberName: string;
  memberManualNumber?: string;
  isAnonymous?: boolean;
  category: SuggestionCategory;
  subject: string;
  content: string;
  status: SuggestionStatus;
  viewedByDirector: boolean;
  viewedAt?: string;
  viewedByDirectorName?: string;
  responseContent?: string;
  respondedAt?: string;
  respondedByDirectorName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MessageReply {
  id: string;
  senderId: string;
  senderName: string;
  content: string;
  createdAt: string;
}

export interface MessageAttachment {
  id: string;
  fileName: string;
  mimeType?: string;
  sizeBytes: number;
  base64: string;
}

export interface Message {
  id: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientType: 'member' | 'unit' | 'category' | 'all' | 'custom';
  recipientIds?: string[];
  recipientUnitNames?: string[];
  recipientCategories?: MemberCategory[];
  targetStatusFilter?: 'todos' | 'ativo' | 'inativo';
  resolvedRecipientMemberIds?: string[];
  recipientSummaryLabel?: string;
  requireReadConfirmation?: boolean;
  subject: string;
  content: string;
  createdAt: string;
  read: boolean;
  readBy?: string[];
  readReceipts?: Record<string, string>;
  attachments?: MessageAttachment[];
  replies?: MessageReply[];
}

export interface Circular {
  id: string;
  title: string;
  content: string;
  publishedAt: string;
  publishedByUserId: string;
  publishedByName: string;
  targetRoles: RoleType[];
  priority: 'normal' | 'alta' | 'urgente';
  readBy: string[];
}

export type AssociateDirectivePriority = 'normal' | 'alta' | 'urgente';
export type AssociateDirectiveStatus = 'pendente' | 'em_curso' | 'concluido' | 'validado';

export interface AssociateDirective {
  id: string;
  title: string;
  description: string;
  targetUnitName: string; // Nome da equipa ou 'Todas'
  assignedLeaderName?: string;
  priority: AssociateDirectivePriority;
  dueDate: string; // AAAA-MM-DD
  status: AssociateDirectiveStatus;
  checklistNotes?: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  validatedByName?: string;
  validatedAt?: string;
}

export interface TeamEvaluation {
  id: string;
  unitId: string;
  unitName: string;
  periodLabel: string;
  disciplineScore: number; // 0-100
  teamworkScore: number; // 0-100
  punctualityScore: number; // 0-100
  trainingCommitmentScore: number; // 0-100
  overallScore: number; // Média 0-100
  observations?: string;
  evaluatedByUserId: string;
  evaluatedByName: string;
  evaluatedAt: string;
}

export type MusicCategory = 'hinos_culto' | 'hino_chamada_pregador' | 'hino_marcha' | 'outros';

export interface MusicItem {
  id: string;
  title: string;
  composer?: string;
  category: MusicCategory;
  keySignature?: string; // ex: Dó Maior (C), Sol Maior (G)
  lyrics?: string;
  chordChartUrl?: string;
  audioUrl?: string;
  createdAt: string;
}

export interface WorshipRoster {
  id: string;
  date: string; // AAAA-MM-DD
  eventTitle: string; // ex: Reunião Regular de Domingo / Culto Jovem
  leadSingerName: string;
  instrumentalistNames: string[];
  songIds: string[];
  notes?: string;
  status: 'agendado' | 'realizado' | 'cancelado';
  createdByUserId: string;
  createdByName: string;
}

export interface MusicGear {
  id: string;
  itemName: string; // ex: Violão Acústico Yamaha / Teclado Casio / Microfone Shure SM58
  serialNumber?: string;
  condition: 'excelente' | 'bom' | 'manutencao';
  assignedToName?: string;
  notes?: string;
}

export type EnrollmentStatus =
  | 'pendente'
  | 'em_analise'
  | 'aguardando_tesouraria'
  | 'aguardando_diretor'
  | 'aprovado'
  | 'rejeitado';

export type EnrollmentDocumentDeliveryMethod = 'anexar_digital' | 'presencial';

export type EnrollmentDocumentRequestMode = 'digital' | 'presencial' | 'ambos';

export type EnrollmentDocumentRequestStatus = 'solicitado' | 'enviado_digital' | 'entregue';

export type EnrollmentRequestedDocItem = 'bi' | 'foto' | 'outros';

export type AttachmentQualityStatus = 'aprovado' | 'aviso' | 'rejeitado';

export interface EnrollmentFeeReport {
  feeDefinitionId: string;
  feeTitle: string;
  amountInCents: number;
  paymentMethod: PaymentMethod;
  referenceCode: string;
  paymentDate: string;
  accountId?: string;
  accountName?: string;
  attachmentFileName?: string;
  attachmentBase64?: string;
  attachmentQualityStatus?: AttachmentQualityStatus;
  attachmentQualityNote?: string;
  notes?: string;
  linkedProofId?: string;
}

export type EnrollmentEditScope =
  | 'identificacao'
  | 'contactos'
  | 'encarregado_emergencia'
  | 'categoria_saude'
  | 'documentos';

export interface MemberEnrollmentRequest {
  id: string; // ex: INS-2026-0001
  protocolNumber: string; // ex: INS-2026-0001
  manualNumber: string;
  fullName: string;
  birthDate: string; // AAAA-MM-DD
  gender: 'M' | 'F';
  identityCardNumber: string;
  identityCardExpiryDate?: string; // Data de validade do B.I. (AAAA-MM-DD)
  phone: string;
  email?: string;
  address: string;
  category: MemberCategory;
  unitOrTeam?: string;
  guardianName?: string;
  guardianPhone?: string;
  emergencyContact: EmergencyContact;
  bloodType?: string;
  allergiesOrMedicalNotes?: string;
  joinedDate?: string;
  investitureDate?: string;
  professionalCourse?: string;
  documentDeliveryMethod?: EnrollmentDocumentDeliveryMethod;
  biDocumentFileName?: string;
  biDocumentBase64?: string;
  biQualityStatus?: AttachmentQualityStatus;
  biQualityNote?: string;
  photoDocumentFileName?: string;
  photoDocumentBase64?: string;
  photoQualityStatus?: AttachmentQualityStatus;
  photoQualityNote?: string;
  enrollmentFeePaymentMode?: 'pagar_agora' | 'numerario_presencial' | 'pagar_depois';
  enrollmentFeeReported?: EnrollmentFeeReport;
  documentRequestStatus?: EnrollmentDocumentRequestStatus;
  documentRequestMode?: EnrollmentDocumentRequestMode;
  requestedDocuments?: EnrollmentRequestedDocItem[];
  documentRequestNote?: string;
  documentRequestedAt?: string;
  documentRequestedByUserId?: string;
  documentRequestedByName?: string;
  documentRequestedByRole?: RoleType;
  documentDeliveredAt?: string;
  extraRequestedDocumentTitle?: string;
  extraRequestedDocumentFileName?: string;
  extraRequestedDocumentBase64?: string;
  allowCandidateEdit?: boolean;
  candidateEditAllowedScopes?: EnrollmentEditScope[];
  candidateEditNote?: string;
  candidateEditAllowedAt?: string;
  candidateEditAllowedByUserId?: string;
  candidateEditAllowedByName?: string;
  candidateEditAllowedByRole?: RoleType;
  candidateEditedAt?: string;
  status: EnrollmentStatus;
  submittedAt: string;
  submittedByUserId?: string;
  underReviewStartedByUserId?: string;
  underReviewStartedByName?: string;
  underReviewStartedByRole?: RoleType;
  underReviewStartedAt?: string;
  reviewedByUserId?: string;
  reviewedByName?: string;
  reviewedByRole?: RoleType;
  reviewedAt?: string;
  decisionReason?: string;
  reviewMessage?: string;
  resubmittedFromProtocol?: string;
  resubmittedAfterClose?: boolean;
  reopenedAt?: string;
  reopenedByUserId?: string;
  reopenedByName?: string;
  reopenedByRole?: RoleType;
  reopenReason?: string;
  reactivatedFromMemberId?: string;
  createdMemberId?: string;
  memberDeletedAt?: string;
  memberDeletedByUserId?: string;
  memberDeletedByName?: string;
  acceptedCommitment?: boolean;
  commitmentType?: 'adolescente' | 'adulto';
  commitmentAcceptedAt?: string;
  secretaryApprovedByUserId?: string;
  secretaryApprovedByName?: string;
  secretaryApprovedByRole?: RoleType;
  secretaryApprovedAt?: string;
  secretaryApprovalData?: {
    manualNumber?: string;
    category: MemberCategory;
    unitOrTeam?: string;
    reason?: string;
    documentationStatus?: MemberDocumentationStatus;
    missingDocumentsNote?: string;
    reactivateMemberId?: string;
  };
  treasuryValidationStatus?: 'pendente' | 'validado' | 'recusado';
  treasuryValidatedAt?: string;
  treasuryValidatedByUserId?: string;
  treasuryValidatedByName?: string;
  treasuryRejectionReason?: string;
  directorDecision?: 'aprovado' | 'rejeitado';
  directorDecisionByUserId?: string;
  directorDecisionByName?: string;
  directorDecisionByRole?: RoleType;
  directorDecisionAt?: string;
  directorDecisionReason?: string;
  reviewChecklist?: EnrollmentReviewChecklistState;
  reentryFinancialResolution?: {
    mode: ReentryFinancialMode;
    balanceSnapshotInCents?: number;
    creditSnapshotInCents?: number;
    agreementId?: string;
    waiverId?: string;
    installmentsCount?: number;
    frequency?: QuotaAgreementFrequency;
    firstDueDate?: string;
    appliedByUserId?: string;
    appliedByName?: string;
    appliedAt?: string;
    decidedAt?: string;
    decidedByName?: string;
    reason?: string;
  };
}

export type EnrollmentReviewChecklistKey =
  | 'bi_identidade'
  | 'fotografia'
  | 'categoria_idade'
  | 'encarregado_contactos';

export interface EnrollmentReviewChecklistState {
  bi_identidade?: boolean;
  fotografia?: boolean;
  categoria_idade?: boolean;
  encarregado_contactos?: boolean;
  updatedAt?: string;
  updatedByUserId?: string;
  updatedByName?: string;
}

export type ReconfirmationReviewStatus = 'pendente' | 'validado' | 'rejeitado';

export interface ReconfirmationFieldChange {
  field: string;
  label: string;
  beforeValue: string;
  afterValue: string;
}

export interface MemberReconfirmationReviewRequest {
  id: string; // ex: REC-REV-2026-0001
  memberId: string;
  memberManualNumber: string;
  memberName: string;
  memberCategory: MemberCategory;
  periodId?: string;
  status: ReconfirmationReviewStatus;
  submittedAt: string;
  changedFields: ReconfirmationFieldChange[];
  previousSnapshot: {
    fullName: string;
    birthDate: string;
    gender: 'M' | 'F';
    identityCardNumber: string;
    identityCardExpiryDate?: string;
    phone: string;
    email?: string;
    address: string;
    guardianName?: string;
    guardianPhone?: string;
    emergencyName?: string;
    emergencyRelationship?: string;
    emergencyPhone?: string;
    bloodType?: string;
    allergiesOrMedicalNotes?: string;
    investitureDate?: string;
    professionalCourse?: string;
    biDocumentFileName?: string;
    photoDocumentFileName?: string;
  };
  proposedData: {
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
  };
  enrollmentFeePaymentMode?: 'pagar_agora' | 'numerario_presencial' | 'pagar_depois';
  linkedFeeProofId?: string;
  treasuryConditionStatus?:
    | 'regular'
    | 'aguardando_tesouraria'
    | 'liberado_tesouraria'
    | 'dispensado_diretor';
  treasuryConditionNote?: string;
  reviewedByUserId?: string;
  reviewedByName?: string;
  reviewedByRole?: RoleType;
  reviewedAt?: string;
  decisionReason?: string;
}

export interface TeamChatMessage {
  id: string;
  unitId: string;
  unitName: string;
  senderUserId: string;
  senderMemberId?: string;
  senderName: string;
  senderRole: RoleType;
  isTeamLeader?: boolean;
  content: string;
  createdAt: string;
}

export interface TeamTask {
  id: string;
  unitId: string;
  title: string;
  description?: string;
  assignedMemberName?: string;
  dueDate: string;
  status: 'pendente' | 'concluido';
  createdByName: string;
  createdAt: string;
}

export interface TeamNote {
  id: string;
  unitId: string;
  title: string;
  content: string;
  authorName: string;
  createdAt: string;
}

export interface TeamAward {
  id: string;
  unitId: string;
  title: string;
  date: string;
  description?: string;
}

export type EnrollmentCompletionCertificateType = 'inscricao' | 'reconfirmacao';

export interface EnrollmentCompletionCertificate {
  id: string; // ex: CMP-2026-0001
  certificateNumber: string; // ex: CMP-2026-0001
  type: EnrollmentCompletionCertificateType;
  title: string; // "Comprovativo de Inscrição Bem-Sucedida" | "Comprovativo de Reconfirmação Bem-Sucedida"
  memberId: string;
  memberName: string;
  memberManualNumber: string;
  identityCardNumber: string;
  birthDate?: string;
  gender?: 'M' | 'F';
  category: MemberCategory;
  unitOrTeam?: string;
  enrollmentProtocol?: string;
  reconfirmationPeriodId?: string;
  reconfirmationPeriodLabel?: string;
  reconfirmationReviewId?: string;
  feeReceiptNumbers?: string[];
  feePaidAmountInCents?: number;
  isFeeExemptByDirector?: boolean;
  issuedAt: string;
  validatedByUserId?: string;
  validatedByName?: string;
  validatedByRole?: RoleType;
  notes?: string;
}




