import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Briefcase,
  CheckCircle2,
  Clock,
  GraduationCap,
  RotateCcw,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { JuniorTrainingGrant, JuniorTrainingRoleType } from '../../types';
import { useClub } from '../../context/ClubContext';
import {
  JUNIOR_TRAINING_ROLE_META,
  formatRemainingJuniorDuration,
} from '../../utils/juniorTraining';
import {
  JUNIOR_MISSIONS_BY_ROLE,
  JuniorAuditItem,
  JuniorEmittedDocument,
  computeJuniorTrainingStats,
} from '../../data/juniorTrainingFixtures';
import { JuniorDocumentPreview } from '../junior/JuniorDocumentPreview';
import { JuniorTreasuryWorkspace } from '../junior/JuniorTreasuryWorkspace';
import { JuniorSecretaryWorkspace } from '../junior/JuniorSecretaryWorkspace';
import { JuniorAssociateDirectorWorkspace } from '../junior/JuniorAssociateDirectorWorkspace';
import { JuniorDirectorWorkspace } from '../junior/JuniorDirectorWorkspace';

interface JuniorTrainingSandboxModalProps {
  isOpen: boolean;
  onClose: () => void;
  grants?: JuniorTrainingGrant[];
  initialRoleType?: JuniorTrainingRoleType;
  isPreviewMode?: boolean;
}

const ROLE_ICON: Record<JuniorTrainingRoleType, React.ComponentType<{ className?: string }>> = {
  tesoureiro: Wallet,
  secretario: Users,
  diretor_associado: Briefcase,
  diretor: Award,
};

const DEFAULT_TAB_BY_ROLE: Record<JuniorTrainingRoleType, string> = {
  tesoureiro: 'overview',
  secretario: 'members',
  diretor_associado: 'teams',
  diretor: 'overview',
};

export const JuniorTrainingSandboxModal: React.FC<JuniorTrainingSandboxModalProps> = ({
  isOpen,
  onClose,
  grants = [],
  initialRoleType,
  isPreviewMode = false,
}) => {
  const { currentUser, recordJuniorTrainingProgress } = useClub();
  const traineeName = currentUser?.name || 'Formando';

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
  const [tabByRole, setTabByRole] = useState<Record<JuniorTrainingRoleType, string>>(
    DEFAULT_TAB_BY_ROLE
  );
  const [completedByRole, setCompletedByRole] = useState<Record<JuniorTrainingRoleType, string[]>>({
    tesoureiro: [],
    secretario: [],
    diretor_associado: [],
    diretor: [],
  });
  const [auditItems, setAuditItems] = useState<JuniorAuditItem[]>([]);
  const [previewDoc, setPreviewDoc] = useState<JuniorEmittedDocument | null>(null);
  const [resetToken, setResetToken] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showMissionsMobile, setShowMissionsMobile] = useState(false);

  const completedByRoleRef = useRef<Record<JuniorTrainingRoleType, string[]>>({
    tesoureiro: [],
    secretario: [],
    diretor_associado: [],
    diretor: [],
  });
  completedByRoleRef.current = completedByRole;

  // Hidrata e sincroniza missões já registadas na nuvem sem apagar progresso local
  useEffect(() => {
    if (!isOpen || isPreviewMode || grants.length === 0) return;
    setCompletedByRole((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const grant of grants) {
        const cloudIds = grant.performance?.completedMissionIds || [];
        if (cloudIds.length === 0) continue;
        const current = prev[grant.roleType] || [];
        const merged = Array.from(new Set([...current, ...cloudIds]));
        if (merged.length !== current.length) {
          next[grant.roleType] = merged;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [isOpen, isPreviewMode, grants]);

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

  if (!isOpen) return null;

  const activeGrant = grants.find((g) => g.roleType === activeRole);
  const meta = JUNIOR_TRAINING_ROLE_META[activeRole];
  const missions = JUNIOR_MISSIONS_BY_ROLE[activeRole];
  const completedIds = completedByRole[activeRole] || [];
  const stats = computeJuniorTrainingStats(activeRole, completedIds);
  const currentTab = tabByRole[activeRole] || DEFAULT_TAB_BY_ROLE[activeRole];

  const handleCompleteMission = (missionId: string) => {
    const alreadyDone =
      (completedByRoleRef.current[activeRole] || []).includes(missionId) ||
      Boolean(activeGrant?.performance?.completedMissionIds?.includes(missionId));
    if (alreadyDone) return;

    setCompletedByRole((prev) => {
      const existing = prev[activeRole] || [];
      if (existing.includes(missionId)) return prev;
      const updated = { ...prev, [activeRole]: [...existing, missionId] };
      completedByRoleRef.current = updated;
      return updated;
    });

    if (!isPreviewMode && activeGrant) {
      recordJuniorTrainingProgress(activeGrant.id, {
        completedMissionId: missionId,
        totalMissions: missions.length,
      });
    }
  };

  const handleEmitDocument = (docItem: JuniorEmittedDocument) => {
    setPreviewDoc(docItem);
    if (!isPreviewMode && activeGrant) {
      recordJuniorTrainingProgress(activeGrant.id, {
        incrementDocuments: 1,
      });
    }
  };

  const handleRecordLog = (action: string, detail: string) => {
    const timestamp = new Date().toISOString();
    setAuditItems((prev) => [
      {
        id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        timestamp,
        action,
        detail,
        actor: traineeName,
      },
      ...prev,
    ]);

    if (!isPreviewMode && activeGrant) {
      recordJuniorTrainingProgress(activeGrant.id, {
        actionEntry: { action, detail, timestamp },
      });
    }
  };

  const handleSetTab = (tab: string) => {
    setTabByRole((prev) => ({ ...prev, [activeRole]: tab }));
  };

  const handleResetScenario = () => {
    setResetToken((n) => n + 1);
    if (isPreviewMode) {
      setCompletedByRole((prev) => ({ ...prev, [activeRole]: [] }));
    }
    setAuditItems([]);
    setTabByRole((prev) => ({ ...prev, [activeRole]: DEFAULT_TAB_BY_ROLE[activeRole] }));
  };

  const handleEmitCertificate = () => {
    const issuedAt = new Date().toISOString();
    if (!isPreviewMode && activeGrant) {
      recordJuniorTrainingProgress(activeGrant.id, {
        certificateIssued: true,
        incrementDocuments: 1,
        actionEntry: {
          action: 'Certificado de Prática Emitido',
          detail: `${meta.label} (${stats.completedMissions}/${stats.totalMissions} missões concluídas)`,
          timestamp: issuedAt,
        },
      });
    }
    setPreviewDoc({
      id: `CONCL-${Date.now()}`,
      number: `CONCL-FORM-2026-${String(Date.now()).slice(-4)}`,
      kindLabel: 'Certificado de Prática',
      title: `Conclusão Prática · ${meta.label}`,
      subtitle: 'Academia Interna de Formação do Clube',
      issuedAt,
      issuedBy: traineeName,
      roleLabel: meta.label,
      highlights: [
        { label: 'Formando', value: traineeName },
        { label: 'Percurso Concluído', value: meta.label },
        { label: 'Missões Práticas', value: `${stats.completedMissions} de ${stats.totalMissions}` },
        { label: 'Aproveitamento', value: `${stats.percent}%` },
      ],
      bodyLines: [
        `Certifica-se que ${traineeName} concluiu todas as missões práticas do ambiente isolado de ${meta.label}, demonstrando domínio no manuseamento de registos, análises e emissão de documentos do sistema.`,
      ],
      table: {
        headers: ['Missão Prática Executada', 'Estado'],
        rows: missions.map((m) => [
          m.title,
          completedIds.includes(m.id) ? 'Concluída' : 'Pendente',
        ]),
      },
      signatureLeft: 'O Formando',
      signatureRight: 'Direção / Administração',
    });
  };

  const content = (
    <div className="fixed inset-0 z-[60] flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 print:hidden">
      {/* Cabeçalho fixo do ambiente prático */}
      <header className="shrink-0 bg-slate-900 text-white border-b border-slate-800 px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <GraduationCap className="w-6 h-6 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-sm font-bold tracking-tight truncate">
              Formação Prática · {meta.label}
            </h1>
            <p className="text-[11px] text-slate-400 truncate">
              Dados fictícios de treino · Zero impacto nos registos reais do clube
              {activeGrant && !isPreviewMode && (
                <>
                  {' '}·{' '}
                  <span className="font-mono text-emerald-300 tabular-nums">
                    Expira em {formatRemainingJuniorDuration(activeGrant.expiresAt, nowMs)}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowMissionsMobile((v) => !v)}
            className="lg:hidden px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap tabular-nums"
          >
            Missões {stats.completedMissions}/{stats.totalMissions}
          </button>
          <button
            type="button"
            onClick={handleResetScenario}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Repor Cenário</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Sair da Formação</span>
          </button>
        </div>
      </header>

      {/* Seletor de modo quando o formando possui mais de um Modo Júnior ativo */}
      {availableRoles.length > 1 && (
        <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-2 flex flex-wrap items-center gap-2">
          {availableRoles.map((roleType) => {
            const RoleIcon = ROLE_ICON[roleType];
            const roleStats = computeJuniorTrainingStats(roleType, completedByRole[roleType] || []);
            return (
              <button
                key={roleType}
                type="button"
                onClick={() => setActiveRole(roleType)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  activeRole === roleType
                    ? 'bg-blue-900 text-white border-blue-900'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                <RoleIcon className="w-3.5 h-3.5" />
                <span>{JUNIOR_TRAINING_ROLE_META[roleType].label}</span>
                <span className="font-mono text-[11px] opacity-80 tabular-nums">
                  {roleStats.completedMissions}/{roleStats.totalMissions}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Área principal: Workspace real + Painel lateral de missões práticas */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <main className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-5xl mx-auto">
            {activeRole === 'tesoureiro' && (
              <JuniorTreasuryWorkspace
                traineeName={traineeName}
                activeTab={currentTab}
                onTabChange={handleSetTab}
                onCompleteMission={handleCompleteMission}
                onEmitDocument={handleEmitDocument}
                onRecordLog={handleRecordLog}
                resetToken={resetToken}
              />
            )}
            {activeRole === 'secretario' && (
              <JuniorSecretaryWorkspace
                traineeName={traineeName}
                activeTab={currentTab}
                onTabChange={handleSetTab}
                onCompleteMission={handleCompleteMission}
                onEmitDocument={handleEmitDocument}
                onRecordLog={handleRecordLog}
                resetToken={resetToken}
              />
            )}
            {activeRole === 'diretor_associado' && (
              <JuniorAssociateDirectorWorkspace
                traineeName={traineeName}
                activeTab={currentTab}
                onTabChange={handleSetTab}
                onCompleteMission={handleCompleteMission}
                onEmitDocument={handleEmitDocument}
                onRecordLog={handleRecordLog}
                resetToken={resetToken}
              />
            )}
            {activeRole === 'diretor' && (
              <JuniorDirectorWorkspace
                traineeName={traineeName}
                activeTab={currentTab}
                onTabChange={handleSetTab}
                onCompleteMission={handleCompleteMission}
                onEmitDocument={handleEmitDocument}
                onRecordLog={handleRecordLog}
                auditItems={auditItems}
                resetToken={resetToken}
              />
            )}
          </div>
        </main>

        {/* Painel de Missões Práticas (automáticas — concluem-se ao executar a ação real) */}
        <aside
          className={`${
            showMissionsMobile
              ? 'fixed inset-y-16 right-0 z-10 w-80 shadow-2xl flex'
              : 'hidden lg:flex w-80'
          } shrink-0 flex-col bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 overflow-y-auto p-5 space-y-5`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Roteiro Prático</h2>
              <span className="font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {stats.percent}%
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              As missões concluem-se automaticamente à medida que pratica e emite documentos.
            </p>
            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 mt-3 overflow-hidden">
              <div
                className="h-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${stats.percent}%` }}
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {missions.map((mission, idx) => {
              const done = completedIds.includes(mission.id);
              return (
                <button
                  key={mission.id}
                  type="button"
                  onClick={() => {
                    handleSetTab(mission.targetTab);
                    setShowMissionsMobile(false);
                  }}
                  className="w-full text-left py-3 space-y-1 hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-lg px-2 -mx-2 transition-colors cursor-pointer"
                >
                  <div className="flex items-start gap-2.5">
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <span className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 flex items-center justify-center text-[10px] font-mono text-slate-500 shrink-0 mt-0.5 tabular-nums">
                        {idx + 1}
                      </span>
                    )}
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-semibold ${
                          done ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {mission.title}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                        {mission.hint}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {stats.allDone && (
            <button
              type="button"
              onClick={handleEmitCertificate}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Award className="w-4 h-4" />
              <span>Emitir Certificado de Prática</span>
            </button>
          )}

          {activeGrant && !isPreviewMode && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                <Clock className="w-3.5 h-3.5" />
                <span>Acesso autorizado em tempo real</span>
              </div>
              <p>Concedido por {activeGrant.grantedByName}.</p>
            </div>
          )}

          <button
            type="button"
            onClick={handleResetScenario}
            className="sm:hidden w-full py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Repor Cenário</span>
          </button>
        </aside>
      </div>

      {previewDoc && (
        <JuniorDocumentPreview document={previewDoc} onClose={() => setPreviewDoc(null)} />
      )}
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }
  return content;
};
