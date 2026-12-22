import React, { useMemo, useState } from 'react';
import {
  CalendarOff,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Eye,
  Paperclip,
  PauseCircle,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { MemberTemporaryLeave, TemporaryLeaveCategory } from '../../types';
import { useClub } from '../../context/ClubContext';
import { Modal } from '../common/Modal';
import { DocumentViewerModal, ViewingDocumentPayload } from '../common/DocumentViewerModal';
import { formatDateAO, getTodayISODate } from '../../utils/date';
import { processProofFile } from '../../utils/fileUpload';
import {
  hasApproveTemporaryLeavePermission,
  hasRequestTemporaryLeavePermission,
  isLeaveActiveOnDate,
  TEMPORARY_LEAVE_CATEGORY_LABELS,
  TEMPORARY_LEAVE_STATUS_LABELS,
} from '../../services/temporaryLeaveService';

interface TemporaryLeavesModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMemberId?: string;
  origin?: 'secretaria' | 'tesouraria';
  onFeedback: (type: 'success' | 'error', message: string) => void;
}

type LeaveFilter = 'todas' | 'pendentes' | 'ativas' | 'historico';

const LEAVE_CATEGORIES: TemporaryLeaveCategory[] = [
  'viagem',
  'estudo',
  'saude',
  'trabalho',
  'familiar',
  'outro',
];

export const TemporaryLeavesModal: React.FC<TemporaryLeavesModalProps> = ({
  isOpen,
  onClose,
  initialMemberId,
  origin = 'secretaria',
  onFeedback,
}) => {
  const {
    state,
    currentUser,
    requestTemporaryLeave,
    forwardTemporaryLeaveToTreasury,
    extendTemporaryLeave,
    approveTemporaryLeave,
    rejectTemporaryLeave,
    endOrCancelTemporaryLeave,
  } = useClub();

  const todayISO = getTodayISODate();
  const canRequest = hasRequestTemporaryLeavePermission(
    currentUser.role,
    state.settings.permissionsMatrix
  );
  const canApprove = hasApproveTemporaryLeavePermission(
    currentUser.role,
    state.settings.permissionsMatrix
  );

  const eligibleMembers = useMemo(
    () =>
      (state.members || [])
        .filter((m) => m.status === 'ativo' || m.status === 'inativo')
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [state.members]
  );

  const [filter, setFilter] = useState<LeaveFilter>(
    origin === 'tesouraria' ? 'pendentes' : 'todas'
  );
  const [showForm, setShowForm] = useState<boolean>(
    origin === 'secretaria' && canRequest
  );
  const [memberId, setMemberId] = useState<string>(
    initialMemberId || eligibleMembers[0]?.id || ''
  );
  const [category, setCategory] = useState<TemporaryLeaveCategory>('viagem');
  const [startDate, setStartDate] = useState<string>(todayISO);
  const [endDate, setEndDate] = useState<string>(() => {
    const dt = new Date(`${todayISO}T12:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() + 30);
    return dt.toISOString().slice(0, 10);
  });
  const [reason, setReason] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [attachmentFileName, setAttachmentFileName] = useState<string>('');
  const [attachmentBase64, setAttachmentBase64] = useState<string>('');
  const [isProcessingFile, setIsProcessingFile] = useState<boolean>(false);
  const [pauseQuotasRequested, setPauseQuotasRequested] = useState<boolean>(true);
  const [autoApprove, setAutoApprove] = useState<boolean>(canApprove);
  const [formError, setFormError] = useState<string | null>(null);

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [closingId, setClosingId] = useState<string | null>(null);
  const [closingMode, setClosingMode] = useState<'encerrar' | 'cancelar'>('encerrar');
  const [closingDate, setClosingDate] = useState<string>(todayISO);
  const [closingReason, setClosingReason] = useState<string>('');
  const [extendingId, setExtendingId] = useState<string | null>(null);
  const [extendingDate, setExtendingDate] = useState<string>(todayISO);
  const [extendingNote, setExtendingNote] = useState<string>('');
  const [viewingAttachment, setViewingAttachment] = useState<ViewingDocumentPayload | null>(null);

  const allLeaves = useMemo(
    () =>
      [...(state.temporaryLeaves || [])].sort((a, b) =>
        (b.requestedAt || '').localeCompare(a.requestedAt || '')
      ),
    [state.temporaryLeaves]
  );

  const pendingSecretariatCount = useMemo(
    () => allLeaves.filter((lv) => lv.status === 'pendente_secretaria').length,
    [allLeaves]
  );

  const pendingCount = useMemo(
    () => allLeaves.filter((lv) => lv.status === 'pendente_tesouraria').length,
    [allLeaves]
  );

  const totalPendingCount = pendingSecretariatCount + pendingCount;

  const activeNowCount = useMemo(
    () => allLeaves.filter((lv) => isLeaveActiveOnDate(lv, todayISO)).length,
    [allLeaves, todayISO]
  );

  const filteredLeaves = useMemo(() => {
    if (filter === 'pendentes') {
      return allLeaves.filter(
        (lv) => lv.status === 'pendente_secretaria' || lv.status === 'pendente_tesouraria'
      );
    }
    if (filter === 'ativas') {
      return allLeaves.filter((lv) => lv.status === 'aprovada');
    }
    if (filter === 'historico') {
      return allLeaves.filter(
        (lv) =>
          lv.status === 'rejeitada' ||
          lv.status === 'encerrada' ||
          lv.status === 'cancelada'
      );
    }
    return allLeaves;
  }, [allLeaves, filter]);

  const handleAttachmentChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setIsProcessingFile(true);
    try {
      const processed = await processProofFile(file);
      if (processed.base64) {
        setAttachmentFileName(processed.fileName || file.name);
        setAttachmentBase64(processed.base64);
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Não foi possível ler o anexo selecionado.'
      );
    } finally {
      setIsProcessingFile(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const res = requestTemporaryLeave({
      memberId: memberId || initialMemberId || eligibleMembers[0]?.id || '',
      category,
      startDate,
      endDate,
      reason,
      notes: notes.trim() || undefined,
      attachmentFileName: attachmentFileName || undefined,
      attachmentBase64: attachmentBase64 || undefined,
      pauseQuotasRequested,
      autoApproveIfAllowed: canApprove ? autoApprove : false,
    });
    if (res.success && res.leave) {
      setReason('');
      setNotes('');
      setAttachmentFileName('');
      setAttachmentBase64('');
      setShowForm(false);
      onFeedback(
        'success',
        res.exemption
          ? `Licença ${res.leave.id} aprovada com pausa automática de quotas (${res.exemption.id}).`
          : res.leave.status === 'pendente_tesouraria'
          ? `Licença ${res.leave.id} registada e enviada à Tesouraria para aprovar pausa de quotas.`
          : `Licença administrativa ${res.leave.id} registada com sucesso.`
      );
    } else {
      setFormError(res.error || 'Não foi possível registar a licença temporária.');
    }
  };

  const renderStatusLabel = (lv: MemberTemporaryLeave) => {
    const activeNow = isLeaveActiveOnDate(lv, todayISO);
    if (activeNow) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-800 dark:text-blue-300">
          <PauseCircle className="w-3.5 h-3.5 shrink-0" />
          Em Licença Agora
        </span>
      );
    }
    if (lv.status === 'pendente_secretaria') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-400">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          {TEMPORARY_LEAVE_STATUS_LABELS[lv.status]}
        </span>
      );
    }
    if (lv.status === 'pendente_tesouraria') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-400">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          {TEMPORARY_LEAVE_STATUS_LABELS[lv.status]}
        </span>
      );
    }
    if (lv.status === 'aprovada') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          {TEMPORARY_LEAVE_STATUS_LABELS[lv.status]}
        </span>
      );
    }
    if (lv.status === 'rejeitada' || lv.status === 'cancelada') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 dark:text-rose-400">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          {TEMPORARY_LEAVE_STATUS_LABELS[lv.status]}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
        <RotateCcw className="w-3.5 h-3.5 shrink-0" />
        {TEMPORARY_LEAVE_STATUS_LABELS[lv.status]}
      </span>
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        setRejectingId(null);
        setClosingId(null);
        setFormError(null);
        onClose();
      }}
      title="Licenças Temporárias & Pausa Automática de Quotas"
      description="Registe afastamentos justificados pela Secretaria e aprove o congelamento automático das quotas na Tesouraria."
      maxWidth="3xl"
    >
      <div className="space-y-4 text-xs">
        {/* Resumo compacto */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-2.5 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/50">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-indigo-800 dark:text-indigo-300">
              Pendentes Secretaria
            </div>
            <div className="text-lg font-black text-indigo-900 dark:text-indigo-200 tabular-nums">
              {pendingSecretariatCount}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
              Pendentes Tesouraria
            </div>
            <div className="text-lg font-black text-amber-900 dark:text-amber-200 tabular-nums">
              {pendingCount}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-blue-800 dark:text-blue-300">
              Em Licença Hoje
            </div>
            <div className="text-lg font-black text-blue-900 dark:text-blue-200 tabular-nums">
              {activeNowCount}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Total Registado
            </div>
            <div className="text-lg font-black text-slate-900 dark:text-white tabular-nums">
              {allLeaves.length}
            </div>
          </div>
        </div>

        {/* Barra de ação e filtros */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'todas', label: `Todas (${allLeaves.length})` },
                { id: 'pendentes', label: `Pendentes (${totalPendingCount})` },
                { id: 'ativas', label: 'Aprovadas' },
                { id: 'historico', label: 'Histórico' },
              ] as Array<{ id: LeaveFilter; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  filter === opt.id
                    ? 'bg-blue-900 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {canRequest && (
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setShowForm((prev) => !prev);
              }}
              className="px-3.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-700 hover:bg-emerald-800 text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <CalendarOff className="w-3.5 h-3.5" />
              <span>{showForm ? 'Fechar Formulário' : 'Registar Nova Licença'}</span>
            </button>
          )}
        </div>

        {/* Formulário de registo */}
        {showForm && canRequest && (
          <form
            onSubmit={handleSubmit}
            className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60 space-y-3"
          >
            {formError && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 font-medium">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Membro *</span>
                <select
                  value={memberId}
                  onChange={(e) => setMemberId(e.target.value)}
                  className="w-full mt-1 p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  required
                >
                  <option value="">Selecionar membro...</option>
                  {eligibleMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.manualNumber})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Motivo / Categoria *</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TemporaryLeaveCategory)}
                  className="w-full mt-1 p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                >
                  {LEAVE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {TEMPORARY_LEAVE_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Início da Licença *</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full mt-1 p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white tabular-nums"
                  required
                />
              </label>
              <label className="block">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Regresso Previsto *</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full mt-1 p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white tabular-nums"
                  required
                />
              </label>
            </div>

            <label className="block">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Justificação Oficial *
              </span>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ex: Viagem de formação profissional fora da província"
                className="w-full mt-1 p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                required
              />
            </label>

            <label className="block">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Observações Adicionais (Opcional)
              </span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex: Comprovativo apresentado na Secretaria"
                className="w-full mt-1 p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </label>

            <div className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1">
                <Paperclip className="w-3.5 h-3.5 text-slate-500" />
                <span>Comprovativo / Declaração (Opcional — PDF ou imagem)</span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="file"
                  accept=".pdf,image/*"
                  onChange={handleAttachmentChange}
                  className="text-[11px] text-slate-600 dark:text-slate-300 file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-[11px] file:font-semibold file:bg-slate-200 dark:file:bg-slate-800 file:text-slate-800 dark:file:text-slate-100 cursor-pointer"
                />
                {isProcessingFile && <span className="text-[11px] text-slate-500">A processar...</span>}
                {attachmentFileName && !isProcessingFile && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <span>{attachmentFileName}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachmentFileName('');
                        setAttachmentBase64('');
                      }}
                      className="text-rose-600 hover:underline cursor-pointer"
                    >
                      Remover
                    </button>
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="flex items-start gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={pauseQuotasRequested}
                  onChange={(e) => setPauseQuotasRequested(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-blue-900 focus:ring-blue-500"
                />
                <span>
                  <strong>Solicitar pausa automática de quotas na Tesouraria</strong> durante este período (gera isenção total ligada a esta licença após aprovação).
                </span>
              </label>

              {canApprove && pauseQuotasRequested && (
                <label className="flex items-start gap-2 cursor-pointer text-emerald-800 dark:text-emerald-300 pl-5">
                  <input
                    type="checkbox"
                    checked={autoApprove}
                    onChange={(e) => setAutoApprove(e.target.checked)}
                    className="mt-0.5 rounded border-emerald-400 text-emerald-700 focus:ring-emerald-500"
                  />
                  <span>
                    Aprovar imediatamente e pausar as quotas agora (competência da Tesouraria/Direção).
                  </span>
                </label>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-3 py-1.5 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-bold cursor-pointer"
              >
                {pauseQuotasRequested && !(canApprove && autoApprove)
                  ? 'Enviar para Aprovação da Tesouraria'
                  : 'Registar Licença'}
              </button>
            </div>
          </form>
        )}

        {/* Lista de licenças */}
        <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
          {filteredLeaves.length === 0 ? (
            <div className="p-6 text-center text-slate-500 dark:text-slate-400">
              Nenhuma licença temporária encontrada neste filtro.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-80 overflow-y-auto">
              {filteredLeaves.map((lv) => (
                <div key={lv.id} className="p-3 bg-white dark:bg-slate-900 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-bold text-slate-900 dark:text-white">{lv.memberName}</span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {lv.memberManualNumber} · {lv.id}
                        </span>
                        <span className="text-[11px] font-semibold text-blue-900 dark:text-blue-300">
                          {TEMPORARY_LEAVE_CATEGORY_LABELS[lv.category]}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        Período: <strong>{formatDateAO(lv.startDate)}</strong> até{' '}
                        <strong>{formatDateAO(lv.endDate)}</strong>
                        {lv.pauseQuotasRequested ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                            {' '}· {lv.linkedExemptionId ? `Quotas pausadas (${lv.linkedExemptionId})` : 'Pausa de quotas solicitada'}
                          </span>
                        ) : (
                          <span className="text-slate-500"> · Sem pausa de quotas</span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400">
                        {lv.reason}
                        {lv.notes ? ` — ${lv.notes}` : ''}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {lv.requestedByMemberPortal ? 'Pedido pelo Portal · ' : 'Registado por '}
                        {lv.requestedByName}
                        {lv.forwardedByName ? ` · Validado por ${lv.forwardedByName}` : ''}
                        {lv.reviewedByName ? ` · Analisado por ${lv.reviewedByName}` : ''}
                        {lv.extendedFromDate
                          ? ` · Prorrogada (antes ${formatDateAO(lv.extendedFromDate)})`
                          : ''}
                        {lv.reviewNote ? ` ("${lv.reviewNote}")` : ''}
                        {lv.endedEarlyReason ? ` · Encerramento/Cancelamento: ${lv.endedEarlyReason}` : ''}
                      </div>
                      {lv.attachmentBase64 && (
                        <button
                          type="button"
                          onClick={() =>
                            setViewingAttachment({
                              title: `Comprovativo — Licença ${lv.id}`,
                              fileName: lv.attachmentFileName || `licenca-${lv.id}`,
                              base64: lv.attachmentBase64!,
                            })
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-800 dark:text-blue-300 hover:underline cursor-pointer pt-0.5"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Ver anexo: {lv.attachmentFileName || 'Documento'}</span>
                        </button>
                      )}
                    </div>

                    <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                      {renderStatusLabel(lv)}

                      <div className="flex flex-wrap items-center gap-2">
                        {lv.status === 'pendente_secretaria' && canRequest && rejectingId !== lv.id && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                const res = forwardTemporaryLeaveToTreasury(lv.id);
                                if (res.success) {
                                  onFeedback(
                                    'success',
                                    res.leave?.status === 'pendente_tesouraria'
                                      ? `Pedido ${lv.id} validado e encaminhado à Tesouraria.`
                                      : `Licença ${lv.id} aprovada administrativamente.`
                                  );
                                } else {
                                  onFeedback('error', res.error || 'Erro ao validar pedido.');
                                }
                              }}
                              className="px-2.5 py-1 rounded-md bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                            >
                              {lv.pauseQuotasRequested ? 'Validar & Enviar à Tesouraria' : 'Aprovar Licença'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingId(lv.id);
                                setRejectReason('');
                              }}
                              className="px-2 py-1 text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                            >
                              Rejeitar
                            </button>
                          </>
                        )}

                        {lv.status === 'pendente_tesouraria' && canApprove && rejectingId !== lv.id && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                const res = approveTemporaryLeave(lv.id);
                                if (res.success) {
                                  onFeedback(
                                    'success',
                                    `Licença ${lv.id} aprovada e quotas pausadas automaticamente${res.exemption ? ` (${res.exemption.id})` : ''}.`
                                  );
                                } else {
                                  onFeedback('error', res.error || 'Erro ao aprovar licença.');
                                }
                              }}
                              className="px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                            >
                              Aprovar & Pausar Quotas
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingId(lv.id);
                                setRejectReason('');
                              }}
                              className="px-2 py-1 text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                            >
                              Rejeitar
                            </button>
                          </>
                        )}

                        {(lv.status === 'aprovada' ||
                          lv.status === 'pendente_tesouraria' ||
                          lv.status === 'pendente_secretaria') &&
                          (canRequest || canApprove) &&
                          extendingId !== lv.id &&
                          closingId !== lv.id && (
                            <button
                              type="button"
                              onClick={() => {
                                setExtendingId(lv.id);
                                const dt = new Date(`${lv.endDate}T12:00:00Z`);
                                dt.setUTCDate(dt.getUTCDate() + 14);
                                setExtendingDate(dt.toISOString().slice(0, 10));
                                setExtendingNote('');
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-800 dark:text-indigo-300 hover:underline cursor-pointer"
                            >
                              <CalendarPlus className="w-3 h-3" />
                              <span>Prorrogar</span>
                            </button>
                          )}

                        {lv.status === 'aprovada' && (canRequest || canApprove) && closingId !== lv.id && extendingId !== lv.id && (
                          <button
                            type="button"
                            onClick={() => {
                              setClosingId(lv.id);
                              setClosingMode('encerrar');
                              setClosingDate(
                                todayISO < lv.startDate
                                  ? lv.startDate
                                  : todayISO > lv.endDate
                                  ? lv.endDate
                                  : todayISO
                              );
                              setClosingReason('');
                            }}
                            className="text-[11px] font-semibold text-blue-800 dark:text-blue-300 hover:underline cursor-pointer"
                          >
                            Regresso Antecipado
                          </button>
                        )}

                        {(lv.status === 'pendente_secretaria' ||
                          lv.status === 'pendente_tesouraria' ||
                          lv.status === 'aprovada') &&
                          (canRequest || canApprove) &&
                          closingId !== lv.id &&
                          extendingId !== lv.id && (
                            <button
                              type="button"
                              onClick={() => {
                                setClosingId(lv.id);
                                setClosingMode('cancelar');
                                setClosingReason('');
                              }}
                              className="text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                            >
                              Cancelar
                            </button>
                          )}
                      </div>
                    </div>
                  </div>

                  {rejectingId === lv.id && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Indique o motivo da rejeição da pausa de quotas..."
                        className="flex-1 p-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setRejectingId(null)}
                          className="px-2 py-1 text-[11px] text-slate-600 cursor-pointer"
                        >
                          Voltar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const res = rejectTemporaryLeave(lv.id, rejectReason);
                            if (res.success) {
                              setRejectingId(null);
                              setRejectReason('');
                              onFeedback('success', `Licença ${lv.id} rejeitada.`);
                            } else {
                              onFeedback('error', res.error || 'Erro ao rejeitar.');
                            }
                          }}
                          className="px-2.5 py-1 rounded bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Confirmar Rejeição
                        </button>
                      </div>
                    </div>
                  )}

                  {closingId === lv.id && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {closingMode === 'encerrar' && (
                        <input
                          type="date"
                          value={closingDate}
                          onChange={(e) => setClosingDate(e.target.value)}
                          className="p-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] tabular-nums"
                        />
                      )}
                      <input
                        type="text"
                        value={closingReason}
                        onChange={(e) => setClosingReason(e.target.value)}
                        placeholder={
                          closingMode === 'encerrar'
                            ? 'Nota de regresso (ex: regressou às atividades)...'
                            : 'Motivo do cancelamento...'
                        }
                        className="flex-1 p-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setClosingId(null)}
                          className="px-2 py-1 text-[11px] text-slate-600 cursor-pointer"
                        >
                          Voltar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const res = endOrCancelTemporaryLeave(
                              lv.id,
                              closingMode,
                              closingReason,
                              closingMode === 'encerrar' ? closingDate : undefined
                            );
                            if (res.success) {
                              setClosingId(null);
                              setClosingReason('');
                              onFeedback(
                                'success',
                                closingMode === 'encerrar'
                                  ? `Licença ${lv.id} encerrada. A cobrança de quotas retoma após ${formatDateAO(res.leave?.endDate || closingDate)}.`
                                  : `Licença ${lv.id} cancelada e eventual pausa de quotas revogada.`
                              );
                            } else {
                              onFeedback('error', res.error || 'Erro ao atualizar licença.');
                            }
                          }}
                          className={`px-2.5 py-1 rounded text-white text-[11px] font-bold cursor-pointer ${
                            closingMode === 'encerrar' ? 'bg-blue-900' : 'bg-rose-700'
                          }`}
                        >
                          {closingMode === 'encerrar' ? 'Confirmar Regresso' : 'Confirmar Cancelamento'}
                        </button>
                      </div>
                    </div>
                  )}
                  {extendingId === lv.id && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <input
                        type="date"
                        value={extendingDate}
                        onChange={(e) => setExtendingDate(e.target.value)}
                        className="p-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] tabular-nums"
                      />
                      <input
                        type="text"
                        value={extendingNote}
                        onChange={(e) => setExtendingNote(e.target.value)}
                        placeholder="Motivo da prorrogação (opcional)..."
                        className="flex-1 p-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setExtendingId(null)}
                          className="px-2 py-1 text-[11px] text-slate-600 cursor-pointer"
                        >
                          Voltar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const res = extendTemporaryLeave(lv.id, extendingDate, extendingNote);
                            if (res.success) {
                              setExtendingId(null);
                              setExtendingNote('');
                              onFeedback(
                                'success',
                                `Licença ${lv.id} prorrogada até ${formatDateAO(extendingDate)}${
                                  lv.linkedExemptionId ? ' e pausa de quotas atualizada automaticamente.' : '.'
                                }`
                              );
                            } else {
                              onFeedback('error', res.error || 'Erro ao prorrogar licença.');
                            }
                          }}
                          className="px-2.5 py-1 rounded bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Confirmar Prorrogação
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <DocumentViewerModal
        documentItem={viewingAttachment}
        onClose={() => setViewingAttachment(null)}
      />
    </Modal>
  );
};
