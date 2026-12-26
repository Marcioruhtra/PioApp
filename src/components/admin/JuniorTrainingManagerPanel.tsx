import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  History,
  PlayCircle,
  Printer,
} from 'lucide-react';
import { useClub } from '../../context/ClubContext';
import { JuniorTrainingGrant, JuniorTrainingRoleType } from '../../types';
import { ROLE_LABELS } from '../../services/permissionService';
import { isInstitutionalAccountRecord } from '../../services/accountSyncService';
import { formatDateTimeAO } from '../../utils/date';
import {
  ALL_JUNIOR_TRAINING_ROLES,
  JUNIOR_TRAINING_ROLE_META,
  canGrantJuniorRole,
  formatRemainingJuniorDuration,
  getJuniorPerformanceSummary,
  isJuniorGrantActive,
} from '../../utils/juniorTraining';
import {
  JUNIOR_MISSIONS_BY_ROLE,
  JuniorEmittedDocument,
} from '../../data/juniorTrainingFixtures';
import { JuniorTrainingSandboxModal } from './JuniorTrainingSandboxModal';
import { JuniorDocumentPreview } from '../junior/JuniorDocumentPreview';
import { Modal } from '../common/Modal';

interface JuniorTrainingManagerPanelProps {
  onFeedback: (type: 'success' | 'error', message: string) => void;
}

const DURATION_PRESETS = [
  { label: '1 dia', days: 1 },
  { label: '3 dias', days: 3 },
  { label: '7 dias', days: 7 },
  { label: '14 dias', days: 14 },
  { label: '30 dias', days: 30 },
];

export const JuniorTrainingManagerPanel: React.FC<JuniorTrainingManagerPanelProps> = ({
  onFeedback,
}) => {
  const {
    state,
    currentUser,
    can,
    grantJuniorTrainingAccess,
    revokeJuniorTrainingAccess,
  } = useClub();

  const isAdminActor = currentUser.role === 'admin_tecnico' || can('audit', 'ADMIN');
  const isDirectorActor = currentUser.role === 'diretor';

  const eligibleUsers = useMemo(() => {
    return (state.users || [])
      .filter((u) => u.active && !isInstitutionalAccountRecord(u))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt'));
  }, [state.users]);

  const [selectedUserId, setSelectedUserId] = useState<string>(eligibleUsers[0]?.id || '');
  const [selectedRoleType, setSelectedRoleType] = useState<JuniorTrainingRoleType>('tesoureiro');
  const [durationDays, setDurationDays] = useState<number>(7);
  const [showHistory, setShowHistory] = useState(false);
  const [previewRole, setPreviewRole] = useState<JuniorTrainingRoleType | null>(null);
  const [selectedPerformanceGrantId, setSelectedPerformanceGrantId] = useState<string | null>(null);
  const [reportDoc, setReportDoc] = useState<JuniorEmittedDocument | null>(null);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const allGrants = state.juniorTrainingGrants || [];
  const activeGrants = useMemo(
    () =>
      allGrants
        .filter((g) => isJuniorGrantActive(g, nowMs))
        .sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt)),
    [allGrants, nowMs]
  );
  const inactiveGrants = useMemo(
    () =>
      allGrants
        .filter((g) => !isJuniorGrantActive(g, nowMs))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    [allGrants, nowMs]
  );

  const selectedPerformanceGrant = useMemo(
    () =>
      selectedPerformanceGrantId
        ? allGrants.find((g) => g.id === selectedPerformanceGrantId) || null
        : null,
    [allGrants, selectedPerformanceGrantId]
  );

  const performanceKpis = useMemo(() => {
    const activeSummaries = activeGrants.map((g) =>
      getJuniorPerformanceSummary(g, JUNIOR_MISSIONS_BY_ROLE[g.roleType].length)
    );
    const allSummaries = allGrants.map((g) =>
      getJuniorPerformanceSummary(g, JUNIOR_MISSIONS_BY_ROLE[g.roleType].length)
    );
    const avgPercent =
      activeSummaries.length > 0
        ? Math.round(
            activeSummaries.reduce((acc, s) => acc + s.percent, 0) / activeSummaries.length
          )
        : 0;
    const completedAllCount = allSummaries.filter((s) => s.allDone).length;
    const totalDocsEmitted = allSummaries.reduce((acc, s) => acc + s.documentsEmittedCount, 0);
    return {
      activeCount: activeGrants.length,
      avgPercent,
      completedAllCount,
      totalDocsEmitted,
    };
  }, [activeGrants, allGrants]);

  const handleEmitPerformanceReport = (grant: JuniorTrainingGrant) => {
    const meta = JUNIOR_TRAINING_ROLE_META[grant.roleType];
    const missions = JUNIOR_MISSIONS_BY_ROLE[grant.roleType];
    const summary = getJuniorPerformanceSummary(grant, missions.length);
    const isActive = isJuniorGrantActive(grant, nowMs);
    const expired = Date.parse(grant.expiresAt) <= nowMs;
    const accessState = isActive ? 'Ativo' : !grant.active ? 'Revogado' : expired ? 'Expirado' : 'Inativo';

    setReportDoc({
      id: `AVAL-JR-${Date.now()}`,
      number: `AVAL-JR-2026-${String(Date.now()).slice(-4)}`,
      kindLabel: 'Relatório de Desempenho',
      title: `Avaliação Prática · ${meta.label}`,
      subtitle: 'Supervisão da Direção e Administração Técnica',
      issuedAt: new Date().toISOString(),
      issuedBy: currentUser.name,
      roleLabel: ROLE_LABELS[currentUser.role]?.label || currentUser.role,
      highlights: [
        { label: 'Formando', value: grant.userName },
        { label: 'Modo Júnior', value: `${meta.label} (${accessState})` },
        { label: 'Progresso Geral', value: `${summary.completedCount}/${summary.totalMissions} (${summary.percent}%)` },
        { label: 'Prática Registada', value: `${summary.actionsCount} ações · ${summary.documentsEmittedCount} docs` },
      ],
      bodyLines: [
        `Relatório gerado com base no progresso sincronizado em tempo real do formando ${grant.userName} (${grant.userEmail}), com autorização concedida por ${grant.grantedByName}.`,
        summary.certificateIssuedAt
          ? `O formando concluiu todas as missões práticas e emitiu o certificado de prática em ${formatDateTimeAO(summary.certificateIssuedAt)}.`
          : summary.allDone
          ? `Todas as ${summary.totalMissions} missões práticas foram concluídas com sucesso em ${summary.completedAllAt ? formatDateTimeAO(summary.completedAllAt) : 'sessão recente'}.`
          : `Estado atual da formação: ${summary.statusLabel}. Última atividade registada: ${summary.lastActivityAt ? formatDateTimeAO(summary.lastActivityAt) : 'Sem atividade registada até ao momento'}.`,
      ],
      table: {
        headers: ['Missão Prática', 'Estado'],
        rows: missions.map((m) => [
          m.title,
          summary.completedMissionIds.includes(m.id) ? 'Concluída' : 'Pendente',
        ]),
      },
      signatureLeft: 'O Formando',
      signatureRight: 'Direção / Administração',
    });
  };

  const handleGrant = (e: React.FormEvent) => {
    e.preventDefault();
    const userIdToUse = selectedUserId || eligibleUsers[0]?.id || '';
    if (!userIdToUse) {
      onFeedback('error', 'Selecione um utilizador ativo para conceder acesso.');
      return;
    }
    if (!canGrantJuniorRole(currentUser.role, selectedRoleType, isAdminActor)) {
      onFeedback(
        'error',
        'Apenas o Administrador Técnico pode conceder acesso ao modo Diretor Júnior.'
      );
      return;
    }
    const safeDays = Math.max(1, Math.min(365, Math.floor(Number(durationDays) || 1)));
    const res = grantJuniorTrainingAccess(userIdToUse, selectedRoleType, safeDays);
    if (res.success) {
      const targetUser = eligibleUsers.find((u) => u.id === userIdToUse);
      const meta = JUNIOR_TRAINING_ROLE_META[selectedRoleType];
      onFeedback(
        'success',
        `Acesso ${meta.label} concedido a ${targetUser?.name || 'utilizador'} por ${safeDays} ${safeDays === 1 ? 'dia' : 'dias'} e sincronizado na nuvem em tempo real.`
      );
    } else {
      onFeedback('error', res.error || 'Não foi possível conceder acesso ao modo Júnior.');
    }
  };

  const handleRevoke = (grant: JuniorTrainingGrant) => {
    const res = revokeJuniorTrainingAccess(grant.id);
    if (res.success) {
      const meta = JUNIOR_TRAINING_ROLE_META[grant.roleType];
      onFeedback('success', `Acesso ${meta.label} de ${grant.userName} revogado e sincronizado na nuvem em tempo real.`);
    } else {
      onFeedback('error', res.error || 'Não foi possível revogar o acesso.');
    }
  };

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      {/* Formulário de Concessão */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-blue-900 dark:text-blue-400 shrink-0" />
              <span>Atribuir Acesso a Modos Júnior (Formação)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Conceda acesso temporário de simulação e prática supervisionada sem afetar dados reais do clube.
              {isDirectorActor && !isAdminActor && (
                <> O modo <strong>Diretor Júnior</strong> é exclusivo do Administrador Técnico.</>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPreviewRole(selectedRoleType)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-900 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 border border-blue-200 dark:border-blue-800 rounded-lg transition-colors self-start sm:self-auto cursor-pointer whitespace-nowrap"
          >
            <PlayCircle className="w-4 h-4" />
            <span>Testar Simulador ({JUNIOR_TRAINING_ROLE_META[selectedRoleType].shortLabel})</span>
          </button>
        </div>

        <form onSubmit={handleGrant} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Utilizador */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                Utilizador / Aspirante
              </label>
              <select
                value={selectedUserId || eligibleUsers[0]?.id || ''}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full p-2.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs focus:ring-2 focus:ring-blue-900"
                required
              >
                {eligibleUsers.length === 0 ? (
                  <option value="">Sem utilizadores elegíveis</option>
                ) : (
                  eligibleUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({ROLE_LABELS[u.role]?.label || u.role}) — {u.email}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Duração */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                Duração do Acesso (dias)
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {DURATION_PRESETS.map((preset) => (
                  <button
                    key={preset.days}
                    type="button"
                    onClick={() => setDurationDays(preset.days)}
                    className={`px-2.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      durationDays === preset.days
                        ? 'bg-blue-900 text-white border-blue-900'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={durationDays}
                  onChange={(e) => setDurationDays(Math.max(1, Math.min(365, Number(e.target.value) || 1)))}
                  aria-label="Dias personalizados"
                  className="w-20 p-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs font-mono text-center tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Seleção do Modo Júnior */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              Modo de Formação Júnior
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {ALL_JUNIOR_TRAINING_ROLES.map((roleType) => {
                const meta = JUNIOR_TRAINING_ROLE_META[roleType];
                const allowed = canGrantJuniorRole(currentUser.role, roleType, isAdminActor);
                const isSelected = selectedRoleType === roleType;

                return (
                  <button
                    key={roleType}
                    type="button"
                    disabled={!allowed}
                    onClick={() => setSelectedRoleType(roleType)}
                    className={`text-left p-3 rounded-xl border transition-all space-y-1 ${
                      !allowed
                        ? 'opacity-60 cursor-not-allowed bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                        : isSelected
                        ? 'border-blue-900 bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-blue-900 cursor-pointer'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 bg-white dark:bg-slate-800 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {meta.label}
                      </span>
                      {meta.adminOnlyAssign && (
                        <span
                          className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300"
                          title="Exclusivo do Administrador Técnico"
                        >
                          <Lock className="w-3 h-3" />
                          Admin
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug line-clamp-3">
                      {meta.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="submit"
              disabled={eligibleUsers.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-40 rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>
                Conceder {JUNIOR_TRAINING_ROLE_META[selectedRoleType].label} ({durationDays} {durationDays === 1 ? 'dia' : 'dias'})
              </span>
            </button>
          </div>
        </form>
      </div>

      {/* Resumo de Desempenho da Formação */}
      {allGrants.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Formandos Ativos
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {performanceKpis.activeCount}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Média de Progresso
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {performanceKpis.avgPercent}%
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Concluíram (5/5)
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-blue-900 dark:text-blue-400">
              {performanceKpis.completedAllCount}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Documentos Emitidos
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {performanceKpis.totalDocsEmitted}
            </p>
          </div>
        </div>
      )}

      {/* Lista de Acessos Ativos e Desempenho */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Acessos Júnior Ativos e Desempenho ({activeGrants.length})
            </h3>
          </div>
          {inactiveGrants.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHistory((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-900 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>{showHistory ? 'Ocultar Histórico' : `Ver Histórico (${inactiveGrants.length})`}</span>
            </button>
          )}
        </div>

        {activeGrants.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Nenhum utilizador possui acesso Júnior temporário ativo neste momento.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Utilizador</th>
                  <th className="py-3 px-4">Modo Júnior</th>
                  <th className="py-3 px-4">Progresso</th>
                  <th className="py-3 px-4">Prática / Docs</th>
                  <th className="py-3 px-4">Última Atividade</th>
                  <th className="py-3 px-4">Validade</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeGrants.map((grant) => {
                  const meta = JUNIOR_TRAINING_ROLE_META[grant.roleType];
                  const missions = JUNIOR_MISSIONS_BY_ROLE[grant.roleType];
                  const summary = getJuniorPerformanceSummary(grant, missions.length);
                  const canRevoke = canGrantJuniorRole(
                    currentUser.role,
                    grant.roleType,
                    isAdminActor
                  );

                  return (
                    <tr key={grant.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{grant.userName}</div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{grant.userEmail}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-800 dark:text-slate-100">
                          <ShieldCheck className="w-3.5 h-3.5 text-blue-900 dark:text-blue-400 shrink-0" />
                          <span>{meta.label}</span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                          por {grant.grantedByName}
                        </div>
                      </td>
                      <td className="py-3 px-4 min-w-[150px]">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                            {summary.completedCount}/{summary.totalMissions} · {summary.percent}%
                          </span>
                          <span
                            className={`text-[10px] font-semibold ${
                              summary.allDone
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : summary.statusLabel === 'Em progresso'
                                ? 'text-blue-800 dark:text-blue-300'
                                : 'text-slate-400'
                            }`}
                          >
                            {summary.statusLabel}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 mt-1.5 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              summary.allDone ? 'bg-emerald-600' : 'bg-blue-800 dark:bg-blue-500'
                            }`}
                            style={{ width: `${summary.percent}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {summary.actionsCount} {summary.actionsCount === 1 ? 'ação' : 'ações'} ·{' '}
                        {summary.documentsEmittedCount} {summary.documentsEmittedCount === 1 ? 'doc' : 'docs'}
                      </td>
                      <td className="py-3 px-4 text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {summary.lastActivityAt ? (
                          <span className="font-mono tabular-nums">{formatDateTimeAO(summary.lastActivityAt)}</span>
                        ) : (
                          <span className="text-slate-400">Ainda não iniciou</span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1 font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{formatRemainingJuniorDuration(grant.expiresAt, nowMs)}</span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          {formatDateTimeAO(grant.expiresAt)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedPerformanceGrantId(grant.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-blue-900 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 border border-blue-200 dark:border-blue-800 transition-colors cursor-pointer"
                          >
                            <BarChart3 className="w-3 h-3" />
                            <span>Desempenho</span>
                          </button>
                          {canRevoke ? (
                            <button
                              type="button"
                              onClick={() => handleRevoke(grant)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 border border-rose-200 dark:border-rose-800 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Revogar</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 inline-flex items-center gap-1 px-1">
                              <Lock className="w-3 h-3" />
                              Admin
                            </span>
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

        {showHistory && inactiveGrants.length > 0 && (
          <div className="border-t border-slate-200 dark:border-slate-700 p-4 bg-slate-50/60 dark:bg-slate-950/40 space-y-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Histórico de Acessos Expirados / Revogados
            </h4>
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800 max-h-64 overflow-y-auto">
              {inactiveGrants.map((grant) => {
                const meta = JUNIOR_TRAINING_ROLE_META[grant.roleType];
                const expired = Date.parse(grant.expiresAt) <= nowMs;
                const summary = getJuniorPerformanceSummary(
                  grant,
                  JUNIOR_MISSIONS_BY_ROLE[grant.roleType].length
                );
                return (
                  <div key={grant.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{grant.userName}</span>
                      <span className="text-slate-400"> · </span>
                      <span className="text-slate-600 dark:text-slate-300">{meta.label}</span>
                      <span className="text-slate-400"> · por {grant.grantedByName}</span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>
                        {summary.completedCount}/{summary.totalMissions} ({summary.percent}%) · {summary.documentsEmittedCount} docs
                      </span>
                      <span>
                        {!grant.active ? 'Revogado' : expired ? 'Expirado' : 'Inativo'} · {formatDateTimeAO(grant.expiresAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedPerformanceGrantId(grant.id)}
                        className="font-sans font-semibold text-blue-900 dark:text-blue-300 hover:underline cursor-pointer"
                      >
                        Ver
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Modal de Desempenho Detalhado (atualiza em tempo real via Firestore) */}
      <Modal
        isOpen={Boolean(selectedPerformanceGrant)}
        onClose={() => setSelectedPerformanceGrantId(null)}
        title={
          selectedPerformanceGrant
            ? `Desempenho · ${selectedPerformanceGrant.userName}`
            : 'Desempenho da Formação'
        }
        description={
          selectedPerformanceGrant
            ? `${JUNIOR_TRAINING_ROLE_META[selectedPerformanceGrant.roleType].label} · ${selectedPerformanceGrant.userEmail} · Concedido por ${selectedPerformanceGrant.grantedByName}`
            : undefined
        }
        maxWidth="3xl"
      >
        {selectedPerformanceGrant && (() => {
          const meta = JUNIOR_TRAINING_ROLE_META[selectedPerformanceGrant.roleType];
          const missions = JUNIOR_MISSIONS_BY_ROLE[selectedPerformanceGrant.roleType];
          const summary = getJuniorPerformanceSummary(selectedPerformanceGrant, missions.length);
          const isActive = isJuniorGrantActive(selectedPerformanceGrant, nowMs);

          return (
            <div className="space-y-6">
              {/* Indicadores numéricos */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-800/40">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Progresso
                  </p>
                  <p className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {summary.completedCount}/{summary.totalMissions} · {summary.percent}%
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-800/40">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Ações Práticas
                  </p>
                  <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {summary.actionsCount}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-800/40">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Docs Emitidos
                  </p>
                  <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-slate-400" />
                    <span>{summary.documentsEmittedCount}</span>
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-800/40">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Certificado
                  </p>
                  <p className="mt-1 text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1">
                    {summary.certificateIssuedAt ? (
                      <>
                        <Award className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Emitido</span>
                      </>
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400">Pendente</span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  Estado do acesso:{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {isActive ? 'Ativo' : !selectedPerformanceGrant.active ? 'Revogado' : 'Expirado'}
                  </strong>
                  {' · '}Expira em{' '}
                  <span className="font-mono tabular-nums">
                    {formatDateTimeAO(selectedPerformanceGrant.expiresAt)}
                  </span>
                  {summary.lastActivityAt && (
                    <>
                      {' · '}Última prática:{' '}
                      <span className="font-mono tabular-nums">
                        {formatDateTimeAO(summary.lastActivityAt)}
                      </span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleEmitPerformanceReport(selectedPerformanceGrant)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Emitir Relatório de Desempenho</span>
                </button>
              </div>

              {/* Missões práticas */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Missões Práticas · {meta.label}
                </h4>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                  {missions.map((mission, idx) => {
                    const done = summary.completedMissionIds.includes(mission.id);
                    return (
                      <div key={mission.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {done ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <span className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 flex items-center justify-center text-[10px] font-mono text-slate-500 shrink-0 mt-0.5 tabular-nums">
                              {idx + 1}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">
                              {mission.title}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {mission.hint}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            done
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {done ? 'Concluída' : 'Pendente'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Registo cronológico das últimas ações */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Ações Práticas Recentes ({summary.recentActions.length})
                </h4>
                {summary.recentActions.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-700 p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                    Este formando ainda não executou ações registadas neste ambiente prático.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 max-h-60 overflow-y-auto">
                    {summary.recentActions.map((entry, idx) => (
                      <div key={`${entry.timestamp}-${idx}`} className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-start justify-between gap-1 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white">{entry.action}</p>
                          {entry.detail && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {entry.detail}
                            </p>
                          )}
                        </div>
                        <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                          {formatDateTimeAO(entry.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      {previewRole && (
        <JuniorTrainingSandboxModal
          isOpen={Boolean(previewRole)}
          onClose={() => setPreviewRole(null)}
          initialRoleType={previewRole}
          isPreviewMode
        />
      )}

      {reportDoc && (
        <JuniorDocumentPreview document={reportDoc} onClose={() => setReportDoc(null)} />
      )}
    </div>
  );
};
