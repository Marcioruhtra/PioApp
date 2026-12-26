import React, { useEffect, useState } from 'react';
import { Check, Printer, RotateCcw, ShieldAlert, X } from 'lucide-react';
import {
  JuniorAuditItem,
  JuniorClosing,
  JuniorDecisionLetter,
  JuniorEmittedDocument,
  JuniorEnrollment,
  JuniorExpense,
  createInitialTrainingEnrollments,
  createInitialTrainingExpenses,
  formatTrainingDateTime,
} from '../../data/juniorTrainingFixtures';
import { formatKz } from '../../utils/currency';

interface JuniorDirectorWorkspaceProps {
  traineeName: string;
  activeTab: string;
  onTabChange: (tab: string) => void;
  onCompleteMission: (missionId: string) => void;
  onEmitDocument: (doc: JuniorEmittedDocument) => void;
  onRecordLog: (action: string, detail: string) => void;
  auditItems: JuniorAuditItem[];
  resetToken: number;
}

const TABS = [
  { id: 'overview', label: 'Visão Executiva' },
  { id: 'expenses', label: 'Despesas' },
  { id: 'approvals', label: 'Homologação' },
  { id: 'letters', label: 'Ofícios e Relatório' },
  { id: 'audit', label: 'Auditoria' },
];

export const JuniorDirectorWorkspace: React.FC<JuniorDirectorWorkspaceProps> = ({
  traineeName,
  activeTab,
  onTabChange,
  onCompleteMission,
  onEmitDocument,
  onRecordLog,
  auditItems,
  resetToken,
}) => {
  const [expenses, setExpenses] = useState<JuniorExpense[]>(createInitialTrainingExpenses);
  const [enrollments, setEnrollments] = useState<JuniorEnrollment[]>(createInitialTrainingEnrollments);
  const [closing, setClosing] = useState<JuniorClosing>({
    id: 'CL-EXEC-01',
    number: 'FECHO-FORM-2026-02',
    monthLabel: 'Fevereiro de 2026',
    expectedInCents: 18500000,
    countedInCents: 18500000,
    differenceInCents: 0,
    status: 'fechado',
    closedAt: new Date(Date.now() - 10 * 86400_000).toISOString(),
  });
  const [reopenReason, setReopenReason] = useState('');
  const [letters, setLetters] = useState<JuniorDecisionLetter[]>([]);
  const [letterSubject, setLetterSubject] = useState('');
  const [letterRecipient, setLetterRecipient] = useState('Secretaria e Tesouraria Geral');
  const [letterBody, setLetterBody] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setExpenses(createInitialTrainingExpenses());
    setEnrollments(createInitialTrainingEnrollments());
    setClosing({
      id: 'CL-EXEC-01',
      number: 'FECHO-FORM-2026-02',
      monthLabel: 'Fevereiro de 2026',
      expectedInCents: 18500000,
      countedInCents: 18500000,
      differenceInCents: 0,
      status: 'fechado',
      closedAt: new Date(Date.now() - 10 * 86400_000).toISOString(),
    });
    setReopenReason('');
    setLetters([]);
    setFeedback(null);
  }, [resetToken]);

  const notify = (kind: 'ok' | 'err', text: string) => setFeedback({ kind, text });

  const pendingExpenses = expenses.filter((e) => e.status === 'pendente');
  const conditionedEnrollment = enrollments.find((e) => e.hasTreasuryDebt) || enrollments[0];

  const handleApproveExpense = (exp: JuniorExpense) => {
    if (exp.isOwnDirectorRequest) {
      onCompleteMission('d_independence');
      onRecordLog(
        'Regra de Independência Aplicada',
        `Autoaprovação bloqueada em ${exp.number} (${formatKz(exp.amountInCents)}).`
      );
      notify(
        'err',
        `Bloqueado pela regra de independência: o Diretor não pode autoaprovar a própria despesa (${exp.number}). Exige 2.º aprovador independente.`
      );
      return;
    }
    setExpenses((prev) =>
      prev.map((e) => (e.id === exp.id ? { ...e, status: 'aprovada' } : e))
    );
    onCompleteMission('d_expense');
    onRecordLog('Despesa Aprovada', `${exp.number} · ${formatKz(exp.amountInCents)}`);
    notify('ok', `Despesa ${exp.number} aprovada com despacho executivo.`);
  };

  const handleRejectExpense = (exp: JuniorExpense) => {
    setExpenses((prev) =>
      prev.map((e) =>
        e.id === exp.id ? { ...e, status: 'rejeitada', reason: 'Rejeitada na análise executiva de treino.' } : e
      )
    );
    if (exp.isOwnDirectorRequest) {
      onCompleteMission('d_independence');
    } else {
      onCompleteMission('d_expense');
    }
    onRecordLog('Despesa Rejeitada', `${exp.number} · ${exp.title}`);
    notify('ok', `Despesa ${exp.number} rejeitada.`);
  };

  const handleHomologate = (en: JuniorEnrollment, decision: 'homologado' | 'pendente_doc') => {
    setEnrollments((prev) =>
      prev.map((item) =>
        item.id === en.id
          ? {
              ...item,
              status: decision,
              note:
                decision === 'homologado'
                  ? 'Homologada pela Direção mediante compromisso de acerto.'
                  : 'Retida até regularização financeira na Tesouraria.',
            }
          : item
      )
    );
    onCompleteMission('d_homologate');
    onRecordLog(
      decision === 'homologado' ? 'Inscrição Homologada' : 'Inscrição Retida',
      `${en.protocol} · ${en.fullName}`
    );
    notify(
      'ok',
      decision === 'homologado'
        ? `Inscrição ${en.protocol} homologada pela Direção.`
        : `Inscrição ${en.protocol} mantida em espera até regularização na Tesouraria.`
    );
  };

  const handleReopenClosing = (e: React.FormEvent) => {
    e.preventDefault();
    if (reopenReason.trim().length < 8) {
      notify('err', 'Escreva uma justificação formal com pelo menos 8 caracteres para reabrir o mês fiscal.');
      return;
    }
    setClosing((prev) => ({
      ...prev,
      status: 'reaberto',
      reopenReason: reopenReason.trim(),
    }));
    onCompleteMission('d_reopen');
    onRecordLog('Reabertura Fiscal', `${closing.number} · Motivo: ${reopenReason.trim()}`);
    notify('ok', `Mês fiscal "${closing.monthLabel}" reaberto com registo em auditoria.`);
    setReopenReason('');
  };

  const handleEmitLetter = (e: React.FormEvent) => {
    e.preventDefault();
    if (letterSubject.trim().length < 4 || letterBody.trim().length < 10) {
      notify('err', 'Informe o assunto e o texto do ofício ou despacho executivo.');
      return;
    }
    const number = `OF-FORM-2026-${String(letters.length + 1).padStart(3, '0')}`;
    const item: JuniorDecisionLetter = {
      id: `OF-${Date.now()}`,
      number,
      subject: letterSubject.trim(),
      recipient: letterRecipient.trim() || 'Direção',
      content: letterBody.trim(),
      issuedAt: new Date().toISOString(),
    };
    setLetters((prev) => [item, ...prev]);
    setLetterSubject('');
    setLetterBody('');
    onCompleteMission('d_letter');
    onRecordLog('Ofício Executivo Emitido', `${number} · ${item.subject}`);
    notify('ok', `Ofício ${number} emitido com sucesso.`);
    onEmitDocument({
      id: item.id,
      number: item.number,
      kindLabel: 'Ofício / Decisão',
      title: item.subject,
      subtitle: `Para: ${item.recipient}`,
      issuedAt: item.issuedAt,
      issuedBy: traineeName,
      roleLabel: 'Diretor Júnior (Formação)',
      highlights: [
        { label: 'Destinatário', value: item.recipient },
        { label: 'Órgão Emissor', value: 'Direção Geral (Formação)' },
      ],
      bodyLines: [item.content],
      signatureLeft: 'O Diretor Júnior',
      signatureRight: 'Secretaria Geral',
    });
  };

  const emitExecutiveReport = () => {
    const number = `REL-FORM-2026-${String(Date.now()).slice(-3)}`;
    onCompleteMission('d_letter');
    onRecordLog('Relatório Executivo Emitido', `${number}`);
    onEmitDocument({
      id: `REL-${Date.now()}`,
      number,
      kindLabel: 'Relatório Executivo',
      title: 'Resumo Executivo de Gestão (Formação)',
      subtitle: 'Consolidação de indicadores e decisões praticadas',
      issuedAt: new Date().toISOString(),
      issuedBy: traineeName,
      roleLabel: 'Diretor Júnior (Formação)',
      highlights: [
        { label: 'Despesas Pendentes', value: String(pendingExpenses.length) },
        { label: 'Estado do Último Fecho', value: `${closing.monthLabel} (${closing.status})` },
        { label: 'Ações Auditadas no Treino', value: String(auditItems.length) },
        { label: 'Ofícios Emitidos', value: String(letters.length) },
      ],
      table: {
        headers: ['Ação Executada', 'Detalhe', 'Data/Hora'],
        rows: auditItems.slice(0, 8).map((a) => [a.action, a.detail, formatTrainingDateTime(a.timestamp)]),
      },
      signatureLeft: 'O Diretor Júnior',
      signatureRight: 'Supervisão Técnica',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700 w-fit max-w-full overflow-x-auto">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
            {tab.id === 'expenses' && pendingExpenses.length > 0 ? ` (${pendingExpenses.length})` : ''}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">Caixa consolidado (exemplo)</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {formatKz(closing.expectedInCents)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Fecho de {closing.monthLabel}: {closing.status}
              </div>
            </div>
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">Despesas para despacho</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
                {pendingExpenses.length}
              </div>
              <button
                type="button"
                onClick={() => onTabChange('expenses')}
                className="text-xs font-semibold text-blue-900 dark:text-blue-400 hover:underline mt-1 cursor-pointer"
              >
                Abrir despesas
              </button>
            </div>
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">Registos na auditoria</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {auditItems.length}
              </div>
              <button
                type="button"
                onClick={emitExecutiveReport}
                className="text-xs font-semibold text-blue-900 dark:text-blue-400 hover:underline mt-1 cursor-pointer"
              >
                Emitir relatório executivo
              </button>
            </div>
          </div>
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Boas práticas da Direção</h3>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Neste ambiente vai praticar aprovações de despesas (incluindo o bloqueio de autoaprovação), homologação de
              inscrições condicionadas, reabertura fiscal justificada e emissão de ofícios executivos sem tocar nos
              registos reais do clube.
            </p>
          </div>
        </div>
      )}

      {activeTab === 'expenses' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden text-xs">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Despesas Aguardando Despacho da Direção
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {expenses.map((exp) => (
              <div key={exp.id} className="p-5 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {exp.title}
                      <span className="font-mono text-slate-400 ml-2">{exp.number}</span>
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      Solicitado por {exp.requestedBy} · {exp.category}
                    </div>
                    {exp.isOwnDirectorRequest && (
                      <div className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300 font-medium mt-1">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>Despesa própria da Direção — teste a regra de independência</span>
                      </div>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-bold tabular-nums text-sm">{formatKz(exp.amountInCents)}</div>
                    <div className="capitalize text-slate-500">{exp.status}</div>
                  </div>
                </div>
                {exp.status === 'pendente' && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleApproveExpense(exp)}
                      className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Aprovar Despesa</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRejectExpense(exp)}
                      className="px-3.5 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-semibold cursor-pointer"
                    >
                      Rejeitar
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'approvals' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          {conditionedEnrollment && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Homologação de Inscrição Condicionada
              </h3>
              <div className="space-y-1">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {conditionedEnrollment.fullName}
                  <span className="font-mono text-slate-400 ml-2">{conditionedEnrollment.protocol}</span>
                </div>
                <p className="text-slate-500">
                  {conditionedEnrollment.note || 'Candidato com pendência financeira na Tesouraria.'}
                </p>
                <p className="font-medium text-slate-700 dark:text-slate-300">
                  Estado atual: {conditionedEnrollment.status.replace('_', ' ')}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleHomologate(conditionedEnrollment, 'homologado')}
                  className="px-3.5 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-semibold cursor-pointer"
                >
                  Homologar com compromisso
                </button>
                <button
                  type="button"
                  onClick={() => handleHomologate(conditionedEnrollment, 'pendente_doc')}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                >
                  Reter até pagamento
                </button>
              </div>
            </div>
          )}

          <form
            onSubmit={handleReopenClosing}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Reabertura de Mês Fiscal</h3>
              <span className="font-mono text-[11px] text-slate-500">{closing.number}</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              {closing.monthLabel} · Estado atual: <strong className="capitalize">{closing.status}</strong>
            </p>
            {closing.reopenReason && (
              <p className="text-amber-700 dark:text-amber-400">
                Motivo registado: {closing.reopenReason}
              </p>
            )}
            <textarea
              rows={3}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Justificação obrigatória (ex: correção de recibo duplicado detectado em auditoria)"
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-slate-900 dark:bg-amber-600 hover:bg-slate-800 dark:hover:bg-amber-500 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reabrir Mês Fiscal (Simulação)</span>
            </button>
          </form>
        </div>
      )}

      {activeTab === 'letters' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <form
            onSubmit={handleEmitLetter}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Redigir Ofício ou Decisão Executiva</h3>
            <input
              type="text"
              value={letterSubject}
              onChange={(e) => setLetterSubject(e.target.value)}
              placeholder="Assunto (ex: Despacho sobre calendário de acampamento)"
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              value={letterRecipient}
              onChange={(e) => setLetterRecipient(e.target.value)}
              placeholder="Destinatário"
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <textarea
              rows={4}
              value={letterBody}
              onChange={(e) => setLetterBody(e.target.value)}
              placeholder="Conteúdo do ofício ou deliberação..."
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="flex-1 py-2.5 px-4 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Emitir Ofício</span>
              </button>
              <button
                type="button"
                onClick={emitExecutiveReport}
                className="py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
              >
                Emitir Relatório
              </button>
            </div>
          </form>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Ofícios Emitidos ({letters.length})
              </h3>
            </div>
            {letters.length === 0 ? (
              <div className="p-8 text-center text-slate-500">Nenhum ofício emitido neste treino ainda.</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {letters.map((l) => (
                  <div key={l.id} className="px-5 py-3.5">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {l.subject}
                      <span className="font-mono text-slate-400 ml-2">{l.number}</span>
                    </div>
                    <p className="text-slate-500 mt-0.5">Para: {l.recipient}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden text-xs">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Trilha de Auditoria da Formação ({auditItems.length})
            </h3>
          </div>
          {auditItems.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              Execute ações nos separadores para ver os registos aparecerem aqui automaticamente.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {auditItems.map((item) => (
                <div key={item.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">{item.action}</span>
                    <span className="text-slate-500 ml-2">{item.detail}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {formatTrainingDateTime(item.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
