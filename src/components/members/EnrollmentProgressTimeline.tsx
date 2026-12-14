import React from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  FileSearch,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  Member,
  MemberEnrollmentRequest,
  MemberReconfirmationReviewRequest,
  PaymentProofReport,
} from '../../types';
import { ROLE_LABELS } from '../../services/permissionService';
import {
  isAutoArchivedForNonReconfirmation,
  resolveMemberDocumentationStatus,
} from '../../services/enrollmentService';
import { formatDateAO, formatDateTimeAO } from '../../utils/date';
import { formatKz } from '../../utils/currency';

type TimelineStepState = 'completed' | 'current' | 'warning' | 'error' | 'upcoming';

interface TimelineStepItem {
  id: string;
  title: string;
  state: TimelineStepState;
  timestamp?: string;
  actor?: string;
  detail: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface EnrollmentProgressTimelineProps {
  request?: MemberEnrollmentRequest;
  registeredMember?: Member;
  linkedFeeProof?: PaymentProofReport | null;
  reconfirmationRequests?: MemberReconfirmationReviewRequest[];
  reconfirmationInfo?: {
    isReconfirmationOpen: boolean;
    activePeriodLabel?: string;
  } | null;
  compact?: boolean;
}

const getStepNodeClasses = (state: TimelineStepState): string => {
  switch (state) {
    case 'completed':
      return 'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:border-emerald-500';
    case 'current':
      return 'bg-blue-900 text-white border-blue-900 dark:bg-blue-600 dark:border-blue-600 ring-4 ring-blue-100 dark:ring-blue-950';
    case 'warning':
      return 'bg-amber-500 text-white border-amber-500 ring-4 ring-amber-100 dark:ring-amber-950';
    case 'error':
      return 'bg-rose-600 text-white border-rose-600 ring-4 ring-rose-100 dark:ring-rose-950';
    case 'upcoming':
    default:
      return 'bg-white dark:bg-slate-900 text-slate-400 dark:text-slate-500 border-slate-300 dark:border-slate-700';
  }
};

const getStepTitleClasses = (state: TimelineStepState): string => {
  switch (state) {
    case 'completed':
      return 'text-emerald-900 dark:text-emerald-300 font-bold';
    case 'current':
      return 'text-blue-950 dark:text-blue-200 font-bold';
    case 'warning':
      return 'text-amber-900 dark:text-amber-300 font-bold';
    case 'error':
      return 'text-rose-900 dark:text-rose-300 font-bold';
    case 'upcoming':
    default:
      return 'text-slate-500 dark:text-slate-400 font-semibold';
  }
};

const getStateLabel = (state: TimelineStepState): string => {
  switch (state) {
    case 'completed':
      return 'Concluído';
    case 'current':
      return 'Em curso';
    case 'warning':
      return 'Atenção';
    case 'error':
      return 'Recusado / Bloqueado';
    case 'upcoming':
    default:
      return 'Pendente';
  }
};

const buildEnrollmentRequestTimeline = (
  request: MemberEnrollmentRequest,
  linkedFeeProof?: PaymentProofReport | null
): {
  steps: TimelineStepItem[];
  nextStepText: string;
  nextStepTone: 'neutral' | 'action' | 'success' | 'error';
} => {
  const steps: TimelineStepItem[] = [];

  // 1. Submissão
  steps.push({
    id: 'submitted',
    title: '1. Ficha Submetida',
    state: 'completed',
    timestamp: request.submittedAt ? formatDateTimeAO(request.submittedAt) : undefined,
    actor: request.protocolNumber ? `Protocolo ${request.protocolNumber}` : undefined,
    detail: request.reopenedAt
      ? `Ficha reaberta em ${formatDateTimeAO(request.reopenedAt)}${request.reopenReason ? ` (${request.reopenReason})` : ''}.`
      : 'Dados cadastrais e documentos iniciais recebidos pelo sistema.',
    icon: CheckCircle2,
  });

  // 2. Análise da Secretaria
  const isSecretariatDone =
    request.status === 'aguardando_tesouraria' ||
    request.status === 'aguardando_diretor' ||
    request.status === 'aprovado' ||
    (request.status === 'rejeitado' &&
      (Boolean(request.secretaryApprovedAt) ||
        Boolean(request.treasuryRejectionReason) ||
        request.directorDecision === 'rejeitado'));

  const isSecretariatRejected = request.status === 'rejeitado' && !isSecretariatDone;
  const isWaitingCandidateDocs = request.documentRequestStatus === 'solicitado';
  const isWaitingCandidateEdit =
    Boolean(request.allowCandidateEdit) &&
    (request.status === 'pendente' || request.status === 'em_analise');

  let secState: TimelineStepState = 'upcoming';
  let secDetail = 'Aguardando abertura e conferência pela Secretaria.';
  let secActor: string | undefined;
  let secTimestamp: string | undefined;

  if (isSecretariatDone) {
    secState = 'completed';
    secTimestamp = request.secretaryApprovedAt
      ? formatDateTimeAO(request.secretaryApprovedAt)
      : request.reviewedAt
      ? formatDateTimeAO(request.reviewedAt)
      : undefined;
    const secRole = request.secretaryApprovedByRole
      ? ROLE_LABELS[request.secretaryApprovedByRole]?.label
      : undefined;
    secActor = request.secretaryApprovedByName
      ? `${request.secretaryApprovedByName}${secRole ? ` (${secRole})` : ''}`
      : 'Secretaria';
    secDetail = 'Ficha e documentação conferidas e aprovadas pela Secretaria.';
  } else if (isSecretariatRejected) {
    secState = 'error';
    secTimestamp = request.reviewedAt ? formatDateTimeAO(request.reviewedAt) : undefined;
    const revRole = request.reviewedByRole ? ROLE_LABELS[request.reviewedByRole]?.label : undefined;
    secActor = request.reviewedByName
      ? `${request.reviewedByName}${revRole ? ` (${revRole})` : ''}`
      : 'Secretaria';
    secDetail = request.decisionReason
      ? `Inscrição recusada: ${request.decisionReason}`
      : 'Inscrição recusada após análise documental.';
  } else if (isWaitingCandidateDocs || isWaitingCandidateEdit) {
    secState = 'warning';
    secTimestamp =
      request.documentRequestedAt || request.candidateEditAllowedAt || request.underReviewStartedAt
        ? formatDateTimeAO(
            request.documentRequestedAt ||
              request.candidateEditAllowedAt ||
              request.underReviewStartedAt!
          )
        : undefined;
    secActor = request.underReviewStartedByName || request.documentRequestedByName || 'Secretaria';
    secDetail = isWaitingCandidateDocs && isWaitingCandidateEdit
      ? 'A Secretaria solicitou entrega de documentos e autorizou correção de dados.'
      : isWaitingCandidateDocs
      ? 'A Secretaria solicitou documentos adicionais para prosseguir com a aprovação.'
      : 'A Secretaria autorizou a alteração de dados na ficha de inscrição.';
  } else if (request.status === 'em_analise') {
    secState = 'current';
    secTimestamp = request.underReviewStartedAt
      ? formatDateTimeAO(request.underReviewStartedAt)
      : undefined;
    const revRole = request.underReviewStartedByRole
      ? ROLE_LABELS[request.underReviewStartedByRole]?.label
      : undefined;
    secActor = request.underReviewStartedByName
      ? `${request.underReviewStartedByName}${revRole ? ` (${revRole})` : ''}`
      : 'Secretaria';
    secDetail = 'A Secretaria está a verificar os dados e anexos da inscrição.';
  } else {
    // pendente
    secState = 'current';
    secDetail = 'Na fila da Secretaria aguardando início da análise.';
  }

  steps.push({
    id: 'secretariat',
    title: '2. Análise da Secretaria',
    state: secState,
    timestamp: secTimestamp,
    actor: secActor,
    detail: secDetail,
    icon: secState === 'error' ? XCircle : secState === 'warning' ? AlertTriangle : FileSearch,
  });

  // 3. Validação Financeira (Tesouraria) - se aplicável
  const hasFeeStage =
    request.status === 'aguardando_tesouraria' ||
    request.status === 'aguardando_diretor' ||
    Boolean(request.treasuryValidationStatus) ||
    Boolean(linkedFeeProof) ||
    request.enrollmentFeePaymentMode === 'pagar_agora' ||
    request.enrollmentFeePaymentMode === 'numerario_presencial';

  if (hasFeeStage && !isSecretariatRejected) {
    let treasState: TimelineStepState = 'upcoming';
    let treasTimestamp: string | undefined;
    let treasActor: string | undefined;
    let treasDetail = 'Aguarda conclusão da análise da Secretaria para conferência da taxa.';

    if (
      request.treasuryValidationStatus === 'validado' ||
      linkedFeeProof?.status === 'confirmado'
    ) {
      treasState = 'completed';
      treasTimestamp = request.treasuryValidatedAt
        ? formatDateTimeAO(request.treasuryValidatedAt)
        : linkedFeeProof?.verifiedAt
        ? formatDateTimeAO(linkedFeeProof.verifiedAt)
        : undefined;
      treasActor = request.treasuryValidatedByName || 'Tesouraria';
      treasDetail = `Pagamento da taxa conferido e confirmado${
        linkedFeeProof ? ` (${formatKz(linkedFeeProof.amountInCents)})` : ''
      }.`;
    } else if (
      request.status === 'aguardando_diretor' ||
      request.treasuryValidationStatus === 'recusado' ||
      linkedFeeProof?.status === 'rejeitado'
    ) {
      treasState = 'warning';
      treasTimestamp = request.treasuryValidatedAt
        ? formatDateTimeAO(request.treasuryValidatedAt)
        : undefined;
      treasActor = request.treasuryValidatedByName || 'Tesouraria';
      const reason = request.treasuryRejectionReason || linkedFeeProof?.rejectionReason;
      treasDetail = `Comprovativo recusado pela Tesouraria${reason ? `: "${reason}"` : '.'} Encaminhado ao Diretor.`;
    } else if (request.status === 'aguardando_tesouraria') {
      treasState = 'current';
      treasDetail =
        request.enrollmentFeePaymentMode === 'numerario_presencial'
          ? 'Aguarda entrega presencial em numerário e confirmação pelo Tesoureiro.'
          : 'Comprovativo digital submetido; aguarda conferência e aprovação pela Tesouraria.';
    }

    steps.push({
      id: 'treasury',
      title: `${steps.length + 1}. Validação da Tesouraria`,
      state: treasState,
      timestamp: treasTimestamp,
      actor: treasActor,
      detail: treasDetail,
      icon: Banknote,
    });
  }

  // 4. Decisão do Diretor (quando houver escalonamento ou decisão direta)
  if (request.status === 'aguardando_diretor' || request.directorDecision) {
    const dirState: TimelineStepState =
      request.directorDecision === 'aprovado'
        ? 'completed'
        : request.directorDecision === 'rejeitado'
        ? 'error'
        : 'current';
    const dirRole = request.directorDecisionByRole
      ? ROLE_LABELS[request.directorDecisionByRole]?.label
      : undefined;
    steps.push({
      id: 'director',
      title: `${steps.length + 1}. Decisão da Direção`,
      state: dirState,
      timestamp: request.directorDecisionAt ? formatDateTimeAO(request.directorDecisionAt) : undefined,
      actor: request.directorDecisionByName
        ? `${request.directorDecisionByName}${dirRole ? ` (${dirRole})` : ''}`
        : undefined,
      detail:
        request.directorDecision === 'aprovado'
          ? `Inscrição validada por decisão do Diretor${request.directorDecisionReason ? `: ${request.directorDecisionReason}` : '.'}`
          : request.directorDecision === 'rejeitado'
          ? `Inscrição recusada pelo Diretor${request.directorDecisionReason ? `: ${request.directorDecisionReason}` : '.'}`
          : 'A aguardar decisão definitiva do Diretor após recusa da Tesouraria.',
      icon: ShieldCheck,
    });
  }

  // Etapa Final: Conclusão & Admissão Oficial
  let finalState: TimelineStepState = 'upcoming';
  let finalDetail = 'Após validação das etapas anteriores, será emitida a matrícula e o comprovativo oficial.';
  let finalTimestamp: string | undefined;

  if (request.status === 'aprovado') {
    finalState = 'completed';
    finalTimestamp = request.directorDecisionAt || request.treasuryValidatedAt || request.reviewedAt;
    finalDetail = 'Inscrição concluída com êxito. O membro encontra-se ativo no cadastro oficial do clube.';
  } else if (request.status === 'rejeitado') {
    finalState = 'error';
    finalTimestamp = request.reviewedAt;
    finalDetail = 'Processo encerrado como recusado. Consulte os detalhes registados acima.';
  }

  steps.push({
    id: 'final',
    title: `${steps.length + 1}. Admissão Oficial`,
    state: finalState,
    timestamp: finalTimestamp ? formatDateTimeAO(finalTimestamp) : undefined,
    detail: finalDetail,
    icon: finalState === 'error' ? XCircle : UserCheck,
  });

  // Próximo passo
  let nextStepText = 'Aguarde a análise da Secretaria. Acompanhe atualizações por aqui com o seu protocolo ou B.I.';
  let nextStepTone: 'neutral' | 'action' | 'success' | 'error' = 'neutral';

  if (request.status === 'aprovado') {
    nextStepText = 'Processo concluído! Já pode imprimir o comprovativo oficial e ativar as suas credenciais de acesso.';
    nextStepTone = 'success';
  } else if (request.status === 'rejeitado') {
    nextStepText = 'Se o motivo tiver sido corrigível, contacte a Secretaria ou submeta uma nova inscrição se o prazo estiver aberto.';
    nextStepTone = 'error';
  } else if (isWaitingCandidateDocs || isWaitingCandidateEdit) {
    nextStepText = 'Ação necessária: utilize os botões abaixo nesta página para enviar os documentos ou editar os dados autorizados.';
    nextStepTone = 'action';
  } else if (request.status === 'aguardando_tesouraria') {
    nextStepText =
      request.enrollmentFeePaymentMode === 'numerario_presencial'
        ? 'Entregue o valor presencialmente ao Tesoureiro para concluir a sua inscrição.'
        : 'Aguarde a conferência do seu comprovativo pela Tesouraria para conclusão automática.';
    nextStepTone = 'neutral';
  } else if (request.status === 'aguardando_diretor') {
    nextStepText = 'O seu processo encontra-se em avaliação final pelo Diretor do Clube.';
    nextStepTone = 'neutral';
  }

  return { steps, nextStepText, nextStepTone };
};

const buildRegisteredMemberTimeline = (
  member: Member,
  reconfirmationRequests: MemberReconfirmationReviewRequest[],
  reconfirmationInfo?: { isReconfirmationOpen: boolean; activePeriodLabel?: string } | null
): {
  steps: TimelineStepItem[];
  nextStepText: string;
  nextStepTone: 'neutral' | 'action' | 'success' | 'error';
} => {
  const steps: TimelineStepItem[] = [];
  const docStatus = resolveMemberDocumentationStatus(member);
  const memberReviews = reconfirmationRequests
    .filter((r) => r.memberId === member.id)
    .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
  const pendingReview = memberReviews.find((r) => r.status === 'pendente');
  const latestReview = memberReviews[0];
  const isAutoArchived = isAutoArchivedForNonReconfirmation(member);

  // 1. Admissão na Secretaria
  steps.push({
    id: 'member-admission',
    title: '1. Registo Oficial na Secretaria',
    state: 'completed',
    timestamp: member.joinedDate ? formatDateAO(member.joinedDate) : undefined,
    actor: member.enrollmentProtocol
      ? `Origem: ${member.enrollmentProtocol}`
      : `Matrícula ${member.manualNumber}`,
    detail: `Membro registado oficialmente na Secretaria com o identificador ${member.manualNumber}.`,
    icon: UserCheck,
  });

  // 2. Situação Documental
  const docRole = member.documentationUpdatedByRole
    ? ROLE_LABELS[member.documentationUpdatedByRole]?.label
    : undefined;
  steps.push({
    id: 'member-docs',
    title: '2. Regularização Documental',
    state: docStatus === 'falta_documento' ? 'warning' : 'completed',
    timestamp: member.documentationUpdatedAt ? formatDateTimeAO(member.documentationUpdatedAt) : undefined,
    actor: member.documentationUpdatedByName
      ? `${member.documentationUpdatedByName}${docRole ? ` (${docRole})` : ''}`
      : undefined,
    detail:
      docStatus === 'falta_documento'
        ? `Pendente na Secretaria: ${member.missingDocumentsNote || 'Documento(s) em falta'}.`
        : 'Documentação cadastral regularizada na Secretaria.',
    icon: docStatus === 'falta_documento' ? AlertTriangle : FileSearch,
  });

  // 3. Reconfirmação & Taxa (se aplicável)
  const hasReconfirmationContext =
    Boolean(member.lastReconfirmedAt) ||
    Boolean(member.reconfirmationFeeStatus) ||
    Boolean(pendingReview) ||
    Boolean(latestReview) ||
    Boolean(reconfirmationInfo?.isReconfirmationOpen) ||
    isAutoArchived;

  if (hasReconfirmationContext) {
    let reconfState: TimelineStepState = 'upcoming';
    let reconfDetail = reconfirmationInfo?.isReconfirmationOpen
      ? `Período de reconfirmação aberto${reconfirmationInfo.activePeriodLabel ? ` (${reconfirmationInfo.activePeriodLabel})` : ''}.`
      : 'Sem processo de reconfirmação pendente.';
    let reconfTs: string | undefined = member.lastReconfirmedAt
      ? formatDateTimeAO(member.lastReconfirmedAt)
      : undefined;

    if (pendingReview) {
      reconfState = 'current';
      reconfTs = formatDateTimeAO(pendingReview.submittedAt);
      reconfDetail = `Pedido de alteração de dados (${pendingReview.id}) em análise pela Secretaria.`;
    } else if (member.reconfirmationFeeStatus === 'pendente_tesouraria') {
      reconfState = 'current';
      reconfDetail =
        member.reconfirmationFeePaymentMode === 'numerario_presencial'
          ? 'Reconfirmação submetida · aguarda confirmação de pagamento presencial na Tesouraria.'
          : 'Reconfirmação submetida · comprovativo da taxa em conferência pela Tesouraria.';
    } else if (
      member.reconfirmationFeeStatus === 'recusado_tesouraria' ||
      member.reconfirmationFeeStatus === 'aguardando_reenvio'
    ) {
      reconfState = 'warning';
      reconfDetail =
        member.reconfirmationFeeStatus === 'aguardando_reenvio'
          ? 'Direção solicitou reenvio de comprovativo ou entrega presencial ao Tesoureiro.'
          : 'Pagamento recusado pela Tesouraria · aguarda decisão do Diretor.';
    } else if (
      member.status === 'ativo' &&
      (member.lastReconfirmedAt ||
        member.reconfirmationFeeStatus === 'confirmado' ||
        member.reconfirmationFeeStatus === 'isento_diretor')
    ) {
      reconfState = 'completed';
      reconfDetail =
        member.reconfirmationFeeStatus === 'isento_diretor'
          ? 'Reconfirmação concluída com taxa dispensada pela Direção.'
          : 'Reconfirmação e validação financeira concluídas com sucesso.';
    } else if (isAutoArchived || member.status !== 'ativo') {
      reconfState = 'error';
      reconfDetail = 'Ficha não reconfirmada dentro do prazo ou atualmente inativa.';
    }

    steps.push({
      id: 'member-reconf',
      title: '3. Reconfirmação & Taxa',
      state: reconfState,
      timestamp: reconfTs,
      detail: reconfDetail,
      icon: Banknote,
    });
  }

  // 4. Estado Atual no Clube
  const isActive = member.status === 'ativo';
  steps.push({
    id: 'member-active',
    title: `${steps.length + 1}. Estado Atual no Clube`,
    state: isActive ? 'completed' : 'error',
    detail: isActive
      ? 'Membro ativo no clube com direito a credenciais e comprovativos oficiais.'
      : isAutoArchived
      ? 'Ficha arquivada automaticamente por falta de reconfirmação anual.'
      : `Ficha atualmente no estado: ${member.status}.`,
    icon: isActive ? ShieldCheck : XCircle,
  });

  let nextStepText = 'Cadastro regular e ativo no clube.';
  let nextStepTone: 'neutral' | 'action' | 'success' | 'error' = 'success';

  if (member.reconfirmationFeeStatus === 'aguardando_reenvio') {
    nextStepText = 'Ação necessária: reenvie o comprovativo ou declare entrega presencial abaixo.';
    nextStepTone = 'action';
  } else if (member.reconfirmationFeeStatus === 'pendente_tesouraria') {
    nextStepText = 'Aguarde a validação da Tesouraria para desbloquear o acesso ao sistema.';
    nextStepTone = 'neutral';
  } else if (member.reconfirmationFeeStatus === 'recusado_tesouraria') {
    nextStepText = 'O comprovativo recusado encontra-se em análise pelo Diretor do Clube.';
    nextStepTone = 'neutral';
  } else if (pendingReview) {
    nextStepText = 'As suas alterações de reconfirmação aguardam parecer da Secretaria.';
    nextStepTone = 'neutral';
  } else if (!isActive && reconfirmationInfo?.isReconfirmationOpen && member.status !== 'transferido') {
    nextStepText = 'Ação disponível: clique em "Fazer Reconfirmação e Reativar" abaixo para voltar ao estado Ativo.';
    nextStepTone = 'action';
  } else if (!isActive) {
    nextStepText = 'Contacte a Secretaria ou aguarde a abertura do período de reconfirmação.';
    nextStepTone = 'error';
  } else if (docStatus === 'falta_documento') {
    nextStepText = 'Compareça à Secretaria para entregar o(s) documento(s) em falta.';
    nextStepTone = 'action';
  }

  return { steps, nextStepText, nextStepTone };
};

export const EnrollmentProgressTimeline: React.FC<EnrollmentProgressTimelineProps> = ({
  request,
  registeredMember,
  linkedFeeProof,
  reconfirmationRequests = [],
  reconfirmationInfo,
  compact = false,
}) => {
  const model = request
    ? buildEnrollmentRequestTimeline(request, linkedFeeProof)
    : registeredMember
    ? buildRegisteredMemberTimeline(registeredMember, reconfirmationRequests, reconfirmationInfo)
    : null;

  if (!model) return null;

  const { steps, nextStepText, nextStepTone } = model;
  const completedCount = steps.filter((s) => s.state === 'completed').length;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Clock className="w-3.5 h-3.5 text-blue-900 dark:text-blue-400 shrink-0" />
          <span className="text-xs font-bold text-slate-900 dark:text-white">
            Linha Temporal de Progresso
          </span>
        </div>
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
          {completedCount} de {steps.length} etapas concluídas
        </span>
      </div>

      <ol className="space-y-0">
        {steps.map((step, index) => {
          const Icon = step.icon;
          const isLast = index === steps.length - 1;
          const connectorClass =
            step.state === 'completed'
              ? 'bg-emerald-300 dark:bg-emerald-700'
              : 'bg-slate-200 dark:bg-slate-700';

          return (
            <li key={step.id} className="relative flex gap-3 pb-3.5 last:pb-0">
              {!isLast && (
                <span
                  aria-hidden="true"
                  className={`absolute left-[11px] top-6 bottom-0 w-0.5 ${connectorClass}`}
                />
              )}

              <span
                className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${getStepNodeClasses(
                  step.state
                )}`}
              >
                <Icon className="w-3.5 h-3.5" />
              </span>

              <div className="min-w-0 flex-1 pt-0.5 space-y-0.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <span className={`text-xs ${getStepTitleClasses(step.state)}`}>
                    {step.title}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span className="font-semibold">{getStateLabel(step.state)}</span>
                    {step.timestamp && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{step.timestamp}</span>
                      </>
                    )}
                    {step.actor && !compact && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-600 dark:text-slate-300">{step.actor}</span>
                      </>
                    )}
                  </div>
                </div>
                {!compact && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {step.detail}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <div
        className={`pt-2.5 border-t border-slate-100 dark:border-slate-800 text-[11px] flex items-start gap-2 ${
          nextStepTone === 'success'
            ? 'text-emerald-800 dark:text-emerald-300'
            : nextStepTone === 'action'
            ? 'text-indigo-900 dark:text-indigo-300'
            : nextStepTone === 'error'
            ? 'text-rose-800 dark:text-rose-300'
            : 'text-slate-700 dark:text-slate-300'
        }`}
      >
        <span className="font-bold shrink-0">Próximo passo:</span>
        <span>{nextStepText}</span>
      </div>
    </div>
  );
};
