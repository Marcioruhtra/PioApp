import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  GraduationCap,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  History,
  PlayCircle,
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
  isJuniorGrantActive,
} from '../../utils/juniorTraining';
import { JuniorTrainingSandboxModal } from './JuniorTrainingSandboxModal';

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

      {/* Lista de Acessos Ativos */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Acessos Júnior Ativos ({activeGrants.length})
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
            <table className="w-full min-w-[680px] text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Utilizador</th>
                  <th className="py-3 px-4">Modo Júnior</th>
                  <th className="py-3 px-4">Tempo Restante</th>
                  <th className="py-3 px-4">Expira em</th>
                  <th className="py-3 px-4">Concedido por</th>
                  <th className="py-3 px-4 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeGrants.map((grant) => {
                  const meta = JUNIOR_TRAINING_ROLE_META[grant.roleType];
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
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-bold ${meta.accentClass}`}>
                          <ShieldCheck className="w-3 h-3 shrink-0" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {formatRemainingJuniorDuration(grant.expiresAt, nowMs)}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        {formatDateTimeAO(grant.expiresAt)}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {grant.grantedByName}
                      </td>
                      <td className="py-3 px-4 text-right">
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
                          <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            Exclusivo Admin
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

        {showHistory && inactiveGrants.length > 0 && (
          <div className="border-t border-slate-200 dark:border-slate-700 p-4 bg-slate-50/60 dark:bg-slate-950/40 space-y-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Histórico de Acessos Expirados / Revogados
            </h4>
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800 max-h-56 overflow-y-auto">
              {inactiveGrants.map((grant) => {
                const meta = JUNIOR_TRAINING_ROLE_META[grant.roleType];
                const expired = Date.parse(grant.expiresAt) <= nowMs;
                return (
                  <div key={grant.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{grant.userName}</span>
                      <span className="text-slate-400"> · </span>
                      <span className="text-slate-600 dark:text-slate-300">{meta.label}</span>
                      <span className="text-slate-400"> · por {grant.grantedByName}</span>
                    </div>
                    <div className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {!grant.active ? 'Revogado' : expired ? 'Expirado' : 'Inativo'} · {formatDateTimeAO(grant.expiresAt)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {previewRole && (
        <JuniorTrainingSandboxModal
          isOpen={Boolean(previewRole)}
          onClose={() => setPreviewRole(null)}
          initialRoleType={previewRole}
          isPreviewMode
        />
      )}
    </div>
  );
};
