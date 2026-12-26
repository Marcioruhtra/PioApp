import React, { useEffect, useState } from 'react';
import { Check, FileText, Printer, UserPlus, X } from 'lucide-react';
import {
  JuniorCircular,
  JuniorEmittedDocument,
  JuniorEnrollment,
  JuniorLeave,
  JuniorMeeting,
  JuniorMember,
  createInitialTrainingEnrollments,
  createInitialTrainingMeetings,
  createInitialTrainingMembers,
  formatShortTrainingDate,
} from '../../data/juniorTrainingFixtures';

interface JuniorSecretaryWorkspaceProps {
  traineeName: string;
  activeTab: string;
  onTabChange: (tab: string) => void;
  onCompleteMission: (missionId: string) => void;
  onEmitDocument: (doc: JuniorEmittedDocument) => void;
  onRecordLog: (action: string, detail: string) => void;
  resetToken: number;
}

const TABS = [
  { id: 'members', label: 'Membros e Fichas' },
  { id: 'enrollments', label: 'Inscrições' },
  { id: 'minutes', label: 'Atas e Chamada' },
  { id: 'declarations', label: 'Declarações' },
  { id: 'circulars', label: 'Circulares' },
];

export const JuniorSecretaryWorkspace: React.FC<JuniorSecretaryWorkspaceProps> = ({
  traineeName,
  activeTab,
  onTabChange,
  onCompleteMission,
  onEmitDocument,
  onRecordLog,
  resetToken,
}) => {
  const [members, setMembers] = useState<JuniorMember[]>(createInitialTrainingMembers);
  const [enrollments, setEnrollments] = useState<JuniorEnrollment[]>(createInitialTrainingEnrollments);
  const [meetings, setMeetings] = useState<JuniorMeeting[]>(createInitialTrainingMeetings);
  const [circulars, setCirculars] = useState<JuniorCircular[]>([]);
  const [leaves, setLeaves] = useState<JuniorLeave[]>([]);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Novo membro
  const [newName, setNewName] = useState('');
  const [newBi, setNewBi] = useState('');
  const [newPhone, setNewPhone] = useState('+244 923 555 000');
  const [newTeam, setNewTeam] = useState('Águias de Benguela');
  const [newCategory, setNewCategory] = useState<'aspirante' | 'embaixador' | 'lider'>('aspirante');

  // Ata e chamada
  const [selectedMeetingId, setSelectedMeetingId] = useState('MT-01');
  const [agendaInput, setAgendaInput] = useState(createInitialTrainingMeetings()[0].agenda);
  const [decisionsInput, setDecisionsInput] = useState(createInitialTrainingMeetings()[0].decisions);

  // Declaração & Licença
  const [decMemberId, setDecMemberId] = useState('FM-01');
  const [decPurpose, setDecPurpose] = useState('Comprovativo de filiação ativa para fins escolares');
  const [leaveStart, setLeaveStart] = useState(new Date().toISOString().slice(0, 10));
  const [leaveEnd, setLeaveEnd] = useState(new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState('Viagem familiar');

  // Circular
  const [circTitle, setCircTitle] = useState('');
  const [circAudience, setCircAudience] = useState('Todos os membros e encarregados');
  const [circContent, setCircContent] = useState('');

  useEffect(() => {
    const initMeetings = createInitialTrainingMeetings();
    setMembers(createInitialTrainingMembers());
    setEnrollments(createInitialTrainingEnrollments());
    setMeetings(initMeetings);
    setSelectedMeetingId(initMeetings[0].id);
    setAgendaInput(initMeetings[0].agenda);
    setDecisionsInput(initMeetings[0].decisions);
    setCirculars([]);
    setLeaves([]);
    setFeedback(null);
  }, [resetToken]);

  const currentMeeting = meetings.find((m) => m.id === selectedMeetingId) || meetings[0];
  const pendingEnrollments = enrollments.filter((e) => e.status === 'pendente').length;

  const notify = (kind: 'ok' | 'err', text: string) => setFeedback({ kind, text });

  const openMemberSheet = (m: JuniorMember) => {
    onEmitDocument({
      id: m.id,
      number: `FICHA-FORM-${m.manualNumber}`,
      kindLabel: 'Ficha Cadastral',
      title: `Ficha de Membro · ${m.fullName}`,
      subtitle: 'Secretaria Geral · Cadastro Prático',
      issuedAt: new Date().toISOString(),
      issuedBy: traineeName,
      roleLabel: 'Secretário Júnior (Formação)',
      highlights: [
        { label: 'Matrícula', value: m.manualNumber },
        { label: 'Categoria', value: m.category },
        { label: 'Equipa', value: m.team },
        { label: 'B.I. (Angola)', value: m.biNumber },
        { label: 'Telefone', value: m.phone },
        { label: 'Documentação', value: m.docStatus === 'regularizado' ? 'Regularizado' : 'Falta documento' },
      ],
      signatureLeft: 'O Secretário Júnior',
      signatureRight: 'O Membro / Encarregado',
    });
  };

  const handleRegisterMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (newName.trim().length < 3 || newBi.trim().length < 5) {
      notify('err', 'Informe o nome completo e um número de B.I. exemplo.');
      return;
    }
    const manualNumber = `EMB-EX-${String(members.length + 1).padStart(3, '0')}`;
    const created: JuniorMember = {
      id: `FM-${Date.now()}`,
      manualNumber,
      fullName: newName.trim(),
      birthDate: '2008-05-15',
      category: newCategory,
      team: newTeam,
      phone: newPhone.trim(),
      biNumber: newBi.trim().toUpperCase(),
      docStatus: 'regularizado',
      quotaDebtInCents: 0,
      status: 'ativo',
    };
    setMembers((prev) => [created, ...prev]);
    setNewName('');
    setNewBi('');
    onCompleteMission('s_member');
    onRecordLog('Novo Membro Registado', `${created.fullName} (${manualNumber})`);
    notify('ok', `Membro "${created.fullName}" registado com matrícula ${manualNumber}.`);
    openMemberSheet(created);
  };

  const handleApproveEnrollment = (en: JuniorEnrollment) => {
    const manualNumber = `EMB-EX-${String(members.length + 1).padStart(3, '0')}`;
    const newMember: JuniorMember = {
      id: `FM-${Date.now()}`,
      manualNumber,
      fullName: en.fullName,
      birthDate: en.birthDate,
      category: en.category,
      team: en.team,
      phone: en.phone,
      biNumber: en.biNumber,
      docStatus: en.hasBi && en.hasPhoto ? 'regularizado' : 'falta_documento',
      quotaDebtInCents: 0,
      status: 'ativo',
    };
    setEnrollments((prev) =>
      prev.map((item) => (item.id === en.id ? { ...item, status: 'aprovado' } : item))
    );
    setMembers((prev) => [newMember, ...prev]);
    onCompleteMission('s_enrollment');
    onRecordLog('Inscrição Aprovada', `${en.protocol} · ${en.fullName} (${manualNumber})`);
    notify('ok', `Inscrição ${en.protocol} aprovada e comprovativo emitido.`);
    onEmitDocument({
      id: `CERT-${en.id}`,
      number: `CERT-FORM-2026-${String(members.length + 1).padStart(3, '0')}`,
      kindLabel: 'Comprovativo de Inscrição',
      title: `Certificado de Inscrição · ${en.fullName}`,
      subtitle: 'Secretaria Geral · Triagem de Candidaturas',
      issuedAt: new Date().toISOString(),
      issuedBy: traineeName,
      roleLabel: 'Secretário Júnior (Formação)',
      highlights: [
        { label: 'Protocolo', value: en.protocol },
        { label: 'Matrícula Atribuída', value: manualNumber },
        { label: 'Categoria', value: en.category },
        { label: 'Equipa', value: en.team },
        { label: 'B.I.', value: en.biNumber },
      ],
      bodyLines: ['Candidatura validada no exercício prático de Secretário Júnior.'],
      signatureLeft: 'O Secretário Júnior',
      signatureRight: 'Direção do Clube',
    });
  };

  const handleRequestMissingDoc = (en: JuniorEnrollment) => {
    setEnrollments((prev) =>
      prev.map((item) =>
        item.id === en.id
          ? { ...item, status: 'pendente_doc', note: 'Solicitada fotografia tipo passe atualizada.' }
          : item
      )
    );
    onCompleteMission('s_enrollment');
    onRecordLog('Pedido de Documento', `${en.protocol} · Solicitada foto atualizada`);
    notify('ok', `Pedido de regularização documental enviado ao protocolo ${en.protocol}.`);
  };

  const setAttendance = (memberId: string, status: 'presente' | 'falta' | 'justificada') => {
    setMeetings((prev) =>
      prev.map((mt) =>
        mt.id === currentMeeting.id
          ? { ...mt, attendance: { ...mt.attendance, [memberId]: status } }
          : mt
      )
    );
  };

  const handleEmitMinute = () => {
    const minuteNumber = `ATA-FORM-2026-${String(meetings.filter((m) => m.minuteNumber).length + 1).padStart(3, '0')}`;
    const updatedAttendance = currentMeeting.attendance;
    setMeetings((prev) =>
      prev.map((mt) =>
        mt.id === currentMeeting.id
          ? { ...mt, agenda: agendaInput, decisions: decisionsInput, minuteNumber }
          : mt
      )
    );
    const presentCount = members.filter((m) => updatedAttendance[m.id] === 'presente').length;
    onCompleteMission('s_minute');
    onRecordLog('Ata Emitida', `${minuteNumber} · ${presentCount}/${members.length} presentes`);
    notify('ok', `Ata ${minuteNumber} emitida com mapa de presenças.`);
    onEmitDocument({
      id: `ATA-${Date.now()}`,
      number: minuteNumber,
      kindLabel: 'Ata Oficial',
      title: `Ata · ${currentMeeting.title}`,
      subtitle: `${currentMeeting.location} · ${formatShortTrainingDate(currentMeeting.date)}`,
      issuedAt: new Date().toISOString(),
      issuedBy: traineeName,
      roleLabel: 'Secretário Júnior (Formação)',
      highlights: [
        { label: 'Data', value: formatShortTrainingDate(currentMeeting.date) },
        { label: 'Presentes', value: `${presentCount} de ${members.length}` },
      ],
      bodyLines: [`Ordem de trabalhos:\n${agendaInput}`, `Deliberações:\n${decisionsInput}`],
      table: {
        headers: ['Membro', 'Equipa', 'Presença'],
        rows: members.map((m) => [
          m.fullName,
          m.team,
          (updatedAttendance[m.id] || 'falta').toUpperCase(),
        ]),
      },
      signatureLeft: 'O Secretário Júnior',
      signatureRight: 'Presidente da Reunião',
    });
  };

  const handleEmitDeclaration = (e: React.FormEvent) => {
    e.preventDefault();
    const member = members.find((m) => m.id === decMemberId);
    if (!member) return;
    const number = `DEC-FORM-2026-${String(Date.now()).slice(-4)}`;
    onCompleteMission('s_declaration');
    onRecordLog('Declaração Emitida', `${number} · ${member.fullName}`);
    notify('ok', `Declaração ${number} emitida para ${member.fullName}.`);
    onEmitDocument({
      id: `DEC-${Date.now()}`,
      number,
      kindLabel: 'Declaração Oficial',
      title: `Declaração de Filiação · ${member.fullName}`,
      subtitle: 'Secretaria Geral · Expedição de Documentos',
      issuedAt: new Date().toISOString(),
      issuedBy: traineeName,
      roleLabel: 'Secretário Júnior (Formação)',
      highlights: [
        { label: 'Membro', value: member.fullName },
        { label: 'Matrícula', value: member.manualNumber },
        { label: 'B.I.', value: member.biNumber },
        { label: 'Finalidade', value: decPurpose.trim() || 'Fins convenientes' },
      ],
      bodyLines: [
        `Declara-se, para os devidos efeitos, que ${member.fullName}, portador(a) do B.I. n.º ${member.biNumber}, é membro ativo na categoria de ${member.category} e integra a equipa ${member.team}.`,
      ],
      signatureLeft: 'O Secretário Júnior',
      signatureRight: 'A Direção Geral',
    });
  };

  const handleRegisterLeave = () => {
    const member = members.find((m) => m.id === decMemberId);
    if (!member) return;
    const newLeave: JuniorLeave = {
      id: `LV-${Date.now()}`,
      memberName: member.fullName,
      category: 'Licença Temporária',
      startDate: leaveStart,
      endDate: leaveEnd,
      reason: leaveReason.trim() || 'Ausência justificada',
      createdAt: new Date().toISOString(),
    };
    setLeaves((prev) => [newLeave, ...prev]);
    setMembers((prev) =>
      prev.map((m) => (m.id === member.id ? { ...m, status: 'licenca' } : m))
    );
    onCompleteMission('s_declaration');
    onRecordLog('Licença Registada', `${member.fullName} · ${leaveStart} a ${leaveEnd}`);
    notify('ok', `Licença temporária registada para ${member.fullName} (aguardaria validação da Tesouraria).`);
  };

  const handleEmitCircular = (e: React.FormEvent) => {
    e.preventDefault();
    if (circTitle.trim().length < 3 || circContent.trim().length < 10) {
      notify('err', 'Preencha o título e o texto da circular oficial.');
      return;
    }
    const number = `CIRC-FORM-2026-${String(circulars.length + 1).padStart(3, '0')}`;
    const item: JuniorCircular = {
      id: `CIR-${Date.now()}`,
      number,
      title: circTitle.trim(),
      audience: circAudience.trim() || 'Todos os membros',
      content: circContent.trim(),
      issuedAt: new Date().toISOString(),
    };
    setCirculars((prev) => [item, ...prev]);
    setCircTitle('');
    setCircContent('');
    onCompleteMission('s_circular');
    onRecordLog('Circular Publicada', `${number} · ${item.title}`);
    notify('ok', `Circular ${number} publicada com pré-visualização para impressão.`);
    onEmitDocument({
      id: item.id,
      number: item.number,
      kindLabel: 'Circular Oficial',
      title: item.title,
      subtitle: `Destinatários: ${item.audience}`,
      issuedAt: item.issuedAt,
      issuedBy: traineeName,
      roleLabel: 'Secretário Júnior (Formação)',
      highlights: [
        { label: 'Destinatários', value: item.audience },
        { label: 'Origem', value: 'Secretaria Geral (Formação)' },
      ],
      bodyLines: [item.content],
      signatureLeft: 'O Secretário Júnior',
      signatureRight: 'Visto da Direção',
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
            {tab.id === 'enrollments' && pendingEnrollments > 0 ? ` (${pendingEnrollments})` : ''}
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

      {/* TAB 1: Membros e Fichas */}
      {activeTab === 'members' && (
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
          <form
            onSubmit={handleRegisterMember}
            className="xl:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 text-xs h-fit"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-blue-900 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Registar Novo Membro</h3>
            </div>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nome completo fictício"
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              value={newBi}
              onChange={(e) => setNewBi(e.target.value)}
              placeholder="Nº B.I. exemplo (ex: 007654321LA040)"
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
            />
            <input
              type="text"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="Telefone"
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as typeof newCategory)}
                className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="aspirante">Aspirante</option>
                <option value="embaixador">Embaixador</option>
                <option value="lider">Líder</option>
              </select>
              <select
                value={newTeam}
                onChange={(e) => setNewTeam(e.target.value)}
                className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option>Águias de Benguela</option>
                <option>Leões do Kuito</option>
                <option>Pioneiros do Huambo</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-semibold cursor-pointer"
            >
              Cadastrar e Emitir Ficha
            </button>
          </form>

          <div className="xl:col-span-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Base de Membros Exemplo ({members.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {members.map((m) => (
                <div key={m.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {m.fullName}
                      <span className="font-mono text-[11px] text-slate-400 ml-2">{m.manualNumber}</span>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {m.category} · {m.team} · {m.status === 'licenca' ? 'Em licença' : m.docStatus === 'falta_documento' ? 'Falta documento' : 'Regularizado'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openMemberSheet(m)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Emitir Ficha</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Inscrições */}
      {activeTab === 'enrollments' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Triagem de Inscrições (Exemplo)</h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {enrollments.map((en) => (
              <div key={en.id} className="p-5 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {en.fullName}
                      <span className="font-mono text-slate-400 ml-2">{en.protocol}</span>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {en.category} · {en.team} · B.I.: {en.hasBi ? 'Anexado' : 'Em falta'} · Foto: {en.hasPhoto ? 'Anexada' : 'Em falta'}
                    </div>
                    {en.note && <div className="text-amber-700 dark:text-amber-400 mt-1">{en.note}</div>}
                  </div>
                  <span className="font-semibold capitalize text-slate-700 dark:text-slate-200">
                    {en.status.replace('_', ' ')}
                  </span>
                </div>
                {en.status === 'pendente' && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleApproveEnrollment(en)}
                      className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Aprovar e Emitir Comprovativo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRequestMissingDoc(en)}
                      className="px-3.5 py-2 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 font-semibold cursor-pointer"
                    >
                      Solicitar documento em falta
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Atas e Chamada */}
      {activeTab === 'minutes' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{currentMeeting.title}</h3>
              <p className="text-slate-500 mt-0.5">
                {currentMeeting.location} · {formatShortTrainingDate(currentMeeting.date)}
                {currentMeeting.minuteNumber ? ` · Última emissão: ${currentMeeting.minuteNumber}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={handleEmitMinute}
              className="px-4 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Emitir Ata Oficial</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            {members.map((m) => {
              const st = currentMeeting.attendance[m.id] || 'falta';
              return (
                <div key={m.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-900 dark:text-white">{m.fullName}</span>
                  <div className="inline-flex gap-1">
                    {(['presente', 'justificada', 'falta'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setAttendance(m.id, opt)}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold capitalize cursor-pointer border ${
                          st === opt
                            ? opt === 'presente'
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : opt === 'justificada'
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-rose-700 text-white border-rose-700'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Ordem de trabalhos</label>
              <textarea
                rows={4}
                value={agendaInput}
                onChange={(e) => setAgendaInput(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Deliberações e notas</label>
              <textarea
                rows={4}
                value={decisionsInput}
                onChange={(e) => setDecisionsInput(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Declarações e Licenças */}
      {activeTab === 'declarations' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <form
            onSubmit={handleEmitDeclaration}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Emitir Declaração Oficial</h3>
            <select
              value={decMemberId}
              onChange={(e) => setDecMemberId(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.fullName} ({m.manualNumber})</option>
              ))}
            </select>
            <textarea
              rows={3}
              value={decPurpose}
              onChange={(e) => setDecPurpose(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Emitir Declaração</span>
            </button>
          </form>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Registar Licença Temporária</h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                value={leaveStart}
                onChange={(e) => setLeaveStart(e.target.value)}
                className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
              />
              <input
                type="date"
                value={leaveEnd}
                onChange={(e) => setLeaveEnd(e.target.value)}
                className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
              />
            </div>
            <input
              type="text"
              value={leaveReason}
              onChange={(e) => setLeaveReason(e.target.value)}
              placeholder="Motivo da licença"
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <button
              type="button"
              onClick={handleRegisterLeave}
              className="w-full py-2.5 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white font-semibold cursor-pointer"
            >
              Registar Licença (Simulação)
            </button>
            {leaves.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                {leaves.map((lv) => (
                  <div key={lv.id} className="text-[11px] text-slate-600 dark:text-slate-300">
                    {lv.memberName} · {formatShortTrainingDate(lv.startDate)} a {formatShortTrainingDate(lv.endDate)}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: Circulares */}
      {activeTab === 'circulars' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <form
            onSubmit={handleEmitCircular}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Redigir Circular Oficial</h3>
            <input
              type="text"
              value={circTitle}
              onChange={(e) => setCircTitle(e.target.value)}
              placeholder="Ex: Convocatória para reunião geral mensal"
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              value={circAudience}
              onChange={(e) => setCircAudience(e.target.value)}
              placeholder="Destinatários"
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <textarea
              rows={4}
              value={circContent}
              onChange={(e) => setCircContent(e.target.value)}
              placeholder="Escreva o comunicado oficial..."
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Publicar e Emitir Circular</span>
            </button>
          </form>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Circulares Publicadas ({circulars.length})
              </h3>
            </div>
            {circulars.length === 0 ? (
              <div className="p-8 text-center text-slate-500">Nenhuma circular publicada neste treino ainda.</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {circulars.map((c) => (
                  <div key={c.id} className="px-5 py-3.5">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {c.title}
                      <span className="font-mono text-slate-400 ml-2">{c.number}</span>
                    </div>
                    <p className="text-slate-500 mt-1 line-clamp-2">{c.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
