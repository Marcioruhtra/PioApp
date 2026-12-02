import React, { useMemo, useRef, useState } from 'react';
import {
  Send,
  MessageSquare,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Paperclip,
  Eye,
  Download,
  Users,
  Search,
  CheckCheck,
  Clock,
  FileText,
  X,
} from 'lucide-react';
import { useClub } from '../../context/ClubContext';
import { MemberCategory, Message, MessageAttachment } from '../../types';
import { formatDateAO, formatDateTimeAO } from '../../utils/date';
import {
  downloadDocumentFile,
  formatAttachmentSize,
  processMessageAttachmentFile,
} from '../../utils/fileUpload';
import {
  buildMessageRecipientSummary,
  computeMessageReadStats,
  resolveMessageRecipients,
} from '../../utils/messageUtils';
import { getMemberTeamLabel } from '../../services/accountSyncService';
import { Modal } from '../common/Modal';
import { DocumentViewerModal, ViewingDocumentPayload } from '../common/DocumentViewerModal';

const CATEGORY_OPTIONS: Array<{ id: MemberCategory; label: string }> = [
  { id: 'embaixador', label: 'Embaixadores' },
  { id: 'lider', label: 'Líderes' },
  { id: 'aspirante', label: 'Aspirantes' },
];

export const MessagingModule: React.FC = () => {
  const { state, sendMessage, deleteMessage, can, currentUser } = useClub();
  const attachmentInputRef = useRef<HTMLInputElement>(null);

  // Destinatários e Seleção Avançada
  const [recipientType, setRecipientType] = useState<Message['recipientType']>('member');
  const [recipientId, setRecipientId] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [selectedUnitNames, setSelectedUnitNames] = useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<MemberCategory[]>([]);
  const [targetStatusFilter, setTargetStatusFilter] = useState<'ativo' | 'inativo' | 'todos'>('ativo');
  const [memberSearch, setMemberSearch] = useState('');
  const [memberTeamFilter, setMemberTeamFilter] = useState('todas');
  const [memberCatFilter, setMemberCatFilter] = useState<'todas' | MemberCategory>('todas');

  // Conteúdo, Confirmação e Anexos
  const [subject, setSubject] = useState('');
  const [content, setContent] = useState('');
  const [requireReadConfirmation, setRequireReadConfirmation] = useState(true);
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  const [isProcessingAttachment, setIsProcessingAttachment] = useState(false);

  // UI Estado
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [messageToDelete, setMessageToDelete] = useState<{ id: string; subject: string } | null>(null);
  const [viewingAttachment, setViewingAttachment] = useState<ViewingDocumentPayload | null>(null);
  const [readReportMessage, setReadReportMessage] = useState<Message | null>(null);
  const [readReportSearch, setReadReportSearch] = useState('');
  const [historySearch, setHistorySearch] = useState('');

  const units = state.settings.units || [];

  const eligibleMembersPool = useMemo(() => {
    return (state.members || [])
      .filter((m) => m.status !== 'arquivado' && m.status !== 'transferido')
      .slice()
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt'));
  }, [state.members]);

  const filteredAdvancedMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return eligibleMembersPool.filter((m) => {
      if (targetStatusFilter !== 'todos' && m.status !== targetStatusFilter) return false;
      if (memberTeamFilter !== 'todas' && (m.unitOrTeam || '') !== memberTeamFilter) return false;
      if (memberCatFilter !== 'todas' && m.category !== memberCatFilter) return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.manualNumber.toLowerCase().includes(q) ||
        getMemberTeamLabel(m, state.users).toLowerCase().includes(q)
      );
    });
  }, [
    eligibleMembersPool,
    targetStatusFilter,
    memberTeamFilter,
    memberCatFilter,
    memberSearch,
    state.users,
  ]);

  const currentCriteria = useMemo(
    () => ({
      recipientType,
      recipientId: recipientType === 'all' ? 'all' : recipientId,
      recipientIds: selectedMemberIds,
      recipientUnitNames: selectedUnitNames,
      recipientCategories: selectedCategories,
      targetStatusFilter,
    }),
    [
      recipientType,
      recipientId,
      selectedMemberIds,
      selectedUnitNames,
      selectedCategories,
      targetStatusFilter,
    ]
  );

  const previewResolvedRecipients = useMemo(
    () => resolveMessageRecipients(currentCriteria, state.members),
    [currentCriteria, state.members]
  );

  const handleAttachmentChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setFeedback(null);
    setIsProcessingAttachment(true);
    try {
      const processedList: MessageAttachment[] = [];
      for (const file of files) {
        const processed = await processMessageAttachmentFile(file);
        processedList.push(processed);
      }
      setAttachments((prev) => [...prev, ...processedList]);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Não foi possível anexar o ficheiro (máximo 3 MB por ficheiro).',
      });
    } finally {
      setIsProcessingAttachment(false);
      if (attachmentInputRef.current) attachmentInputRef.current.value = '';
    }
  };

  const resetForm = () => {
    setSubject('');
    setContent('');
    setRecipientId('');
    setSelectedMemberIds([]);
    setSelectedUnitNames([]);
    setSelectedCategories([]);
    setAttachments([]);
    setMemberSearch('');
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !content.trim()) {
      setFeedback({
        type: 'error',
        message: 'Por favor, preencha o assunto e o conteúdo da mensagem.',
      });
      return;
    }

    if (recipientType !== 'all' && previewResolvedRecipients.length === 0) {
      setFeedback({
        type: 'error',
        message: 'Selecione pelo menos um destinatário válido (membro, equipa ou categoria).',
      });
      return;
    }

    setIsSubmitting(true);
    const summaryLabel = buildMessageRecipientSummary(currentCriteria, previewResolvedRecipients);

    const res = sendMessage({
      senderId: currentUser.id,
      senderName: currentUser.name,
      recipientType,
      recipientId:
        recipientType === 'all'
          ? 'all'
          : recipientType === 'custom'
          ? 'custom'
          : recipientId,
      recipientIds: recipientType === 'custom' ? selectedMemberIds : undefined,
      recipientUnitNames:
        recipientType === 'custom'
          ? selectedUnitNames
          : recipientType === 'unit' && recipientId
          ? [recipientId]
          : undefined,
      recipientCategories:
        recipientType === 'custom'
          ? selectedCategories
          : recipientType === 'category' && recipientId
          ? [recipientId as MemberCategory]
          : undefined,
      targetStatusFilter,
      recipientSummaryLabel: summaryLabel,
      requireReadConfirmation,
      attachments: attachments.length > 0 ? attachments : undefined,
      subject: subject.trim(),
      content: content.trim(),
    });

    setIsSubmitting(false);
    if (res.success) {
      setFeedback({
        type: 'success',
        message: `Mensagem enviada com sucesso para ${previewResolvedRecipients.length} destinatário(s)!`,
      });
      resetForm();
    } else {
      setFeedback({ type: 'error', message: res.error || 'Erro ao enviar mensagem.' });
    }
  };

  const sentMessages = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return [...(state.messages || [])]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .filter((msg) => {
        if (!q) return true;
        return (
          msg.subject.toLowerCase().includes(q) ||
          msg.content.toLowerCase().includes(q) ||
          (msg.recipientSummaryLabel || '').toLowerCase().includes(q) ||
          msg.senderName.toLowerCase().includes(q)
        );
      });
  }, [state.messages, historySearch]);

  const activeReadReportStats = useMemo(() => {
    if (!readReportMessage) return null;
    const latest = (state.messages || []).find((m) => m.id === readReportMessage.id) || readReportMessage;
    return computeMessageReadStats(latest, state.members);
  }, [readReportMessage, state.messages, state.members]);

  if (!can('messaging', 'VIEW')) {
    return (
      <div className="p-6 text-xs text-slate-600">
        Sem permissão para aceder ao módulo de mensagens.
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      {/* Topo */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-blue-900 shrink-0" />
            <h1 className="text-xl font-black text-slate-900 tracking-tight">
              Central de Mensagens e Comunicados
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Envie comunicados com seleção avançada de destinatários, anexos até 3 MB e acompanhamento da taxa de confirmação de leitura.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between shadow-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span className="font-semibold">{feedback.message}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-xs font-bold px-2 py-0.5 cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Formulário de Envio */}
      {can('messaging', 'CREATE') && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
              <Send className="w-4 h-4 text-blue-900" />
              <span>Nova Mensagem / Comunicado Oficial</span>
            </h2>
            <span className="text-xs font-semibold text-blue-900 tabular-nums">
              Alcance estimado: {previewResolvedRecipients.length} destinatário(s)
            </span>
          </div>

          <form onSubmit={handleSendMessage} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Modo de Destinatários</label>
                <select
                  value={recipientType}
                  onChange={(e) => {
                    const nextType = e.target.value as Message['recipientType'];
                    setRecipientType(nextType);
                    setRecipientId('');
                  }}
                  className="w-full p-2.5 border border-slate-300 rounded-lg bg-white font-medium focus:ring-1 focus:ring-blue-900"
                >
                  <option value="member">Membro Específico</option>
                  <option value="custom">Seleção Avançada (Múltiplos Alvos)</option>
                  <option value="unit">Equipa Inteira</option>
                  <option value="category">Categoria (Embaixador, Líder, Aspirante)</option>
                  <option value="all">Todo o Clube (Broadcast Geral)</option>
                </select>
              </div>

              {recipientType === 'member' && (
                <div className="sm:col-span-1 lg:col-span-2">
                  <label className="block text-slate-700 font-semibold mb-1">Selecionar Membro *</label>
                  <select
                    value={recipientId}
                    onChange={(e) => setRecipientId(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-lg bg-white font-medium focus:ring-1 focus:ring-blue-900"
                    required={recipientType === 'member'}
                  >
                    <option value="">-- Selecione o membro --</option>
                    {eligibleMembersPool.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.fullName} — {m.manualNumber} ({m.category} · {getMemberTeamLabel(m, state.users)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {recipientType === 'unit' && (
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Selecionar Equipa *</label>
                  <select
                    value={recipientId}
                    onChange={(e) => setRecipientId(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-lg bg-white font-medium focus:ring-1 focus:ring-blue-900"
                    required={recipientType === 'unit'}
                  >
                    <option value="">-- Selecione a equipa --</option>
                    {units.map((u) => (
                      <option key={u.id} value={u.name}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {recipientType === 'category' && (
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Selecionar Categoria *</label>
                  <select
                    value={recipientId}
                    onChange={(e) => setRecipientId(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-lg bg-white font-medium focus:ring-1 focus:ring-blue-900"
                    required={recipientType === 'category'}
                  >
                    <option value="">-- Selecione a categoria --</option>
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {recipientType !== 'member' && (
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Estado dos Membros</label>
                  <select
                    value={targetStatusFilter}
                    onChange={(e) =>
                      setTargetStatusFilter(e.target.value as 'ativo' | 'inativo' | 'todos')
                    }
                    className="w-full p-2.5 border border-slate-300 rounded-lg bg-white font-medium focus:ring-1 focus:ring-blue-900"
                  >
                    <option value="ativo">Apenas Membros Ativos</option>
                    <option value="todos">Ativos e Inativos</option>
                    <option value="inativo">Apenas Inativos</option>
                  </select>
                </div>
              )}
            </div>

            {/* Painel de Seleção Avançada de Destinatários */}
            {recipientType === 'custom' && (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-slate-800">
                    <Users className="w-4 h-4 text-blue-900" />
                    <span>Seleção Avançada de Destinatários</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-blue-900 tabular-nums">
                      {previewResolvedRecipients.length} destinatário(s) selecionado(s)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMemberIds([]);
                        setSelectedUnitNames([]);
                        setSelectedCategories([]);
                      }}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-200 rounded-md hover:bg-slate-100 text-slate-600 cursor-pointer"
                    >
                      Limpar Seleção
                    </button>
                  </div>
                </div>

                {/* Seleção Rápida por Equipas e Categorias */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-slate-700">
                      Equipas (Múltipla Escolha)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {units.length === 0 ? (
                        <span className="text-[11px] text-slate-400">Sem equipas configuradas.</span>
                      ) : (
                        units.map((u) => {
                          const active = selectedUnitNames.includes(u.name);
                          return (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() =>
                                setSelectedUnitNames((prev) =>
                                  prev.includes(u.name)
                                    ? prev.filter((name) => name !== u.name)
                                    : [...prev, u.name]
                                )
                              }
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                                active
                                  ? 'bg-blue-900 text-white border-blue-900'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {u.name}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-slate-700">
                      Categorias (Múltipla Escolha)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {CATEGORY_OPTIONS.map((cat) => {
                        const active = selectedCategories.includes(cat.id);
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() =>
                              setSelectedCategories((prev) =>
                                prev.includes(cat.id)
                                  ? prev.filter((c) => c !== cat.id)
                                  : [...prev, cat.id]
                              )
                            }
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'bg-blue-900 text-white border-blue-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {cat.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Pesquisa e Seleção Individual Múltipla */}
                <div className="space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                      <div className="relative flex-1 min-w-[180px]">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={memberSearch}
                          onChange={(e) => setMemberSearch(e.target.value)}
                          placeholder="Filtrar membros por nome ou matrícula..."
                          className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <select
                        value={memberTeamFilter}
                        onChange={(e) => setMemberTeamFilter(e.target.value)}
                        className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-700"
                      >
                        <option value="todas">Todas as equipas</option>
                        {units.map((u) => (
                          <option key={u.id} value={u.name}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={memberCatFilter}
                        onChange={(e) =>
                          setMemberCatFilter(e.target.value as 'todas' | MemberCategory)
                        }
                        className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-700"
                      >
                        <option value="todas">Todas as categorias</option>
                        {CATEGORY_OPTIONS.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedMemberIds((prev) =>
                          Array.from(new Set([...prev, ...filteredAdvancedMembers.map((m) => m.id)]))
                        )
                      }
                      className="px-2.5 py-1.5 font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer shrink-0"
                    >
                      Selecionar Filtrados ({filteredAdvancedMembers.length})
                    </button>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-lg max-h-48 overflow-y-auto divide-y divide-slate-100">
                    {filteredAdvancedMembers.length === 0 ? (
                      <div className="p-4 text-center text-slate-500">
                        Nenhum membro corresponde aos filtros.
                      </div>
                    ) : (
                      filteredAdvancedMembers.map((m) => {
                        const checked = selectedMemberIds.includes(m.id);
                        return (
                          <label
                            key={m.id}
                            className={`px-3 py-2 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                              checked ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setSelectedMemberIds((prev) =>
                                    prev.includes(m.id)
                                      ? prev.filter((id) => id !== m.id)
                                      : [...prev, m.id]
                                  )
                                }
                                className="rounded border-slate-300 text-blue-900 shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 truncate">{m.fullName}</p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  Nº {m.manualNumber} · {getMemberTeamLabel(m, state.users)} · {m.category}
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] font-semibold text-slate-500 shrink-0">
                              {m.status === 'ativo' ? 'Ativo' : 'Inativo'}
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Assunto da Mensagem *</label>
              <input
                type="text"
                placeholder="Ex: Convocação para Reunião Especial de Sábado"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Conteúdo da Mensagem *</label>
              <textarea
                rows={4}
                placeholder="Escreva aqui a mensagem ou instrução oficial a transmitir..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-1 focus:ring-blue-900"
                required
              />
            </div>

            {/* Anexos de Ficheiros (até 3 MB) */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <label className="block font-bold text-slate-800 flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-blue-900" />
                    <span>Anexar Ficheiros (Opcional · Máx. 3 MB por ficheiro)</span>
                  </label>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Suporta documentos PDF, imagens, folhas de cálculo ou texto até 3 MB.
                  </p>
                </div>
                <div>
                  <input
                    ref={attachmentInputRef}
                    type="file"
                    multiple
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv"
                    onChange={handleAttachmentChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isProcessingAttachment}
                    onClick={() => attachmentInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Paperclip className="w-3.5 h-3.5 text-blue-900" />
                    <span>{isProcessingAttachment ? 'A processar...' : 'Adicionar Anexo'}</span>
                  </button>
                </div>
              </div>

              {attachments.length > 0 && (
                <div className="space-y-1.5">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-3.5 h-3.5 text-blue-900 shrink-0" />
                        <span className="font-semibold text-slate-800 truncate">{att.fileName}</span>
                        <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                          {formatAttachmentSize(att.sizeBytes)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setViewingAttachment({
                              title: 'Pré-visualização de Anexo',
                              fileName: att.fileName,
                              base64: att.base64,
                            })
                          }
                          className="p-1 text-slate-500 hover:text-blue-900 rounded cursor-pointer"
                          title="Pré-visualizar"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                          }
                          className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                          title="Remover anexo"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <label className="inline-flex items-center gap-2 text-slate-700 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireReadConfirmation}
                  onChange={(e) => setRequireReadConfirmation(e.target.checked)}
                  className="rounded border-slate-300 text-blue-900"
                />
                <span>Solicitar confirmação explícita de leitura no Portal do Membro</span>
              </label>

              <button
                type="submit"
                disabled={isSubmitting || isProcessingAttachment}
                className="px-5 py-2.5 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-lg shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{isSubmitting ? 'A enviar...' : 'Enviar Mensagem / Comunicado'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Histórico de Mensagens Enviadas */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-blue-900" />
            <span>Histórico de Mensagens Enviadas ({sentMessages.length})</span>
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Pesquisar no histórico..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        {sentMessages.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Nenhuma mensagem encontrada no histórico.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {sentMessages.map((msg) => {
              let recipientDisplay = msg.recipientSummaryLabel || msg.recipientId;
              if (!msg.recipientSummaryLabel) {
                if (msg.recipientType === 'all') recipientDisplay = 'Todo o Clube (Broadcast)';
                else if (msg.recipientType === 'unit') recipientDisplay = `Equipa: ${msg.recipientId}`;
                else if (msg.recipientType === 'category')
                  recipientDisplay = `Categoria: ${msg.recipientId.toUpperCase()}`;
                else if (msg.recipientType === 'member') {
                  const mem = state.members.find((m) => m.id === msg.recipientId);
                  recipientDisplay = mem ? `Membro: ${mem.fullName}` : `Membro ID: ${msg.recipientId}`;
                }
              }

              const readStats = computeMessageReadStats(msg, state.members);

              return (
                <div key={msg.id} className="p-4 hover:bg-slate-50/70 transition-colors space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-black text-slate-900 text-sm">{msg.subject}</h3>
                      <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-blue-900">{recipientDisplay}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Enviado por <strong>{msg.senderName}</strong> em {formatDateAO(msg.createdAt)}
                        </span>
                      </div>
                    </div>

                    {can('messaging', 'ADMIN') && (
                      <button
                        onClick={() => setMessageToDelete({ id: msg.id, subject: msg.subject })}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                        title="Eliminar mensagem"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <p className="text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-200 whitespace-pre-line">
                    {msg.content}
                  </p>

                  {/* Anexos da Mensagem */}
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {msg.attachments.map((att) => (
                        <div
                          key={att.id}
                          className="inline-flex items-center gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                        >
                          <Paperclip className="w-3.5 h-3.5 text-blue-900 shrink-0" />
                          <span className="font-medium text-slate-800 max-w-[180px] truncate">
                            {att.fileName}
                          </span>
                          <span className="text-[10px] text-slate-400 tabular-nums">
                            {formatAttachmentSize(att.sizeBytes)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setViewingAttachment({
                                title: msg.subject,
                                subtitle: `Anexo enviado por ${msg.senderName}`,
                                fileName: att.fileName,
                                base64: att.base64,
                              })
                            }
                            className="p-1 text-blue-900 hover:bg-blue-100 rounded cursor-pointer"
                            title="Visualizar anexo"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadDocumentFile(att.base64, att.fileName)}
                            className="p-1 text-slate-600 hover:bg-slate-200 rounded cursor-pointer"
                            title="Baixar anexo"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Barra de Taxa de Leitura */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 shrink-0 tabular-nums">
                        <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
                        <span>
                          Taxa de Leitura: {readStats.readCount}/{readStats.totalRecipients} ({readStats.readRatePct}%)
                        </span>
                      </div>
                      <div className="flex-1 max-w-[180px] bg-slate-200 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-emerald-600 h-full rounded-full transition-all duration-300"
                          style={{ width: `${readStats.readRatePct}%` }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setReadReportSearch('');
                        setReadReportMessage(msg);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver Confirmações ({readStats.readCount}/{readStats.totalRecipients})</span>
                    </button>
                  </div>

                  {/* Respostas / Fio de Conversação */}
                  {msg.replies && msg.replies.length > 0 && (
                    <div className="mt-2 pl-4 border-l border-slate-300 space-y-2">
                      <div className="font-bold text-[11px] text-blue-900">
                        Respostas ({msg.replies.length}):
                      </div>
                      {msg.replies.map((rep) => (
                        <div
                          key={rep.id}
                          className="p-2.5 bg-blue-50/50 rounded-lg border border-blue-100 text-[11px]"
                        >
                          <div className="flex justify-between font-semibold text-slate-800">
                            <span>{rep.senderName}</span>
                            <span className="text-[10px] text-slate-400">
                              {formatDateAO(rep.createdAt)}
                            </span>
                          </div>
                          <p className="text-slate-700 mt-0.5">{rep.content}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal: Detalhes da Confirmação e Taxa de Leitura */}
      {readReportMessage && activeReadReportStats && (
        <Modal
          isOpen={Boolean(readReportMessage)}
          onClose={() => setReadReportMessage(null)}
          title="Relatório de Confirmação de Leitura"
          description={`${readReportMessage.subject} · ${activeReadReportStats.readCount} de ${activeReadReportStats.totalRecipients} destinatário(s) confirmaram (${activeReadReportStats.readRatePct}%)`}
          maxWidth="2xl"
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="text-lg font-black text-slate-900 tabular-nums">
                  {activeReadReportStats.totalRecipients}
                </div>
                <div className="text-[11px] text-slate-500">Destinatários</div>
              </div>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                <div className="text-lg font-black text-emerald-700 tabular-nums">
                  {activeReadReportStats.readCount}
                </div>
                <div className="text-[11px] text-emerald-800">Confirmados</div>
              </div>
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                <div className="text-lg font-black text-amber-700 tabular-nums">
                  {activeReadReportStats.unreadCount}
                </div>
                <div className="text-[11px] text-amber-800">Pendentes</div>
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={readReportSearch}
                onChange={(e) => setReadReportSearch(e.target.value)}
                placeholder="Filtrar destinatário por nome ou matrícula..."
                className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-3.5 py-2 bg-emerald-50 border-b border-emerald-200 font-bold text-emerald-900 flex items-center gap-1.5">
                  <CheckCheck className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Leitura Confirmada ({activeReadReportStats.readCount})</span>
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                  {activeReadReportStats.readMembers
                    .filter(
                      ({ member }) =>
                        !readReportSearch.trim() ||
                        member.fullName.toLowerCase().includes(readReportSearch.toLowerCase()) ||
                        member.manualNumber.toLowerCase().includes(readReportSearch.toLowerCase())
                    )
                    .map(({ member, confirmedAt }) => (
                      <div key={member.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{member.fullName}</p>
                          <p className="text-[10px] text-slate-500 truncate">
                            Nº {member.manualNumber} · {getMemberTeamLabel(member, state.users)}
                          </p>
                        </div>
                        <span className="text-[10px] font-medium text-emerald-700 shrink-0 tabular-nums">
                          {confirmedAt ? formatDateTimeAO(confirmedAt) : 'Lida'}
                        </span>
                      </div>
                    ))}
                  {activeReadReportStats.readMembers.length === 0 && (
                    <div className="p-4 text-center text-slate-400">
                      Nenhum destinatário confirmou leitura ainda.
                    </div>
                  )}
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-3.5 py-2 bg-amber-50 border-b border-amber-200 font-bold text-amber-900 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-700" />
                  <span>Aguardam Leitura ({activeReadReportStats.unreadCount})</span>
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                  {activeReadReportStats.unreadMembers
                    .filter(
                      (member) =>
                        !readReportSearch.trim() ||
                        member.fullName.toLowerCase().includes(readReportSearch.toLowerCase()) ||
                        member.manualNumber.toLowerCase().includes(readReportSearch.toLowerCase())
                    )
                    .map((member) => (
                      <div key={member.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{member.fullName}</p>
                          <p className="text-[10px] text-slate-500 truncate">
                            Nº {member.manualNumber} · {getMemberTeamLabel(member, state.users)}
                          </p>
                        </div>
                        <span className="text-[10px] font-semibold text-amber-700 shrink-0">
                          Pendente
                        </span>
                      </div>
                    ))}
                  {activeReadReportStats.unreadMembers.length === 0 && (
                    <div className="p-4 text-center text-slate-400">
                      Todos os destinatários já confirmaram a leitura.
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setReadReportMessage(null)}
                className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-lg cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </Modal>
      )}

      {messageToDelete && (
        <Modal
          isOpen={Boolean(messageToDelete)}
          onClose={() => setMessageToDelete(null)}
          title="Eliminar Mensagem / Comunicado"
          description="Esta operação remove permanentemente a mensagem do histórico."
          maxWidth="sm"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900">
              Tem a certeza que deseja eliminar o comunicado <strong>{messageToDelete.subject}</strong>?
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMessageToDelete(null)}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = deleteMessage(messageToDelete.id);
                  if (res.success) {
                    setFeedback({ type: 'success', message: 'Mensagem eliminada com sucesso.' });
                  } else {
                    setFeedback({ type: 'error', message: res.error || 'Erro ao eliminar mensagem.' });
                  }
                  setMessageToDelete(null);
                }}
                className="px-4 py-1.5 font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg shadow-xs cursor-pointer"
              >
                Sim, Eliminar
              </button>
            </div>
          </div>
        </Modal>
      )}

      <DocumentViewerModal
        documentItem={viewingAttachment}
        onClose={() => setViewingAttachment(null)}
      />
    </div>
  );
};
