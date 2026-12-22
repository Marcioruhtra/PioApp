import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Plus,
  Users,
  FileText,
  CheckSquare,
  Printer,
  ChevronRight,
  DollarSign,
  UserCheck,
  UserX,
  Search,
  Filter,
  BarChart3,
  TrendingUp,
  History,
  Award,
  XCircle,
  Info,
  Trash2,
  Edit3,
  Eye,
  EyeOff,
  Download,
  ChevronLeft,
  ShieldCheck,
  RotateCcw,
  List,
  CalendarDays,
  Sparkles,
  Star,
  Lock,
} from 'lucide-react';
import { useClub } from '../../context/ClubContext';
import {
  ClubActivity,
  ActivityStage,
  OfficialDocument,
  MemberCategory,
  PaymentMethod,
  ActivityTask,
} from '../../types';
import { formatKz, parseKzToCents } from '../../utils/currency';
import { formatDateAO, getAngolaCurrentYear, getAngolaDateParts, getMonthNamePT, getTodayISODate } from '../../utils/date';
import { Modal } from '../common/Modal';
import { PrintDocumentModal } from '../common/PrintDocumentModal';
import { signInWithGoogleCalendar, getCalendarAccessToken, syncActivityToGoogleCalendar } from '../../services/googleCalendarService';
import {
  ROLE_LABELS,
  canViewActivitiesAttendanceTab,
  hasViewActivityFinancialsPermission,
  shouldShowActivityCostsSection,
  shouldShowActivityContributionsSection,
  canViceSecretaryScheduleMeetings,
  canDraftActivityMinute,
} from '../../services/permissionService';
import { getMemberTeamLabel } from '../../services/accountSyncService';
import { resolveMinuteOfficers } from '../../utils/documentSigner';
import { resolveDefaultInflowAccount } from '../../services/quotaService';
import { getActiveLeaveForMember } from '../../services/temporaryLeaveService';
import {
  ACTIVITY_TYPE_COLORS,
  canActivityHaveMinute,
  canManageActivityPortalVisibility,
  canManageCommissionParticipants,
  doesActivityOccurOnDate,
  downloadActivityICS,
  getActivityDateOnly,
  getActivityStageLabel,
  getActivityTimeRangeLabel,
  getActivityTypeLabel,
  getAutomaticCommissionRoleForMember,
  getEligibleCommissionMembers,
  getPreviousCommissionMinute,
  isMemberSelectedForCommission,
  normalizeActivityStage,
  normalizeActivityType,
  parseDeliberationsToTaskDrafts,
} from '../../utils/activityUtils';

interface ActivitiesModuleProps {
  requestedTab?: { tab: string; ts: number } | null;
}

export const ActivitiesModule: React.FC<ActivitiesModuleProps> = ({ requestedTab }) => {
  const [isSyncingCalendar, setIsSyncingCalendar] = useState(false);
  const [calendarSyncMsg, setCalendarSyncMsg] = useState<string | null>(null);

  const {
    state,
    can,
    currentUser,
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
    grantViceSecretaryMinutePermission,
    requestViceSecretaryMinutePermission,
    createFeeDefinition,
    updateFeeDefinition,
    createReceipt,
    createExpense,
  } = useClub();

  // Navegação Principal de Abas e Permissão Financeira de Atividades (Grelha do Administrador)
  const canViewAttendanceTab = canViewActivitiesAttendanceTab(currentUser.role);
  const canViewActivityFinancials = hasViewActivityFinancialsPermission(
    currentUser.role,
    state.settings.permissionsMatrix
  );
  const canManagePortalVisibility = canManageActivityPortalVisibility(
    currentUser.role,
    state.settings.permissionsMatrix
  );
  const canSelectCommissionParticipants = canManageCommissionParticipants(currentUser.role);
  const canScheduleMeetings = canViceSecretaryScheduleMeetings(currentUser.role);
  const isViceSecretary = currentUser.role === 'vice_secretario';
  const isSecretary = currentUser.role === 'secretario';
  const [mainTab, setMainTab] = useState<'atividades' | 'presencas'>('atividades');

  // Vista de Calendário & Filtros da Aba Principal
  const [calendarViewMode, setCalendarViewMode] = useState<'lista' | 'mensal'>('lista');
  const [activitySearch, setActivitySearch] = useState('');
  const [activityTypeFilter, setActivityTypeFilter] = useState<string>('todos');
  const [activityStageFilter, setActivityStageFilter] = useState<string>('todas');
  const [activityMonthFilter, setActivityMonthFilter] = useState<string>('todos');
  const [calendarCursorDate, setCalendarCursorDate] = useState<Date>(() => {
    const p = getAngolaDateParts(new Date());
    return p ? new Date(Date.UTC(p.year, p.month - 1, 1, 12, 0, 0)) : new Date();
  });

  useEffect(() => {
    if (!canViewAttendanceTab && mainTab === 'presencas') {
      setMainTab('atividades');
    }
  }, [canViewAttendanceTab, mainTab]);

  useEffect(() => {
    if (!requestedTab?.tab) return;
    if (requestedTab.tab === 'atividades') {
      setMainTab('atividades');
    } else if (requestedTab.tab === 'presencas' && canViewAttendanceTab) {
      setMainTab('presencas');
    }
  }, [requestedTab, canViewAttendanceTab]);

  // Estados do Sub-módulo de Presenças
  const [attendanceSubTab, setAttendanceSubTab] = useState<'chamada' | 'historico'>('chamada');
  const [attendanceSelectedActivityId, setAttendanceSelectedActivityId] = useState<string>(
    state.activities[0]?.id || ''
  );
  const [attendanceSearchTerm, setAttendanceSearchTerm] = useState('');
  const [attendanceUnitFilter, setAttendanceUnitFilter] = useState<string>('todas');
  const [attendanceStatusFilter, setAttendanceStatusFilter] = useState<'todos' | 'presentes' | 'ausentes' | 'em_licenca'>('todos');
  const [selectedMemberForHistory, setSelectedMemberForHistory] = useState<string | null>(null);

  const [selectedActivity, setSelectedActivity] = useState<ClubActivity | null>(
    state.activities[0] || null
  );
  const [isNewActivityOpen, setIsNewActivityOpen] = useState(false);
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);
  const [commissionSearch, setCommissionSearch] = useState('');
  const [isCommissionParticipantsModalOpen, setIsCommissionParticipantsModalOpen] = useState(false);
  const [commissionModalSelectedIds, setCommissionModalSelectedIds] = useState<string[]>([]);
  const [commissionModalSearch, setCommissionModalSearch] = useState('');
  const [isMinuteModalOpen, setIsMinuteModalOpen] = useState(false);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [taskStatusFilter, setTaskStatusFilter] = useState<'todas' | 'pendentes' | 'concluidas'>('todas');
  const [taskToDelete, setTaskToDelete] = useState<ActivityTask | null>(null);
  const [approvalModalState, setApprovalModalState] = useState<{
    decision: 'aprovar' | 'devolver';
    notes: string;
    error: string | null;
  } | null>(null);
  const [printedDoc, setPrintedDoc] = useState<OfficialDocument | null>(null);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [activityActionFeedback, setActivityActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [activityToDelete, setActivityToDelete] = useState<ClubActivity | null>(null);

  // Formulário Nova / Edição de Atividade
  const defaultActivityForm = {
    title: '',
    type: 'actividade_regular' as ClubActivity['type'],
    department: state.settings.departments?.[0]?.name || 'Instrução Geral',
    location: '',
    startDate: getTodayISODate(),
    endDate: '',
    startTime: '08:30',
    endTime: '12:00',
    description: '',
    stage: 'preparacao' as ActivityStage,
    requiresDirectorApproval: false,
    visibleInMemberPortal: false,
    commissionParticipantIds: [] as string[],
    costEstimatedInCents: 0,
    hasCost: false,
    costEstimatedStr: '',
    costApprovedInCents: 0,
    costPaidInCents: 0,
    hasMemberContribution: false,
    contributionTitle: '',
    contributionAmountStr: '',
    contributionTargetCategory: 'todos' as MemberCategory | 'todos',
    contributionAccountId: resolveDefaultInflowAccount(state.accounts, state.settings)?.id || '',
  };
  const [activityForm, setActivityForm] = useState(defaultActivityForm);

  const minuteOfficers = resolveMinuteOfficers(state.users, currentUser);

  // Formulário Ata Estruturada
  const [minuteForm, setMinuteForm] = useState({
    date: getTodayISODate(),
    location: "Sede do Clube de Embaixadores Pioneiros D'Alvorada, Talatona",
    chairPerson: minuteOfficers.chairPerson,
    secretary: minuteOfficers.secretary,
    attendeesCount: 20,
    presentMemberIds: [] as string[],
    quorumMet: true,
    status: 'aprovada' as 'rascunho' | 'aprovada',
    agendaText: 'Abertura\nPlano de Atividades\nAssuntos Gerais',
    deliberations: '',
    observations: '',
  });
  const [showPreviousMinuteRef, setShowPreviousMinuteRef] = useState(false);
  const [minuteTaskDrafts, setMinuteTaskDrafts] = useState<
    Array<{
      include: boolean;
      title: string;
      assigneeName: string;
      dueDate: string;
      priority: ActivityTask['priority'];
    }>
  >([]);

  // Formulário Tarefa
  const [taskForm, setTaskForm] = useState({
    title: '',
    assigneeName: state.members[0]?.fullName || 'Membro Responsável',
    customAssigneeName: '',
    dueDate: getTodayISODate(),
    priority: 'media' as ActivityTask['priority'],
    status: 'pendente' as ActivityTask['status'],
  });

  // Modal e Formulário de Contribuição / Doação para a Atividade
  const [isContributionModalOpen, setIsContributionModalOpen] = useState(false);
  const [contribForm, setContribForm] = useState({
    memberId: state.members[0]?.id || '',
    customDonorName: '',
    amountStr: '',
    paymentMethod: 'multicaixa_express' as PaymentMethod,
    notes: '',
  });
  const [contribError, setContribError] = useState<string | null>(null);
  const [paymentTrackerFilter, setPaymentTrackerFilter] = useState<'todos' | 'pagos' | 'pendentes'>('todos');

  // Modal e Formulário de Solicitação de Despesa Vinculada à Atividade
  const [isActivityExpenseModalOpen, setIsActivityExpenseModalOpen] = useState(false);
  const [activityExpenseError, setActivityExpenseError] = useState<string | null>(null);
  const [activityExpenseForm, setActivityExpenseForm] = useState({
    title: '',
    description: '',
    category: 'Logística e Transporte',
    amountStr: '',
    accountId: state.accounts.find((a) => a.active)?.id || state.accounts[0]?.id || '',
  });

  const openActivityExpenseModal = () => {
    if (!currentActivity) return;
    setActivityExpenseForm({
      title: `Despesa: ${currentActivity.title}`,
      description: `Custo operacional referente à atividade "${currentActivity.title}".`,
      category: 'Logística e Transporte',
      amountStr:
        currentActivity.costEstimatedInCents > 0 &&
        !state.expenses.some(
          (e) => e.activityId === currentActivity.id || e.id === currentActivity.expenseRequestId
        )
          ? String(Math.round(currentActivity.costEstimatedInCents / 100))
          : '',
      accountId: state.accounts.find((a) => a.active)?.id || state.accounts[0]?.id || '',
    });
    setActivityExpenseError(null);
    setIsActivityExpenseModalOpen(true);
  };

  const handleCreateActivityExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentActivity) return;
    setActivityExpenseError(null);

    const amountCents = parseKzToCents(activityExpenseForm.amountStr);
    if (amountCents <= 0) {
      setActivityExpenseError('Indique um montante válido superior a zero.');
      return;
    }
    if (!activityExpenseForm.title.trim()) {
      setActivityExpenseError('O título da despesa é obrigatório.');
      return;
    }

    const res = createExpense({
      title: activityExpenseForm.title.trim(),
      description: activityExpenseForm.description.trim() || `Despesa para ${currentActivity.title}`,
      category: activityExpenseForm.category,
      amountInCents: amountCents,
      accountId:
        activityExpenseForm.accountId ||
        state.accounts.find((a) => a.active)?.id ||
        state.accounts[0]?.id ||
        undefined,
      activityId: currentActivity.id,
    });

    if (res.success) {
      setIsActivityExpenseModalOpen(false);
      setActivityActionFeedback({
        type: 'success',
        message: 'Despesa solicitada e associada à atividade. Aguarda aprovação da Direção/Tesouraria.',
      });
    } else {
      setActivityExpenseError(res.error || 'Erro ao solicitar despesa.');
    }
  };

  const openContributionModal = (prefill?: {
    memberId?: string;
    amountInCents?: number;
    notes?: string;
  }) => {
    const firstActiveId =
      prefill?.memberId ||
      state.members.find((m) => m.status === 'ativo')?.id ||
      state.members[0]?.id ||
      'CUSTOM';
    const feeDefaultCents =
      prefill?.amountInCents ??
      (currentActivity?.feeDefinitionId
        ? state.fees.find((f) => f.id === currentActivity.feeDefinitionId)?.amountInCents
        : undefined);
    setContribForm({
      memberId: firstActiveId,
      customDonorName: '',
      amountStr: feeDefaultCents && feeDefaultCents > 0 ? String(Math.round(feeDefaultCents / 100)) : '',
      paymentMethod: 'multicaixa_express',
      notes: prefill?.notes || '',
    });
    setContribError(null);
    setIsContributionModalOpen(true);
  };

  const handleRecordContribution = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentActivity) return;
    setContribError(null);

    const amountCents = parseKzToCents(contribForm.amountStr);
    if (amountCents <= 0) {
      setContribError('Indique um valor válido superior a zero.');
      return;
    }

    let feeDefId = currentActivity.feeDefinitionId;
    if (!feeDefId) {
      const feeRes = createFeeDefinition({
        title: `Contribuição / Doação: ${currentActivity.title}`,
        category: 'contribuicao_atividade',
        periodicity: 'unica',
          year: getAngolaCurrentYear(),
        amountInCents: amountCents,
        active: true,
      });
      if (feeRes.success && feeRes.id) {
        feeDefId = feeRes.id;
      } else {
        setContribError('Erro ao criar rubrica de contribuição.');
        return;
      }
    }

    const res = createReceipt({
      memberId: contribForm.memberId || (!contribForm.customDonorName.trim() ? state.members[0]?.id || '' : ''),
      customDonorName: contribForm.customDonorName.trim() || undefined,
      feeDefinitionId: feeDefId,
      periodLabel: `Atividade: ${currentActivity.title}`,
      amountPaidInCents: amountCents,
      paymentMethod: contribForm.paymentMethod,
      notes: contribForm.notes.trim() || `Contributo para atividade: ${currentActivity.title}`,
      activityId: currentActivity.id,
    });

    if (res.success) {
      setIsContributionModalOpen(false);
      setContribForm({
        memberId: state.members[0]?.id || '',
        customDonorName: '',
        amountStr: '',
        paymentMethod: 'multicaixa_express',
        notes: '',
      });
      setContribError(null);
    } else {
      setContribError(res.error || 'Erro ao registar contribuição.');
    }
  };

  const openCreateActivityModal = () => {
    setEditingActivityId(null);
    setActivityError(null);
    setCommissionSearch('');
    setActivityForm({
      ...defaultActivityForm,
      department: state.settings.departments?.[0]?.name || 'Instrução Geral',
      startDate: getTodayISODate(),
      commissionParticipantIds: [],
    });
    setIsNewActivityOpen(true);
  };

  const openEditActivityModal = (act: ClubActivity) => {
    const startOnly = getActivityDateOnly(act.startDate);
    const endOnly = getActivityDateOnly(act.endDate);
    const extractTime = (iso?: string, fallback?: string) => {
      if (fallback) return fallback;
      if (iso && iso.includes('T')) {
        const m = iso.match(/T(\d{2}:\d{2})/);
        if (m && m[1] !== '00:00') return m[1];
      }
      return '';
    };
    const linkedFee = act.feeDefinitionId
      ? state.fees.find((f) => f.id === act.feeDefinitionId)
      : undefined;

    setEditingActivityId(act.id);
    setActivityError(null);
    setCommissionSearch('');
    setActivityForm({
      title: act.title,
      type: normalizeActivityType(act.type),
      department: act.department || 'Instrução Geral',
      location: act.location,
      startDate: startOnly || getTodayISODate(),
      endDate: endOnly && endOnly !== startOnly ? endOnly : '',
      startTime: extractTime(act.startDate, act.startTime) || '08:30',
      endTime: extractTime(act.endDate, act.endTime) || '12:00',
      description: act.description || '',
      stage: normalizeActivityStage(act.stage),
      requiresDirectorApproval: Boolean(act.requiresDirectorApproval),
      visibleInMemberPortal: Boolean(act.visibleInMemberPortal),
      commissionParticipantIds: Array.isArray(act.commissionParticipantIds)
        ? act.commissionParticipantIds
        : [],
      costEstimatedInCents: act.costEstimatedInCents || 0,
      hasCost: Boolean(act.hasCost || act.costEstimatedInCents > 0),
      costEstimatedStr: act.costEstimatedInCents > 0 ? String(Math.round(act.costEstimatedInCents / 100)) : '',
      costApprovedInCents: act.costApprovedInCents || 0,
      costPaidInCents: act.costPaidInCents || 0,
      hasMemberContribution: Boolean(act.hasMemberContribution || act.feeDefinitionId),
      contributionTitle: linkedFee?.title || `Contribuição: ${act.title}`,
      contributionAmountStr: linkedFee ? String(Math.round(linkedFee.amountInCents / 100)) : '',
      contributionTargetCategory:
        linkedFee?.targetCategory && linkedFee.targetCategory !== 'todas'
          ? linkedFee.targetCategory
          : 'todos',
      contributionAccountId:
        linkedFee?.accountId ||
        resolveDefaultInflowAccount(state.accounts, state.settings)?.id ||
        '',
    });
    setIsNewActivityOpen(true);
  };

  const handleSaveActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activityForm.title.trim()) {
      setActivityError('Indique o título da atividade.');
      return;
    }
    if (activityForm.endDate && activityForm.endDate < activityForm.startDate) {
      setActivityError('A data de término não pode ser anterior à data de início.');
      return;
    }

    const costInCents =
      activityForm.hasCost && activityForm.costEstimatedStr
        ? parseKzToCents(activityForm.costEstimatedStr)
        : 0;

    if (editingActivityId) {
      const existingAct = state.activities.find((a) => a.id === editingActivityId);
      let feeDefId = activityForm.hasMemberContribution ? existingAct?.feeDefinitionId : undefined;
      if (activityForm.hasMemberContribution && activityForm.contributionAmountStr) {
        const contribAmount = parseKzToCents(activityForm.contributionAmountStr);
        const targetCategoryValue =
          activityForm.contributionTargetCategory === 'todos'
            ? undefined
            : activityForm.contributionTargetCategory;
        const feeTitle =
          activityForm.contributionTitle.trim() || `Contribuição: ${activityForm.title.trim()}`;
        const resolvedContribAccountId =
          activityForm.contributionAccountId ||
          resolveDefaultInflowAccount(state.accounts, state.settings)?.id ||
          undefined;

        if (contribAmount > 0) {
          if (feeDefId) {
            updateFeeDefinition(feeDefId, {
              title: feeTitle,
              targetCategory: targetCategoryValue,
              amountInCents: contribAmount,
              accountId: resolvedContribAccountId,
              active: true,
            });
          } else {
            const feeRes = createFeeDefinition({
              title: feeTitle,
              category: 'contribuicao_atividade',
              targetCategory: targetCategoryValue,
              periodicity: 'unica',
              year: state.settings.currentYear || getAngolaCurrentYear(),
              amountInCents: contribAmount,
              accountId: resolvedContribAccountId,
              active: true,
            });
            if (feeRes.success && feeRes.id) {
              feeDefId = feeRes.id;
            }
          }
        }
      }

      const isCommissionType = normalizeActivityType(activityForm.type) === 'reuniao_comissao';
      const res = updateActivity(editingActivityId, {
        title: activityForm.title.trim(),
        type: activityForm.type,
        department: activityForm.department.trim() || 'Instrução Geral',
        location: activityForm.location.trim(),
        startDate: activityForm.startDate,
        endDate: activityForm.endDate || undefined,
        startTime: activityForm.startTime || undefined,
        endTime: activityForm.endTime || undefined,
        description: activityForm.description.trim() || undefined,
        stage: activityForm.stage,
        requiresDirectorApproval: activityForm.requiresDirectorApproval,
        visibleInMemberPortal: isCommissionType
          ? true
          : canManagePortalVisibility
          ? activityForm.visibleInMemberPortal
          : existingAct?.visibleInMemberPortal,
        commissionParticipantIds: isCommissionType
          ? activityForm.commissionParticipantIds
          : undefined,
        hasCost: Boolean(activityForm.hasCost && costInCents > 0),
        costEstimatedInCents: costInCents,
        hasMemberContribution: Boolean(activityForm.hasMemberContribution && feeDefId),
        feeDefinitionId: feeDefId,
      });

      if (res.success) {
        if (res.activity) setSelectedActivity(res.activity);
        setIsNewActivityOpen(false);
        setEditingActivityId(null);
        setActivityError(null);
        setActivityActionFeedback({
          type: 'success',
          message: res.pendingAuthorization
            ? 'Alteração registada pelo Vice-Secretário e enviada para autorização obrigatória do Secretário.'
            : 'Atividade atualizada com sucesso.',
        });
        setTimeout(() => setActivityActionFeedback(null), 5000);
      } else {
        setActivityError(res.error || 'Erro ao atualizar atividade.');
      }
      return;
    }

    let feeDefId: string | undefined = undefined;
    if (activityForm.hasMemberContribution && activityForm.contributionAmountStr) {
      const contribAmount = parseKzToCents(activityForm.contributionAmountStr);
      if (contribAmount > 0) {
        const resolvedContribAccountId =
          activityForm.contributionAccountId ||
          resolveDefaultInflowAccount(state.accounts, state.settings)?.id ||
          undefined;
        const feeRes = createFeeDefinition({
          title: activityForm.contributionTitle.trim() || `Contribuição: ${activityForm.title.trim()}`,
          category: 'contribuicao_atividade',
          targetCategory:
            activityForm.contributionTargetCategory === 'todos'
              ? undefined
              : activityForm.contributionTargetCategory,
          periodicity: 'unica',
          year: state.settings.currentYear || getAngolaCurrentYear(),
          amountInCents: contribAmount,
          accountId: resolvedContribAccountId,
          active: true,
        });
        if (feeRes.success && feeRes.id) {
          feeDefId = feeRes.id;
        }
      }
    }

    const isCommissionType = normalizeActivityType(activityForm.type) === 'reuniao_comissao';
    const res = createActivity({
      title: activityForm.title.trim(),
      type: activityForm.type,
      department: activityForm.department.trim() || 'Instrução Geral',
      location: activityForm.location.trim(),
      startDate: activityForm.startDate,
      endDate: activityForm.endDate || undefined,
      startTime: activityForm.startTime || undefined,
      endTime: activityForm.endTime || undefined,
      description: activityForm.description.trim() || undefined,
      stage: activityForm.stage,
      requiresDirectorApproval: activityForm.requiresDirectorApproval,
      visibleInMemberPortal: isCommissionType
        ? true
        : canManagePortalVisibility
        ? activityForm.visibleInMemberPortal
        : false,
      commissionParticipantIds: isCommissionType
        ? activityForm.commissionParticipantIds
        : undefined,
      hasCost: Boolean(activityForm.hasCost && costInCents > 0),
      hasMemberContribution: Boolean(activityForm.hasMemberContribution && feeDefId),
      costEstimatedInCents: costInCents,
      costApprovedInCents: 0,
      costPaidInCents: 0,
      feeDefinitionId: feeDefId,
    });

    if (res.success) {
      if (res.activity) {
        setSelectedActivity(res.activity);
        setAttendanceSelectedActivityId(res.activity.id);
      }
      setIsNewActivityOpen(false);
      setActivityError(null);
      setActivityForm(defaultActivityForm);
      setActivityActionFeedback({
        type: 'success',
        message: res.pendingAuthorization
          ? 'Atividade agendada pelo Vice-Secretário e enviada para autorização obrigatória do Secretário.'
          : 'Atividade agendada com sucesso.',
      });
      setTimeout(() => setActivityActionFeedback(null), 5000);
    } else {
      setActivityError(res.error || 'Erro ao criar atividade.');
    }
  };

  const openMinuteModal = () => {
    const activityRef = currentActivity || selectedActivity;
    if (!activityRef || !canActivityHaveMinute(activityRef.type)) return;
    if (!canDraftActivityMinute(currentUser.role, activityRef, state.settings.permissionsMatrix)) {
      setActivityActionFeedback({
        type: 'error',
        message: 'O Vice-Secretário só pode redigir a ata após permissão prévia concedida pela Secretária.',
      });
      setTimeout(() => setActivityActionFeedback(null), 5000);
      return;
    }
    const existingMinute = activityRef.minute;
    const presentIds =
      activityRef.attendees?.filter((a) => a.present).map((a) => a.memberId) || [];
    const presentCount = presentIds.length;

    setMinuteForm({
      date:
        existingMinute?.date ||
        getActivityDateOnly(activityRef?.startDate) ||
        getTodayISODate(),
      location:
        existingMinute?.location ||
        activityRef?.location ||
        "Sede do Clube de Embaixadores Pioneiros D'Alvorada, Talatona",
      chairPerson: minuteOfficers.chairPerson,
      secretary: minuteOfficers.secretary,
      attendeesCount:
        existingMinute?.attendeesCount ?? (presentCount > 0 ? presentCount : 12),
      presentMemberIds: existingMinute?.presentMemberIds || presentIds,
      quorumMet: existingMinute?.quorumMet ?? true,
      status: existingMinute?.status || 'aprovada',
      agendaText:
        existingMinute?.agenda && existingMinute.agenda.length > 0
          ? existingMinute.agenda.join('\n')
          : 'Abertura e oração\nLeitura da ata anterior\nOrdens de trabalho e instruções\nEncerramento',
      deliberations: existingMinute?.deliberations || '',
      observations: existingMinute?.observations || '',
    });
    setMinuteTaskDrafts([]);
    setShowPreviousMinuteRef(false);
    setIsMinuteModalOpen(true);
  };

  const handleExtractTasksFromDeliberations = () => {
    const lines = parseDeliberationsToTaskDrafts(minuteForm.deliberations);
    const defaultAssignee = state.members.find((m) => m.status === 'ativo')?.fullName || currentUser.name;
    const defaultDue = minuteForm.date || getTodayISODate();
    setMinuteTaskDrafts(
      lines.map((line) => ({
        include: true,
        title: line,
        assigneeName: defaultAssignee,
        dueDate: defaultDue,
        priority: 'media',
      }))
    );
  };

  const handleSaveMinute = (e: React.FormEvent) => {
    e.preventDefault();
    const activityTarget = currentActivity || selectedActivity;
    if (!activityTarget || !canActivityHaveMinute(activityTarget.type)) return;

    const agenda = minuteForm.agendaText
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean);

    const tasksToCreate: Omit<ActivityTask, 'id'>[] = minuteTaskDrafts
      .filter((d) => d.include && d.title.trim())
      .map((d) => ({
        title: d.title.trim(),
        assigneeName: d.assigneeName.trim() || currentUser.name,
        dueDate: d.dueDate || minuteForm.date,
        priority: d.priority,
        status: 'pendente',
      }));

    const res = saveMinuteToActivity(
      activityTarget.id,
      {
        date: minuteForm.date,
        location: minuteForm.location,
        chairPerson: minuteOfficers.chairPerson,
        secretary: minuteOfficers.secretary,
        attendeesCount: minuteForm.attendeesCount,
        presentMemberIds: minuteForm.presentMemberIds,
        quorumMet: minuteForm.quorumMet,
        status: minuteForm.status,
        agenda,
        deliberations: minuteForm.deliberations,
        observations: minuteForm.observations.trim() || undefined,
      },
      tasksToCreate
    );

    if (res.success) {
      setIsMinuteModalOpen(false);
      setMinuteTaskDrafts([]);
      setActivityActionFeedback({
        type: 'success',
        message: `Ata ${res.minuteNumber} gravada (${minuteForm.status === 'rascunho' ? 'Rascunho' : 'Aprovada'})${tasksToCreate.length > 0 ? ` e ${tasksToCreate.length} tarefa(s) gerada(s)` : ''}.`,
      });
      setTimeout(() => setActivityActionFeedback(null), 5000);
    } else {
      setIsMinuteModalOpen(false);
      setActivityActionFeedback({
        type: 'error',
        message: res.error || 'Não foi possível gravar a ata desta reunião.',
      });
      setTimeout(() => setActivityActionFeedback(null), 5000);
    }
  };

  const openCreateTaskModal = () => {
    setEditingTaskId(null);
    setTaskForm({
      title: '',
      assigneeName: state.members.find((m) => m.status === 'ativo')?.fullName || currentUser.name,
      customAssigneeName: '',
      dueDate: getActivityDateOnly(currentActivity?.startDate) || getTodayISODate(),
      priority: 'media',
      status: 'pendente',
    });
    setIsTaskModalOpen(true);
  };

  const openEditTaskModal = (task: ActivityTask) => {
    const memberExists = state.members.some((m) => m.fullName === task.assigneeName);
    setEditingTaskId(task.id);
    setTaskForm({
      title: task.title,
      assigneeName: memberExists ? task.assigneeName : 'CUSTOM',
      customAssigneeName: memberExists ? '' : task.assigneeName,
      dueDate: task.dueDate,
      priority: task.priority,
      status: task.status,
    });
    setIsTaskModalOpen(true);
  };

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    const targetAct = currentActivity || selectedActivity;
    if (!targetAct || !taskForm.title.trim()) return;

    const finalAssignee =
      taskForm.assigneeName === 'CUSTOM'
        ? taskForm.customAssigneeName.trim() || 'Responsável do Clube'
        : taskForm.assigneeName;
    const matchedMember = state.members.find((m) => m.fullName === finalAssignee);

    if (editingTaskId) {
      updateTaskInActivity(targetAct.id, editingTaskId, {
        title: taskForm.title.trim(),
        assigneeName: finalAssignee,
        assigneeUserId: matchedMember?.id,
        dueDate: taskForm.dueDate,
        priority: taskForm.priority,
        status: taskForm.status,
      });
    } else {
      addTaskToActivity(targetAct.id, {
        title: taskForm.title.trim(),
        assigneeName: finalAssignee,
        assigneeUserId: matchedMember?.id,
        dueDate: taskForm.dueDate,
        priority: taskForm.priority,
        status: taskForm.status,
      });
    }

    setIsTaskModalOpen(false);
    setEditingTaskId(null);
  };

  // Atividade ativa sincronizada
  const currentActivity = state.activities.find((a) => a.id === selectedActivity?.id) || state.activities[0];

  const handleSyncToCalendar = async () => {
    if (!currentActivity) return;
    setCalendarSyncMsg(null);
    setIsSyncingCalendar(true);
    try {
      let token = await getCalendarAccessToken();
      if (!token) {
        const authRes = await signInWithGoogleCalendar();
        if (!authRes) {
          setCalendarSyncMsg('Autenticação com Google cancelada.');
          setIsSyncingCalendar(false);
          return;
        }
        token = authRes.accessToken;
      }
      await syncActivityToGoogleCalendar(currentActivity, token);
      setCalendarSyncMsg('Atividade sincronizada com sucesso no Google Calendar!');
      setTimeout(() => setCalendarSyncMsg(null), 5000);
    } catch (err: any) {
      setCalendarSyncMsg(err.message || 'Erro ao sincronizar com Google Calendar.');
    } finally {
      setIsSyncingCalendar(false);
    }
  };

  // Lista filtrada de atividades (Calendário & Planeamento)
  const availableActivityMonths = Array.from(
    new Set(
      state.activities
        .map((a) => getActivityDateOnly(a.startDate).slice(0, 7))
        .filter((ym) => /^\d{4}-\d{2}$/.test(ym))
    )
  ).sort((a, b) => b.localeCompare(a));

  const filteredActivities = state.activities.filter((act) => {
    const q = activitySearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      act.title.toLowerCase().includes(q) ||
      act.location.toLowerCase().includes(q) ||
      act.department.toLowerCase().includes(q);
    const matchesType = activityTypeFilter === 'todos' || act.type === activityTypeFilter;
    const matchesStage = activityStageFilter === 'todas' || act.stage === activityStageFilter;
    const actMonth = getActivityDateOnly(act.startDate).slice(0, 7);
    const matchesMonth = activityMonthFilter === 'todos' || actMonth === activityMonthFilter;
    return matchesSearch && matchesType && matchesStage && matchesMonth;
  });

  // Dados auxiliares do Calendário Mensal (Segunda -> Domingo, fuso horário de Angola)
  const calendarMonthDays = React.useMemo(() => {
    const year = calendarCursorDate.getUTCFullYear();
    const month = calendarCursorDate.getUTCMonth();
    const firstDayOfMonth = new Date(Date.UTC(year, month, 1));
    const offsetFromMonday = (firstDayOfMonth.getUTCDay() + 6) % 7;
    const gridStart = new Date(Date.UTC(year, month, 1 - offsetFromMonday));
    const todayISO = getTodayISODate();

    return Array.from({ length: 42 }, (_, idx) => {
      const d = new Date(Date.UTC(gridStart.getUTCFullYear(), gridStart.getUTCMonth(), gridStart.getUTCDate() + idx, 12, 0, 0));
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      const day = d.getUTCDate();
      const iso = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      return {
        date: d,
        iso,
        dayNumber: day,
        isCurrentMonth: d.getUTCMonth() === month,
        isToday: iso === todayISO,
      };
    });
  }, [calendarCursorDate]);

  // Atividade selecionada no Sub-módulo de Presenças
  const attendanceActivity =
    state.activities.find((a) => a.id === attendanceSelectedActivityId) || currentActivity || state.activities[0];

  // Membros ativos para presenças
  const activeMembers = state.members.filter((m) => m.status === 'ativo');

  // Membros elegíveis para chamada da atividade selecionada (em Reunião da Comissão restringe aos selecionados/cargos automáticos)
  const attendanceEligibleMembers = attendanceActivity
    ? getEligibleCommissionMembers(attendanceActivity, state.members, state.users)
    : activeMembers;

  // Equipas para filtros
  const availableUnits = Array.from(
    new Set(activeMembers.map((m) => getMemberTeamLabel(m, state.users)).filter(Boolean))
  );

  // Membros filtrados para a chamada
  const filteredAttendanceMembers = attendanceEligibleMembers.filter((m) => {
    const memberTeamLabel = getMemberTeamLabel(m, state.users);
    const searchLower = attendanceSearchTerm.toLowerCase();
    const matchesSearch =
      !attendanceSearchTerm ||
      m.fullName.toLowerCase().includes(searchLower) ||
      m.manualNumber.toLowerCase().includes(searchLower) ||
      memberTeamLabel.toLowerCase().includes(searchLower);

    const matchesUnit =
      attendanceUnitFilter === 'todas' ||
      memberTeamLabel === attendanceUnitFilter;

    if (!attendanceActivity) return matchesSearch && matchesUnit;

    const record = attendanceActivity.attendees?.find((att) => att.memberId === m.id);
    const isPresent = record?.present || false;
    const activeLeave = getActiveLeaveForMember(
      state.temporaryLeaves,
      m,
      getActivityDateOnly(attendanceActivity.startDate)
    );

    const matchesStatus =
      attendanceStatusFilter === 'todos' ||
      (attendanceStatusFilter === 'presentes' && isPresent) ||
      (attendanceStatusFilter === 'ausentes' && !isPresent) ||
      (attendanceStatusFilter === 'em_licenca' && Boolean(activeLeave));

    return matchesSearch && matchesUnit && matchesStatus;
  });

  // Estatísticas de Presença da Atividade Selecionada
  const attendancePresentCount = attendanceActivity
    ? attendanceEligibleMembers.filter((m) =>
        attendanceActivity.attendees?.some((att) => att.memberId === m.id && att.present)
      ).length
    : 0;
  const attendanceTotalCount = attendanceEligibleMembers.length;
  const attendanceAbsentCount = attendanceTotalCount - attendancePresentCount;
  const attendanceRate = attendanceTotalCount > 0 ? Math.round((attendancePresentCount / attendanceTotalCount) * 100) : 0;

  // Data de referência para verificar licenças temporárias ativas na chamada
  const attendanceReferenceDate = attendanceActivity
    ? getActivityDateOnly(attendanceActivity.startDate)
    : getTodayISODate();

  const membersOnLeaveInAttendance = attendanceActivity
    ? filteredAttendanceMembers.filter((m) =>
        Boolean(getActiveLeaveForMember(state.temporaryLeaves, m, attendanceReferenceDate))
      )
    : [];

  // Ações em Lote para Presenças (operação atómica única)
  const handleBatchAttendance = (present: boolean) => {
    if (!attendanceActivity || filteredAttendanceMembers.length === 0) return;
    batchToggleAttendance(
      attendanceActivity.id,
      filteredAttendanceMembers.map((m) => m.id),
      present
    );
  };

  const handleJustifyMembersOnLeave = () => {
    if (!attendanceActivity || membersOnLeaveInAttendance.length === 0) return;
    const toJustifyIds = membersOnLeaveInAttendance
      .filter((m) => {
        const rec = attendanceActivity.attendees?.find((att) => att.memberId === m.id);
        return !rec?.present;
      })
      .map((m) => m.id);
    if (toJustifyIds.length === 0) return;
    batchToggleAttendance(
      attendanceActivity.id,
      toJustifyIds,
      false,
      'Justificada por Licença Temporária ativa',
      true
    );
  };

  // Estatísticas Globais de Presença dos Membros (considera apenas eventos em que o membro é elegível)
  const memberAttendanceStats = activeMembers.map((m) => {
    const eligibleActivities = state.activities.filter(
      (act) =>
        normalizeActivityType(act.type) !== 'reuniao_comissao' ||
        isMemberSelectedForCommission(m, null, act, state.users)
    );
    const totalEvents = eligibleActivities.length;
    const attendedEvents = eligibleActivities.filter((act) =>
      act.attendees?.some((att) => att.memberId === m.id && (att.present || att.justified))
    ).length;
    const rate = totalEvents > 0 ? Math.round((attendedEvents / totalEvents) * 100) : 0;

    let badgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-300';
    let badgeLabel = 'Excelente';
    if (rate < 50) {
      badgeClass = 'bg-rose-100 text-rose-800 border-rose-300';
      badgeLabel = 'Baixa Assiduidade';
    } else if (rate < 70) {
      badgeClass = 'bg-amber-100 text-amber-800 border-amber-300';
      badgeLabel = 'Regular';
    } else if (rate < 85) {
      badgeClass = 'bg-blue-100 text-blue-800 border-blue-300';
      badgeLabel = 'Boa';
    }

    return {
      member: m,
      totalEvents,
      attendedEvents,
      missedEvents: totalEvents - attendedEvents,
      rate,
      badgeClass,
      badgeLabel,
    };
  });

  // Média Geral do Clube
  const globalClubAttendanceRate =
    memberAttendanceStats.length > 0
      ? Math.round(
          memberAttendanceStats.reduce((acc, curr) => acc + curr.rate, 0) / memberAttendanceStats.length
        )
      : 0;

  // Ranking por Unidade
  const unitStats = availableUnits.map((unitName) => {
    const unitMembers = activeMembers.filter(
      (m) => getMemberTeamLabel(m, state.users) === unitName
    );
    if (unitMembers.length === 0) return { unitName, rate: 0, memberCount: 0 };

    let totalPossibilities = 0;
    let totalPresents = 0;
    unitMembers.forEach((m) => {
      state.activities.forEach((act) => {
        const eligible =
          normalizeActivityType(act.type) !== 'reuniao_comissao' ||
          isMemberSelectedForCommission(m, null, act, state.users);
        if (!eligible) return;
        totalPossibilities++;
        if (act.attendees?.some((att) => att.memberId === m.id && att.present)) {
          totalPresents++;
        }
      });
    });

    if (totalPossibilities === 0) return { unitName, rate: 0, memberCount: unitMembers.length };

    const rate = Math.round((totalPresents / totalPossibilities) * 100);
    return { unitName, rate, memberCount: unitMembers.length };
  }).sort((a, b) => b.rate - a.rate);

  // Membro selecionado para o modal de histórico
  const selectedMemberHistoryData = selectedMemberForHistory
    ? state.members.find((m) => m.id === selectedMemberForHistory)
    : null;

  // Auxiliar para renderizar o Painel Completo da Atividade Selecionada (partilhado entre Lista, Calendário Mensal e Semanal)
  const renderSelectedActivityPanel = () => {
    if (!currentActivity) {
      return (
        <div className="bg-white p-10 rounded-xl border border-slate-200 shadow-xs text-center text-xs text-slate-500">
          Nenhuma atividade encontrada com os filtros atuais.
        </div>
      );
    }

    const todayISO = getTodayISODate();
    const timeRangeLabel = getActivityTimeRangeLabel(currentActivity);
    const endDateOnly = getActivityDateOnly(currentActivity.endDate);
    const startDateOnly = getActivityDateOnly(currentActivity.startDate);
    const hasDistinctEndDate = Boolean(endDateOnly && endDateOnly !== startDateOnly);
    const typeStyle = ACTIVITY_TYPE_COLORS[currentActivity.type] || ACTIVITY_TYPE_COLORS.actividade_regular;

    const visibleTasks = currentActivity.tasks.filter((task) => {
      if (taskStatusFilter === 'pendentes') return task.status !== 'concluido';
      if (taskStatusFilter === 'concluidas') return task.status === 'concluido';
      return true;
    });

    const priorityStyleMap: Record<ActivityTask['priority'], { label: string; cls: string }> = {
      urgente: { label: 'Urgente', cls: 'bg-rose-100 text-rose-800 border-rose-200' },
      alta: { label: 'Alta', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
      media: { label: 'Média', cls: 'bg-blue-100 text-blue-800 border-blue-200' },
      baixa: { label: 'Baixa', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
    };

    return (
      <div className="space-y-4">
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="space-y-1.5 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded border ${typeStyle.badge}`}>
                  {getActivityTypeLabel(currentActivity.type)}
                </span>
                <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                  {currentActivity.department}
                </span>
                <span className="text-[10px] uppercase font-bold text-blue-900 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  Fase: {getActivityStageLabel(currentActivity.stage)}
                </span>
                {normalizeActivityType(currentActivity.type) === 'reuniao_comissao' &&
                currentActivity.visibleInMemberPortal !== false ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-900 bg-amber-50 border border-amber-300 px-2 py-0.5 rounded">
                    <Star className="w-3 h-3 text-amber-600" />
                    <span>Em Destaque no Portal (Participantes Selecionados)</span>
                  </span>
                ) : currentActivity.visibleInMemberPortal ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                    <Eye className="w-3 h-3" />
                    <span>Visível no Portal do Membro</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                    <EyeOff className="w-3 h-3" />
                    <span>Uso Interno (Oculto do Portal)</span>
                  </span>
                )}
              </div>

              <h2 className="text-lg font-black text-slate-900">{currentActivity.title}</h2>

              <div className="text-xs text-slate-600 flex items-center gap-3 flex-wrap">
                <span className="flex items-center gap-1 font-medium">
                  <Calendar className="w-3.5 h-3.5 text-blue-900" />
                  <span>
                    {formatDateAO(currentActivity.startDate)}
                    {hasDistinctEndDate ? ` até ${formatDateAO(currentActivity.endDate)}` : ''}
                  </span>
                </span>
                {timeRangeLabel && (
                  <>
                    <span className="text-slate-300">·</span>
                    <span className="flex items-center gap-1 font-medium">
                      <Clock className="w-3.5 h-3.5 text-blue-900" />
                      <span>{timeRangeLabel}</span>
                    </span>
                  </>
                )}
                <span className="text-slate-300">·</span>
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span>{currentActivity.location}</span>
                </span>
              </div>

              {currentActivity.description && (
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-lg p-3 leading-relaxed mt-2">
                  {currentActivity.description}
                </p>
              )}
            </div>

            <div className="flex flex-col items-start xl:items-end gap-2 shrink-0">
              <div className="flex items-center gap-2 flex-wrap">
                {can('activities', 'EDIT') &&
                  !(normalizeActivityType(currentActivity.type) === 'reuniao_comissao' && !canScheduleMeetings) && (
                    <button
                      onClick={() => openEditActivityModal(currentActivity)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors cursor-pointer"
                      title="Editar detalhes desta atividade"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                  )}
                {isViceSecretary && normalizeActivityType(currentActivity.type) === 'reuniao_comissao' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg">
                    <Lock className="w-3 h-3" />
                    <span>Reunião (Edição restrita ao Secretário)</span>
                  </span>
                )}

                {canManagePortalVisibility && (
                  <button
                    onClick={() => {
                      const nextVisible = !currentActivity.visibleInMemberPortal;
                      const res = toggleActivityPortalVisibility(currentActivity.id, nextVisible);
                      if (res.success) {
                        setActivityActionFeedback({
                          type: 'success',
                          message: nextVisible
                            ? 'Atividade autorizada e publicada no Portal do Membro.'
                            : 'Atividade ocultada do Portal do Membro.',
                        });
                        setTimeout(() => setActivityActionFeedback(null), 4000);
                      } else {
                        setActivityActionFeedback({
                          type: 'error',
                          message: res.error || 'Erro ao alterar visibilidade no portal.',
                        });
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer ${
                      currentActivity.visibleInMemberPortal
                        ? 'text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border-emerald-300'
                        : 'text-blue-900 bg-blue-50 hover:bg-blue-100 border-blue-300'
                    }`}
                    title="Autorizar ou ocultar visualização desta atividade no Portal do Membro"
                  >
                    {currentActivity.visibleInMemberPortal ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Ocultar do Portal</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Permitir no Portal</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  onClick={() => downloadActivityICS(currentActivity)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors cursor-pointer"
                  title="Descarregar evento no formato .ics para qualquer calendário"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar .ics</span>
                </button>

                <button
                  onClick={handleSyncToCalendar}
                  disabled={isSyncingCalendar}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                  title="Sincronizar esta atividade diretamente com o seu Google Calendar"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{isSyncingCalendar ? 'A sincronizar...' : 'Google Calendar'}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                {can('activities', 'EDIT') && (
                  <select
                    value={normalizeActivityStage(currentActivity.stage)}
                    onChange={(e) => updateActivityStage(currentActivity.id, e.target.value as ActivityStage)}
                    className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
                  >
                    <option value="preparacao">Fase: Preparação</option>
                    <option value="execucao">Fase: Execução</option>
                    <option value="realizado">Fase: Realizado</option>
                  </select>
                )}

                {(can('activities', 'ARCHIVE') ||
                  can('activities', 'EDIT') ||
                  currentUser.role === 'diretor' ||
                  currentUser.role === 'admin_tecnico') && (
                  <button
                    onClick={() => setActivityToDelete(currentActivity)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                    title="Eliminar atividade"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              {calendarSyncMsg && (
                <span
                  className={`text-[11px] font-medium ${
                    calendarSyncMsg.includes('sucesso') ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {calendarSyncMsg}
                </span>
              )}
            </div>
          </div>

          {/* Aprovação Formal do Diretor */}
          {(currentActivity.requiresDirectorApproval ||
            currentActivity.directorDecisionAt) && (
            <div
              className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                currentActivity.isApprovedByDirector === true
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                  : currentActivity.isApprovedByDirector === false && currentActivity.directorDecisionAt
                  ? 'bg-rose-50/70 border-rose-200 text-rose-950'
                  : 'bg-amber-50/80 border-amber-200 text-amber-950'
              }`}
            >
              <div className="space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    {currentActivity.isApprovedByDirector === true
                      ? `Atividade Aprovada pelo Diretor${currentActivity.directorDecisionByName ? ` (${currentActivity.directorDecisionByName})` : ''}`
                      : currentActivity.isApprovedByDirector === false && currentActivity.directorDecisionAt
                      ? `Devolvida para Ajustes (${currentActivity.directorDecisionByName || 'Diretor'})`
                      : 'Aguarda Parecer e Aprovação Formal do Diretor'}
                  </span>
                </div>
                {currentActivity.directorDecisionNotes && (
                  <p className="text-[11px] leading-relaxed">
                    <strong>Parecer:</strong> {currentActivity.directorDecisionNotes}
                  </p>
                )}
                {currentActivity.directorDecisionAt && (
                  <p className="text-[10px] opacity-75">
                    Registado em {formatDateAO(currentActivity.directorDecisionAt)}
                  </p>
                )}
              </div>

              {canManagePortalVisibility && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() =>
                      setApprovalModalState({
                        decision: 'aprovar',
                        notes: currentActivity.directorDecisionNotes || '',
                        error: null,
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Aprovar Atividade</span>
                  </button>
                  <button
                    onClick={() =>
                      setApprovalModalState({
                        decision: 'devolver',
                        notes: '',
                        error: null,
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-rose-800 bg-white hover:bg-rose-50 border border-rose-300 rounded-lg cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Devolver com Parecer</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Balanço Financeiro Consolidado, Custos & Contribuições da Atividade */}
          {(() => {
            const linkedExpenses = state.expenses.filter(
              (e) => e.activityId === currentActivity.id || e.id === currentActivity.expenseRequestId
            );
            const activeExpenses = linkedExpenses.filter(
              (e) => e.status !== 'rejeitado' && e.status !== 'cancelado'
            );
            const aggCostRequested = activeExpenses.reduce((sum, e) => sum + e.amountInCents, 0);
            const aggCostApproved = linkedExpenses
              .filter((e) => e.status === 'aprovado' || e.status === 'pago')
              .reduce((sum, e) => sum + e.amountInCents, 0);
            const aggCostPaid = linkedExpenses
              .filter((e) => e.status === 'pago')
              .reduce((sum, e) => sum + e.amountInCents, 0);
            const effectiveEstimated = Math.max(currentActivity.costEstimatedInCents || 0, aggCostRequested);

            const activityReceipts = state.receipts.filter(
              (r) =>
                !r.isCancelled &&
                (r.activityId === currentActivity.id ||
                  (currentActivity.feeDefinitionId && r.feeDefinitionId === currentActivity.feeDefinitionId))
            );
            const totalArrecadado = activityReceipts.reduce((sum, r) => sum + r.amountPaidInCents, 0);
            const netBalanceInCents = totalArrecadado - aggCostPaid;

            const showCosts = shouldShowActivityCostsSection(
              currentActivity,
              linkedExpenses.length > 0,
              currentUser.role,
              state.settings.permissionsMatrix
            );
            const showContribs = shouldShowActivityContributionsSection(
              currentActivity,
              activityReceipts.length,
              currentUser.role,
              state.settings.permissionsMatrix
            );

            if (!showCosts && !showContribs) {
              return null;
            }

            const linkedFeeDef = currentActivity.feeDefinitionId
              ? state.fees.find((f) => f.id === currentActivity.feeDefinitionId)
              : undefined;
            const canRequestActivityExpense =
              can('treasury', 'VIEW') || can('treasury', 'CREATE') || can('activities', 'EDIT');

            return (
              <div className="space-y-4">
                {canViewActivityFinancials && (showCosts || showContribs) && (
                  <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <div className="flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-blue-900" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                          Balanço Financeiro da Atividade
                        </h3>
                      </div>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {activityReceipts.length} receita(s) · {linkedExpenses.length} despesa(s)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="p-3 bg-emerald-50/50 rounded-lg border border-emerald-200">
                        <span className="text-emerald-800 font-medium block">Receitas Arrecadadas</span>
                        <p className="text-sm font-black text-emerald-900 mt-1 tabular-nums">
                          {formatKz(totalArrecadado)}
                        </p>
                        {linkedFeeDef && (
                          <span className="text-[10px] text-emerald-800/80 block mt-0.5">
                            Rubrica: {linkedFeeDef.title} ({formatKz(linkedFeeDef.amountInCents)})
                          </span>
                        )}
                      </div>

                      <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                        <span className="text-slate-600 font-medium block">Despesas Liquidadas</span>
                        <p className="text-sm font-black text-slate-900 mt-1 tabular-nums">
                          {formatKz(aggCostPaid)}
                        </p>
                        <span className="text-[10px] text-slate-500 block mt-0.5 tabular-nums">
                          Aprovado: {formatKz(aggCostApproved)} · Estimado: {formatKz(effectiveEstimated)}
                        </span>
                      </div>

                      <div
                        className={`p-3 rounded-lg border ${
                          netBalanceInCents >= 0
                            ? 'bg-blue-50/60 border-blue-200'
                            : 'bg-rose-50/60 border-rose-200'
                        }`}
                      >
                        <span
                          className={`font-medium block ${
                            netBalanceInCents >= 0 ? 'text-blue-900' : 'text-rose-900'
                          }`}
                        >
                          Saldo Líquido (Arrecadado - Pago)
                        </span>
                        <p
                          className={`text-sm font-black mt-1 tabular-nums ${
                            netBalanceInCents >= 0 ? 'text-blue-950' : 'text-rose-800'
                          }`}
                        >
                          {netBalanceInCents >= 0 ? '+' : ''}
                          {formatKz(netBalanceInCents)}
                        </p>
                        <span className="text-[10px] text-slate-500 block mt-0.5 tabular-nums">
                          {effectiveEstimated > 0
                            ? `Execução orçamental: ${Math.min(
                                999,
                                Math.round((aggCostPaid / effectiveEstimated) * 100)
                              )}%`
                            : 'Sem orçamento de despesa definido'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {showCosts && (
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <div className="flex items-center gap-2">
                        <DollarSign className="w-4 h-4 text-blue-900" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                          Custos da Atividade & Tramitação na Tesouraria
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {canRequestActivityExpense && (
                          <button
                            type="button"
                            onClick={openActivityExpenseModal}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-900 hover:bg-blue-800 text-white text-[11px] font-bold rounded-lg shadow-xs transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Solicitar Despesa</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="p-3 bg-white rounded-lg border border-slate-200">
                        <span className="text-slate-500 font-medium block">Orçamento Estimado:</span>
                        <p className="text-sm font-black text-slate-900 mt-1 tabular-nums">
                          {formatKz(effectiveEstimated)}
                        </p>
                      </div>
                      <div className="p-3 bg-white rounded-lg border border-blue-200">
                        <span className="text-blue-700 font-medium block">Total Aprovado ({linkedExpenses.filter((e) => e.status === 'aprovado' || e.status === 'pago').length}):</span>
                        <p className="text-sm font-black text-blue-900 mt-1 tabular-nums">
                          {formatKz(aggCostApproved)}
                        </p>
                      </div>
                      <div className="p-3 bg-white rounded-lg border border-emerald-200">
                        <span className="text-emerald-700 font-medium block">Total Liquidado ({linkedExpenses.filter((e) => e.status === 'pago').length}):</span>
                        <p className="text-sm font-black text-emerald-800 mt-1 tabular-nums">
                          {formatKz(aggCostPaid)}
                        </p>
                      </div>
                    </div>

                    {linkedExpenses.length === 0 ? (
                      <div className="p-3 bg-white rounded-lg border border-dashed border-slate-300 text-center text-xs text-slate-500">
                        Nenhuma despesa vinculada na Tesouraria para esta atividade.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden bg-white">
                        {linkedExpenses.map((exp) => {
                          const accName = exp.accountId
                            ? state.accounts.find((a) => a.id === exp.accountId)?.name
                            : undefined;
                          return (
                            <div
                              key={exp.id}
                              className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-[10px] font-bold text-slate-500">
                                    {exp.id}
                                  </span>
                                  <span className="font-bold text-slate-900">{exp.title}</span>
                                  <span className="text-[10px] text-slate-500">· {exp.category}</span>
                                </div>
                                <div className="text-[10px] text-slate-500 mt-0.5 flex flex-wrap gap-2">
                                  <span>Pedido por {exp.requestedByName}</span>
                                  <span>·</span>
                                  <span>{formatDateAO(exp.createdAt)}</span>
                                  {accName && (
                                    <>
                                      <span>·</span>
                                      <span>Conta: {accName}</span>
                                    </>
                                  )}
                                  {exp.approvedByName && (
                                    <>
                                      <span>·</span>
                                      <span>Aprovador: {exp.approvedByName}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-2.5 shrink-0">
                                <span className="font-mono font-black text-slate-900 tabular-nums">
                                  {formatKz(exp.amountInCents)}
                                </span>
                                <span
                                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                                    exp.status === 'pago'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : exp.status === 'aprovado'
                                      ? 'bg-blue-100 text-blue-800'
                                      : exp.status === 'rejeitado' || exp.status === 'cancelado'
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {exp.status}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {showContribs && (
                  <div className="p-4 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-emerald-200 pb-2">
                      <div className="flex items-center gap-2">
                        <DollarSign className="w-4 h-4 text-emerald-800" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                          Contribuições e Doações da Atividade
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-black text-emerald-900 bg-emerald-100 px-3 py-1 rounded-lg tabular-nums">
                          Total Arrecadado: {formatKz(totalArrecadado)}
                        </span>
                        {(can('treasury', 'CREATE') || can('activities', 'EDIT')) && (
                          <button
                            type="button"
                            onClick={() => openContributionModal()}
                            className="px-3 py-1 bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer"
                          >
                            + Registar Contribuição/Doação
                          </button>
                        )}
                      </div>
                    </div>

                    {activityReceipts.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-500 bg-white rounded-lg border border-emerald-100">
                        Nenhuma contribuição ou doação registada para esta atividade ainda.
                      </div>
                    ) : (
                      <div className="divide-y divide-emerald-100 border border-emerald-200 rounded-lg overflow-hidden bg-white">
                        <div className="px-3 py-2 bg-emerald-100/60 text-[11px] font-bold text-emerald-900 grid grid-cols-12 gap-2">
                          <span className="col-span-4">Contribuinte / Doador</span>
                          <span className="col-span-3">Valor</span>
                          <span className="col-span-3">Método / Recibo</span>
                          <span className="col-span-2 text-right">Data</span>
                        </div>
                        {activityReceipts.map((rec) => (
                          <div key={rec.id} className="px-3 py-2.5 text-xs grid grid-cols-12 gap-2 items-center hover:bg-slate-50">
                            <div className="col-span-4 font-semibold text-slate-900 truncate">
                              {rec.memberName}
                              {rec.notes && <span className="block text-[10px] text-slate-500 font-normal truncate">{rec.notes}</span>}
                            </div>
                            <div className="col-span-3 font-mono font-bold text-emerald-800 tabular-nums">
                              {formatKz(rec.amountPaidInCents)}
                            </div>
                            <div className="col-span-3 text-slate-600">
                              <span className="capitalize">{rec.paymentMethod.replace('_', ' ')}</span>
                              <span className="block text-[10px] font-mono text-blue-800">{rec.receiptNumber}</span>
                            </div>
                            <div className="col-span-2 text-right text-[11px] text-slate-500 font-mono">
                              {formatDateAO(rec.paidAt)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Controlo de Pagamentos por Membro (quando a atividade tem taxa estipulada) */}
                    {currentActivity.hasMemberContribution && currentActivity.feeDefinitionId && (() => {
                      const targetCat = linkedFeeDef?.targetCategory;
                      const eligibleMembers = state.members.filter(
                        (m) =>
                          m.status === 'ativo' &&
                          (!targetCat || targetCat === 'todas' || m.category === targetCat)
                      );
                      const pendingProofsForFee = (state.paymentProofs || []).filter(
                        (p) => p.status === 'submetido' && p.feeDefinitionId === currentActivity.feeDefinitionId
                      );

                      const memberRows = eligibleMembers.map((m) => {
                        const memberRec = activityReceipts.find(
                          (r) => r.memberId === m.id || r.memberId === m.manualNumber
                        );
                        const memberProof = !memberRec
                          ? pendingProofsForFee.find(
                              (p) => p.memberId === m.id || p.memberId === m.manualNumber
                            )
                          : undefined;
                        return {
                          member: m,
                          receipt: memberRec,
                          pendingProof: memberProof,
                          status: memberRec ? ('pago' as const) : memberProof ? ('analise' as const) : ('pendente' as const),
                        };
                      });

                      const paidCount = memberRows.filter((r) => r.status === 'pago').length;
                      const analysisCount = memberRows.filter((r) => r.status === 'analise').length;
                      const unpaidCount = memberRows.filter((r) => r.status === 'pendente').length;
                      const expectedTotalCents =
                        linkedFeeDef ? eligibleMembers.length * linkedFeeDef.amountInCents : 0;

                      const filteredMemberRows = memberRows.filter((r) => {
                        if (paymentTrackerFilter === 'pagos') return r.status === 'pago';
                        if (paymentTrackerFilter === 'pendentes') return r.status !== 'pago';
                        return true;
                      });

                      return (
                        <div className="pt-2 border-t border-emerald-200 space-y-2.5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <h4 className="text-xs font-bold text-emerald-950">
                                Controlo de Pagamentos dos Membros ({paidCount}/{eligibleMembers.length} pagos)
                              </h4>
                              <p className="text-[11px] text-emerald-900/80 tabular-nums">
                                {paidCount} confirmados · {analysisCount} em análise · {unpaidCount} por liquidar
                                {expectedTotalCents > 0 ? ` · Previsão total: ${formatKz(expectedTotalCents)}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 bg-white border border-emerald-200 rounded-lg p-0.5 text-[11px]">
                              {(
                                [
                                  { id: 'todos', label: 'Todos' },
                                  { id: 'pagos', label: 'Pagos' },
                                  { id: 'pendentes', label: 'Por Pagar' },
                                ] as const
                              ).map((tab) => (
                                <button
                                  key={tab.id}
                                  type="button"
                                  onClick={() => setPaymentTrackerFilter(tab.id)}
                                  className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer ${
                                    paymentTrackerFilter === tab.id
                                      ? 'bg-emerald-800 text-white'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  {tab.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-emerald-200 rounded-lg bg-white">
                            {filteredMemberRows.length === 0 ? (
                              <div className="p-3 text-center text-xs text-slate-500">
                                Nenhum membro encontrado neste filtro.
                              </div>
                            ) : (
                              filteredMemberRows.map((row) => (
                                <div
                                  key={row.member.id}
                                  className="px-3 py-2 text-xs flex items-center justify-between gap-2 hover:bg-slate-50"
                                >
                                  <div className="min-w-0">
                                    <span className="font-semibold text-slate-900">{row.member.fullName}</span>
                                    <span className="ml-2 text-[10px] font-mono text-slate-500">
                                      {row.member.manualNumber}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    {row.receipt ? (
                                      <span className="text-[11px] font-bold text-emerald-800 tabular-nums">
                                        Pago · {row.receipt.receiptNumber} ({formatKz(row.receipt.amountPaidInCents)})
                                      </span>
                                    ) : row.pendingProof ? (
                                      <span className="text-[11px] font-bold text-blue-800">
                                        Comprovativo em Análise
                                      </span>
                                    ) : (
                                      <>
                                        <span className="text-[11px] font-semibold text-amber-800">
                                          Pendente
                                        </span>
                                        {(can('treasury', 'CREATE') || can('activities', 'EDIT')) && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              openContributionModal({
                                                memberId: row.member.id,
                                                amountInCents: linkedFeeDef?.amountInCents,
                                                notes: `Contribuição para atividade: ${currentActivity.title}`,
                                              })
                                            }
                                            className="px-2 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-bold rounded cursor-pointer"
                                          >
                                            Registar
                                          </button>
                                        )}
                                      </>
                                    )}
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Bloco de Participantes Autorizados da Reunião da Comissão */}
          {normalizeActivityType(currentActivity.type) === 'reuniao_comissao' && (() => {
            const eligibleCommissionList = getEligibleCommissionMembers(
              currentActivity,
              state.members,
              state.users
            );
            const automaticCount = eligibleCommissionList.filter(
              (m) => getAutomaticCommissionRoleForMember(m, state.users) !== null
            ).length;
            const customSelectedCount = eligibleCommissionList.length - automaticCount;

            return (
              <div className="p-4 bg-amber-50/60 rounded-xl border border-amber-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-200/80 pb-2.5">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
                      <Star className="w-4 h-4 text-amber-600" />
                      <span>Participantes Selecionados da Comissão ({eligibleCommissionList.length})</span>
                    </h3>
                    <p className="text-[11px] text-amber-900 mt-0.5">
                      Diretor, Diretor-associado, Secretário, Diretor de Música, Capelão, Tesoureiro e Instrutor entram automaticamente. Esta reunião aparece em <strong>Destaque</strong> no Portal do Membro apenas para os selecionados ({automaticCount} automático(s) · {customSelectedCount} selecionado(s) adicionalmente).
                    </p>
                  </div>

                  {canSelectCommissionParticipants && (
                    <button
                      type="button"
                      onClick={() => {
                        setCommissionModalSelectedIds(currentActivity.commissionParticipantIds || []);
                        setCommissionModalSearch('');
                        setIsCommissionParticipantsModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs transition-colors shrink-0 cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Gerir Participantes</span>
                    </button>
                  )}
                </div>

                {eligibleCommissionList.length === 0 ? (
                  <p className="text-xs text-amber-900">
                    Nenhum membro ativo vinculado aos cargos automáticos ou selecionado para esta reunião ainda.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {eligibleCommissionList.map((m) => {
                      const autoRole = getAutomaticCommissionRoleForMember(m, state.users);
                      return (
                        <span
                          key={m.id}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                            autoRole
                              ? 'bg-white border-amber-300 text-slate-900'
                              : 'bg-blue-50 border-blue-200 text-blue-950'
                          }`}
                        >
                          <span>{m.fullName}</span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                              autoRole
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-blue-100 text-blue-900'
                            }`}
                          >
                            {autoRole ? `Auto · ${ROLE_LABELS[autoRole]?.label || autoRole}` : 'Selecionado'}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Bloco de Tarefas Operacionais */}
          <div className="space-y-3 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <CheckSquare className="w-4 h-4 text-blue-900" />
                <span>Tarefas Operacionais ({currentActivity.tasks.length})</span>
              </h3>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center bg-slate-100 rounded-lg p-0.5 text-[11px] font-semibold">
                  {(
                    [
                      { id: 'todas', label: 'Todas' },
                      { id: 'pendentes', label: 'Pendentes' },
                      { id: 'concluidas', label: 'Concluídas' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTaskStatusFilter(opt.id)}
                      className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                        taskStatusFilter === opt.id
                          ? 'bg-white text-blue-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {can('activities', 'EDIT') && (
                  <button
                    onClick={openCreateTaskModal}
                    className="text-xs text-blue-900 hover:underline font-semibold cursor-pointer"
                  >
                    + Adicionar Tarefa
                  </button>
                )}
              </div>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
              {visibleTasks.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  {currentActivity.tasks.length === 0
                    ? 'Nenhuma tarefa atribuída.'
                    : 'Nenhuma tarefa neste filtro.'}
                </div>
              ) : (
                visibleTasks.map((task) => {
                  const isOverdue = task.status !== 'concluido' && Boolean(task.dueDate) && task.dueDate < todayISO;
                  const pStyle = priorityStyleMap[task.priority] || priorityStyleMap.media;
                  return (
                    <div key={task.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50 text-xs">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p
                            className={`font-semibold ${
                              task.status === 'concluido' ? 'line-through text-slate-400' : 'text-slate-900'
                            }`}
                          >
                            {task.title}
                          </p>
                          <span className={`px-1.5 py-0.5 text-[9px] font-bold uppercase rounded border ${pStyle.cls}`}>
                            {pStyle.label}
                          </span>
                          {isOverdue && (
                            <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-rose-100 text-rose-800 border border-rose-200">
                              Em Atraso
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Responsável: <strong>{task.assigneeName}</strong> · Prazo: {formatDateAO(task.dueDate)}
                        </p>
                      </div>

                      {can('activities', 'EDIT') && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() =>
                              updateTaskStatus(
                                currentActivity.id,
                                task.id,
                                task.status === 'concluido' ? 'em_progresso' : 'concluido'
                              )
                            }
                            className={`px-2.5 py-1 text-[10px] font-bold uppercase rounded cursor-pointer ${
                              task.status === 'concluido'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {task.status === 'concluido' ? 'Concluída' : 'Marcar Feita'}
                          </button>
                          <button
                            onClick={() => openEditTaskModal(task)}
                            className="p-1.5 text-slate-400 hover:text-blue-900 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                            title="Editar tarefa"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setTaskToDelete(task)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                            title="Eliminar tarefa"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Bloco de Presenças sem Duplicados */}
          {(() => {
            const isCommissionAct = normalizeActivityType(currentActivity.type) === 'reuniao_comissao';
            const quickAttendanceMembers = getEligibleCommissionMembers(
              currentActivity,
              state.members,
              state.users
            );
            return (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-blue-900" />
                    <span>
                      Chamada Rápida de Presenças ({quickAttendanceMembers.length}
                      {isCommissionAct ? ' selecionados da Comissão' : ''})
                    </span>
                  </h3>
                  {canViewAttendanceTab && (
                    <button
                      onClick={() => {
                        setMainTab('presencas');
                        setAttendanceSelectedActivityId(currentActivity.id);
                        setAttendanceSubTab('chamada');
                      }}
                      className="text-xs font-bold text-blue-900 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>Abrir Sub-módulo Completo de Chamada</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {quickAttendanceMembers.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500">
                      {isCommissionAct
                        ? 'Nenhum participante selecionado para esta Reunião da Comissão.'
                        : 'Nenhum membro ativo registado.'}
                    </div>
                  ) : (
                    quickAttendanceMembers.map((m) => {
                      const record = currentActivity.attendees.find((att) => att.memberId === m.id);
                      const isPresent = record?.present || false;
                      const autoRole = isCommissionAct
                        ? getAutomaticCommissionRoleForMember(m, state.users)
                        : null;

                      return (
                        <div key={m.id} className="p-2.5 flex items-center justify-between text-xs hover:bg-slate-50">
                          <div>
                            <span className="font-semibold text-slate-900">{m.fullName}</span>
                            <span className="text-slate-500 text-[10px] ml-2 font-mono">({m.manualNumber})</span>
                            {autoRole && (
                              <span className="ml-2 px-1.5 py-0.5 text-[9px] font-bold bg-amber-100 text-amber-900 rounded">
                                {ROLE_LABELS[autoRole]?.label || autoRole}
                              </span>
                            )}
                          </div>

                          {can('activities', 'EDIT') ? (
                            <button
                              onClick={() => toggleAttendance(currentActivity.id, m.id, !isPresent)}
                              className={`px-3 py-1 text-xs font-semibold rounded transition-colors cursor-pointer ${
                                isPresent ? 'bg-blue-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {isPresent ? 'Presente' : 'Ausente'}
                            </button>
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-700">
                              {isPresent ? 'Presente' : 'Ausente'}
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })()}

          {/* Bloco de Ata Estruturada (exclusivo para Reunião da Comissão) */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3 flex-wrap">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xs font-bold text-slate-900">Ata Oficial da Reunião</h3>
                {currentActivity.minute && (
                  <>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${
                        currentActivity.minute.status === 'rascunho'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {currentActivity.minute.status === 'rascunho' ? 'Rascunho' : 'Aprovada em Sessão'}
                    </span>
                    {currentActivity.minute.quorumMet !== undefined && (
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                          currentActivity.minute.quorumMet
                            ? 'bg-blue-50 text-blue-800 border border-blue-200'
                            : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {currentActivity.minute.quorumMet ? 'Quórum Verificado' : 'Sem Quórum'}
                      </span>
                    )}
                  </>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                {!canActivityHaveMinute(currentActivity.type)
                  ? 'Atas só podem ser redigidas quando o tipo de atividade for "Reunião da Comissão".'
                  : currentActivity.minute
                  ? `Ata numerada: ${currentActivity.minute.minuteNumber} · Presidente: ${currentActivity.minute.chairPerson} · Secretário(a): ${currentActivity.minute.secretary}`
                  : 'Nenhuma ata redigida para esta reunião da comissão.'}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {isSecretary && canActivityHaveMinute(currentActivity.type) && (
                <div className="flex items-center gap-2 flex-wrap">
                  {currentActivity.viceMinutePermissionRequestedAt && !currentActivity.viceMinutePermissionGranted && (
                    <span className="px-2 py-1 text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 rounded">
                      Vice-Secretário solicitou permissão
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const nextGranted = !currentActivity.viceMinutePermissionGranted;
                      const res = grantViceSecretaryMinutePermission(currentActivity.id, nextGranted);
                      if (res.success) {
                        setActivityActionFeedback({
                          type: 'success',
                          message: nextGranted
                            ? 'Permissão concedida: o Vice-Secretário pode agora redigir a ata desta reunião.'
                            : 'Permissão de redação de ata revogada ao Vice-Secretário.',
                        });
                        setTimeout(() => setActivityActionFeedback(null), 5000);
                      } else {
                        setActivityActionFeedback({ type: 'error', message: res.error || 'Erro ao atualizar permissão.' });
                        setTimeout(() => setActivityActionFeedback(null), 5000);
                      }
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded border flex items-center gap-1.5 cursor-pointer ${
                      currentActivity.viceMinutePermissionGranted
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                        : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>
                      {currentActivity.viceMinutePermissionGranted
                        ? 'Revogar Permissão de Ata (Vice-Secretário)'
                        : 'Autorizar Vice-Secretário a Redigir Ata'}
                    </span>
                  </button>
                </div>
              )}

              {currentActivity.minute && (
                <button
                  onClick={() => {
                    const existingMinuteDoc = state.documents.find(
                      (d) => d.documentNumber === currentActivity.minute!.minuteNumber
                    );
                    setPrintedDoc(
                      existingMinuteDoc || {
                        id: currentActivity.minute!.id,
                        documentNumber: currentActivity.minute!.minuteNumber,
                        documentType: 'ata',
                        title: `Ata da Reunião - ${currentActivity.title}`,
                        year: state.settings.currentYear,
                        issuedByUserId: currentUser.id,
                        issuedByName: currentUser.name,
                        issuedByRole: currentUser.role,
                        issuedAt: currentActivity.minute!.date,
                        contentData: {
                          chairPerson: currentActivity.minute!.chairPerson,
                          secretary: currentActivity.minute!.secretary,
                          local: currentActivity.minute!.location,
                          presentes: currentActivity.minute!.attendeesCount,
                          quorumMet: currentActivity.minute!.quorumMet,
                          minuteStatus: currentActivity.minute!.status,
                          agenda: currentActivity.minute!.agenda,
                          deliberacao: currentActivity.minute!.deliberations,
                          deliberations: currentActivity.minute!.deliberations,
                          observations: currentActivity.minute!.observations,
                        },
                        isCancelled: false,
                      }
                    );
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir Ata</span>
                </button>
              )}

              {canActivityHaveMinute(currentActivity.type) &&
                canDraftActivityMinute(currentUser.role, currentActivity, state.settings.permissionsMatrix) && (
                  <button
                    onClick={openMinuteModal}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded shadow-xs cursor-pointer"
                  >
                    {currentActivity.minute ? 'Editar Ata' : 'Redigir Ata'}
                  </button>
                )}

              {canActivityHaveMinute(currentActivity.type) &&
                isViceSecretary &&
                !canDraftActivityMinute(currentUser.role, currentActivity, state.settings.permissionsMatrix) && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 rounded">
                      <Lock className="w-3 h-3" />
                      <span>
                        {currentActivity.viceMinutePermissionRequestedAt
                          ? 'Permissão solicitada — A aguardar Secretária'
                          : 'Redação de ata bloqueada sem permissão da Secretária'}
                      </span>
                    </span>
                    {!currentActivity.viceMinutePermissionRequestedAt && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = requestViceSecretaryMinutePermission(currentActivity.id);
                          if (res.success) {
                            setActivityActionFeedback({
                              type: 'success',
                              message: 'Pedido de permissão para redigir ata enviado à Secretária.',
                            });
                            setTimeout(() => setActivityActionFeedback(null), 5000);
                          } else {
                            setActivityActionFeedback({ type: 'error', message: res.error || 'Erro ao solicitar permissão.' });
                            setTimeout(() => setActivityActionFeedback(null), 5000);
                          }
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded shadow-xs cursor-pointer"
                      >
                        Solicitar Permissão à Secretária
                      </button>
                    )}
                  </div>
                )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Topo do Módulo com Título & Navegação de Abas Principal */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-blue-900" />
              <h1 className="text-xl font-black text-slate-900 tracking-tight">
                Gestão de Atividades, Reuniões & Presenças
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Planeamento de eventos, calendário mensal, atas da comissão, tarefas e controlo do Portal do Membro.
            </p>
          </div>

          {can('activities', 'CREATE') && (
            <button
              onClick={openCreateActivityModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs transition-colors self-start sm:self-auto cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Agendar Nova Atividade</span>
            </button>
          )}
        </div>

        {activityActionFeedback && (
          <div
            className={`p-3 rounded-lg border text-xs font-semibold flex items-center justify-between ${
              activityActionFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <span>{activityActionFeedback.message}</span>
            <button
              type="button"
              onClick={() => setActivityActionFeedback(null)}
              className="font-bold ml-3 text-sm cursor-pointer"
            >
              ×
            </button>
          </div>
        )}

        {/* Abas Principais do Módulo */}
        <div className="flex border-b border-slate-200 gap-2 pt-2">
          <button
            onClick={() => setMainTab('atividades')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              mainTab === 'atividades'
                ? 'border-blue-900 text-blue-900 bg-blue-50/50 rounded-t-lg'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Calendário & Atividades ({state.activities.length})</span>
          </button>

          {canViewAttendanceTab && (
            <button
              onClick={() => setMainTab('presencas')}
              className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                mainTab === 'presencas'
                  ? 'border-blue-900 text-blue-900 bg-blue-50/50 rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Sub-módulo de Presenças & Frequência</span>
              <span className="ml-1 px-2 py-0.5 text-[10px] bg-blue-100 text-blue-900 rounded-full font-bold">
                {globalClubAttendanceRate}% Média
              </span>
            </button>
          )}
        </div>
      </div>

      {/* CONTEÚDO DA ABA 1: CALENDÁRIO & ATIVIDADES */}
      {mainTab === 'atividades' && (
        <div className="space-y-4">
          {/* Barra de Vistas & Filtros */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg self-start">
              <button
                type="button"
                onClick={() => setCalendarViewMode('lista')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                  calendarViewMode === 'lista'
                    ? 'bg-blue-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Lista & Detalhe</span>
              </button>
              <button
                type="button"
                onClick={() => setCalendarViewMode('mensal')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                  calendarViewMode === 'mensal'
                    ? 'bg-blue-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Calendário Mensal</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
              <div className="relative min-w-[180px] flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Pesquisar título, local, depto..."
                  value={activitySearch}
                  onChange={(e) => setActivitySearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                />
              </div>

              <select
                value={activityTypeFilter}
                onChange={(e) => setActivityTypeFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
              >
                <option value="todos">Todos os Tipos</option>
                <option value="actividade_regular">Actividade Regular</option>
                <option value="modulos_medalhas">Módulos e Medalhas (para estudo de Módulos e Medalhas)</option>
                <option value="acampamento">Acampamento</option>
                <option value="actividades_espirituais">Actividades Espirituais</option>
                <option value="actividades_sociais">Actividades Sociais</option>
                <option value="actividades_recreativa">Actividades Recreativa</option>
                <option value="programa_sabado">Programa de Sábado</option>
                <option value="reuniao_comissao">Reunião da Comissão</option>
              </select>

              <select
                value={activityStageFilter}
                onChange={(e) => setActivityStageFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
              >
                <option value="todas">Todas as Fases</option>
                <option value="preparacao">Preparação</option>
                <option value="execucao">Execução</option>
                <option value="realizado">Realizado</option>
              </select>

              {calendarViewMode === 'lista' && (
                <select
                  value={activityMonthFilter}
                  onChange={(e) => setActivityMonthFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
                >
                  <option value="todos">Todos os Meses</option>
                  {availableActivityMonths.map((ym) => {
                    const [y, m] = ym.split('-').map(Number);
                    return (
                      <option key={ym} value={ym}>
                        {getMonthNamePT(m)} {y}
                      </option>
                    );
                  })}
                </select>
              )}
            </div>
          </div>

          {/* VISTA MENSAL */}
          {calendarViewMode === 'mensal' && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-900">
                    {getMonthNamePT(calendarCursorDate.getUTCMonth() + 1)} de {calendarCursorDate.getUTCFullYear()}
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setCalendarCursorDate(
                          new Date(Date.UTC(calendarCursorDate.getUTCFullYear(), calendarCursorDate.getUTCMonth() - 1, 1, 12, 0, 0))
                        )
                      }
                      className="p-1.5 text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                      title="Mês anterior"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const p = getAngolaDateParts(new Date());
                        setCalendarCursorDate(p ? new Date(Date.UTC(p.year, p.month - 1, 1, 12, 0, 0)) : new Date());
                      }}
                      className="px-3 py-1 text-xs font-bold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                    >
                      Hoje
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCalendarCursorDate(
                          new Date(Date.UTC(calendarCursorDate.getUTCFullYear(), calendarCursorDate.getUTCMonth() + 1, 1, 12, 0, 0))
                        )
                      }
                      className="p-1.5 text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                      title="Próximo mês"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 bg-slate-100 border-b border-slate-200 text-center text-[11px] font-bold text-slate-600 uppercase">
                  {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((wd) => (
                    <div key={wd} className="py-2">
                      {wd}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
                  {calendarMonthDays.map((cell) => {
                    const dayActs = filteredActivities.filter((a) => doesActivityOccurOnDate(a, cell.iso));
                    return (
                      <div
                        key={cell.iso}
                        className={`min-h-[96px] p-1.5 space-y-1 ${
                          cell.isCurrentMonth ? 'bg-white' : 'bg-slate-50/70'
                        } ${cell.isToday ? 'ring-2 ring-inset ring-blue-600' : ''}`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${
                              cell.isToday
                                ? 'bg-blue-900 text-white'
                                : cell.isCurrentMonth
                                ? 'text-slate-800'
                                : 'text-slate-400'
                            }`}
                          >
                            {cell.dayNumber}
                          </span>
                          {dayActs.length > 0 && (
                            <span className="text-[9px] font-bold text-slate-400">{dayActs.length}</span>
                          )}
                        </div>

                        <div className="space-y-1">
                          {dayActs.slice(0, 3).map((act) => {
                            const pillCls = (ACTIVITY_TYPE_COLORS[act.type] || ACTIVITY_TYPE_COLORS.actividade_regular).pill;
                            const isSelected = currentActivity?.id === act.id;
                            return (
                              <button
                                key={act.id}
                                type="button"
                                onClick={() => setSelectedActivity(act)}
                                className={`w-full text-left px-1.5 py-1 rounded border text-[10px] font-bold truncate cursor-pointer flex items-center justify-between gap-1 ${pillCls} ${
                                  isSelected ? 'ring-2 ring-blue-900' : ''
                                }`}
                                title={act.title}
                              >
                                <span className="truncate">{act.title}</span>
                                {act.visibleInMemberPortal && <Eye className="w-2.5 h-2.5 shrink-0" />}
                              </button>
                            );
                          })}
                          {dayActs.length > 3 && (
                            <span className="block text-[9px] font-semibold text-slate-500 pl-1">
                              +{dayActs.length - 3} mais
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {renderSelectedActivityPanel()}
            </div>
          )}

          {/* VISTA LISTA & DETALHE */}
          {calendarViewMode === 'lista' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Coluna da Esquerda: Lista de Atividades Filtradas */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden h-fit">
                <div className="px-5 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Atividades ({filteredActivities.length})
                  </h3>
                </div>

                <div className="divide-y divide-slate-100 max-h-[650px] overflow-y-auto">
                  {filteredActivities.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      Nenhuma atividade corresponde aos filtros selecionados.
                    </div>
                  ) : (
                    filteredActivities.map((act) => {
                      const typeStyle = ACTIVITY_TYPE_COLORS[act.type] || ACTIVITY_TYPE_COLORS.actividade_regular;
                      return (
                        <button
                          key={act.id}
                          onClick={() => setSelectedActivity(act)}
                          className={`w-full text-left p-4 transition-colors flex items-start justify-between cursor-pointer border-l-4 ${
                            currentActivity?.id === act.id
                              ? 'bg-blue-50/70 border-l-blue-900'
                              : `${typeStyle.border} hover:bg-slate-50`
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h4 className="text-xs font-bold text-slate-900 truncate">{act.title}</h4>
                              {act.visibleInMemberPortal && (
                                <span title="Visível no Portal do Membro" className="inline-flex shrink-0">
                                  <Eye className="w-3 h-3 text-emerald-700" />
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap">
                              <span>{formatDateAO(act.startDate)}</span>
                              <span>·</span>
                              <span>{getActivityStageLabel(act.stage)}</span>
                              {canViewActivityFinancials && act.costEstimatedInCents > 0 && (
                                <span className="font-mono text-slate-600 font-medium">
                                  · Est: {formatKz(act.costEstimatedInCents)}
                                </span>
                              )}
                              {canViewActivityFinancials && act.costApprovedInCents > 0 && (
                                <span className="px-1.5 py-0.5 bg-blue-100 text-blue-900 rounded font-semibold text-[10px]">
                                  Aprovado: {formatKz(act.costApprovedInCents)}
                                </span>
                              )}
                              {canViewActivityFinancials && act.costPaidInCents > 0 && (
                                <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-900 rounded font-semibold text-[10px]">
                                  Pago: {formatKz(act.costPaidInCents)}
                                </span>
                              )}
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 mt-1 shrink-0" />
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Coluna da Direita: Painel Completo da Atividade Selecionada */}
              <div className="lg:col-span-2">{renderSelectedActivityPanel()}</div>
            </div>
          )}
        </div>
      )}

      {/* CONTEÚDO DA ABA 2: SUB-MÓDULO DE PRESENÇAS & FREQUÊNCIA */}
      {mainTab === 'presencas' && canViewAttendanceTab && (
        <div className="space-y-6">
          {/* Sub-Navegação de Presenças */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <div className="flex gap-2">
              <button
                onClick={() => setAttendanceSubTab('chamada')}
                className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors flex items-center gap-2 cursor-pointer ${
                  attendanceSubTab === 'chamada'
                    ? 'bg-blue-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <UserCheck className="w-4 h-4" />
                <span>Registo de Chamada por Evento</span>
              </button>

              <button
                onClick={() => setAttendanceSubTab('historico')}
                className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors flex items-center gap-2 cursor-pointer ${
                  attendanceSubTab === 'historico'
                    ? 'bg-blue-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                <span>Histórico & Estatísticas Globais de Participação</span>
              </button>
            </div>

            {attendanceSubTab === 'chamada' && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-medium">Selecionar Atividade:</span>
                <select
                  value={attendanceActivity?.id || attendanceSelectedActivityId}
                  onChange={(e) => setAttendanceSelectedActivityId(e.target.value)}
                  className="px-3 py-1.5 text-xs font-bold border border-slate-300 rounded-lg bg-white text-slate-900 max-w-xs truncate focus:ring-2 focus:ring-blue-900"
                >
                  {state.activities.map((act) => (
                    <option key={act.id} value={act.id}>
                      {act.title} ({formatDateAO(act.startDate)})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* VISTA 1: REGISTO DE CHAMADA POR ATIVIDADE */}
          {attendanceSubTab === 'chamada' && attendanceActivity && (
            <div className="space-y-6">
              {/* Header da Atividade Selecionada & Barra de Progresso */}
              <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-blue-900 tracking-wider">
                      {attendanceActivity.department} · {getActivityTypeLabel(attendanceActivity.type)}
                    </span>
                    <h2 className="text-lg font-black text-slate-900 mt-0.5">
                      {attendanceActivity.title}
                    </h2>
                    <div className="text-xs text-slate-500 mt-1 flex items-center gap-3">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {formatDateAO(attendanceActivity.startDate)}
                      </span>
                      <span>·</span>
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {attendanceActivity.location}
                      </span>
                    </div>
                  </div>

                  {/* Cartões de Indicadores da Chamada */}
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                      <span className="text-[10px] font-bold uppercase text-slate-500 block">Elegíveis</span>
                      <span className="text-lg font-black text-slate-900">{attendanceTotalCount}</span>
                    </div>
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                      <span className="text-[10px] font-bold uppercase text-emerald-800 block">Presentes</span>
                      <span className="text-lg font-black text-emerald-800">{attendancePresentCount}</span>
                    </div>
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl">
                      <span className="text-[10px] font-bold uppercase text-rose-800 block">Ausentes</span>
                      <span className="text-lg font-black text-rose-800">{attendanceAbsentCount}</span>
                    </div>
                  </div>
                </div>

                {/* Barra de Progresso da Assiduidade do Evento */}
                <div>
                  <div className="flex justify-between items-center text-xs mb-1.5 font-bold">
                    <span className="text-slate-700">Taxa de Presença do Evento</span>
                    <span className="text-blue-900 font-mono text-sm">{attendanceRate}%</span>
                  </div>
                  <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden border border-slate-200">
                    <div
                      className={`h-full transition-all duration-500 ${
                        attendanceRate >= 80 ? 'bg-emerald-600' : attendanceRate >= 50 ? 'bg-amber-500' : 'bg-rose-600'
                      }`}
                      style={{ width: `${attendanceRate}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Barra de Filtros, Pesquisa e Ações em Lote */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3 flex-1">
                  {/* Pesquisa por Nome ou Número */}
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Pesquisar por nome ou nº de membro..."
                      value={attendanceSearchTerm}
                      onChange={(e) => setAttendanceSearchTerm(e.target.value)}
                      className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-900"
                    />
                  </div>

                  {/* Filtro de Equipa */}
                  <div className="flex items-center gap-1.5">
                    <Filter className="w-3.5 h-3.5 text-slate-400" />
                    <select
                      value={attendanceUnitFilter}
                      onChange={(e) => setAttendanceUnitFilter(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
                    >
                      <option value="todas">Todas as Equipas</option>
                      {availableUnits.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Filtro de Estado */}
                  <select
                    value={attendanceStatusFilter}
                    onChange={(e) => setAttendanceStatusFilter(e.target.value as any)}
                    className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
                  >
                    <option value="todos">Todos os Estados</option>
                    <option value="presentes">Apenas Presentes</option>
                    <option value="ausentes">Apenas Ausentes</option>
                    <option value="em_licenca">Apenas Em Licença</option>
                  </select>
                </div>

                {/* Botões de Ações em Lote */}
                {can('activities', 'EDIT') && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0 border-t md:border-t-0 pt-3 md:pt-0 border-slate-100">
                    {membersOnLeaveInAttendance.length > 0 && (
                      <button
                        onClick={handleJustifyMembersOnLeave}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg shadow-xs transition-colors cursor-pointer"
                        title="Justificar automaticamente as faltas dos membros com Licença Temporária ativa nesta data"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
                        <span>Justificar Em Licença ({membersOnLeaveInAttendance.length})</span>
                      </button>
                    )}

                    <button
                      onClick={() => handleBatchAttendance(true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs transition-colors cursor-pointer"
                      title="Marcar presenças para todos os membros visíveis no filtro atual"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Marcar Todos Presentes</span>
                    </button>

                    <button
                      onClick={() => handleBatchAttendance(false)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg shadow-xs transition-colors cursor-pointer"
                      title="Marcar faltas para todos os membros visíveis no filtro atual"
                    >
                      <UserX className="w-3.5 h-3.5 text-slate-500" />
                      <span>Marcar Todos Ausentes</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Aviso de Restrição para Reunião da Comissão */}
              {normalizeActivityType(attendanceActivity.type) === 'reuniao_comissao' && (
                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 flex items-start gap-2.5">
                  <Star className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Reunião da Comissão · Chamada Restrita:</strong> Apenas os cargos automáticos da comissão (Diretor, Diretor-associado, Secretário, Diretor de Música, Capelão, Tesoureiro e Instrutor) e os participantes selecionados pela Secretária ou Diretor aparecem elegíveis para participação.
                  </div>
                </div>
              )}

              {/* Grelha / Lista de Membros para Chamada */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden divide-y divide-slate-100">
                <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 flex justify-between items-center">
                  <span>
                    {normalizeActivityType(attendanceActivity.type) === 'reuniao_comissao'
                      ? `Participantes Selecionados (${filteredAttendanceMembers.length})`
                      : `Membros Ativos (${filteredAttendanceMembers.length})`}
                  </span>
                  <span className="text-[11px] text-slate-500 font-normal">
                    Clique para alternar o estatuto de presença em tempo real
                  </span>
                </div>

                {filteredAttendanceMembers.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    {normalizeActivityType(attendanceActivity.type) === 'reuniao_comissao'
                      ? 'Nenhum participante selecionado para esta Reunião da Comissão corresponde aos filtros.'
                      : 'Nenhum membro encontrado com os filtros selecionados.'}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {filteredAttendanceMembers.map((m) => {
                      const record = attendanceActivity.attendees?.find((att) => att.memberId === m.id);
                      const isPresent = record?.present || false;
                      const isJustified = !isPresent && Boolean(record?.justified);
                      const activeLeave = getActiveLeaveForMember(
                        state.temporaryLeaves,
                        m,
                        attendanceReferenceDate
                      );

                      return (
                        <div
                          key={m.id}
                          className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                            isPresent
                              ? 'bg-emerald-50/30'
                              : isJustified
                              ? 'bg-amber-50/40'
                              : activeLeave
                              ? 'bg-amber-50/20'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shadow-xs ${
                                isPresent
                                  ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                  : isJustified || activeLeave
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {m.fullName.split(' ').map((n) => n[0]).slice(0, 2).join('')}
                            </div>

                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="text-xs font-bold text-slate-900">{m.fullName}</h4>
                                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 bg-slate-100 text-slate-600 rounded">
                                  {m.manualNumber}
                                </span>
                                {activeLeave && (
                                  <span className="text-[10px] font-semibold text-amber-800">
                                    Em Licença até {formatDateAO(activeLeave.endDate)}
                                  </span>
                                )}
                              </div>

                              <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                                <span className="capitalize text-blue-900 font-semibold">{m.category}</span>
                                <span>·</span>
                                <span>Equipa: {getMemberTeamLabel(m, state.users)}</span>
                                {isJustified && record?.notes && (
                                  <>
                                    <span>·</span>
                                    <span className="text-amber-700 font-medium">{record.notes}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              onClick={() => setSelectedMemberForHistory(m.id)}
                              className="px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-blue-900 hover:bg-blue-50 rounded transition-colors flex items-center gap-1 cursor-pointer"
                              title="Ver histórico acumulado deste membro"
                            >
                              <History className="w-3.5 h-3.5" />
                              <span>Histórico</span>
                            </button>

                            {can('activities', 'EDIT') && activeLeave && !isPresent && !isJustified && (
                              <button
                                onClick={() =>
                                  toggleAttendance(
                                    attendanceActivity.id,
                                    m.id,
                                    false,
                                    `Justificada por Licença Temporária (${activeLeave.id}) até ${formatDateAO(activeLeave.endDate)}`,
                                    true
                                  )
                                }
                                className="px-3 py-1.5 text-[11px] font-bold rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 transition-colors cursor-pointer"
                                title="Justificar ausência devido à Licença Temporária ativa"
                              >
                                Justificar
                              </button>
                            )}

                            {can('activities', 'EDIT') ? (
                              <button
                                onClick={() => toggleAttendance(attendanceActivity.id, m.id, !isPresent)}
                                className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer shadow-xs ${
                                  isPresent
                                    ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                                    : isJustified
                                    ? 'bg-amber-600 hover:bg-amber-700 text-white'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                                }`}
                              >
                                {isPresent ? (
                                  <>
                                    <CheckCircle2 className="w-4 h-4 text-white" />
                                    <span>[ ✓ Presente ]</span>
                                  </>
                                ) : isJustified ? (
                                  <>
                                    <ShieldCheck className="w-4 h-4 text-white" />
                                    <span>[ Justificada ]</span>
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="w-4 h-4 text-slate-400" />
                                    <span>[ ✗ Ausente ]</span>
                                  </>
                                )}
                              </button>
                            ) : (
                              <span
                                className={`px-3 py-1 rounded text-xs font-bold ${
                                  isPresent
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : isJustified
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {isPresent ? 'Presente' : isJustified ? 'Justificada' : 'Ausente'}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VISTA 2: HISTÓRICO & ESTATÍSTICAS GLOBAIS DE PARTICIPAÇÃO */}
          {attendanceSubTab === 'historico' && (
            <div className="space-y-6">
              {/* Indicadores Globais */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Média Geral do Clube</span>
                    <h3 className="text-2xl font-black text-blue-900 mt-1">{globalClubAttendanceRate}%</h3>
                    <span className="text-[10px] text-slate-400 mt-0.5 block">Em todos os eventos realizados</span>
                  </div>
                  <div className="w-12 h-12 bg-blue-50 text-blue-900 rounded-xl flex items-center justify-center">
                    <TrendingUp className="w-6 h-6" />
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total de Eventos</span>
                    <h3 className="text-2xl font-black text-slate-900 mt-1">{state.activities.length}</h3>
                    <span className="text-[10px] text-slate-400 mt-0.5 block">Registados no calendário</span>
                  </div>
                  <div className="w-12 h-12 bg-slate-50 text-slate-700 rounded-xl flex items-center justify-center">
                    <Calendar className="w-6 h-6" />
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Equipa Líder</span>
                    <h3 className="text-lg font-black text-emerald-800 mt-1 truncate max-w-[140px]">
                      {unitStats[0]?.unitName || 'N/A'}
                    </h3>
                    <span className="text-[10px] text-emerald-600 font-bold mt-0.5 block">
                      {unitStats[0] ? `${unitStats[0].rate}% Assiduidade` : ''}
                    </span>
                  </div>
                  <div className="w-12 h-12 bg-emerald-50 text-emerald-800 rounded-xl flex items-center justify-center">
                    <Award className="w-6 h-6" />
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Alertas de Assiduidade</span>
                    <h3 className="text-2xl font-black text-rose-800 mt-1">
                      {memberAttendanceStats.filter((m) => m.rate < 50).length}
                    </h3>
                    <span className="text-[10px] text-rose-600 font-medium mt-0.5 block">Membros abaixo de 50%</span>
                  </div>
                  <div className="w-12 h-12 bg-rose-50 text-rose-800 rounded-xl flex items-center justify-center">
                    <AlertCircle className="w-6 h-6" />
                  </div>
                </div>
              </div>

              {/* Ranking por Equipas */}
              <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                  <Award className="w-4 h-4 text-blue-900" />
                  <span>Ranking de Assiduidade por Equipas</span>
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {unitStats.map((u, idx) => (
                    <div
                      key={u.unitName}
                      className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2 relative overflow-hidden"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded-full bg-blue-900 text-white flex items-center justify-center text-[10px]">
                            #{idx + 1}
                          </span>
                          {u.unitName}
                        </span>
                        <span className="text-sm font-black text-blue-900 font-mono">{u.rate}%</span>
                      </div>

                      <p className="text-[11px] text-slate-500">{u.memberCount} Membro(s) Ativo(s)</p>

                      <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-blue-900 h-full rounded-full transition-all duration-500"
                          style={{ width: `${u.rate}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Tabela Geral de Participação dos Membros */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-3 p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <Users className="w-4 h-4 text-blue-900" />
                    <span>Relatório de Frequência Individual dos Membros</span>
                  </h3>

                  <div className="relative min-w-[240px]">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Filtrar por nome ou número..."
                      value={attendanceSearchTerm}
                      onChange={(e) => setAttendanceSearchTerm(e.target.value)}
                      className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                        <th className="p-3">Membro</th>
                        <th className="p-3">Equipa</th>
                        <th className="p-3">Categoria</th>
                        <th className="p-3 text-center">Presenças / Eventos</th>
                        <th className="p-3 text-center">Taxa (%)</th>
                        <th className="p-3 text-center">Estatuto</th>
                        <th className="p-3 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {memberAttendanceStats
                        .filter(
                          (item) =>
                            !attendanceSearchTerm ||
                            item.member.fullName.toLowerCase().includes(attendanceSearchTerm.toLowerCase()) ||
                            item.member.manualNumber.toLowerCase().includes(attendanceSearchTerm.toLowerCase())
                        )
                        .map((item) => (
                          <tr key={item.member.id} className="hover:bg-slate-50">
                            <td className="p-3 font-semibold text-slate-900">
                              {item.member.fullName}
                              <span className="text-[10px] text-slate-500 font-mono block">
                                {item.member.manualNumber}
                              </span>
                            </td>
                            <td className="p-3 text-slate-600">{getMemberTeamLabel(item.member, state.users)}</td>
                            <td className="p-3 capitalize text-blue-900 font-medium">{item.member.category}</td>
                            <td className="p-3 text-center font-mono font-semibold text-slate-800">
                              {item.attendedEvents} / {item.totalEvents}
                            </td>
                            <td className="p-3 text-center font-mono font-black text-blue-900 text-sm">
                              {item.rate}%
                            </td>
                            <td className="p-3 text-center">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${item.badgeClass}`}
                              >
                                {item.badgeLabel}
                              </span>
                            </td>
                            <td className="p-3 text-right">
                              <button
                                onClick={() => setSelectedMemberForHistory(item.member.id)}
                                className="px-3 py-1 text-xs font-bold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
                              >
                                Ver Histórico
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL DE HISTÓRICO INDIVIDUAL DE PRESENÇAS DE UM MEMBRO */}
      {selectedMemberHistoryData && (
        <Modal
          isOpen={Boolean(selectedMemberForHistory)}
          onClose={() => setSelectedMemberForHistory(null)}
          title={`Histórico de Presenças: ${selectedMemberHistoryData.fullName}`}
          description={`Estatuto oficial de assiduidade em todas as reuniões e eventos agendados.`}
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            {(() => {
              const memberEligibleActivities = state.activities.filter(
                (act) =>
                  normalizeActivityType(act.type) !== 'reuniao_comissao' ||
                  isMemberSelectedForCommission(selectedMemberHistoryData, null, act, state.users)
              );
              const totalEvents = memberEligibleActivities.length;
              const attendedEvents = memberEligibleActivities.filter((act) =>
                act.attendees?.some((att) => att.memberId === selectedMemberHistoryData.id && att.present)
              ).length;
              const missedEvents = totalEvents - attendedEvents;
              const rate = totalEvents > 0 ? Math.round((attendedEvents / totalEvents) * 100) : 0;

              return (
                <div className="space-y-4">
                  {/* Resumo no Modal */}
                  <div className="grid grid-cols-3 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl text-center">
                    <div>
                      <span className="text-[10px] text-slate-500 font-bold block uppercase">Total Atividades</span>
                      <span className="text-base font-black text-slate-900">{totalEvents}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-emerald-800 font-bold block uppercase">Presenças (✓)</span>
                      <span className="text-base font-black text-emerald-800">{attendedEvents}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-rose-800 font-bold block uppercase">Faltas (✗)</span>
                      <span className="text-base font-black text-rose-800">{missedEvents}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg border border-blue-200">
                    <span className="font-bold text-blue-900">Taxa Geral de Assiduidade:</span>
                    <span className="text-lg font-black text-blue-900 font-mono">{rate}%</span>
                  </div>

                  {/* Lista detalhada de atividades */}
                  <div className="space-y-2">
                    <h4 className="font-bold text-slate-800 uppercase text-[11px] tracking-wider">
                      Detalhamento por Atividade
                    </h4>

                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden max-h-60 overflow-y-auto">
                      {memberEligibleActivities.map((act) => {
                        const attRecord = act.attendees?.find((att) => att.memberId === selectedMemberHistoryData.id);
                        const isPresent = attRecord?.present || false;

                        return (
                          <div key={act.id} className="p-3 flex items-center justify-between hover:bg-slate-50">
                            <div>
                              <p className="font-bold text-slate-900">{act.title}</p>
                              <p className="text-[10px] text-slate-500 mt-0.5">
                                {formatDateAO(act.startDate)} · {act.location}
                              </p>
                            </div>

                            <span
                              className={`px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 ${
                                isPresent
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {isPresent ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Presente</span>
                                </>
                              ) : (
                                <>
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>Ausente</span>
                                </>
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedMemberForHistory(null)}
                className="px-4 py-2 font-bold text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 1: Nova Atividade / Editar Atividade */}
      <Modal
        isOpen={isNewActivityOpen}
        onClose={() => {
          setIsNewActivityOpen(false);
          setEditingActivityId(null);
        }}
        title={editingActivityId ? 'Editar Atividade / Reunião' : 'Agendar Nova Atividade / Reunião'}
        description={
          editingActivityId
            ? 'Atualize os detalhes, horários, departamento e definições do evento.'
            : 'Defina os parâmetros do evento para o calendário oficial do clube.'
        }
        maxWidth="lg"
      >
        <form onSubmit={handleSaveActivity} className="space-y-4 text-xs">
          {activityError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs flex items-center justify-between">
              <span>{activityError}</span>
              <button
                type="button"
                onClick={() => setActivityError(null)}
                className="text-rose-500 hover:text-rose-800 font-bold ml-2 text-sm"
              >
                ×
              </button>
            </div>
          )}

          {isViceSecretary && (
            <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg text-xs flex items-start gap-2">
              <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                Como <strong>Vice-Secretário</strong>, não pode agendar <strong>Reuniões da Comissão</strong>. As atividades criadas ou editadas serão encaminhadas para <strong>autorização obrigatória do Secretário</strong> antes de ficarem ativas.
              </span>
            </div>
          )}

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Título da Atividade</label>
            <input
              type="text"
              placeholder="Ex: Instrução de Pioneiria no Parque da Cidade"
              value={activityForm.title}
              onChange={(e) => setActivityForm({ ...activityForm, title: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
              required
            />
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Tipo de Evento</label>
            <select
              value={activityForm.type}
              onChange={(e) =>
                setActivityForm({ ...activityForm, type: e.target.value as ClubActivity['type'] })
              }
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 bg-white"
            >
              <option value="actividade_regular">Actividade Regular</option>
              <option value="modulos_medalhas">Módulos e Medalhas (para estudo de Módulos e Medalhas)</option>
              <option value="acampamento">Acampamento</option>
              <option value="actividades_espirituais">Actividades Espirituais</option>
              <option value="actividades_sociais">Actividades Sociais</option>
              <option value="actividades_recreativa">Actividades Recreativa</option>
              <option value="programa_sabado">Programa de Sábado</option>
              {canScheduleMeetings && (
                <option value="reuniao_comissao">Reunião da Comissão</option>
              )}
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Data de Início</label>
              <input
                type="date"
                value={activityForm.startDate}
                onChange={(e) => setActivityForm({ ...activityForm, startDate: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Data de Término (Opc.)</label>
              <input
                type="date"
                min={activityForm.startDate}
                value={activityForm.endDate}
                onChange={(e) => setActivityForm({ ...activityForm, endDate: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Hora de Início</label>
              <input
                type="time"
                value={activityForm.startTime}
                onChange={(e) => setActivityForm({ ...activityForm, startTime: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Hora de Término</label>
              <input
                type="time"
                value={activityForm.endTime}
                onChange={(e) => setActivityForm({ ...activityForm, endTime: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Local da atividade</label>
            <input
              type="text"
              placeholder="Escreva o local do evento..."
              value={activityForm.location}
              onChange={(e) => setActivityForm({ ...activityForm, location: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
              required
            />
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Descrição / Notas Públicas do Evento (Opcional)</label>
            <textarea
              rows={2}
              placeholder="Objetivos, material necessário para os membros, uniforme recomendado..."
              value={activityForm.description}
              onChange={(e) => setActivityForm({ ...activityForm, description: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
            />
          </div>

          {/* Visibilidade no Portal do Membro & Participantes da Comissão */}
          {normalizeActivityType(activityForm.type) === 'reuniao_comissao' ? (
            <div className="space-y-3">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-amber-950">
                  <Star className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Publicação Automática em Destaque no Portal do Membro</span>
                </div>
                <p className="text-[11px] text-amber-900 leading-relaxed">
                  Reuniões da Comissão aparecem automaticamente em <strong>Destaque</strong> no Portal do Membro exclusivamente para os participantes selecionados.
                </p>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-slate-900 font-bold block">
                      Participantes da Reunião da Comissão
                    </span>
                    <span className="text-[11px] text-slate-600 block">
                      Diretor, Diretor-associado, Secretário, Diretor de Música, Capelão, Tesoureiro e Instrutor são selecionados automaticamente.
                    </span>
                  </div>
                </div>

                {canSelectCommissionParticipants ? (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Pesquisar membro para adicionar à comissão..."
                        value={commissionSearch}
                        onChange={(e) => setCommissionSearch(e.target.value)}
                        className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white">
                      {activeMembers
                        .filter((m) => {
                          const q = commissionSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            m.fullName.toLowerCase().includes(q) ||
                            m.manualNumber.toLowerCase().includes(q)
                          );
                        })
                        .sort((a, b) => {
                          const aAuto = getAutomaticCommissionRoleForMember(a, state.users) !== null ? 0 : 1;
                          const bAuto = getAutomaticCommissionRoleForMember(b, state.users) !== null ? 0 : 1;
                          if (aAuto !== bAuto) return aAuto - bAuto;
                          return a.fullName.localeCompare(b.fullName);
                        })
                        .map((m) => {
                          const autoRole = getAutomaticCommissionRoleForMember(m, state.users);
                          const isChecked =
                            autoRole !== null || activityForm.commissionParticipantIds.includes(m.id);
                          return (
                            <label
                              key={m.id}
                              className={`px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                                autoRole ? 'bg-amber-50/40 cursor-not-allowed' : 'hover:bg-slate-50 cursor-pointer'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  disabled={autoRole !== null}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setActivityForm((prev) => ({
                                      ...prev,
                                      commissionParticipantIds: checked
                                        ? Array.from(new Set([...prev.commissionParticipantIds, m.id]))
                                        : prev.commissionParticipantIds.filter((pid) => pid !== m.id),
                                    }));
                                  }}
                                  className="rounded text-blue-900"
                                />
                                <span className="font-semibold text-slate-900 truncate">{m.fullName}</span>
                                <span className="text-[10px] font-mono text-slate-500">({m.manualNumber})</span>
                              </div>
                              {autoRole && (
                                <span className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-900 rounded shrink-0">
                                  Automático · {ROLE_LABELS[autoRole]?.label || autoRole}
                                </span>
                              )}
                            </label>
                          );
                        })}
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded p-2">
                    Apenas a Secretária ou o Diretor podem selecionar participantes adicionais além dos cargos automáticos.
                  </p>
                )}
              </div>
            </div>
          ) : (
            canManagePortalVisibility && (
              <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-lg">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activityForm.visibleInMemberPortal}
                    onChange={(e) =>
                      setActivityForm({ ...activityForm, visibleInMemberPortal: e.target.checked })
                    }
                    className="rounded text-blue-900 mt-0.5"
                  />
                  <div>
                    <span className="text-slate-900 font-bold block">
                      Permitir visualização desta atividade no Portal do Membro
                    </span>
                    <span className="text-[11px] text-slate-600 block">
                      Os membros poderão consultar data, local e exportar para o seu calendário (orçamentos e atas internas nunca são exibidos).
                    </span>
                  </div>
                </label>
              </div>
            )
          )}

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="hasCostCheckbox"
                checked={activityForm.hasCost}
                onChange={(e) => setActivityForm({ ...activityForm, hasCost: e.target.checked })}
                className="rounded text-blue-900"
              />
              <label htmlFor="hasCostCheckbox" className="text-slate-800 font-semibold cursor-pointer">
                Requer orçamento / custo operacional da Tesouraria?
              </label>
            </div>
            <p className="text-[11px] text-slate-500">
              O montante será tramitado para a Tesouraria como pedido de despesa operacional (não cobra aos membros).
            </p>

            {activityForm.hasCost && (
              <div className="pt-2">
                <label className="block text-slate-700 font-semibold mb-1">
                  Custo Estimado a Solicitar à Tesouraria (Kz)
                </label>
                <input
                  type="number"
                  placeholder="Ex: 15000"
                  value={activityForm.costEstimatedStr}
                  onChange={(e) => setActivityForm({ ...activityForm, costEstimatedStr: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 bg-white"
                  required={activityForm.hasCost}
                />
              </div>
            )}
          </div>

          <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="hasMemberContributionCheckbox"
                checked={activityForm.hasMemberContribution}
                onChange={(e) =>
                  setActivityForm({
                    ...activityForm,
                    hasMemberContribution: e.target.checked,
                    contributionTitle:
                      activityForm.contributionTitle ||
                      (activityForm.title ? `Contribuição: ${activityForm.title}` : ''),
                  })
                }
                className="rounded text-blue-900"
              />
              <label htmlFor="hasMemberContributionCheckbox" className="text-slate-900 font-bold text-xs cursor-pointer">
                Criar rubrica de contribuição/inscrição para os membros?
              </label>
            </div>
            <p className="text-[11px] text-slate-600">
              Cria automaticamente uma rubrica oficial para que os membros possam efetuar o pagamento e anexar o comprovativo no Portal do Membro.
            </p>

            {activityForm.hasMemberContribution && (
              <div className="space-y-3 pt-2 border-t border-blue-100">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Nome da Rubrica / Contribuição</label>
                  <input
                    type="text"
                    placeholder={`Ex: Inscrição Acampamento ou Contribuição: ${activityForm.title || 'Atividade'}`}
                    value={activityForm.contributionTitle}
                    onChange={(e) => setActivityForm({ ...activityForm, contributionTitle: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 bg-white"
                    required={activityForm.hasMemberContribution}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Valor por Membro (Kz)</label>
                    <input
                      type="number"
                      placeholder="Ex: 2500"
                      value={activityForm.contributionAmountStr}
                      onChange={(e) => setActivityForm({ ...activityForm, contributionAmountStr: e.target.value })}
                      className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 bg-white"
                      required={activityForm.hasMemberContribution}
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Membros Elegíveis</label>
                    <select
                      value={activityForm.contributionTargetCategory}
                      onChange={(e) =>
                        setActivityForm({ ...activityForm, contributionTargetCategory: e.target.value as any })
                      }
                      className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 bg-white"
                    >
                      <option value="todos">Todos os Membros</option>
                      <option value="aspirante">Aspirantes</option>
                      <option value="embaixador">Embaixadores</option>
                      <option value="lider">Líderes</option>
                    </select>
                  </div>
                </div>

                {state.accounts.filter((a) => a.active).length > 0 && (
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Conta Institucional de Destino
                    </label>
                    <select
                      value={
                        activityForm.contributionAccountId ||
                        resolveDefaultInflowAccount(state.accounts, state.settings)?.id ||
                        ''
                      }
                      onChange={(e) =>
                        setActivityForm({ ...activityForm, contributionAccountId: e.target.value })
                      }
                      className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 bg-white"
                    >
                      {state.accounts
                        .filter((a) => a.active)
                        .map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.name} ({acc.type.toUpperCase()})
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setIsNewActivityOpen(false);
                setEditingActivityId(null);
              }}
              className="px-3 py-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded shadow-xs cursor-pointer"
            >
              {editingActivityId ? 'Guardar Alterações' : 'Agendar'}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL 2: Redigir / Editar Ata Estruturada */}
      <Modal
        isOpen={isMinuteModalOpen}
        onClose={() => setIsMinuteModalOpen(false)}
        title="Ata Estruturada Oficial — Reunião da Comissão"
        description="A ata recebe número sequencial automático (ex: ATA-2026-xxxx), regista estado e quórum, e permite converter deliberações em tarefas."
        maxWidth="3xl"
      >
        <form onSubmit={handleSaveMinute} className="space-y-4 text-xs">
          {/* Consulta rápida da ata anterior */}
          {(() => {
            const prev = getPreviousCommissionMinute(state.activities, currentActivity?.id);
            if (!prev) return null;
            return (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-blue-900" />
                    <span>Ata Anterior: {prev.minute.minuteNumber} ({prev.activityTitle})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPreviousMinuteRef(!showPreviousMinuteRef)}
                    className="text-[11px] font-bold text-blue-900 hover:underline cursor-pointer"
                  >
                    {showPreviousMinuteRef ? 'Ocultar Resumo' : 'Consultar Deliberações Anteriores'}
                  </button>
                </div>
                {showPreviousMinuteRef && (
                  <div className="bg-white border border-slate-200 rounded-lg p-2.5 text-[11px] text-slate-700 space-y-1">
                    <div>
                      <strong>Data:</strong> {formatDateAO(prev.minute.date)} · <strong>Ordem do Dia:</strong>{' '}
                      {prev.minute.agenda.join(' / ')}
                    </div>
                    <div className="whitespace-pre-wrap">
                      <strong>Deliberações:</strong> {prev.minute.deliberations}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Presidente da Mesa</label>
              <input
                type="text"
                value={minuteOfficers.chairPerson}
                readOnly
                className="w-full p-2 border border-slate-200 rounded bg-slate-50 text-slate-700 font-semibold cursor-not-allowed"
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Definido automaticamente: sempre o Diretor do Clube.
              </p>
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Secretário(a)</label>
              <input
                type="text"
                value={minuteOfficers.secretary}
                readOnly
                className="w-full p-2 border border-slate-200 rounded bg-slate-50 text-slate-700 font-semibold cursor-not-allowed"
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Definido automaticamente: secretário que está a redigir a ata.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Data da Sessão</label>
              <input
                type="date"
                value={minuteForm.date}
                onChange={(e) => setMinuteForm({ ...minuteForm, date: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Estado da Ata</label>
              <select
                value={minuteForm.status}
                onChange={(e) =>
                  setMinuteForm({ ...minuteForm, status: e.target.value as 'rascunho' | 'aprovada' })
                }
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 bg-white"
              >
                <option value="aprovada">Aprovada em Sessão</option>
                <option value="rascunho">Rascunho (Em Revisão)</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Presentes na Sessão</label>
              <input
                type="number"
                min={1}
                value={minuteForm.attendeesCount}
                onChange={(e) =>
                  setMinuteForm({ ...minuteForm, attendeesCount: Math.max(1, Number(e.target.value) || 1) })
                }
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const presentIds =
                    currentActivity?.attendees?.filter((a) => a.present).map((a) => a.memberId) || [];
                  setMinuteForm((prev) => ({
                    ...prev,
                    presentMemberIds: presentIds,
                    attendeesCount: presentIds.length > 0 ? presentIds.length : prev.attendeesCount,
                  }));
                }}
                className="px-2.5 py-2 text-[11px] font-bold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
                title="Importar contagem e lista de presenças da chamada da reunião"
              >
                Sincronizar com Chamada
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Local da Sessão</label>
              <input
                type="text"
                value={minuteForm.location}
                onChange={(e) => setMinuteForm({ ...minuteForm, location: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>

            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg mt-4 sm:mt-0">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={minuteForm.quorumMet}
                  onChange={(e) => setMinuteForm({ ...minuteForm, quorumMet: e.target.checked })}
                  className="rounded text-blue-900"
                />
                <span className="font-semibold text-slate-800">
                  Quórum regimental verificado para deliberações válidas
                </span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Ordem do Dia (Ponto por linha)</label>
            <textarea
              rows={3}
              value={minuteForm.agendaText}
              onChange={(e) => setMinuteForm({ ...minuteForm, agendaText: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-slate-700 font-semibold">Deliberações e Decisões Aprovadas</label>
              <button
                type="button"
                onClick={handleExtractTasksFromDeliberations}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-900 hover:underline cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>Extrair Deliberações para Tarefas</span>
              </button>
            </div>
            <textarea
              rows={4}
              placeholder="Registo fiel das decisões institucionais tomadas (uma deliberação por linha facilita a extração para tarefas)..."
              value={minuteForm.deliberations}
              onChange={(e) => setMinuteForm({ ...minuteForm, deliberations: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
              required
            />
          </div>

          {minuteTaskDrafts.length > 0 && (
            <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-blue-950">
                  Tarefas a Criar Automaticamente ao Gravar a Ata ({minuteTaskDrafts.filter((d) => d.include).length})
                </span>
                <button
                  type="button"
                  onClick={() => setMinuteTaskDrafts([])}
                  className="text-[11px] text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Limpar Lista
                </button>
              </div>
              <div className="space-y-2 max-h-44 overflow-y-auto">
                {minuteTaskDrafts.map((draft, idx) => (
                  <div
                    key={idx}
                    className="p-2 bg-white border border-blue-100 rounded-lg grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                  >
                    <label className="sm:col-span-5 flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.include}
                        onChange={(e) => {
                          const next = [...minuteTaskDrafts];
                          next[idx] = { ...next[idx], include: e.target.checked };
                          setMinuteTaskDrafts(next);
                        }}
                        className="rounded text-blue-900"
                      />
                      <input
                        type="text"
                        value={draft.title}
                        onChange={(e) => {
                          const next = [...minuteTaskDrafts];
                          next[idx] = { ...next[idx], title: e.target.value };
                          setMinuteTaskDrafts(next);
                        }}
                        className="w-full p-1 border border-slate-200 rounded text-[11px]"
                      />
                    </label>
                    <div className="sm:col-span-3">
                      <select
                        value={draft.assigneeName}
                        onChange={(e) => {
                          const next = [...minuteTaskDrafts];
                          next[idx] = { ...next[idx], assigneeName: e.target.value };
                          setMinuteTaskDrafts(next);
                        }}
                        className="w-full p-1 border border-slate-200 rounded text-[11px] bg-white"
                      >
                        {state.members
                          .filter((m) => m.status === 'ativo')
                          .map((m) => (
                            <option key={m.id} value={m.fullName}>
                              {m.fullName}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="date"
                        value={draft.dueDate}
                        onChange={(e) => {
                          const next = [...minuteTaskDrafts];
                          next[idx] = { ...next[idx], dueDate: e.target.value };
                          setMinuteTaskDrafts(next);
                        }}
                        className="w-full p-1 border border-slate-200 rounded text-[11px]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <select
                        value={draft.priority}
                        onChange={(e) => {
                          const next = [...minuteTaskDrafts];
                          next[idx] = { ...next[idx], priority: e.target.value as ActivityTask['priority'] };
                          setMinuteTaskDrafts(next);
                        }}
                        className="w-full p-1 border border-slate-200 rounded text-[11px] bg-white"
                      >
                        <option value="baixa">Baixa</option>
                        <option value="media">Média</option>
                        <option value="alta">Alta</option>
                        <option value="urgente">Urgente</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Observações Complementares (Opcional)</label>
            <textarea
              rows={2}
              placeholder="Notas finais da mesa, justificações de faltas ou anexos..."
              value={minuteForm.observations}
              onChange={(e) => setMinuteForm({ ...minuteForm, observations: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsMinuteModalOpen(false)}
              className="px-3 py-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded shadow-xs cursor-pointer"
            >
              Gravar Ata Oficial
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL 3: Adicionar / Editar Tarefa */}
      <Modal
        isOpen={isTaskModalOpen}
        onClose={() => {
          setIsTaskModalOpen(false);
          setEditingTaskId(null);
        }}
        title={editingTaskId ? 'Editar Tarefa Operacional' : 'Atribuir Tarefa Operacional'}
        description="Associe um membro responsável, prioridade e prazo para execução de atividades do evento."
        maxWidth="md"
      >
        <form onSubmit={handleSaveTask} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-700 font-semibold mb-1">Descrição da Tarefa</label>
            <input
              type="text"
              placeholder="Ex: Alugar gerador de energia e extensões"
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Responsável</label>
              <select
                value={taskForm.assigneeName}
                onChange={(e) => setTaskForm({ ...taskForm, assigneeName: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 bg-white"
              >
                {state.members
                  .filter((m) => m.status === 'ativo')
                  .map((m) => (
                    <option key={m.id} value={m.fullName}>
                      {m.fullName}
                    </option>
                  ))}
                <option value="CUSTOM">Outro Responsável (Digitar nome)</option>
              </select>
              {taskForm.assigneeName === 'CUSTOM' && (
                <input
                  type="text"
                  placeholder="Nome do responsável..."
                  value={taskForm.customAssigneeName}
                  onChange={(e) => setTaskForm({ ...taskForm, customAssigneeName: e.target.value })}
                  className="w-full p-2 mt-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                  required
                />
              )}
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Data Limite</label>
              <input
                type="date"
                value={taskForm.dueDate}
                onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Prioridade</label>
              <select
                value={taskForm.priority}
                onChange={(e) =>
                  setTaskForm({ ...taskForm, priority: e.target.value as ActivityTask['priority'] })
                }
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 bg-white"
              >
                <option value="baixa">Baixa</option>
                <option value="media">Média</option>
                <option value="alta">Alta</option>
                <option value="urgente">Urgente</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Estado</label>
              <select
                value={taskForm.status}
                onChange={(e) =>
                  setTaskForm({ ...taskForm, status: e.target.value as ActivityTask['status'] })
                }
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 bg-white"
              >
                <option value="pendente">Pendente</option>
                <option value="em_progresso">Em Progresso</option>
                <option value="concluido">Concluído</option>
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setIsTaskModalOpen(false);
                setEditingTaskId(null);
              }}
              className="px-3 py-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded shadow-xs cursor-pointer"
            >
              {editingTaskId ? 'Guardar Tarefa' : 'Adicionar Tarefa'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal de Impressão */}
      <PrintDocumentModal
        document={printedDoc}
        onClose={() => setPrintedDoc(null)}
      />

      {/* Modal de Registo de Contribuição / Doação para Atividade */}
      <Modal
        isOpen={isContributionModalOpen}
        onClose={() => setIsContributionModalOpen(false)}
        title={`Registar Contribuição ou Doação: ${currentActivity?.title || ''}`}
      >
        <form onSubmit={handleRecordContribution} className="space-y-4">
          {contribError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg">
              {contribError}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tipo de Contribuinte</label>
            <div className="flex gap-4 mb-2 text-xs">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="donorType"
                  checked={contribForm.memberId !== 'CUSTOM'}
                  onChange={() =>
                    setContribForm({
                      ...contribForm,
                      memberId:
                        state.members.find((m) => m.status === 'ativo')?.id ||
                        state.members[0]?.id ||
                        '',
                      customDonorName: '',
                    })
                  }
                />
                Membro do Clube
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="donorType"
                  checked={contribForm.memberId === 'CUSTOM'}
                  onChange={() => setContribForm({ ...contribForm, memberId: 'CUSTOM', customDonorName: '' })}
                />
                Doador Externo / Benfeitor (Nome livre)
              </label>
            </div>

            {contribForm.memberId === 'CUSTOM' ? (
              <input
                type="text"
                placeholder="Nome completo do benfeitor ou doador"
                value={contribForm.customDonorName}
                onChange={(e) => setContribForm({ ...contribForm, customDonorName: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                required
              />
            ) : (
              <select
                value={contribForm.memberId}
                onChange={(e) => setContribForm({ ...contribForm, memberId: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
              >
                {state.members.filter(m => m.status === 'ativo').map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.manualNumber})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Valor Contribuído (Kz)</label>
              <input
                type="number"
                min="100"
                step="50"
                placeholder="Ex: 5000"
                value={contribForm.amountStr}
                onChange={(e) => setContribForm({ ...contribForm, amountStr: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Método de Pagamento</label>
              <select
                value={contribForm.paymentMethod}
                onChange={(e) => setContribForm({ ...contribForm, paymentMethod: e.target.value as PaymentMethod })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
              >
                <option value="multicaixa_express">Multicaixa Express</option>
                <option value="transferencia_bancaria">Transferência Bancária</option>
                <option value="deposito_bancario">Depósito Bancário</option>
                <option value="numerario">Numerário (Caixa)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Observações / Notas (Opcional)</label>
            <input
              type="text"
              placeholder="Ex: Doação especial para alimentação do acampamento"
              value={contribForm.notes}
              onChange={(e) => setContribForm({ ...contribForm, notes: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsContributionModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-bold text-white bg-emerald-800 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              Emitir Recibo e Registar Contributo
            </button>
          </div>
        </form>
      </Modal>

      {activityToDelete && (
        <Modal
          isOpen={Boolean(activityToDelete)}
          onClose={() => setActivityToDelete(null)}
          title="Eliminar Atividade"
          description="Confirme a remoção definitiva desta atividade do calendário do clube."
          maxWidth="sm"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900">
              Tem a certeza que deseja eliminar a atividade <strong>{activityToDelete.title}</strong>?
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActivityToDelete(null)}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = deleteActivity(activityToDelete.id);
                  if (res.success) {
                    setSelectedActivity(null);
                  } else {
                    setActivityError(res.error || 'Erro ao eliminar atividade.');
                  }
                  setActivityToDelete(null);
                }}
                className="px-4 py-1.5 font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg shadow-xs cursor-pointer"
              >
                Sim, Eliminar
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 4: Decisão de Aprovação / Devolução do Diretor */}
      {approvalModalState && currentActivity && (
        <Modal
          isOpen={true}
          onClose={() => setApprovalModalState(null)}
          title={
            approvalModalState.decision === 'aprovar'
              ? `Aprovar Atividade: ${currentActivity.title}`
              : `Devolver Atividade com Parecer: ${currentActivity.title}`
          }
          description="Parecer oficial do Diretor sobre a execução desta atividade no clube."
          maxWidth="md"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = decideActivityApproval(
                currentActivity.id,
                approvalModalState.decision,
                approvalModalState.notes
              );
              if (res.success) {
                setApprovalModalState(null);
                setActivityActionFeedback({
                  type: 'success',
                  message:
                    approvalModalState.decision === 'aprovar'
                      ? 'Atividade aprovada formalmente e encaminhada para Preparação.'
                      : 'Atividade devolvida para Planeamento com o seu parecer.',
                });
                setTimeout(() => setActivityActionFeedback(null), 4000);
              } else {
                setApprovalModalState({
                  ...approvalModalState,
                  error: res.error || 'Erro ao registar decisão.',
                });
              }
            }}
            className="space-y-4 text-xs"
          >
            {approvalModalState.error && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg">
                {approvalModalState.error}
              </div>
            )}

            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                {approvalModalState.decision === 'aprovar'
                  ? 'Observações de Aprovação (Opcional)'
                  : 'Motivo / Ajustes Solicitados (Obrigatório)'}
              </label>
              <textarea
                rows={4}
                value={approvalModalState.notes}
                onChange={(e) =>
                  setApprovalModalState({ ...approvalModalState, notes: e.target.value, error: null })
                }
                placeholder={
                  approvalModalState.decision === 'aprovar'
                    ? 'Ex: Autorizada execução com acompanhamento dos instrutores.'
                    : 'Indique os ajustes necessários antes de submeter novamente.'
                }
                className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-1 focus:ring-blue-900"
                required={approvalModalState.decision === 'devolver'}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setApprovalModalState(null)}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className={`px-4 py-1.5 font-bold text-white rounded-lg shadow-xs cursor-pointer ${
                  approvalModalState.decision === 'aprovar'
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-rose-700 hover:bg-rose-800'
                }`}
              >
                {approvalModalState.decision === 'aprovar' ? 'Confirmar Aprovação' : 'Devolver Atividade'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL 5: Eliminar Tarefa */}
      {taskToDelete && currentActivity && (
        <Modal
          isOpen={true}
          onClose={() => setTaskToDelete(null)}
          title="Eliminar Tarefa"
          description="Confirme a remoção desta tarefa operacional."
          maxWidth="sm"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900">
              Remover a tarefa <strong>{taskToDelete.title}</strong> ({taskToDelete.assigneeName})?
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTaskToDelete(null)}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteTaskFromActivity(currentActivity.id, taskToDelete.id);
                  setTaskToDelete(null);
                }}
                className="px-4 py-1.5 font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg shadow-xs cursor-pointer"
              >
                Sim, Remover
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 6: Gerir Participantes da Reunião da Comissão */}
      {isCommissionParticipantsModalOpen && currentActivity && canSelectCommissionParticipants && (
        <Modal
          isOpen={true}
          onClose={() => setIsCommissionParticipantsModalOpen(false)}
          title={`Participantes da Comissão: ${currentActivity.title}`}
          description="Os 7 cargos oficiais da comissão são selecionados automaticamente. Selecione membros adicionais autorizados a participar e visualizar esta reunião em Destaque."
          maxWidth="md"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = updateCommissionParticipants(currentActivity.id, commissionModalSelectedIds);
              if (res.success) {
                setIsCommissionParticipantsModalOpen(false);
                setActivityActionFeedback({
                  type: 'success',
                  message: 'Participantes da Reunião da Comissão atualizados e destacados no Portal do Membro.',
                });
                setTimeout(() => setActivityActionFeedback(null), 4000);
              } else {
                setActivityActionFeedback({
                  type: 'error',
                  message: res.error || 'Erro ao atualizar participantes da comissão.',
                });
              }
            }}
            className="space-y-4 text-xs"
          >
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-950">
              <strong>Seleção Automática:</strong> Diretor, Diretor-associado, Secretário, Diretor de Música, Capelão, Tesoureiro e Instrutor participam automaticamente.
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Pesquisar membro por nome ou número..."
                value={commissionModalSearch}
                onChange={(e) => setCommissionModalSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              />
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {activeMembers
                .filter((m) => {
                  const q = commissionModalSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    m.fullName.toLowerCase().includes(q) ||
                    m.manualNumber.toLowerCase().includes(q)
                  );
                })
                .sort((a, b) => {
                  const aAuto = getAutomaticCommissionRoleForMember(a, state.users) !== null ? 0 : 1;
                  const bAuto = getAutomaticCommissionRoleForMember(b, state.users) !== null ? 0 : 1;
                  if (aAuto !== bAuto) return aAuto - bAuto;
                  return a.fullName.localeCompare(b.fullName);
                })
                .map((m) => {
                  const autoRole = getAutomaticCommissionRoleForMember(m, state.users);
                  const isSelected =
                    autoRole !== null || commissionModalSelectedIds.includes(m.id);
                  return (
                    <label
                      key={m.id}
                      className={`px-3 py-2.5 flex items-center justify-between gap-2 ${
                        autoRole ? 'bg-amber-50/40 cursor-not-allowed' : 'hover:bg-slate-50 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={autoRole !== null}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setCommissionModalSelectedIds((prev) =>
                              checked
                                ? Array.from(new Set([...prev, m.id]))
                                : prev.filter((id) => id !== m.id)
                            );
                          }}
                          className="rounded text-blue-900"
                        />
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900 block truncate">{m.fullName}</span>
                          <span className="text-[10px] font-mono text-slate-500">{m.manualNumber}</span>
                        </div>
                      </div>
                      {autoRole ? (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-900 rounded shrink-0">
                          Automático · {ROLE_LABELS[autoRole]?.label || autoRole}
                        </span>
                      ) : isSelected ? (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-900 rounded shrink-0">
                          Selecionado
                        </span>
                      ) : null}
                    </label>
                  );
                })}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsCommissionParticipantsModalOpen(false)}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs cursor-pointer"
              >
                Guardar Participantes
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal: Solicitar Despesa Vinculada à Atividade */}
      <Modal
        isOpen={isActivityExpenseModalOpen}
        onClose={() => setIsActivityExpenseModalOpen(false)}
        title={`Solicitar Despesa: ${currentActivity?.title || ''}`}
      >
        <form onSubmit={handleCreateActivityExpense} className="space-y-4 text-xs">
          {activityExpenseError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg">
              {activityExpenseError}
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">Título da Despesa *</label>
            <input
              type="text"
              value={activityExpenseForm.title}
              onChange={(e) => setActivityExpenseForm({ ...activityExpenseForm, title: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Montante (Kz) *</label>
              <input
                type="text"
                placeholder="Ex: 25000"
                value={activityExpenseForm.amountStr}
                onChange={(e) => setActivityExpenseForm({ ...activityExpenseForm, amountStr: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Rubrica Orçamental</label>
              <select
                value={activityExpenseForm.category}
                onChange={(e) => setActivityExpenseForm({ ...activityExpenseForm, category: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="Logística e Transporte">Logística e Transporte</option>
                <option value="Alimentação">Alimentação</option>
                <option value="Material de Instrução">Material de Instrução</option>
                <option value="Saúde e Primeiros Socorros">Saúde e Primeiros Socorros</option>
                <option value="Outro">Outro</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Conta Financeira Prevista</label>
            <select
              value={activityExpenseForm.accountId}
              onChange={(e) => setActivityExpenseForm({ ...activityExpenseForm, accountId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {state.accounts
                .filter((a) => a.active)
                .map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.type.toUpperCase()}) — Saldo: {formatKz(acc.currentBalanceInCents)}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Justificação e Detalhes *</label>
            <textarea
              rows={3}
              value={activityExpenseForm.description}
              onChange={(e) => setActivityExpenseForm({ ...activityExpenseForm, description: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsActivityExpenseModalOpen(false)}
              className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs cursor-pointer"
            >
              Enviar Solicitação à Tesouraria
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

