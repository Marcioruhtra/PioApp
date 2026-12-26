import React, { useEffect, useState } from 'react';
import { Award, Check, FileText, Plus, Printer, X } from 'lucide-react';
import {
  JuniorActivityPlan,
  JuniorDirective,
  JuniorEmittedDocument,
  JuniorEvaluation,
  JuniorTeam,
  createInitialTrainingActivities,
  createInitialTrainingDirectives,
  createInitialTrainingTeams,
  formatShortTrainingDate,
} from '../../data/juniorTrainingFixtures';

interface JuniorAssociateDirectorWorkspaceProps {
  traineeName: string;
  activeTab: string;
  onTabChange: (tab: string) => void;
  onCompleteMission: (missionId: string) => void;
  onEmitDocument: (doc: JuniorEmittedDocument) => void;
  onRecordLog: (action: string, detail: string) => void;
  resetToken: number;
}

const TABS = [
  { id: 'teams', label: 'Equipas' },
  { id: 'directives', label: 'Diretivas' },
  { id: 'evaluations', label: 'Avaliações' },
  { id: 'activities', label: 'Atividades' },
];

export const JuniorAssociateDirectorWorkspace: React.FC<JuniorAssociateDirectorWorkspaceProps> = ({
  traineeName,
  activeTab,
  onTabChange,
  onCompleteMission,
  onEmitDocument,
  onRecordLog,
  resetToken,
}) => {
  const [teams, setTeams] = useState<JuniorTeam[]>(createInitialTrainingTeams);
  const [directives, setDirectives] = useState<JuniorDirective[]>(createInitialTrainingDirectives);
  const [evaluations, setEvaluations] = useState<JuniorEvaluation[]>([]);
  const [activities, setActivities] = useState<JuniorActivityPlan[]>(createInitialTrainingActivities);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Nova diretiva
  const [dirTeam, setDirTeam] = useState('Águias de Benguela');
  const [dirTitle, setDirTitle] = useState('');
  const [dirPriority, setDirPriority] = useState<'Alta' | 'Normal'>('Normal');
  const [dirDue, setDirDue] = useState(new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10));
  const [dirText, setDirText] = useState('');

  // Avaliação
  const [evalTeam, setEvalTeam] = useState('Águias de Benguela');
  const [discipline, setDiscipline] = useState(22);
  const [punctuality, setPunctuality] = useState(20);
  const [uniform, setUniform] = useState(21);
  const [teamwork, setTeamwork] = useState(23);
  const [evalNotes, setEvalNotes] = useState('Boa postura e cooperação durante a atividade.');

  // Atividade
  const [actTitle, setActTitle] = useState('');
  const [actDate, setActDate] = useState(new Date(Date.now() + 12 * 86400_000).toISOString().slice(0, 10));
  const [actLocation, setActLocation] = useState('Sede do Clube (Exemplo)');
  const [actTeam, setActTeam] = useState('Águias de Benguela');
  const [taskDraft, setTaskDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    setTeams(createInitialTrainingTeams());
    setDirectives(createInitialTrainingDirectives());
    setEvaluations([]);
    setActivities(createInitialTrainingActivities());
    setFeedback(null);
  }, [resetToken]);

  const notify = (kind: 'ok' | 'err', text: string) => setFeedback({ kind, text });

  const openDirectiveDoc = (d: JuniorDirective) => {
    onEmitDocument({
      id: d.id,
      number: d.number,
      kindLabel: 'Diretiva Operacional',
      title: d.title,
      subtitle: `Equipa destinatária: ${d.teamName}`,
      issuedAt: d.createdAt,
      issuedBy: traineeName,
      roleLabel: 'Diretor-associado Júnior (Formação)',
      highlights: [
        { label: 'Equipa', value: d.teamName },
        { label: 'Prioridade', value: d.priority },
        { label: 'Prazo', value: formatShortTrainingDate(d.dueDate) },
        { label: 'Estado', value: d.status.replace('_', ' ') },
      ],
      bodyLines: [d.instructions],
      signatureLeft: 'Diretor-associado Júnior',
      signatureRight: 'Líder de Equipa',
    });
  };

  const handleIssueDirective = (e: React.FormEvent) => {
    e.preventDefault();
    if (dirTitle.trim().length < 3 || dirText.trim().length < 6) {
      notify('err', 'Preencha o título e as instruções operacionais da diretiva.');
      return;
    }
    const number = `DIR-FORM-2026-${String(directives.length + 1).padStart(3, '0')}`;
    const created: JuniorDirective = {
      id: `DIR-${Date.now()}`,
      number,
      teamName: dirTeam,
      title: dirTitle.trim(),
      priority: dirPriority,
      dueDate: dirDue,
      instructions: dirText.trim(),
      status: 'pendente',
      createdAt: new Date().toISOString(),
    };
    setDirectives((prev) => [created, ...prev]);
    setDirTitle('');
    setDirText('');
    onCompleteMission('da_directive');
    onRecordLog('Diretiva Emitida', `${number} · ${created.teamName} · ${created.title}`);
    notify('ok', `Diretiva ${number} emitida para "${created.teamName}".`);
    openDirectiveDoc(created);
  };

  const advanceDirective = (d: JuniorDirective) => {
    const nextStatus: JuniorDirective['status'] =
      d.status === 'pendente' ? 'em_curso' : 'concluida';
    setDirectives((prev) =>
      prev.map((item) => (item.id === d.id ? { ...item, status: nextStatus } : item))
    );
    onCompleteMission('da_progress');
    onRecordLog('Diretiva Atualizada', `${d.number} → ${nextStatus.replace('_', ' ')}`);
    notify('ok', `Estado de "${d.title}" atualizado para ${nextStatus.replace('_', ' ')}.`);
  };

  const handleSaveEvaluation = (e: React.FormEvent) => {
    e.preventDefault();
    const total = discipline + punctuality + uniform + teamwork;
    const number = `AVAL-FORM-2026-${String(evaluations.length + 1).padStart(3, '0')}`;
    const item: JuniorEvaluation = {
      id: `EV-${Date.now()}`,
      number,
      teamName: evalTeam,
      discipline,
      punctuality,
      uniform,
      teamwork,
      total,
      notes: evalNotes.trim() || 'Sem observações adicionais.',
      createdAt: new Date().toISOString(),
    };
    setEvaluations((prev) => [item, ...prev]);
    setTeams((prev) =>
      prev.map((t) => (t.name === evalTeam ? { ...t, score: total } : t))
    );
    onCompleteMission('da_evaluation');
    onRecordLog('Avaliação de Equipa', `${number} · ${evalTeam} · ${total}/100`);
    notify('ok', `Avaliação ${number} registada (${total}/100) para "${evalTeam}".`);
    onEmitDocument({
      id: item.id,
      number: item.number,
      kindLabel: 'Ficha de Avaliação',
      title: `Avaliação de Desempenho · ${item.teamName}`,
      subtitle: 'Gabinete do Diretor-associado (Formação)',
      issuedAt: item.createdAt,
      issuedBy: traineeName,
      roleLabel: 'Diretor-associado Júnior (Formação)',
      highlights: [
        { label: 'Equipa', value: item.teamName },
        { label: 'Disciplina', value: `${item.discipline} / 25` },
        { label: 'Pontualidade', value: `${item.punctuality} / 25` },
        { label: 'Fardamento', value: `${item.uniform} / 25` },
        { label: 'Trabalho em Equipa', value: `${item.teamwork} / 25` },
        { label: 'Pontuação Total', value: `${item.total} / 100` },
      ],
      bodyLines: [`Observações:\n${item.notes}`],
      signatureLeft: 'Diretor-associado Júnior',
      signatureRight: 'Direção Geral',
    });
  };

  const handleCreateActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (actTitle.trim().length < 3) {
      notify('err', 'Informe o título da atividade.');
      return;
    }
    const number = `ATIV-FORM-2026-${String(activities.length + 1).padStart(3, '0')}`;
    const plan: JuniorActivityPlan = {
      id: `ACT-${Date.now()}`,
      number,
      title: actTitle.trim(),
      date: actDate,
      location: actLocation.trim() || 'A definir',
      leadTeam: actTeam,
      tasks: [{ id: `TK-${Date.now()}`, label: 'Confirmar presença dos responsáveis', done: false }],
    };
    setActivities((prev) => [plan, ...prev]);
    setActTitle('');
    onCompleteMission('da_activity');
    onRecordLog('Atividade Planeada', `${number} · ${plan.title}`);
    notify('ok', `Atividade "${plan.title}" criada no plano de treino.`);
  };

  const addTask = (activityId: string) => {
    const label = (taskDraft[activityId] || '').trim();
    if (!label) return;
    setActivities((prev) =>
      prev.map((a) =>
        a.id === activityId
          ? { ...a, tasks: [...a.tasks, { id: `TK-${Date.now()}`, label, done: false }] }
          : a
      )
    );
    setTaskDraft((prev) => ({ ...prev, [activityId]: '' }));
    onCompleteMission('da_activity');
  };

  const toggleTask = (activityId: string, taskId: string) => {
    setActivities((prev) =>
      prev.map((a) =>
        a.id === activityId
          ? { ...a, tasks: a.tasks.map((tk) => (tk.id === taskId ? { ...tk, done: !tk.done } : tk)) }
          : a
      )
    );
  };

  const emitActivityBriefing = (a: JuniorActivityPlan) => {
    onCompleteMission('da_briefing');
    onRecordLog('Guia de Atividade Emitido', `${a.number} · ${a.title}`);
    onEmitDocument({
      id: a.id,
      number: a.number,
      kindLabel: 'Guia Operacional',
      title: `Plano de Atividade · ${a.title}`,
      subtitle: `${a.location} · ${formatShortTrainingDate(a.date)}`,
      issuedAt: new Date().toISOString(),
      issuedBy: traineeName,
      roleLabel: 'Diretor-associado Júnior (Formação)',
      highlights: [
        { label: 'Equipa Responsável', value: a.leadTeam },
        { label: 'Data', value: formatShortTrainingDate(a.date) },
        { label: 'Local', value: a.location },
        { label: 'Tarefas', value: `${a.tasks.filter((t) => t.done).length} / ${a.tasks.length} concluídas` },
      ],
      table: {
        headers: ['Tarefa Operacional', 'Estado'],
        rows: a.tasks.map((t) => [t.label, t.done ? 'Concluída' : 'Pendente']),
      },
      signatureLeft: 'Diretor-associado Júnior',
      signatureRight: 'Líder Responsável',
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
          </button>
        ))}
      </div>

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {activeTab === 'teams' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Supervisão de Equipas (Exemplo)</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-3 px-5 font-medium">Equipa</th>
                  <th className="py-3 px-5 font-medium">Líder</th>
                  <th className="py-3 px-5 font-medium text-right">Membros</th>
                  <th className="py-3 px-5 font-medium text-right">Assiduidade</th>
                  <th className="py-3 px-5 font-medium text-right">Pontuação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {teams.map((t) => (
                  <tr key={t.id}>
                    <td className="py-3 px-5 font-semibold text-slate-900 dark:text-white">{t.name}</td>
                    <td className="py-3 px-5 text-slate-600 dark:text-slate-300">{t.leader}</td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums">{t.membersCount}</td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums">{t.attendanceRate}%</td>
                    <td className="py-3 px-5 text-right font-mono font-bold tabular-nums text-blue-900 dark:text-blue-400">
                      {t.score}/100
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'directives' && (
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 text-xs">
          <form
            onSubmit={handleIssueDirective}
            className="xl:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Emitir Nova Diretiva</h3>
            <select
              value={dirTeam}
              onChange={(e) => setDirTeam(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {teams.map((t) => (
                <option key={t.id} value={t.name}>{t.name}</option>
              ))}
            </select>
            <input
              type="text"
              value={dirTitle}
              onChange={(e) => setDirTitle(e.target.value)}
              placeholder="Título da orientação operacional"
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={dirPriority}
                onChange={(e) => setDirPriority(e.target.value as 'Alta' | 'Normal')}
                className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="Normal">Normal</option>
                <option value="Alta">Alta</option>
              </select>
              <input
                type="date"
                value={dirDue}
                onChange={(e) => setDirDue(e.target.value)}
                className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
              />
            </div>
            <textarea
              rows={3}
              value={dirText}
              onChange={(e) => setDirText(e.target.value)}
              placeholder="Instruções detalhadas para o líder da equipa..."
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Emitir Diretiva</span>
            </button>
          </form>

          <div className="xl:col-span-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Diretivas Emitidas ({directives.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {directives.map((d) => (
                <div key={d.id} className="p-5 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {d.title}
                        <span className="font-mono text-slate-400 ml-2">{d.number}</span>
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {d.teamName} · Prioridade {d.priority} · Prazo {formatShortTrainingDate(d.dueDate)}
                      </div>
                    </div>
                    <span className="font-semibold capitalize text-slate-700 dark:text-slate-200">
                      {d.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{d.instructions}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {d.status !== 'concluida' && (
                      <button
                        type="button"
                        onClick={() => advanceDirective(d)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{d.status === 'pendente' ? 'Marcar em curso' : 'Concluir diretiva'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openDirectiveDoc(d)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Abrir PDF</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'evaluations' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <form
            onSubmit={handleSaveEvaluation}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-blue-900 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Avaliar Desempenho da Equipa</h3>
            </div>
            <select
              value={evalTeam}
              onChange={(e) => setEvalTeam(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {teams.map((t) => (
                <option key={t.id} value={t.name}>{t.name}</option>
              ))}
            </select>
            <div className="space-y-3">
              {[
                { label: 'Disciplina', value: discipline, set: setDiscipline },
                { label: 'Pontualidade', value: punctuality, set: setPunctuality },
                { label: 'Fardamento', value: uniform, set: setUniform },
                { label: 'Trabalho em Equipa', value: teamwork, set: setTeamwork },
              ].map((c) => (
                <div key={c.label} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{c.label}</span>
                    <span className="font-mono font-bold tabular-nums">{c.value} / 25</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={25}
                    value={c.value}
                    onChange={(e) => c.set(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              ))}
            </div>
            <textarea
              rows={2}
              value={evalNotes}
              onChange={(e) => setEvalNotes(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-semibold cursor-pointer"
            >
              Gravar e Emitir Avaliação ({discipline + punctuality + uniform + teamwork}/100)
            </button>
          </form>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Avaliações Emitidas ({evaluations.length})
              </h3>
            </div>
            {evaluations.length === 0 ? (
              <div className="p-8 text-center text-slate-500">Nenhuma avaliação emitida neste treino.</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {evaluations.map((ev) => (
                  <div key={ev.id} className="px-5 py-3.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">{ev.teamName}</div>
                      <div className="text-slate-500 font-mono text-[11px]">{ev.number}</div>
                    </div>
                    <span className="font-mono font-bold text-sm tabular-nums text-emerald-700 dark:text-emerald-400">
                      {ev.total}/100
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'activities' && (
        <div className="space-y-6 text-xs">
          <form
            onSubmit={handleCreateActivity}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 grid grid-cols-1 md:grid-cols-5 gap-3"
          >
            <input
              type="text"
              value={actTitle}
              onChange={(e) => setActTitle(e.target.value)}
              placeholder="Nova atividade (ex: Acampamento de treino)"
              className="md:col-span-2 p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              type="date"
              value={actDate}
              onChange={(e) => setActDate(e.target.value)}
              className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
            />
            <select
              value={actTeam}
              onChange={(e) => setActTeam(e.target.value)}
              className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {teams.map((t) => (
                <option key={t.id} value={t.name}>{t.name}</option>
              ))}
            </select>
            <button
              type="submit"
              className="py-2.5 px-4 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-semibold cursor-pointer inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-4 h-4" />
              <span>Criar</span>
            </button>
            <input
              type="text"
              value={actLocation}
              onChange={(e) => setActLocation(e.target.value)}
              placeholder="Local"
              className="md:col-span-5 p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </form>

          <div className="space-y-4">
            {activities.map((a) => (
              <div
                key={a.id}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-sm text-slate-900 dark:text-white">
                      {a.title}
                      <span className="font-mono text-xs text-slate-400 ml-2">{a.number}</span>
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      {a.leadTeam} · {a.location} · {formatShortTrainingDate(a.date)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => emitActivityBriefing(a)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Emitir Guia Operacional</span>
                  </button>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {a.tasks.map((tk) => (
                    <label key={tk.id} className="py-2 flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tk.done}
                        onChange={() => toggleTask(a.id, tk.id)}
                        className="h-4 w-4 accent-emerald-600"
                      />
                      <span className={tk.done ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}>
                        {tk.label}
                      </span>
                    </label>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={taskDraft[a.id] || ''}
                    onChange={(e) => setTaskDraft((prev) => ({ ...prev, [a.id]: e.target.value }))}
                    placeholder="Adicionar nova tarefa..."
                    className="flex-1 p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => addTask(a.id)}
                    className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 text-white font-semibold cursor-pointer"
                  >
                    Adicionar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
