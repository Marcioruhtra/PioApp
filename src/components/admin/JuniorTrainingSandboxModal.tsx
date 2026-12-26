import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  GraduationCap,
  RotateCcw,
  ShieldCheck,
  Wallet,
  Users,
  Briefcase,
  Award,
  Plus,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { JuniorTrainingGrant, JuniorTrainingRoleType } from '../../types';
import { formatKz } from '../../utils/currency';
import {
  JUNIOR_TRAINING_ROLE_META,
  formatRemainingJuniorDuration,
} from '../../utils/juniorTraining';

interface JuniorTrainingSandboxModalProps {
  isOpen: boolean;
  onClose: () => void;
  grants?: JuniorTrainingGrant[];
  initialRoleType?: JuniorTrainingRoleType;
  isPreviewMode?: boolean;
}

interface SandboxEntry {
  id: string;
  label: string;
  detail: string;
  amountInCents?: number;
  done: boolean;
}

const DEFAULT_EXERCISES: Record<JuniorTrainingRoleType, SandboxEntry[]> = {
  tesoureiro: [
    { id: 'SIM-T1', label: 'Emitir recibo de quota semanal', detail: 'Membro fictício #001 · Transferência Multicaixa', amountInCents: 50000, done: false },
    { id: 'SIM-T2', label: 'Conferir comprovativo pendente', detail: 'Referência bancária de teste · 2.000,00 Kz', amountInCents: 200000, done: false },
    { id: 'SIM-T3', label: 'Simular fecho diário de caixa', detail: 'Conferência entre saldo teórico e físico', done: false },
  ],
  secretario: [
    { id: 'SIM-S1', label: 'Triar ficha de inscrição fictícia', detail: 'Verificar B.I., fotografia e encarregado de educação', done: false },
    { id: 'SIM-S2', label: 'Registar rascunho de ata de reunião', detail: 'Preencher presenças, pauta e deliberações de treino', done: false },
    { id: 'SIM-S3', label: 'Validar atualização de contacto', detail: 'Confirmar prefixo telefónico e data de nascimento', done: false },
  ],
  diretor_associado: [
    { id: 'SIM-DA1', label: 'Emitir diretiva operacional para equipa', detail: 'Equipa Exemplo · Preparação de ordem unida', done: false },
    { id: 'SIM-DA2', label: 'Pontuar avaliação de equipa', detail: 'Disciplina, pontualidade e trabalho em equipa', done: false },
    { id: 'SIM-DA3', label: 'Rever lista de atividades do trimestre', detail: 'Validar etapas e tarefas pendentes', done: false },
  ],
  diretor: [
    { id: 'SIM-D1', label: 'Simular aprovação de despesa acima do limite', detail: 'Acampamento fictício · 45.000,00 Kz', amountInCents: 4500000, done: false },
    { id: 'SIM-D2', label: 'Homologar decisão de inscrição condicionada', detail: 'Análise executiva com parecer da Secretaria/Tesouraria', done: false },
    { id: 'SIM-D3', label: 'Rever relatório executivo mensal', detail: 'Assiduidade global, metas financeiras e formação', done: false },
  ],
};

const ROLE_ICON: Record<JuniorTrainingRoleType, React.ComponentType<{ className?: string }>> = {
  tesoureiro: Wallet,
  secretario: Users,
  diretor_associado: Briefcase,
  diretor: Award,
};

export const JuniorTrainingSandboxModal: React.FC<JuniorTrainingSandboxModalProps> = ({
  isOpen,
  onClose,
  grants = [],
  initialRoleType,
  isPreviewMode = false,
}) => {
  const availableRoles = useMemo<JuniorTrainingRoleType[]>(() => {
    if (isPreviewMode && initialRoleType) return [initialRoleType];
    const fromGrants = Array.from(new Set(grants.map((g) => g.roleType)));
    if (fromGrants.length > 0) return fromGrants;
    return initialRoleType ? [initialRoleType] : ['tesoureiro'];
  }, [grants, initialRoleType, isPreviewMode]);

  const [activeRole, setActiveRole] = useState<JuniorTrainingRoleType>(
    initialRoleType && availableRoles.includes(initialRoleType)
      ? initialRoleType
      : availableRoles[0]
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!availableRoles.includes(activeRole)) {
      setActiveRole(availableRoles[0]);
    }
  }, [availableRoles, activeRole]);

  useEffect(() => {
    if (!isOpen || isPreviewMode) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [isOpen, isPreviewMode]);

  const [exercisesByRole, setExercisesByRole] = useState<Record<JuniorTrainingRoleType, SandboxEntry[]>>(
    DEFAULT_EXERCISES
  );
  const [simTitle, setSimTitle] = useState('');
  const [simAmount, setSimAmount] = useState('');

  const activeGrant = grants.find((g) => g.roleType === activeRole);
  const meta = JUNIOR_TRAINING_ROLE_META[activeRole];
  const entries = exercisesByRole[activeRole] || [];
  const completedCount = entries.filter((e) => e.done).length;
  const totalSimAmount = entries
    .filter((e) => e.done && typeof e.amountInCents === 'number')
    .reduce((acc, e) => acc + (e.amountInCents || 0), 0);

  const toggleEntry = (id: string) => {
    setExercisesByRole((prev) => ({
      ...prev,
      [activeRole]: (prev[activeRole] || []).map((entry) =>
        entry.id === id ? { ...entry, done: !entry.done } : entry
      ),
    }));
  };

  const addCustomPractice = (e: React.FormEvent) => {
    e.preventDefault();
    const label = simTitle.trim();
    if (!label) return;
    const numericKz = Number(simAmount.replace(',', '.'));
    const cents =
      Number.isFinite(numericKz) && numericKz > 0 ? Math.round(numericKz * 100) : undefined;
    const newEntry: SandboxEntry = {
      id: `SIM-${Date.now()}`,
      label,
      detail: 'Registo simulado local (não altera dados reais)',
      ...(cents ? { amountInCents: cents } : {}),
      done: true,
    };
    setExercisesByRole((prev) => ({
      ...prev,
      [activeRole]: [newEntry, ...(prev[activeRole] || [])],
    }));
    setSimTitle('');
    setSimAmount('');
  };

  const resetRoleSandbox = () => {
    setExercisesByRole((prev) => ({
      ...prev,
      [activeRole]: DEFAULT_EXERCISES[activeRole],
    }));
  };

  const Icon = ROLE_ICON[activeRole];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isPreviewMode ? `Pré-visualização · ${meta.label}` : `Ambiente de Formação · ${meta.label}`}
      description="Ambiente isolado de simulação. Todas as ações praticadas aqui servem apenas para treino e nunca alteram os dados oficiais do clube."
      maxWidth="lg"
    >
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold">
            <GraduationCap className="w-4 h-4 shrink-0" />
            <span>Simulação segura — zero impacto na contabilidade ou fichas reais</span>
          </div>
          {activeGrant && !isPreviewMode && (
            <span className="inline-flex items-center gap-1 font-mono font-bold tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              Expira em {formatRemainingJuniorDuration(activeGrant.expiresAt, nowMs)}
            </span>
          )}
        </div>

        {availableRoles.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {availableRoles.map((roleType) => {
              const RoleIcon = ROLE_ICON[roleType];
              return (
                <button
                  key={roleType}
                  type="button"
                  onClick={() => setActiveRole(roleType)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    activeRole === roleType
                      ? 'bg-blue-900 text-white border-blue-900'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <RoleIcon className="w-3.5 h-3.5" />
                  <span>{JUNIOR_TRAINING_ROLE_META[roleType].label}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Modo Ativo
            </span>
            <div className="font-bold text-slate-900 dark:text-white mt-1 flex items-center gap-1.5">
              <Icon className="w-4 h-4 text-blue-900 dark:text-blue-400" />
              <span>{meta.label}</span>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Exercícios Concluídos
            </span>
            <div className="font-mono font-black text-lg text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
              {completedCount} / {entries.length}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {activeRole === 'tesoureiro' || activeRole === 'diretor' ? 'Volume Simulado' : 'Estado da Sessão'}
            </span>
            <div className="font-mono font-black text-sm text-blue-900 dark:text-blue-300 mt-1 tabular-nums">
              {activeRole === 'tesoureiro' || activeRole === 'diretor'
                ? formatKz(totalSimAmount)
                : 'Prática Isolada'}
            </div>
          </div>
        </div>

        {/* Checklist Prática */}
        <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Roteiro Prático de Formação
            </span>
            <button
              type="button"
              onClick={resetRoleSandbox}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-blue-900 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Repor Treino</span>
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {entries.map((entry) => (
              <label
                key={entry.id}
                className="flex items-start gap-3 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={entry.done}
                  onChange={() => toggleEntry(entry.id)}
                  className="mt-0.5 h-4 w-4 accent-emerald-600 cursor-pointer"
                />
                <div className="flex-1 min-w-0">
                  <div className={`font-semibold ${entry.done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                    {entry.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {entry.detail}
                    {typeof entry.amountInCents === 'number' && (
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                        {' '}· {formatKz(entry.amountInCents)}
                      </span>
                    )}
                  </div>
                </div>
                {entry.done && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />}
              </label>
            ))}
          </div>
        </div>

        {/* Simulador Rápido */}
        <form onSubmit={addCustomPractice} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-900 dark:text-blue-400" />
            <span>Simular Lançamento / Decisão de Treino</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={simTitle}
              onChange={(e) => setSimTitle(e.target.value)}
              placeholder="ex: Simular aprovação de quota ou ata de treino..."
              className="flex-1 p-2 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-lg text-xs"
            />
            {(activeRole === 'tesoureiro' || activeRole === 'diretor') && (
              <input
                type="text"
                value={simAmount}
                onChange={(e) => setSimAmount(e.target.value)}
                placeholder="Valor Kz (opcional)"
                className="sm:w-36 p-2 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-lg text-xs font-mono"
              />
            )}
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 px-3 py-2 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-lg text-xs cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Simular</span>
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
};
