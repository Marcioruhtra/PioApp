import React, { useState, useMemo, useEffect } from 'react';
import {
  Wallet,
  Receipt,
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Plus,
  Search,
  Filter,
  FileText,
  Printer,
  Lock,
  Unlock,
  ShieldAlert,
  CreditCard,
  Building2,
  HelpCircle,
  Trash2,
  Eye,
  SlidersHorizontal,
  Edit3,
  Calendar,
  TrendingUp,
  Eraser,
  RotateCcw,
  Upload,
  Download,
  BookOpen,
  Paperclip,
  Users,
  ShieldCheck,
  ArrowLeftRight,
  PieChart,
  Save,
} from 'lucide-react';
import { useClub } from '../../context/ClubContext';
import {
  ExpenseRequest,
  PaymentReceipt,
  TreasuryAccount,
  PaymentMethod,
  OfficialDocument,
  FeeDefinition,
  PaymentProofReport,
  QuotaBillingFrequency,
  MemberCategory,
  EnrollmentCompletionCertificate,
  QuotaAgreementFrequency,
  QuotaPaymentAgreement,
  QuotaExemptionKind,
} from '../../types';
import { formatKz, parseKzToCents } from '../../utils/currency';
import { formatDateAO, formatDateTimeAO, getAngolaCurrentMonth, getAngolaCurrentYear, getMonthNamePT } from '../../utils/date';
import { getMemberTeamLabel, isDirectionMember } from '../../services/accountSyncService';
import {
  DEFAULT_QUOTA_FEE_ID,
  QUOTA_AGREEMENT_FREQUENCY_LABELS,
  QUOTA_EXEMPTION_KIND_LABELS,
  buildAccountLedger,
  calculateClubQuotaTotals,
  calculateMemberQuotaSummary,
  calculateMonthlyReconciliationPreview,
  findMatchingReceiptForProof,
  findMatchingReceiptsForProof,
  generateQuotaInstallmentSchedule,
  getActiveOrProposedAgreementForMember,
  getRubricsCatalogFees,
  getSelectableInstitutionalFees,
  getTodayISODate,
  hasManageQuotaExemptionsPermission,
  isFixedQuotaRubric,
  isFiscalPeriodLocked,
  MemberQuotaSummary,
  resolveDefaultInflowAccount,
  resolveFeeTargetAccount,
  resolveFeeTargetAccountDetail,
  resolveGeneralAccountId,
  resolveQuotaConfig,
  summarizeQuotaAgreement,
} from '../../services/quotaService';
import { MonthlyClosing } from '../../types';
import {
  downloadDocumentFile,
  getDocumentPreviewKind,
  processProofFile,
} from '../../utils/fileUpload';
import { TemporaryLeavesModal } from '../members/TemporaryLeavesModal';
import {
  getPendingTemporaryLeavesCount,
  hasApproveTemporaryLeavePermission,
  hasRequestTemporaryLeavePermission,
} from '../../services/temporaryLeaveService';
import { downloadEnrollmentCompletionCertificatePdf } from '../../utils/officialPdfDownload';
import { Modal } from '../common/Modal';
import { EmptyState } from '../common/EmptyState';
import { PrintDocumentModal } from '../common/PrintDocumentModal';
import { ProofDocumentViewerModal } from '../common/ProofDocumentViewerModal';
import { Base64PdfFrame } from '../common/Base64PdfFrame';
import {
  ROLE_LABELS,
  canAnalyzeReportedReceipts,
  canApproveOrExecuteExpense,
  canRegularizeQuotas,
  canViewMonthlyClosingTab,
} from '../../services/permissionService';

interface TreasuryModuleProps {
  requestedTab?: { tab: string; ts: number } | null;
}

export const TreasuryModule: React.FC<TreasuryModuleProps> = ({ requestedTab }) => {
  const {
    state,
    can,
    currentUser,
    createReceipt,
    cancelReceipt,
    createExpense,
    approveExpense,
    rejectExpense,
    payExpense,
    closeFiscalMonth,
    reopenFiscalMonth,
    createFeeDefinition,
    updateFeeDefinition,
    deleteFeeDefinition,
    createTreasuryAccount,
    deleteTreasuryAccount,
    transferTreasuryFunds,
    updateAccountSplitConfig,
    updateDefaultInflowAccount,
    verifyPaymentProof,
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
    updateViceTreasurerPermissions,
  } = useClub();

  const hasFullTreasuryView = can('treasury', 'VIEW');
  const isViceTreasurer = currentUser.role === 'vice_tesoureiro';
  const isTreasurer = currentUser.role === 'tesoureiro';
  const viceTreasuryConfig = state.settings.viceTreasurerConfig;
  const canManageExemptions = hasManageQuotaExemptionsPermission(
    currentUser.role,
    state.settings.permissionsMatrix
  );
  const canAnalyzeProofs = canAnalyzeReportedReceipts(
    currentUser.role,
    viceTreasuryConfig,
    state.settings.permissionsMatrix
  );
  const canRegularize = canRegularizeQuotas(
    currentUser.role,
    viceTreasuryConfig,
    state.settings.permissionsMatrix
  );
  const canApproveExpense = canApproveOrExecuteExpense(
    currentUser.role,
    'approve',
    state.settings.permissionsMatrix
  );
  const canPayExpense = canApproveOrExecuteExpense(
    currentUser.role,
    'pay',
    state.settings.permissionsMatrix
  );
  const canTransferFunds =
    !isViceTreasurer && (can('treasury', 'TRANSFER_FUNDS') || currentUser.role === 'admin_tecnico');
  const canConfigureAccountSplits =
    !isViceTreasurer && (can('treasury', 'CONFIGURE_ACCOUNT_SPLITS') || currentUser.role === 'admin_tecnico');
  const canConfigureDefaultInflow =
    !isViceTreasurer &&
    (can('treasury', 'EDIT') ||
      can('treasury', 'CONFIGURE_ACCOUNT_SPLITS') ||
      can('treasury', 'CONFIGURE_QUOTAS') ||
      can('treasury', 'CREATE_ACCOUNT') ||
      currentUser.role === 'admin_tecnico');
  const canSeeClosingsTab = canViewMonthlyClosingTab(currentUser.role);
  const canSeeViceTreasuryTab = isViceTreasurer;

  // Separadores da Tesouraria
  const [activeTab, setActiveTab] = useState<
    'overview' | 'quotas' | 'receipts' | 'expenses' | 'closings' | 'proofs' | 'rubrics' | 'vice_treasury'
  >(hasFullTreasuryView ? 'overview' : 'quotas');

  const [proofStatusFilter, setProofStatusFilter] = useState<
    'todos' | 'submetido' | 'confirmado' | 'rejeitado'
  >('todos');
  const [proofSearch, setProofSearch] = useState('');

  useEffect(() => {
    if (!canSeeClosingsTab && activeTab === 'closings') {
      setActiveTab(hasFullTreasuryView ? 'overview' : 'quotas');
    }
    if (!canSeeViceTreasuryTab && activeTab === 'vice_treasury') {
      setActiveTab(hasFullTreasuryView ? 'overview' : 'quotas');
    }
  }, [canSeeClosingsTab, canSeeViceTreasuryTab, activeTab, hasFullTreasuryView]);

  useEffect(() => {
    if (!requestedTab?.tab) return;
    const t = requestedTab.tab;
    if (t === 'quotas') {
      setActiveTab('quotas');
    } else if ((t === 'overview' || t === 'receipts' || t === 'expenses' || t === 'proofs' || t === 'rubrics') && hasFullTreasuryView) {
      setActiveTab(t);
    } else if (t === 'closings' && hasFullTreasuryView && canSeeClosingsTab) {
      setActiveTab('closings');
    } else if (t === 'vice_treasury' && hasFullTreasuryView && canSeeViceTreasuryTab) {
      setActiveTab('vice_treasury');
    }
  }, [requestedTab, hasFullTreasuryView, canSeeClosingsTab, canSeeViceTreasuryTab]);

  // Estados dos Modais
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [isCreateFeeModalOpen, setIsCreateFeeModalOpen] = useState(false);
  const [isCreateAccountModalOpen, setIsCreateAccountModalOpen] = useState(false);
  const [isCloseMonthModalOpen, setIsCloseMonthModalOpen] = useState(false);
  const [isReopenModalOpen, setIsReopenModalOpen] = useState(false);
  const [selectedClosingId, setSelectedClosingId] = useState<string | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [reopenModalError, setReopenModalError] = useState<string | null>(null);
  const [closingModalError, setClosingModalError] = useState<string | null>(null);
  const [verifiedBalanceStrs, setVerifiedBalanceStrs] = useState<Record<string, string>>({});
  const [reconciliationNotes, setReconciliationNotes] = useState('');
  const [expandedClosingIds, setExpandedClosingIds] = useState<Record<string, boolean>>({});
  const [selectedReceiptToCancel, setSelectedReceiptToCancel] = useState<PaymentReceipt | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [printedDocument, setPrintedDocument] = useState<OfficialDocument | null>(null);
  const [accountToDelete, setAccountToDelete] = useState<TreasuryAccount | null>(null);
  const [feeToDelete, setFeeToDelete] = useState<FeeDefinition | null>(null);
  const [paymentModalData, setPaymentModalData] = useState<{
    expenseId: string;
    accountId: string;
    proofFileName?: string;
    proofBase64?: string;
  } | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [isProcessingExpenseFile, setIsProcessingExpenseFile] = useState(false);
  const [viewingExpenseDoc, setViewingExpenseDoc] = useState<{
    title: string;
    subtitle: string;
    fileName: string;
    base64: string;
  } | null>(null);

  // Extrato / Livro-Caixa por conta
  const [ledgerAccount, setLedgerAccount] = useState<TreasuryAccount | null>(null);
  const [ledgerKindFilter, setLedgerKindFilter] = useState<'todos' | 'entrada' | 'saida' | 'anulado'>('todos');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerDateFrom, setLedgerDateFrom] = useState('');
  const [ledgerDateTo, setLedgerDateTo] = useState('');

  // Regularização de quotas em lote
  const [isBatchRegularizeOpen, setIsBatchRegularizeOpen] = useState(false);
  const [batchSelectedMemberIds, setBatchSelectedMemberIds] = useState<string[]>([]);
  const [batchSearch, setBatchSearch] = useState('');
  const [batchTeamFilter, setBatchTeamFilter] = useState('all');
  const [batchAmountMode, setBatchAmountMode] = useState<'debt_balance' | 'fixed_amount'>('debt_balance');
  const [batchFixedAmountStr, setBatchFixedAmountStr] = useState('');
  const [batchPaymentMethod, setBatchPaymentMethod] = useState<PaymentMethod>('numerario');
  const [batchAccountId, setBatchAccountId] = useState(state.accounts[0]?.id || '');
  const [batchPeriodLabel, setBatchPeriodLabel] = useState('');
  const [batchReferenceOrProof, setBatchReferenceOrProof] = useState('');
  const [batchNotes, setBatchNotes] = useState('');
  const [batchRegularizeError, setBatchRegularizeError] = useState<string | null>(null);
  const [rejectModalData, setRejectModalData] = useState<{
    expenseId: string;
    title: string;
    amountInCents: number;
  } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [selectedProofToReject, setSelectedProofToReject] = useState<PaymentProofReport | null>(null);
  const [selectedProofToView, setSelectedProofToView] = useState<PaymentProofReport | null>(null);
  const [proofTargetAccountById, setProofTargetAccountById] = useState<Record<string, string>>({});
  const [proofRejectReason, setProofRejectReason] = useState('');
  const [proofRejectError, setProofRejectError] = useState<string | null>(null);
  const [receiptFormError, setReceiptFormError] = useState<string | null>(null);
  const [expenseFormError, setExpenseFormError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    certificate?: EnrollmentCompletionCertificate;
  } | null>(null);
  const feedbackTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Transferência de Saldos entre Contas e Divisão Percentual (Conta Geral)
  const activeTreasuryAccounts = useMemo(
    () => state.accounts.filter((a) => a.active),
    [state.accounts]
  );
  const resolvedGeneralAccountId = useMemo(
    () => resolveGeneralAccountId(state.accounts, state.settings.accountSplitConfig),
    [state.accounts, state.settings.accountSplitConfig]
  );
  const resolvedDefaultInflowAccount = useMemo(
    () => resolveDefaultInflowAccount(state.accounts, state.settings),
    [state.accounts, state.settings]
  );
  const activeSplitConfig = state.settings.accountSplitConfig;

  const [defaultInflowDraftId, setDefaultInflowDraftId] = useState('');
  useEffect(() => {
    setDefaultInflowDraftId(
      resolvedDefaultInflowAccount?.id || activeTreasuryAccounts[0]?.id || ''
    );
  }, [resolvedDefaultInflowAccount?.id, activeTreasuryAccounts]);

  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferForm, setTransferForm] = useState({
    fromAccountId: '',
    toAccountId: '',
    amountStr: '',
    reason: '',
  });
  const [transferError, setTransferError] = useState<string | null>(null);

  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitGeneralAccountId, setSplitGeneralAccountId] = useState('');
  const [splitPercentageStrs, setSplitPercentageStrs] = useState<Record<string, string>>({});
  const [splitConfigError, setSplitConfigError] = useState<string | null>(null);

  useEffect(() => {
    const cfg = state.settings.accountSplitConfig;
    const generalId = resolveGeneralAccountId(state.accounts, cfg) || activeTreasuryAccounts[0]?.id || '';
    setSplitEnabled(Boolean(cfg?.enabled));
    setSplitGeneralAccountId(generalId);

    const nextMap: Record<string, string> = {};
    if (cfg?.splits && cfg.splits.length > 0) {
      for (const acc of activeTreasuryAccounts) {
        const found = cfg.splits.find((s) => s.accountId === acc.id);
        nextMap[acc.id] = found !== undefined ? String(found.percentage) : '0';
      }
    } else if (activeTreasuryAccounts.length > 0) {
      for (const acc of activeTreasuryAccounts) {
        nextMap[acc.id] = acc.id === generalId ? '100' : '0';
      }
    }
    setSplitPercentageStrs(nextMap);
    setSplitConfigError(null);
  }, [state.settings.accountSplitConfig, state.accounts, activeTreasuryAccounts]);

  const splitTotalPercentage = useMemo(() => {
    return activeTreasuryAccounts.reduce((sum, acc) => {
      const val = Number(String(splitPercentageStrs[acc.id] || '0').replace(',', '.'));
      return sum + (Number.isFinite(val) && val > 0 ? val : 0);
    }, 0);
  }, [activeTreasuryAccounts, splitPercentageStrs]);

  const renderSplitNoticeForAccount = (accountId?: string) => {
    if (
      !accountId ||
      activeTreasuryAccounts.length <= 1 ||
      !activeSplitConfig?.enabled ||
      accountId !== resolvedGeneralAccountId
    ) {
      return null;
    }
    const activeParts = (activeSplitConfig.splits || [])
      .filter((s) => s.percentage > 0)
      .map((s) => {
        const name = state.accounts.find((a) => a.id === s.accountId)?.name || s.accountId;
        return `${name}: ${s.percentage}%`;
      });
    if (activeParts.length === 0) return null;
    return (
      <div className="mt-1.5 p-2 bg-indigo-50 border border-indigo-200 rounded-lg text-[11px] text-indigo-950">
        <strong>Divisão automática da Conta Geral ativa:</strong> o valor entrará repartido em{' '}
        {activeParts.join(' · ')}.
      </div>
    );
  };

  // Estados da Regularização e Configuração de Quotas
  const [quotaSearch, setQuotaSearch] = useState('');
  const [quotaStatusFilter, setQuotaStatusFilter] = useState<
    'all' | 'in_debt' | 'em_atraso' | 'parcial' | 'regularizado' | 'aguardando_reconf'
  >('all');
  const [quotaUnitFilter, setQuotaUnitFilter] = useState<string>('all');
  const [includeInactiveMembersInQuotas, setIncludeInactiveMembersInQuotas] = useState(false);

  // Bolsas, Isenções e Descontos Temporários
  const [isExemptionModalOpen, setIsExemptionModalOpen] = useState(false);
  const [isTemporaryLeavesModalOpen, setIsTemporaryLeavesModalOpen] = useState(false);
  const [exemptionForm, setExemptionForm] = useState<{
    memberId: string;
    kind: QuotaExemptionKind;
    discountPercentStr: string;
    customUnitAmountStr: string;
    startDate: string;
    endDate: string;
    reason: string;
    sponsorName: string;
  }>({
    memberId: '',
    kind: 'bolsa',
    discountPercentStr: '50',
    customUnitAmountStr: '',
    startDate: getTodayISODate(),
    endDate: `${state.settings.currentYear}-12-31`,
    reason: '',
    sponsorName: '',
  });
  const [exemptionFormError, setExemptionFormError] = useState<string | null>(null);
  const [revokingExemptionId, setRevokingExemptionId] = useState<string | null>(null);
  const [revokeExemptionReason, setRevokeExemptionReason] = useState('');

  const [isQuotaConfigModalOpen, setIsQuotaConfigModalOpen] = useState(false);
  const [quotaConfigError, setQuotaConfigError] = useState<string | null>(null);
  const [quotaConfigForm, setQuotaConfigForm] = useState<{
    amountStr: string;
    frequency: QuotaBillingFrequency;
    cycleStartDate: string;
    respectMemberJoinDate: boolean;
    useCategoryOverrides: boolean;
    embaixadorStr: string;
    liderStr: string;
    aspiranteStr: string;
    defaultAccountId: string;
  }>({
    amountStr: '500',
    frequency: 'domingo',
    cycleStartDate: `${state.settings.currentYear}-01-01`,
    respectMemberJoinDate: true,
    useCategoryOverrides: false,
    embaixadorStr: '',
    liderStr: '',
    aspiranteStr: '',
    defaultAccountId: '',
  });

  const [regularizeTarget, setRegularizeTarget] = useState<MemberQuotaSummary | null>(null);
  const [regularizeForm, setRegularizeForm] = useState<{
    amountStr: string;
    paymentMethod: PaymentMethod;
    accountId: string;
    periodLabel: string;
    referenceOrProof: string;
    notes: string;
  }>({
    amountStr: '',
    paymentMethod: 'numerario',
    accountId: state.accounts[0]?.id || '',
    periodLabel: '',
    referenceOrProof: '',
    notes: '',
  });
  const [regularizeError, setRegularizeError] = useState<string | null>(null);
  const [statementTarget, setStatementTarget] = useState<MemberQuotaSummary | null>(null);

  // Acordos de Pagamento Parcelado
  const [agreementFilter, setAgreementFilter] = useState<
    'all' | 'proposto' | 'ativo' | 'concluido' | 'cancelado_rejeitado'
  >('all');
  const [agreementTargetMember, setAgreementTargetMember] = useState<MemberQuotaSummary | null>(null);
  const [agreementForm, setAgreementForm] = useState<{
    installmentsCount: number;
    frequency: QuotaAgreementFrequency;
    firstDueDate: string;
    agreedTotalStr: string;
    notes: string;
  }>({
    installmentsCount: 3,
    frequency: 'mensal',
    firstDueDate: '',
    agreedTotalStr: '',
    notes: '',
  });
  const [agreementFormError, setAgreementFormError] = useState<string | null>(null);
  const [installmentPayTarget, setInstallmentPayTarget] = useState<{
    agreement: QuotaPaymentAgreement;
    installmentId: string;
    installmentNumber: number;
    amountInCents: number;
  } | null>(null);
  const [installmentPayForm, setInstallmentPayForm] = useState<{
    amountStr: string;
    paymentMethod: PaymentMethod;
    accountId: string;
    referenceOrProof: string;
    notes: string;
  }>({
    amountStr: '',
    paymentMethod: 'numerario',
    accountId: '',
    referenceOrProof: '',
    notes: '',
  });
  const [installmentPayError, setInstallmentPayError] = useState<string | null>(null);
  const [agreementDecisionTarget, setAgreementDecisionTarget] = useState<{
    agreement: QuotaPaymentAgreement;
    action: 'reject' | 'cancel';
  } | null>(null);
  const [agreementDecisionReason, setAgreementDecisionReason] = useState('');
  const [agreementDecisionError, setAgreementDecisionError] = useState<string | null>(null);

  // Estados para Zerar Dívida de Quotas
  const [waiveTarget, setWaiveTarget] = useState<MemberQuotaSummary | null>(null);
  const [waiveMode, setWaiveMode] = useState<'full' | 'partial'>('full');
  const [waiveCustomAmountStr, setWaiveCustomAmountStr] = useState('');
  const [waiveReason, setWaiveReason] = useState('');
  const [waiveError, setWaiveError] = useState<string | null>(null);

  const [isBulkWaiveModalOpen, setIsBulkWaiveModalOpen] = useState(false);
  const [bulkWaiveReason, setBulkWaiveReason] = useState('');
  const [bulkWaiveError, setBulkWaiveError] = useState<string | null>(null);

  const [reversingWaiverId, setReversingWaiverId] = useState<string | null>(null);
  const [reverseWaiverReason, setReverseWaiverReason] = useState('');
  const [reverseWaiverError, setReverseWaiverError] = useState<string | null>(null);

  // Edição de Rubricas Financeiras
  const [editingFee, setEditingFee] = useState<FeeDefinition | null>(null);
  const [editFeeForm, setEditFeeForm] = useState({
    title: '',
    amountStr: '',
    active: true,
    accountId: '',
  });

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
      feedbackTimerRef.current = setTimeout(() => setActionFeedback(null), 4000);
    }
  };

  // Formulário de Emissão de Recibo Manual
  const [receiptForm, setReceiptForm] = useState({
    memberId: state.members[0]?.id || '',
    feeDefinitionId: state.fees[0]?.id || DEFAULT_QUOTA_FEE_ID,
    periodLabel: 'Março 2026',
    amountStr: '2500',
    paymentMethod: 'multicaixa_express' as PaymentMethod,
    notes: '',
    customDonorName: '',
    accountId: state.accounts[0]?.id || '',
  });

  // Formulário de Solicitação de Despesa
  const [expenseForm, setExpenseForm] = useState<{
    title: string;
    description: string;
    category: string;
    amountStr: string;
    accountId: string;
    activityId: string;
    invoiceFileName?: string;
    invoiceBase64?: string;
  }>({
    title: '',
    description: '',
    category: 'Material de Instrução',
    amountStr: '',
    accountId: state.accounts.find((a) => a.active)?.id || state.accounts[0]?.id || '',
    activityId: '',
    invoiceFileName: undefined,
    invoiceBase64: undefined,
  });

  // Fecho Mensal e Reconciliação
  const [closingMonth, setClosingMonth] = useState(() => getAngolaCurrentMonth());
  const [closingYear, setClosingYear] = useState(state.settings.currentYear);

  const verifiedBalancesByAccountId = useMemo(() => {
    const result: Record<string, number> = {};
    for (const acc of state.accounts) {
      const raw = verifiedBalanceStrs[acc.id];
      if (raw !== undefined && raw.trim() !== '') {
        const normalized = Number(raw.replace(/\s+/g, '').replace(',', '.'));
        if (!Number.isNaN(normalized) && normalized >= 0) {
          result[acc.id] = Math.round(normalized * 100);
        }
      }
    }
    return result;
  }, [state.accounts, verifiedBalanceStrs]);

  const closingPreview = useMemo(
    () =>
      calculateMonthlyReconciliationPreview({
        receipts: state.receipts,
        expenses: state.expenses,
        accounts: state.accounts,
        paymentProofs: state.paymentProofs,
        year: closingYear,
        month: closingMonth,
        verifiedBalancesByAccountId,
      }),
    [
      state.receipts,
      state.expenses,
      state.accounts,
      state.paymentProofs,
      closingYear,
      closingMonth,
      verifiedBalancesByAccountId,
    ]
  );

  const isSelectedPeriodLocked = useMemo(
    () => isFiscalPeriodLocked(state.monthlyClosings, closingYear, closingMonth),
    [state.monthlyClosings, closingYear, closingMonth]
  );

  const selectedPeriodWasReopened = useMemo(
    () =>
      !isSelectedPeriodLocked &&
      state.monthlyClosings.some(
        (c) => c.year === closingYear && c.month === closingMonth && c.isReopened
      ),
    [state.monthlyClosings, closingYear, closingMonth, isSelectedPeriodLocked]
  );

  const sortedClosings = useMemo(
    () =>
      [...state.monthlyClosings].sort((a, b) => {
        if (b.year !== a.year) return b.year - a.year;
        if (b.month !== a.month) return b.month - a.month;
        return new Date(b.closedAt).getTime() - new Date(a.closedAt).getTime();
      }),
    [state.monthlyClosings]
  );

  const handlePrintClosingReport = (closing: MonthlyClosing) => {
    setPrintedDocument({
      id: `DOC-CLS-${closing.id}`,
      documentNumber: closing.id,
      documentType: 'mapa_financeiro',
      title: `Mapa Financeiro e Reconciliação - ${getMonthNamePT(closing.month)} ${closing.year}`,
      year: closing.year,
      issuedByUserId: closing.closedByUserId || currentUser.id,
      issuedByName: closing.closedByName || currentUser.name,
      issuedByRole: 'tesoureiro',
      issuedAt: closing.closedAt,
      contentData: {
        isMonthlyClosing: true,
        closingId: closing.id,
        month: closing.month,
        year: closing.year,
        periodLabel: `${getMonthNamePT(closing.month)} de ${closing.year}`,
        totalIncomeInCents: closing.totalIncomeInCents,
        totalExpenseInCents: closing.totalExpenseInCents,
        closingBalanceInCents: closing.closingBalanceInCents,
        systemAccountsBalanceInCents:
          closing.systemAccountsBalanceInCents ??
          state.accounts.reduce((s, a) => s + a.currentBalanceInCents, 0),
        reconciledPhysicalBalanceInCents:
          closing.reconciledPhysicalBalanceInCents ??
          closing.systemAccountsBalanceInCents ??
          state.accounts.reduce((s, a) => s + a.currentBalanceInCents, 0),
        varianceInCents: closing.varianceInCents ?? 0,
        reconciliationStatus: closing.reconciliationStatus ?? 'conciliado',
        reconciliationNotes: closing.reconciliationNotes || '',
        accountSnapshots: closing.accountSnapshots || [],
        isReopened: Boolean(closing.isReopened),
      },
      isCancelled: false,
    });
  };

  // Cálculos Gerais em Inteiros (Cêntimos)
  const totalBalanceCents = useMemo(
    () => state.accounts.reduce((acc, curr) => acc + curr.currentBalanceInCents, 0),
    [state.accounts]
  );

  const totalIncomeCents = useMemo(
    () =>
      state.receipts
        .filter((r) => !r.isCancelled && r.status !== 'anulado')
        .reduce((acc, curr) => acc + curr.amountPaidInCents, 0),
    [state.receipts]
  );

  const totalExpenseCents = useMemo(
    () =>
      state.expenses
        .filter((e) => e.status === 'pago')
        .reduce((acc, curr) => acc + curr.amountInCents, 0),
    [state.expenses]
  );

  // Motor de Recálculo Automático de Quotas por Membro
  const activeQuotaConfig = useMemo(
    () => resolveQuotaConfig(state.settings, state.fees),
    [state.settings, state.fees]
  );

  // Rubricas exibidas na aba "Rubricas Financeiras" (exclui a Quota Regular fixa que possui aba própria)
  const rubricFees = useMemo(
    () => getRubricsCatalogFees(state.fees, state.settings),
    [state.fees, state.settings]
  );

  // Opções para o campo "Taxa / Quota Institucional" (exclui quota fixa se Vice-Tesoureiro não tiver permissão)
  const rawSelectableInstitutionalFees = useMemo(
    () => getSelectableInstitutionalFees(state.fees, state.settings),
    [state.fees, state.settings]
  );

  const selectableInstitutionalFees = useMemo(() => {
    if (!isViceTreasurer || canRegularize) return rawSelectableInstitutionalFees;
    return rawSelectableInstitutionalFees.filter(
      (f) => !isFixedQuotaRubric(f, state.settings, state.fees)
    );
  }, [rawSelectableInstitutionalFees, isViceTreasurer, canRegularize, state.settings, state.fees]);

  const todayISO = getTodayISODate();

  const quotaEligibleMembers = useMemo(
    () =>
      state.members.filter((m) =>
        includeInactiveMembersInQuotas ? true : m.status === 'ativo'
      ),
    [state.members, includeInactiveMembersInQuotas]
  );

  const memberQuotaSummaries = useMemo(
    () =>
      quotaEligibleMembers.map((member) =>
        calculateMemberQuotaSummary(
          member,
          activeQuotaConfig,
          state.fees,
          state.receipts,
          todayISO,
          state.quotaWaivers || [],
          state.quotaExemptions || []
        )
      ),
    [
      quotaEligibleMembers,
      activeQuotaConfig,
      state.fees,
      state.receipts,
      todayISO,
      state.quotaWaivers,
      state.quotaExemptions,
    ]
  );

  const clubQuotaTotals = useMemo(
    () => calculateClubQuotaTotals(memberQuotaSummaries),
    [memberQuotaSummaries]
  );

  const quotaAvailableTeams = useMemo(() => {
    const teams = new Set<string>();
    state.members.forEach((m) => {
      if (isDirectionMember(m, state.users)) {
        teams.add('Direção');
      } else if (m.unitOrTeam?.trim()) {
        teams.add(m.unitOrTeam.trim());
      }
    });
    return Array.from(teams).sort((a, b) => a.localeCompare(b));
  }, [state.members, state.users]);

  const filteredQuotaSummaries = useMemo(() => {
    const q = quotaSearch.trim().toLowerCase();
    return memberQuotaSummaries
      .filter((s) => {
        if (quotaStatusFilter === 'in_debt' && s.balanceDueInCents <= 0) return false;
        if (quotaStatusFilter === 'em_atraso' && s.status !== 'em_atraso') return false;
        if (quotaStatusFilter === 'parcial' && s.status !== 'parcial') return false;
        if (
          quotaStatusFilter === 'regularizado' &&
          s.status !== 'regularizado' &&
          s.status !== 'antecipado'
        ) {
          return false;
        }
        if (
          quotaStatusFilter === 'aguardando_reconf' &&
          s.member.reconfirmationTreasuryConditionStatus !== 'aguardando_tesouraria'
        ) {
          return false;
        }

        const memberTeamLabel = getMemberTeamLabel(s.member, state.users);
        if (quotaUnitFilter === '__sem_equipa__' && (s.member.unitOrTeam?.trim() || isDirectionMember(s.member, state.users))) {
          return false;
        }
        if (
          quotaUnitFilter !== 'all' &&
          quotaUnitFilter !== '__sem_equipa__' &&
          memberTeamLabel.toLowerCase() !== quotaUnitFilter.toLowerCase()
        ) {
          return false;
        }

        if (q) {
          const matchName = s.member.fullName.toLowerCase().includes(q);
          const matchNum = (s.member.manualNumber || '').toLowerCase().includes(q);
          const matchTeam = memberTeamLabel.toLowerCase().includes(q);
          if (!matchName && !matchNum && !matchTeam) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (b.balanceDueInCents !== a.balanceDueInCents) {
          return b.balanceDueInCents - a.balanceDueInCents;
        }
        return a.member.fullName.localeCompare(b.member.fullName);
      });
  }, [memberQuotaSummaries, quotaSearch, quotaStatusFilter, quotaUnitFilter]);

  const openQuotaConfigModal = () => {
    const overrides = activeQuotaConfig.categoryAmountsInCents || {};
    const hasOverrides =
      typeof overrides.embaixador === 'number' ||
      typeof overrides.lider === 'number' ||
      typeof overrides.aspirante === 'number';

    setQuotaConfigForm({
      amountStr: String(Math.round(activeQuotaConfig.amountInCents / 100)),
      frequency: activeQuotaConfig.frequency,
      cycleStartDate: activeQuotaConfig.cycleStartDate,
      respectMemberJoinDate: activeQuotaConfig.respectMemberJoinDate,
      useCategoryOverrides: hasOverrides,
      embaixadorStr:
        typeof overrides.embaixador === 'number' ? String(Math.round(overrides.embaixador / 100)) : '',
      liderStr: typeof overrides.lider === 'number' ? String(Math.round(overrides.lider / 100)) : '',
      aspiranteStr:
        typeof overrides.aspirante === 'number' ? String(Math.round(overrides.aspirante / 100)) : '',
      defaultAccountId:
        activeQuotaConfig.defaultAccountId ||
        resolvedDefaultInflowAccount?.id ||
        activeTreasuryAccounts[0]?.id ||
        '',
    });
    setQuotaConfigError(null);
    setIsQuotaConfigModalOpen(true);
  };

  const openRegularizeModal = (summary: MemberQuotaSummary) => {
    const suggestedCents =
      summary.balanceDueInCents > 0 ? summary.balanceDueInCents : summary.unitQuotaInCents;
    const defaultQuotaAcc =
      (activeQuotaConfig.defaultAccountId &&
        state.accounts.some((a) => a.id === activeQuotaConfig.defaultAccountId && a.active)
        ? activeQuotaConfig.defaultAccountId
        : undefined) ||
      resolvedDefaultInflowAccount?.id ||
      state.accounts.find((a) => a.type === 'caixa' && a.active)?.id ||
      state.accounts.find((a) => a.active)?.id ||
      state.accounts[0]?.id ||
      '';

    setRegularizeTarget(summary);
    setRegularizeForm({
      amountStr: String(Math.round(suggestedCents / 100)),
      paymentMethod: 'numerario',
      accountId: defaultQuotaAcc,
      periodLabel:
        summary.balanceDueInCents > 0
          ? `Regularização de ${summary.remainingPeriods} ${
              summary.frequency === 'domingo'
                ? summary.remainingPeriods === 1
                  ? 'domingo'
                  : 'domingos'
                : summary.remainingPeriods === 1
                ? 'mês'
                : 'meses'
            } (${state.settings.currentYear})`
          : `Quota Adiantada (${state.settings.currentYear})`,
      referenceOrProof: '',
      notes: '',
    });
    setRegularizeError(null);
  };

  const openWaiveModal = (summary: MemberQuotaSummary) => {
    setWaiveTarget(summary);
    setWaiveMode('full');
    setWaiveCustomAmountStr(String(Math.round(summary.balanceDueInCents / 100)));
    setWaiveReason('Isenção autorizada pela Direção');
    setWaiveError(null);
  };

  const allQuotaAgreements = state.quotaAgreements || [];
  const proposedAgreementsCount = useMemo(
    () => allQuotaAgreements.filter((ag) => ag.status === 'proposto').length,
    [allQuotaAgreements]
  );
  const overdueAgreementsCount = useMemo(
    () =>
      allQuotaAgreements.filter(
        (ag) => ag.status === 'ativo' && summarizeQuotaAgreement(ag, todayISO).isOverdue
      ).length,
    [allQuotaAgreements, todayISO]
  );
  const filteredQuotaAgreements = useMemo(() => {
    const sorted = allQuotaAgreements
      .slice()
      .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
    return sorted.filter((ag) => {
      if (agreementFilter === 'all') return true;
      if (agreementFilter === 'cancelado_rejeitado') {
        return ag.status === 'cancelado' || ag.status === 'rejeitado';
      }
      return ag.status === agreementFilter;
    });
  }, [allQuotaAgreements, agreementFilter]);

  const openCreateAgreementModal = (summary: MemberQuotaSummary) => {
    setAgreementTargetMember(summary);
    setAgreementForm({
      installmentsCount: 3,
      frequency: 'mensal',
      firstDueDate: todayISO,
      agreedTotalStr: String(Math.max(1, Math.round(summary.balanceDueInCents / 100))),
      notes: '',
    });
    setAgreementFormError(null);
  };

  const openPayInstallmentModal = (
    agreement: QuotaPaymentAgreement,
    inst: QuotaPaymentAgreement['installments'][number]
  ) => {
    const defaultQuotaAcc =
      (activeQuotaConfig.defaultAccountId &&
        state.accounts.some((a) => a.id === activeQuotaConfig.defaultAccountId && a.active)
        ? activeQuotaConfig.defaultAccountId
        : undefined) ||
      resolvedDefaultInflowAccount?.id ||
      state.accounts.find((a) => a.type === 'caixa' && a.active)?.id ||
      state.accounts.find((a) => a.active)?.id ||
      state.accounts[0]?.id ||
      '';
    setInstallmentPayTarget({
      agreement,
      installmentId: inst.id,
      installmentNumber: inst.installmentNumber,
      amountInCents: inst.amountInCents,
    });
    setInstallmentPayForm({
      amountStr: String(Math.max(1, Math.round(inst.amountInCents / 100))),
      paymentMethod: 'numerario',
      accountId: defaultQuotaAcc,
      referenceOrProof: '',
      notes: '',
    });
    setInstallmentPayError(null);
  };

  const filteredInDebtSummaries = useMemo(
    () => filteredQuotaSummaries.filter((s) => s.balanceDueInCents > 0),
    [filteredQuotaSummaries]
  );

  const filteredInDebtTotalCents = useMemo(
    () => filteredInDebtSummaries.reduce((acc, s) => acc + s.balanceDueInCents, 0),
    [filteredInDebtSummaries]
  );

  const liveStatementTarget = useMemo(() => {
    if (!statementTarget) return null;
    return memberQuotaSummaries.find((s) => s.member.id === statementTarget.member.id) || statementTarget;
  }, [statementTarget, memberQuotaSummaries]);

  const selectedFee = selectableInstitutionalFees.find((f) => f.id === receiptForm.feeDefinitionId) || selectableInstitutionalFees[0];
  const isDonation = selectedFee?.category === 'doacao' || selectedFee?.title.toLowerCase().includes('doaç') || selectedFee?.title.toLowerCase().includes('doacao');

  // Emissão de Recibo
  const handleReceiptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setReceiptFormError(null);
    const cents = parseKzToCents(receiptForm.amountStr);
    if (cents <= 0) {
      setReceiptFormError('O valor em Kz deve ser superior a zero.');
      return;
    }

    const targetAccountId = receiptForm.accountId || state.accounts.find(a => a.active)?.id || state.accounts[0]?.id;
    const resolvedFeeId =
      selectableInstitutionalFees.find((f) => f.id === receiptForm.feeDefinitionId)?.id ||
      selectableInstitutionalFees[0]?.id ||
      DEFAULT_QUOTA_FEE_ID;

    const res = createReceipt({
      memberId: receiptForm.memberId === 'CUSTOM' ? '' : receiptForm.memberId,
      feeDefinitionId: resolvedFeeId,
      periodLabel: receiptForm.periodLabel,
      amountPaidInCents: cents,
      paymentMethod: receiptForm.paymentMethod,
      notes: receiptForm.notes || undefined,
      customDonorName: receiptForm.memberId === 'CUSTOM' || isDonation ? receiptForm.customDonorName || undefined : undefined,
      accountId: targetAccountId,
    });

    if (res.success) {
      const resetFee = selectableInstitutionalFees[0];
      const resetAccount = resolveFeeTargetAccount({
        feeDefinitionId: resetFee?.id,
        fees: selectableInstitutionalFees,
        accounts: state.accounts,
        settings: state.settings,
        paymentMethod: 'multicaixa_express',
        fallbackAccountId: resetFee?.accountId,
      });
      // Fecha o modal e limpa o formulário imediatamente
      setIsReceiptModalOpen(false);
      setReceiptFormError(null);
      setReceiptForm({
        memberId: state.members.find((m) => m.status === 'ativo')?.id || state.members[0]?.id || 'CUSTOM',
        feeDefinitionId: resetFee?.id || DEFAULT_QUOTA_FEE_ID,
        periodLabel: `${getMonthNamePT(getAngolaCurrentMonth())} ${state.settings.currentYear || getAngolaCurrentYear()}`,
        amountStr: String(Math.max(1, Math.round((resetFee?.amountInCents || activeQuotaConfig.amountInCents || 50000) / 100))),
        paymentMethod: 'multicaixa_express',
        notes: '',
        customDonorName: '',
        accountId:
          resetAccount?.id ||
          resolvedDefaultInflowAccount?.id ||
          state.accounts.find((a) => a.active)?.id ||
          state.accounts[0]?.id ||
          '',
      });
    } else {
      setReceiptFormError(res.error || 'Erro ao emitir recibo.');
    }
  };

  const openReceiptModal = () => {
    const defaultFee = selectableInstitutionalFees[0];
    const defaultAmountCents =
      defaultFee?.amountInCents || activeQuotaConfig.amountInCents || 50000;
    const defaultFeeAccount = resolveFeeTargetAccount({
      feeDefinitionId: defaultFee?.id,
      fees: selectableInstitutionalFees,
      accounts: state.accounts,
      settings: state.settings,
      paymentMethod: 'multicaixa_express',
      fallbackAccountId: defaultFee?.accountId,
    });
    setReceiptForm({
      memberId: state.members.find((m) => m.status === 'ativo')?.id || state.members[0]?.id || 'CUSTOM',
      feeDefinitionId: defaultFee?.id || DEFAULT_QUOTA_FEE_ID,
      periodLabel: `${getMonthNamePT(getAngolaCurrentMonth())} ${state.settings.currentYear || getAngolaCurrentYear()}`,
      amountStr: String(Math.max(1, Math.round(defaultAmountCents / 100))),
      paymentMethod: 'multicaixa_express',
      notes: '',
      customDonorName: '',
      accountId:
        defaultFeeAccount?.id ||
        resolvedDefaultInflowAccount?.id ||
        state.accounts.find((a) => a.active)?.id ||
        state.accounts[0]?.id ||
        '',
    });
    setReceiptFormError(null);
    setIsReceiptModalOpen(true);
  };

  const openExpenseModal = () => {
    setExpenseForm({
      title: '',
      description: '',
      category: 'Material de Instrução',
      amountStr: '',
      accountId: state.accounts.find((a) => a.active)?.id || state.accounts[0]?.id || '',
      activityId: '',
      invoiceFileName: undefined,
      invoiceBase64: undefined,
    });
    setExpenseFormError(null);
    setIsExpenseModalOpen(true);
  };

  // Solicitação de Despesa
  const handleExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setExpenseFormError(null);
    const cents = parseKzToCents(expenseForm.amountStr);
    if (cents <= 0) {
      setExpenseFormError('Introduza um montante válido superior a zero.');
      return;
    }
    if (!expenseForm.title.trim()) {
      setExpenseFormError('O título da despesa é obrigatório.');
      return;
    }

    const resolvedAccountId =
      expenseForm.accountId ||
      state.accounts.find((a) => a.active)?.id ||
      state.accounts[0]?.id ||
      '';

    const res = createExpense({
      title: expenseForm.title.trim(),
      description: expenseForm.description.trim(),
      category: expenseForm.category,
      amountInCents: cents,
      accountId: resolvedAccountId,
      activityId: expenseForm.activityId || undefined,
      invoiceFileName: expenseForm.invoiceFileName,
      invoiceBase64: expenseForm.invoiceBase64,
    });

    if (res.success) {
      setIsExpenseModalOpen(false);
      setExpenseFormError(null);
      setExpenseForm({
        title: '',
        description: '',
        category: 'Material de Instrução',
        amountStr: '',
        accountId: state.accounts.find((a) => a.active)?.id || state.accounts[0]?.id || '',
        activityId: '',
        invoiceFileName: undefined,
        invoiceBase64: undefined,
      });
    } else {
      setExpenseFormError(res.error || 'Erro ao solicitar despesa.');
    }
  };

  // Anulação de Recibo
  const handleCancelReceiptConfirm = () => {
    if (!selectedReceiptToCancel) return;
    const res = cancelReceipt(selectedReceiptToCancel.id, cancelReason);
    if (res.success) {
      setSelectedReceiptToCancel(null);
      setCancelReason('');
      showFeedback('success', 'Recibo anulado com sucesso.');
    } else {
      showFeedback('error', res.error || 'Erro ao anular recibo.');
    }
  };

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      {actionFeedback && (
        <div
          className={`p-4 rounded-xl border text-xs font-semibold flex flex-wrap items-center justify-between gap-3 shadow-xs transition-all ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span className="flex-1 min-w-0">{actionFeedback.message}</span>
          <div className="flex items-center gap-2 shrink-0">
            {actionFeedback.certificate && actionFeedback.certificate.type !== 'inscricao' && (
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
              className="font-bold ml-1 text-sm hover:opacity-75 cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* Topo do Módulo */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs w-full max-w-full min-w-0">
        <div>
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-blue-900 shrink-0" />
            <h1 className="text-xl font-black text-slate-900 tracking-tight">
              Tesouraria e Gestão Financeira (Kz)
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Controlo de quotas, contas bancárias/caixa, emissão de recibos, pedidos de despesa e fecho fiscal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasFullTreasuryView && can('treasury', 'CREATE') && (
            <button
              onClick={openReceiptModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Emitir Recibo Manual</span>
            </button>
          )}

          {hasFullTreasuryView && (
            <button
              onClick={openExpenseModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Pedir Despesa</span>
            </button>
          )}
        </div>
      </div>

      {/* Cartões de Indicadores Financeiros em Kwanza (Apenas para perfis com leitura financeira geral) */}
      {hasFullTreasuryView && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Disponibilidade Geral</span>
              <Wallet className="w-4 h-4 text-blue-900" />
            </div>
            <div className="text-2xl font-black text-slate-900 tabular-nums">{formatKz(totalBalanceCents)}</div>
            <div className="text-[11px] text-slate-500 mt-1">Saldo somado de todas as contas ativas</div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Receitas Confirmadas</span>
              <ArrowDownRight className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black text-emerald-700 tabular-nums">{formatKz(totalIncomeCents)}</div>
            <div className="text-[11px] text-slate-500 mt-1">{state.receipts.filter((r) => !r.isCancelled).length} recibos válidos</div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Despesas Executadas</span>
              <ArrowUpRight className="w-4 h-4 text-rose-600" />
            </div>
            <div className="text-2xl font-black text-rose-700 tabular-nums">{formatKz(totalExpenseCents)}</div>
            <div className="text-[11px] text-slate-500 mt-1">{state.expenses.filter((e) => e.status === 'pago').length} despesas pagas</div>
          </div>
        </div>
      )}

      {/* Separadores Funcionais da Tesouraria */}
      <div className="flex items-center gap-1 border-b border-slate-200 text-xs overflow-x-auto whitespace-nowrap pb-px w-full max-w-full min-w-0">
        {hasFullTreasuryView && (
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-4 py-2.5 font-semibold transition-colors border-b-2 -mb-px ${
              activeTab === 'overview'
                ? 'border-blue-900 text-blue-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Contas e Balanço
          </button>
        )}
        <button
          onClick={() => setActiveTab('quotas')}
          className={`px-4 py-2.5 font-semibold transition-colors border-b-2 -mb-px flex items-center gap-1.5 ${
            activeTab === 'quotas'
              ? 'border-blue-900 text-blue-900'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <span>Regularização de Quotas</span>
          {clubQuotaTotals.inDebtCount > 0 ? (
            <span className="px-1.5 py-0.5 text-[10px] bg-amber-500 text-white rounded-full font-bold tabular-nums">
              {clubQuotaTotals.inDebtCount}
            </span>
          ) : (
            <span className="px-1.5 py-0.5 text-[10px] bg-emerald-600 text-white rounded-full font-bold tabular-nums">
              100%
            </span>
          )}
        </button>
        {hasFullTreasuryView && (
          <>
            <button
              onClick={() => setActiveTab('receipts')}
              className={`px-4 py-2.5 font-semibold transition-colors border-b-2 -mb-px ${
                activeTab === 'receipts'
                  ? 'border-blue-900 text-blue-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              Recibos Oficiais ({state.receipts.length})
            </button>
            <button
              onClick={() => setActiveTab('proofs')}
              className={`px-4 py-2.5 font-semibold transition-colors border-b-2 -mb-px flex items-center gap-1.5 ${
                activeTab === 'proofs'
                  ? 'border-blue-900 text-blue-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              <span>Comprovativos Reportados</span>
              {state.paymentProofs.filter((p) => p.status === 'submetido').length > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] bg-amber-500 text-white rounded-full font-bold">
                  {state.paymentProofs.filter((p) => p.status === 'submetido').length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('expenses')}
              className={`px-4 py-2.5 font-semibold transition-colors border-b-2 -mb-px ${
                activeTab === 'expenses'
                  ? 'border-blue-900 text-blue-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              Despesas e Aprovações ({state.expenses.length})
            </button>
            <button
              onClick={() => setActiveTab('rubrics')}
              className={`px-4 py-2.5 font-semibold transition-colors border-b-2 -mb-px ${
                activeTab === 'rubrics'
                  ? 'border-blue-900 text-blue-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              Rubricas Financeiras
            </button>
            {canSeeClosingsTab && (
              <button
                onClick={() => setActiveTab('closings')}
                className={`px-4 py-2.5 font-semibold transition-colors border-b-2 -mb-px ${
                  activeTab === 'closings'
                    ? 'border-blue-900 text-blue-900'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                Fecho Mensal e Reconciliação
              </button>
            )}
            {canSeeViceTreasuryTab && (
              <button
                onClick={() => setActiveTab('vice_treasury')}
                className={`px-4 py-2.5 font-semibold transition-colors border-b-2 -mb-px flex items-center gap-1.5 ${
                  activeTab === 'vice_treasury'
                    ? 'border-blue-900 text-blue-900'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Gestão do Vice-Tesoureiro</span>
              </button>
            )}
          </>
        )}
      </div>

      {/* CONTEÚDO 1: Visão Geral de Contas */}
      {activeTab === 'overview' && (
        <div className="space-y-4 w-full max-w-full min-w-0">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden w-full max-w-full min-w-0">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Contas Institucionais do Clube de Embaixadores Pioneiros D'Alvorada
              </h2>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                {canTransferFunds && activeTreasuryAccounts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const first = activeTreasuryAccounts[0]?.id || '';
                      const second =
                        activeTreasuryAccounts.find((a) => a.id !== first)?.id || '';
                      setTransferForm({
                        fromAccountId: first,
                        toAccountId: second,
                        amountStr: '',
                        reason: '',
                      });
                      setTransferError(null);
                      setIsTransferModalOpen(true);
                    }}
                    className="px-3 py-1.5 text-[10px] font-bold bg-emerald-700 text-white rounded shadow-sm hover:bg-emerald-800 flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeftRight size={12} />
                    <span>Transferir Saldos</span>
                  </button>
                )}
                {can('treasury', 'CREATE_ACCOUNT') && (
                  <button
                    onClick={() => setIsCreateAccountModalOpen(true)}
                    className="px-3 py-1.5 text-[10px] font-bold bg-blue-900 text-white rounded shadow-sm hover:bg-blue-800 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus size={12} />
                    <span>Criar Conta</span>
                  </button>
                )}
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {state.accounts.map((acc) => {
                const isGeneral = acc.id === resolvedGeneralAccountId;
                const isDefaultInflow = acc.id === resolvedDefaultInflowAccount?.id;
                return (
                  <div key={acc.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
                        {acc.type === 'banco' ? (
                          <Building2 className="w-5 h-5 text-blue-900" />
                        ) : (
                          <Wallet className="w-5 h-5 text-slate-700" />
                        )}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-xs font-bold text-slate-900">{acc.name}</h3>
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded bg-slate-100 text-slate-600">
                            {acc.type === 'banco' ? 'Banco' : acc.type === 'fundo' ? 'Fundo' : 'Caixa'}
                          </span>
                          {isGeneral && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                              Conta Geral
                            </span>
                          )}
                          {isDefaultInflow && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                              Padrão de Entradas
                            </span>
                          )}
                        </div>
                        {acc.accountNumber && (
                          <p className="text-[11px] font-mono text-slate-500 mt-0.5">{acc.accountNumber}</p>
                        )}
                      </div>
                    </div>

                    <div className="text-left sm:text-right flex items-center justify-between sm:justify-end gap-2 sm:gap-3 w-full sm:w-auto flex-wrap">
                      <div>
                        <div className="text-sm font-black text-slate-900 tabular-nums">{formatKz(acc.currentBalanceInCents)}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">Saldo Atual</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setLedgerAccount(acc);
                          setLedgerKindFilter('todos');
                          setLedgerSearch('');
                          setLedgerDateFrom('');
                          setLedgerDateTo('');
                        }}
                        className="px-2.5 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors border border-blue-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Ver Extrato</span>
                      </button>
                      {can('treasury', 'DELETE_ACCOUNT') && (
                        <button
                          onClick={() => setAccountToDelete(acc)}
                          className="px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 active:bg-rose-200 rounded-md transition-colors border border-rose-200 flex items-center gap-1 shadow-2xs whitespace-nowrap shrink-0"
                          title="Remover Conta"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remover</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Painel de Definição da Conta Padrão para Valores de Entrada */}
          {activeTreasuryAccounts.length > 0 && canConfigureDefaultInflow && (
            <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <ArrowDownRight className="w-4 h-4 text-emerald-700 shrink-0" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                      Onde os Valores de Entrada Devem Estar (Conta Padrão de Entradas)
                    </h3>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Define a conta institucional principal usada por omissão para novas rubricas, recibos e entradas sem rubrica vinculada.
                  </p>
                </div>
                {resolvedDefaultInflowAccount && (
                  <span className="px-2.5 py-1 text-[11px] font-bold rounded-md bg-emerald-50 text-emerald-900 border border-emerald-200 shrink-0">
                    Atual: {resolvedDefaultInflowAccount.name}
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Conta Financeira de Destino Padrão para Entradas
                  </label>
                  <select
                    value={defaultInflowDraftId}
                    onChange={(e) => setDefaultInflowDraftId(e.target.value)}
                    className="w-full p-2.5 text-xs font-semibold border border-slate-200 rounded-lg bg-white focus:ring-1 focus:ring-blue-900"
                  >
                    {activeTreasuryAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.type.toUpperCase()}) · Saldo: {formatKz(acc.currentBalanceInCents)}
                      </option>
                    ))}
                  </select>
                  {renderSplitNoticeForAccount(defaultInflowDraftId)}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (!defaultInflowDraftId) return;
                    const res = updateDefaultInflowAccount(defaultInflowDraftId);
                    if (res.success) {
                      const targetAcc = state.accounts.find((a) => a.id === defaultInflowDraftId);
                      showFeedback(
                        'success',
                        `Conta padrão de entradas definida para "${targetAcc?.name || defaultInflowDraftId}".`
                      );
                    } else {
                      showFeedback('error', res.error || 'Erro ao definir conta padrão de entradas.');
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs cursor-pointer shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Guardar Conta Padrão</span>
                </button>
              </div>
            </div>
          )}

          {/* Painel de Divisão Percentual Automática de Entradas na Conta Geral */}
          {activeTreasuryAccounts.length > 1 && canConfigureAccountSplits && (
            <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <PieChart className="w-4 h-4 text-blue-900 shrink-0" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                      Divisão Percentual de Entradas na Conta Geral
                    </h3>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${
                        splitEnabled
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {splitEnabled ? 'Ativa' : 'Desativada'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Defina como qualquer entrada financeira na Conta Geral será repartida automaticamente entre as contas existentes.
                  </p>
                </div>
                {activeSplitConfig?.updatedAt && (
                  <span className="text-[11px] text-slate-500">
                    Atualizado por <strong>{activeSplitConfig.updatedByName || 'Direção/Tesouraria'}</strong> em{' '}
                    {formatDateTimeAO(activeSplitConfig.updatedAt)}
                  </span>
                )}
              </div>

              {splitConfigError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs">
                  {splitConfigError}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={splitEnabled}
                    onChange={(e) => {
                      setSplitEnabled(e.target.checked);
                      setSplitConfigError(null);
                    }}
                    className="w-4 h-4 text-blue-900 rounded focus:ring-blue-900 cursor-pointer"
                  />
                  <div className="text-xs">
                    <div className="font-bold text-slate-900">
                      Ativar divisão automática nas entradas da Conta Geral
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Quando desativada, 100% do valor entra na conta de destino selecionada.
                    </div>
                  </div>
                </label>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Conta Considerada como Conta Geral
                  </label>
                  <select
                    value={splitGeneralAccountId}
                    onChange={(e) => {
                      setSplitGeneralAccountId(e.target.value);
                      setSplitConfigError(null);
                    }}
                    className="w-full p-2.5 text-xs font-semibold border border-slate-200 rounded-lg bg-white focus:ring-1 focus:ring-blue-900"
                  >
                    {activeTreasuryAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.type.toUpperCase()})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">
                    Percentagens por Conta Financeira
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const count = activeTreasuryAccounts.length;
                        if (count === 0) return;
                        const basePct = Math.floor((10000 / count)) / 100;
                        const distributed: Record<string, string> = {};
                        let running = 0;
                        activeTreasuryAccounts.forEach((acc, i) => {
                          if (i === count - 1) {
                            const lastVal = Math.round((100 - running) * 100) / 100;
                            distributed[acc.id] = String(lastVal);
                          } else {
                            distributed[acc.id] = String(basePct);
                            running += basePct;
                          }
                        });
                        setSplitPercentageStrs(distributed);
                        setSplitConfigError(null);
                      }}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md cursor-pointer"
                    >
                      Distribuir Igualmente
                    </button>
                    <span
                      className={`px-2.5 py-1 text-[11px] font-black rounded-md tabular-nums ${
                        Math.abs(splitTotalPercentage - 100) <= 0.05
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      Soma: {splitTotalPercentage.toFixed(2).replace(/\.00$/, '')}% / 100%
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {activeTreasuryAccounts.map((acc) => (
                    <div
                      key={acc.id}
                      className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{acc.name}</div>
                        <div className="text-[10px] text-slate-500">
                          {acc.type.toUpperCase()}
                          {acc.id === splitGeneralAccountId ? ' · Conta Geral' : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.01"
                          value={splitPercentageStrs[acc.id] ?? '0'}
                          onChange={(e) => {
                            setSplitPercentageStrs((prev) => ({
                              ...prev,
                              [acc.id]: e.target.value,
                            }));
                            setSplitConfigError(null);
                          }}
                          className="w-20 p-1.5 text-right text-xs font-bold border border-slate-300 rounded bg-white tabular-nums focus:ring-1 focus:ring-blue-900"
                        />
                        <span className="text-xs font-bold text-slate-600">%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setSplitConfigError(null);
                    const splits = activeTreasuryAccounts.map((acc) => ({
                      accountId: acc.id,
                      percentage: Math.max(
                        0,
                        Number(String(splitPercentageStrs[acc.id] || '0').replace(',', '.')) || 0
                      ),
                    }));
                    const res = updateAccountSplitConfig({
                      enabled: splitEnabled,
                      generalAccountId: splitGeneralAccountId,
                      splits,
                    });
                    if (res.success) {
                      showFeedback(
                        'success',
                        splitEnabled
                          ? 'Divisão percentual das entradas na Conta Geral guardada com sucesso.'
                          : 'Divisão percentual automática desativada com sucesso.'
                      );
                    } else {
                      setSplitConfigError(res.error || 'Erro ao guardar divisão percentual.');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Guardar Configuração de Divisão</span>
                </button>
              </div>
            </div>
          )}

          {/* Histórico de Transferências entre Contas */}
          {(state.accountTransfers || []).length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-4 sm:px-6 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ArrowLeftRight className="w-4 h-4 text-emerald-700" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Transferências de Saldo entre Contas ({(state.accountTransfers || []).length})
                  </h3>
                </div>
              </div>
              <div className="divide-y divide-slate-100">
                {(state.accountTransfers || []).slice(0, 10).map((trf) => (
                  <div
                    key={trf.id}
                    className="px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50/70"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 bg-slate-100 text-slate-700 rounded">
                          {trf.id}
                        </span>
                        <span className="font-bold text-slate-900">
                          {trf.fromAccountName} → {trf.toAccountName}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Motivo: {trf.reason} · Por <strong>{trf.transferredByName}</strong> em{' '}
                        {formatDateTimeAO(trf.transferredAt)}
                      </div>
                    </div>
                    <div className="font-mono font-black text-blue-950 text-sm tabular-nums shrink-0">
                      {formatKz(trf.amountInCents)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {isTreasurer && (
            <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-900 shrink-0" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Delegação de Competências — Vice-Tesoureiro
                  </h3>
                </div>
                {viceTreasuryConfig?.updatedAt && (
                  <span className="text-[11px] text-slate-500">
                    Atualizado por <strong>{viceTreasuryConfig.updatedByName || 'Tesoureiro'}</strong> em{' '}
                    {formatDateTimeAO(viceTreasuryConfig.updatedAt)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">Analisar Comprovativos Reportados</span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${
                          viceTreasuryConfig?.allowAnalyzeReportedReceipts
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {viceTreasuryConfig?.allowAnalyzeReportedReceipts ? 'Permitido' : 'Bloqueado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Permite validar ou rejeitar comprovativos submetidos pelos membros.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextValue = !viceTreasuryConfig?.allowAnalyzeReportedReceipts;
                      const res = updateViceTreasurerPermissions({
                        allowAnalyzeReportedReceipts: nextValue,
                      });
                      if (res.success) {
                        showFeedback(
                          'success',
                          nextValue
                            ? 'Permissão concedida: o Vice-Tesoureiro pode agora analisar comprovativos reportados.'
                            : 'Permissão revogada: análise de comprovativos reportados bloqueada ao Vice-Tesoureiro.'
                        );
                      } else {
                        showFeedback('error', res.error || 'Erro ao atualizar permissão.');
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      viceTreasuryConfig?.allowAnalyzeReportedReceipts
                        ? 'bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200'
                        : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                    }`}
                  >
                    {viceTreasuryConfig?.allowAnalyzeReportedReceipts ? 'Revogar' : 'Permitir'}
                  </button>
                </div>

                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">Regularizar Quotas de Membros</span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${
                          viceTreasuryConfig?.allowRegularizeQuotas
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {viceTreasuryConfig?.allowRegularizeQuotas ? 'Permitido' : 'Bloqueado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Permite regularizar quotas individuais ou em lote e emitir recibos de quota fixa.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextValue = !viceTreasuryConfig?.allowRegularizeQuotas;
                      const res = updateViceTreasurerPermissions({
                        allowRegularizeQuotas: nextValue,
                      });
                      if (res.success) {
                        showFeedback(
                          'success',
                          nextValue
                            ? 'Permissão concedida: o Vice-Tesoureiro pode agora regularizar quotas.'
                            : 'Permissão revogada: regularização de quotas bloqueada ao Vice-Tesoureiro.'
                        );
                      } else {
                        showFeedback('error', res.error || 'Erro ao atualizar permissão.');
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      viceTreasuryConfig?.allowRegularizeQuotas
                        ? 'bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200'
                        : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                    }`}
                  >
                    {viceTreasuryConfig?.allowRegularizeQuotas ? 'Revogar' : 'Permitir'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* CONTEÚDO 1.5: Regularização de Quotas (Recálculo Automático por Domingo / Ciclo) */}
      {activeTab === 'quotas' && (
        <div className="space-y-4 w-full max-w-full min-w-0">
          {/* Painel da Regra Ativa de Quota */}
          <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200 text-blue-950 text-xs font-extrabold">
                  <Calendar className="w-3.5 h-3.5 text-blue-800" />
                  <span>
                    Quota Atual: {formatKz(activeQuotaConfig.amountInCents)} /{' '}
                    {activeQuotaConfig.frequency === 'domingo' ? 'Cada Domingo' : 'Mês'}
                  </span>
                </span>
                <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                  Início do Ciclo: {formatDateAO(activeQuotaConfig.cycleStartDate)}
                </span>
                {activeQuotaConfig.respectMemberJoinDate && (
                  <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                    Respeita data de admissão
                  </span>
                )}
                {(activeQuotaConfig.defaultAccountName || resolvedDefaultInflowAccount?.name) && (
                  <span className="text-[11px] font-bold text-indigo-900 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded">
                    Alocação das Quotas: {activeQuotaConfig.defaultAccountName || resolvedDefaultInflowAccount?.name}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600">
                Cada {activeQuotaConfig.frequency === 'domingo' ? 'domingo' : 'mês'} decorrido no ciclo é automaticamente somado ao valor devido por membro e confrontado com os recibos confirmados de quotas.
                {activeQuotaConfig.updatedByName && activeQuotaConfig.updatedAt && (
                  <span className="text-slate-500">
                    {' '}
                    · Definida por <strong>{activeQuotaConfig.updatedByName}</strong> em{' '}
                    {formatDateAO(activeQuotaConfig.updatedAt)}.
                  </span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canRegularize && (
                <button
                  type="button"
                  onClick={() => {
                    const pendingIds = filteredInDebtSummaries.map((s) => s.member.id);
                    setBatchSelectedMemberIds(pendingIds);
                    setBatchSearch('');
                    setBatchTeamFilter('all');
                    setBatchAmountMode('debt_balance');
                    setBatchFixedAmountStr(String(Math.round(activeQuotaConfig.amountInCents / 100)));
                    setBatchPaymentMethod('numerario');
                    setBatchAccountId(
                      (activeQuotaConfig.defaultAccountId &&
                        state.accounts.some(
                          (a) => a.id === activeQuotaConfig.defaultAccountId && a.active
                        )
                        ? activeQuotaConfig.defaultAccountId
                        : undefined) ||
                        resolvedDefaultInflowAccount?.id ||
                        state.accounts.find((a) => a.type === 'caixa' && a.active)?.id ||
                        state.accounts.find((a) => a.active)?.id ||
                        state.accounts[0]?.id ||
                        ''
                    );
                    setBatchPeriodLabel(
                      `Regularização em Lote (${activeQuotaConfig.frequency === 'domingo' ? 'Domingos' : 'Mensal'} ${state.settings.currentYear})`
                    );
                    setBatchReferenceOrProof('');
                    setBatchNotes('');
                    setBatchRegularizeError(null);
                    setIsBatchRegularizeOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Regularizar em Lote</span>
                </button>
              )}

              {can('treasury', 'WAIVE_QUOTA_DEBT') && filteredInDebtSummaries.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setBulkWaiveReason('Isenção / regularização global autorizada pela Direção');
                    setBulkWaiveError(null);
                    setIsBulkWaiveModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Zerar Dívidas ({filteredInDebtSummaries.length})</span>
                </button>
              )}

              {canManageExemptions && (
                <button
                  type="button"
                  onClick={() => {
                    setExemptionForm({
                      memberId: quotaEligibleMembers[0]?.id || '',
                      kind: 'bolsa',
                      discountPercentStr: '50',
                      customUnitAmountStr: '',
                      startDate: todayISO,
                      endDate: `${state.settings.currentYear}-12-31`,
                      reason: '',
                      sponsorName: '',
                    });
                    setExemptionFormError(null);
                    setIsExemptionModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Bolsas & Isenções ({(state.quotaExemptions || []).filter((e) => e.status === 'ativa').length})</span>
                </button>
              )}

              {(hasApproveTemporaryLeavePermission(currentUser.role, state.settings.permissionsMatrix) ||
                hasRequestTemporaryLeavePermission(currentUser.role, state.settings.permissionsMatrix)) && (
                <button
                  type="button"
                  onClick={() => setIsTemporaryLeavesModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5 text-blue-900" />
                  <span>Licenças Temporárias</span>
                  {getPendingTemporaryLeavesCount(state.temporaryLeaves) > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-600 text-white tabular-nums">
                      {getPendingTemporaryLeavesCount(state.temporaryLeaves)}
                    </span>
                  )}
                </button>
              )}

              {can('treasury', 'CONFIGURE_QUOTAS') ? (
                <button
                  type="button"
                  onClick={openQuotaConfigModal}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Definir / Alterar Valor da Quota</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-3 py-2 text-[11px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 rounded-lg whitespace-nowrap shrink-0">
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                  <span>Valor definido pela Tesouraria / Direção</span>
                </div>
              )}
            </div>
          </div>

          {isTreasurer && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-slate-700">
                <ShieldCheck className="w-4 h-4 text-blue-900 shrink-0" />
                <span>
                  Delegação ao <strong>Vice-Tesoureiro</strong> (Regularização de Quotas):{' '}
                  <strong
                    className={
                      viceTreasuryConfig?.allowRegularizeQuotas ? 'text-emerald-700' : 'text-slate-700'
                    }
                  >
                    {viceTreasuryConfig?.allowRegularizeQuotas ? 'Permitido' : 'Bloqueado'}
                  </strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const nextValue = !viceTreasuryConfig?.allowRegularizeQuotas;
                  const res = updateViceTreasurerPermissions({
                    allowRegularizeQuotas: nextValue,
                  });
                  if (res.success) {
                    showFeedback(
                      'success',
                      nextValue
                        ? 'Permissão concedida: o Vice-Tesoureiro pode agora regularizar quotas.'
                        : 'Permissão revogada: regularização de quotas bloqueada ao Vice-Tesoureiro.'
                    );
                  } else {
                    showFeedback('error', res.error || 'Erro ao atualizar permissão.');
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors self-start sm:self-auto shrink-0 cursor-pointer ${
                  viceTreasuryConfig?.allowRegularizeQuotas
                    ? 'bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200'
                    : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                }`}
              >
                {viceTreasuryConfig?.allowRegularizeQuotas
                  ? 'Revogar Regularização ao Vice-Tesoureiro'
                  : 'Permitir Regularização ao Vice-Tesoureiro'}
              </button>
            </div>
          )}

          {isViceTreasurer && !canRegularize && (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                A <strong>regularização de quotas</strong> (individual e em lote) encontra-se bloqueada para o Vice-Tesoureiro até que o <strong>Tesoureiro</strong> conceda permissão prévia.
              </span>
            </div>
          )}

          {/* Indicadores de Recálculo Global de Quotas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total Esperado ({clubQuotaTotals.totalMembers} membros)
              </div>
              <div className="text-lg font-black text-slate-900 mt-1 tabular-nums">
                {formatKz(clubQuotaTotals.totalDueInCents)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {clubQuotaTotals.totalWaivedInCents > 0
                  ? `Dívidas zeradas: ${formatKz(clubQuotaTotals.totalWaivedInCents)}`
                  : `Recalculado até hoje (${formatDateAO(todayISO)})`}
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total Já Pago em Quotas
              </div>
              <div className="text-lg font-black text-emerald-700 mt-1 tabular-nums">
                {formatKz(clubQuotaTotals.totalPaidInCents)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Soma de recibos válidos de quota
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Saldo por Regularizar
              </div>
              <div className="text-lg font-black text-rose-700 mt-1 tabular-nums">
                {formatKz(clubQuotaTotals.totalBalanceDueInCents)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {clubQuotaTotals.inDebtCount} {clubQuotaTotals.inDebtCount === 1 ? 'membro pendente' : 'membros pendentes'}
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <span>Taxa de Conformidade</span>
                <TrendingUp className="w-3.5 h-3.5 text-blue-900" />
              </div>
              <div className="text-lg font-black text-blue-900 mt-1 tabular-nums">
                {clubQuotaTotals.complianceRatePercent}%
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {clubQuotaTotals.regularizedCount} de {clubQuotaTotals.totalMembers} em dia
              </div>
            </div>
          </div>

          {/* Acordos de Pagamento Parcelado */}
          {(allQuotaAgreements.length > 0 || proposedAgreementsCount > 0) && (
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Acordos de Pagamento Parcelado ({allQuotaAgreements.length})
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {proposedAgreementsCount > 0
                      ? `${proposedAgreementsCount} proposta(s) aguardando aprovação`
                      : 'Sem propostas pendentes'}
                    {overdueAgreementsCount > 0 && ` · ${overdueAgreementsCount} acordo(s) com parcela em atraso`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg text-[11px]">
                  {[
                    { id: 'all', label: `Todos (${allQuotaAgreements.length})` },
                    { id: 'proposto', label: `Propostas (${proposedAgreementsCount})` },
                    {
                      id: 'ativo',
                      label: `Ativos (${allQuotaAgreements.filter((a) => a.status === 'ativo').length})`,
                    },
                    {
                      id: 'concluido',
                      label: `Concluídos (${allQuotaAgreements.filter((a) => a.status === 'concluido').length})`,
                    },
                    { id: 'cancelado_rejeitado', label: 'Recusados / Cancelados' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setAgreementFilter(tab.id as any)}
                      className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        agreementFilter === tab.id
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredQuotaAgreements.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  Nenhum acordo de parcelamento nesta categoria.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {filteredQuotaAgreements.map((ag) => {
                    const agSum = summarizeQuotaAgreement(ag, todayISO);
                    const nextInst = agSum.nextPendingInstallment;
                    return (
                      <div
                        key={ag.id}
                        className="p-3.5 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-bold text-slate-900">{ag.memberName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-slate-600">{ag.id}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`font-semibold ${
                                ag.status === 'proposto'
                                  ? 'text-amber-800'
                                  : ag.status === 'concluido'
                                  ? 'text-emerald-700'
                                  : agSum.isOverdue
                                  ? 'text-rose-700'
                                  : ag.status === 'ativo'
                                  ? 'text-blue-900'
                                  : 'text-slate-500'
                              }`}
                            >
                              {ag.status === 'proposto'
                                ? 'Proposta Pendente'
                                : ag.status === 'concluido'
                                ? 'Concluído'
                                : ag.status === 'ativo'
                                ? agSum.isOverdue
                                  ? `Ativo · ${agSum.overdueCount} em atraso`
                                  : 'Ativo'
                                : ag.status === 'rejeitado'
                                ? 'Recusado'
                                : 'Cancelado'}
                            </span>
                          </div>

                          <div className="text-[11px] text-slate-600 tabular-nums flex flex-wrap items-center gap-x-2">
                            <span>
                              Plano: <strong>{ag.installmentsCount}x</strong> ({QUOTA_AGREEMENT_FREQUENCY_LABELS[ag.frequency]})
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Total Acordado: <strong>{formatKz(ag.agreedTotalInCents)}</strong>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Pagas: <strong>{agSum.paidCount}/{agSum.totalCount}</strong> ({agSum.progressPercent}%)
                            </span>
                            {nextInst && ag.status === 'ativo' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  Próx.: Parcela #{nextInst.installmentNumber} ({formatKz(nextInst.amountInCents)} · venc. {formatDateAO(nextInst.dueDate)})
                                </span>
                              </>
                            )}
                          </div>

                          {ag.notes && (
                            <p className="text-[11px] text-slate-500">Nota: {ag.notes}</p>
                          )}
                          {(ag.rejectionReason || ag.cancellationReason) && (
                            <p className="text-[11px] text-rose-700">
                              Motivo: {ag.rejectionReason || ag.cancellationReason}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {ag.status === 'proposto' && canRegularize && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  const res = approveQuotaAgreementProposal(ag.id);
                                  if (res.success) {
                                    showFeedback(
                                      'success',
                                      `Acordo ${ag.id} de ${ag.memberName} aprovado e ativado.`
                                    );
                                  } else {
                                    showFeedback('error', res.error || 'Erro ao aprovar acordo.');
                                  }
                                }}
                                className="px-2.5 py-1.5 text-[11px] font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md whitespace-nowrap cursor-pointer"
                              >
                                Aprovar Proposta
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAgreementDecisionTarget({ agreement: ag, action: 'reject' });
                                  setAgreementDecisionReason('');
                                  setAgreementDecisionError(null);
                                }}
                                className="px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md whitespace-nowrap cursor-pointer"
                              >
                                Recusar
                              </button>
                            </>
                          )}

                          {ag.status === 'ativo' && nextInst && canRegularize && (
                            <button
                              type="button"
                              onClick={() => openPayInstallmentModal(ag, nextInst)}
                              className="px-2.5 py-1.5 text-[11px] font-bold bg-blue-900 hover:bg-blue-800 text-white rounded-md whitespace-nowrap cursor-pointer"
                            >
                              Receber Parcela #{nextInst.installmentNumber}
                            </button>
                          )}

                          {(ag.status === 'proposto' || ag.status === 'ativo') && canRegularize && ag.status !== 'proposto' && (
                            <button
                              type="button"
                              onClick={() => {
                                setAgreementDecisionTarget({ agreement: ag, action: 'cancel' });
                                setAgreementDecisionReason('');
                                setAgreementDecisionError(null);
                              }}
                              className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap cursor-pointer"
                            >
                              Cancelar Acordo
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Filtros e Pesquisa */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={quotaSearch}
                  onChange={(e) => setQuotaSearch(e.target.value)}
                  placeholder="Pesquisar membro, nº ou equipa..."
                  className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-900"
                />
              </div>

              <select
                value={quotaStatusFilter}
                onChange={(e) => setQuotaStatusFilter(e.target.value as any)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:ring-1 focus:ring-blue-900"
              >
                <option value="all">Todas as Situações ({memberQuotaSummaries.length})</option>
                <option value="in_debt">Com Saldo em Dívida ({clubQuotaTotals.inDebtCount})</option>
                <option value="em_atraso">Em Atraso - Sem Pagamentos ({clubQuotaTotals.overdueCount})</option>
                <option value="parcial">Pagamento Parcial ({clubQuotaTotals.partialCount})</option>
                <option value="regularizado">Regularizados / Antecipados ({clubQuotaTotals.regularizedCount})</option>
                <option value="aguardando_reconf">
                  Reconfirmação Condicionada ({memberQuotaSummaries.filter((s) => s.member.reconfirmationTreasuryConditionStatus === 'aguardando_tesouraria').length})
                </option>
              </select>

              <select
                value={quotaUnitFilter}
                onChange={(e) => setQuotaUnitFilter(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:ring-1 focus:ring-blue-900"
              >
                <option value="all">Todas as Equipas</option>
                <option value="__sem_equipa__">Sem Equipa</option>
                {quotaAvailableTeams.map((team) => (
                  <option key={team} value={team}>
                    {team}
                  </option>
                ))}
              </select>

              <label className="flex items-center gap-2 text-xs text-slate-700 px-2 py-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeInactiveMembersInQuotas}
                  onChange={(e) => setIncludeInactiveMembersInQuotas(e.target.checked)}
                  className="rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                />
                <span>Incluir inativos/arquivados</span>
              </label>
            </div>

            {/* Tabela de Quotas por Membro */}
            {filteredQuotaSummaries.length === 0 ? (
              <EmptyState
                icon={Wallet}
                title="Nenhum membro encontrado"
                description="Ajuste os filtros de pesquisa ou cadastre membros ativos para calcular as quotas."
              />
            ) : (
              <div className="overflow-x-auto w-full max-w-full min-w-0 border-t border-slate-100 pt-2">
                <table className="w-full min-w-[880px] text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
                      <th className="py-3 px-3">Membro / Equipa</th>
                      <th className="py-3 px-3">Regime / Períodos</th>
                      <th className="py-3 px-3">Total Devido</th>
                      <th className="py-3 px-3">Já Pago & Progresso</th>
                      <th className="py-3 px-3">Saldo / Crédito</th>
                      <th className="py-3 px-3">Situação</th>
                      <th className="py-3 px-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {filteredQuotaSummaries.map((s) => {
                      const periodNoun =
                        s.frequency === 'domingo'
                          ? s.periodsCharged === 1
                            ? 'domingo'
                            : 'domingos'
                          : s.periodsCharged === 1
                          ? 'mês'
                          : 'meses';

                      return (
                        <tr key={s.member.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-3">
                            <div className="font-bold text-slate-900">{s.member.fullName}</div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono font-semibold text-slate-700">
                                {s.member.manualNumber}
                              </span>
                              <span>·</span>
                              <span>{getMemberTeamLabel(s.member, state.users)}</span>
                              <span>·</span>
                              <span className="capitalize">{s.member.category}</span>
                            </div>
                          </td>

                          <td className="py-3 px-3">
                            <div className="font-semibold text-slate-800">
                              {s.periodsCharged} {periodNoun}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {formatKz(s.unitQuotaInCents)} /{' '}
                              {s.frequency === 'domingo' ? 'domingo' : 'mês'}
                            </div>
                          </td>

                          <td className="py-3 px-3">
                            <div className="font-bold text-slate-900 tabular-nums">
                              {formatKz(s.totalDueInCents)}
                            </div>
                            {s.totalWaivedInCents > 0 && (
                              <div className="text-[10px] text-amber-800 mt-0.5 tabular-nums">
                                Bruto {formatKz(s.grossDueInCents)} · Zerado -{formatKz(s.totalWaivedInCents)}
                              </div>
                            )}
                            {s.totalExemptionDiscountInCents > 0 && s.activeExemption && (
                              <div className="text-[10px] text-blue-800 mt-0.5 tabular-nums">
                                {QUOTA_EXEMPTION_KIND_LABELS[s.activeExemption.kind]} -{formatKz(s.totalExemptionDiscountInCents)}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 min-w-[180px]">
                            <div className="flex items-center justify-between text-[11px] mb-1">
                              <span className="font-bold text-emerald-700">
                                {formatKz(s.totalPaidInCents)}
                              </span>
                              <span className="text-slate-500 font-medium">{s.progressPercent}%</span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  s.status === 'regularizado' || s.status === 'antecipado'
                                    ? 'bg-emerald-600'
                                    : s.status === 'parcial'
                                    ? 'bg-amber-500'
                                    : 'bg-rose-500'
                                }`}
                                style={{ width: `${s.progressPercent}%` }}
                              />
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Equiv. {s.paidPeriodsEquivalent} de {s.periodsCharged}{' '}
                              {s.frequency === 'domingo' ? 'dom.' : 'm.'}
                            </div>
                          </td>

                          <td className="py-3 px-3">
                            {s.balanceDueInCents > 0 ? (
                              <div>
                                <div className="font-black text-rose-700">
                                  -{formatKz(s.balanceDueInCents)}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  Falta(m) {s.remainingPeriods}{' '}
                                  {s.frequency === 'domingo'
                                    ? s.remainingPeriods === 1
                                      ? 'domingo'
                                      : 'domingos'
                                    : s.remainingPeriods === 1
                                    ? 'mês'
                                    : 'meses'}
                                </div>
                              </div>
                            ) : s.creditInCents > 0 ? (
                              <div>
                                <div className="font-black text-blue-800">
                                  +{formatKz(s.creditInCents)}
                                </div>
                                <div className="text-[10px] text-blue-700">Crédito antecipado</div>
                              </div>
                            ) : (
                              <span className="font-bold text-emerald-700">0,00 Kz</span>
                            )}
                          </td>

                          <td className="py-3 px-3">
                            {s.status === 'antecipado' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 text-blue-800 border border-blue-200">
                                <CheckCircle2 className="w-3 h-3" />
                                Antecipado
                              </span>
                            )}
                            {s.status === 'regularizado' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 text-emerald-800 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3" />
                                Regularizado
                              </span>
                            )}
                            {s.status === 'parcial' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-50 text-amber-800 border border-amber-200">
                                <Clock className="w-3 h-3" />
                                Parcial
                              </span>
                            )}
                            {s.status === 'em_atraso' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-50 text-rose-800 border border-rose-200">
                                <AlertTriangle className="w-3 h-3" />
                                Em Atraso
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3 text-right">
                            <div className="inline-flex items-center gap-1.5 justify-end flex-nowrap">
                              <button
                                type="button"
                                onClick={() => setStatementTarget(s)}
                                className="p-1.5 text-slate-500 hover:text-blue-900 bg-slate-100 hover:bg-blue-50 rounded-md transition-colors shrink-0"
                                title="Ver Extrato de Quotas"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {canRegularize && (
                                <button
                                  type="button"
                                  onClick={() => openRegularizeModal(s)}
                                  className={`px-2.5 py-1.5 text-[11px] font-bold rounded-md shadow-2xs transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                                    s.balanceDueInCents > 0
                                      ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                                      : 'bg-slate-800 hover:bg-slate-700 text-white'
                                  }`}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>{s.balanceDueInCents > 0 ? 'Regularizar' : 'Adiantar'}</span>
                                </button>
                              )}
                              {canRegularize &&
                                s.balanceDueInCents > 0 &&
                                !getActiveOrProposedAgreementForMember(allQuotaAgreements, s.member.id) && (
                                  <button
                                    type="button"
                                    onClick={() => openCreateAgreementModal(s)}
                                    className="px-2.5 py-1.5 text-[11px] font-semibold rounded-md border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-900 transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                                    title="Criar acordo de pagamento parcelado para esta dívida"
                                  >
                                    <Calendar className="w-3.5 h-3.5" />
                                    <span>Parcelar</span>
                                  </button>
                                )}
                              {can('treasury', 'WAIVE_QUOTA_DEBT') && s.balanceDueInCents > 0 && (
                                <button
                                  type="button"
                                  onClick={() => openWaiveModal(s)}
                                  className="px-2.5 py-1.5 text-[11px] font-bold rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                                  title="Zerar dívida de quotas deste membro"
                                >
                                  <Eraser className="w-3.5 h-3.5" />
                                  <span>Zerar Dívida</span>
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

      {/* CONTEÚDO 2: Recibos Emitidos */}
      {activeTab === 'receipts' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden w-full max-w-full min-w-0">
          <div className="overflow-x-auto w-full max-w-full min-w-0">
            <table className="w-full min-w-[750px] text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Número do Recibo</th>
                  <th className="py-3 px-4">Membro</th>
                  <th className="py-3 px-4">Conceito / Período</th>
                  <th className="py-3 px-4">Método</th>
                  <th className="py-3 px-4">Valor em Kz</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {state.receipts.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                      {r.receiptNumber}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {r.memberName}
                    </td>
                    <td className="py-3 px-4">
                      <div>{r.feeTitle}</div>
                      <div className="text-[10px] text-slate-500">{r.periodLabel}</div>
                      {(() => {
                        const linkedAct = r.activityId
                          ? state.activities.find((a) => a.id === r.activityId)
                          : state.activities.find(
                              (a) => a.feeDefinitionId && a.feeDefinitionId === r.feeDefinitionId
                            );
                        if (!linkedAct) return null;
                        return (
                          <div className="text-[10px] font-semibold text-blue-800 mt-0.5">
                            Atividade: {linkedAct.title}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-3 px-4 capitalize text-[11px]">
                      {r.paymentMethod.replace('_', ' ')}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {formatKz(r.amountPaidInCents)}
                    </td>
                    <td className="py-3 px-4">
                      {r.isCancelled ? (
                        <span className="text-[10px] font-bold text-rose-700 uppercase">Anulado</span>
                      ) : (
                        <span className="text-[10px] font-bold text-emerald-700 uppercase">Confirmado</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        {(() => {
                          const matchingProof = state.paymentProofs.find(
                            (p) => (r.referenceOrProof && (p.referenceCode === r.referenceOrProof || p.id === r.referenceOrProof)) ||
                                   (p.memberId === r.memberId && p.amountInCents === r.amountPaidInCents && p.feeDefinitionId === r.feeDefinitionId)
                          );
                          if (!matchingProof) return null;
                          return (
                            <button
                              onClick={() => setSelectedProofToView(matchingProof)}
                              className="p-1.5 text-slate-500 hover:text-blue-900 rounded cursor-pointer"
                              title={`Ver Comprovativo do Membro (${matchingProof.attachmentFileName})`}
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          );
                        })()}
                        <button
                          onClick={() => {
                            const member = state.members.find(m => m.id === r.memberId || m.manualNumber === r.memberId || m.fullName === r.memberName);
                            setPrintedDocument({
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
                              cancellationReason: r.cancellationReason,
                            });
                          }}
                          className="p-1.5 text-slate-500 hover:text-blue-900 rounded"
                          title="Imprimir Recibo"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        {can('treasury', 'EDIT') && !r.isCancelled && (
                          <button
                            onClick={() => setSelectedReceiptToCancel(r)}
                            className="p-1.5 text-slate-500 hover:text-rose-700 rounded"
                            title="Anular Recibo (Exige motivo obrigatório)"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CONTEÚDO: Comprovativos Reportados */}
      {activeTab === 'proofs' && (
        <div className="space-y-4 w-full max-w-full min-w-0">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden w-full max-w-full min-w-0">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Comprovativos de Pagamento Reportados por Membros
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Verifique os comprovativos enviados e aprove para creditar automaticamente a conta escolhida e gerar o recibo oficial.
                </p>
              </div>
              <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full self-start sm:self-auto shrink-0">
                {state.paymentProofs.length} submissões
              </span>
            </div>

            {isTreasurer && (
              <div className="mx-4 sm:mx-6 mt-4 p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-slate-700">
                  <ShieldCheck className="w-4 h-4 text-blue-900 shrink-0" />
                  <span>
                    Delegação ao <strong>Vice-Tesoureiro</strong> (Análise de Comprovativos):{' '}
                    <strong
                      className={
                        viceTreasuryConfig?.allowAnalyzeReportedReceipts ? 'text-emerald-700' : 'text-slate-700'
                      }
                    >
                      {viceTreasuryConfig?.allowAnalyzeReportedReceipts ? 'Permitido' : 'Bloqueado'}
                    </strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextValue = !viceTreasuryConfig?.allowAnalyzeReportedReceipts;
                    const res = updateViceTreasurerPermissions({
                      allowAnalyzeReportedReceipts: nextValue,
                    });
                    if (res.success) {
                      showFeedback(
                        'success',
                        nextValue
                          ? 'Permissão concedida: o Vice-Tesoureiro pode agora analisar comprovativos reportados.'
                          : 'Permissão revogada: análise de comprovativos reportados bloqueada ao Vice-Tesoureiro.'
                      );
                    } else {
                      showFeedback('error', res.error || 'Erro ao atualizar permissão.');
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors self-start sm:self-auto shrink-0 cursor-pointer ${
                    viceTreasuryConfig?.allowAnalyzeReportedReceipts
                      ? 'bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200'
                      : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  }`}
                >
                  {viceTreasuryConfig?.allowAnalyzeReportedReceipts
                    ? 'Revogar Análise ao Vice-Tesoureiro'
                    : 'Permitir Análise ao Vice-Tesoureiro'}
                </button>
              </div>
            )}

            {isViceTreasurer && !canAnalyzeProofs && (
              <div className="mx-4 sm:mx-6 mt-4 p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  O Vice-Tesoureiro pode visualizar os comprovativos submetidos, mas a <strong>aprovação ou rejeição</strong> só é liberada quando o <strong>Tesoureiro</strong> conceder permissão prévia.
                </span>
              </div>
            )}

            {state.paymentProofs.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title="Nenhum comprovativo reportado"
                description="Os membros ainda não submeteram comprovativos de pagamento online."
              />
            ) : (() => {
              const pendingProofCount = state.paymentProofs.filter((p) => p.status === 'submetido').length;
              const confirmedProofCount = state.paymentProofs.filter((p) => p.status === 'confirmado').length;
              const rejectedProofCount = state.paymentProofs.filter((p) => p.status === 'rejeitado').length;
              const cleanSearch = proofSearch.trim().toLowerCase();

              const filteredProofs = state.paymentProofs
                .filter((p) => (proofStatusFilter === 'todos' ? true : p.status === proofStatusFilter))
                .filter((p) => {
                  if (!cleanSearch) return true;
                  const hay = `${p.id} ${p.memberName} ${p.feeTitle} ${p.referenceCode || ''} ${p.enrollmentProtocol || ''}`.toLowerCase();
                  return hay.includes(cleanSearch);
                })
                .slice()
                .sort((a, b) => {
                  if (a.status === 'submetido' && b.status !== 'submetido') return -1;
                  if (b.status === 'submetido' && a.status !== 'submetido') return 1;
                  return (b.createdAt || '').localeCompare(a.createdAt || '');
                });

              return (
                <>
                  <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {(
                        [
                          { key: 'todos', label: 'Todos', count: state.paymentProofs.length },
                          { key: 'submetido', label: 'Pendentes', count: pendingProofCount },
                          { key: 'confirmado', label: 'Confirmados', count: confirmedProofCount },
                          { key: 'rejeitado', label: 'Rejeitados', count: rejectedProofCount },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setProofStatusFilter(tab.key)}
                          className={`px-2.5 py-1 rounded-lg font-semibold border transition-colors cursor-pointer ${
                            proofStatusFilter === tab.key
                              ? 'bg-blue-900 text-white border-blue-900'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {tab.label} ({tab.count})
                        </button>
                      ))}
                    </div>
                    <div className="relative w-full md:w-64">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={proofSearch}
                        onChange={(e) => setProofSearch(e.target.value)}
                        placeholder="Pesquisar membro, ref ou taxa..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
                      />
                    </div>
                  </div>

                  {filteredProofs.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Nenhum comprovativo corresponde aos filtros aplicados.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {filteredProofs.map((p) => {
                        const isPending = p.status === 'submetido';
                        const isConfirmed = p.status === 'confirmado';
                        const memberSummary = memberQuotaSummaries.find((s) => s.member.id === p.memberId);
                        const linkedEnrollment = (state.enrollmentRequests || []).find(
                          (req) =>
                            !req.memberDeletedAt &&
                            (req.enrollmentFeeReported?.linkedProofId === p.id ||
                              (Boolean(p.enrollmentProtocol) && req.protocolNumber === p.enrollmentProtocol) ||
                              req.protocolNumber === p.memberId ||
                              `INS-${req.protocolNumber}` === p.memberId)
                        );
                        const matchingReceipts = isConfirmed
                          ? findMatchingReceiptsForProof(p, state.receipts).allReceipts
                          : [];

                        return (
                          <div
                            key={p.id}
                            className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-slate-900 text-xs">{p.memberName}</span>
                                <span className="text-[10px] font-mono px-2 py-0.5 bg-slate-100 text-slate-700 rounded">
                                  {p.id}
                                </span>
                                <span
                                  className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                                    isConfirmed
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : p.status === 'rejeitado'
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {isConfirmed
                                    ? p.paymentMethod === 'numerario'
                                      ? 'Recebimento Confirmado'
                                      : 'Confirmado'
                                    : p.status === 'rejeitado'
                                    ? 'Rejeitado'
                                    : p.paymentMethod === 'numerario'
                                    ? 'Numerário · Pendente de Recebimento'
                                    : 'Pendente de Verificação'}
                                </span>
                                {p.paymentMethod === 'numerario' && (
                                  <span className="text-[10px] px-2 py-0.5 rounded font-semibold bg-amber-50 text-amber-900 border border-amber-300">
                                    Numerário (Entrega Presencial)
                                  </span>
                                )}
                                {p.isReconfirmationFee && (
                                  <span className="text-[10px] px-2 py-0.5 rounded font-semibold bg-indigo-50 text-indigo-900 border border-indigo-200">
                                    Taxa de Reconfirmação
                                  </span>
                                )}
                                {p.quotaAgreementId && (
                                  <span className="text-[10px] px-2 py-0.5 rounded font-semibold bg-blue-50 text-blue-900 border border-blue-200">
                                    Acordo {p.quotaAgreementId} · Parcela #{p.quotaInstallmentNumber || '?'}
                                  </span>
                                )}
                                {p.combinedQuotaSettlement?.includeOverdueQuotas && (
                                  <span className="text-[10px] px-2 py-0.5 rounded font-semibold bg-purple-50 text-purple-900 border border-purple-200">
                                    Liquidação Conjunta (Taxa + Quotas)
                                  </span>
                                )}
                                {linkedEnrollment && (
                                  <span
                                    className={`text-[10px] px-2 py-0.5 rounded font-semibold border ${
                                      linkedEnrollment.status === 'aguardando_tesouraria'
                                        ? 'bg-blue-100 text-blue-900 border-blue-300'
                                        : linkedEnrollment.status === 'aguardando_diretor'
                                        ? 'bg-purple-100 text-purple-900 border-purple-300'
                                        : linkedEnrollment.status === 'em_analise'
                                        ? 'bg-sky-50 text-sky-900 border-sky-200'
                                        : linkedEnrollment.status === 'aprovado'
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                        : 'bg-slate-100 text-slate-700 border-slate-200'
                                    }`}
                                  >
                                    Inscrição {linkedEnrollment.protocolNumber} ·{' '}
                                    {linkedEnrollment.status === 'aguardando_tesouraria'
                                      ? 'Aprovada pela Secretaria (Aguarda Tesouraria)'
                                      : linkedEnrollment.status === 'aguardando_diretor'
                                      ? 'Aguarda Decisão do Diretor'
                                      : linkedEnrollment.status === 'em_analise'
                                      ? 'Em análise na Secretaria'
                                      : linkedEnrollment.status === 'pendente'
                                      ? 'Pendente na Secretaria'
                                      : linkedEnrollment.status === 'aprovado'
                                      ? 'Inscrição Validada'
                                      : 'Inscrição Recusada'}
                                  </span>
                                )}
                                {p.resubmittedFromProofId && (
                                  <span className="text-[10px] px-2 py-0.5 rounded font-semibold bg-indigo-100 text-indigo-800">
                                    Reenvio Corrigido ({p.resubmittedFromProofId})
                                  </span>
                                )}
                                {isPending && memberSummary && (
                                  <span
                                    className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                                      memberSummary.balanceDueInCents > 0
                                        ? 'bg-amber-50 text-amber-900 border border-amber-200'
                                        : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    }`}
                                  >
                                    {memberSummary.balanceDueInCents > 0
                                      ? `Dívida Quotas: ${formatKz(memberSummary.balanceDueInCents)}`
                                      : 'Quotas em Dia'}
                                  </span>
                                )}
                              </div>

                              <div className="text-xs text-slate-700 font-semibold flex items-center gap-2 flex-wrap">
                                <span>Taxa: {p.feeTitle}</span>
                                <span>·</span>
                                <span className="text-blue-900">Montante: {formatKz(p.amountInCents)}</span>
                              </div>

                              <div className="text-[11px] text-slate-500 flex items-center gap-3 flex-wrap">
                                <span>
                                  Ref: <strong className="font-mono text-slate-700">{p.referenceCode || p.id}</strong>
                                </span>
                                <span>·</span>
                                <span>Método: {p.paymentMethod.replace('_', ' ')}</span>
                                <span>·</span>
                                <span>Data: {formatDateAO(p.paymentDate)}</span>
                                <span>·</span>
                                <span className="text-blue-800 font-semibold">
                                  Conta de Destino: {p.accountName || 'Conta Geral'}
                                </span>
                              </div>

                              {p.combinedQuotaSettlement?.includeOverdueQuotas && (
                                <div className="text-[11px] text-purple-900 bg-purple-50 px-2.5 py-1.5 rounded border border-purple-200 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                                  {p.combinedQuotaSettlement.baseFeeAmountInCents > 0 && (
                                    <span>
                                      {p.combinedQuotaSettlement.baseFeeTitle}:{' '}
                                      <strong>{formatKz(p.combinedQuotaSettlement.baseFeeAmountInCents)}</strong>
                                    </span>
                                  )}
                                  {p.combinedQuotaSettlement.quotaAmountInCents > 0 && (
                                    <span>
                                      {p.combinedQuotaSettlement.quotaFeeTitle} (
                                      {p.combinedQuotaSettlement.quotaPeriodsCount} período(s)):{' '}
                                      <strong>{formatKz(p.combinedQuotaSettlement.quotaAmountInCents)}</strong>
                                    </span>
                                  )}
                                </div>
                              )}

                              {p.notes && (
                                <div className="text-[11px] text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200 mt-1">
                                  <strong>Nota do membro:</strong> {p.notes}
                                </div>
                              )}

                              {p.rejectionReason && (
                                <div className="text-[11px] text-rose-700 bg-rose-50 p-2 rounded border border-rose-200 mt-1">
                                  Motivo da Rejeição: {p.rejectionReason}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0 flex-wrap">
                              <button
                                onClick={() => setSelectedProofToView(p)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg shadow-xs transition-colors cursor-pointer"
                                title={
                                  p.paymentMethod === 'numerario' && !p.attachmentBase64
                                    ? 'Visualizar detalhes da entrega em numerário'
                                    : 'Visualizar documento / comprovativo anexado pelo membro'
                                }
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>
                                  {p.paymentMethod === 'numerario' && !p.attachmentBase64
                                    ? 'Ver Detalhes'
                                    : 'Ver Comprovativo'}
                                </span>
                              </button>

                              {matchingReceipts.map((matchingReceipt) => (
                                <button
                                  key={matchingReceipt.id}
                                  type="button"
                                  onClick={() => {
                                    const member = state.members.find(
                                      (m) =>
                                        m.id === matchingReceipt.memberId ||
                                        m.manualNumber === matchingReceipt.memberId ||
                                        m.fullName === matchingReceipt.memberName
                                    );
                                    setPrintedDocument({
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
                                      cancellationReason: matchingReceipt.cancellationReason,
                                    });
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                                  title={`Imprimir recibo ${matchingReceipt.receiptNumber}`}
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                  <span>Recibo {matchingReceipt.receiptNumber}</span>
                                </button>
                              ))}

                              {isPending && canAnalyzeProofs && (() => {
                                const proofAccountDetail = resolveFeeTargetAccountDetail({
                                  feeDefinitionId: p.feeDefinitionId,
                                  fees: state.fees,
                                  accounts: state.accounts,
                                  settings: state.settings,
                                  paymentMethod: p.paymentMethod,
                                  fallbackAccountId: p.accountId,
                                });
                                const selectedProofAccountId =
                                  proofTargetAccountById[p.id] ||
                                  proofAccountDetail.account?.id ||
                                  (p.accountId && state.accounts.some((a) => a.id === p.accountId && a.active)
                                    ? p.accountId
                                    : activeTreasuryAccounts[0]?.id || p.accountId || '');

                                return (
                                  <div className="flex flex-wrap items-center gap-2">
                                    {proofAccountDetail.isLinkedToRubric && !proofTargetAccountById[p.id] && (
                                      <span className="px-2 py-1 text-[10px] font-bold rounded bg-blue-50 text-blue-900 border border-blue-200">
                                        {proofAccountDetail.source === 'quota_config'
                                          ? 'Alocação Quotas'
                                          : 'Vinculada à Rubrica'}
                                      </span>
                                    )}
                                    {activeTreasuryAccounts.length > 0 && (
                                      <select
                                        value={selectedProofAccountId}
                                        onChange={(e) =>
                                          setProofTargetAccountById((prev) => ({
                                            ...prev,
                                            [p.id]: e.target.value,
                                          }))
                                        }
                                        aria-label={`Conta de destino para comprovativo ${p.id}`}
                                        className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800 focus:ring-1 focus:ring-blue-900"
                                      >
                                        {activeTreasuryAccounts.map((acc) => (
                                          <option key={acc.id} value={acc.id}>
                                            Destino: {acc.name} ({acc.type.toUpperCase()})
                                          </option>
                                        ))}
                                      </select>
                                    )}
                                    <button
                                      onClick={() => {
                                        const res = verifyPaymentProof(
                                          p.id,
                                          true,
                                          undefined,
                                          selectedProofAccountId || undefined
                                        );
                                        if (!res.success) {
                                          showFeedback('error', res.error || 'Erro ao aprovar comprovativo.');
                                        } else if (res.enrollmentApprovedName) {
                                          showFeedback(
                                            'success',
                                            `Comprovativo validado, recibo emitido e inscrição de "${res.enrollmentApprovedName}" concluída em Membros Registados!`,
                                            res.certificate
                                          );
                                        } else if (res.reconfirmationApprovedName) {
                                          showFeedback(
                                            'success',
                                            `Taxa de reconfirmação de "${res.reconfirmationApprovedName}" confirmada, recibo emitido e acesso às credenciais liberado!`,
                                            res.certificate
                                          );
                                        } else {
                                          showFeedback(
                                            'success',
                                            'Comprovativo aprovado e recibo emitido com sucesso.',
                                            res.certificate
                                          );
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs transition-colors cursor-pointer"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>
                                        {p.paymentMethod === 'numerario'
                                          ? 'Confirmar Recebimento e Gerar Recibo'
                                          : 'Aprovar e Gerar Recibo'}
                                      </span>
                                    </button>
                                    <button
                                      onClick={() => {
                                        setSelectedProofToReject(p);
                                        setProofRejectReason('');
                                        setProofRejectError(null);
                                      }}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                                    >
                                      <XCircle className="w-3.5 h-3.5" />
                                      <span>Rejeitar</span>
                                    </button>
                                  </div>
                                );
                              })()}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* CONTEÚDO 3: Despesas e Aprovações */}
      {activeTab === 'expenses' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden w-full max-w-full min-w-0">
          {isViceTreasurer && (
            <div className="m-4 p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Como <strong>Vice-Tesoureiro</strong>, pode solicitar novas despesas, mas em nenhuma circunstância pode <strong>aprovar, recusar ou executar o pagamento</strong> de despesas.
              </span>
            </div>
          )}
          <div className="divide-y divide-slate-100">
            {state.expenses.map((exp) => (
              <div key={exp.id} className="p-4 hover:bg-slate-50/80 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-slate-400 font-bold">{exp.id}</span>
                      <h3 className="text-xs font-bold text-slate-900">{exp.title}</h3>
                      <span className="text-[10px] uppercase font-bold text-slate-500">· {exp.category}</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{exp.description}</p>
                    <div className="text-[11px] text-slate-500 mt-2 flex flex-wrap items-center gap-3">
                      <span>Solicitado por: <strong>{exp.requestedByName}</strong></span>
                      <span>·</span>
                      <span>Data: {formatDateAO(exp.createdAt)}</span>
                      {exp.accountId && (
                        <>
                          <span>·</span>
                          <span>
                            Conta de Saída:{' '}
                            <strong className="text-slate-800">
                              {state.accounts.find((a) => a.id === exp.accountId)?.name || exp.accountId}
                            </strong>
                          </span>
                        </>
                      )}
                      {(() => {
                        const linkedAct = exp.activityId
                          ? state.activities.find((a) => a.id === exp.activityId)
                          : state.activities.find((a) => a.expenseRequestId === exp.id);
                        if (!linkedAct) return null;
                        return (
                          <>
                            <span>·</span>
                            <span className="text-blue-900">
                              Atividade: <strong>{linkedAct.title}</strong>
                            </span>
                          </>
                        );
                      })()}
                      {exp.approvedByName && (
                        <>
                          <span>·</span>
                          <span className="text-blue-900">Aprovador: <strong>{exp.approvedByName}</strong></span>
                        </>
                      )}
                      {exp.invoiceBase64 && (
                        <>
                          <span>·</span>
                          <button
                            type="button"
                            onClick={() =>
                              setViewingExpenseDoc({
                                title: `Fatura / Orçamento · ${exp.title}`,
                                subtitle: `Despesa ${exp.id} · ${exp.category}`,
                                fileName: exp.invoiceFileName || `Fatura_${exp.id}.pdf`,
                                base64: exp.invoiceBase64!,
                              })
                            }
                            className="inline-flex items-center gap-1 font-semibold text-blue-900 hover:underline cursor-pointer"
                          >
                            <Paperclip className="w-3 h-3" />
                            <span>Ver Fatura ({exp.invoiceFileName || 'Anexo'})</span>
                          </button>
                        </>
                      )}
                      {exp.paymentProofBase64 && (
                        <>
                          <span>·</span>
                          <button
                            type="button"
                            onClick={() =>
                              setViewingExpenseDoc({
                                title: `Comprovativo de Pagamento · ${exp.title}`,
                                subtitle: `Despesa ${exp.id} · Pago em ${formatDateAO(exp.paidAt || exp.createdAt)}`,
                                fileName: exp.paymentProofFileName || exp.paymentProofUrl || `Comprovativo_${exp.id}.pdf`,
                                base64: exp.paymentProofBase64!,
                              })
                            }
                            className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Ver Comprovativo ({exp.paymentProofFileName || 'Anexo'})</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <div className="text-base font-black text-slate-900 tabular-nums">{formatKz(exp.amountInCents)}</div>

                    <div className="flex items-center gap-2">
                      {exp.status === 'solicitado' && canApproveExpense && (
                        <>
                          <button
                            onClick={() => {
                              const res = approveExpense(exp.id, 'Despesa conferida e autorizada para pagamento.');
                              if (!res.success) {
                                showFeedback('error', res.error || 'Erro ao aprovar despesa.');
                              } else {
                                showFeedback('success', 'Despesa aprovada com sucesso.');
                              }
                            }}
                            className="px-2.5 py-1 text-xs font-semibold bg-blue-900 hover:bg-blue-800 text-white rounded transition-colors shadow-2xs"
                          >
                            Aprovar
                          </button>
                          <button
                            onClick={() => {
                              setRejectModalData({
                                expenseId: exp.id,
                                title: exp.title,
                                amountInCents: exp.amountInCents,
                              });
                              setRejectReason('Despesa não autorizada pela Direção.');
                              setRejectError(null);
                            }}
                            className="px-2.5 py-1 text-xs font-semibold bg-rose-700 hover:bg-rose-800 text-white rounded transition-colors shadow-2xs"
                          >
                            Não Aprovar
                          </button>
                        </>
                      )}

                      {exp.status === 'aprovado' && canPayExpense && (
                        <button
                          onClick={() => {
                            const stipulated = exp.accountId
                              ? state.accounts.find((a) => a.id === exp.accountId && a.active)
                              : undefined;
                            const preferredAccount =
                              stipulated ||
                              state.accounts.find((a) => a.active && a.currentBalanceInCents >= exp.amountInCents) ||
                              state.accounts.find((a) => a.active) ||
                              state.accounts[0];
                            setPaymentModalData({
                              expenseId: exp.id,
                              accountId: preferredAccount?.id || '',
                            });
                            setPaymentError(null);
                          }}
                          className="px-2.5 py-1 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded transition-colors shadow-2xs"
                        >
                          Efetuar Pagamento
                        </button>
                      )}

                      <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                        exp.status === 'pago'
                          ? 'bg-emerald-50 text-emerald-800'
                          : exp.status === 'aprovado'
                          ? 'bg-blue-50 text-blue-800'
                          : 'bg-amber-50 text-amber-800'
                      }`}>
                        {exp.status}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CONTEÚDO 4: Rubricas Financeiras */}
      {activeTab === 'rubrics' && (
        <div className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-xs w-full max-w-full min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">Gestão de Rubricas Financeiras</h2>
            {can('treasury', 'CREATE_RUBRIC') && (
              <button
                onClick={() => setIsCreateFeeModalOpen(true)}
                className="flex items-center gap-2 px-4 py-2 sm:px-5 sm:py-2.5 bg-blue-950 hover:bg-blue-900 text-white text-xs sm:text-sm font-bold rounded-lg shadow-sm transition-all self-start sm:self-auto"
              >
                <Plus size={16} />
                <span>Criar Rubrica</span>
              </button>
            )}
          </div>
          <div className="overflow-x-auto w-full max-w-full min-w-0">
            <table className="w-full min-w-[750px] text-xs text-left text-slate-600">
              <thead className="text-[10px] text-slate-500 uppercase bg-slate-50">
                <tr>
                  <th className="p-3">Nome da Rubrica</th>
                  <th className="p-3">Categoria</th>
                  <th className="p-3">Periodicidade</th>
                  <th className="p-3">Valor</th>
                  <th className="p-3">Conta de Destino</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rubricFees.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-slate-400">
                      Nenhuma rubrica adicional registada. A quota fixa é gerida diretamente na aba Quotas.
                    </td>
                  </tr>
                ) : (
                  rubricFees.map((f) => {
                    const linkedAcc =
                      (f.accountId && state.accounts.find((a) => a.id === f.accountId)) ||
                      (f.accountName
                        ? state.accounts.find(
                            (a) => a.name.toLowerCase() === f.accountName!.toLowerCase()
                          )
                        : undefined);
                    return (
                    <tr key={f.id} className="hover:bg-slate-50">
                    <td className="p-3 font-semibold text-slate-900">{f.title}</td>
                    <td className="p-3">{f.category}</td>
                    <td className="p-3">{f.periodicity}</td>
                    <td className="p-3">{formatKz(f.amountInCents)}</td>
                    <td className="p-3">
                      {linkedAcc ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-900 border border-blue-200 font-semibold text-[11px]">
                          {linkedAcc.name}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-500">
                          {resolvedDefaultInflowAccount?.name
                            ? `Padrão (${resolvedDefaultInflowAccount.name})`
                            : 'Conta Padrão de Entradas'}
                        </span>
                      )}
                    </td>
                    <td className="p-3">{f.active ? 'Ativo' : 'Inativo'}</td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {(can('treasury', 'CREATE_RUBRIC') || can('treasury', 'EDIT') || can('treasury', 'CONFIGURE_QUOTAS')) && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFee(f);
                              setEditFeeForm({
                                title: f.title,
                                amountStr: String(Math.round(f.amountInCents / 100)),
                                active: f.active,
                                accountId:
                                  f.accountId ||
                                  resolvedDefaultInflowAccount?.id ||
                                  activeTreasuryAccounts[0]?.id ||
                                  '',
                              });
                            }}
                            className="px-2.5 py-1 text-xs font-medium text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors border border-blue-200 inline-flex items-center gap-1 shadow-2xs"
                            title="Editar Valor, Conta de Destino ou Estado da Rubrica"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Editar</span>
                          </button>
                        )}
                        {can('treasury', 'DELETE_RUBRIC') && (
                          <button
                            onClick={() => setFeeToDelete(f)}
                            className="px-2.5 py-1 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 active:bg-rose-200 rounded-md transition-colors border border-rose-200 inline-flex items-center gap-1 shadow-2xs"
                            title="Remover Rubrica"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remover</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 5: Criar Rubrica */}
      {isCreateFeeModalOpen && (
        <Modal
          isOpen={isCreateFeeModalOpen}
          onClose={() => setIsCreateFeeModalOpen(false)}
          title="Nova Rubrica Financeira"
          description="Defina uma nova taxa e a conta institucional de destino para os valores reportados."
          maxWidth="sm"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const formData = new FormData(e.currentTarget);
              const title = formData.get('title') as string;
              const category = formData.get('category') as any;
              const periodicity = formData.get('periodicity') as any;
              const amountStr = formData.get('amount') as string;
              const accountId = (formData.get('accountId') as string) || undefined;
              const amount = parseKzToCents(amountStr);

              createFeeDefinition({
                title,
                category,
                periodicity,
                amountInCents: amount,
                targetCategory: 'todas',
                accountId,
                active: true,
                year: getAngolaCurrentYear(),
              });
              setIsCreateFeeModalOpen(false);
            }}
            className="space-y-4 text-xs"
          >
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Título da Rubrica</label>
              <input name="title" className="w-full p-2 border border-slate-200 rounded" required />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Categoria</label>
              <select name="category" className="w-full p-2 border border-slate-200 rounded" required>
                <option value="quota_diaria">Quota Diária</option>
                <option value="quota_mensal">Quota Mensal</option>
                <option value="contribuicao_atividade">Contribuição Atividade</option>
                <option value="doacao">Doação</option>
                <option value="outro">Outro</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Periodicidade</label>
              <select name="periodicity" className="w-full p-2 border border-slate-200 rounded" required>
                <option value="diaria">Diária</option>
                <option value="mensal">Mensal</option>
                <option value="unica">Única</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Valor (Kz)</label>
              <input name="amount" type="number" className="w-full p-2 border border-slate-200 rounded" required />
            </div>
            {activeTreasuryAccounts.length > 0 && (
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Conta Institucional de Destino
                </label>
                <select
                  name="accountId"
                  defaultValue={resolvedDefaultInflowAccount?.id || activeTreasuryAccounts[0]?.id || ''}
                  className="w-full p-2 border border-slate-200 rounded bg-white"
                  required
                >
                  {activeTreasuryAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.type.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setIsCreateFeeModalOpen(false)} className="px-3 py-1.5 text-slate-600">Cancelar</button>
              <button type="submit" className="px-4 py-1.5 bg-blue-900 text-white rounded">Criar Rubrica</button>
            </div>
          </form>
        </Modal>
      )}

      {/* CONTEÚDO 5: Fecho Mensal e Reconciliação (Oculto ao Vice-Tesoureiro) */}
      {activeTab === 'closings' && canSeeClosingsTab && (
        <div className="space-y-5 w-full max-w-full min-w-0">
          {/* 1. Barra de Controlo do Período & Estado Fiscal */}
          <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4 w-full max-w-full min-w-0">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Fecho Mensal e Reconciliação Bancária / Caixa
                </h3>
                {isSelectedPeriodLocked ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded bg-slate-900 text-white">
                    <Lock className="w-3 h-3" />
                    Período Encerrado
                  </span>
                ) : selectedPeriodWasReopened ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded bg-amber-100 text-amber-900">
                    <Unlock className="w-3 h-3" />
                    Reaberto para Retificação
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded bg-emerald-100 text-emerald-900">
                    <Unlock className="w-3 h-3" />
                    Período em Aberto
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Selecione o mês e o ano fiscal para conferir receitas, despesas liquidadas, pendências e conciliar os saldos reais antes do encerramento definitivo.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                value={closingMonth}
                onChange={(e) => {
                  setClosingMonth(Number(e.target.value));
                  setClosingModalError(null);
                }}
                aria-label="Mês fiscal"
                className="px-3 py-2 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-800"
              >
                {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                  <option key={m} value={m}>
                    {getMonthNamePT(m)}
                  </option>
                ))}
              </select>

              <select
                value={closingYear}
                onChange={(e) => {
                  setClosingYear(Number(e.target.value));
                  setClosingModalError(null);
                }}
                aria-label="Ano fiscal"
                className="px-3 py-2 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-800"
              >
                {[
                  state.settings.currentYear - 1,
                  state.settings.currentYear,
                  state.settings.currentYear + 1,
                ].map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>

              {can('treasury', 'ARCHIVE') && (
                <button
                  onClick={() => {
                    setClosingModalError(null);
                    setIsCloseMonthModalOpen(true);
                  }}
                  disabled={isSelectedPeriodLocked}
                  className="px-3.5 py-2 text-xs font-semibold bg-blue-900 hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-600 text-white rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {isSelectedPeriodLocked
                      ? 'Período Já Encerrado'
                      : 'Executar Fecho e Reconciliação'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* 2. Resumo Contabilístico do Período Selecionado */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Receitas · {getMonthNamePT(closingMonth)}/{closingYear}
              </div>
              <div className="text-lg font-black text-emerald-700 mt-1 font-mono">
                {formatKz(closingPreview.totalIncomeInCents)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {closingPreview.receiptsCount} recibo(s) válido(s)
                {closingPreview.cancelledReceiptsCount > 0 &&
                  ` · ${closingPreview.cancelledReceiptsCount} anulado(s)`}
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Despesas Pagas · {getMonthNamePT(closingMonth)}
              </div>
              <div className="text-lg font-black text-rose-700 mt-1 font-mono">
                {formatKz(closingPreview.totalExpenseInCents)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {closingPreview.expensesCount} pagamento(s) liquidado(s)
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Resultado Líquido do Mês
              </div>
              <div
                className={`text-lg font-black mt-1 font-mono ${
                  closingPreview.closingBalanceInCents >= 0
                    ? 'text-blue-900'
                    : 'text-rose-700'
                }`}
              >
                {formatKz(closingPreview.closingBalanceInCents)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Receitas menos despesas do período
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Conciliação Bancária / Caixa
              </div>
              <div
                className={`text-lg font-black mt-1 font-mono ${
                  closingPreview.varianceInCents === 0
                    ? 'text-emerald-700'
                    : 'text-amber-700'
                }`}
              >
                {closingPreview.varianceInCents === 0
                  ? 'Conciliado'
                  : formatKz(closingPreview.varianceInCents)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Conferido: {formatKz(closingPreview.reconciledPhysicalBalanceInCents)}
              </div>
            </div>
          </div>

          {/* 3. Checklist Pré-Fecho de Pendências */}
          {(closingPreview.pendingProofsCount > 0 || closingPreview.pendingExpensesCount > 0) ? (
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Pendências detetadas até ao final de {getMonthNamePT(closingMonth)}/{closingYear}</div>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    {closingPreview.pendingProofsCount > 0 &&
                      `${closingPreview.pendingProofsCount} comprovativo(s) por validar na aba Comprovativos. `}
                    {closingPreview.pendingExpensesCount > 0 &&
                      `${closingPreview.pendingExpensesCount} solicitação(ões) de despesa em aberto (por aprovar ou pagar). `}
                    Recomenda-se regularizar antes de encerrar o mês fiscal.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/70 flex items-center gap-2 text-xs text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Sem comprovativos pendentes ou despesas por liquidar até ao final de{' '}
                <strong>{getMonthNamePT(closingMonth)}/{closingYear}</strong>.
              </span>
            </div>
          )}

          {/* 4. Mapa Interativo de Reconciliação por Conta */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden w-full max-w-full min-w-0">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Conferência de Contas · {getMonthNamePT(closingMonth)} de {closingYear}
                </h4>
                <p className="text-[11px] text-slate-500">
                  Compare os saldos do sistema com o extrato bancário e contagem física do caixa antes de fechar o mês.
                </p>
              </div>
              {Object.keys(verifiedBalanceStrs).length > 0 && !isSelectedPeriodLocked && (
                <button
                  type="button"
                  onClick={() => {
                    setVerifiedBalanceStrs({});
                    setReconciliationNotes('');
                  }}
                  className="text-[11px] font-semibold text-blue-900 hover:underline self-start sm:self-auto cursor-pointer"
                >
                  Igualar todos ao saldo do sistema
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 text-[10px] uppercase tracking-wider bg-slate-50/60">
                    <th className="py-2.5 px-4">Conta Financeira</th>
                    <th className="py-2.5 px-4 text-right">Entradas Mês</th>
                    <th className="py-2.5 px-4 text-right">Saídas Mês</th>
                    <th className="py-2.5 px-4 text-right">Saldo Sistema</th>
                    <th className="py-2.5 px-4 text-right">Saldo Real Conferido (Kz)</th>
                    <th className="py-2.5 px-4 text-right">Diferença</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {closingPreview.accountSnapshots.map((snap) => {
                    const defaultKz = (snap.systemBalanceInCents / 100).toFixed(2);
                    const inputVal =
                      verifiedBalanceStrs[snap.accountId] !== undefined
                        ? verifiedBalanceStrs[snap.accountId]
                        : defaultKz;

                    return (
                      <tr key={snap.accountId} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{snap.accountName}</div>
                          <div className="text-[10px] uppercase text-slate-500">{snap.accountType}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-emerald-700 font-semibold">
                          +{formatKz(snap.incomeInPeriodInCents)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-rose-700 font-semibold">
                          -{formatKz(snap.expenseInPeriodInCents)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                          {formatKz(snap.systemBalanceInCents)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {!isSelectedPeriodLocked && can('treasury', 'ARCHIVE') ? (
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={inputVal}
                              onChange={(e) =>
                                setVerifiedBalanceStrs((prev) => ({
                                  ...prev,
                                  [snap.accountId]: e.target.value,
                                }))
                              }
                              className="w-36 px-2.5 py-1.5 text-right font-mono text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-900 bg-white"
                            />
                          ) : (
                            <span className="font-mono font-semibold text-slate-700">
                              {formatKz(snap.verifiedBalanceInCents)}
                            </span>
                          )}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono font-bold ${
                            snap.differenceInCents === 0
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {formatKz(snap.differenceInCents)}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-slate-50 font-bold border-t border-slate-200">
                    <td colSpan={3} className="py-3 px-4 text-right uppercase text-[11px] text-slate-700">
                      Totais Consolidados
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-900">
                      {formatKz(closingPreview.systemAccountsBalanceInCents)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-blue-950">
                      {formatKz(closingPreview.reconciledPhysicalBalanceInCents)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono ${
                        closingPreview.varianceInCents === 0
                          ? 'text-emerald-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {formatKz(closingPreview.varianceInCents)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {!isSelectedPeriodLocked && can('treasury', 'ARCHIVE') && (
              <div className="p-4 border-t border-slate-100 bg-slate-50/40 space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Notas de Reconciliação / Justificação de Divergências
                  {closingPreview.varianceInCents !== 0 && (
                    <span className="text-rose-600 ml-1">* (Obrigatório devido à diferença detetada)</span>
                  )}
                </label>
                <textarea
                  rows={2}
                  value={reconciliationNotes}
                  onChange={(e) => setReconciliationNotes(e.target.value)}
                  placeholder="Ex: Conferido com extrato bancário e contagem física do caixa..."
                  className="w-full p-2.5 text-xs border border-slate-200 rounded-lg bg-white focus:ring-1 focus:ring-blue-900"
                />
              </div>
            )}
          </div>

          {/* 5. Histórico de Fechos Fiscais Mensais */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden w-full max-w-full min-w-0">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Histórico de Fechos Fiscais Mensais ({sortedClosings.length})
              </h3>
            </div>

            {sortedClosings.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Ainda não existem fechos fiscais mensais registados no sistema.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {sortedClosings.map((closing, index) => {
                  const isExpanded = Boolean(expandedClosingIds[closing.id]);
                  const hasSnapshots =
                    Array.isArray(closing.accountSnapshots) &&
                    closing.accountSnapshots.length > 0;

                  return (
                    <div key={`${closing.id}-${index}`} className="p-4 hover:bg-slate-50/60 transition-colors space-y-3">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-bold text-slate-900">{closing.id}</span>
                            <h4 className="text-xs font-bold text-slate-800">
                              {getMonthNamePT(closing.month)} de {closing.year}
                            </h4>
                            {closing.isReopened ? (
                              <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                                Reaberto
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded inline-flex items-center gap-1">
                                <Lock className="w-2.5 h-2.5" />
                                Encerrado
                              </span>
                            )}
                            {closing.reconciliationStatus && (
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                  closing.reconciliationStatus === 'conciliado'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {closing.reconciliationStatus === 'conciliado'
                                  ? 'Conciliado (0,00 Kz)'
                                  : `Divergência: ${formatKz(closing.varianceInCents || 0)}`}
                              </span>
                            )}
                          </div>

                          <div className="text-[11px] text-slate-500 mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span>Receitas: <strong className="text-slate-700">{formatKz(closing.totalIncomeInCents)}</strong></span>
                            <span>·</span>
                            <span>Despesas: <strong className="text-slate-700">{formatKz(closing.totalExpenseInCents)}</strong></span>
                            {typeof closing.reconciledPhysicalBalanceInCents === 'number' && (
                              <>
                                <span>·</span>
                                <span>Saldo Conferido: <strong className="text-slate-700">{formatKz(closing.reconciledPhysicalBalanceInCents)}</strong></span>
                              </>
                            )}
                            <span>·</span>
                            <span>Encerrado por: {closing.closedByName} em {formatDateAO(closing.closedAt)}</span>
                          </div>

                          {closing.reconciliationNotes && (
                            <p className="text-[11px] text-slate-600 mt-1">
                              <strong>Notas da Reconciliação:</strong> {closing.reconciliationNotes}
                            </p>
                          )}
                          {closing.reopenReason && (
                            <p className="text-[11px] text-amber-900 mt-1">
                              <strong>Motivo da reabertura:</strong> {closing.reopenReason}
                              {closing.reopenedByName ? ` (${closing.reopenedByName})` : ''}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2 w-full lg:w-auto">
                          <div className="text-left lg:text-right mr-2">
                            <div className="text-sm font-black text-slate-900 font-mono">
                              {formatKz(closing.closingBalanceInCents)}
                            </div>
                            <div className="text-[10px] text-slate-500">Resultado Apurado</div>
                          </div>

                          {hasSnapshots && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedClosingIds((prev) => ({
                                  ...prev,
                                  [closing.id]: !prev[closing.id],
                                }))
                              }
                              className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors cursor-pointer"
                            >
                              {isExpanded ? 'Ocultar Contas' : 'Detalhe Contas'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handlePrintClosingReport(closing)}
                            className="px-2.5 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded inline-flex items-center gap-1 transition-colors cursor-pointer"
                            title="Imprimir Mapa Financeiro e Reconciliação"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Imprimir Mapa</span>
                          </button>

                          {!closing.isReopened && can('treasury', 'REOPEN') && (
                            <button
                              onClick={() => {
                                setSelectedClosingId(closing.id);
                                setReopenModalError(null);
                                setIsReopenModalOpen(true);
                              }}
                              className="px-2.5 py-1.5 text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded transition-colors shrink-0 cursor-pointer"
                              title="Reabrir Mês Fiscal (Apenas Direção)"
                            >
                              Reabrir Mês
                            </button>
                          )}
                        </div>
                      </div>

                      {isExpanded && hasSnapshots && (
                        <div className="mt-2 border border-slate-200 rounded-lg overflow-x-auto bg-slate-50/50">
                          <table className="w-full min-w-[580px] text-left text-[11px] border-collapse">
                            <thead>
                              <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                                <th className="py-2 px-3">Conta</th>
                                <th className="py-2 px-3 text-right">Entradas</th>
                                <th className="py-2 px-3 text-right">Saídas</th>
                                <th className="py-2 px-3 text-right">Saldo Sistema</th>
                                <th className="py-2 px-3 text-right">Conferido</th>
                                <th className="py-2 px-3 text-right">Diferença</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200/70">
                              {closing.accountSnapshots!.map((snap) => (
                                <tr key={snap.accountId}>
                                  <td className="py-1.5 px-3 font-semibold text-slate-800">{snap.accountName}</td>
                                  <td className="py-1.5 px-3 text-right font-mono text-emerald-700">
                                    {formatKz(snap.incomeInPeriodInCents)}
                                  </td>
                                  <td className="py-1.5 px-3 text-right font-mono text-rose-700">
                                    {formatKz(snap.expenseInPeriodInCents)}
                                  </td>
                                  <td className="py-1.5 px-3 text-right font-mono font-semibold text-slate-900">
                                    {formatKz(snap.systemBalanceInCents)}
                                  </td>
                                  <td className="py-1.5 px-3 text-right font-mono font-semibold text-blue-950">
                                    {formatKz(snap.verifiedBalanceInCents)}
                                  </td>
                                  <td
                                    className={`py-1.5 px-3 text-right font-mono font-bold ${
                                      snap.differenceInCents === 0 ? 'text-emerald-700' : 'text-rose-700'
                                    }`}
                                  >
                                    {formatKz(snap.differenceInCents)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CONTEÚDO 6: Gestão do Vice-Tesoureiro */}
      {activeTab === 'vice_treasury' && canSeeViceTreasuryTab && (
        <div className="space-y-4 w-full max-w-full min-w-0">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-blue-900" />
                  <h2 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                    Gestão e Delegação de Competências — Vice-Tesoureiro
                  </h2>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  O <strong>Tesoureiro</strong> define quais operações delegáveis o <strong>Vice-Tesoureiro</strong> está autorizado a executar. As restantes restrições são institucionais e permanentes.
                </p>
              </div>
              {viceTreasuryConfig?.updatedAt && (
                <div className="text-[11px] text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 shrink-0">
                  Última atualização: <strong>{viceTreasuryConfig.updatedByName || 'Tesoureiro'}</strong> em{' '}
                  {formatDateTimeAO(viceTreasuryConfig.updatedAt)}
                </div>
              )}
            </div>

            {!isTreasurer && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-950 flex items-center gap-2">
                <Lock className="w-4 h-4 text-blue-900 shrink-0" />
                <span>
                  Apenas o <strong>Tesoureiro</strong> titular pode ativar ou revogar as permissões delegáveis abaixo. Acompanha abaixo o estado atual das tuas permissões e restrições institucionais.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Permissão 1: Analisar recibos/comprovativos reportados */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-900">
                      Analisar Comprovativos / Recibos Reportados
                    </h3>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${
                        viceTreasuryConfig?.allowAnalyzeReportedReceipts
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {viceTreasuryConfig?.allowAnalyzeReportedReceipts ? 'Permitido' : 'Bloqueado'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Autoriza o Vice-Tesoureiro a validar ou rejeitar comprovativos de pagamento reportados pelos membros no Portal do Membro, gerando o respetivo recibo oficial quando aprovados.
                  </p>
                </div>

                {isTreasurer && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextValue = !viceTreasuryConfig?.allowAnalyzeReportedReceipts;
                      const res = updateViceTreasurerPermissions({
                        allowAnalyzeReportedReceipts: nextValue,
                      });
                      if (res.success) {
                        showFeedback(
                          'success',
                          nextValue
                            ? 'Permissão concedida: o Vice-Tesoureiro pode agora analisar comprovativos reportados.'
                            : 'Permissão revogada: análise de comprovativos reportados bloqueada ao Vice-Tesoureiro.'
                        );
                      } else {
                        showFeedback('error', res.error || 'Erro ao atualizar permissão.');
                      }
                    }}
                    className={`w-full py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      viceTreasuryConfig?.allowAnalyzeReportedReceipts
                        ? 'bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200'
                        : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                    }`}
                  >
                    {viceTreasuryConfig?.allowAnalyzeReportedReceipts
                      ? 'Revogar Análise de Comprovativos'
                      : 'Permitir Análise de Comprovativos'}
                  </button>
                )}
              </div>

              {/* Permissão 2: Regularizar Quotas */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-900">
                      Regularizar Quotas de Membros
                    </h3>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${
                        viceTreasuryConfig?.allowRegularizeQuotas
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {viceTreasuryConfig?.allowRegularizeQuotas ? 'Permitido' : 'Bloqueado'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Autoriza o Vice-Tesoureiro a regularizar quotas individuais ou em lote na aba Regularização de Quotas e a emitir recibos vinculados à rubrica de Quota Fixa.
                  </p>
                </div>

                {isTreasurer && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextValue = !viceTreasuryConfig?.allowRegularizeQuotas;
                      const res = updateViceTreasurerPermissions({
                        allowRegularizeQuotas: nextValue,
                      });
                      if (res.success) {
                        showFeedback(
                          'success',
                          nextValue
                            ? 'Permissão concedida: o Vice-Tesoureiro pode agora regularizar quotas.'
                            : 'Permissão revogada: regularização de quotas bloqueada ao Vice-Tesoureiro.'
                        );
                      } else {
                        showFeedback('error', res.error || 'Erro ao atualizar permissão.');
                      }
                    }}
                    className={`w-full py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      viceTreasuryConfig?.allowRegularizeQuotas
                        ? 'bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200'
                        : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                    }`}
                  >
                    {viceTreasuryConfig?.allowRegularizeQuotas
                      ? 'Revogar Regularização de Quotas'
                      : 'Permitir Regularização de Quotas'}
                  </button>
                )}
              </div>
            </div>

            {/* Quadro informativo de competências fixas vs bloqueadas */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-2">
                <h4 className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>Operações Nativas do {ROLE_LABELS.vice_tesoureiro.label}</span>
                </h4>
                <ul className="text-xs text-emerald-900 space-y-1.5 list-disc list-inside">
                  <li>Consultar saldos, extratos de contas, recibos e rubricas financeiras.</li>
                  <li>Emitir recibos manuais oficiais (rubricas gerais; quota fixa depende da permissão acima).</li>
                  <li>Submeter novos pedidos de despesa para apreciação da Tesouraria/Direção.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/50 space-y-2">
                <h4 className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-rose-700" />
                  <span>Operações Permanentemente Bloqueadas</span>
                </h4>
                <ul className="text-xs text-rose-900 space-y-1.5 list-disc list-inside">
                  <li><strong>Despesas:</strong> Não pode aprovar, recusar nem executar pagamentos em nenhuma circunstância.</li>
                  <li><strong>Fecho Mensal e Reconciliação:</strong> Aba sempre oculta; não pode executar fecho mensal nem solicitar ou executar reabertura do mês.</li>
                  <li><strong>Configuração Fiscal:</strong> Não pode zerar dívidas, alterar valor das quotas nem eliminar contas ou rubricas.</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: Emissão de Recibo Oficial */}
      <Modal
        isOpen={isReceiptModalOpen}
        onClose={() => setIsReceiptModalOpen(false)}
        title="Emitir Recibo / Fatura Oficial do Clube de Embaixadores Pioneiros D'Alvorada"
        description="Registo formal de pagamento em Kz com geração automática de documento numerado (REC-2026-xxxx). Ao concluir a emissão, a operação é registada e o formulário é fechado imediatamente."
        maxWidth="lg"
      >
        <form onSubmit={handleReceiptSubmit} className="space-y-4 text-xs">
          {receiptFormError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs flex items-center justify-between">
              <span>{receiptFormError}</span>
              <button
                type="button"
                onClick={() => setReceiptFormError(null)}
                className="text-rose-500 hover:text-rose-800 font-bold ml-2 text-sm"
              >
                ×
              </button>
            </div>
          )}
          <div>
            <label className="block text-slate-700 font-semibold mb-1">
              Membro Titular / Doador {isDonation && <span className="text-blue-900 font-bold">(Doação: Membro registado ou nome personalizado)</span>}
            </label>
            <select
              value={receiptForm.memberId}
              onChange={(e) => setReceiptForm({ ...receiptForm, memberId: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 mb-2"
            >
              <option value="CUSTOM">-- Outro Titular / Doador Externo (Personalizado) --</option>
              {state.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName} ({m.manualNumber})
                </option>
              ))}
            </select>

            {(receiptForm.memberId === 'CUSTOM' || isDonation) && (
              <input
                type="text"
                placeholder={isDonation ? "Nome do Doador / Titular (Opcional se selecionado membro acima)" : "Nome do Titular / Doador"}
                value={receiptForm.customDonorName}
                onChange={(e) => setReceiptForm({ ...receiptForm, customDonorName: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                required={receiptForm.memberId === 'CUSTOM'}
              />
            )}
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Taxa / Quota Institucional</label>
            {isViceTreasurer && !canRegularize && (
              <div className="mb-2 p-2.5 bg-amber-50 border border-amber-200 rounded text-[11px] text-amber-900">
                Rubricas de <strong>Quota Regular</strong> encontram-se ocultas porque o Tesoureiro ainda não concedeu permissão de regularização de quotas.
              </div>
            )}
            <select
              value={
                selectableInstitutionalFees.some((f) => f.id === receiptForm.feeDefinitionId)
                  ? receiptForm.feeDefinitionId
                  : selectableInstitutionalFees[0]?.id || ''
              }
              onChange={(e) => {
                const nextFeeId = e.target.value;
                const nextFee = selectableInstitutionalFees.find((f) => f.id === nextFeeId);
                const resolvedTarget = resolveFeeTargetAccount({
                  feeDefinitionId: nextFeeId,
                  fees: selectableInstitutionalFees,
                  accounts: state.accounts,
                  settings: state.settings,
                  paymentMethod: receiptForm.paymentMethod,
                  fallbackAccountId: nextFee?.accountId || receiptForm.accountId,
                });
                setReceiptForm({
                  ...receiptForm,
                  feeDefinitionId: nextFeeId,
                  accountId: resolvedTarget?.id || receiptForm.accountId,
                });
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
            <label className="block text-slate-700 font-semibold mb-1">Conta Financeira Institucional de Destino</label>
            <select
              value={receiptForm.accountId}
              onChange={(e) => setReceiptForm({ ...receiptForm, accountId: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 bg-white"
              required
            >
              {state.accounts.filter(a => a.active).map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.type.toUpperCase()}) · {formatKz(acc.currentBalanceInCents)}
                </option>
              ))}
            </select>
            {renderSplitNoticeForAccount(receiptForm.accountId)}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Período de Referência</label>
              <input
                type="text"
                placeholder="Ex: Março 2026"
                value={receiptForm.periodLabel}
                onChange={(e) => setReceiptForm({ ...receiptForm, periodLabel: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Valor em Kz</label>
              <input
                type="text"
                placeholder="Ex: 2500"
                value={receiptForm.amountStr}
                onChange={(e) => setReceiptForm({ ...receiptForm, amountStr: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Método de Liquidação</label>
              <select
                value={receiptForm.paymentMethod}
                onChange={(e) => setReceiptForm({ ...receiptForm, paymentMethod: e.target.value as PaymentMethod })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
              >
                <option value="multicaixa_express">Multicaixa Express</option>
                <option value="transferencia_bancaria">Transferência Bancária</option>
                <option value="deposito_bancario">Depósito Bancário</option>
                <option value="numerario">Numerário (Dinheiro Físico)</option>
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsReceiptModalOpen(false)}
              className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded shadow-xs"
            >
              Emitir Recibo / Fatura Oficial
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL 2: Solicitação de Despesa */}
      <Modal
        isOpen={isExpenseModalOpen}
        onClose={() => setIsExpenseModalOpen(false)}
        title="Novo Pedido de Despesa Institucional"
        description="Todas as despesas requerem aprovação orçamental prévia da Direção antes do pagamento efetivo."
        maxWidth="md"
      >
        <form onSubmit={handleExpenseSubmit} className="space-y-4 text-xs">
          {expenseFormError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs flex items-center justify-between">
              <span>{expenseFormError}</span>
              <button
                type="button"
                onClick={() => setExpenseFormError(null)}
                className="text-rose-500 hover:text-rose-800 font-bold ml-2 text-sm"
              >
                ×
              </button>
            </div>
          )}
          <div>
            <label className="block text-slate-700 font-semibold mb-1">Título da Despesa</label>
            <input
              type="text"
              placeholder="Ex: Aquisição de botijas de gás para acampamento"
              value={expenseForm.title}
              onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Montante Estimado em Kz</label>
              <input
                type="text"
                placeholder="Ex: 35000"
                value={expenseForm.amountStr}
                onChange={(e) => setExpenseForm({ ...expenseForm, amountStr: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Rubrica Orçamental</label>
              <select
                value={expenseForm.category}
                onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
              >
                <option value="Material de Instrução">Material de Instrução</option>
                <option value="Saúde e Primeiros Socorros">Saúde e Primeiros Socorros</option>
                <option value="Logística e Transporte">Logística e Transporte</option>
                <option value="Alimentação">Alimentação</option>
                <option value="Outro">Outro</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">
              Conta Financeira Estipulada para Saída / Débito
            </label>
            <select
              value={expenseForm.accountId}
              onChange={(e) => setExpenseForm({ ...expenseForm, accountId: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 bg-white"
            >
              {state.accounts.filter((a) => a.active).map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.type.toUpperCase()}) — Saldo: {formatKz(acc.currentBalanceInCents)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">
              Atividade Associada (Opcional)
            </label>
            <select
              value={expenseForm.activityId}
              onChange={(e) => setExpenseForm({ ...expenseForm, activityId: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 bg-white"
            >
              <option value="">Despesa Geral do Clube (Sem atividade específica)</option>
              {state.activities
                .slice()
                .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''))
                .map((act) => (
                  <option key={act.id} value={act.id}>
                    {act.title} ({formatDateAO(act.startDate)})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Justificação e Detalhes</label>
            <textarea
              rows={3}
              placeholder="Explique a finalidade da despesa para avaliação da Direção..."
              value={expenseForm.description}
              onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
              required
            />
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">
              Anexar Fatura / Orçamento (Opcional · Imagem ou PDF até 2 MB)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg text-slate-700 font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{isProcessingExpenseFile ? 'A processar...' : 'Escolher Ficheiro'}</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setIsProcessingExpenseFile(true);
                    setExpenseFormError(null);
                    try {
                      const processed = await processProofFile(file);
                      setExpenseForm((prev) => ({
                        ...prev,
                        invoiceFileName: processed.fileName,
                        invoiceBase64: processed.base64,
                      }));
                    } catch (err: any) {
                      setExpenseFormError(err?.message || 'Erro ao anexar fatura.');
                    } finally {
                      setIsProcessingExpenseFile(false);
                      e.target.value = '';
                    }
                  }}
                />
              </label>
              {expenseForm.invoiceFileName && (
                <div className="flex items-center gap-2 text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                  <Paperclip className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate max-w-[200px]">{expenseForm.invoiceFileName}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setExpenseForm((prev) => ({
                        ...prev,
                        invoiceFileName: undefined,
                        invoiceBase64: undefined,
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

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsExpenseModalOpen(false)}
              className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isProcessingExpenseFile}
              className="px-4 py-1.5 font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded shadow-xs"
            >
              Submeter Pedido
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL 3: Reabertura de Mês Fiscal */}
      {isReopenModalOpen && canSeeClosingsTab && (
        <Modal
          isOpen={isReopenModalOpen}
          onClose={() => {
            setIsReopenModalOpen(false);
            setReopenModalError(null);
          }}
          title="Reabertura Autorizada de Mês Fiscal"
          description="Operação crítica: a reabertura exige autorização da Direção e fundamentação gravada em auditoria."
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded text-amber-900">
              Esta ação destranca o período fiscal para retificação de lançamentos. O evento será integralmente auditado.
            </div>

            {reopenModalError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs">
                {reopenModalError}
              </div>
            )}

            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Motivo e Justificação da Reabertura <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                placeholder="Ex: Regularização de comprovativo bancário pendente referente a Março..."
                value={reopenReason}
                onChange={(e) => {
                  setReopenReason(e.target.value);
                  setReopenModalError(null);
                }}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsReopenModalOpen(false);
                  setReopenModalError(null);
                }}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (selectedClosingId) {
                    const res = reopenFiscalMonth(selectedClosingId, reopenReason);
                    if (res.success) {
                      setIsReopenModalOpen(false);
                      setReopenReason('');
                      setReopenModalError(null);
                      setSelectedClosingId(null);
                      showFeedback('success', 'Mês fiscal reaberto com sucesso.');
                    } else {
                      setReopenModalError(res.error || 'Erro ao reabrir fecho fiscal.');
                    }
                  }
                }}
                className="px-4 py-1.5 font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded shadow-xs cursor-pointer"
              >
                Autorizar Reabertura
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 4: Anulação de Recibo */}
      {selectedReceiptToCancel && (
        <Modal
          isOpen={Boolean(selectedReceiptToCancel)}
          onClose={() => setSelectedReceiptToCancel(null)}
          title={`Anular Recibo ${selectedReceiptToCancel.receiptNumber}`}
          description="A anulação preserva o registo histórico e estorna o saldo na conta financeira correspondente."
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-rose-50 border border-rose-200 rounded text-rose-900">
              O número {selectedReceiptToCancel.receiptNumber} ficará gravado como cancelado e nunca poderá ser reutilizado.
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Motivo obrigatório da anulação <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                placeholder="Ex: Emissão com montante duplicado por erro de digitação..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSelectedReceiptToCancel(null)}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleCancelReceiptConfirm}
                className="px-4 py-1.5 font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded shadow-xs"
              >
                Confirmar Anulação
              </button>
            </div>
          </div>
        </Modal>
      )}

      {isCreateAccountModalOpen && (
        <Modal
          isOpen={isCreateAccountModalOpen}
          onClose={() => setIsCreateAccountModalOpen(false)}
          title="Nova Conta Financeira"
          description="Crie uma nova conta (Caixa, Banco ou Fundo) para gestão de numerário."
          maxWidth="sm"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const formData = new FormData(e.currentTarget);
              const name = formData.get('name') as string;
              const type = formData.get('type') as any;
              const accountNumber = formData.get('accountNumber') as string;
              const initialBalance = parseKzToCents(formData.get('initialBalance') as string);
              
              createTreasuryAccount({
                name,
                type,
                accountNumber: accountNumber || undefined,
                initialBalanceInCents: initialBalance,
              });
              setIsCreateAccountModalOpen(false);
            }}
            className="space-y-4 text-xs"
          >
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Nome da Conta</label>
              <input name="name" className="w-full p-2 border border-slate-200 rounded" required />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Tipo de Conta</label>
              <select name="type" className="w-full p-2 border border-slate-200 rounded" required>
                <option value="caixa">Caixa</option>
                <option value="banco">Banco</option>
                <option value="fundo">Fundo</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Número de Conta (Opcional)</label>
              <input name="accountNumber" className="w-full p-2 border border-slate-200 rounded" />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Saldo Inicial (Kz)</label>
              <input name="initialBalance" type="number" defaultValue="0" className="w-full p-2 border border-slate-200 rounded" required />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setIsCreateAccountModalOpen(false)} className="px-3 py-1.5 text-slate-600">Cancelar</button>
              <button type="submit" className="px-4 py-1.5 bg-blue-900 text-white rounded">Criar Conta</button>
            </div>
          </form>
        </Modal>
      )}

      {accountToDelete && (
        <Modal
          isOpen={Boolean(accountToDelete)}
          onClose={() => setAccountToDelete(null)}
          title={`Remover Conta "${accountToDelete.name}"`}
          description="A remoção desta conta financeira é definitiva."
          maxWidth="sm"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-rose-50 border border-rose-200 rounded text-rose-900">
              Tem certeza que deseja remover a conta <strong>{accountToDelete.name}</strong>?
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAccountToDelete(null)}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = deleteTreasuryAccount(accountToDelete.id);
                  if (!res.success) {
                    showFeedback('error', res.error || 'Erro ao remover conta.');
                  } else {
                    showFeedback('success', 'Conta financeira removida com sucesso.');
                  }
                  setAccountToDelete(null);
                }}
                className="px-4 py-1.5 font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded shadow-xs"
              >
                Sim, Remover Conta
              </button>
            </div>
          </div>
        </Modal>
      )}

      {feeToDelete && (
        <Modal
          isOpen={Boolean(feeToDelete)}
          onClose={() => setFeeToDelete(null)}
          title={`Remover Rubrica "${feeToDelete.title}"`}
          description="A remoção desta rubrica financeira é definitiva."
          maxWidth="sm"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-rose-50 border border-rose-200 rounded text-rose-900">
              Tem certeza que deseja remover a rubrica <strong>{feeToDelete.title}</strong>?
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFeeToDelete(null)}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = deleteFeeDefinition(feeToDelete.id);
                  if (!res.success) {
                    showFeedback('error', res.error || 'Erro ao remover rubrica.');
                  } else {
                    showFeedback('success', 'Rubrica financeira removida com sucesso.');
                  }
                  setFeeToDelete(null);
                }}
                className="px-4 py-1.5 font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded shadow-xs"
              >
                Sim, Remover Rubrica
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal de Impressão de Documento */}
      <PrintDocumentModal
        document={printedDocument}
        onClose={() => setPrintedDocument(null)}
      />

      {/* Modal Oficial de Visualização de Comprovativo Anexado pelo Membro */}
      <ProofDocumentViewerModal
        proof={selectedProofToView}
        onClose={() => setSelectedProofToView(null)}
        onApprove={(proofId, targetAccountId) => {
          const res = verifyPaymentProof(proofId, true, undefined, targetAccountId);
          if (!res.success) {
            showFeedback('error', res.error || 'Erro ao aprovar comprovativo.');
          } else {
            showFeedback(
              'success',
              res.enrollmentApprovedName
                ? `Recebimento confirmado, recibo emitido e inscrição de "${res.enrollmentApprovedName}" concluída em Membros Registados!`
                : res.reconfirmationApprovedName
                ? `Taxa de reconfirmação de "${res.reconfirmationApprovedName}" confirmada, recibo emitido e acesso às credenciais liberado!`
                : 'Comprovativo aprovado e recibo emitido com sucesso.',
              res.certificate
            );
            setSelectedProofToView(null);
          }
        }}
        onReject={(proof) => {
          setSelectedProofToView(null);
          setSelectedProofToReject(proof);
          setProofRejectReason('');
          setProofRejectError(null);
        }}
      />
      {/* MODAL: Fecho Mensal e Reconciliação */}
      {isCloseMonthModalOpen && canSeeClosingsTab && (
        <Modal
          isOpen={isCloseMonthModalOpen}
          onClose={() => {
            setIsCloseMonthModalOpen(false);
            setClosingModalError(null);
          }}
          title="Confirmar Fecho Mensal e Reconciliação"
          description={`Encerramento e bloqueio de lançamentos de ${getMonthNamePT(closingMonth)} de ${closingYear}.`}
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            {closingModalError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs">
                {closingModalError}
              </div>
            )}

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Receitas ({closingPreview.receiptsCount} recibos):</span>
                <span className="font-mono font-bold text-emerald-700">
                  {formatKz(closingPreview.totalIncomeInCents)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Despesas Liquidadas ({closingPreview.expensesCount}):</span>
                <span className="font-mono font-bold text-rose-700">
                  {formatKz(closingPreview.totalExpenseInCents)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                <span className="font-bold text-slate-800">Resultado Líquido do Período:</span>
                <span className="font-mono font-black text-blue-950">
                  {formatKz(closingPreview.closingBalanceInCents)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                <span className="text-slate-600">Saldo Sistema vs Conferido:</span>
                <span className="font-mono font-semibold text-slate-900">
                  {formatKz(closingPreview.systemAccountsBalanceInCents)} /{' '}
                  {formatKz(closingPreview.reconciledPhysicalBalanceInCents)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Diferença de Reconciliação:</span>
                <span
                  className={`font-mono font-bold ${
                    closingPreview.varianceInCents === 0
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                  }`}
                >
                  {formatKz(closingPreview.varianceInCents)} (
                  {closingPreview.reconciliationStatus === 'conciliado' ? 'Conciliado' : 'Divergência'})
                </span>
              </div>
            </div>

            {(closingPreview.pendingProofsCount > 0 || closingPreview.pendingExpensesCount > 0) && (
              <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg text-[11px]">
                <strong>Aviso:</strong> Existem {closingPreview.pendingProofsCount} comprovativo(s) pendente(s) e{' '}
                {closingPreview.pendingExpensesCount} despesa(s) em aberto neste período.
              </div>
            )}

            <p className="text-slate-600">
              Ao confirmar, o mês de <strong>{getMonthNamePT(closingMonth)}/{closingYear}</strong> ficará bloqueado contra novos lançamentos ou anulações até eventual reabertura autorizada pela Direção.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsCloseMonthModalOpen(false);
                  setClosingModalError(null);
                }}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = closeFiscalMonth(closingYear, closingMonth, {
                    verifiedBalancesByAccountId,
                    reconciliationNotes,
                  });
                  if (res.success) {
                    setIsCloseMonthModalOpen(false);
                    setClosingModalError(null);
                    setVerifiedBalanceStrs({});
                    setReconciliationNotes('');
                    showFeedback(
                      'success',
                      `Fecho mensal de ${getMonthNamePT(closingMonth)}/${closingYear} concluído e reconciliado com sucesso.`
                    );
                  } else {
                    setClosingModalError(res.error || 'Erro ao executar fecho mensal.');
                  }
                }}
                className="px-4 py-1.5 font-semibold bg-blue-900 hover:bg-blue-800 text-white rounded cursor-pointer"
              >
                Confirmar Fecho e Bloquear Período
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: Seleção de Conta para Pagamento */}
      {paymentModalData && (() => {
        const targetExp = state.expenses.find((e) => e.id === paymentModalData.expenseId);
        const selectedAcc = state.accounts.find((a) => a.id === paymentModalData.accountId);
        const hasSufficient = selectedAcc && targetExp ? selectedAcc.currentBalanceInCents >= targetExp.amountInCents : false;

        return (
          <Modal
            isOpen={Boolean(paymentModalData)}
            onClose={() => {
              setPaymentModalData(null);
              setPaymentError(null);
            }}
            title="Efetuar Pagamento de Despesa"
            description="Selecione a conta institucional de onde será debitado o montante desta despesa."
            maxWidth="md"
          >
            <div className="space-y-4 text-xs">
              {targetExp && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <div className="text-slate-500 font-semibold text-[11px]">Despesa a Pagar:</div>
                  <div className="font-bold text-sm text-slate-900">{targetExp.title}</div>
                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-slate-600">Categoria: <strong className="text-slate-800">{targetExp.category}</strong></span>
                    <span className="text-sm font-black text-blue-900">{formatKz(targetExp.amountInCents)}</span>
                  </div>
                </div>
              )}

              {paymentError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs">
                  {paymentError}
                </div>
              )}

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Conta Financeira Institucional para Débito</label>
                <select
                  value={paymentModalData.accountId}
                  onChange={(e) => {
                    setPaymentModalData({ ...paymentModalData, accountId: e.target.value });
                    setPaymentError(null);
                  }}
                  className="w-full p-2.5 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-900 bg-white font-medium"
                >
                  {state.accounts.filter(a => a.active).map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.type.toUpperCase()}) — Saldo: {formatKz(acc.currentBalanceInCents)}
                    </option>
                  ))}
                </select>
              </div>

              {selectedAcc && targetExp && !hasSufficient && (
                <div className="p-3 bg-amber-50 border border-amber-300 text-amber-900 rounded-lg text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Saldo Insuficiente na Conta Selecionada</div>
                    <div>
                      A conta <strong>{selectedAcc.name}</strong> possui apenas <strong>{formatKz(selectedAcc.currentBalanceInCents)}</strong> disponíveis, mas a despesa é de <strong>{formatKz(targetExp.amountInCents)}</strong>.
                    </div>
                    <div className="mt-1 text-slate-700">
                      Por favor selecione outra conta institucional com saldo suficiente para concluir o pagamento.
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Comprovativo de Pagamento (Opcional · Imagem ou PDF até 2 MB)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg text-slate-700 font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isProcessingExpenseFile ? 'A processar...' : 'Anexar Comprovativo'}</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setIsProcessingExpenseFile(true);
                        setPaymentError(null);
                        try {
                          const processed = await processProofFile(file);
                          setPaymentModalData((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  proofFileName: processed.fileName,
                                  proofBase64: processed.base64,
                                }
                              : prev
                          );
                        } catch (err: any) {
                          setPaymentError(err?.message || 'Erro ao anexar comprovativo.');
                        } finally {
                          setIsProcessingExpenseFile(false);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                  {paymentModalData.proofFileName && (
                    <div className="flex items-center gap-2 text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                      <Paperclip className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate max-w-[200px]">{paymentModalData.proofFileName}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPaymentModalData((prev) =>
                            prev ? { ...prev, proofFileName: undefined, proofBase64: undefined } : prev
                          )
                        }
                        className="text-rose-700 font-bold hover:underline cursor-pointer"
                      >
                        Remover
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setPaymentModalData(null);
                    setPaymentError(null);
                  }}
                  className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!hasSufficient || isProcessingExpenseFile}
                  onClick={() => {
                    setPaymentError(null);
                    const res = payExpense(
                      paymentModalData.expenseId,
                      paymentModalData.accountId,
                      paymentModalData.proofFileName,
                      paymentModalData.proofBase64
                        ? {
                            fileName: paymentModalData.proofFileName,
                            base64: paymentModalData.proofBase64,
                          }
                        : undefined
                    );
                    if (res.success) {
                      setPaymentModalData(null);
                      setPaymentError(null);
                      showFeedback('success', 'Despesa liquidada com sucesso.');
                    } else {
                      setPaymentError(res.error || 'Erro ao processar pagamento.');
                    }
                  }}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 disabled:hover:bg-emerald-700 text-white font-semibold rounded-lg shadow-xs transition-colors"
                >
                  Confirmar Pagamento
                </button>
              </div>
            </div>
          </Modal>
        );
      })()}

      {/* MODAL: Rejeitar / Não Aprovar Despesa */}
      {rejectModalData && (
        <Modal
          isOpen={Boolean(rejectModalData)}
          onClose={() => {
            setRejectModalData(null);
            setRejectReason('');
            setRejectError(null);
          }}
          title="Não Aprovar / Rejeitar Despesa"
          description="Indique o motivo pelo qual esta despesa não é aprovada para efeitos de auditoria."
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
              <div className="text-slate-500 font-semibold text-[11px]">Despesa a Rejeitar:</div>
              <div className="font-bold text-sm text-slate-900">{rejectModalData.title}</div>
              <div className="text-xs text-rose-800 font-bold">Valor: {formatKz(rejectModalData.amountInCents)}</div>
            </div>

            {rejectError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs">
                {rejectError}
              </div>
            )}

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Motivo da Não Aprovação *</label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => {
                  setRejectReason(e.target.value);
                  setRejectError(null);
                }}
                placeholder="Ex: Despesa fora do orçamento aprovado para este mês."
                className="w-full p-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-rose-700"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setRejectModalData(null);
                  setRejectReason('');
                  setRejectError(null);
                }}
                className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!rejectReason.trim()) {
                    setRejectError('Por favor introduza o motivo da não aprovação.');
                    return;
                  }
                  const res = rejectExpense(rejectModalData.expenseId, rejectReason.trim());
                  if (res.success) {
                    setRejectModalData(null);
                    setRejectReason('');
                    setRejectError(null);
                  } else {
                    setRejectError(res.error || 'Erro ao rejeitar despesa.');
                  }
                }}
                className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white font-semibold rounded-lg shadow-xs transition-colors"
              >
                Confirmar Não Aprovação
              </button>
            </div>
          </div>
        </Modal>
      )}

      {selectedProofToReject && (
        <Modal
          isOpen={Boolean(selectedProofToReject)}
          onClose={() => setSelectedProofToReject(null)}
          title={`Rejeitar Comprovativo "${selectedProofToReject.id}"`}
          description="Informe o motivo pelo qual este comprovativo de pagamento está a ser rejeitado."
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
              <div className="text-slate-500 font-semibold text-[11px]">Membro: {selectedProofToReject.memberName}</div>
              <div className="font-bold text-sm text-slate-900">Taxa: {selectedProofToReject.feeTitle}</div>
              <div className="text-xs text-rose-800 font-bold">Valor: {formatKz(selectedProofToReject.amountInCents)}</div>
            </div>

            {proofRejectError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs">
                {proofRejectError}
              </div>
            )}

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Motivo da Rejeição *</label>
              <textarea
                rows={3}
                value={proofRejectReason}
                onChange={(e) => {
                  setProofRejectReason(e.target.value);
                  setProofRejectError(null);
                }}
                placeholder="Ex: Talão ilegível, valor divergente ou referência bancária inválida."
                className="w-full p-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-rose-700"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedProofToReject(null)}
                className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!proofRejectReason.trim()) {
                    setProofRejectError('Por favor introduza o motivo da rejeição.');
                    return;
                  }
                  const res = verifyPaymentProof(selectedProofToReject.id, false, proofRejectReason.trim());
                  if (res.success) {
                    const rejectedName = selectedProofToReject.memberName;
                    setSelectedProofToReject(null);
                    setProofRejectReason('');
                    setProofRejectError(null);
                    if (res.escalatedToDirectorName) {
                      showFeedback(
                        'success',
                        `Comprovativo recusado pela Tesouraria. A inscrição de "${res.escalatedToDirectorName}" foi encaminhada ao Diretor para decisão definitiva.`
                      );
                    } else if (res.reconfirmationRejectedEscalatedName) {
                      showFeedback(
                        'success',
                        `Taxa de reconfirmação de "${res.reconfirmationRejectedEscalatedName}" recusada pela Tesouraria. O Diretor foi notificado para solicitar reenvio ou atenuar o pagamento.`
                      );
                    } else {
                      showFeedback(
                        'success',
                        `Comprovativo de "${rejectedName}" recusado com registo do motivo.`
                      );
                    }
                  } else {
                    setProofRejectError(res.error || 'Erro ao rejeitar comprovativo.');
                  }
                }}
                className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white font-semibold rounded-lg shadow-xs transition-colors"
              >
                Confirmar Rejeição
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: Definir / Alterar Valor das Quotas (Gated por Grelha de Permissões) */}
      {isQuotaConfigModalOpen && (
        <Modal
          isOpen={isQuotaConfigModalOpen}
          onClose={() => setIsQuotaConfigModalOpen(false)}
          title="Configuração e Valor das Quotas"
          description="Defina o valor da quota cobrada por domingo (ou mês). Ao guardar, todo o sistema recalcula automaticamente os saldos devidos."
          maxWidth="md"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setQuotaConfigError(null);
              const amountCents = parseKzToCents(quotaConfigForm.amountStr);
              if (amountCents < 0 || Number.isNaN(amountCents)) {
                setQuotaConfigError('Introduza um valor válido em Kwanzas (Kz).');
                return;
              }
              let categoryAmountsInCents: Partial<Record<MemberCategory, number>> | undefined = undefined;
              if (quotaConfigForm.useCategoryOverrides) {
                const overrides: Partial<Record<MemberCategory, number>> = {};
                if (quotaConfigForm.embaixadorStr.trim()) {
                  overrides.embaixador = parseKzToCents(quotaConfigForm.embaixadorStr);
                }
                if (quotaConfigForm.liderStr.trim()) {
                  overrides.lider = parseKzToCents(quotaConfigForm.liderStr);
                }
                if (quotaConfigForm.aspiranteStr.trim()) {
                  overrides.aspirante = parseKzToCents(quotaConfigForm.aspiranteStr);
                }
                if (Object.keys(overrides).length > 0) {
                  categoryAmountsInCents = overrides;
                }
              }

              const res = updateQuotaConfig({
                amountInCents: amountCents,
                frequency: quotaConfigForm.frequency,
                cycleStartDate: quotaConfigForm.cycleStartDate,
                respectMemberJoinDate: quotaConfigForm.respectMemberJoinDate,
                categoryAmountsInCents,
                defaultAccountId: quotaConfigForm.defaultAccountId || undefined,
              });

              if (res.success) {
                setIsQuotaConfigModalOpen(false);
                showFeedback(
                  'success',
                  `Valor da quota atualizado para ${formatKz(amountCents)}. Todos os saldos foram recalculados.`
                );
              } else {
                setQuotaConfigError(res.error || 'Erro ao atualizar configuração de quotas.');
              }
            }}
            className="space-y-4 text-xs"
          >
            {quotaConfigError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg">
                {quotaConfigError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Valor Padrão da Quota (Kz) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={quotaConfigForm.amountStr}
                  onChange={(e) => setQuotaConfigForm({ ...quotaConfigForm, amountStr: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-900 font-bold"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Regime de Cobrança
                </label>
                <select
                  value={quotaConfigForm.frequency}
                  onChange={(e) =>
                    setQuotaConfigForm({
                      ...quotaConfigForm,
                      frequency: e.target.value as QuotaBillingFrequency,
                    })
                  }
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white focus:ring-1 focus:ring-blue-900"
                >
                  <option value="domingo">Cada Domingo (Semanal)</option>
                  <option value="mensal">Mensal</option>
                </select>
              </div>
            </div>

            {activeTreasuryAccounts.length > 0 && (
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Conta de Alocação dos Valores da Quota
                </label>
                <select
                  value={quotaConfigForm.defaultAccountId}
                  onChange={(e) =>
                    setQuotaConfigForm({ ...quotaConfigForm, defaultAccountId: e.target.value })
                  }
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white focus:ring-1 focus:ring-blue-900 font-semibold"
                >
                  {activeTreasuryAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.type.toUpperCase()})
                    </option>
                  ))}
                </select>
                {renderSplitNoticeForAccount(quotaConfigForm.defaultAccountId)}
              </div>
            )}

            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Data de Início da Contagem no Ciclo
              </label>
              <input
                type="date"
                value={quotaConfigForm.cycleStartDate}
                onChange={(e) =>
                  setQuotaConfigForm({ ...quotaConfigForm, cycleStartDate: e.target.value })
                }
                className="w-full p-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>

            <label className="flex items-start gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={quotaConfigForm.respectMemberJoinDate}
                onChange={(e) =>
                  setQuotaConfigForm({ ...quotaConfigForm, respectMemberJoinDate: e.target.checked })
                }
                className="mt-0.5 rounded border-slate-300 text-blue-900"
              />
              <div>
                <span className="font-semibold text-slate-800 block">
                  Respeitar data de admissão de novos membros
                </span>
                <span className="text-[11px] text-slate-500">
                  Membros inscritos após o início do ciclo pagam apenas pelos{' '}
                  {quotaConfigForm.frequency === 'domingo' ? 'domingos' : 'meses'} a partir da entrada no clube.
                </span>
              </div>
            </label>

            <div className="border-t border-slate-100 pt-2">
              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={quotaConfigForm.useCategoryOverrides}
                  onChange={(e) =>
                    setQuotaConfigForm({ ...quotaConfigForm, useCategoryOverrides: e.target.checked })
                  }
                  className="rounded border-slate-300 text-blue-900"
                />
                <span>Definir valores diferenciados por categoria (opcional)</span>
              </label>

              {quotaConfigForm.useCategoryOverrides && (
                <div className="grid grid-cols-3 gap-2 mt-2.5 p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Embaixador (Kz)</label>
                    <input
                      type="number"
                      min={0}
                      placeholder={quotaConfigForm.amountStr}
                      value={quotaConfigForm.embaixadorStr}
                      onChange={(e) =>
                        setQuotaConfigForm({ ...quotaConfigForm, embaixadorStr: e.target.value })
                      }
                      className="w-full p-1.5 border border-slate-200 rounded bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Líder (Kz)</label>
                    <input
                      type="number"
                      min={0}
                      placeholder={quotaConfigForm.amountStr}
                      value={quotaConfigForm.liderStr}
                      onChange={(e) =>
                        setQuotaConfigForm({ ...quotaConfigForm, liderStr: e.target.value })
                      }
                      className="w-full p-1.5 border border-slate-200 rounded bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Aspirante (Kz)</label>
                    <input
                      type="number"
                      min={0}
                      placeholder={quotaConfigForm.amountStr}
                      value={quotaConfigForm.aspiranteStr}
                      onChange={(e) =>
                        setQuotaConfigForm({ ...quotaConfigForm, aspiranteStr: e.target.value })
                      }
                      className="w-full p-1.5 border border-slate-200 rounded bg-white text-xs"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsQuotaConfigModalOpen(false)}
                className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white font-semibold rounded-lg shadow-xs"
              >
                Guardar e Recalcular Quotas
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: Regularizar Quota do Membro */}
      {regularizeTarget && (
        <Modal
          isOpen={Boolean(regularizeTarget)}
          onClose={() => setRegularizeTarget(null)}
          title={`Regularizar Quota · ${regularizeTarget.member.fullName}`}
          description={`Registo de pagamento de quota com emissão imediata de recibo oficial (${regularizeTarget.member.manualNumber}).`}
          maxWidth="md"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setRegularizeError(null);
              const cents = parseKzToCents(regularizeForm.amountStr);
              if (cents <= 0) {
                setRegularizeError('O montante a regularizar deve ser superior a zero.');
                return;
              }
              const res = regularizeMemberQuota({
                memberId: regularizeTarget.member.id,
                amountPaidInCents: cents,
                paymentMethod: regularizeForm.paymentMethod,
                accountId: regularizeForm.accountId,
                periodLabel: regularizeForm.periodLabel,
                referenceOrProof: regularizeForm.referenceOrProof,
                notes: regularizeForm.notes,
              });
              if (res.success) {
                setRegularizeTarget(null);
                showFeedback(
                  'success',
                  `Quota de ${regularizeTarget.member.fullName} regularizada! Recibo ${res.receiptNumber} emitido.`
                );
              } else {
                setRegularizeError(res.error || 'Erro ao regularizar quota.');
              }
            }}
            className="space-y-4 text-xs"
          >
            {regularizeError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg">
                {regularizeError}
              </div>
            )}

            {/* Resumo instantâneo do membro */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-[10px] text-slate-500 uppercase font-bold">Total Devido</div>
                <div className="font-black text-slate-900 text-sm">
                  {formatKz(regularizeTarget.totalDueInCents)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 uppercase font-bold">Já Pago</div>
                <div className="font-black text-emerald-700 text-sm">
                  {formatKz(regularizeTarget.totalPaidInCents)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 uppercase font-bold">Em Dívida</div>
                <div
                  className={`font-black text-sm ${
                    regularizeTarget.balanceDueInCents > 0 ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {formatKz(regularizeTarget.balanceDueInCents)}
                </div>
              </div>
            </div>

            {/* Atalhos de preenchimento rápido */}
            <div className="flex flex-wrap gap-1.5">
              {regularizeTarget.balanceDueInCents > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setRegularizeForm({
                      ...regularizeForm,
                      amountStr: String(Math.round(regularizeTarget.balanceDueInCents / 100)),
                    })
                  }
                  className="px-2.5 py-1 text-[11px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-md"
                >
                  Total em Dívida ({formatKz(regularizeTarget.balanceDueInCents)})
                </button>
              )}
              {[1, 2, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() =>
                    setRegularizeForm({
                      ...regularizeForm,
                      amountStr: String(
                        Math.round((regularizeTarget.unitQuotaInCents * n) / 100)
                      ),
                    })
                  }
                  className="px-2.5 py-1 text-[11px] font-semibold bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 rounded-md"
                >
                  {n}{' '}
                  {regularizeTarget.frequency === 'domingo'
                    ? n === 1
                      ? 'Domingo'
                      : 'Domingos'
                    : n === 1
                    ? 'Mês'
                    : 'Meses'}{' '}
                  ({formatKz(regularizeTarget.unitQuotaInCents * n)})
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Montante a Pagar (Kz) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  step="1"
                  value={regularizeForm.amountStr}
                  onChange={(e) =>
                    setRegularizeForm({ ...regularizeForm, amountStr: e.target.value })
                  }
                  className="w-full p-2 border border-slate-200 rounded-lg font-bold focus:ring-1 focus:ring-blue-900"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Método de Pagamento</label>
                <select
                  value={regularizeForm.paymentMethod}
                  onChange={(e) => {
                    const method = e.target.value as PaymentMethod;
                    const preferred =
                      method === 'numerario'
                        ? state.accounts.find((a) => a.type === 'caixa' && a.active)?.id
                        : state.accounts.find((a) => a.type === 'banco' && a.active)?.id;
                    setRegularizeForm({
                      ...regularizeForm,
                      paymentMethod: method,
                      accountId: preferred || regularizeForm.accountId,
                    });
                  }}
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white focus:ring-1 focus:ring-blue-900"
                >
                  <option value="numerario">Numerário (Caixa)</option>
                  <option value="multicaixa_express">Multicaixa Express</option>
                  <option value="transferencia_bancaria">Transferência Bancária</option>
                  <option value="deposito_bancario">Depósito Bancário</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Conta de Destino</label>
              <select
                value={regularizeForm.accountId}
                onChange={(e) =>
                  setRegularizeForm({ ...regularizeForm, accountId: e.target.value })
                }
                className="w-full p-2 border border-slate-200 rounded-lg bg-white focus:ring-1 focus:ring-blue-900"
                required
              >
                {state.accounts
                  .filter((a) => a.active)
                  .map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.type.toUpperCase()}) — Saldo: {formatKz(acc.currentBalanceInCents)}
                    </option>
                  ))}
              </select>
              {renderSplitNoticeForAccount(regularizeForm.accountId)}
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Descrição / Período</label>
              <input
                type="text"
                value={regularizeForm.periodLabel}
                onChange={(e) =>
                  setRegularizeForm({ ...regularizeForm, periodLabel: e.target.value })
                }
                className="w-full p-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Referência / Talão (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: MCX-849201"
                  value={regularizeForm.referenceOrProof}
                  onChange={(e) =>
                    setRegularizeForm({ ...regularizeForm, referenceOrProof: e.target.value })
                  }
                  className="w-full p-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Observações (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Notas do tesoureiro..."
                  value={regularizeForm.notes}
                  onChange={(e) => setRegularizeForm({ ...regularizeForm, notes: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-900"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRegularizeTarget(null)}
                className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg shadow-xs"
              >
                Confirmar Regularização & Emitir Recibo
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: Extrato Detalhado de Quotas do Membro */}
      {liveStatementTarget && (
        <Modal
          isOpen={Boolean(liveStatementTarget)}
          onClose={() => {
            setStatementTarget(null);
            setReversingWaiverId(null);
            setReverseWaiverReason('');
            setReverseWaiverError(null);
          }}
          title={`Extrato de Quotas · ${liveStatementTarget.member.fullName}`}
          description={`Matrícula ${liveStatementTarget.member.manualNumber} · Início de cobrança neste ciclo: ${formatDateAO(liveStatementTarget.effectiveStartDate)}`}
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-600">Valor unitário aplicável:</span>
                <strong className="text-slate-900 tabular-nums">
                  {formatKz(liveStatementTarget.unitQuotaInCents)} /{' '}
                  {liveStatementTarget.frequency === 'domingo' ? 'Domingo' : 'Mês'}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">
                  Total de {liveStatementTarget.frequency === 'domingo' ? 'domingos' : 'meses'} cobrados:
                </span>
                <strong className="text-slate-900 tabular-nums">{liveStatementTarget.periodsCharged}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Total Bruto Calculado:</span>
                <strong className="text-slate-900 tabular-nums">{formatKz(liveStatementTarget.grossDueInCents)}</strong>
              </div>
              {liveStatementTarget.totalExemptionDiscountInCents > 0 && (
                <div className="flex justify-between">
                  <span className="text-blue-800">Desconto Bolsa / Isenção:</span>
                  <strong className="text-blue-800 tabular-nums">
                    -{formatKz(liveStatementTarget.totalExemptionDiscountInCents)}
                  </strong>
                </div>
              )}
              {liveStatementTarget.totalWaivedInCents > 0 && (
                <div className="flex justify-between">
                  <span className="text-amber-800">Dívidas Zeradas / Isenções:</span>
                  <strong className="text-amber-800 tabular-nums">
                    -{formatKz(liveStatementTarget.totalWaivedInCents)}
                  </strong>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600">Total Devido Líquido no Ciclo:</span>
                <strong className="text-slate-900 tabular-nums">{formatKz(liveStatementTarget.totalDueInCents)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Total Já Pago (Recibos Válidos):</span>
                <strong className="text-emerald-700 tabular-nums">
                  {formatKz(liveStatementTarget.totalPaidInCents)}
                </strong>
              </div>
              <div className="border-t border-slate-200 pt-1.5 flex justify-between">
                <span className="font-bold text-slate-800">
                  {liveStatementTarget.creditInCents > 0 ? 'Crédito Antecipado:' : 'Saldo Restante a Pagar:'}
                </span>
                <strong
                  className={`tabular-nums ${
                    liveStatementTarget.balanceDueInCents > 0
                      ? 'text-rose-700 font-black'
                      : liveStatementTarget.creditInCents > 0
                      ? 'text-blue-800 font-black'
                      : 'text-emerald-700 font-black'
                  }`}
                >
                  {liveStatementTarget.creditInCents > 0
                    ? `+${formatKz(liveStatementTarget.creditInCents)}`
                    : formatKz(liveStatementTarget.balanceDueInCents)}
                </strong>
              </div>
            </div>

            {liveStatementTarget.member.quotaCarryOver &&
              (liveStatementTarget.member.quotaCarryOver.debtInCents > 0 ||
                liveStatementTarget.member.quotaCarryOver.creditInCents > 0) && (
                <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-lg text-[11px] text-blue-950 space-y-1">
                  <div className="font-bold">
                    Saldo Consolidado após Limpeza na Nuvem ({formatDateAO(liveStatementTarget.member.quotaCarryOver.snapshotDate)})
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 tabular-nums">
                    {liveStatementTarget.member.quotaCarryOver.creditInCents > 0 && (
                      <span>
                        Crédito adiantado: <strong>+{formatKz(liveStatementTarget.member.quotaCarryOver.creditInCents)}</strong>
                      </span>
                    )}
                    {liveStatementTarget.member.quotaCarryOver.debtInCents > 0 && (
                      <span>
                        Dívida em atraso transportada: <strong>{formatKz(liveStatementTarget.member.quotaCarryOver.debtInCents)}</strong>
                      </span>
                    )}
                  </div>
                </div>
              )}

            {liveStatementTarget.quotaWaivers.length > 0 && (
              <div>
                <h4 className="font-bold text-slate-800 mb-2">
                  Dívidas Zeradas / Acertos Autorizados ({liveStatementTarget.quotaWaivers.length})
                </h4>
                <div className="divide-y divide-amber-100 border border-amber-200 bg-amber-50/40 rounded-lg max-h-48 overflow-y-auto">
                  {liveStatementTarget.quotaWaivers.map((w) => (
                    <div key={w.id} className="p-2.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono font-bold text-amber-950">{w.id}</div>
                          <div className="text-[11px] text-slate-700 mt-0.5">{w.reason}</div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            Por {w.waivedByName} · {formatDateAO(w.waivedAt)}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-bold text-amber-900 tabular-nums">
                            -{formatKz(w.amountWaivedInCents)}
                          </div>
                          {can('treasury', 'WAIVE_QUOTA_DEBT') && reversingWaiverId !== w.id && (
                            <button
                              type="button"
                              onClick={() => {
                                setReversingWaiverId(w.id);
                                setReverseWaiverReason('');
                                setReverseWaiverError(null);
                              }}
                              className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 hover:text-rose-900"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reverter</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {reversingWaiverId === w.id && (
                        <div className="p-2 bg-white border border-rose-200 rounded-md space-y-2">
                          {reverseWaiverError && (
                            <p className="text-[11px] text-rose-700 font-semibold">{reverseWaiverError}</p>
                          )}
                          <input
                            type="text"
                            placeholder="Motivo da reversão..."
                            value={reverseWaiverReason}
                            onChange={(e) => setReverseWaiverReason(e.target.value)}
                            className="w-full p-1.5 border border-slate-200 rounded text-xs"
                          />
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setReversingWaiverId(null);
                                setReverseWaiverReason('');
                                setReverseWaiverError(null);
                              }}
                              className="px-2 py-1 text-[11px] text-slate-600"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const res = reverseQuotaDebtWaiver(w.id, reverseWaiverReason);
                                if (res.success) {
                                  setReversingWaiverId(null);
                                  setReverseWaiverReason('');
                                  showFeedback('success', `Acerto ${w.id} revertido e saldo recalculado.`);
                                } else {
                                  setReverseWaiverError(res.error || 'Erro ao reverter acerto.');
                                }
                              }}
                              className="px-2.5 py-1 text-[11px] font-bold bg-rose-700 text-white rounded hover:bg-rose-800"
                            >
                              Confirmar Reversão
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h4 className="font-bold text-slate-800 mb-2">
                Recibos de Quota Registados ({liveStatementTarget.quotaReceipts.length})
              </h4>
              {liveStatementTarget.quotaReceipts.length === 0 ? (
                <p className="text-slate-500 italic p-3 bg-slate-50 rounded-lg border border-slate-100">
                  Nenhum recibo de quota confirmado neste ciclo até ao momento.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-60 overflow-y-auto">
                  {liveStatementTarget.quotaReceipts.map((r) => (
                    <div key={r.id} className="p-2.5 flex items-center justify-between hover:bg-slate-50">
                      <div>
                        <div className="font-mono font-bold text-slate-900">{r.receiptNumber}</div>
                        <div className="text-[11px] text-slate-500">
                          {r.periodLabel} · {formatDateAO(r.paidAt)}
                        </div>
                      </div>
                      <div className="font-bold text-emerald-700 tabular-nums">
                        {formatKz(r.amountPaidInCents)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
              {can('treasury', 'WAIVE_QUOTA_DEBT') && liveStatementTarget.balanceDueInCents > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const target = liveStatementTarget;
                    setStatementTarget(null);
                    openWaiveModal(target);
                  }}
                  className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-semibold rounded-lg inline-flex items-center gap-1.5"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Zerar Dívida</span>
                </button>
              )}
              {canRegularize &&
                liveStatementTarget.balanceDueInCents > 0 &&
                !getActiveOrProposedAgreementForMember(allQuotaAgreements, liveStatementTarget.member.id) && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = liveStatementTarget;
                      setStatementTarget(null);
                      openCreateAgreementModal(target);
                    }}
                    className="px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Parcelar Dívida</span>
                  </button>
                )}
              {can('treasury', 'CREATE') && (
                <button
                  type="button"
                  onClick={() => {
                    const target = liveStatementTarget;
                    setStatementTarget(null);
                    openRegularizeModal(target);
                  }}
                  className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg"
                >
                  Regularizar Agora
                </button>
              )}
              <button
                type="button"
                onClick={() => setStatementTarget(null)}
                className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold rounded-lg"
              >
                Fechar
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: Zerar Dívida de Quota do Membro */}
      {waiveTarget && (
        <Modal
          isOpen={Boolean(waiveTarget)}
          onClose={() => setWaiveTarget(null)}
          title={`Zerar Dívida de Quotas · ${waiveTarget.member.fullName}`}
          description={`Perdão, isenção ou acerto administrativo de dívida (${waiveTarget.member.manualNumber}).`}
          maxWidth="md"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setWaiveError(null);
              let customAmountInCents: number | undefined = undefined;
              if (waiveMode === 'partial') {
                const parsed = parseKzToCents(waiveCustomAmountStr);
                if (parsed <= 0 || Number.isNaN(parsed)) {
                  setWaiveError('Introduza um valor em Kz superior a zero para abatimento.');
                  return;
                }
                if (parsed > waiveTarget.balanceDueInCents) {
                  setWaiveError('O valor a abater não pode ultrapassar a dívida atual.');
                  return;
                }
                customAmountInCents = parsed;
              }

              const res = waiveMemberQuotaDebt({
                memberId: waiveTarget.member.id,
                reason: waiveReason,
                customAmountInCents,
              });
              if (res.success) {
                setWaiveTarget(null);
                showFeedback(
                  'success',
                  waiveMode === 'full'
                    ? `Dívida de ${waiveTarget.member.fullName} zerada para 0,00 Kz (${res.waiver?.id}).`
                    : `Abatimento registado para ${waiveTarget.member.fullName} (${res.waiver?.id}).`
                );
              } else {
                setWaiveError(res.error || 'Erro ao zerar dívida de quotas.');
              }
            }}
            className="space-y-4 text-xs"
          >
            {waiveError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg">
                {waiveError}
              </div>
            )}

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-[10px] text-slate-500 uppercase font-bold">Total Devido</div>
                <div className="font-black text-slate-900 text-sm tabular-nums">
                  {formatKz(waiveTarget.totalDueInCents)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 uppercase font-bold">Já Pago</div>
                <div className="font-black text-emerald-700 text-sm tabular-nums">
                  {formatKz(waiveTarget.totalPaidInCents)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 uppercase font-bold">Dívida Atual</div>
                <div className="font-black text-rose-700 text-sm tabular-nums">
                  {formatKz(waiveTarget.balanceDueInCents)}
                </div>
              </div>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg text-[11px] leading-relaxed">
              Esta operação <strong>não movimenta nem altera o saldo físico do Caixa/Banco</strong>, pois trata-se de perdão/acerto da dívida pendente. O registo fica gravado em auditoria e o saldo do membro passa imediatamente para 0,00 Kz (ou valor abatido).
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setWaiveMode('full')}
                className={`py-2 px-3 rounded-md font-bold text-xs transition-colors ${
                  waiveMode === 'full'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Zerar 100% ({formatKz(waiveTarget.balanceDueInCents)})
              </button>
              <button
                type="button"
                onClick={() => setWaiveMode('partial')}
                className={`py-2 px-3 rounded-md font-bold text-xs transition-colors ${
                  waiveMode === 'partial'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Abatimento Parcial (Kz)
              </button>
            </div>

            {waiveMode === 'partial' && (
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Montante a Abater (Kz) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.round(waiveTarget.balanceDueInCents / 100)}
                  step="1"
                  value={waiveCustomAmountStr}
                  onChange={(e) => setWaiveCustomAmountStr(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded-lg font-bold focus:ring-1 focus:ring-blue-900 tabular-nums"
                  required
                />
              </div>
            )}

            <div>
              <label className="block text-slate-700 font-semibold mb-1.5">
                Motivo / Justificação Institucional <span className="text-rose-500">*</span>
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {[
                  'Isenção autorizada pela Direção',
                  'Acerto administrativo de saldo',
                  'Apoio social / Dificuldade económica',
                  'Ausência justificada no período',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setWaiveReason(preset)}
                    className={`px-2 py-1 text-[11px] rounded border transition-colors ${
                      waiveReason === preset
                        ? 'bg-blue-900 text-white border-blue-900 font-semibold'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={waiveReason}
                onChange={(e) => setWaiveReason(e.target.value)}
                placeholder="Descreva o motivo para zerar esta dívida..."
                className="w-full p-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setWaiveTarget(null)}
                className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg shadow-xs inline-flex items-center gap-1.5"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Confirmar e Zerar Dívida</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: Zerar Dívidas em Lote (Filtrados) */}
      {isBulkWaiveModalOpen && (
        <Modal
          isOpen={isBulkWaiveModalOpen}
          onClose={() => setIsBulkWaiveModalOpen(false)}
          title="Zerar Dívidas de Quotas em Lote"
          description="Regularização administrativa simultânea dos membros filtrados com saldo em dívida."
          maxWidth="md"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setBulkWaiveError(null);
              const res = waiveAllPendingQuotaDebts({
                memberIds: filteredInDebtSummaries.map((s) => s.member.id),
                reason: bulkWaiveReason,
              });
              if (res.success) {
                setIsBulkWaiveModalOpen(false);
                showFeedback(
                  'success',
                  `Dívida zerada com sucesso para ${res.count} membro(s), totalizando ${formatKz(res.totalWaivedInCents)}.`
                );
              } else {
                setBulkWaiveError(res.error || 'Erro ao zerar dívidas em lote.');
              }
            }}
            className="space-y-4 text-xs"
          >
            {bulkWaiveError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg">
                {bulkWaiveError}
              </div>
            )}

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-500">Membros Abrangidos</div>
                <div className="text-base font-black text-slate-900 tabular-nums">
                  {filteredInDebtSummaries.length} {filteredInDebtSummaries.length === 1 ? 'membro' : 'membros'}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase text-slate-500">Dívida Total a Zerar</div>
                <div className="text-base font-black text-rose-700 tabular-nums">
                  {formatKz(filteredInDebtTotalCents)}
                </div>
              </div>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg text-[11px] leading-relaxed">
              Todos os {filteredInDebtSummaries.length} membro(s) exibidos com dívida na lista atual passarão para o estado <strong>Regularizado (0,00 Kz em dívida)</strong> sem afetar o saldo de Caixa/Banco.
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Motivo / Justificação Institucional <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={2}
                value={bulkWaiveReason}
                onChange={(e) => setBulkWaiveReason(e.target.value)}
                placeholder="Ex: Amnistia / isenção aprovada pela Direção do Clube..."
                className="w-full p-2 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsBulkWaiveModalOpen(false)}
                className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg shadow-xs inline-flex items-center gap-1.5"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Zerar Todas ({filteredInDebtSummaries.length})</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: Editar Rubrica Financeira */}
      {editingFee && (
        <Modal
          isOpen={Boolean(editingFee)}
          onClose={() => setEditingFee(null)}
          title={`Editar Rubrica · ${editingFee.title}`}
          description="Atualize a designação, o montante em Kz ou o estado ativo desta rubrica."
          maxWidth="sm"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cents = parseKzToCents(editFeeForm.amountStr);
              const res = updateFeeDefinition(editingFee.id, {
                title: editFeeForm.title.trim(),
                amountInCents: cents,
                active: editFeeForm.active,
                accountId: editFeeForm.accountId || undefined,
              });
              if (res.success) {
                setEditingFee(null);
                showFeedback('success', 'Rubrica atualizada e valores sincronizados com sucesso.');
              } else {
                showFeedback('error', res.error || 'Erro ao atualizar rubrica.');
              }
            }}
            className="space-y-4 text-xs"
          >
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Título da Rubrica</label>
              <input
                type="text"
                value={editFeeForm.title}
                onChange={(e) => setEditFeeForm({ ...editFeeForm, title: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded"
                required
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Valor (Kz)</label>
              <input
                type="number"
                min={0}
                value={editFeeForm.amountStr}
                onChange={(e) => setEditFeeForm({ ...editFeeForm, amountStr: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded font-bold"
                required
              />
            </div>
            {activeTreasuryAccounts.length > 0 && (
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Conta Institucional de Destino
                </label>
                <select
                  value={editFeeForm.accountId}
                  onChange={(e) => setEditFeeForm({ ...editFeeForm, accountId: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded bg-white"
                >
                  {activeTreasuryAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.type.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={editFeeForm.active}
                onChange={(e) => setEditFeeForm({ ...editFeeForm, active: e.target.checked })}
                className="rounded border-slate-300 text-blue-900"
              />
              <span>Rubrica ativa no sistema</span>
            </label>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingFee(null)}
                className="px-3 py-1.5 text-slate-600"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-blue-900 hover:bg-blue-800 text-white font-semibold rounded"
              >
                Guardar Alterações
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: Extrato / Livro-Caixa por Conta */}
      {ledgerAccount && (() => {
        const ledger = buildAccountLedger({
          account: ledgerAccount,
          accounts: state.accounts,
          receipts: state.receipts,
          expenses: state.expenses,
          accountTransfers: state.accountTransfers,
        });
        const cleanQ = ledgerSearch.trim().toLowerCase();
        const filteredEntries = ledger.entries.filter((entry) => {
          if (ledgerKindFilter !== 'todos' && entry.kind !== ledgerKindFilter) return false;
          const dateOnly = (entry.date || '').slice(0, 10);
          if (ledgerDateFrom && dateOnly && dateOnly < ledgerDateFrom) return false;
          if (ledgerDateTo && dateOnly && dateOnly > ledgerDateTo) return false;
          if (cleanQ) {
            const hay = `${entry.documentNumber} ${entry.title} ${entry.counterparty} ${entry.categoryOrFee} ${entry.notes || ''}`.toLowerCase();
            if (!hay.includes(cleanQ)) return false;
          }
          return true;
        });

        const exportLedgerCsv = () => {
          const escapeCsv = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;
          const headers = ['Data', 'Documento', 'Tipo', 'Descrição', 'Contraparte', 'Rubrica/Categoria', 'Movimento (Kz)', 'Saldo Progressivo (Kz)'];
          const rows = filteredEntries.map((entry) => [
            formatDateAO(entry.date),
            entry.documentNumber,
            entry.kind === 'entrada' ? 'Entrada' : entry.kind === 'saida' ? 'Saída' : 'Anulado',
            entry.title,
            entry.counterparty,
            entry.categoryOrFee,
            (entry.signedAmountInCents / 100).toFixed(2),
            (entry.runningBalanceInCents / 100).toFixed(2),
          ]);
          const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsv).join(';')).join('\n');
          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `Extrato_${ledgerAccount.name.replace(/\s+/g, '_')}.csv`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        };

        return (
          <Modal
            isOpen={Boolean(ledgerAccount)}
            onClose={() => setLedgerAccount(null)}
            title={`Extrato / Livro-Caixa · ${ledgerAccount.name}`}
            description={
              ledgerAccount.accountNumber
                ? `Conta ${ledgerAccount.type.toUpperCase()} · ${ledgerAccount.accountNumber}`
                : `Conta institucional (${ledgerAccount.type.toUpperCase()})`
            }
            maxWidth="4xl"
          >
            <div className="space-y-4 text-xs">
              {/* Resumo Financeiro da Conta */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-[11px] font-semibold text-slate-500">Saldo Inicial</div>
                  <div className="text-sm font-black text-slate-900 mt-0.5 tabular-nums">
                    {formatKz(ledger.openingBalanceInCents)}
                  </div>
                </div>
                <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg">
                  <div className="text-[11px] font-semibold text-emerald-800">Total Entradas</div>
                  <div className="text-sm font-black text-emerald-700 mt-0.5 tabular-nums">
                    +{formatKz(ledger.totalInflowInCents)}
                  </div>
                </div>
                <div className="p-3 bg-rose-50/70 border border-rose-200 rounded-lg">
                  <div className="text-[11px] font-semibold text-rose-800">Total Saídas</div>
                  <div className="text-sm font-black text-rose-700 mt-0.5 tabular-nums">
                    -{formatKz(ledger.totalOutflowInCents)}
                  </div>
                </div>
                <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg">
                  <div className="text-[11px] font-semibold text-blue-900">Saldo Atual</div>
                  <div className="text-sm font-black text-blue-950 mt-0.5 tabular-nums">
                    {formatKz(ledger.closingBalanceInCents)}
                  </div>
                </div>
              </div>

              {/* Filtros e Exportação */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                <div className="relative lg:col-span-2">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    placeholder="Pesquisar recibo, despesa, membro..."
                    className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg"
                  />
                </div>
                <select
                  value={ledgerKindFilter}
                  onChange={(e) => setLedgerKindFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="todos">Todos os Movimentos ({ledger.entriesCount})</option>
                  <option value="entrada">Entradas</option>
                  <option value="saida">Saídas</option>
                  <option value="anulado">Anulados ({ledger.cancelledCount})</option>
                </select>
                <input
                  type="date"
                  value={ledgerDateFrom}
                  onChange={(e) => setLedgerDateFrom(e.target.value)}
                  aria-label="Data inicial"
                  className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
                />
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={ledgerDateTo}
                    onChange={(e) => setLedgerDateTo(e.target.value)}
                    aria-label="Data final"
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={exportLedgerCsv}
                    disabled={filteredEntries.length === 0}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-semibold rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    title="Exportar extrato filtrado em CSV"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                </div>
              </div>

              {/* Tabela Cronológica do Livro-Caixa */}
              {filteredEntries.length === 0 ? (
                <div className="p-8 text-center text-slate-500 border border-slate-200 rounded-xl bg-slate-50">
                  Nenhum movimento encontrado nesta conta para os filtros selecionados.
                </div>
              ) : (
                <div className="max-h-[52vh] overflow-auto border border-slate-200 rounded-xl">
                  <table className="w-full min-w-[740px] text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold sticky top-0">
                      <tr>
                        <th className="py-2.5 px-3">Data</th>
                        <th className="py-2.5 px-3">Documento</th>
                        <th className="py-2.5 px-3">Movimento / Contraparte</th>
                        <th className="py-2.5 px-3 text-right">Valor</th>
                        <th className="py-2.5 px-3 text-right">Saldo Progressivo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredEntries.map((entry) => (
                        <tr key={entry.id} className={entry.isCancelled ? 'bg-slate-50/70 text-slate-400' : 'hover:bg-slate-50/70'}>
                          <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                            {formatDateTimeAO(entry.date)}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-semibold whitespace-nowrap">
                            {entry.documentNumber}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className={`font-semibold ${entry.isCancelled ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                              {entry.title}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {entry.counterparty} · {entry.categoryOrFee}
                              {entry.notes ? ` · ${entry.notes}` : ''}
                            </div>
                          </td>
                          <td className={`py-2.5 px-3 text-right font-bold whitespace-nowrap tabular-nums ${
                            entry.isCancelled
                              ? 'text-slate-400 line-through'
                              : entry.kind === 'entrada'
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }`}>
                            {entry.kind === 'entrada'
                              ? `+${formatKz(entry.amountInCents)}`
                              : entry.kind === 'saida'
                              ? `-${formatKz(entry.amountInCents)}`
                              : formatKz(entry.amountInCents)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap tabular-nums">
                            {formatKz(entry.runningBalanceInCents)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setLedgerAccount(null)}
                  className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-lg cursor-pointer"
                >
                  Fechar Extrato
                </button>
              </div>
            </div>
          </Modal>
        );
      })()}

      {/* MODAL: Regularização de Quotas em Lote */}
      {isBatchRegularizeOpen && (() => {
        const cleanSearch = batchSearch.trim().toLowerCase();
        const eligibleSummaries = memberQuotaSummaries.filter((s) => {
          if (batchTeamFilter !== 'all') {
            const team = getMemberTeamLabel(s.member, state.users);
            if (batchTeamFilter === '__sem_equipa__' && team !== 'Sem Equipa') return false;
            if (batchTeamFilter !== '__sem_equipa__' && team !== batchTeamFilter) return false;
          }
          if (cleanSearch) {
            const hay = `${s.member.fullName} ${s.member.manualNumber} ${getMemberTeamLabel(s.member, state.users)}`.toLowerCase();
            if (!hay.includes(cleanSearch)) return false;
          }
          return true;
        });

        const fixedCents = parseKzToCents(batchFixedAmountStr);
        const estimatedTotalCents = batchSelectedMemberIds.reduce((sum, id) => {
          const summary = memberQuotaSummaries.find((s) => s.member.id === id);
          if (!summary) return sum;
          if (batchAmountMode === 'debt_balance') {
            return sum + Math.max(0, summary.balanceDueInCents);
          }
          return sum + Math.max(0, fixedCents);
        }, 0);

        const toggleMemberSelection = (id: string) => {
          setBatchSelectedMemberIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
          );
        };

        return (
          <Modal
            isOpen={isBatchRegularizeOpen}
            onClose={() => {
              setIsBatchRegularizeOpen(false);
              setBatchRegularizeError(null);
            }}
            title="Regularização de Quotas em Lote"
            description="Selecione os membros para emitir recibos sequenciais e creditar a conta institucional numa única operação."
            maxWidth="3xl"
          >
            <div className="space-y-4 text-xs">
              {batchRegularizeError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg">
                  {batchRegularizeError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Modo de Lançamento</label>
                  <select
                    value={batchAmountMode}
                    onChange={(e) => setBatchAmountMode(e.target.value as any)}
                    className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="debt_balance">Quitar Saldo Devedor Exato de cada membro</option>
                    <option value="fixed_amount">Valor Fixo por membro selecionado</option>
                  </select>
                </div>

                {batchAmountMode === 'fixed_amount' ? (
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Valor Fixo por Membro (Kz)</label>
                    <input
                      type="text"
                      value={batchFixedAmountStr}
                      onChange={(e) => setBatchFixedAmountStr(e.target.value)}
                      placeholder="Ex: 500"
                      className="w-full p-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Período / Referência</label>
                    <input
                      type="text"
                      value={batchPeriodLabel}
                      onChange={(e) => setBatchPeriodLabel(e.target.value)}
                      className="w-full p-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Método de Pagamento</label>
                  <select
                    value={batchPaymentMethod}
                    onChange={(e) => setBatchPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="numerario">Numerário</option>
                    <option value="multicaixa_express">Multicaixa Express</option>
                    <option value="transferencia_bancaria">Transferência Bancária</option>
                    <option value="deposito_bancario">Depósito Bancário</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Conta de Destino</label>
                  <select
                    value={batchAccountId}
                    onChange={(e) => setBatchAccountId(e.target.value)}
                    className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {state.accounts.filter((a) => a.active).map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.type.toUpperCase()}) · {formatKz(acc.currentBalanceInCents)}
                      </option>
                    ))}
                  </select>
                  {renderSplitNoticeForAccount(batchAccountId)}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={batchReferenceOrProof}
                  onChange={(e) => setBatchReferenceOrProof(e.target.value)}
                  placeholder="Referência / Comprovativo (opcional)"
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
                <input
                  type="text"
                  value={batchNotes}
                  onChange={(e) => setBatchNotes(e.target.value)}
                  placeholder="Observações da Tesouraria (opcional)"
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
              </div>

              {/* Filtro e Ações de Seleção */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={batchSearch}
                      onChange={(e) => setBatchSearch(e.target.value)}
                      placeholder="Filtrar membros..."
                      className="w-full pl-8 pr-2.5 py-1.5 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <select
                    value={batchTeamFilter}
                    onChange={(e) => setBatchTeamFilter(e.target.value)}
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="all">Todas as Equipas</option>
                    <option value="__sem_equipa__">Sem Equipa</option>
                    {quotaAvailableTeams.map((team) => (
                      <option key={team} value={team}>
                        {team}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setBatchSelectedMemberIds(
                        eligibleSummaries.filter((s) => s.balanceDueInCents > 0).map((s) => s.member.id)
                      )
                    }
                    className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg font-semibold cursor-pointer"
                  >
                    Selecionar Pendentes
                  </button>
                  <button
                    type="button"
                    onClick={() => setBatchSelectedMemberIds(eligibleSummaries.map((s) => s.member.id))}
                    className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-semibold cursor-pointer"
                  >
                    Todos ({eligibleSummaries.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setBatchSelectedMemberIds([])}
                    className="px-2.5 py-1.5 text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
                  >
                    Limpar
                  </button>
                </div>
              </div>

              {/* Lista de Membros */}
              <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                {eligibleSummaries.map((s) => {
                  const isChecked = batchSelectedMemberIds.includes(s.member.id);
                  const willChargeCents =
                    batchAmountMode === 'debt_balance' ? s.balanceDueInCents : Math.max(0, fixedCents);
                  return (
                    <label
                      key={s.member.id}
                      className={`p-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 ${
                        isChecked ? 'bg-blue-50/50' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleMemberSelection(s.member.id)}
                          className="rounded border-slate-300 text-blue-900"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{s.member.fullName}</div>
                          <div className="text-[11px] text-slate-500">
                            {s.member.manualNumber} · {getMemberTeamLabel(s.member, state.users)}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className={`font-bold ${s.balanceDueInCents > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {s.balanceDueInCents > 0 ? `Dívida: ${formatKz(s.balanceDueInCents)}` : 'Em dia'}
                        </div>
                        {isChecked && (
                          <div className="text-[10px] text-blue-900 font-semibold">
                            A lançar: {formatKz(willChargeCents)}
                          </div>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>

              {/* Rodapé Total e Submissão */}
              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-slate-700 tabular-nums">
                  <strong>{batchSelectedMemberIds.length}</strong> selecionado(s) · Total a creditar:{' '}
                  <strong className="text-blue-950">{formatKz(estimatedTotalCents)}</strong>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsBatchRegularizeOpen(false);
                      setBatchRegularizeError(null);
                    }}
                    className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={batchSelectedMemberIds.length === 0 || estimatedTotalCents <= 0}
                    onClick={() => {
                      setBatchRegularizeError(null);
                      const res = batchRegularizeQuotas({
                        memberIds: batchSelectedMemberIds,
                        paymentMethod: batchPaymentMethod,
                        accountId: batchAccountId,
                        periodLabel: batchPeriodLabel,
                        amountMode: batchAmountMode,
                        fixedAmountInCents: batchAmountMode === 'fixed_amount' ? fixedCents : undefined,
                        referenceOrProof: batchReferenceOrProof,
                        notes: batchNotes,
                      });
                      if (res.success) {
                        setIsBatchRegularizeOpen(false);
                        showFeedback(
                          'success',
                          `Regularização em lote concluída: ${res.count} recibo(s) emitido(s) no total de ${formatKz(res.totalAmountInCents || 0)}.`
                        );
                      } else {
                        setBatchRegularizeError(res.error || 'Erro ao regularizar quotas em lote.');
                      }
                    }}
                    className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white font-bold rounded-lg shadow-xs cursor-pointer"
                  >
                    Confirmar Regularização em Lote
                  </button>
                </div>
              </div>
            </div>
          </Modal>
        );
      })()}

      {/* MODAL: Visualizador de Fatura / Comprovativo de Despesa */}
      {viewingExpenseDoc && (() => {
        const previewKind = getDocumentPreviewKind(viewingExpenseDoc.base64, viewingExpenseDoc.fileName);
        return (
          <Modal
            isOpen={Boolean(viewingExpenseDoc)}
            onClose={() => setViewingExpenseDoc(null)}
            title={viewingExpenseDoc.title}
            description={viewingExpenseDoc.subtitle}
            maxWidth="2xl"
          >
            <div className="space-y-4 text-xs">
              <div className="border border-slate-200 rounded-xl bg-slate-50 overflow-hidden min-h-[240px] flex items-center justify-center p-2">
                {previewKind === 'image' ? (
                  <img
                    src={viewingExpenseDoc.base64}
                    alt={viewingExpenseDoc.fileName}
                    className="max-h-[60vh] w-auto object-contain rounded"
                  />
                ) : previewKind === 'pdf' ? (
                  <Base64PdfFrame
                    base64={viewingExpenseDoc.base64}
                    title={viewingExpenseDoc.fileName}
                    className="w-full h-[60vh] rounded bg-white"
                  />
                ) : (
                  <div className="p-6 text-center text-slate-600">
                    Pré-visualização indisponível para este formato. Utilize o botão de descarga abaixo.
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-slate-500 truncate max-w-[260px]">{viewingExpenseDoc.fileName}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadDocumentFile(viewingExpenseDoc.base64, viewingExpenseDoc.fileName)}
                    className="px-3.5 py-1.5 bg-blue-900 hover:bg-blue-800 text-white font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Descarregar Ficheiro</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewingExpenseDoc(null)}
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

      {/* MODAL: Transferência de Saldos entre Contas */}
      {isTransferModalOpen && (() => {
        const fromAcc = activeTreasuryAccounts.find((a) => a.id === transferForm.fromAccountId);
        const amountCents = parseKzToCents(transferForm.amountStr);
        const insufficient = fromAcc && amountCents > 0 && fromAcc.currentBalanceInCents < amountCents;

        return (
          <Modal
            isOpen={isTransferModalOpen}
            onClose={() => {
              setIsTransferModalOpen(false);
              setTransferError(null);
            }}
            title="Transferir Saldos entre Contas"
            description="Movimentação interna entre contas financeiras institucionais sem alterar a receita líquida do clube."
            maxWidth="md"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setTransferError(null);
                const cents = parseKzToCents(transferForm.amountStr);
                if (cents <= 0) {
                  setTransferError('O valor a transferir deve ser superior a zero.');
                  return;
                }
                const res = transferTreasuryFunds({
                  fromAccountId: transferForm.fromAccountId,
                  toAccountId: transferForm.toAccountId,
                  amountInCents: cents,
                  reason: transferForm.reason,
                });
                if (res.success) {
                  setIsTransferModalOpen(false);
                  setTransferError(null);
                  showFeedback(
                    'success',
                    `Transferência ${res.transfer?.id || ''} de ${formatKz(cents)} concluída com sucesso.`
                  );
                } else {
                  setTransferError(res.error || 'Erro ao transferir saldos entre contas.');
                }
              }}
              className="space-y-4 text-xs"
            >
              {transferError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs">
                  {transferError}
                </div>
              )}

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Conta de Origem (Debitar)</label>
                <select
                  value={transferForm.fromAccountId}
                  onChange={(e) => {
                    const nextFrom = e.target.value;
                    setTransferForm((prev) => ({
                      ...prev,
                      fromAccountId: nextFrom,
                      toAccountId:
                        prev.toAccountId === nextFrom
                          ? activeTreasuryAccounts.find((a) => a.id !== nextFrom)?.id || ''
                          : prev.toAccountId,
                    }));
                    setTransferError(null);
                  }}
                  className="w-full p-2.5 border border-slate-200 rounded-lg bg-white font-medium focus:ring-1 focus:ring-blue-900"
                  required
                >
                  {activeTreasuryAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.type.toUpperCase()}) — Saldo: {formatKz(acc.currentBalanceInCents)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Conta de Destino (Creditar)</label>
                <select
                  value={transferForm.toAccountId}
                  onChange={(e) => {
                    setTransferForm((prev) => ({ ...prev, toAccountId: e.target.value }));
                    setTransferError(null);
                  }}
                  className="w-full p-2.5 border border-slate-200 rounded-lg bg-white font-medium focus:ring-1 focus:ring-blue-900"
                  required
                >
                  {activeTreasuryAccounts
                    .filter((a) => a.id !== transferForm.fromAccountId)
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.type.toUpperCase()}) — Saldo: {formatKz(acc.currentBalanceInCents)}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Valor a Transferir (Kz)</label>
                <input
                  type="text"
                  placeholder="Ex: 15000"
                  value={transferForm.amountStr}
                  onChange={(e) => {
                    setTransferForm((prev) => ({ ...prev, amountStr: e.target.value }));
                    setTransferError(null);
                  }}
                  className="w-full p-2.5 border border-slate-200 rounded-lg font-bold tabular-nums focus:ring-1 focus:ring-blue-900"
                  required
                />
                {insufficient && fromAcc && (
                  <p className="mt-1 text-[11px] text-rose-700 font-semibold">
                    Saldo insuficiente na conta {fromAcc.name} (disponível: {formatKz(fromAcc.currentBalanceInCents)}).
                  </p>
                )}
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Motivo / Finalidade da Transferência <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="Ex: Depósito bancário de valores recolhidos em numerário no domingo..."
                  value={transferForm.reason}
                  onChange={(e) => {
                    setTransferForm((prev) => ({ ...prev, reason: e.target.value }));
                    setTransferError(null);
                  }}
                  className="w-full p-2.5 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-900"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsTransferModalOpen(false);
                    setTransferError(null);
                  }}
                  className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={Boolean(insufficient) || amountCents <= 0 || !transferForm.fromAccountId || !transferForm.toAccountId}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white font-bold rounded-lg shadow-xs cursor-pointer"
                >
                  Confirmar Transferência
                </button>
              </div>
            </form>
          </Modal>
        );
      })()}

      {/* MODAL: Criar Acordo de Pagamento Parcelado */}
      {agreementTargetMember && (() => {
        const agreedCents = parseKzToCents(agreementForm.agreedTotalStr);
        const schedulePreview =
          agreedCents > 0
            ? generateQuotaInstallmentSchedule({
                agreementId: 'PREV',
                totalAmountInCents: agreedCents,
                installmentsCount: agreementForm.installmentsCount,
                frequency: agreementForm.frequency,
                firstDueDate: agreementForm.firstDueDate || todayISO,
              })
            : [];

        return (
          <Modal
            isOpen={Boolean(agreementTargetMember)}
            onClose={() => {
              setAgreementTargetMember(null);
              setAgreementFormError(null);
            }}
            title={`Criar Acordo Parcelado · ${agreementTargetMember.member.fullName}`}
            description={`Matrícula ${agreementTargetMember.member.manualNumber} · Dívida atual: ${formatKz(agreementTargetMember.balanceDueInCents)}`}
            maxWidth="lg"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAgreementFormError(null);
                const res = createQuotaAgreement({
                  memberId: agreementTargetMember.member.id,
                  installmentsCount: agreementForm.installmentsCount,
                  frequency: agreementForm.frequency,
                  firstDueDate: agreementForm.firstDueDate,
                  agreedTotalInCents: agreedCents,
                  notes: agreementForm.notes,
                });
                if (res.success) {
                  const mName = agreementTargetMember.member.fullName;
                  setAgreementTargetMember(null);
                  showFeedback('success', `Acordo parcelado ativado para ${mName} (${res.agreement?.id}).`);
                } else {
                  setAgreementFormError(res.error || 'Erro ao criar acordo parcelado.');
                }
              }}
              className="space-y-4 text-xs"
            >
              {agreementFormError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg font-medium">
                  {agreementFormError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Valor Total do Acordo (Kz)
                  </label>
                  <input
                    type="text"
                    value={agreementForm.agreedTotalStr}
                    onChange={(e) =>
                      setAgreementForm((prev) => ({ ...prev, agreedTotalStr: e.target.value }))
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">N.º de Parcelas</label>
                  <select
                    value={agreementForm.installmentsCount}
                    onChange={(e) =>
                      setAgreementForm((prev) => ({
                        ...prev,
                        installmentsCount: Number(e.target.value),
                      }))
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {[2, 3, 4, 5, 6, 8, 10, 12, 18, 24].map((n) => (
                      <option key={n} value={n}>
                        {n} parcelas
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Periodicidade</label>
                  <select
                    value={agreementForm.frequency}
                    onChange={(e) =>
                      setAgreementForm((prev) => ({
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
                    value={agreementForm.firstDueDate}
                    onChange={(e) =>
                      setAgreementForm((prev) => ({ ...prev, firstDueDate: e.target.value }))
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Observações / Condições (Opcional)
                </label>
                <input
                  type="text"
                  value={agreementForm.notes}
                  onChange={(e) => setAgreementForm((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="Ex: Acordo presencial com Tesouraria..."
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                />
              </div>

              {schedulePreview.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 font-semibold text-[11px] text-slate-600">
                    Cronograma Previsto ({schedulePreview.length} parcelas)
                  </div>
                  <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
                    {schedulePreview.map((inst) => (
                      <div
                        key={inst.id}
                        className="px-3 py-1.5 flex items-center justify-between tabular-nums"
                      >
                        <span>
                          Parcela {inst.installmentNumber} · {formatDateAO(inst.dueDate)}
                        </span>
                        <strong className="text-slate-900">{formatKz(inst.amountInCents)}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setAgreementTargetMember(null);
                    setAgreementFormError(null);
                  }}
                  className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-lg shadow-xs cursor-pointer"
                >
                  Ativar Acordo Parcelado
                </button>
              </div>
            </form>
          </Modal>
        );
      })()}

      {/* MODAL: Receber Parcela do Acordo */}
      {installmentPayTarget && (
        <Modal
          isOpen={Boolean(installmentPayTarget)}
          onClose={() => {
            setInstallmentPayTarget(null);
            setInstallmentPayError(null);
          }}
          title={`Receber Parcela #${installmentPayTarget.installmentNumber} · ${installmentPayTarget.agreement.memberName}`}
          description={`Acordo ${installmentPayTarget.agreement.id} · Emissão automática de recibo e atualização do saldo de quotas.`}
          maxWidth="md"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setInstallmentPayError(null);
              const amountCents = parseKzToCents(installmentPayForm.amountStr);
              const res = payQuotaAgreementInstallment({
                agreementId: installmentPayTarget.agreement.id,
                installmentId: installmentPayTarget.installmentId,
                installmentNumber: installmentPayTarget.installmentNumber,
                amountPaidInCents: amountCents,
                paymentMethod: installmentPayForm.paymentMethod,
                accountId: installmentPayForm.accountId,
                referenceOrProof: installmentPayForm.referenceOrProof.trim() || undefined,
                notes: installmentPayForm.notes.trim() || undefined,
              });
              if (res.success) {
                const instNum = installmentPayTarget.installmentNumber;
                const mName = installmentPayTarget.agreement.memberName;
                setInstallmentPayTarget(null);
                showFeedback(
                  'success',
                  `Parcela #${instNum} de ${mName} liquidada (Recibo ${res.receipt?.receiptNumber}).`
                );
              } else {
                setInstallmentPayError(res.error || 'Erro ao receber parcela.');
              }
            }}
            className="space-y-4 text-xs"
          >
            {installmentPayError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg font-medium">
                {installmentPayError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Valor Recebido (Kz)</label>
                <input
                  type="text"
                  value={installmentPayForm.amountStr}
                  onChange={(e) =>
                    setInstallmentPayForm((prev) => ({ ...prev, amountStr: e.target.value }))
                  }
                  className="w-full p-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                  required
                />
              </div>
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Método</label>
                <select
                  value={installmentPayForm.paymentMethod}
                  onChange={(e) =>
                    setInstallmentPayForm((prev) => ({
                      ...prev,
                      paymentMethod: e.target.value as PaymentMethod,
                    }))
                  }
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="numerario">Numerário</option>
                  <option value="multicaixa_express">Multicaixa Express</option>
                  <option value="transferencia_bancaria">Transferência Bancária</option>
                  <option value="deposito_bancario">Depósito Bancário</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Conta de Destino</label>
              <select
                value={installmentPayForm.accountId}
                onChange={(e) =>
                  setInstallmentPayForm((prev) => ({ ...prev, accountId: e.target.value }))
                }
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                required
              >
                {activeTreasuryAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({formatKz(acc.currentBalanceInCents)})
                  </option>
                ))}
              </select>
              {renderSplitNoticeForAccount(installmentPayForm.accountId)}
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Referência / Comprovativo (Opcional)
              </label>
              <input
                type="text"
                value={installmentPayForm.referenceOrProof}
                onChange={(e) =>
                  setInstallmentPayForm((prev) => ({ ...prev, referenceOrProof: e.target.value }))
                }
                placeholder="Ex: Numerário / MCX-1234"
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setInstallmentPayTarget(null);
                  setInstallmentPayError(null);
                }}
                className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg shadow-xs cursor-pointer"
              >
                Confirmar Recebimento e Emitir Recibo
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: Recusar Proposta ou Cancelar Acordo Parcelado */}
      {agreementDecisionTarget && (
        <Modal
          isOpen={Boolean(agreementDecisionTarget)}
          onClose={() => {
            setAgreementDecisionTarget(null);
            setAgreementDecisionError(null);
          }}
          title={
            agreementDecisionTarget.action === 'reject'
              ? `Recusar Proposta de Acordo · ${agreementDecisionTarget.agreement.memberName}`
              : `Cancelar Acordo Parcelado · ${agreementDecisionTarget.agreement.memberName}`
          }
          description={`Acordo ${agreementDecisionTarget.agreement.id} · Registo auditado pela Tesouraria.`}
          maxWidth="md"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAgreementDecisionError(null);
              const res =
                agreementDecisionTarget.action === 'reject'
                  ? rejectQuotaAgreementProposal(
                      agreementDecisionTarget.agreement.id,
                      agreementDecisionReason
                    )
                  : cancelQuotaAgreement(
                      agreementDecisionTarget.agreement.id,
                      agreementDecisionReason
                    );
              if (res.success) {
                const label =
                  agreementDecisionTarget.action === 'reject'
                    ? `Proposta ${agreementDecisionTarget.agreement.id} recusada.`
                    : `Acordo ${agreementDecisionTarget.agreement.id} cancelado.`;
                setAgreementDecisionTarget(null);
                showFeedback('success', label);
              } else {
                setAgreementDecisionError(res.error || 'Erro ao atualizar acordo.');
              }
            }}
            className="space-y-4 text-xs"
          >
            {agreementDecisionError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg font-medium">
                {agreementDecisionError}
              </div>
            )}

            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Motivo Obrigatório <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                value={agreementDecisionReason}
                onChange={(e) => setAgreementDecisionReason(e.target.value)}
                placeholder="Descreva o motivo da recusa ou cancelamento..."
                className="w-full p-2.5 border border-slate-200 rounded-lg"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setAgreementDecisionTarget(null);
                  setAgreementDecisionError(null);
                }}
                className="px-3.5 py-2 text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-lg shadow-xs cursor-pointer"
              >
                {agreementDecisionTarget.action === 'reject'
                  ? 'Confirmar Recusa'
                  : 'Confirmar Cancelamento'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: Bolsas, Isenções e Descontos Temporários */}
      {isExemptionModalOpen && (
        <Modal
          isOpen={isExemptionModalOpen}
          onClose={() => {
            setIsExemptionModalOpen(false);
            setExemptionFormError(null);
            setRevokingExemptionId(null);
          }}
          title="Bolsas, Isenções e Descontos Temporários"
          description="Atribua benefícios temporários ou bolsas sobre quotas de membros com vigência definida e recálculo imediato."
          maxWidth="2xl"
        >
          <div className="space-y-4 text-xs">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setExemptionFormError(null);
                const res = createQuotaExemption({
                  memberId: exemptionForm.memberId,
                  kind: exemptionForm.kind,
                  discountPercent:
                    exemptionForm.kind === 'desconto_percentual'
                      ? Number(exemptionForm.discountPercentStr)
                      : undefined,
                  customUnitAmountInCents:
                    exemptionForm.kind === 'valor_fixo'
                      ? parseKzToCents(exemptionForm.customUnitAmountStr)
                      : undefined,
                  startDate: exemptionForm.startDate,
                  endDate: exemptionForm.endDate,
                  reason: exemptionForm.reason,
                  sponsorName: exemptionForm.sponsorName.trim() || undefined,
                });
                if (res.success) {
                  setExemptionForm((prev) => ({ ...prev, reason: '', sponsorName: '' }));
                  showFeedback('success', `Benefício ${res.exemption?.id || ''} registado com sucesso.`);
                } else {
                  setExemptionFormError(res.error || 'Erro ao atribuir benefício.');
                }
              }}
              className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
            >
              {exemptionFormError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg font-medium">
                  {exemptionFormError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-semibold text-slate-700">Membro Beneficiário *</span>
                  <select
                    value={exemptionForm.memberId}
                    onChange={(e) => setExemptionForm({ ...exemptionForm, memberId: e.target.value })}
                    className="w-full mt-1 p-2 border border-slate-200 rounded-lg bg-white"
                    required
                  >
                    <option value="">Selecionar membro...</option>
                    {quotaEligibleMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.fullName} ({m.manualNumber})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Modalidade *</span>
                  <select
                    value={exemptionForm.kind}
                    onChange={(e) => setExemptionForm({ ...exemptionForm, kind: e.target.value as QuotaExemptionKind })}
                    className="w-full mt-1 p-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {(['bolsa', 'isencao_total', 'desconto_percentual', 'valor_fixo'] as QuotaExemptionKind[]).map((k) => (
                      <option key={k} value={k}>
                        {QUOTA_EXEMPTION_KIND_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block">
                  <span className="font-semibold text-slate-700">Data de Início *</span>
                  <input
                    type="date"
                    value={exemptionForm.startDate}
                    onChange={(e) => setExemptionForm({ ...exemptionForm, startDate: e.target.value })}
                    className="w-full mt-1 p-2 border border-slate-200 rounded-lg bg-white"
                    required
                  />
                </label>
                <label className="block">
                  <span className="font-semibold text-slate-700">Data de Término *</span>
                  <input
                    type="date"
                    value={exemptionForm.endDate}
                    onChange={(e) => setExemptionForm({ ...exemptionForm, endDate: e.target.value })}
                    className="w-full mt-1 p-2 border border-slate-200 rounded-lg bg-white"
                    required
                  />
                </label>
                {exemptionForm.kind === 'desconto_percentual' ? (
                  <label className="block">
                    <span className="font-semibold text-slate-700">Desconto (%) *</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={exemptionForm.discountPercentStr}
                      onChange={(e) => setExemptionForm({ ...exemptionForm, discountPercentStr: e.target.value })}
                      className="w-full mt-1 p-2 border border-slate-200 rounded-lg bg-white tabular-nums"
                      required
                    />
                  </label>
                ) : exemptionForm.kind === 'valor_fixo' ? (
                  <label className="block">
                    <span className="font-semibold text-slate-700">Valor Unitário Fixo (Kz) *</span>
                    <input
                      type="text"
                      value={exemptionForm.customUnitAmountStr}
                      onChange={(e) => setExemptionForm({ ...exemptionForm, customUnitAmountStr: e.target.value })}
                      placeholder="Ex: 500"
                      className="w-full mt-1 p-2 border border-slate-200 rounded-lg bg-white tabular-nums"
                      required
                    />
                  </label>
                ) : (
                  <label className="block">
                    <span className="font-semibold text-slate-700">Origem / Patrocinador</span>
                    <input
                      type="text"
                      value={exemptionForm.sponsorName}
                      onChange={(e) => setExemptionForm({ ...exemptionForm, sponsorName: e.target.value })}
                      placeholder="Ex: Fundo Social"
                      className="w-full mt-1 p-2 border border-slate-200 rounded-lg bg-white"
                    />
                  </label>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Motivo / Fundamentação Oficial *
                </label>
                <input
                  type="text"
                  value={exemptionForm.reason}
                  onChange={(e) => setExemptionForm({ ...exemptionForm, reason: e.target.value })}
                  placeholder="Ex: Bolsa parcial aprovada para o semestre"
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                  required
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg whitespace-nowrap cursor-pointer"
                >
                  Atribuir Bolsa / Isenção
                </button>
              </div>
            </form>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 font-semibold text-[11px] text-slate-700">
                Benefícios Registados ({(state.quotaExemptions || []).length})
              </div>
              {(state.quotaExemptions || []).length === 0 ? (
                <div className="p-4 text-center text-slate-500">
                  Nenhuma bolsa ou isenção temporária registada até ao momento.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                  {(state.quotaExemptions || []).map((ex) => (
                    <div key={ex.id} className="p-3 bg-white space-y-1.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900">
                            {ex.memberName}{' '}
                            <span className="font-mono text-[11px] text-slate-500">
                              ({ex.memberManualNumber} · {ex.id})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 tabular-nums">
                            {QUOTA_EXEMPTION_KIND_LABELS[ex.kind]}
                            {ex.kind === 'desconto_percentual' && ex.discountPercent !== undefined
                              ? ` (-${ex.discountPercent}%)`
                              : ex.kind === 'valor_fixo' && ex.customUnitAmountInCents !== undefined
                              ? ` (${formatKz(ex.customUnitAmountInCents)})`
                              : ''}
                            <span aria-hidden="true"> · </span>
                            {formatDateAO(ex.startDate)} até {formatDateAO(ex.endDate)}
                            <span aria-hidden="true"> · </span>
                            {ex.reason}
                            {ex.linkedLeaveId && (
                              <span className="font-mono text-blue-800"> · Licença {ex.linkedLeaveId}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-[11px] font-semibold ${
                              ex.status === 'ativa' ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {ex.status === 'ativa' ? 'Ativa' : 'Revogada'}
                          </span>
                          {ex.status === 'ativa' && revokingExemptionId !== ex.id && (
                            <button
                              type="button"
                              onClick={() => {
                                setRevokingExemptionId(ex.id);
                                setRevokeExemptionReason('');
                              }}
                              className="text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                            >
                              Revogar
                            </button>
                          )}
                        </div>
                      </div>

                      {revokingExemptionId === ex.id && (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={revokeExemptionReason}
                            onChange={(e) => setRevokeExemptionReason(e.target.value)}
                            placeholder="Motivo da revogação..."
                            className="flex-1 p-1.5 border border-slate-200 rounded text-[11px]"
                          />
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setRevokingExemptionId(null)}
                              className="px-2 py-1 text-[11px] text-slate-600 cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const res = revokeQuotaExemption(ex.id, revokeExemptionReason);
                                if (res.success) {
                                  setRevokingExemptionId(null);
                                  setRevokeExemptionReason('');
                                  showFeedback('success', `Benefício ${ex.id} revogado.`);
                                } else {
                                  showFeedback('error', res.error || 'Erro ao revogar.');
                                }
                              }}
                              className="px-2.5 py-1 text-[11px] font-bold bg-rose-700 text-white rounded cursor-pointer"
                            >
                              Confirmar Revogação
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: Licenças Temporárias & Pausa Automática de Quotas */}
      <TemporaryLeavesModal
        isOpen={isTemporaryLeavesModalOpen}
        onClose={() => setIsTemporaryLeavesModalOpen(false)}
        origin="tesouraria"
        onFeedback={showFeedback}
      />
    </div>
  );
};
