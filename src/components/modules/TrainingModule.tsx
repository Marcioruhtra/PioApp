import React, { useEffect, useState } from 'react';
import {
  GraduationCap,
  Award,
  CheckCircle,
  Clock,
  Plus,
  ShieldCheck,
  ChevronRight,
  BookOpen,
  Edit2,
  Save,
  Settings,
  Trash2,
  ListChecks,
  AlertCircle,
  PlusCircle,
  Check,
  Sparkles,
  Users,
  Search,
  History,
} from 'lucide-react';
import { useClub } from '../../context/ClubContext';
import { MemberTrainingProgress, TrainingClass, SpecialtyHonor } from '../../types';
import { formatDateAO } from '../../utils/date';
import { Modal } from '../common/Modal';
import {
  partitionTrainingProgress,
  resolveCatalogRequirementsForProgress,
} from '../../utils/associateTrainingUtils';
import { getMemberTeamLabel } from '../../services/accountSyncService';



const CATEGORY_LABELS: Record<SpecialtyHonor['category'], { label: string; color: string }> = {
  natureza: { label: 'Natureza', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  habilidades: { label: 'Habilidades', color: 'bg-blue-100 text-blue-800 border-blue-200' },
  saude: { label: 'Saúde', color: 'bg-rose-100 text-rose-800 border-rose-200' },
  artes: { label: 'Artes', color: 'bg-amber-100 text-amber-800 border-amber-200' },
  espiritual: { label: 'Espiritual', color: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  adra: { label: 'ADRA / Comunitária', color: 'bg-teal-100 text-teal-800 border-teal-200' },
};

interface TrainingModuleProps {
  requestedTab?: { tab: string; ts: number } | null;
}

export const TrainingModule: React.FC<TrainingModuleProps> = ({ requestedTab }) => {
  const {
    state,
    can,
    currentUser,
    updateTrainingProgress,
    createTrainingProgress,
    batchEnrollTrainingProgress,
    batchUpdateTrainingRequirements,
    approveFinalTraining,
    revokeTrainingApproval,
    deleteTrainingProgress,
    createTrainingClass,
    updateTrainingClass,
    deleteTrainingClass,
    createSpecialtyHonor,
    updateSpecialtyHonor,
    deleteSpecialtyHonor,
  } = useClub();

  // Diretor e Instrutor (e Administrador) podem criar e gerir o catálogo de formação
  const canManageTrainingCatalog =
    can('training', 'EDIT') ||
    can('training', 'ADMIN') ||
    currentUser.role === 'diretor' ||
    currentUser.role === 'admin_tecnico' ||
    currentUser.role === 'instrutor';

  const canEditProgress =
    can('training', 'EDIT') ||
    currentUser.role === 'diretor' ||
    currentUser.role === 'instrutor' ||
    currentUser.role === 'admin_tecnico';

  // Diretor, Instrutor e Administrador podem homologar investiduras
  const canApproveInvestiture =
    can('training', 'APPROVE') ||
    currentUser.role === 'diretor' ||
    currentUser.role === 'admin_tecnico' ||
    currentUser.role === 'instrutor';

  const [activeTab, setActiveTab] = useState<'classes' | 'specialties' | 'manage_catalog'>('classes');

  useEffect(() => {
    if (!requestedTab?.tab) return;
    if (requestedTab.tab === 'classes' || requestedTab.tab === 'specialties') {
      setActiveTab(requestedTab.tab);
    } else if (requestedTab.tab === 'manage_catalog' && canManageTrainingCatalog) {
      setActiveTab('manage_catalog');
    }
  }, [requestedTab, canManageTrainingCatalog]);
  const [progressStageFilter, setProgressStageFilter] = useState<'ativos' | 'historico'>('ativos');
  const [progressSearch, setProgressSearch] = useState('');
  const [selectedProgressId, setSelectedProgressId] = useState<string>('');
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState(false);

  // --- MODAL: INSCRIÇÃO EM LOTE POR EQUIPA OU SELEÇÃO ---
  const [isBatchEnrollModalOpen, setIsBatchEnrollModalOpen] = useState(false);
  const [batchEnrollType, setBatchEnrollType] = useState<'classe' | 'especialidade'>('classe');
  const [batchEnrollTargetId, setBatchEnrollTargetId] = useState<string>('');
  const [batchEnrollScope, setBatchEnrollScope] = useState<'unit' | 'manual'>('unit');
  const [batchEnrollUnitName, setBatchEnrollUnitName] = useState<string>('');
  const [batchEnrollTeamFilter, setBatchEnrollTeamFilter] = useState<string>('todas');
  const [batchEnrollSearch, setBatchEnrollSearch] = useState<string>('');
  const [batchEnrollSelectedIds, setBatchEnrollSelectedIds] = useState<string[]>([]);
  const [batchEnrollInstructorId, setBatchEnrollInstructorId] = useState<string>('');

  // --- MODAL: CHAMADA CURRICULAR / CONCLUSÃO EM LOTE ---
  const [isBatchReqModalOpen, setIsBatchReqModalOpen] = useState(false);
  const [batchReqType, setBatchReqType] = useState<'classe' | 'especialidade'>('classe');
  const [batchReqTargetId, setBatchReqTargetId] = useState<string>('');
  const [batchReqNumber, setBatchReqNumber] = useState<number>(1);
  const [batchReqAction, setBatchReqAction] = useState<'complete' | 'uncomplete'>('complete');
  const [batchReqTeamFilter, setBatchReqTeamFilter] = useState<string>('todas');
  const [batchReqOnlyPending, setBatchReqOnlyPending] = useState<boolean>(true);
  const [batchReqSelectedIds, setBatchReqSelectedIds] = useState<string[]>([]);
  const [batchReqNotes, setBatchReqNotes] = useState<string>('');

  // Notificação / Feedback de ações
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 5000);
  };

  // --- MODAL: CRIAR NOVA CLASSE ---
  const [isNewClassModalOpen, setIsNewClassModalOpen] = useState(false);
  const [newClassForm, setNewClassForm] = useState({
    title: '',
    requirements: [] as string[],
    newReqInput: '',
  });

  // --- MODAL: EDITAR CLASSE ---
  const [editingClass, setEditingClass] = useState<TrainingClass | null>(null);
  const [classTitleInput, setClassTitleInput] = useState('');
  const [classMinAgeInput, setClassMinAgeInput] = useState<number>(10);
  const [classRequirementsInput, setClassRequirementsInput] = useState<string[]>([]);
  const [classNewReqInput, setClassNewReqInput] = useState('');

  // --- MODAL: CRIAR NOVA ESPECIALIDADE ---
  const [isNewSpecialtyModalOpen, setIsNewSpecialtyModalOpen] = useState(false);
  const [newSpecialtyForm, setNewSpecialtyForm] = useState({
    title: '',
    requirements: [] as string[],
    newReqInput: '',
  });

  // --- MODAL: EDITAR ESPECIALIDADE ---
  const [editingSpecialty, setEditingSpecialty] = useState<SpecialtyHonor | null>(null);
  const [specialtyTitleInput, setSpecialtyTitleInput] = useState('');
  const [specialtyCategoryInput, setSpecialtyCategoryInput] = useState<SpecialtyHonor['category']>('natureza');
  const [specialtyRequirementsInput, setSpecialtyRequirementsInput] = useState<string[]>([]);
  const [specialtyNewReqInput, setSpecialtyNewReqInput] = useState('');

  // Inscrição em Nova Classe / Especialidade
  const [enrollForm, setEnrollForm] = useState({
    memberId: state.members[0]?.id || '',
    type: 'classe' as 'classe' | 'especialidade',
    targetId: state.classes[0]?.id || '',
  });

  const openEnrollModal = () => {
    const firstActiveMemberId =
      state.members.find((m) => m.status === 'ativo')?.id || state.members[0]?.id || '';
    const initialType: 'classe' | 'especialidade' =
      activeTab === 'specialties' ? 'especialidade' : 'classe';
    const initialTargetId =
      initialType === 'classe'
        ? state.classes[0]?.id || ''
        : state.specialties[0]?.id || '';
    setEnrollForm({
      memberId: firstActiveMemberId,
      type: initialType,
      targetId: initialTargetId,
    });
    setIsEnrollModalOpen(true);
  };

  const handleRequirementToggle = (progressId: string, reqIndex: number) => {
    if (
      !can('training', 'EDIT') &&
      currentUser.role !== 'diretor' &&
      currentUser.role !== 'instrutor' &&
      currentUser.role !== 'admin_tecnico'
    ) {
      return;
    }

    const targetProgress = state.trainingProgress.find((p) => p.id === progressId);
    if (!targetProgress) return;

    const exists = targetProgress.completedRequirements.includes(reqIndex);
    const updated = exists
      ? targetProgress.completedRequirements.filter((r) => r !== reqIndex)
      : [...targetProgress.completedRequirements, reqIndex].sort((a, b) => a - b);

    updateTrainingProgress(progressId, updated);
  };

  const handleEnrollSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const member = state.members.find((m) => m.id === enrollForm.memberId);
    if (!member) return;

    let targetTitle = '';
    let totalReqs = 6;

    if (enrollForm.type === 'classe') {
      const cls = state.classes.find((c) => c.id === enrollForm.targetId);
      targetTitle = cls ? cls.title : 'Módulo Oficial';
      totalReqs = cls ? (cls.requirements?.length || cls.requirementsCount) : 8;
    } else {
      const esp = state.specialties.find((s) => s.id === enrollForm.targetId);
      targetTitle = esp ? esp.title : 'Medalha';
      totalReqs = esp ? (esp.requirements?.length || esp.requirementsCount) : 6;
    }

    const res = createTrainingProgress(
      enrollForm.memberId,
      enrollForm.type,
      enrollForm.targetId,
      targetTitle,
      totalReqs
    );

    if (res.success) {
      setIsEnrollModalOpen(false);
      showFeedback('success', `Membro ${member.fullName} inscrito com sucesso em ${targetTitle}.`);
    } else {
      showFeedback('error', res.error || 'Erro ao inscrever membro.');
    }
  };

  // Handlers para Criação e Edição de Classes
  const openNewClassModal = () => {
    setNewClassForm({
      title: '',
      requirements: [],
      newReqInput: '',
    });
    setIsNewClassModalOpen(true);
  };

  const handleCreateClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassForm.title.trim()) {
      showFeedback('error', 'O título do módulo é obrigatório.');
      return;
    }
    const cleanReqs = newClassForm.requirements.map((r) => r.trim()).filter(Boolean);
    if (cleanReqs.length === 0) {
      showFeedback('error', 'O módulo deve conter pelo menos 1 requisito de conclusão.');
      return;
    }

    const res = createTrainingClass({
      title: newClassForm.title.trim(),
      minimumAge: 10,
      requirements: cleanReqs,
    });

    if (res.success) {
      setIsNewClassModalOpen(false);
      showFeedback('success', `Novo módulo "${newClassForm.title.trim()}" criado com ${cleanReqs.length} requisitos de conclusão!`);
    } else {
      showFeedback('error', res.error || 'Erro ao criar módulo.');
    }
  };

  const openEditClassModal = (cls: TrainingClass) => {
    setEditingClass(cls);
    setClassTitleInput(cls.title || '');
    setClassMinAgeInput(cls.minimumAge || 10);
    const count = (cls.requirements && cls.requirements.length > 0) ? cls.requirements.length : (cls.requirementsCount || 8);
    const existingReqs = cls.requirements && cls.requirements.length > 0
      ? [...cls.requirements]
      : Array.from({ length: count }).map((_, i) => `Requisito Oficial #${i + 1}: Demonstração prática e teórica`);
    setClassRequirementsInput(existingReqs);
    setClassNewReqInput('');
  };

  const handleUpdateClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClass) return;
    if (!classTitleInput.trim()) {
      showFeedback('error', 'O título do módulo é obrigatório.');
      return;
    }
    const cleanReqs = classRequirementsInput.map((r) => r.trim()).filter(Boolean);
    if (cleanReqs.length === 0) {
      showFeedback('error', 'O módulo deve possuir pelo menos 1 requisito de conclusão.');
      return;
    }

    const res = updateTrainingClass(editingClass.id, {
      title: classTitleInput.trim(),
      minimumAge: Number(classMinAgeInput) || 10,
      requirements: cleanReqs,
    });

    if (res.success) {
      setEditingClass(null);
      showFeedback('success', `Módulo "${classTitleInput.trim()}" e respetivos requisitos atualizados com sucesso!`);
    } else {
      showFeedback('error', res.error || 'Erro ao atualizar módulo.');
    }
  };

  // Modal de confirmação segura de eliminação (sem depender de window.confirm em iframe)
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'classe' | 'especialidade';
    id: string;
    title: string;
  } | null>(null);
  const [progressToDelete, setProgressToDelete] = useState<{
    id: string;
    memberName: string;
    targetTitle: string;
  } | null>(null);

  const confirmDeleteAction = () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'classe') {
      const res = deleteTrainingClass(deleteTarget.id);
      if (res.success) {
        showFeedback('success', `Módulo "${deleteTarget.title}" eliminado com sucesso.`);
      } else {
        showFeedback('error', res.error || 'Erro ao remover módulo.');
      }
    } else {
      const res = deleteSpecialtyHonor(deleteTarget.id);
      if (res.success) {
        showFeedback('success', `Medalha "${deleteTarget.title}" eliminada com sucesso.`);
      } else {
        showFeedback('error', res.error || 'Erro ao remover medalha.');
      }
    }
    setDeleteTarget(null);
  };

  const handleDeleteClass = (id: string, title: string) => {
    setDeleteTarget({ type: 'classe', id, title });
  };

  // Handlers para Criação e Edição de Especialidades
  const openNewSpecialtyModal = () => {
    setNewSpecialtyForm({
      title: '',
      requirements: [],
      newReqInput: '',
    });
    setIsNewSpecialtyModalOpen(true);
  };

  const handleCreateSpecialty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSpecialtyForm.title.trim()) {
      showFeedback('error', 'O título da medalha é obrigatório.');
      return;
    }
    const cleanReqs = newSpecialtyForm.requirements.map((r) => r.trim()).filter(Boolean);
    if (cleanReqs.length === 0) {
      showFeedback('error', 'A medalha deve conter pelo menos 1 requisito de conclusão.');
      return;
    }

    const res = createSpecialtyHonor({
      title: newSpecialtyForm.title.trim(),
      category: 'natureza',
      requirements: cleanReqs,
    });

    if (res.success) {
      setIsNewSpecialtyModalOpen(false);
      showFeedback('success', `Nova medalha "${newSpecialtyForm.title.trim()}" criada com ${cleanReqs.length} requisitos de conclusão!`);
    } else {
      showFeedback('error', res.error || 'Erro ao criar medalha.');
    }
  };

  const openEditSpecialtyModal = (esp: SpecialtyHonor) => {
    setEditingSpecialty(esp);
    setSpecialtyTitleInput(esp.title || '');
    setSpecialtyCategoryInput(esp.category || 'habilidades');
    const count = (esp.requirements && esp.requirements.length > 0) ? esp.requirements.length : (esp.requirementsCount || 6);
    const existingReqs = esp.requirements && esp.requirements.length > 0
      ? [...esp.requirements]
      : Array.from({ length: count }).map((_, i) => `Requisito da Medalha #${i + 1}: Demonstração prática`);
    setSpecialtyRequirementsInput(existingReqs);
    setSpecialtyNewReqInput('');
  };

  const handleUpdateSpecialty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSpecialty) return;
    if (!specialtyTitleInput.trim()) {
      showFeedback('error', 'O título da medalha é obrigatório.');
      return;
    }
    const cleanReqs = specialtyRequirementsInput.map((r) => r.trim()).filter(Boolean);
    if (cleanReqs.length === 0) {
      showFeedback('error', 'A medalha deve possuir pelo menos 1 requisito de conclusão.');
      return;
    }

    const res = updateSpecialtyHonor(editingSpecialty.id, {
      title: specialtyTitleInput.trim(),
      category: specialtyCategoryInput,
      requirements: cleanReqs,
    });

    if (res.success) {
      setEditingSpecialty(null);
      showFeedback('success', `Medalha "${specialtyTitleInput.trim()}" e respetivos requisitos atualizados com sucesso!`);
    } else {
      showFeedback('error', res.error || 'Erro ao atualizar medalha.');
    }
  };

  const handleDeleteSpecialty = (id: string, title: string) => {
    setDeleteTarget({ type: 'especialidade', id, title });
  };

  const { active: activeStageList, history: historyStageList } = partitionTrainingProgress(
    state.trainingProgress,
    activeTab === 'classes' ? 'classe' : 'especialidade'
  );
  const stageBaseList = progressStageFilter === 'ativos' ? activeStageList : historyStageList;
  const activeList = stageBaseList.filter((item) => {
    const q = progressSearch.trim().toLowerCase();
    if (!q) return true;
    const member = state.members.find((m) => m.id === item.memberId);
    return (
      (member?.fullName || '').toLowerCase().includes(q) ||
      (member?.manualNumber || '').toLowerCase().includes(q) ||
      item.targetTitle.toLowerCase().includes(q)
    );
  });
  const currentItem = activeList.find((p) => p.id === selectedProgressId) || activeList[0] || null;

  const eligibleInstructors = state.users.filter(
    (u) =>
      u.active &&
      u.role !== 'admin_tecnico' &&
      (u.role === 'instrutor' || u.role === 'diretor' || u.role === 'diretor_associado')
  );

  const openBatchEnrollModal = () => {
    const initialType: 'classe' | 'especialidade' =
      activeTab === 'specialties' ? 'especialidade' : 'classe';
    const firstTarget =
      initialType === 'classe' ? state.classes[0]?.id || '' : state.specialties[0]?.id || '';
    const firstUnit = state.settings.units[0]?.name || '';
    const defaultInstr =
      eligibleInstructors.find((u) => u.id === currentUser.id)?.id ||
      eligibleInstructors[0]?.id ||
      '';

    setBatchEnrollType(initialType);
    setBatchEnrollTargetId(firstTarget);
    setBatchEnrollScope(firstUnit ? 'unit' : 'manual');
    setBatchEnrollUnitName(firstUnit);
    setBatchEnrollTeamFilter('todas');
    setBatchEnrollSearch('');
    setBatchEnrollSelectedIds([]);
    setBatchEnrollInstructorId(defaultInstr);
    setIsBatchEnrollModalOpen(true);
  };

  const batchEnrollCatalogItems = batchEnrollType === 'classe' ? state.classes : state.specialties;
  const selectedBatchEnrollItem = batchEnrollCatalogItems.find(
    (item) => item.id === batchEnrollTargetId || item.code === batchEnrollTargetId
  );

  const alreadyEnrolledInBatchTargetIds = new Set(
    state.trainingProgress
      .filter(
        (tp) =>
          tp.type === batchEnrollType &&
          Boolean(batchEnrollTargetId) &&
          (tp.targetId === batchEnrollTargetId ||
            (selectedBatchEnrollItem &&
              (tp.targetId === selectedBatchEnrollItem.code ||
                tp.targetTitle.trim().toLowerCase() ===
                  selectedBatchEnrollItem.title.trim().toLowerCase())))
      )
      .map((tp) => tp.memberId)
  );

  const activeClubMembers = state.members.filter((m) => m.status === 'ativo');

  const batchEnrollTeamMembers = activeClubMembers.filter(
    (m) => Boolean(batchEnrollUnitName) && (m.unitOrTeam || '') === batchEnrollUnitName
  );

  const batchEnrollManualCandidates = activeClubMembers.filter((m) => {
    if (batchEnrollTeamFilter !== 'todas' && (m.unitOrTeam || '') !== batchEnrollTeamFilter) {
      return false;
    }
    const q = batchEnrollSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      m.fullName.toLowerCase().includes(q) ||
      m.manualNumber.toLowerCase().includes(q) ||
      getMemberTeamLabel(m, state.users).toLowerCase().includes(q)
    );
  });

  const resolvedBatchEnrollMemberIds =
    batchEnrollScope === 'unit'
      ? batchEnrollTeamMembers
          .filter((m) => !alreadyEnrolledInBatchTargetIds.has(m.id))
          .map((m) => m.id)
      : batchEnrollSelectedIds.filter((id) => !alreadyEnrolledInBatchTargetIds.has(id));

  const handleBatchEnrollSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchEnrollItem) {
      showFeedback('error', 'Selecione um módulo ou medalha do catálogo.');
      return;
    }
    if (resolvedBatchEnrollMemberIds.length === 0) {
      showFeedback('error', 'Não há membros elegíveis (ou ainda não inscritos) para matricular.');
      return;
    }

    const totalReqs =
      selectedBatchEnrollItem.requirements?.length ||
      selectedBatchEnrollItem.requirementsCount ||
      (batchEnrollType === 'classe' ? 8 : 6);
    const chosenInstructor = state.users.find((u) => u.id === batchEnrollInstructorId);

    const res = batchEnrollTrainingProgress({
      memberIds: resolvedBatchEnrollMemberIds,
      type: batchEnrollType,
      targetId: selectedBatchEnrollItem.id,
      targetTitle: selectedBatchEnrollItem.title,
      totalRequirements: totalReqs,
      instructorUserId: chosenInstructor?.id || (currentUser.role !== 'admin_tecnico' ? currentUser.id : undefined),
      instructorName: chosenInstructor?.name || (currentUser.role !== 'admin_tecnico' ? currentUser.name : 'Instrução do Clube'),
    });

    if (res.success) {
      setIsBatchEnrollModalOpen(false);
      setActiveTab(batchEnrollType === 'classe' ? 'classes' : 'specialties');
      setProgressStageFilter('ativos');
      showFeedback(
        'success',
        `Inscrição em lote concluída em "${selectedBatchEnrollItem.title}": ${res.createdCount} membro(s) inscrito(s)${
          res.skippedCount ? ` (${res.skippedCount} já matriculado(s))` : ''
        }.`
      );
    } else {
      showFeedback('error', res.error || 'Erro ao efetuar inscrição em lote.');
    }
  };

  const openBatchReqModal = () => {
    const initialType: 'classe' | 'especialidade' =
      activeTab === 'specialties' ? 'especialidade' : 'classe';
    const preferredItem =
      currentItem && currentItem.type === initialType
        ? currentItem
        : state.trainingProgress.find((p) => p.type === initialType) || state.trainingProgress[0];
    const resolvedType = preferredItem?.type || initialType;
    const defaultTargetId =
      preferredItem?.targetId ||
      (resolvedType === 'classe' ? state.classes[0]?.id : state.specialties[0]?.id) ||
      '';

    setBatchReqType(resolvedType);
    setBatchReqTargetId(defaultTargetId);
    setBatchReqNumber(1);
    setBatchReqAction('complete');
    setBatchReqTeamFilter('todas');
    setBatchReqOnlyPending(true);
    setBatchReqSelectedIds([]);
    setBatchReqNotes('');
    setIsBatchReqModalOpen(true);
  };

  const batchCatalogItems = batchReqType === 'classe' ? state.classes : state.specialties;
  const selectedBatchCatalogItem = batchCatalogItems.find(
    (item) => item.id === batchReqTargetId || item.code === batchReqTargetId
  );

  const batchMatchingProgress = state.trainingProgress.filter((tp) => {
    if (tp.type !== batchReqType) return false;
    if (!batchReqTargetId) return true;
    return (
      tp.targetId === batchReqTargetId ||
      (selectedBatchCatalogItem &&
        (tp.targetId === selectedBatchCatalogItem.code ||
          tp.targetTitle.trim().toLowerCase() === selectedBatchCatalogItem.title.trim().toLowerCase()))
    );
  });

  const batchRequirementsList = (() => {
    if (selectedBatchCatalogItem) {
      return resolveCatalogRequirementsForProgress(
        {
          type: batchReqType,
          targetId: selectedBatchCatalogItem.id,
          targetTitle: selectedBatchCatalogItem.title,
          totalRequirements:
            selectedBatchCatalogItem.requirements?.length ||
            selectedBatchCatalogItem.requirementsCount ||
            1,
        },
        state.classes,
        state.specialties
      );
    }
    const sample = batchMatchingProgress[0];
    if (sample) {
      return resolveCatalogRequirementsForProgress(sample, state.classes, state.specialties);
    }
    return ['Requisito Oficial #1'];
  })();

  const effectiveBatchReqNumber = Math.min(
    Math.max(1, batchReqNumber),
    Math.max(1, batchRequirementsList.length)
  );

  const batchFilteredCandidates = batchMatchingProgress
    .map((tp) => {
      const mem = state.members.find((m) => m.id === tp.memberId);
      if (!mem) return null;
      const teamLabel = getMemberTeamLabel(mem, state.users);
      const isAlreadyDone = tp.completedRequirements.includes(effectiveBatchReqNumber);
      return { progress: tp, member: mem, teamLabel, isAlreadyDone };
    })
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
    .filter((entry) => {
      if (batchReqTeamFilter !== 'todas' && (entry.member.unitOrTeam || '') !== batchReqTeamFilter) {
        return false;
      }
      if (batchReqAction === 'complete' && batchReqOnlyPending && entry.isAlreadyDone) {
        return false;
      }
      if (batchReqAction === 'uncomplete' && (!entry.isAlreadyDone || entry.progress.finalAuthorizedApproval)) {
        return false;
      }
      return true;
    });

  const handleBatchReqSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = batchUpdateTrainingRequirements({
      progressIds: batchReqSelectedIds,
      requirementNumber: effectiveBatchReqNumber,
      completed: batchReqAction === 'complete',
      notes: batchReqNotes,
    });
    if (res.success) {
      setIsBatchReqModalOpen(false);
      showFeedback(
        'success',
        `Chamada curricular aplicada ao Requisito #${effectiveBatchReqNumber}: ${res.updatedCount} membro(s) atualizado(s).`
      );
    } else {
      showFeedback('error', res.error || 'Erro ao registar chamada curricular em lote.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Notificação Toast/Feedback */}
      {feedback && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between text-xs font-semibold shadow-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-700 ml-4 font-bold"
          >
            ×
          </button>
        </div>
      )}

      {/* Topo do Módulo */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-blue-900" />
            <h1 className="text-xl font-black text-slate-900 tracking-tight">
              Módulos e Medalhas
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Gestão curricular por Diretores e Instrutores, verificação de cadernetas e validação oficial de investiduras.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {canManageTrainingCatalog && (
            <>
              <button
                onClick={openNewClassModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg shadow-2xs transition-colors"
                title="Criar novo módulo oficial com requisitos de conclusão"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo Módulo</span>
              </button>

              <button
                onClick={openNewSpecialtyModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg shadow-2xs transition-colors"
                title="Criar nova medalha com requisitos de conclusão"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nova Medalha</span>
              </button>
            </>
          )}

          {canEditProgress && state.trainingProgress.length > 0 && (
            <button
              onClick={openBatchReqModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg shadow-2xs transition-colors cursor-pointer"
              title="Marcar um requisito concluído para vários membros em lote"
            >
              <ListChecks className="w-3.5 h-3.5 text-blue-900" />
              <span>Chamada Curricular (Lote)</span>
            </button>
          )}

          {can('training', 'CREATE') && (
            <>
              <button
                type="button"
                onClick={openBatchEnrollModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Inscrever toda uma equipa ou vários membros de uma só vez"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Inscrição em Lote</span>
              </button>

              <button
                onClick={openEnrollModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Inscrever Membro</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 text-xs overflow-x-auto">
        <button
          onClick={() => {
            setActiveTab('classes');
            setSelectedProgressId('');
          }}
          className={`px-4 py-2.5 font-semibold transition-colors border-b-2 -mb-px flex items-center gap-2 shrink-0 ${
            activeTab === 'classes'
              ? 'border-blue-900 text-blue-900'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Módulos Oficiais ({state.classes.length})</span>
        </button>
        <button
          onClick={() => {
            setActiveTab('specialties');
            setSelectedProgressId('');
          }}
          className={`px-4 py-2.5 font-semibold transition-colors border-b-2 -mb-px flex items-center gap-2 shrink-0 ${
            activeTab === 'specialties'
              ? 'border-blue-900 text-blue-900'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <Award className="w-4 h-4" />
          <span>Medalhas ({state.specialties.length})</span>
        </button>
        {canManageTrainingCatalog && (
          <button
            onClick={() => {
              setActiveTab('manage_catalog');
              setSelectedProgressId('');
            }}
            className={`px-4 py-2.5 font-semibold transition-colors border-b-2 -mb-px flex items-center gap-2 shrink-0 ${
              activeTab === 'manage_catalog'
                ? 'border-blue-900 text-blue-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Gerir Nomes, Módulos, Medalhas e Requisitos</span>
          </button>
        )}
      </div>

      {/* Conteúdo da Aba de Gestão de Catálogo */}
      {activeTab === 'manage_catalog' && canManageTrainingCatalog ? (
        <div className="space-y-6">
          <div className="p-4 bg-blue-50/60 border border-blue-200 rounded-xl text-xs text-blue-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="font-bold block text-sm">Painel Curricular do Diretor e Instrutor</span>
              <p className="text-slate-600 mt-0.5">
                Diretores e Instrutores possuem permissão total para criar e editar novos módulos e medalhas, personalizando inclusive a lista completa de requisitos de conclusão obrigatórios.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={openNewClassModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Criar Novo Módulo</span>
              </button>
              <button
                onClick={openNewSpecialtyModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-700 rounded shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Criar Nova Medalha</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Secção de Módulos Oficiais */}
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-blue-900" />
                  <span>Módulos Oficiais e Requisitos ({state.classes.length})</span>
                </h2>
                <button
                  onClick={openNewClassModal}
                  className="text-xs font-bold text-blue-900 hover:underline flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>Novo Módulo</span>
                </button>
              </div>

              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                {state.classes.map((cls) => {
                  const reqCount = cls.requirements?.length || cls.requirementsCount;
                  return (
                    <div
                      key={cls.id}
                      className="p-3.5 bg-slate-50 hover:bg-slate-100/70 transition-colors rounded-lg border border-slate-200 flex flex-col gap-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-900 text-xs">{cls.title}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                            <span>Idade mín: <strong>{cls.minimumAge} anos</strong></span>
                            <span>·</span>
                            <span className="text-blue-900 font-semibold flex items-center gap-1">
                              <ListChecks className="w-3 h-3" />
                              {reqCount} requisitos de conclusão
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => openEditClassModal(cls)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-900 bg-white border border-blue-200 hover:bg-blue-50 rounded shadow-xs"
                            title="Editar módulo e lista de requisitos de conclusão"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Editar</span>
                          </button>
                          <button
                            onClick={() => handleDeleteClass(cls.id, cls.title)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded shadow-xs transition-colors"
                            title="Remover módulo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remover</span>
                          </button>
                        </div>
                      </div>

                      {/* Pré-visualização resumida dos requisitos */}
                      {cls.requirements && cls.requirements.length > 0 && (
                        <div className="pt-2 border-t border-slate-200/60 text-[11px] text-slate-600">
                          <span className="font-semibold text-slate-700 block mb-1">
                            Requisitos ({cls.requirements.length}):
                          </span>
                          <ol className="list-decimal list-inside space-y-0.5 pl-1 text-[10px] text-slate-500">
                            {cls.requirements.slice(0, 3).map((r, i) => (
                              <li key={i} className="truncate">
                                {r}
                              </li>
                            ))}
                            {cls.requirements.length > 3 && (
                              <li className="list-none text-[10px] text-blue-800 font-semibold">
                                + {cls.requirements.length - 3} outros requisitos...
                              </li>
                            )}
                          </ol>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Secção de Medalhas */}
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                  <Award className="w-4 h-4 text-emerald-800" />
                  <span>Medalhas e Requisitos ({state.specialties.length})</span>
                </h2>
                <button
                  onClick={openNewSpecialtyModal}
                  className="text-xs font-bold text-emerald-800 hover:underline flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>Nova Medalha</span>
                </button>
              </div>

              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                {state.specialties.map((esp) => {
                  const reqCount = esp.requirements?.length || esp.requirementsCount;
                  const catBadge = CATEGORY_LABELS[esp.category] || { label: esp.category, color: 'bg-slate-100 text-slate-700' };
                  return (
                    <div
                      key={esp.id}
                      className="p-3.5 bg-slate-50 hover:bg-slate-100/70 transition-colors rounded-lg border border-slate-200 flex flex-col gap-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-900 text-xs">{esp.title}</span>
                            <span className={`text-[10px] px-2 py-0.5 rounded border font-semibold ${catBadge.color}`}>
                              {catBadge.label}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                            <span className="text-emerald-900 font-semibold flex items-center gap-1">
                              <ListChecks className="w-3 h-3" />
                              {reqCount} requisitos de conclusão
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => openEditSpecialtyModal(esp)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-900 bg-white border border-emerald-200 hover:bg-emerald-50 rounded shadow-xs"
                            title="Editar medalha e lista de requisitos de conclusão"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Editar</span>
                          </button>
                          <button
                            onClick={() => handleDeleteSpecialty(esp.id, esp.title)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded shadow-xs transition-colors"
                            title="Remover medalha"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remover</span>
                          </button>
                        </div>
                      </div>

                      {/* Pré-visualização resumida dos requisitos */}
                      {esp.requirements && esp.requirements.length > 0 && (
                        <div className="pt-2 border-t border-slate-200/60 text-[11px] text-slate-600">
                          <span className="font-semibold text-slate-700 block mb-1">
                            Requisitos ({esp.requirements.length}):
                          </span>
                          <ol className="list-decimal list-inside space-y-0.5 pl-1 text-[10px] text-slate-500">
                            {esp.requirements.slice(0, 3).map((r, i) => (
                              <li key={i} className="truncate">
                                {r}
                              </li>
                            ))}
                            {esp.requirements.length > 3 && (
                              <li className="list-none text-[10px] text-emerald-800 font-semibold">
                                + {esp.requirements.length - 3} outros requisitos...
                              </li>
                            )}
                          </ol>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : activeTab !== 'manage_catalog' ? (
        /* Grid Principal de Progresso */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Coluna da Esquerda: Separação Ativos vs Histórico */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden h-fit">
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  {progressStageFilter === 'ativos'
                    ? `Em Formação (${activeStageList.length})`
                    : `Histórico Homologado (${historyStageList.length})`}
                </h3>
                {canManageTrainingCatalog && (
                  <button
                    onClick={() => setActiveTab('manage_catalog')}
                    className="text-[11px] font-semibold text-blue-900 hover:underline flex items-center gap-1 whitespace-nowrap shrink-0"
                    title="Configurar nomes e requisitos"
                  >
                    <Settings className="w-3 h-3" />
                    <span>Gerir Catálogo</span>
                  </button>
                )}
              </div>

              {/* Segmentação Ativos vs Histórico */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-lg text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setProgressStageFilter('ativos');
                    setSelectedProgressId('');
                  }}
                  className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    progressStageFilter === 'ativos'
                      ? 'bg-white text-blue-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Clock className="w-3 h-3 shrink-0" />
                  <span className="tabular-nums">Ativos ({activeStageList.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProgressStageFilter('historico');
                    setSelectedProgressId('');
                  }}
                  className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    progressStageFilter === 'historico'
                      ? 'bg-white text-emerald-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <History className="w-3 h-3 shrink-0" />
                  <span className="tabular-nums">Histórico ({historyStageList.length})</span>
                </button>
              </div>

              {/* Pesquisa rápida */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={progressSearch}
                  onChange={(e) => setProgressSearch(e.target.value)}
                  placeholder="Filtrar por membro ou título..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-900"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
              {activeList.map((item) => {
                const member = state.members.find((m) => m.id === item.memberId);
                const totalReqs = item.totalRequirements > 0 ? item.totalRequirements : 1;
                const pct = Math.min(100, Math.round((item.completedRequirements.length / totalReqs) * 100));
                const isSelected = currentItem?.id === item.id;

                return (
                  <button
                    key={item.id}
                    onClick={() => setSelectedProgressId(item.id)}
                    className={`w-full text-left p-4 transition-colors flex items-start justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/80 ring-1 ring-inset ring-blue-200'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1 pr-2">
                      <h4 className="text-xs font-bold text-slate-900 truncate">
                        {member?.fullName || item.memberId}
                      </h4>
                      <p className="text-[11px] text-blue-900 font-semibold mt-0.5 truncate">
                        {item.targetTitle}
                      </p>
                      <div className="text-[10px] text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap tabular-nums">
                        <span>{pct}% concluído</span>
                        <span aria-hidden="true">·</span>
                        {item.finalAuthorizedApproval ? (
                          <span className="text-emerald-700 font-bold">
                            Homologado{item.approvedAt ? ` · ${formatDateAO(item.approvedAt)}` : ''}
                          </span>
                        ) : pct >= 100 ? (
                          <span className="text-blue-800 font-semibold">Pronto p/ Validação</span>
                        ) : (
                          <span className="text-amber-700 font-medium">Em Curso</span>
                        )}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 mt-1 shrink-0" />
                  </button>
                );
              })}

              {activeList.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-500 space-y-1">
                  <p className="font-semibold text-slate-700">
                    {progressStageFilter === 'ativos'
                      ? 'Nenhum registo ativo em curso.'
                      : 'Nenhum registo concluído no histórico.'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {progressStageFilter === 'ativos'
                      ? 'Inscreva membros individualmente ou em lote para iniciar o acompanhamento.'
                      : 'As investiduras autorizadas pela Direção aparecem automaticamente aqui.'}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Coluna da Direita: Caderneta de Requisitos */}
          {currentItem ? (
            <div className="lg:col-span-2 space-y-4">
              {(() => {
                const member = state.members.find((m) => m.id === currentItem.memberId);
                const classObj = currentItem.type === 'classe'
                  ? (state.classes.find((c) => c.id === currentItem.targetId || c.code === currentItem.targetId || c.title?.toLowerCase() === currentItem.targetTitle?.toLowerCase()) || null)
                  : null;
                const specObj = currentItem.type === 'especialidade'
                  ? (state.specialties.find((s) => s.id === currentItem.targetId || s.code === currentItem.targetId || s.title?.toLowerCase() === currentItem.targetTitle?.toLowerCase()) || null)
                  : null;
                const targetRequirements = (currentItem.type === 'classe' ? classObj?.requirements : specObj?.requirements) || [];
                const totalReqs = Math.max(currentItem.totalRequirements, targetRequirements.length || 0);
                const pct =
                  totalReqs > 0
                    ? Math.min(100, Math.round((currentItem.completedRequirements.length / totalReqs) * 100))
                    : 0;

                return (
                  <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-blue-900 tracking-wider">
                          Caderneta Oficial de Formação
                        </span>
                        <h2 className="text-lg font-black text-slate-900 mt-0.5">
                          {member?.fullName} ({currentItem.targetTitle})
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Instrutor Responsável: {currentItem.instructorName || 'Instrução do Clube'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="text-right">
                          <div className="text-2xl font-black text-blue-900">{pct}%</div>
                          <div className="text-[10px] text-slate-500">
                            {currentItem.completedRequirements.length} de {totalReqs} requisitos
                          </div>
                        </div>

                        {(currentUser.role === 'diretor' || currentUser.role === 'admin_tecnico' || can('training', 'APPROVE')) && (
                          <button
                            type="button"
                            onClick={() =>
                              setProgressToDelete({
                                id: currentItem.id,
                                memberName: member?.fullName || 'o membro',
                                targetTitle: currentItem.targetTitle,
                              })
                            }
                            className="p-2 text-rose-600 hover:text-white hover:bg-rose-700 bg-rose-50 border border-rose-200 rounded-lg transition-colors ml-2"
                            title="Desmatricular / Retirar membro do Módulo ou Medalha (Apenas Diretor)"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Barra de Progresso Visual */}
                    <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                      <div
                        className="bg-blue-900 h-full rounded-full transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    {/* Checklist de Requisitos Curriculares Personalizados */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                          Grelha de Requisitos de Conclusão Obrigatórios
                        </h3>
                        {canManageTrainingCatalog && (
                          <button
                            type="button"
                            onClick={() => {
                              if (currentItem.type === 'classe') {
                                const targetCls: TrainingClass = classObj || state.classes.find(c => c.id === currentItem.targetId || c.title?.toLowerCase() === currentItem.targetTitle?.toLowerCase()) || {
                                  id: currentItem.targetId || `CLS-${Date.now()}`,
                                  title: currentItem.targetTitle || 'Módulo Oficial',
                                  code: currentItem.targetId || 'CLS',
                                  minimumAge: 10,
                                  requirementsCount: currentItem.totalRequirements || 8,
                                  requirements: Array.from({ length: currentItem.totalRequirements || 8 }, (_, i) => `Requisito Oficial #${i + 1}: Demonstração prática e curricular`),
                                  active: true,
                                };
                                openEditClassModal(targetCls);
                              } else {
                                const targetSpec: SpecialtyHonor = specObj || state.specialties.find(s => s.id === currentItem.targetId || s.title?.toLowerCase() === currentItem.targetTitle?.toLowerCase()) || {
                                  id: currentItem.targetId || `ESP-${Date.now()}`,
                                  title: currentItem.targetTitle || 'Medalha Oficial',
                                  code: currentItem.targetId || 'ESP',
                                  category: 'natureza' as SpecialtyHonor['category'],
                                  requirementsCount: currentItem.totalRequirements || 6,
                                  requirements: Array.from({ length: currentItem.totalRequirements || 6 }, (_, i) => `Requisito da Medalha #${i + 1}: Demonstração prática e teórica`),
                                  active: true,
                                };
                                openEditSpecialtyModal(targetSpec);
                              }
                            }}
                            className="text-[11px] font-semibold text-blue-900 hover:text-blue-700 hover:underline flex items-center gap-1.5 cursor-pointer bg-blue-50 px-2.5 py-1 rounded-md border border-blue-200 transition-colors shadow-2xs"
                            title="Editar item e lista de requisitos de conclusão"
                          >
                            <Edit2 className="w-3.5 h-3.5 text-blue-900" />
                            <span>Editar Requisitos Desta Formação</span>
                          </button>
                        )}
                      </div>

                      <div className="space-y-2">
                        {Array.from({ length: totalReqs }).map((_, idx) => {
                          const reqNumber = idx + 1;
                          const isDone = currentItem.completedRequirements.includes(reqNumber);
                          const reqDescription =
                            targetRequirements[idx] ||
                            `Requisito Oficial #${reqNumber}: Demonstração prática e curricular avaliada pelo Instrutor`;

                          const canEditProgress =
                            can('training', 'EDIT') ||
                            currentUser.role === 'diretor' ||
                            currentUser.role === 'instrutor' ||
                            currentUser.role === 'admin_tecnico';

                          return (
                            <div
                              key={reqNumber}
                              onClick={() => canEditProgress && handleRequirementToggle(currentItem.id, reqNumber)}
                              className={`p-3 rounded-lg border text-xs flex items-center justify-between cursor-pointer transition-colors ${
                                isDone
                                  ? 'bg-blue-50/70 border-blue-200 text-blue-950 font-medium'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <span
                                  className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 mt-0.5 ${
                                    isDone
                                      ? 'bg-blue-900 text-white'
                                      : 'bg-white border border-slate-300 text-slate-700'
                                  }`}
                                >
                                  {isDone ? <Check className="w-3.5 h-3.5" /> : reqNumber}
                                </span>
                                <div className="space-y-0.5">
                                  <span className="block leading-relaxed">{reqDescription}</span>
                                </div>
                              </div>

                              <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded ml-2 shrink-0 ${
                                  isDone
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {isDone ? 'Concluído' : 'Pendente'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Validação Final de Investidura (Diretor e Instrutor) */}
                    <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          Aprovação Institucional de Investidura
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Homologação e concessão oficial de investidura pelo Diretor ou Instrutor.
                        </p>
                      </div>

                      {currentItem.finalAuthorizedApproval ? (
                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
                            <ShieldCheck className="w-4 h-4 text-emerald-600" />
                            <span>Aprovado para Investidura</span>
                          </div>
                          {canApproveInvestiture && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = revokeTrainingApproval(currentItem.id);
                                if (res.success) {
                                  showFeedback('success', `Aprovação de investidura reaberta para reavaliação de ${currentItem.targetTitle}.`);
                                } else {
                                  showFeedback('error', res.error || 'Erro ao reabrir investidura.');
                                }
                              }}
                              className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 underline cursor-pointer"
                              title="Reabrir investidura para edição ou reavaliação"
                            >
                              Reabrir / Revogar
                            </button>
                          )}
                        </div>
                      ) : canApproveInvestiture ? (
                        <button
                          type="button"
                          onClick={() => {
                            const res = approveFinalTraining(currentItem.id);
                            if (res.success) {
                              showFeedback('success', `Investidura final autorizada com sucesso para ${currentItem.targetTitle}!`);
                            } else {
                              showFeedback('error', res.error || 'Erro ao aprovar investidura.');
                            }
                          }}
                          className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5 transition-colors"
                        >
                          <ShieldCheck className="w-4 h-4 text-emerald-400" />
                          <span>Autorizar Investidura Final</span>
                        </button>
                      ) : (
                        <span className="text-xs text-amber-800 font-semibold">
                          Aguardando Validação da Direção / Instrutor
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* MODAL 1: Inscrever Membro */}
      <Modal
        isOpen={isEnrollModalOpen}
        onClose={() => setIsEnrollModalOpen(false)}
        title="Inscrever Membro em Formação"
        description="Associe o membro ao módulo formativo ou medalha de aptidão."
        maxWidth="md"
      >
        <form onSubmit={handleEnrollSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-700 font-semibold mb-1">Membro</label>
            <select
              value={enrollForm.memberId}
              onChange={(e) => setEnrollForm({ ...enrollForm, memberId: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
            >
              {state.members
                .filter((m) => m.status === 'ativo')
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.manualNumber})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Tipo</label>
            <select
              value={enrollForm.type}
              onChange={(e) =>
                setEnrollForm({
                  ...enrollForm,
                  type: e.target.value as 'classe' | 'especialidade',
                  targetId:
                    (e.target.value === 'classe' ? state.classes[0]?.id : state.specialties[0]?.id) || '',
                })
              }
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
            >
              <option value="classe">Módulo</option>
              <option value="especialidade">Medalha</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">
              {enrollForm.type === 'classe' ? 'Módulo' : 'Medalha'}
            </label>
            <select
              value={enrollForm.targetId}
              onChange={(e) => setEnrollForm({ ...enrollForm, targetId: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
            >
              {enrollForm.type === 'classe'
                ? state.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} (A partir dos {c.minimumAge} anos · {c.requirements?.length || c.requirementsCount} reqs)
                    </option>
                  ))
                : state.specialties.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({CATEGORY_LABELS[s.category]?.label || s.category} · {s.requirements?.length || s.requirementsCount} reqs)
                    </option>
                  ))}
            </select>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsEnrollModalOpen(false)}
              className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded shadow-xs"
            >
              Confirmar Matrícula de Formação
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL 2: Criar Novo Módulo (com Requisitos de Conclusão) */}
      <Modal
        isOpen={isNewClassModalOpen}
        onClose={() => setIsNewClassModalOpen(false)}
        title="Criar Novo Módulo"
        description="O Diretor e o Instrutor podem definir o título, idade mínima e todos os requisitos de conclusão."
        maxWidth="lg"
      >
        <form onSubmit={handleCreateClass} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-slate-700 font-semibold mb-1">Título Oficial do Módulo</label>
              <input
                type="text"
                placeholder="Ex: Módulo de Liderança Master"
                value={newClassForm.title}
                onChange={(e) => setNewClassForm({ ...newClassForm, title: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>
          </div>

          {/* Gestão Dinâmica dos Requisitos de Conclusão */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <label className="block text-slate-800 font-bold">
                  Requisitos de Conclusão Obrigatórios ({newClassForm.requirements.length})
                </label>
                <p className="text-[11px] text-slate-500">
                  Adicione e edite os itens que o membro deve concluir para obter a investidura oficial neste módulo.
                </p>
              </div>
            </div>

            {/* Lista dos Requisitos */}
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {newClassForm.requirements.map((req, index) => (
                <div key={index} className="flex items-center gap-2 bg-slate-50 p-2 rounded border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-blue-900 text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                    {index + 1}
                  </span>
                  <input
                    type="text"
                    value={req}
                    onChange={(e) => {
                      const updated = [...newClassForm.requirements];
                      updated[index] = e.target.value;
                      setNewClassForm({ ...newClassForm, requirements: updated });
                    }}
                    className="flex-1 p-1.5 text-xs bg-white border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                    placeholder={`Descrição do requisito #${index + 1}`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const updated = newClassForm.requirements.filter((_, i) => i !== index);
                      setNewClassForm({ ...newClassForm, requirements: updated });
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors shrink-0"
                    title="Remover requisito"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Adicionar Novo Requisito */}
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                placeholder="Digitar novo requisito de conclusão..."
                value={newClassForm.newReqInput}
                onChange={(e) => setNewClassForm({ ...newClassForm, newReqInput: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (newClassForm.newReqInput.trim()) {
                      setNewClassForm({
                        ...newClassForm,
                        requirements: [...newClassForm.requirements, newClassForm.newReqInput.trim()],
                        newReqInput: '',
                      });
                    }
                  }
                }}
                className="flex-1 p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (newClassForm.newReqInput.trim()) {
                    setNewClassForm({
                      ...newClassForm,
                      requirements: [...newClassForm.requirements, newClassForm.newReqInput.trim()],
                      newReqInput: '',
                    });
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded shadow-xs shrink-0"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Adicionar Requisito</span>
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsNewClassModalOpen(false)}
              className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded shadow-xs flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Gravar Novo Módulo Oficial</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL 3: Editar Módulo e Requisitos */}
      <Modal
        isOpen={Boolean(editingClass)}
        onClose={() => setEditingClass(null)}
        title={`Editar ${editingClass?.title || 'Módulo Oficial'}`}
        description="Altere a nomenclatura, idade mínima e a lista completa de requisitos de conclusão."
        maxWidth="lg"
      >
        <form onSubmit={handleUpdateClass} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Título do Módulo</label>
              <input
                type="text"
                value={classTitleInput}
                onChange={(e) => setClassTitleInput(e.target.value)}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Idade Mínima Obrigatória</label>
            <input
              type="number"
              min="3"
              max="99"
              value={classMinAgeInput}
              onChange={(e) => setClassMinAgeInput(Number(e.target.value))}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
              required
            />
          </div>

          {/* Gestão Dinâmica dos Requisitos de Conclusão */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <label className="block text-slate-800 font-bold">
                  Requisitos de Conclusão Obrigatórios ({classRequirementsInput.length})
                </label>
                <p className="text-[11px] text-slate-500">
                  Edite, adicione ou remova requisitos de conclusão deste módulo curricular.
                </p>
              </div>
            </div>

            {/* Lista dos Requisitos */}
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {classRequirementsInput.map((req, index) => (
                <div key={index} className="flex items-center gap-2 bg-slate-50 p-2 rounded border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-blue-900 text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                    {index + 1}
                  </span>
                  <input
                    type="text"
                    value={req}
                    onChange={(e) => {
                      const updated = [...classRequirementsInput];
                      updated[index] = e.target.value;
                      setClassRequirementsInput(updated);
                    }}
                    className="flex-1 p-1.5 text-xs bg-white border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                    placeholder={`Descrição do requisito #${index + 1}`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const updated = classRequirementsInput.filter((_, i) => i !== index);
                      setClassRequirementsInput(updated);
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors shrink-0"
                    title="Remover requisito"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Adicionar Novo Requisito */}
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                placeholder="Adicionar novo requisito de conclusão..."
                value={classNewReqInput}
                onChange={(e) => setClassNewReqInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (classNewReqInput.trim()) {
                      setClassRequirementsInput([...classRequirementsInput, classNewReqInput.trim()]);
                      setClassNewReqInput('');
                    }
                  }
                }}
                className="flex-1 p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (classNewReqInput.trim()) {
                    setClassRequirementsInput([...classRequirementsInput, classNewReqInput.trim()]);
                    setClassNewReqInput('');
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded shadow-xs shrink-0"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Adicionar Requisito</span>
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setEditingClass(null)}
              className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded shadow-xs flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Guardar Alterações do Módulo</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL 4: Criar Nova Medalha (com Requisitos de Conclusão) */}
      <Modal
        isOpen={isNewSpecialtyModalOpen}
        onClose={() => setIsNewSpecialtyModalOpen(false)}
        title="Criar Nova Medalha / Formação"
        description="O Diretor e o Instrutor podem definir o título, categoria e todos os requisitos de conclusão."
        maxWidth="lg"
      >
        <form onSubmit={handleCreateSpecialty} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-slate-700 font-semibold mb-1">Título da Medalha</label>
              <input
                type="text"
                placeholder="Ex: Primeiros Socorros Avançado"
                value={newSpecialtyForm.title}
                onChange={(e) => setNewSpecialtyForm({ ...newSpecialtyForm, title: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>
          </div>

          {/* Gestão Dinâmica dos Requisitos de Conclusão */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <label className="block text-slate-800 font-bold">
                  Requisitos de Conclusão da Medalha ({newSpecialtyForm.requirements.length})
                </label>
                <p className="text-[11px] text-slate-500">
                  Defina os critérios e tarefas que o candidato deve executar e comprovar perante o Instrutor.
                </p>
              </div>
            </div>

            {/* Lista dos Requisitos */}
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {newSpecialtyForm.requirements.map((req, index) => (
                <div key={index} className="flex items-center gap-2 bg-slate-50 p-2 rounded border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-emerald-800 text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                    {index + 1}
                  </span>
                  <input
                    type="text"
                    value={req}
                    onChange={(e) => {
                      const updated = [...newSpecialtyForm.requirements];
                      updated[index] = e.target.value;
                      setNewSpecialtyForm({ ...newSpecialtyForm, requirements: updated });
                    }}
                    className="flex-1 p-1.5 text-xs bg-white border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                    placeholder={`Requisito #${index + 1}`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const updated = newSpecialtyForm.requirements.filter((_, i) => i !== index);
                      setNewSpecialtyForm({ ...newSpecialtyForm, requirements: updated });
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors shrink-0"
                    title="Remover requisito"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Adicionar Novo Requisito */}
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                placeholder="Digitar novo requisito da medalha..."
                value={newSpecialtyForm.newReqInput}
                onChange={(e) => setNewSpecialtyForm({ ...newSpecialtyForm, newReqInput: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (newSpecialtyForm.newReqInput.trim()) {
                      setNewSpecialtyForm({
                        ...newSpecialtyForm,
                        requirements: [...newSpecialtyForm.requirements, newSpecialtyForm.newReqInput.trim()],
                        newReqInput: '',
                      });
                    }
                  }
                }}
                className="flex-1 p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (newSpecialtyForm.newReqInput.trim()) {
                    setNewSpecialtyForm({
                      ...newSpecialtyForm,
                      requirements: [...newSpecialtyForm.requirements, newSpecialtyForm.newReqInput.trim()],
                      newReqInput: '',
                    });
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-700 rounded shadow-xs shrink-0"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Adicionar Requisito</span>
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsNewSpecialtyModalOpen(false)}
              className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 font-semibold text-white bg-emerald-800 hover:bg-emerald-700 rounded shadow-xs flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Gravar Nova Medalha</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL 5: Editar Medalha / Formação e Requisitos */}
      <Modal
        isOpen={Boolean(editingSpecialty)}
        onClose={() => setEditingSpecialty(null)}
        title={`Editar ${editingSpecialty?.title || 'Medalha'}`}
        description="Atualize o nome, categoria e todos os requisitos de conclusão."
        maxWidth="lg"
      >
        <form onSubmit={handleUpdateSpecialty} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Título da Medalha</label>
              <input
                type="text"
                value={specialtyTitleInput}
                onChange={(e) => setSpecialtyTitleInput(e.target.value)}
                className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Categoria</label>
            <select
              value={specialtyCategoryInput}
              onChange={(e) => setSpecialtyCategoryInput(e.target.value as SpecialtyHonor['category'])}
              className="w-full p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
            >
              <option value="natureza">Estudos da Natureza</option>
              <option value="habilidades">Habilidades Manuais e Técnicas</option>
              <option value="saude">Saúde e Ciência</option>
              <option value="artes">Artes e Atividades Domésticas</option>
              <option value="espiritual">Atividades Espirituais e Missionárias</option>
              <option value="adra">ADRA / Serviço Comunitário</option>
            </select>
          </div>

          {/* Gestão Dinâmica dos Requisitos de Conclusão */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <label className="block text-slate-800 font-bold">
                  Requisitos de Conclusão ({specialtyRequirementsInput.length})
                </label>
                <p className="text-[11px] text-slate-500">
                  Edite, adicione ou remova requisitos para aprovação desta medalha.
                </p>
              </div>
            </div>

            {/* Lista dos Requisitos */}
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {specialtyRequirementsInput.map((req, index) => (
                <div key={index} className="flex items-center gap-2 bg-slate-50 p-2 rounded border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-emerald-800 text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                    {index + 1}
                  </span>
                  <input
                    type="text"
                    value={req}
                    onChange={(e) => {
                      const updated = [...specialtyRequirementsInput];
                      updated[index] = e.target.value;
                      setSpecialtyRequirementsInput(updated);
                    }}
                    className="flex-1 p-1.5 text-xs bg-white border border-slate-200 rounded focus:ring-1 focus:ring-blue-900"
                    placeholder={`Requisito #${index + 1}`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const updated = specialtyRequirementsInput.filter((_, i) => i !== index);
                      setSpecialtyRequirementsInput(updated);
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors shrink-0"
                    title="Remover requisito"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Adicionar Novo Requisito */}
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                placeholder="Digitar novo requisito da medalha..."
                value={specialtyNewReqInput}
                onChange={(e) => setSpecialtyNewReqInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (specialtyNewReqInput.trim()) {
                      setSpecialtyRequirementsInput([...specialtyRequirementsInput, specialtyNewReqInput.trim()]);
                      setSpecialtyNewReqInput('');
                    }
                  }
                }}
                className="flex-1 p-2 border border-slate-200 rounded focus:ring-1 focus:ring-blue-900 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (specialtyNewReqInput.trim()) {
                    setSpecialtyRequirementsInput([...specialtyRequirementsInput, specialtyNewReqInput.trim()]);
                    setSpecialtyNewReqInput('');
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-700 rounded shadow-xs shrink-0"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Adicionar Requisito</span>
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setEditingSpecialty(null)}
              className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 font-semibold text-white bg-emerald-800 hover:bg-emerald-700 rounded shadow-xs flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Guardar Alterações da Medalha</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: Confirmação de Eliminação Segura */}
      {deleteTarget && (
        <Modal
          isOpen={!!deleteTarget}
          onClose={() => setDeleteTarget(null)}
          title={`Eliminar ${deleteTarget.type === 'classe' ? 'Módulo' : 'Medalha'}`}
          description={`Tem a certeza que deseja remover "${deleteTarget.title}" do catálogo oficial?`}
          maxWidth="sm"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 leading-relaxed">
              Esta ação eliminará permanentemente {deleteTarget.type === 'classe' ? 'este módulo' : 'esta medalha'} do catálogo e cancelará quaisquer registos de formação associados que ainda não foram homologados.
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3 py-1.5 rounded border border-slate-200 text-slate-700 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDeleteAction}
                className="px-3.5 py-1.5 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold shadow-xs"
              >
                Sim, Eliminar Definitivamente
              </button>
            </div>
          </div>
        </Modal>
      )}

      {progressToDelete && (
        <Modal
          isOpen={Boolean(progressToDelete)}
          onClose={() => setProgressToDelete(null)}
          title="Desmatricular Membro da Formação"
          description="Esta operação remove o registo de inscrição e progresso nesta formação."
          maxWidth="sm"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900 leading-relaxed">
              Tem a certeza que deseja retirar / desmatricular <strong>{progressToDelete.memberName}</strong> de <strong>{progressToDelete.targetTitle}</strong>?
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setProgressToDelete(null)}
                className="px-3 py-1.5 rounded border border-slate-200 text-slate-700 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = deleteTrainingProgress(progressToDelete.id);
                  if (res.success) {
                    setSelectedProgressId('');
                    showFeedback('success', 'Membro desmatriculado da formação com sucesso.');
                  } else {
                    showFeedback('error', res.error || 'Erro ao desmatricular membro.');
                  }
                  setProgressToDelete(null);
                }}
                className="px-3.5 py-1.5 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold shadow-xs"
              >
                Sim, Desmatricular
              </button>
            </div>
          </div>
        </Modal>
      )}
      {/* MODAL: Chamada Curricular / Conclusão em Lote */}
      <Modal
        isOpen={isBatchReqModalOpen}
        onClose={() => setIsBatchReqModalOpen(false)}
        title="Chamada Curricular / Conclusão em Lote"
        description="Aplique o cumprimento ou reabertura de um requisito oficial a vários membros ou equipas de uma só vez."
        maxWidth="2xl"
      >
        <form onSubmit={handleBatchReqSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tipo Curricular</label>
              <select
                value={batchReqType}
                onChange={(e) => {
                  const nextType = e.target.value as 'classe' | 'especialidade';
                  const firstTarget =
                    nextType === 'classe' ? state.classes[0]?.id || '' : state.specialties[0]?.id || '';
                  setBatchReqType(nextType);
                  setBatchReqTargetId(firstTarget);
                  setBatchReqNumber(1);
                  setBatchReqSelectedIds([]);
                }}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="classe">Módulo Oficial</option>
                <option value="especialidade">Medalha</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {batchReqType === 'classe' ? 'Módulo' : 'Medalha'}
              </label>
              <select
                value={batchReqTargetId}
                onChange={(e) => {
                  setBatchReqTargetId(e.target.value);
                  setBatchReqNumber(1);
                  setBatchReqSelectedIds([]);
                }}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
              >
                {batchCatalogItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Requisito a Registar</label>
              <select
                value={effectiveBatchReqNumber}
                onChange={(e) => {
                  setBatchReqNumber(Number(e.target.value));
                  setBatchReqSelectedIds([]);
                }}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
              >
                {batchRequirementsList.map((desc, idx) => {
                  const num = idx + 1;
                  return (
                    <option key={num} value={num}>
                      #{num} — {desc}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Ação</label>
              <select
                value={batchReqAction}
                onChange={(e) => {
                  setBatchReqAction(e.target.value as 'complete' | 'uncomplete');
                  setBatchReqSelectedIds([]);
                }}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="complete">Marcar Concluído</option>
                <option value="uncomplete">Reabrir (Pendente)</option>
              </select>
            </div>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={batchReqTeamFilter}
                onChange={(e) => {
                  setBatchReqTeamFilter(e.target.value);
                  setBatchReqSelectedIds([]);
                }}
                className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-slate-700"
              >
                <option value="todas">Todas as equipas</option>
                {state.settings.units.map((u) => (
                  <option key={u.id} value={u.name}>
                    {u.name}
                  </option>
                ))}
              </select>

              {batchReqAction === 'complete' && (
                <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={batchReqOnlyPending}
                    onChange={(e) => {
                      setBatchReqOnlyPending(e.target.checked);
                      setBatchReqSelectedIds([]);
                    }}
                    className="rounded border-slate-300 text-blue-900"
                  />
                  <span>Apenas pendentes neste requisito</span>
                </label>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setBatchReqSelectedIds(batchFilteredCandidates.map((c) => c.progress.id))}
                className="px-2.5 py-1 font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded border border-blue-200 cursor-pointer"
              >
                Selecionar Todos ({batchFilteredCandidates.length})
              </button>
              <button
                type="button"
                onClick={() => setBatchReqSelectedIds([])}
                className="px-2.5 py-1 font-semibold text-slate-600 bg-white hover:bg-slate-100 rounded border border-slate-200 cursor-pointer"
              >
                Limpar
              </button>
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg max-h-60 overflow-y-auto divide-y divide-slate-100">
            {batchFilteredCandidates.length === 0 ? (
              <div className="p-6 text-center text-slate-500">
                Nenhum membro inscrito corresponde aos filtros selecionados.
              </div>
            ) : (
              batchFilteredCandidates.map(({ progress, member, teamLabel, isAlreadyDone }) => {
                const checked = batchReqSelectedIds.includes(progress.id);
                return (
                  <label
                    key={progress.id}
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      checked ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setBatchReqSelectedIds((prev) =>
                            prev.includes(progress.id)
                              ? prev.filter((id) => id !== progress.id)
                              : [...prev, progress.id]
                          )
                        }
                        className="rounded border-slate-300 text-blue-900 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{member.fullName}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          Nº {member.manualNumber} · {teamLabel} · {progress.completedRequirements.length}/{progress.totalRequirements} reqs
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        isAlreadyDone ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {isAlreadyDone ? 'Já concluído' : 'Pendente'}
                    </span>
                  </label>
                );
              })
            )}
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Nota / Observação da Sessão (Opcional)
            </label>
            <input
              type="text"
              value={batchReqNotes}
              onChange={(e) => setBatchReqNotes(e.target.value)}
              placeholder="Ex.: Aula prática de instrução — Sábado"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500 font-medium tabular-nums">
              {batchReqSelectedIds.length} membro(s) selecionado(s)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsBatchReqModalOpen(false)}
                className="px-3.5 py-2 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={batchReqSelectedIds.length === 0}
                className="px-4 py-2 font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-xs cursor-pointer"
              >
                {batchReqAction === 'complete' ? 'Confirmar Conclusão em Lote' : 'Reabrir em Lote'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* MODAL: Inscrição em Lote por Equipa ou por Seleção */}
      <Modal
        isOpen={isBatchEnrollModalOpen}
        onClose={() => setIsBatchEnrollModalOpen(false)}
        title="Inscrição em Lote — Módulos e Medalhas"
        description="Matricule toda uma equipa ou selecione vários membros de uma só vez sem duplicar registos já existentes."
        maxWidth="2xl"
      >
        <form onSubmit={handleBatchEnrollSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tipo Curricular</label>
              <select
                value={batchEnrollType}
                onChange={(e) => {
                  const nextType = e.target.value as 'classe' | 'especialidade';
                  const firstId =
                    nextType === 'classe' ? state.classes[0]?.id || '' : state.specialties[0]?.id || '';
                  setBatchEnrollType(nextType);
                  setBatchEnrollTargetId(firstId);
                  setBatchEnrollSelectedIds([]);
                }}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="classe">Módulo Oficial</option>
                <option value="especialidade">Medalha</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {batchEnrollType === 'classe' ? 'Selecionar Módulo *' : 'Selecionar Medalha *'}
              </label>
              <select
                value={batchEnrollTargetId}
                onChange={(e) => {
                  setBatchEnrollTargetId(e.target.value);
                  setBatchEnrollSelectedIds([]);
                }}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                required
              >
                {batchEnrollCatalogItems.length === 0 ? (
                  <option value="">Sem itens disponíveis</option>
                ) : (
                  batchEnrollCatalogItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title} ({item.requirements?.length || item.requirementsCount} reqs)
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Instrutor Responsável</label>
              <select
                value={batchEnrollInstructorId}
                onChange={(e) => setBatchEnrollInstructorId(e.target.value)}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Instrutor padrão ({currentUser.role === 'admin_tecnico' ? 'Instrução do Clube' : currentUser.name})</option>
                {eligibleInstructors.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Modo de Seleção: Por Equipa vs Seleção Múltipla */}
          <div className="space-y-2">
            <label className="block font-semibold text-slate-700">Modo de Seleção</label>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setBatchEnrollScope('unit')}
                className={`px-3 py-2 rounded-md font-semibold transition-colors cursor-pointer ${
                  batchEnrollScope === 'unit'
                    ? 'bg-white text-blue-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Por Equipa Completa
              </button>
              <button
                type="button"
                onClick={() => setBatchEnrollScope('manual')}
                className={`px-3 py-2 rounded-md font-semibold transition-colors cursor-pointer ${
                  batchEnrollScope === 'manual'
                    ? 'bg-white text-blue-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Por Seleção Múltipla
              </button>
            </div>
          </div>

          {batchEnrollScope === 'unit' ? (
            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Equipa *</label>
                <select
                  value={batchEnrollUnitName}
                  onChange={(e) => setBatchEnrollUnitName(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">-- Selecione a equipa --</option>
                  {state.settings.units.map((u) => (
                    <option key={u.id} value={u.name}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="border border-slate-200 rounded-lg max-h-56 overflow-y-auto divide-y divide-slate-100">
                {!batchEnrollUnitName ? (
                  <div className="p-5 text-center text-slate-500">
                    Selecione uma equipa acima para pré-visualizar os membros ativos elegíveis.
                  </div>
                ) : batchEnrollTeamMembers.length === 0 ? (
                  <div className="p-5 text-center text-slate-500">
                    Esta equipa não possui membros ativos registados neste momento.
                  </div>
                ) : (
                  batchEnrollTeamMembers.map((m) => {
                    const isEnrolled = alreadyEnrolledInBatchTargetIds.has(m.id);
                    return (
                      <div
                        key={m.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{m.fullName}</p>
                          <p className="text-[11px] text-slate-500 font-mono">
                            Nº {m.manualNumber} · {m.category}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            isEnrolled ? 'text-slate-400' : 'text-emerald-700'
                          }`}
                        >
                          {isEnrolled ? 'Já inscrito (ignorado)' : 'Será inscrito'}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 flex-1">
                  <div className="relative flex-1 min-w-[160px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={batchEnrollSearch}
                      onChange={(e) => setBatchEnrollSearch(e.target.value)}
                      placeholder="Pesquisar membro..."
                      className="w-full pl-8 pr-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                  <select
                    value={batchEnrollTeamFilter}
                    onChange={(e) => setBatchEnrollTeamFilter(e.target.value)}
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-slate-700"
                  >
                    <option value="todas">Todas as equipas</option>
                    {state.settings.units.map((u) => (
                      <option key={u.id} value={u.name}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const availableIds = batchEnrollManualCandidates
                        .filter((m) => !alreadyEnrolledInBatchTargetIds.has(m.id))
                        .map((m) => m.id);
                      setBatchEnrollSelectedIds((prev) =>
                        Array.from(new Set([...prev, ...availableIds]))
                      );
                    }}
                    className="px-2.5 py-1 font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded border border-blue-200 cursor-pointer"
                  >
                    Selecionar Filtrados
                  </button>
                  <button
                    type="button"
                    onClick={() => setBatchEnrollSelectedIds([])}
                    className="px-2.5 py-1 font-semibold text-slate-600 bg-white hover:bg-slate-100 rounded border border-slate-200 cursor-pointer"
                  >
                    Limpar
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-lg max-h-56 overflow-y-auto divide-y divide-slate-100">
                {batchEnrollManualCandidates.length === 0 ? (
                  <div className="p-5 text-center text-slate-500">
                    Nenhum membro ativo corresponde aos filtros aplicados.
                  </div>
                ) : (
                  batchEnrollManualCandidates.map((m) => {
                    const isEnrolled = alreadyEnrolledInBatchTargetIds.has(m.id);
                    const checked = !isEnrolled && batchEnrollSelectedIds.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className={`px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                          isEnrolled
                            ? 'bg-slate-50/70 opacity-60 cursor-not-allowed'
                            : checked
                            ? 'bg-blue-50/60 cursor-pointer'
                            : 'hover:bg-slate-50 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            disabled={isEnrolled}
                            checked={checked}
                            onChange={() => {
                              if (isEnrolled) return;
                              setBatchEnrollSelectedIds((prev) =>
                                prev.includes(m.id)
                                  ? prev.filter((id) => id !== m.id)
                                  : [...prev, m.id]
                              );
                            }}
                            className="rounded border-slate-300 text-blue-900 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{m.fullName}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              Nº {m.manualNumber} · {getMemberTeamLabel(m, state.users)} · {m.category}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            isEnrolled ? 'text-slate-500' : 'text-blue-900'
                          }`}
                        >
                          {isEnrolled ? 'Já inscrito' : checked ? 'Selecionado' : 'Disponível'}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-600 font-medium tabular-nums">
              <strong>{resolvedBatchEnrollMemberIds.length}</strong> membro(s) pronto(s) para inscrição
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsBatchEnrollModalOpen(false)}
                className="px-3.5 py-2 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={resolvedBatchEnrollMemberIds.length === 0 || !selectedBatchEnrollItem}
                className="px-4 py-2 font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-xs cursor-pointer"
              >
                Confirmar Inscrição em Lote
              </button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};
