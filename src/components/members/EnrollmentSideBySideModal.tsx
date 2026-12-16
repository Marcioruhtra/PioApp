import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Camera,
  CheckCircle,
  Clock,
  Copy,
  CreditCard,
  Download,
  Edit3,
  FileCheck,
  FileText,
  Loader2,
  Maximize2,
  MessageSquare,
  Paperclip,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  UserCheck,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AttachmentQualityStatus,
  EnrollmentCompletionCertificate,
  EnrollmentDocumentRequestMode,
  EnrollmentEditScope,
  EnrollmentRequestedDocItem,
  EnrollmentReviewChecklistKey,
  MemberEnrollmentRequest,
  PaymentReceipt,
  PaymentProofReport,
  QuotaAgreementFrequency,
  ReentryFinancialMode,
} from '../../types';
import { useClub } from '../../context/ClubContext';
import { Modal } from '../common/Modal';
import { ViewingDocumentPayload } from '../common/DocumentViewerModal';
import { StoredQualityPill } from '../common/AttachmentQualityBadge';
import { useCloudBlobSrc } from '../common/CloudImage';
import { EnrollmentStatusCard } from './EnrollmentStatusCard';
import {
  EnrollmentVerificationChecklist,
  countCompletedEnrollmentChecklist,
  ENROLLMENT_CHECKLIST_ITEMS,
} from './EnrollmentVerificationChecklist';
import {
  ALL_ENROLLMENT_EDIT_SCOPES,
  ENROLLMENT_DOC_ITEM_LABELS,
  ENROLLMENT_DOC_REQUEST_MODE_LABELS,
  ENROLLMENT_EDIT_SCOPE_LABELS,
  EnrollmentDuplicateInspectionResult,
  formatRequestedDocumentsSummary,
  isAutoArchivedForNonReconfirmation,
} from '../../services/enrollmentService';
import {
  QUOTA_AGREEMENT_FREQUENCY_LABELS,
  hasWaiveQuotaDebtPermission,
} from '../../services/quotaService';
import { evaluateIdentityCardValidity, formatDateAO, formatDateTimeAO } from '../../utils/date';
import { formatKz } from '../../utils/currency';
import {
  dataUrlToBlob,
  decodeDataUrlText,
  downloadDocumentFile,
  getDocumentPreviewKind,
} from '../../utils/fileUpload';

type AttachmentSlotKey = 'bi' | 'foto' | 'taxa' | 'extra';

interface AttachmentSlotDescriptor {
  key: AttachmentSlotKey;
  shortLabel: string;
  fullTitle: string;
  base64?: string;
  fileName: string;
  qualityStatus?: AttachmentQualityStatus;
  qualityNote?: string;
  available: boolean;
}

interface EnrollmentSideBySideModalProps {
  request: MemberEnrollmentRequest | null;
  nowTick: Date;
  dupInfo?: EnrollmentDuplicateInspectionResult;
  linkedProof?: PaymentProofReport;
  receipts: PaymentReceipt[];
  enrollmentFeeEnabled?: boolean;
  enrollmentFeeRequired?: boolean;
  enrollmentFeeTitle?: string;
  enrollmentFeeAmountInCents?: number;
  canApproveEnrollments: boolean;
  isDirectorOrAdmin: boolean;
  onClose: () => void;
  onUpdatedRequest: (updated: MemberEnrollmentRequest) => void;
  onOpenFullDocument: (doc: ViewingDocumentPayload) => void;
  onOpenApprove: (req: MemberEnrollmentRequest) => void;
  onOpenReject: (req: MemberEnrollmentRequest) => void;
  onOpenReopen: (req: MemberEnrollmentRequest) => void;
  onOpenDirectorDecision: (req: MemberEnrollmentRequest, decision: 'aprovar' | 'recusar') => void;
  showFeedback: (
    type: 'success' | 'error',
    text: string,
    certificate?: EnrollmentCompletionCertificate
  ) => void;
}

export const EnrollmentSideBySideModal: React.FC<EnrollmentSideBySideModalProps> = ({
  request,
  nowTick,
  dupInfo,
  linkedProof,
  receipts,
  enrollmentFeeEnabled,
  enrollmentFeeRequired,
  enrollmentFeeTitle,
  enrollmentFeeAmountInCents,
  canApproveEnrollments,
  isDirectorOrAdmin,
  onClose,
  onUpdatedRequest,
  onOpenFullDocument,
  onOpenApprove,
  onOpenReject,
  onOpenReopen,
  onOpenDirectorDecision,
  showFeedback,
}) => {
  const {
    state,
    currentUser,
    updateEnrollmentReviewMessage,
    updateEnrollmentReviewChecklist,
    toggleEnrollmentCandidateEdit,
    requestEnrollmentDocuments,
    confirmEnrollmentDocumentsDelivered,
    cancelEnrollmentDocumentRequest,
    reactivateMemberFromEnrollment,
  } = useClub();

  const [reviewMessageText, setReviewMessageText] = useState('');
  const [isDocRequestPanelOpen, setIsDocRequestPanelOpen] = useState(false);
  const [docRequestItems, setDocRequestItems] = useState<EnrollmentRequestedDocItem[]>(['bi', 'foto']);
  const [docRequestMode, setDocRequestMode] = useState<EnrollmentDocumentRequestMode>('ambos');
  const [docRequestNote, setDocRequestNote] = useState('');
  const [isCandidateEditPanelOpen, setIsCandidateEditPanelOpen] = useState(false);
  const [candidateEditScopes, setCandidateEditScopes] = useState<EnrollmentEditScope[]>(
    ALL_ENROLLMENT_EDIT_SCOPES
  );
  const [candidateEditNote, setCandidateEditNote] = useState('');

  const [activeSlot, setActiveSlot] = useState<AttachmentSlotKey>('bi');
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [showTimelineCard, setShowTimelineCard] = useState(false);
  const [reentryMode, setReentryMode] = useState<ReentryFinancialMode>('preservar_saldo');
  const [reentryInstallments, setReentryInstallments] = useState<number>(3);
  const [reentryFrequency, setReentryFrequency] = useState<QuotaAgreementFrequency>('mensal');
  const [reentryReason, setReentryReason] = useState<string>('');

  const attachmentSlots = useMemo<AttachmentSlotDescriptor[]>(() => {
    if (!request) return [];
    const feeReported = request.enrollmentFeeReported;
    const feeBase64 = linkedProof?.attachmentBase64 || feeReported?.attachmentBase64;
    const feeFileName =
      linkedProof?.attachmentFileName ||
      feeReported?.attachmentFileName ||
      `Comprovativo-${request.protocolNumber}`;

    const slots: AttachmentSlotDescriptor[] = [
      {
        key: 'bi',
        shortLabel: 'B.I.',
        fullTitle: `Documento B.I. · ${request.fullName}`,
        base64: request.biDocumentBase64,
        fileName: request.biDocumentFileName || `BI-${request.protocolNumber}`,
        qualityStatus: request.biQualityStatus,
        available: Boolean(request.biDocumentBase64),
      },
      {
        key: 'foto',
        shortLabel: 'Fotografia',
        fullTitle: `Fotografia Tipo Passe · ${request.fullName}`,
        base64: request.photoDocumentBase64,
        fileName: request.photoDocumentFileName || `Foto-${request.protocolNumber}`,
        qualityStatus: request.photoQualityStatus,
        available: Boolean(request.photoDocumentBase64),
      },
      {
        key: 'taxa',
        shortLabel: 'Taxa',
        fullTitle: `Comprovativo de Taxa · ${request.fullName}`,
        base64: feeBase64,
        fileName: feeFileName,
        qualityStatus: feeReported?.attachmentQualityStatus,
        qualityNote: feeReported?.attachmentQualityNote,
        available: Boolean(feeBase64),
      },
    ];

    if (request.extraRequestedDocumentBase64 || request.requestedDocuments?.includes('outros')) {
      slots.push({
        key: 'extra',
        shortLabel: 'Extra',
        fullTitle: `${request.extraRequestedDocumentTitle || 'Documento Adicional'} · ${request.fullName}`,
        base64: request.extraRequestedDocumentBase64,
        fileName: request.extraRequestedDocumentFileName || `Extra-${request.protocolNumber}`,
        available: Boolean(request.extraRequestedDocumentBase64),
      });
    }

    return slots;
  }, [request, linkedProof]);

  // Sincroniza controlos apenas ao abrir uma nova ficha
  useEffect(() => {
    if (!request) return;
    setReviewMessageText(request.reviewMessage || '');
    setIsDocRequestPanelOpen(Boolean(request.documentRequestStatus));
    setDocRequestItems(
      request.requestedDocuments && request.requestedDocuments.length > 0
        ? request.requestedDocuments
        : ['bi', 'foto']
    );
    setDocRequestMode(request.documentRequestMode || 'ambos');
    setDocRequestNote(request.documentRequestNote || '');
    setIsCandidateEditPanelOpen(Boolean(request.allowCandidateEdit));
    setCandidateEditScopes(
      request.candidateEditAllowedScopes && request.candidateEditAllowedScopes.length > 0
        ? request.candidateEditAllowedScopes
        : ALL_ENROLLMENT_EDIT_SCOPES
    );
    setCandidateEditNote(request.candidateEditNote || '');
    setShowTimelineCard(false);
    setReentryMode(dupInfo?.memberMatches.find((m) => m.isReentryCandidate)?.financialMemory?.suggestedMode || 'preservar_saldo');
    setReentryInstallments(3);
    setReentryFrequency('mensal');
    setReentryReason('');

    const firstAvailable = attachmentSlots.find((s) => s.available);
    setActiveSlot(firstAvailable?.key || 'bi');
    setZoom(1);
    setRotation(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.id]);

  // Reset zoom e rotação ao trocar de aba de anexo
  useEffect(() => {
    setZoom(1);
    setRotation(0);
  }, [activeSlot]);

  const currentSlot = useMemo(
    () => attachmentSlots.find((s) => s.key === activeSlot) || attachmentSlots[0] || null,
    [attachmentSlots, activeSlot]
  );

  const { resolvedSrc, isLoading: isBlobLoading } = useCloudBlobSrc(currentSlot?.base64);

  const previewKind = useMemo(() => {
    if (!currentSlot?.base64) return 'none';
    return getDocumentPreviewKind(resolvedSrc || currentSlot.base64, currentSlot.fileName);
  }, [currentSlot, resolvedSrc]);

  useEffect(() => {
    const activeSrc = resolvedSrc || currentSlot?.base64;
    if (!currentSlot?.base64 || previewKind !== 'pdf' || !activeSrc) {
      setPdfBlobUrl(null);
      return;
    }

    const blob = dataUrlToBlob(activeSrc);
    if (!blob) {
      setPdfBlobUrl(activeSrc);
      return;
    }
    const objectUrl = URL.createObjectURL(blob);
    setPdfBlobUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [currentSlot, previewKind, resolvedSrc]);

  const textPreviewContent = useMemo(() => {
    const activeSrc = resolvedSrc || currentSlot?.base64;
    if (!currentSlot?.base64 || previewKind !== 'text' || !activeSrc) return '';
    return decodeDataUrlText(activeSrc);
  }, [currentSlot, previewKind, resolvedSrc]);

  if (!request) return null;

  const feeReported = request.enrollmentFeeReported;
  const isReviewable = request.status === 'pendente' || request.status === 'em_analise';
  const attachedCount = attachmentSlots.filter((s) => s.available).length;
  const viewBiVal = evaluateIdentityCardValidity(request.identityCardExpiryDate, nowTick);

  const handleQuickRequestMissingSlot = (slotKey: AttachmentSlotKey) => {
    setIsDocRequestPanelOpen(true);
    const targetItem: EnrollmentRequestedDocItem =
      slotKey === 'bi' ? 'bi' : slotKey === 'foto' ? 'foto' : 'outros';
    setDocRequestItems((prev) => (prev.includes(targetItem) ? prev : [...prev, targetItem]));
  };

  return (
    <Modal
      isOpen={Boolean(request)}
      onClose={onClose}
      title={`Conferência Lado a Lado: ${request.protocolNumber}`}
      description={`${request.fullName} · Submetida em ${formatDateTimeAO(request.submittedAt)}`}
      maxWidth="6xl"
    >
      <div className="flex flex-col">
        {/* Grelha Lado a Lado: Dados à Esquerda | Visualizador Integrado à Direita */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:h-[64vh]">
          {/* COLUNA ESQUERDA: DADOS DA FICHA + ALERTAS + AÇÕES DE SECRETARIA */}
          <div className="lg:col-span-6 lg:h-full lg:overflow-y-auto lg:pr-2 space-y-3.5 text-xs">
            {request.allowCandidateEdit ? (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                  <span>Esperando atualização de dados solicitados</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  Secções autorizadas:{' '}
                  <strong>
                    {(request.candidateEditAllowedScopes &&
                    request.candidateEditAllowedScopes.length > 0
                      ? request.candidateEditAllowedScopes
                      : ALL_ENROLLMENT_EDIT_SCOPES
                    )
                      .map((s) => ENROLLMENT_EDIT_SCOPE_LABELS[s] || s)
                      .join(' · ')}
                  </strong>
                  .
                </p>
              </div>
            ) : request.candidateEditedAt ? (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-800 text-emerald-950 dark:text-emerald-200 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span>Dados Atualizados pelo Candidato</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  Submetido em <strong>{formatDateTimeAO(request.candidateEditedAt)}</strong>. Reveja os dados antes da decisão final.
                </p>
              </div>
            ) : null}

            {(request.resubmittedFromProtocol ||
              request.resubmittedAfterClose ||
              request.reopenedAt) && (
              <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-sky-950 dark:text-sky-200 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
                  <span>Histórico de Reabertura / Regularização</span>
                </div>
                {request.resubmittedFromProtocol && (
                  <p className="text-[11px]">
                    Submissão corrigida a partir do protocolo recusado{' '}
                    <strong className="font-mono">{request.resubmittedFromProtocol}</strong>.
                  </p>
                )}
                {request.resubmittedAfterClose && (
                  <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                    Regularização submetida após o encerramento oficial do período de inscrições.
                  </p>
                )}
                {request.reopenedAt && (
                  <p className="text-[11px]">
                    Reaberta por {request.reopenedByName} em{' '}
                    <strong>{formatDateTimeAO(request.reopenedAt)}</strong>
                    {request.reopenReason ? ` — Motivo: "${request.reopenReason}"` : ''}.
                  </p>
                )}
              </div>
            )}

            {dupInfo?.hasAnyMatch && (
              <div
                className={`p-3 rounded-xl border space-y-2 ${
                  dupInfo.hasReentryCandidate
                    ? 'bg-indigo-50 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-800 text-indigo-950 dark:text-indigo-200'
                    : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800 text-rose-950 dark:text-rose-200'
                }`}
              >
                <div className="font-bold flex items-center gap-1.5">
                  {dupInfo.hasReentryCandidate ? (
                    <RotateCcw className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
                  ) : (
                    <Copy className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0" />
                  )}
                  <span>
                    {dupInfo.hasReentryCandidate
                      ? 'Deteção de Reingresso / Membro Antigo'
                      : 'Alerta de Possível Duplicado Cadastral'}
                  </span>
                </div>

                {dupInfo.memberMatches.length > 0 && (
                  <div className="space-y-2">
                    {dupInfo.memberMatches.map((match) => {
                      const mem = match.financialMemory;
                      const canGrantAmnesty = hasWaiveQuotaDebtPermission(
                        currentUser.role,
                        state.settings.permissionsMatrix
                      );
                      return (
                        <div
                          key={match.member.id}
                          className="p-2.5 bg-white/95 dark:bg-slate-900/80 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="space-y-0.5">
                              <div className="font-bold text-slate-900 dark:text-white">
                                {match.member.fullName}{' '}
                                <span className="font-mono text-blue-900 dark:text-blue-300">
                                  ({match.member.manualNumber})
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                Estado:{' '}
                                <strong className="uppercase">
                                  {match.member.status}
                                  {isAutoArchivedForNonReconfirmation(match.member) ? ' (Não reconfirmou)' : ''}
                                </strong>
                                {' · '}
                                {match.matchReasons.join(', ')}
                              </div>
                            </div>
                            {match.isReentryCandidate && isReviewable && canApproveEnrollments && (
                              <button
                                type="button"
                                onClick={() => {
                                  const res = reactivateMemberFromEnrollment(
                                    request.id,
                                    match.member.id,
                                    {
                                      reason: `Reabilitação de ficha existente (${match.member.manualNumber}) a partir da inscrição ${request.protocolNumber}`,
                                      financialResolution:
                                        mem && mem.balanceDueInCents > 0
                                          ? {
                                              mode: reentryMode,
                                              installmentsCount:
                                                reentryMode === 'criar_acordo' ? reentryInstallments : undefined,
                                              frequency:
                                                reentryMode === 'criar_acordo' ? reentryFrequency : undefined,
                                              reason: reentryReason.trim() || undefined,
                                            }
                                          : undefined,
                                    }
                                  );
                                  if (res.success && res.member) {
                                    onClose();
                                    showFeedback(
                                      'success',
                                      `Reingresso concluído! Ficha existente de "${res.member.fullName}" (${res.member.manualNumber}) reativada e vinculada ao comprovativo.`,
                                      res.certificate
                                    );
                                  } else if (res.success && res.pendingTreasury) {
                                    onClose();
                                    showFeedback(
                                      'success',
                                      'Reingresso aprovado pela Secretaria! A inscrição aguarda agora a validação do comprovativo de pagamento pela Tesouraria.'
                                    );
                                  } else if (res.success && res.pendingDirector) {
                                    onClose();
                                    showFeedback(
                                      'error',
                                      'Reingresso aprovado pela Secretaria, mas o comprovativo foi recusado pela Tesouraria. Encaminhado para decisão definitiva do Diretor.'
                                    );
                                  } else {
                                    showFeedback('error', res.error || 'Não foi possível reabilitar a ficha.');
                                  }
                                }}
                                className="px-2.5 py-1.5 text-[11px] font-bold bg-indigo-800 hover:bg-indigo-900 text-white rounded-lg shadow-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Reabilitar Ficha (Reingresso)</span>
                              </button>
                            )}
                          </div>

                          {mem && (
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2 text-[11px]">
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700 dark:text-slate-300 tabular-nums">
                                <span>
                                  Saldo em Dívida:{' '}
                                  <strong className={mem.balanceDueInCents > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}>
                                    {formatKz(mem.balanceDueInCents)}
                                  </strong>
                                </span>
                                {mem.creditInCents > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      Crédito Antecipado: <strong className="text-blue-800 dark:text-blue-300">+{formatKz(mem.creditInCents)}</strong>
                                    </span>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span>
                                  Histórico Pago: <strong>{formatKz(mem.totalPaidHistoricalInCents)}</strong>
                                </span>
                                {mem.activeOrProposedAgreementsCount > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{mem.activeOrProposedAgreementsCount} acordo(s) em curso</span>
                                  </>
                                )}
                                {mem.activeExemptionsCount > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{mem.activeExemptionsCount} bolsa/isenção ativa</span>
                                  </>
                                )}
                              </div>

                              {match.isReentryCandidate &&
                                isReviewable &&
                                canApproveEnrollments &&
                                mem.balanceDueInCents > 0 && (
                                  <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                                      Tratamento da Dívida Anterior no Reingresso:
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setReentryMode('preservar_saldo')}
                                        className={`p-1.5 rounded border text-left transition-colors cursor-pointer ${
                                          reentryMode === 'preservar_saldo'
                                            ? 'bg-blue-900 text-white border-blue-900 font-semibold'
                                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                        }`}
                                      >
                                        Preservar Saldo
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setReentryMode('criar_acordo')}
                                        className={`p-1.5 rounded border text-left transition-colors cursor-pointer ${
                                          reentryMode === 'criar_acordo'
                                            ? 'bg-blue-900 text-white border-blue-900 font-semibold'
                                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                        }`}
                                      >
                                        Acordo Parcelado
                                      </button>
                                      {canGrantAmnesty && (
                                        <button
                                          type="button"
                                          onClick={() => setReentryMode('anistia_perdao')}
                                          className={`p-1.5 rounded border text-left transition-colors cursor-pointer ${
                                            reentryMode === 'anistia_perdao'
                                              ? 'bg-amber-800 text-white border-amber-800 font-semibold'
                                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                          }`}
                                        >
                                          Anistia / Zerar Dívida
                                        </button>
                                      )}
                                    </div>

                                    {reentryMode === 'criar_acordo' && (
                                      <div className="grid grid-cols-2 gap-2">
                                        <label className="block">
                                          <span className="text-[10px] text-slate-500">Parcelas</span>
                                          <select
                                            value={reentryInstallments}
                                            onChange={(e) => setReentryInstallments(Number(e.target.value))}
                                            className="w-full mt-0.5 p-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-[11px]"
                                          >
                                            {[2, 3, 4, 6, 8, 12].map((n) => (
                                              <option key={n} value={n}>
                                                {n}x ({formatKz(Math.ceil(mem.balanceDueInCents / n))})
                                              </option>
                                            ))}
                                          </select>
                                        </label>
                                        <label className="block">
                                          <span className="text-[10px] text-slate-500">Frequência</span>
                                          <select
                                            value={reentryFrequency}
                                            onChange={(e) => setReentryFrequency(e.target.value as QuotaAgreementFrequency)}
                                            className="w-full mt-0.5 p-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-[11px]"
                                          >
                                            {(['mensal', 'quinzenal', 'semanal'] as QuotaAgreementFrequency[]).map((f) => (
                                              <option key={f} value={f}>
                                                {QUOTA_AGREEMENT_FREQUENCY_LABELS[f]}
                                              </option>
                                            ))}
                                          </select>
                                        </label>
                                      </div>
                                    )}

                                    {reentryMode === 'anistia_perdao' && (
                                      <input
                                        type="text"
                                        value={reentryReason}
                                        onChange={(e) => setReentryReason(e.target.value)}
                                        placeholder="Motivo da anistia no reingresso..."
                                        className="w-full p-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-[11px]"
                                      />
                                    )}
                                  </div>
                                )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {dupInfo.requestMatches.length > 0 && (
                  <div className="text-[11px] space-y-1 pt-1 border-t border-black/10 dark:border-white/10">
                    <div className="font-semibold">Outras solicitações coincidentes:</div>
                    {dupInfo.requestMatches.map((reqMatch) => (
                      <div key={reqMatch.request.id} className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold">{reqMatch.request.protocolNumber}</span>
                        <span>{reqMatch.request.fullName}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-[10px] font-bold uppercase">
                          {reqMatch.request.status}
                        </span>
                        <span className="opacity-80">({reqMatch.matchReasons.join(', ')})</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(feeReported ||
              linkedProof ||
              request.enrollmentFeePaymentMode === 'pagar_depois' ||
              request.enrollmentFeePaymentMode === 'numerario_presencial') && (
              <div
                className={`p-3 rounded-xl border space-y-1.5 ${
                  linkedProof?.status === 'confirmado'
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-200'
                    : linkedProof?.status === 'rejeitado'
                    ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800 text-rose-950 dark:text-rose-200'
                    : linkedProof?.status === 'submetido' ||
                      Boolean(feeReported) ||
                      request.enrollmentFeePaymentMode === 'numerario_presencial'
                    ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200'
                    : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold flex items-center gap-1.5">
                    <Banknote className="w-4 h-4 shrink-0" />
                    <span className="tabular-nums">
                      {feeReported?.feeTitle ||
                        linkedProof?.feeTitle ||
                        enrollmentFeeTitle ||
                        'Taxa de Inscrição'}{' '}
                      —{' '}
                      {formatKz(
                        linkedProof?.amountInCents ??
                          feeReported?.amountInCents ??
                          enrollmentFeeAmountInCents ??
                          0
                      )}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-white/80 dark:bg-slate-900/70 border border-current/20">
                    {linkedProof?.status === 'confirmado'
                      ? linkedProof.paymentMethod === 'numerario' ||
                        request.enrollmentFeePaymentMode === 'numerario_presencial'
                        ? 'Numerário Recebido'
                        : 'Confirmada pela Tesouraria'
                      : linkedProof?.status === 'rejeitado'
                      ? 'Recusado pela Tesouraria'
                      : request.enrollmentFeePaymentMode === 'numerario_presencial' ||
                        linkedProof?.paymentMethod === 'numerario'
                      ? 'Numerário · Aguarda Confirmação'
                      : request.enrollmentFeePaymentMode === 'pagar_depois' && !linkedProof
                      ? 'Pagar Depois'
                      : 'Pendente de Conferência'}
                  </span>
                </div>
                <div className="text-[11px] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    {(linkedProof?.status === 'submetido' ||
                      (!linkedProof && request.enrollmentFeePaymentMode === 'numerario_presencial')) && (
                      <span>
                        {request.enrollmentFeePaymentMode === 'numerario_presencial' ||
                        linkedProof?.paymentMethod === 'numerario'
                          ? 'Entrega em NUMERÁRIO declarada ao Tesoureiro.'
                          : enrollmentFeeEnabled && enrollmentFeeRequired
                          ? 'Taxa obrigatória: após aprovação da Secretaria aguardará validação da Tesouraria.'
                          : 'A Tesouraria ainda não confirmou este comprovativo.'}
                      </span>
                    )}
                    {linkedProof?.status === 'rejeitado' && (
                      <span>
                        Recusado pela Tesouraria
                        {linkedProof.rejectionReason ? `: "${linkedProof.rejectionReason}"` : '.'}
                      </span>
                    )}
                    {linkedProof?.status === 'confirmado' &&
                      (() => {
                        const matchedReceipt = receipts.find(
                          (rc) =>
                            !rc.isCancelled &&
                            (rc.memberId === request.protocolNumber ||
                              rc.memberId === `INS-${request.protocolNumber}` ||
                              (Boolean(linkedProof.referenceCode) &&
                                rc.referenceOrProof === linkedProof.referenceCode &&
                                rc.memberId === linkedProof.memberId))
                        );
                        return matchedReceipt?.receiptNumber ? (
                          <span>
                            Recibo gerado:{' '}
                            <strong className="font-mono">{matchedReceipt.receiptNumber}</strong>
                          </span>
                        ) : (
                          <span>Pagamento confirmado pela Tesouraria.</span>
                        );
                      })()}
                    {!linkedProof && request.enrollmentFeePaymentMode === 'pagar_depois' && (
                      <span>Candidato optou por efetuar o pagamento posteriormente na Tesouraria.</span>
                    )}
                  </div>
                  {(linkedProof?.attachmentBase64 || feeReported?.attachmentBase64) && (
                    <button
                      type="button"
                      onClick={() => setActiveSlot('taxa')}
                      className="px-2 py-1 text-[11px] font-bold bg-white dark:bg-slate-900 hover:bg-slate-100 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-600 rounded cursor-pointer shrink-0"
                    >
                      Focar Comprovativo
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Checklist Rápida de Conferência */}
            {isReviewable && canApproveEnrollments && (
              <EnrollmentVerificationChecklist
                request={request}
                nowTick={nowTick}
                compact
                onFocusAttachment={(slot) => setActiveSlot(slot)}
                onToggleItem={(key: EnrollmentReviewChecklistKey, checked: boolean) => {
                  const res = updateEnrollmentReviewChecklist(request.id, { [key]: checked });
                  if (res.success && res.request) {
                    onUpdatedRequest(res.request);
                  } else if (!res.success && res.error) {
                    showFeedback('error', res.error);
                  }
                }}
                onToggleAll={(checked: boolean) => {
                  const payload = ENROLLMENT_CHECKLIST_ITEMS.reduce(
                    (acc, item) => ({ ...acc, [item.key]: checked }),
                    {} as Partial<Record<EnrollmentReviewChecklistKey, boolean>>
                  );
                  const res = updateEnrollmentReviewChecklist(request.id, payload);
                  if (res.success && res.request) {
                    onUpdatedRequest(res.request);
                  } else if (!res.success && res.error) {
                    showFeedback('error', res.error);
                  }
                }}
              />
            )}

            {/* Ficha Completa de Dados do Candidato */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                  Nº de Matrícula
                </span>
                <span className="font-mono font-bold text-blue-900 dark:text-blue-300">
                  {request.manualNumber}
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                  Nome Completo
                </span>
                <span className="font-bold text-slate-900 dark:text-white text-sm">
                  {request.fullName}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                  B.I. (Angola)
                </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {request.identityCardNumber}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                  Validade do B.I.
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={
                      viewBiVal.isExpired
                        ? 'font-bold text-rose-700 dark:text-rose-400 tabular-nums'
                        : 'text-slate-800 dark:text-slate-200 tabular-nums'
                    }
                  >
                    {request.identityCardExpiryDate
                      ? formatDateAO(request.identityCardExpiryDate)
                      : 'Não informada'}
                  </span>
                  {viewBiVal.isExpired && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                      Expirado
                    </span>
                  )}
                </div>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                  Data de Nascimento
                </span>
                <span className="text-slate-800 dark:text-slate-200 tabular-nums">
                  {formatDateAO(request.birthDate)}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                  Sexo
                </span>
                <span className="text-slate-800 dark:text-slate-200">
                  {request.gender === 'M' ? 'Masculino' : 'Feminino'}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                  Telefone
                </span>
                <span className="text-slate-800 dark:text-slate-200 tabular-nums">{request.phone}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                  E-mail
                </span>
                <span className="text-slate-800 dark:text-slate-200 break-all">
                  {request.email || 'Não informado'}
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                  Município / Bairro
                </span>
                <span className="text-slate-800 dark:text-slate-200">{request.address || '-'}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                  Categoria
                </span>
                <span className="font-bold uppercase text-indigo-800 dark:text-indigo-300">
                  {request.category}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                  Equipa
                </span>
                <span className="text-slate-800 dark:text-slate-200">
                  {request.unitOrTeam || 'Definida na autorização'}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                  Data de Admissão
                </span>
                <span className="text-slate-800 dark:text-slate-200">
                  {request.joinedDate
                    ? formatDateAO(request.joinedDate)
                    : 'Definida na validação pela Secretaria'}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                  Entrega de Docs
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {request.documentDeliveryMethod === 'anexar_digital'
                    ? 'Digital'
                    : 'Presencial na Secretaria'}
                </span>
              </div>
              {request.investitureDate && (
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                    Investidura
                  </span>
                  <span className="text-slate-800 dark:text-slate-200">
                    {formatDateAO(request.investitureDate)}
                  </span>
                </div>
              )}
              {request.professionalCourse && (
                <div className="sm:col-span-2">
                  <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                    Curso Profissional
                  </span>
                  <span className="text-slate-800 dark:text-slate-200">
                    {request.professionalCourse}
                  </span>
                </div>
              )}
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                  Contacto de Emergência
                </span>
                <span className="text-slate-800 dark:text-slate-200">
                  {request.emergencyContact?.name || 'Contacto Próprio'}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                  Tel. Emergência
                </span>
                <span className="text-slate-800 dark:text-slate-200 tabular-nums">
                  {request.emergencyContact?.phone || request.phone || 'Não informado'}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                  Grupo Sanguíneo
                </span>
                <span className="font-bold text-rose-700 dark:text-rose-400">
                  {request.bloodType || 'Não informado'}
                </span>
              </div>
              {request.allergiesOrMedicalNotes && (
                <div className="sm:col-span-3">
                  <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                    Alergias / Cuidados Médicos
                  </span>
                  <span className="text-slate-800 dark:text-slate-200">
                    {request.allergiesOrMedicalNotes}
                  </span>
                </div>
              )}
            </div>

            {/* Controlo de Mensagem, Documentos e Edição pelo Candidato */}
            {isReviewable && canApproveEnrollments && (
              <div className="space-y-3">
                <div className="p-3.5 bg-blue-50/70 dark:bg-slate-800/80 border border-blue-200 dark:border-blue-900/60 rounded-xl space-y-2">
                  <label className="font-bold text-blue-950 dark:text-blue-200 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-blue-800 dark:text-blue-400" />
                    <span>Mensagem da Secretaria para o Candidato (Em Análise)</span>
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Ex: Estamos a analisar a sua documentação. Por favor confirme o seu contacto."
                    value={reviewMessageText}
                    onChange={(e) => setReviewMessageText(e.target.value)}
                    className="w-full p-2.5 border border-blue-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 text-xs"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsDocRequestPanelOpen((prev) => !prev)}
                        className="px-2.5 py-1.5 text-[11px] font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Paperclip className="w-3.5 h-3.5" />
                        <span>
                          {request.documentRequestStatus
                            ? isDocRequestPanelOpen
                              ? 'Ocultar Pedido Docs'
                              : 'Gerir Pedido Docs'
                            : isDocRequestPanelOpen
                            ? 'Fechar Pedido Docs'
                            : 'Solicitar Documentos'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsCandidateEditPanelOpen((prev) => !prev)}
                        className={`px-2.5 py-1.5 text-[11px] font-bold border rounded inline-flex items-center gap-1.5 cursor-pointer ${
                          request.allowCandidateEdit
                            ? 'bg-indigo-900 text-white border-indigo-900 hover:bg-indigo-800'
                            : 'bg-indigo-100 text-indigo-950 border-indigo-300 hover:bg-indigo-200'
                        }`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>
                          {request.allowCandidateEdit
                            ? isCandidateEditPanelOpen
                              ? 'Ocultar Edição'
                              : 'Edição Ativa'
                            : isCandidateEditPanelOpen
                            ? 'Fechar Edição'
                            : 'Autorizar Edição'}
                        </span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const res = updateEnrollmentReviewMessage(request.id, reviewMessageText);
                        if (res.success && res.request) {
                          onUpdatedRequest(res.request);
                          showFeedback('success', 'Mensagem de análise atualizada com sucesso para o candidato.');
                        } else {
                          showFeedback('error', res.error || 'Erro ao atualizar mensagem.');
                        }
                      }}
                      className="px-3 py-1.5 text-[11px] font-bold text-white bg-blue-900 hover:bg-blue-800 rounded shadow-xs cursor-pointer"
                    >
                      Guardar Mensagem
                    </button>
                  </div>
                </div>

                {(isCandidateEditPanelOpen || Boolean(request.allowCandidateEdit)) && (
                  <div className="p-3.5 bg-indigo-50/75 dark:bg-indigo-950/25 border border-indigo-300 dark:border-indigo-800 rounded-xl space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                        <Edit3 className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
                        <span>Autorizar Alteração de Dados pelo Candidato</span>
                      </div>
                      {request.allowCandidateEdit && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          A aguardar submissão
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {ALL_ENROLLMENT_EDIT_SCOPES.map((scope) => {
                        const checked = candidateEditScopes.includes(scope);
                        return (
                          <label
                            key={scope}
                            className={`flex items-start gap-2 p-2 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                              checked
                                ? 'bg-indigo-900 text-white border-indigo-900'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-indigo-200 dark:border-slate-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setCandidateEditScopes((prev) =>
                                    prev.includes(scope) ? prev : [...prev, scope]
                                  );
                                } else {
                                  setCandidateEditScopes((prev) => prev.filter((s) => s !== scope));
                                }
                              }}
                              className="mt-0.5 shrink-0"
                            />
                            <span>{ENROLLMENT_EDIT_SCOPE_LABELS[scope]}</span>
                          </label>
                        );
                      })}
                    </div>

                    <input
                      type="text"
                      value={candidateEditNote}
                      onChange={(e) => setCandidateEditNote(e.target.value)}
                      placeholder="Nota ao candidato (Ex: Corrija a data de nascimento)"
                      className="w-full p-2 border border-indigo-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
                    />

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {request.allowCandidateEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = toggleEnrollmentCandidateEdit(request.id, {
                              allow: false,
                            });
                            if (res.success && res.request) {
                              onUpdatedRequest(res.request);
                              setIsCandidateEditPanelOpen(false);
                              showFeedback('success', 'Permissão de alteração de dados revogada.');
                            } else {
                              showFeedback('error', res.error || 'Erro ao revogar permissão.');
                            }
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-white hover:bg-rose-50 border border-rose-200 rounded cursor-pointer"
                        >
                          Revogar
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={candidateEditScopes.length === 0}
                        onClick={() => {
                          const res = toggleEnrollmentCandidateEdit(request.id, {
                            allow: true,
                            allowedScopes: candidateEditScopes,
                            note: candidateEditNote,
                          });
                          if (res.success && res.request) {
                            onUpdatedRequest(res.request);
                            showFeedback(
                              'success',
                              'Permissão de alteração nas secções selecionadas ativada para o candidato.'
                            );
                          } else {
                            showFeedback('error', res.error || 'Erro ao autorizar alteração.');
                          }
                        }}
                        className="px-3 py-1.5 text-xs font-bold text-white bg-indigo-800 hover:bg-indigo-900 disabled:opacity-50 rounded shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>
                          {request.allowCandidateEdit ? 'Atualizar Secções' : 'Autorizar Alteração'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {(isDocRequestPanelOpen || Boolean(request.documentRequestStatus)) && (
                  <div className="p-3.5 bg-amber-50/75 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-800 rounded-xl space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                        <span>Solicitar Entrega de Documentos</span>
                      </div>
                      {request.documentRequestStatus && (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            request.documentRequestStatus === 'entregue'
                              ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                              : request.documentRequestStatus === 'enviado_digital'
                              ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                              : 'bg-amber-100 text-amber-900 border-amber-300'
                          }`}
                        >
                          {request.documentRequestStatus === 'entregue'
                            ? 'Receção Confirmada'
                            : request.documentRequestStatus === 'enviado_digital'
                            ? 'Enviado (Conferir)'
                            : 'Aguardando Entrega'}
                        </span>
                      )}
                    </div>

                    {request.documentRequestStatus && (
                      <div className="p-2.5 bg-white/80 dark:bg-slate-900/60 border border-amber-200 dark:border-amber-800/60 rounded-lg text-[11px] space-y-1">
                        <p className="text-slate-700 dark:text-slate-200">
                          <strong>Pedidos:</strong>{' '}
                          {formatRequestedDocumentsSummary(request.requestedDocuments)}
                        </p>
                        {request.documentRequestMode && (
                          <p className="text-slate-700 dark:text-slate-200">
                            <strong>Forma:</strong>{' '}
                            {ENROLLMENT_DOC_REQUEST_MODE_LABELS[request.documentRequestMode]}
                          </p>
                        )}
                        {request.documentRequestNote && (
                          <p className="text-slate-700 dark:text-slate-200">
                            <strong>Instruções:</strong> {request.documentRequestNote}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {request.documentRequestStatus !== 'entregue' && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = confirmEnrollmentDocumentsDelivered(request.id);
                                if (res.success && res.request) {
                                  onUpdatedRequest(res.request);
                                  showFeedback(
                                    'success',
                                    'Receção dos documentos solicitados confirmada com sucesso.'
                                  );
                                } else {
                                  showFeedback(
                                    'error',
                                    res.error || 'Erro ao confirmar receção dos documentos.'
                                  );
                                }
                              }}
                              className="px-2.5 py-1 text-[11px] font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded inline-flex items-center gap-1 cursor-pointer"
                            >
                              <FileCheck className="w-3 h-3" />
                              <span>Confirmar Receção</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const res = cancelEnrollmentDocumentRequest(request.id);
                              if (res.success && res.request) {
                                onUpdatedRequest(res.request);
                                setIsDocRequestPanelOpen(false);
                                showFeedback('success', 'Solicitação de entrega de documentos cancelada.');
                              } else {
                                showFeedback('error', res.error || 'Erro ao cancelar solicitação.');
                              }
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded inline-flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            <span>Cancelar Solicitação</span>
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {(['bi', 'foto', 'outros'] as EnrollmentRequestedDocItem[]).map((docItem) => {
                          const checked = docRequestItems.includes(docItem);
                          return (
                            <label
                              key={docItem}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                checked
                                  ? 'bg-amber-900 text-white border-amber-900'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-amber-200 dark:border-slate-700'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setDocRequestItems((prev) =>
                                      prev.includes(docItem) ? prev : [...prev, docItem]
                                    );
                                  } else {
                                    setDocRequestItems((prev) =>
                                      prev.filter((item) => item !== docItem)
                                    );
                                  }
                                }}
                                className="rounded text-amber-900"
                              />
                              <span>{ENROLLMENT_DOC_ITEM_LABELS[docItem]}</span>
                            </label>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'digital', label: 'No Sistema' },
                            { id: 'presencial', label: 'Presencial' },
                            { id: 'ambos', label: 'Sistema / Pres.' },
                          ] as Array<{ id: EnrollmentDocumentRequestMode; label: string }>
                        ).map((modeOpt) => (
                          <button
                            key={modeOpt.id}
                            type="button"
                            onClick={() => setDocRequestMode(modeOpt.id)}
                            className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold text-center cursor-pointer ${
                              docRequestMode === modeOpt.id
                                ? 'bg-blue-900 text-white border-blue-900'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {modeOpt.label}
                          </button>
                        ))}
                      </div>

                      <textarea
                        rows={2}
                        value={docRequestNote}
                        onChange={(e) => setDocRequestNote(e.target.value)}
                        placeholder={
                          docRequestItems.includes('outros')
                            ? 'Instruções (Obrigatório para Outro documento)'
                            : 'Instruções para o candidato (Opcional)'
                        }
                        className="w-full p-2 border border-amber-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
                      />

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            const res = requestEnrollmentDocuments(request.id, {
                              requestedDocuments: docRequestItems,
                              mode: docRequestMode,
                              note: docRequestNote,
                            });
                            if (res.success && res.request) {
                              onUpdatedRequest(res.request);
                              showFeedback(
                                'success',
                                'Solicitação de entrega de documentos enviada e visível para o candidato.'
                              );
                            } else {
                              showFeedback(
                                'error',
                                res.error || 'Erro ao solicitar entrega de documentos.'
                              );
                            }
                          }}
                          className="px-3 py-1.5 text-xs font-bold text-white bg-amber-700 hover:bg-amber-800 rounded shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                          <span>
                            {request.documentRequestStatus
                              ? 'Atualizar Pedido de Documentos'
                              : 'Enviar Pedido de Documentos'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {request.status === 'aguardando_tesouraria' && (
              <div className="p-3.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 space-y-1.5">
                <div className="font-bold flex items-center gap-2 text-xs text-amber-900">
                  <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Aprovada pela Secretaria — Aguarda Validação da Tesouraria</span>
                </div>
                <p className="text-[11px]">
                  {request.enrollmentFeePaymentMode === 'numerario_presencial'
                    ? 'Aguarda confirmação presencial do recebimento em NUMERÁRIO pela Tesouraria.'
                    : 'Aguarda validação do comprovativo em Tesouraria → Comprovativos Reportados.'}
                </p>
              </div>
            )}

            {request.status === 'aguardando_diretor' && (
              <div className="p-3.5 rounded-xl border border-purple-300 bg-purple-50 text-purple-950 space-y-2.5">
                <div className="font-bold flex items-center gap-2 text-xs text-purple-900">
                  <ShieldCheck className="w-4 h-4 text-purple-700 shrink-0" />
                  <span>Decisão Definitiva do Diretor (Comprovativo Recusado pela Tesouraria)</span>
                </div>
                <p className="text-[11px]">
                  A Tesouraria recusou o comprovativo
                  {request.treasuryRejectionReason ? `: "${request.treasuryRejectionReason}".` : '.'}
                </p>
                {isDirectorOrAdmin && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenDirectorDecision(request, 'aprovar')}
                      className="px-3 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Validar Definitivamente</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDirectorDecision(request, 'recusar')}
                      className="px-3 py-1.5 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Recusar Inscrição</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Prévia colapsável da linha temporal pública */}
            <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowTimelineCard((prev) => !prev)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <span>Visão do Candidato (Linha Temporal e Estado Público)</span>
                <span className="text-blue-800 dark:text-blue-300">
                  {showTimelineCard ? 'Ocultar' : 'Expandir'}
                </span>
              </button>
              {showTimelineCard && (
                <div className="p-3 bg-white dark:bg-slate-900">
                  <EnrollmentStatusCard request={request} compact />
                </div>
              )}
            </div>
          </div>

          {/* COLUNA DIREITA: VISUALIZADOR INTEGRADO DE ANEXOS LADO A LADO */}
          <div className="lg:col-span-6 lg:h-full flex flex-col bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {/* Abas de seleção rápida dos anexos */}
            <div className="p-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Anexos do Candidato ({attachedCount}/{attachmentSlots.length} disponíveis)
                </span>
                {currentSlot?.qualityStatus && (
                  <StoredQualityPill
                    status={currentSlot.qualityStatus}
                    note={currentSlot.qualityNote}
                  />
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {attachmentSlots.map((slot) => {
                  const isActive = slot.key === currentSlot?.key;
                  return (
                    <button
                      key={slot.key}
                      type="button"
                      onClick={() => setActiveSlot(slot.key)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-blue-900 text-white border-blue-900 shadow-xs'
                          : slot.available
                          ? 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                          : 'bg-slate-50/50 dark:bg-slate-900/50 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-800 hover:text-slate-700'
                      }`}
                    >
                      {slot.key === 'bi' && <CreditCard className="w-3.5 h-3.5 shrink-0" />}
                      {slot.key === 'foto' && <Camera className="w-3.5 h-3.5 shrink-0" />}
                      {slot.key === 'taxa' && <Banknote className="w-3.5 h-3.5 shrink-0" />}
                      {slot.key === 'extra' && <FileText className="w-3.5 h-3.5 shrink-0" />}
                      <span>{slot.shortLabel}</span>
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          slot.available ? 'bg-emerald-400' : 'bg-slate-300 dark:bg-slate-600'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Barra de ferramentas do documento selecionado */}
            {currentSlot?.available && (
              <div className="px-3 py-2 bg-slate-100/80 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate max-w-[200px]">
                  {currentSlot.fileName}
                </span>
                <div className="flex items-center gap-1">
                  {previewKind === 'image' && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))
                        }
                        className="p-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                        title="Reduzir zoom"
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-1.5 text-[11px] font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {Math.round(zoom * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))
                        }
                        className="p-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                        title="Aumentar zoom"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRotation((r) => (r + 90) % 360)}
                        className="p-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                        title="Rodar 90º"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onOpenFullDocument({
                        title: currentSlot.fullTitle,
                        fileName: currentSlot.fileName,
                        base64: currentSlot.base64 || '',
                        subtitle: `Protocolo ${request.protocolNumber}`,
                      })
                    }
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                    title="Abrir em ecrã alargado"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadDocumentFile(
                        resolvedSrc || currentSlot.base64 || '',
                        currentSlot.fileName
                      )
                    }
                    className="px-2.5 py-1.5 bg-blue-900 hover:bg-blue-800 text-white text-[11px] font-bold rounded inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Baixar</span>
                  </button>
                </div>
              </div>
            )}

            {/* Área principal de pré-visualização */}
            <div className="flex-1 min-h-[280px] lg:min-h-0 overflow-auto p-3 flex items-center justify-center bg-slate-100/70 dark:bg-slate-950">
              {!currentSlot?.available ? (
                <div className="max-w-xs text-center space-y-2.5 p-5 rounded-xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700">
                  <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Sem ficheiro anexado em «{currentSlot?.shortLabel}»
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {request.documentDeliveryMethod === 'presencial' &&
                      (currentSlot?.key === 'bi' || currentSlot?.key === 'foto')
                        ? 'O candidato selecionou entrega presencial destes documentos na Secretaria.'
                        : 'Este documento não foi anexado digitalmente pelo candidato.'}
                    </p>
                  </div>
                  {isReviewable && canApproveEnrollments && currentSlot && currentSlot.key !== 'taxa' && (
                    <button
                      type="button"
                      onClick={() => handleQuickRequestMissingSlot(currentSlot.key)}
                      className="px-3 py-1.5 text-[11px] font-bold bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Paperclip className="w-3 h-3" />
                      <span>Solicitar este documento</span>
                    </button>
                  )}
                </div>
              ) : isBlobLoading && !resolvedSrc ? (
                <div className="flex flex-col items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-800" />
                  <span>A carregar documento da nuvem...</span>
                </div>
              ) : previewKind === 'image' ? (
                <img
                  src={resolvedSrc || currentSlot.base64}
                  alt={currentSlot.fileName}
                  style={{
                    transform: `scale(${zoom}) rotate(${rotation}deg)`,
                    transformOrigin: 'center center',
                  }}
                  className="max-w-full max-h-full object-contain rounded shadow-sm transition-transform duration-150"
                />
              ) : previewKind === 'pdf' ? (
                pdfBlobUrl ? (
                  <iframe
                    src={pdfBlobUrl}
                    title={currentSlot.fileName}
                    className="w-full h-full min-h-[320px] rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
                  />
                ) : (
                  <div className="text-xs text-slate-500">A preparar PDF...</div>
                )
              ) : previewKind === 'text' ? (
                <div className="w-full h-full overflow-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                  <pre className="whitespace-pre-wrap break-words font-mono text-[11px] text-slate-800 dark:text-slate-200">
                    {textPreviewContent || '(Ficheiro vazio)'}
                  </pre>
                </div>
              ) : (
                <div className="text-center space-y-2 p-5">
                  <FileText className="w-9 h-9 text-blue-800 mx-auto" />
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Pré-visualização indisponível para este formato.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      downloadDocumentFile(
                        resolvedSrc || currentSlot.base64 || '',
                        currentSlot.fileName
                      )
                    }
                    className="px-3 py-1.5 text-xs font-bold bg-blue-900 text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar Ficheiro</span>
                  </button>
                </div>
              )}
            </div>

            {/* Faixa de comparação rápida imediatamente abaixo do documento */}
            <div className="px-3 py-2 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-[11px] flex flex-wrap items-center justify-between gap-2">
              {currentSlot?.key === 'taxa' ? (
                <>
                  <span className="text-slate-600 dark:text-slate-300">
                    <strong>Declarado:</strong>{' '}
                    <span className="tabular-nums font-bold text-slate-900 dark:text-white">
                      {formatKz(
                        linkedProof?.amountInCents ??
                          feeReported?.amountInCents ??
                          enrollmentFeeAmountInCents ??
                          0
                      )}
                    </span>
                  </span>
                  {linkedProof?.referenceCode && (
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      Ref: {linkedProof.referenceCode}
                    </span>
                  )}
                </>
              ) : currentSlot?.key === 'foto' ? (
                <>
                  <span className="text-slate-600 dark:text-slate-300">
                    <strong>Candidato:</strong>{' '}
                    <span className="font-bold text-slate-900 dark:text-white">{request.fullName}</span>
                  </span>
                  <span className="uppercase font-bold text-indigo-800 dark:text-indigo-300">
                    {request.category}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-slate-600 dark:text-slate-300">
                    <strong>B.I.:</strong>{' '}
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {request.identityCardNumber}
                    </span>
                  </span>
                  <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                    <strong>Nasc.:</strong> {formatDateAO(request.birthDate)}
                    {request.identityCardExpiryDate
                      ? ` · Val.: ${formatDateAO(request.identityCardExpiryDate)}`
                      : ''}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Barra de Ação Inferior Fixa */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 mt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            {isReviewable && canApproveEnrollments && (
              <>
                <button
                  type="button"
                  onClick={() => setIsDocRequestPanelOpen(true)}
                  className="px-2.5 py-1.5 text-[11px] font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>Pedir Docs</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsCandidateEditPanelOpen(true)}
                  className="px-2.5 py-1.5 text-[11px] font-bold text-indigo-900 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Liberar Edição</span>
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Fechar
            </button>
            {request.status === 'rejeitado' && canApproveEnrollments && (
              <button
                type="button"
                onClick={() => onOpenReopen(request)}
                className="px-4 py-2 text-xs font-bold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reabrir Solicitação para Análise</span>
              </button>
            )}
            {isReviewable && canApproveEnrollments && (
              <>
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums px-1">
                  Conferência: {countCompletedEnrollmentChecklist(request.reviewChecklist)}/
                  {ENROLLMENT_CHECKLIST_ITEMS.length}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenReject(request)}
                  className="px-4 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
                >
                  Recusar Inscrição
                </button>
                <button
                  type="button"
                  onClick={() => onOpenApprove(request)}
                  className="px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Validar Inscrição</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};
