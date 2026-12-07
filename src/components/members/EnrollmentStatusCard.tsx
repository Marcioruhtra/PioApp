import React, { useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  FileCheck,
  FileSearch,
  FileText,
  KeyRound,
  Lock,
  MessageSquare,
  Paperclip,
  PenTool,
  RefreshCw,
  ShieldCheck,
  Upload,
  UserCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { useClub } from '../../context/ClubContext';
import { Modal } from '../common/Modal';
import { MemberRegistrationForm } from './MemberRegistrationForm';
import {
  AttachmentQualityStatus,
  Member,
  MemberEnrollmentRequest,
  UserAccount,
} from '../../types';
import { evaluateIdentityCardValidity, formatDateAO, formatDateTimeAO } from '../../utils/date';
import { formatKz } from '../../utils/currency';
import {
  ALL_ENROLLMENT_EDIT_SCOPES,
  ENROLLMENT_DOC_REQUEST_MODE_LABELS,
  ENROLLMENT_EDIT_SCOPE_LABELS,
  formatRequestedDocumentsSummary,
  getEnrollmentPhaseInfo,
  isAutoArchivedForNonReconfirmation,
  resolveMemberDocumentationStatus,
} from '../../services/enrollmentService';
import { processProofFile } from '../../utils/fileUpload';
import {
  analyzeFileQuality,
  AttachmentQualityReport,
} from '../../utils/attachmentQuality';
import {
  AttachmentQualityBadge,
  StoredQualityPill,
} from '../common/AttachmentQualityBadge';
import { ROLE_LABELS } from '../../services/permissionService';
import { canMemberCreateSelfServiceAccount } from '../../services/accountSyncService';

interface EnrollmentStatusCardProps {
  request?: MemberEnrollmentRequest;
  registeredMember?: Member;
  compact?: boolean;
  reconfirmationInfo?: {
    isReconfirmationOpen: boolean;
    periodId?: string;
    onStartReconfirmation?: (member: Member) => void;
  };
  selfServiceAccount?: {
    users: UserAccount[];
    onCreateAccount: (
      memberId: string,
      password: string,
      confirmPassword: string
    ) => Promise<{ success: boolean; account?: UserAccount; error?: string }>;
  };
}

const CATEGORY_LABELS: Record<Member['category'], string> = {
  embaixador: 'Embaixador',
  lider: 'Líder',
  aspirante: 'Aspirante',
};

export const EnrollmentStatusCard: React.FC<EnrollmentStatusCardProps> = ({
  request: requestProp,
  registeredMember,
  compact = false,
  reconfirmationInfo,
  selfServiceAccount,
}) => {
  const {
    state,
    resubmitEnrollmentRequest,
    submitEnrollmentRequestedDocuments,
    updateCandidateEnrollmentData,
  } = useClub();
  const request = requestProp
    ? state.enrollmentRequests?.find(
        (r) => r.id === requestProp.id || r.protocolNumber === requestProp.protocolNumber
      ) || requestProp
    : undefined;

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [isSubmittingAccount, setIsSubmittingAccount] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [justCreatedAccount, setJustCreatedAccount] = useState<UserAccount | null>(null);
  const [isResubmitModalOpen, setIsResubmitModalOpen] = useState(false);
  const [isCandidateEditModalOpen, setIsCandidateEditModalOpen] = useState(false);
  const [candidateEditSuccessMsg, setCandidateEditSuccessMsg] = useState<string | null>(null);

  const [docUploadBi, setDocUploadBi] = useState<{
    fileName: string;
    base64: string;
    qualityStatus?: AttachmentQualityStatus;
    qualityNote?: string;
  } | null>(null);
  const [docUploadPhoto, setDocUploadPhoto] = useState<{
    fileName: string;
    base64: string;
    qualityStatus?: AttachmentQualityStatus;
    qualityNote?: string;
  } | null>(null);
  const [docUploadExtra, setDocUploadExtra] = useState<{
    title: string;
    fileName: string;
    base64: string;
  } | null>(null);
  const [biDocQualityReport, setBiDocQualityReport] = useState<AttachmentQualityReport | null>(null);
  const [photoDocQualityReport, setPhotoDocQualityReport] = useState<AttachmentQualityReport | null>(null);
  const [extraDocQualityReport, setExtraDocQualityReport] = useState<AttachmentQualityReport | null>(null);
  const [docExtraTitle, setDocExtraTitle] = useState('');
  const [isProcessingDocFile, setIsProcessingDocFile] = useState<'bi' | 'foto' | 'outros' | null>(null);
  const [isSubmittingRequestedDocs, setIsSubmittingRequestedDocs] = useState(false);
  const [docUploadFeedback, setDocUploadFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const docStatus = registeredMember ? resolveMemberDocumentationStatus(registeredMember) : null;
  const memberBiValidity = registeredMember
    ? evaluateIdentityCardValidity(registeredMember.identityCardExpiryDate)
    : null;
  const requestBiValidity = request
    ? evaluateIdentityCardValidity(request.identityCardExpiryDate)
    : null;
  const docUpdaterRole = registeredMember?.documentationUpdatedByRole
    ? ROLE_LABELS[registeredMember.documentationUpdatedByRole]?.label ||
      registeredMember.documentationUpdatedByRole
    : undefined;

  const phaseInfo = request ? getEnrollmentPhaseInfo(request.status) : null;
  const currentPhase = phaseInfo?.phaseNumber ?? 3;
  const reviewerRoleLabel = request?.reviewedByRole
    ? ROLE_LABELS[request.reviewedByRole]?.label || request.reviewedByRole
    : undefined;
  const underReviewRoleLabel = request?.underReviewStartedByRole
    ? ROLE_LABELS[request.underReviewStartedByRole]?.label || request.underReviewStartedByRole
    : undefined;
  const docRequesterRoleLabel = request?.documentRequestedByRole
    ? ROLE_LABELS[request.documentRequestedByRole]?.label || request.documentRequestedByRole
    : undefined;

  const linkedFeeProof = request
    ? (state.paymentProofs || []).find(
        (p) =>
          (request.enrollmentFeeReported?.linkedProofId &&
            p.id === request.enrollmentFeeReported.linkedProofId) ||
          p.enrollmentProtocol === request.protocolNumber ||
          p.memberId === request.protocolNumber
      )
    : undefined;

  const accountEligibility =
    selfServiceAccount && registeredMember
      ? canMemberCreateSelfServiceAccount(registeredMember, selfServiceAccount.users, request)
      : null;

  const handleRequestedDocFileChange = async (
    target: 'bi' | 'foto' | 'outros',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocUploadFeedback(null);
    setIsProcessingDocFile(target);
    try {
      const slot = target === 'bi' ? 'bi' : target === 'foto' ? 'foto' : 'documento';
      const qualityReport = await analyzeFileQuality(file, slot);
      if (target === 'bi') setBiDocQualityReport(qualityReport);
      else if (target === 'foto') setPhotoDocQualityReport(qualityReport);
      else setExtraDocQualityReport(qualityReport);

      if (qualityReport.status === 'rejeitado') {
        setDocUploadFeedback({
          type: 'error',
          message:
            qualityReport.blockingReason ||
            qualityReport.summaryMessage ||
            'O ficheiro selecionado não atingiu os requisitos mínimos de legibilidade.',
        });
        if (target === 'bi') setDocUploadBi(null);
        else if (target === 'foto') setDocUploadPhoto(null);
        else setDocUploadExtra(null);
        e.target.value = '';
        return;
      }

      const processed = await processProofFile(file);
      if (target === 'bi') {
        setDocUploadBi({
          fileName: processed.fileName,
          base64: processed.base64,
          qualityStatus: qualityReport.status,
          qualityNote: qualityReport.summaryMessage,
        });
      } else if (target === 'foto') {
        setDocUploadPhoto({
          fileName: processed.fileName,
          base64: processed.base64,
          qualityStatus: qualityReport.status,
          qualityNote: qualityReport.summaryMessage,
        });
      } else {
        const defaultTitle =
          docExtraTitle.trim() ||
          request?.extraRequestedDocumentTitle ||
          request?.documentRequestNote ||
          'Documento Adicional';
        setDocUploadExtra({
          title: defaultTitle,
          fileName: processed.fileName,
          base64: processed.base64,
        });
      }
    } catch (err: any) {
      setDocUploadFeedback({
        type: 'error',
        message: err?.message || 'Erro ao processar o ficheiro selecionado.',
      });
      e.target.value = '';
    } finally {
      setIsProcessingDocFile(null);
    }
  };

  const handleCandidateDocsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!request) return;
    setDocUploadFeedback(null);
    setIsSubmittingRequestedDocs(true);
    try {
      const res = await submitEnrollmentRequestedDocuments(request.protocolNumber, {
        biDocumentFileName: docUploadBi?.fileName,
        biDocumentBase64: docUploadBi?.base64,
        biQualityStatus: docUploadBi?.qualityStatus,
        biQualityNote: docUploadBi?.qualityNote,
        photoDocumentFileName: docUploadPhoto?.fileName,
        photoDocumentBase64: docUploadPhoto?.base64,
        photoQualityStatus: docUploadPhoto?.qualityStatus,
        photoQualityNote: docUploadPhoto?.qualityNote,
        extraRequestedDocumentTitle:
          docExtraTitle.trim() ||
          docUploadExtra?.title ||
          request.documentRequestNote ||
          undefined,
        extraRequestedDocumentFileName: docUploadExtra?.fileName,
        extraRequestedDocumentBase64: docUploadExtra?.base64,
      });
      if (res.success) {
        setDocUploadFeedback({
          type: 'success',
          message:
            'Documentos enviados com sucesso para a Secretaria! Aguarde a conferência e validação final.',
        });
      } else {
        setDocUploadFeedback({
          type: 'error',
          message: res.error || 'Não foi possível enviar os documentos solicitados.',
        });
      }
    } finally {
      setIsSubmittingRequestedDocs(false);
    }
  };

  const handleSelfServiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selfServiceAccount || !registeredMember) return;
    setAccountError(null);
    setIsSubmittingAccount(true);
    try {
      const res = await selfServiceAccount.onCreateAccount(
        registeredMember.id,
        password,
        confirmPassword
      );
      if (res.success && res.account) {
        setJustCreatedAccount(res.account);
        setShowCreateForm(false);
        setPassword('');
        setConfirmPassword('');
      } else {
        setAccountError(res.error || 'Não foi possível criar a sua conta de login.');
      }
    } finally {
      setIsSubmittingAccount(false);
    }
  };

  return (
    <div className="space-y-3 text-xs">
      {/* BLOCO PARA MEMBROS JÁ REGISTADOS NA SECRETARIA (Regularizado vs Falta de Documento) */}
      {registeredMember && (
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold text-blue-900 dark:text-blue-300 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5" />
                <span>Membro Registado na Secretaria</span>
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm mt-0.5">{registeredMember.fullName}</h4>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                Matrícula: <strong className="font-mono text-slate-900 dark:text-white">{registeredMember.manualNumber}</strong>
                {' · '}
                {CATEGORY_LABELS[registeredMember.category]}
                {' · '}
                {registeredMember.unitOrTeam?.trim() || 'Sem Equipa'}
              </p>
            </div>

            {(() => {
              const isAutoArchived = isAutoArchivedForNonReconfirmation(registeredMember);
              if (registeredMember.status === 'arquivado') {
                return (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold border bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 border-rose-300 dark:border-rose-800">
                    <XCircle className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400" />
                    <span>{isAutoArchived ? 'Não Ativo · Arquivado (Sem Reconfirmação)' : 'Não Ativo · Arquivado'}</span>
                  </span>
                );
              }
              if (registeredMember.status === 'inativo') {
                return (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold border bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 border-rose-300 dark:border-rose-800">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400" />
                    <span>Não Ativo · Inativo</span>
                  </span>
                );
              }
              if (registeredMember.status === 'transferido') {
                return (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold border bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700">
                    <Lock className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                    <span>Não Ativo · Transferido</span>
                  </span>
                );
              }
              return (
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold border ${
                    docStatus === 'falta_documento'
                      ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-800'
                      : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                  }`}
                >
                  {docStatus === 'falta_documento' ? (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                      <span>Em Falta de Documento</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      <span>Ativo · Regularizado</span>
                    </>
                  )}
                </span>
              );
            })()}
          </div>

          {registeredMember.status !== 'ativo' ? (
            <div className="space-y-2.5">
              {isAutoArchivedForNonReconfirmation(registeredMember) ? (
                <div className="p-3.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-950 dark:text-rose-200 space-y-1.5">
                  <div className="font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                    <XCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0" />
                    <span>Estado da Inscrição: Não se encontra ativo (Arquivado automaticamente)</span>
                  </div>
                  <p>
                    A sua ficha foi arquivada automaticamente pelo sistema porque{' '}
                    <strong>não efetuou a reconfirmação obrigatória de dados no período estipulado</strong>.
                    {registeredMember.archivedAt
                      ? ` Data do arquivamento: ${formatDateTimeAO(registeredMember.archivedAt)}.`
                      : ''}
                  </p>
                  <p className="text-[11px] text-rose-900/90 dark:text-rose-300">
                    {reconfirmationInfo?.isReconfirmationOpen
                      ? 'O período de reconfirmações está atualmente aberto. Clique em "Fazer Reconfirmação e Reativar" abaixo para atualizar os seus dados e tornar-se Ativo novamente.'
                      : 'Quando um novo período de reconfirmações for aberto pela Direção, poderá reconfirmar os seus dados aqui para voltar ao estado Ativo.'}
                  </p>
                </div>
              ) : registeredMember.status === 'arquivado' ? (
                <div className="p-3.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-950 dark:text-rose-200 space-y-1.5">
                  <div className="font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0" />
                    <span>Estado da Inscrição: Não se encontra ativo (Ficha Arquivada)</span>
                  </div>
                  <p>
                    {registeredMember.archiveReason?.trim()
                      ? `Motivo registado: ${registeredMember.archiveReason.trim()}.`
                      : 'A sua ficha de membro encontra-se arquivada na Secretaria.'}
                  </p>
                  <p className="text-[11px] text-rose-900/90 dark:text-rose-300">
                    Contacte a Secretaria ou a Direção do Clube para regularização da sua situação.
                  </p>
                </div>
              ) : registeredMember.status === 'transferido' ? (
                <div className="p-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Estado da Inscrição: Não se encontra ativo (Transferido)</span>
                  </div>
                  <p>A sua ficha encontra-se registada com estado Transferido.</p>
                </div>
              ) : (
                <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                    <span>Estado da Inscrição: Não se encontra ativo (Inativo)</span>
                  </div>
                  <p>
                    {reconfirmationInfo?.isReconfirmationOpen
                      ? 'A sua ficha encontra-se inativa. Realize a reconfirmação de dados abaixo para voltar ao estado Ativo.'
                      : 'A sua ficha encontra-se atualmente inativa. Contacte a Secretaria ou aguarde a abertura da reconfirmação de dados.'}
                  </p>
                </div>
              )}

              {docStatus === 'falta_documento' && (
                <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200 space-y-1">
                  <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                    <span>Observação Documental: Falta de Documento</span>
                  </div>
                  <p className="text-[11px]">
                    <strong>Documento(s) em falta:</strong>{' '}
                    {registeredMember.missingDocumentsNote?.trim() ||
                      'Regularização documental pendente na Secretaria.'}
                  </p>
                </div>
              )}
            </div>
          ) : docStatus === 'falta_documento' ? (
            <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200 space-y-1.5">
              <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>Situação na Secretaria: Falta de Documento</span>
              </div>
              <p>
                <strong>Documento(s) em falta:</strong>{' '}
                {registeredMember.missingDocumentsNote?.trim() ||
                  'Regularização documental pendente na Secretaria.'}
              </p>
              <p className="text-[11px] text-amber-900/90 dark:text-amber-300">
                Compareça na Secretaria do Clube para entregar o(s) documento(s) em falta e regularizar o seu cadastro.
              </p>
              {registeredMember.documentationUpdatedByName && (
                <p className="text-[11px] text-amber-900/80 dark:text-amber-300/80 pt-1 border-t border-amber-200 dark:border-amber-800">
                  Registado por: <strong>{registeredMember.documentationUpdatedByName}</strong>
                  {docUpdaterRole ? ` (${docUpdaterRole})` : ''}
                  {registeredMember.documentationUpdatedAt
                    ? ` em ${formatDateTimeAO(registeredMember.documentationUpdatedAt)}`
                    : ''}
                </p>
              )}
            </div>
          ) : (
            <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-200 space-y-1">
              <div className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>Situação na Secretaria: Regularizado</span>
              </div>
              <p>
                A sua inscrição e documentação encontram-se devidamente regularizadas no cadastro oficial da Secretaria.
              </p>
              {registeredMember.documentationUpdatedByName && (
                <p className="text-[11px] text-emerald-900/80 dark:text-emerald-300/80 pt-1 border-t border-emerald-200 dark:border-emerald-800">
                  Verificado por: <strong>{registeredMember.documentationUpdatedByName}</strong>
                  {docUpdaterRole ? ` (${docUpdaterRole})` : ''}
                  {registeredMember.documentationUpdatedAt
                    ? ` em ${formatDateTimeAO(registeredMember.documentationUpdatedAt)}`
                    : ''}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-700">
            <div>
              Identificador Oficial: <strong className="font-mono text-slate-900 dark:text-white">{registeredMember.id}</strong>
            </div>
            <div>
              Data de Admissão: <strong className="text-slate-900 dark:text-white">{formatDateAO(registeredMember.joinedDate)}</strong>
            </div>
            <div>
              Estado Cadastral:{' '}
              <strong
                className={
                  registeredMember.status === 'ativo'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : registeredMember.status === 'inativo' || registeredMember.status === 'arquivado'
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-slate-700 dark:text-slate-300'
                }
              >
                {registeredMember.status === 'ativo'
                  ? 'Ativo'
                  : registeredMember.status === 'inativo'
                  ? 'Não Ativo (Inativo · Sem Reconfirmação)'
                  : isAutoArchivedForNonReconfirmation(registeredMember)
                  ? 'Não Ativo · Arquivado (Sem Reconfirmação)'
                  : registeredMember.status === 'arquivado'
                  ? 'Não Ativo · Arquivado'
                  : 'Não Ativo · Transferido'}
              </strong>
            </div>
            {registeredMember.lastReconfirmedAt && (
              <div>
                Última Reconfirmação:{' '}
                <strong className="text-slate-900 dark:text-white">
                  {formatDateTimeAO(registeredMember.lastReconfirmedAt)}
                </strong>
              </div>
            )}
            {registeredMember.identityCardExpiryDate && (
              <div>
                Validade do B.I.:{' '}
                <strong
                  className={
                    memberBiValidity?.isExpired
                      ? 'text-rose-700 dark:text-rose-400'
                      : memberBiValidity?.isExpiringSoon
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-slate-900 dark:text-white'
                  }
                >
                  {formatDateAO(registeredMember.identityCardExpiryDate)}
                  {memberBiValidity?.isExpired
                    ? ' (B.I. Expirado)'
                    : memberBiValidity?.isExpiringSoon
                    ? ` (${memberBiValidity.label})`
                    : ''}
                </strong>
              </div>
            )}
            {registeredMember.enrollmentProtocol && (
              <div className="sm:col-span-2">
                Origem: Registo automático da inscrição{' '}
                <strong className="font-mono text-blue-900 dark:text-blue-300">{registeredMember.enrollmentProtocol}</strong>
              </div>
            )}
          </div>

          {memberBiValidity?.isExpired && (
            <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Bilhete de Identidade Expirado:</span> O B.I. registado na ficha expirou em{' '}
                <strong>{formatDateAO(registeredMember.identityCardExpiryDate)}</strong>. Atualize o documento na Secretaria ou durante a Reconfirmação de Dados.
              </div>
            </div>
          )}

          {(() => {
            const memberReconfReviews = (state.reconfirmationRequests || [])
              .filter((r) => r.memberId === registeredMember.id)
              .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
            const pendingReconf = memberReconfReviews.find((r) => r.status === 'pendente');
            const latestDecidedReconf = !pendingReconf ? memberReconfReviews[0] : undefined;

            if (pendingReconf) {
              return (
                <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200 space-y-2">
                  <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                    <span>Reconfirmação com Alteração de Dados em Análise pela Secretaria</span>
                  </div>
                  <p className="text-[11px]">
                    Submetido em <strong>{formatDateTimeAO(pendingReconf.submittedAt)}</strong> (Pedido{' '}
                    <span className="font-mono font-bold">{pendingReconf.id}</span>). Os seus dados oficiais permanecem inalterados até validação ou rejeição pela Secretaria.
                  </p>
                  <div className="bg-white/80 dark:bg-slate-900/60 border border-amber-200 dark:border-amber-800/60 rounded p-2 space-y-1 text-[11px]">
                    <div className="font-bold text-slate-800 dark:text-slate-200">
                      Alterações submetidas ({pendingReconf.changedFields.length}):
                    </div>
                    {pendingReconf.changedFields.map((ch) => (
                      <div key={ch.field} className="text-slate-700 dark:text-slate-300">
                        <strong>{ch.label}:</strong>{' '}
                        <span className="line-through text-slate-400 mr-1">{ch.beforeValue}</span> →{' '}
                        <span className="font-semibold text-blue-900 dark:text-blue-300">{ch.afterValue}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            }

            if (latestDecidedReconf && latestDecidedReconf.status === 'rejeitado') {
              return (
                <div className="p-3.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-950 dark:text-rose-200 space-y-1.5">
                  <div className="font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                    <XCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0" />
                    <span>Alterações de Reconfirmação Rejeitadas pela Secretaria</span>
                  </div>
                  <p className="text-[11px]">
                    <strong>Motivo da Secretaria:</strong>{' '}
                    {latestDecidedReconf.decisionReason || 'Não especificado.'}
                  </p>
                  <p className="text-[10px] opacity-85">
                    Analisado por {latestDecidedReconf.reviewedByName || 'Secretaria'}
                    {latestDecidedReconf.reviewedAt
                      ? ` em ${formatDateTimeAO(latestDecidedReconf.reviewedAt)}`
                      : ''}
                    . Os dados cadastrais originais foram mantidos sem alteração.
                  </p>
                </div>
              );
            }

            return null;
          })()}

          {reconfirmationInfo?.isReconfirmationOpen &&
            registeredMember.status !== 'transferido' &&
            (registeredMember.status !== 'arquivado' || isAutoArchivedForNonReconfirmation(registeredMember)) && (
              <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/40 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="font-bold text-blue-950 dark:text-blue-200 flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5 text-blue-800 dark:text-blue-400" />
                    <span>
                      {isAutoArchivedForNonReconfirmation(registeredMember)
                        ? 'Reconfirmação Aberta · Reativação Disponível'
                        : reconfirmationInfo.periodId &&
                          registeredMember.lastReconfirmedPeriodId === reconfirmationInfo.periodId
                        ? 'Reconfirmação já concluída neste período'
                        : 'Reconfirmação de Dados Aberta'}
                    </span>
                  </div>
                  <p className="text-[11px] text-blue-900/90 dark:text-blue-300">
                    {isAutoArchivedForNonReconfirmation(registeredMember)
                      ? 'Reconfirme e atualize os seus dados para reativar imediatamente a sua ficha de membro e a sua conta de acesso.'
                      : reconfirmationInfo.periodId &&
                        registeredMember.lastReconfirmedPeriodId === reconfirmationInfo.periodId
                      ? 'Pode reconfirmar em 1 clique ou atualizar os seus dados enquanto o período estiver aberto.'
                      : 'Confirme em 1 clique se os seus dados continuam iguais, ou atualize o que mudou para manter o seu estado Ativo.'}
                  </p>
                </div>
                {reconfirmationInfo.onStartReconfirmation && (
                  <button
                    type="button"
                    onClick={() => reconfirmationInfo.onStartReconfirmation?.(registeredMember)}
                    className="px-3 py-1.5 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-lg text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      {isAutoArchivedForNonReconfirmation(registeredMember)
                        ? 'Fazer Reconfirmação e Reativar'
                        : reconfirmationInfo.periodId &&
                          registeredMember.lastReconfirmedPeriodId === reconfirmationInfo.periodId
                        ? 'Atualizar Dados'
                        : 'Fazer Reconfirmação'}
                    </span>
                  </button>
                )}
              </div>
            )}
        </div>
      )}

      {/* BLOCO DE CRIAÇÃO E ESTADO DE CONTA DE LOGIN DO MEMBRO (AUTO-SERVIÇO PÓS-VALIDAÇÃO) */}
      {registeredMember && selfServiceAccount && accountEligibility && (
        <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 space-y-3">
          {justCreatedAccount || accountEligibility.pendingConfirmation ? (
            <div className="space-y-2">
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h5 className="font-bold text-slate-900 dark:text-white text-xs">
                    {justCreatedAccount
                      ? 'Credenciais de Login Criadas com Sucesso!'
                      : 'Conta de Login Criada · Aguardando Confirmação do Diretor'}
                  </h5>
                  <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                    A sua conta foi automaticamente vinculada à sua ficha de membro (Matrícula:{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {justCreatedAccount?.manualNumber ||
                        accountEligibility.existingAccount?.manualNumber ||
                        registeredMember.manualNumber}
                    </strong>{' '}
                    · E-mail:{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {justCreatedAccount?.email ||
                        accountEligibility.existingAccount?.email ||
                        registeredMember.email}
                    </strong>
                    ).
                  </p>
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-950 dark:text-amber-200 font-medium">
                    A conta encontra-se <strong>pendente de confirmação pelo Diretor</strong>. Assim que for confirmada, poderá iniciar sessão normalmente com o seu Nº de Matrícula ou E-mail e a senha definida.
                  </div>
                </div>
              </div>
            </div>
          ) : accountEligibility.alreadyLinkedActive ? (
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <h5 className="font-bold text-emerald-950 dark:text-emerald-200 text-xs">
                  Conta de Login já vinculada e ativa
                </h5>
                <p className="text-[11px] text-emerald-900/90 dark:text-emerald-300">
                  Este registo já possui uma conta de acesso vinculada (
                  <strong className="font-mono">
                    {accountEligibility.existingAccount?.manualNumber || registeredMember.manualNumber}
                  </strong>{' '}
                  · <strong>{accountEligibility.existingAccount?.email}</strong>). Utilize o ecrã principal para iniciar sessão.
                </p>
              </div>
            </div>
          ) : accountEligibility.alreadyLinkedInactive ? (
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <h5 className="font-bold text-slate-900 dark:text-white text-xs">
                  Conta de Login vinculada (Desativada)
                </h5>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  {isAutoArchivedForNonReconfirmation(registeredMember)
                    ? reconfirmationInfo?.isReconfirmationOpen
                      ? 'A sua conta de login foi desativada automaticamente por falta de reconfirmação no período anterior. Ao concluir a reconfirmação acima, a conta será reativada automaticamente.'
                      : 'A sua conta de login foi desativada automaticamente porque não efetuou a reconfirmação de dados no período estipulado. Será reativada automaticamente quando realizar a reconfirmação no próximo período aberto.'
                    : accountEligibility.reason}
                </p>
              </div>
            </div>
          ) : accountEligibility.missingEmail ? (
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <h5 className="font-bold text-amber-950 dark:text-amber-200 text-xs">
                  E-mail em falta para criação de conta
                </h5>
                <p className="text-[11px] text-amber-900 dark:text-amber-300">
                  {accountEligibility.reason}
                </p>
              </div>
            </div>
          ) : accountEligibility.allowed ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-2">
                  <KeyRound className="w-4 h-4 text-blue-900 dark:text-blue-300 shrink-0 mt-0.5" />
                  <div>
                    <h5 className="font-bold text-blue-950 dark:text-blue-200 text-xs">
                      Acesso ao Sistema · Sem Conta de Login Vinculada
                    </h5>
                    <p className="text-[11px] text-blue-900/90 dark:text-blue-300 mt-0.5">
                      A sua inscrição já foi validada. Pode criar agora as suas credenciais definindo apenas a sua senha (requer confirmação posterior do Diretor).
                    </p>
                  </div>
                </div>

                {!showCreateForm && (
                  <button
                    type="button"
                    onClick={() => {
                      setAccountError(null);
                      setShowCreateForm(true);
                    }}
                    className="px-3.5 py-2 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-lg text-[11px] inline-flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Criar Conta de Login</span>
                  </button>
                )}
              </div>

              {showCreateForm && (
                <form
                  onSubmit={handleSelfServiceSubmit}
                  className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-lg p-3.5 space-y-3"
                >
                  {accountError && (
                    <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-[11px] font-semibold">
                      {accountError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                        Nº de Matrícula (Sincronizado)
                      </span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white text-xs">
                        {registeredMember.manualNumber}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                        E-mail Registado (Sincronizado)
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white text-xs break-all">
                        {registeredMember.email}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Definir Senha (mín. 6 caracteres)
                      </label>
                      <div className="relative">
                        <input
                          type={showPasswords ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            setAccountError(null);
                          }}
                          minLength={6}
                          required
                          placeholder="Introduza a sua senha"
                          className="w-full p-2 pr-8 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded focus:ring-1 focus:ring-blue-900 dark:focus:ring-blue-400"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPasswords((v) => !v)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                          title={showPasswords ? 'Ocultar senha' : 'Mostrar senha'}
                        >
                          {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Confirmar Senha
                      </label>
                      <input
                        type={showPasswords ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          setAccountError(null);
                        }}
                        minLength={6}
                        required
                        placeholder="Repita a senha"
                        className="w-full p-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded focus:ring-1 focus:ring-blue-900 dark:focus:ring-blue-400"
                      />
                    </div>
                  </div>

                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    A vinculação à sua ficha ({registeredMember.id}) é automática. Após a criação, a conta aguardará a confirmação do Diretor para ser ativada.
                  </p>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowCreateForm(false);
                        setAccountError(null);
                      }}
                      className="px-3 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingAccount}
                      className="px-4 py-1.5 text-[11px] font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
                    >
                      {isSubmittingAccount ? 'A registar credenciais...' : 'Confirmar e Criar Conta'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* BLOCO DE FASES DA SOLICITAÇÃO DE INSCRIÇÃO (se houver solicitação associada) */}
      {request && phaseInfo && (
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono font-bold text-blue-900 dark:text-blue-300">{request.protocolNumber}</span>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">{request.fullName}</h4>
            </div>

            {request.status === 'pendente' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                <Clock className="w-3.5 h-3.5" />
                <span>Pendente</span>
              </span>
            )}
            {request.status === 'em_analise' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold bg-blue-100 dark:bg-blue-950/60 text-blue-900 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                <FileSearch className="w-3.5 h-3.5" />
                <span>Em análise</span>
              </span>
            )}
            {request.status === 'aprovado' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Inscrição validada</span>
              </span>
            )}
            {request.status === 'rejeitado' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-900 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                <XCircle className="w-3.5 h-3.5" />
                <span>Inscrição Recusada</span>
              </span>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-3 space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <div
                className={`p-2 rounded-lg border text-[11px] transition-colors ${
                  currentPhase === 1
                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 font-bold'
                    : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300 font-semibold'
                }`}
              >
                <div className="flex items-center gap-1">
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>1. Pendente</span>
                </div>
                {!compact && (
                  <p className="text-[10px] font-normal opacity-80 mt-0.5 leading-tight">
                    Aguardando visualização da Secretaria
                  </p>
                )}
              </div>

              <div
                className={`p-2 rounded-lg border text-[11px] transition-colors ${
                  currentPhase === 2
                    ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-300 dark:border-blue-700 text-blue-950 dark:text-blue-200 font-bold'
                    : currentPhase > 2
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300 font-semibold'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500'
                }`}
              >
                <div className="flex items-center gap-1">
                  <FileSearch className="w-3 h-3 shrink-0" />
                  <span>2. Em análise</span>
                </div>
                {!compact && (
                  <p className="text-[10px] font-normal opacity-80 mt-0.5 leading-tight">
                    Em avaliação para decisão
                  </p>
                )}
              </div>

              <div
                className={`p-2 rounded-lg border text-[11px] transition-colors ${
                  request.status === 'aprovado'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-950 dark:text-emerald-200 font-bold'
                    : request.status === 'rejeitado'
                    ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 text-rose-950 dark:text-rose-200 font-bold'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500'
                }`}
              >
                <div className="flex items-center gap-1">
                  {request.status === 'rejeitado' ? (
                    <XCircle className="w-3 h-3 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                  )}
                  <span>
                    3.{' '}
                    {request.status === 'rejeitado'
                      ? 'Inscrição Recusada'
                      : request.status === 'aprovado'
                      ? 'Inscrição validada'
                      : 'Decisão Final'}
                  </span>
                </div>
                {!compact && (
                  <p className="text-[10px] font-normal opacity-80 mt-0.5 leading-tight">
                    {request.status === 'rejeitado'
                      ? 'Recusada após análise'
                      : request.status === 'aprovado'
                      ? 'Registado automaticamente na Secretaria'
                      : 'Validada ou Recusada'}
                  </p>
                )}
              </div>
            </div>

            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              <strong>Estado atual:</strong> {phaseInfo.description}
            </p>
          </div>

          {request.reviewMessage && (
            <div className="p-3.5 rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-950 dark:text-blue-200 space-y-1">
              <div className="font-bold text-blue-900 dark:text-blue-300 flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                <span>Mensagem da Secretaria / Análise</span>
              </div>
              <p className="font-semibold text-slate-900 dark:text-white">
                "{request.reviewMessage}"
              </p>
              <p className="text-[10px] text-blue-900/80 dark:text-blue-300/80">
                Enviada pelo responsável pela análise da Secretaria.
              </p>
            </div>
          )}

          {!compact && candidateEditSuccessMsg && (
            <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-200 flex items-center justify-between gap-2">
              <span className="font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>{candidateEditSuccessMsg}</span>
              </span>
              <button
                type="button"
                onClick={() => setCandidateEditSuccessMsg(null)}
                className="text-[11px] font-bold hover:underline"
              >
                Fechar
              </button>
            </div>
          )}

          {request.allowCandidateEdit && (request.status === 'pendente' || request.status === 'em_analise') && (
            <div className="p-3.5 rounded-lg border border-indigo-300 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-950 dark:text-indigo-200 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                    <Edit3 className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
                    <span>Alteração de Dados Autorizada pela Secretaria</span>
                  </div>
                  <p className="text-[11px]">
                    O responsável pela análise autorizou a correção de dados nas seguintes secções:{' '}
                    <strong>
                      {(request.candidateEditAllowedScopes && request.candidateEditAllowedScopes.length > 0
                        ? request.candidateEditAllowedScopes
                        : ALL_ENROLLMENT_EDIT_SCOPES
                      )
                        .map((s) => ENROLLMENT_EDIT_SCOPE_LABELS[s] || s)
                        .join(' · ')}
                    </strong>
                  </p>
                  {request.candidateEditNote && (
                    <p className="text-[11px]">
                      <strong>Nota da Secretaria:</strong> "{request.candidateEditNote}"
                    </p>
                  )}
                </div>
                {!compact && (
                  <button
                    type="button"
                    onClick={() => {
                      setCandidateEditSuccessMsg(null);
                      setIsCandidateEditModalOpen(true);
                    }}
                    className="px-3.5 py-2 bg-indigo-800 hover:bg-indigo-900 text-white font-bold rounded-lg text-[11px] inline-flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar Dados Autorizados</span>
                  </button>
                )}
              </div>

              {isCandidateEditModalOpen && !compact && (
                <Modal
                  isOpen={isCandidateEditModalOpen}
                  onClose={() => setIsCandidateEditModalOpen(false)}
                  title={`Editar Dados da Inscrição · ${request.protocolNumber}`}
                  description="Apenas as secções autorizadas pelo responsável pela análise podem ser alteradas."
                  maxWidth="2xl"
                >
                  <MemberRegistrationForm
                    mode="self_enrollment"
                    units={[]}
                    allowedEditScopes={
                      request.candidateEditAllowedScopes && request.candidateEditAllowedScopes.length > 0
                        ? request.candidateEditAllowedScopes
                        : ALL_ENROLLMENT_EDIT_SCOPES
                    }
                    candidateEditNote={request.candidateEditNote}
                    enableDigitalSignatures={true}
                    hideEnrollmentFeeSection={true}
                    submitLabel="Guardar Alterações Submetidas"
                    initialData={{
                      fullName: request.fullName,
                      birthDate: request.birthDate,
                      gender: request.gender,
                      identityCardNumber: request.identityCardNumber,
                      identityCardExpiryDate: request.identityCardExpiryDate || '',
                      phone: request.phone,
                      email: request.email,
                      address: request.address,
                      category: request.category,
                      guardianName: request.guardianName,
                      guardianPhone: request.guardianPhone,
                      emergencyName: request.emergencyContact?.name,
                      emergencyRelationship: request.emergencyContact?.relationship,
                      emergencyPhone: request.emergencyContact?.phone,
                      bloodType: request.bloodType,
                      allergiesOrMedicalNotes: request.allergiesOrMedicalNotes,
                      investitureDate: request.investitureDate,
                      professionalCourse: request.professionalCourse,
                      documentDeliveryMethod: request.documentDeliveryMethod || 'presencial',
                      biDocumentFileName: request.biDocumentFileName,
                      biDocumentBase64: request.biDocumentBase64,
                      biQualityStatus: request.biQualityStatus,
                      biQualityNote: request.biQualityNote,
                      photoDocumentFileName: request.photoDocumentFileName,
                      photoDocumentBase64: request.photoDocumentBase64,
                      photoQualityStatus: request.photoQualityStatus,
                      photoQualityNote: request.photoQualityNote,
                      candidateSignatureBase64: request.candidateSignatureBase64,
                      candidateSignedAt: request.candidateSignedAt,
                      guardianSignatureBase64: request.guardianSignatureBase64,
                      guardianSignedAt: request.guardianSignedAt,
                      acceptedClubTerms: Boolean(request.acceptedClubTermsAt),
                      acceptedClubTermsAt: request.acceptedClubTermsAt,
                    }}
                    onSubmit={async (data) => {
                      const res = await updateCandidateEnrollmentData(request.protocolNumber, data);
                      if (res.success) {
                        setIsCandidateEditModalOpen(false);
                        setCandidateEditSuccessMsg(
                          'Alterações guardadas com sucesso! A sua inscrição voltou para análise da Secretaria.'
                        );
                        return { success: true };
                      }
                      return {
                        success: false,
                        error: res.error || 'Erro ao guardar alterações da inscrição.',
                      };
                    }}
                    onCancel={() => setIsCandidateEditModalOpen(false)}
                  />
                </Modal>
              )}
            </div>
          )}

          {request.documentRequestStatus && (
            <div
              className={`p-3.5 rounded-lg border space-y-3 ${
                request.documentRequestStatus === 'entregue'
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-200'
                  : request.documentRequestStatus === 'enviado_digital'
                  ? 'border-indigo-300 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-950 dark:text-indigo-200'
                  : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold flex items-center gap-1.5">
                  <Paperclip className="w-4 h-4 shrink-0" />
                  <span>Pedido de Entrega de Documentos (Secretaria)</span>
                </div>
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
                    ? 'Enviados Digitalmente'
                    : 'Entrega Pendente'}
                </span>
              </div>

              <div className="text-[11px] space-y-1">
                <p>
                  <strong>Documentos solicitados:</strong>{' '}
                  {formatRequestedDocumentsSummary(request.requestedDocuments)}
                </p>
                {request.documentRequestMode && (
                  <p>
                    <strong>Forma de entrega:</strong>{' '}
                    {ENROLLMENT_DOC_REQUEST_MODE_LABELS[request.documentRequestMode]}
                  </p>
                )}
                {request.documentRequestNote && (
                  <p>
                    <strong>Instruções da Secretaria:</strong> "{request.documentRequestNote}"
                  </p>
                )}
                {request.documentRequestedByName && (
                  <p className="text-[10px] opacity-85">
                    Solicitado por {request.documentRequestedByName}
                    {docRequesterRoleLabel ? ` (${docRequesterRoleLabel})` : ''}
                    {request.documentRequestedAt ? ` em ${formatDateTimeAO(request.documentRequestedAt)}` : ''}
                  </p>
                )}
                {request.documentDeliveredAt && (
                  <p className="text-[10px] font-semibold">
                    Entregue / Enviado em {formatDateTimeAO(request.documentDeliveredAt)}
                  </p>
                )}
              </div>

              {!compact &&
                (request.status === 'pendente' || request.status === 'em_analise') &&
                request.documentRequestStatus !== 'entregue' && (
                  <>
                    {request.documentRequestMode === 'presencial' ? (
                      <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-amber-200 dark:border-amber-800 text-[11px]">
                        Dirija-se presencialmente à Secretaria do Clube com os documentos indicados acima para concluir a validação da sua inscrição.
                      </div>
                    ) : (
                      <form
                        onSubmit={handleCandidateDocsSubmit}
                        className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 space-y-2.5 text-[11px]"
                      >
                        <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Upload className="w-3.5 h-3.5 text-blue-800 dark:text-blue-400" />
                          <span>
                            {request.documentRequestStatus === 'enviado_digital'
                              ? 'Atualizar / Reenviar Documentos Digitalmente (máx. 2 MB cada)'
                              : 'Anexar Documentos Solicitados no Sistema (máx. 2 MB cada)'}
                          </span>
                        </div>

                        {docUploadFeedback && (
                          <div
                            className={`p-2 rounded border text-[11px] font-semibold ${
                              docUploadFeedback.type === 'success'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                : 'bg-rose-50 border-rose-200 text-rose-900'
                            }`}
                          >
                            {docUploadFeedback.message}
                          </div>
                        )}

                        {(request.requestedDocuments || ['bi', 'foto']).includes('bi') && (
                          <div className="space-y-1.5">
                            <label className="block font-semibold text-slate-700 dark:text-slate-200">
                              Bilhete de Identidade (B.I.) — Imagem ou PDF *
                            </label>
                            <input
                              type="file"
                              accept="image/*,application/pdf"
                              onChange={(e) => handleRequestedDocFileChange('bi', e)}
                              disabled={isProcessingDocFile !== null || isSubmittingRequestedDocs}
                              className="w-full text-[11px] file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-[11px] file:font-bold file:bg-blue-50 file:text-blue-900 hover:file:bg-blue-100"
                            />
                            {docUploadBi && (
                              <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                                <FileCheck className="w-3 h-3" />
                                <span>Selecionado: {docUploadBi.fileName}</span>
                              </span>
                            )}
                            {biDocQualityReport && (
                              <AttachmentQualityBadge report={biDocQualityReport} compact />
                            )}
                          </div>
                        )}

                        {(request.requestedDocuments || ['bi', 'foto']).includes('foto') && (
                          <div className="space-y-1.5">
                            <label className="block font-semibold text-slate-700 dark:text-slate-200">
                              Fotografia tipo passe — Imagem ou PDF *
                            </label>
                            <input
                              type="file"
                              accept="image/*,application/pdf"
                              onChange={(e) => handleRequestedDocFileChange('foto', e)}
                              disabled={isProcessingDocFile !== null || isSubmittingRequestedDocs}
                              className="w-full text-[11px] file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-[11px] file:font-bold file:bg-blue-50 file:text-blue-900 hover:file:bg-blue-100"
                            />
                            {docUploadPhoto && (
                              <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                                <FileCheck className="w-3 h-3" />
                                <span>Selecionado: {docUploadPhoto.fileName}</span>
                              </span>
                            )}
                            {photoDocQualityReport && (
                              <AttachmentQualityBadge report={photoDocQualityReport} compact />
                            )}
                          </div>
                        )}

                        {(request.requestedDocuments || []).includes('outros') && (
                          <div className="space-y-1.5">
                            <label className="block font-semibold text-slate-700 dark:text-slate-200">
                              Outro Documento Solicitado *
                            </label>
                            <input
                              type="text"
                              value={docExtraTitle}
                              onChange={(e) => setDocExtraTitle(e.target.value)}
                              placeholder={
                                request.documentRequestNote ||
                                'Título do documento (ex: Autorização do Encarregado)'
                              }
                              className="w-full p-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded text-[11px]"
                            />
                            <input
                              type="file"
                              accept="image/*,application/pdf"
                              onChange={(e) => handleRequestedDocFileChange('outros', e)}
                              disabled={isProcessingDocFile !== null || isSubmittingRequestedDocs}
                              className="w-full text-[11px] file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-[11px] file:font-bold file:bg-blue-50 file:text-blue-900 hover:file:bg-blue-100"
                            />
                            {docUploadExtra && (
                              <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                                <FileText className="w-3 h-3" />
                                <span>Selecionado: {docUploadExtra.fileName}</span>
                              </span>
                            )}
                            {extraDocQualityReport && (
                              <AttachmentQualityBadge report={extraDocQualityReport} compact />
                            )}
                          </div>
                        )}

                        <div className="flex justify-end pt-1">
                          <button
                            type="submit"
                            disabled={isProcessingDocFile !== null || isSubmittingRequestedDocs}
                            className="px-3.5 py-1.5 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-lg text-[11px] inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-xs"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {isSubmittingRequestedDocs
                                ? 'A enviar documentos...'
                                : isProcessingDocFile
                                ? 'A processar ficheiro...'
                                : request.documentRequestStatus === 'enviado_digital'
                                ? 'Atualizar Documentos Enviados'
                                : 'Enviar Documentos Solicitados'}
                            </span>
                          </button>
                        </div>
                      </form>
                    )}
                  </>
                )}
            </div>
          )}

          {request.status === 'rejeitado' && (
            <div className="p-3.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-950 dark:text-rose-200 space-y-3">
              <div className="space-y-1">
                <div className="font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                  <XCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0" />
                  <span>Inscrição Recusada</span>
                </div>
                <p>
                  <strong>Motivo da recusa:</strong>{' '}
                  {request.decisionReason || 'Não especificado pela Secretaria.'}
                </p>
                <p>
                  <strong>Recusada por:</strong>{' '}
                  {request.reviewedByName || 'Secretaria do Clube'}
                  {reviewerRoleLabel ? ` (${reviewerRoleLabel})` : ''}
                  {request.reviewedAt ? ` em ${formatDateTimeAO(request.reviewedAt)}` : ''}
                </p>
              </div>

              <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h5 className="font-bold text-slate-900 dark:text-white text-xs">
                    Pretende refazer a sua inscrição?
                  </h5>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    Pode reutilizar os seus dados atuais, editar o que for necessário e substituir ou manter os seus documentos anexados.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsResubmitModalOpen(true)}
                  className="px-3.5 py-2 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-lg text-[11px] inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refazer Inscrição</span>
                </button>
              </div>

              {isResubmitModalOpen && (
                <Modal
                  isOpen={isResubmitModalOpen}
                  onClose={() => setIsResubmitModalOpen(false)}
                  title="Refazer Inscrição · Reutilizar Dados"
                  maxWidth="2xl"
                >
                  <MemberRegistrationForm
                    mode="self_enrollment"
                    units={[]}
                    isResubmission={true}
                    enableDigitalSignatures={true}
                    enrollmentFeeConfig={state.settings.enrollmentConfig}
                    accounts={state.accounts}
                    fees={state.fees}
                    initialData={{
                      fullName: request.fullName,
                      birthDate: request.birthDate,
                      gender: request.gender,
                      identityCardNumber: request.identityCardNumber,
                      identityCardExpiryDate: request.identityCardExpiryDate || '',
                      phone: request.phone,
                      email: request.email,
                      address: request.address,
                      category: request.category,
                      guardianName: request.guardianName,
                      guardianPhone: request.guardianPhone,
                      emergencyName: request.emergencyContact?.name,
                      emergencyRelationship: request.emergencyContact?.relationship,
                      emergencyPhone: request.emergencyContact?.phone,
                      bloodType: request.bloodType,
                      allergiesOrMedicalNotes: request.allergiesOrMedicalNotes,
                      investitureDate: request.investitureDate,
                      professionalCourse: request.professionalCourse,
                      documentDeliveryMethod: request.documentDeliveryMethod || 'anexar_digital',
                      biDocumentFileName: request.biDocumentFileName,
                      biDocumentBase64: request.biDocumentBase64,
                      biQualityStatus: request.biQualityStatus,
                      biQualityNote: request.biQualityNote,
                      photoDocumentFileName: request.photoDocumentFileName,
                      photoDocumentBase64: request.photoDocumentBase64,
                      photoQualityStatus: request.photoQualityStatus,
                      photoQualityNote: request.photoQualityNote,
                      candidateSignatureBase64: request.candidateSignatureBase64,
                      candidateSignedAt: request.candidateSignedAt,
                      guardianSignatureBase64: request.guardianSignatureBase64,
                      guardianSignedAt: request.guardianSignedAt,
                      acceptedClubTerms: Boolean(request.acceptedClubTermsAt),
                      acceptedClubTermsAt: request.acceptedClubTermsAt,
                      enrollmentFeePaymentMode: request.enrollmentFeePaymentMode,
                      enrollmentFeeDefinitionId: request.enrollmentFeeReported?.feeDefinitionId,
                      enrollmentFeeTitle: request.enrollmentFeeReported?.feeTitle,
                      enrollmentFeeAmountInCents: request.enrollmentFeeReported?.amountInCents,
                      enrollmentFeePaymentMethod: request.enrollmentFeeReported?.paymentMethod,
                      enrollmentFeeReferenceCode: request.enrollmentFeeReported?.referenceCode,
                      enrollmentFeePaymentDate: request.enrollmentFeeReported?.paymentDate,
                      enrollmentFeeAccountId: request.enrollmentFeeReported?.accountId,
                      enrollmentFeeAccountName: request.enrollmentFeeReported?.accountName,
                      enrollmentFeeAttachmentFileName:
                        request.enrollmentFeeReported?.attachmentFileName,
                      enrollmentFeeAttachmentBase64:
                        request.enrollmentFeeReported?.attachmentBase64,
                      enrollmentFeeAttachmentQualityStatus:
                        request.enrollmentFeeReported?.attachmentQualityStatus,
                      enrollmentFeeAttachmentQualityNote:
                        request.enrollmentFeeReported?.attachmentQualityNote,
                      enrollmentFeeNotes: request.enrollmentFeeReported?.notes,
                      enrollmentFeeLinkedProofId: request.enrollmentFeeReported?.linkedProofId,
                    }}
                    onSubmit={async (data) => {
                      const res = await resubmitEnrollmentRequest(request.protocolNumber, data);
                      if (res.success) {
                        setIsResubmitModalOpen(false);
                        return { success: true };
                      }
                      return { success: false, error: res.error || 'Erro ao refazer inscrição.' };
                    }}
                    onCancel={() => setIsResubmitModalOpen(false)}
                  />
                </Modal>
              )}
            </div>
          )}

          {request.status === 'aprovado' && request.memberDeletedAt && !registeredMember && (
            <div className="p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-200 space-y-1">
              <p className="font-bold flex items-center gap-1.5 text-slate-900 dark:text-white">
                <XCircle className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0" />
                <span>Ficha de membro posteriormente eliminada do clube</span>
              </p>
              <p>
                Esta inscrição foi validada anteriormente, mas o registo de membro foi eliminado em{' '}
                <strong>{formatDateTimeAO(request.memberDeletedAt)}</strong>
                {request.memberDeletedByName ? ` por ${request.memberDeletedByName}` : ''}.
              </p>
            </div>
          )}

          {request.status === 'aprovado' && (!request.memberDeletedAt || Boolean(registeredMember)) && (
            <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-200 space-y-1">
              <p className="font-bold flex items-center gap-1.5 text-emerald-900 dark:text-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>Inscrição validada e registada automaticamente na Secretaria</span>
              </p>
              <p>
                <strong>Validada por:</strong> {request.reviewedByName || 'Secretaria do Clube'}
                {reviewerRoleLabel ? ` (${reviewerRoleLabel})` : ''}
                {request.reviewedAt ? ` em ${formatDateTimeAO(request.reviewedAt)}` : ''}
              </p>
              {request.decisionReason && (
                <p>
                  <strong>Observação:</strong> {request.decisionReason}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-700">
            <div>
              Nº de Matrícula: <strong className="font-mono text-slate-900 dark:text-white">{request.manualNumber}</strong>
            </div>
            <div>
              Submetida em: <strong className="text-slate-900 dark:text-white">{formatDateAO(request.submittedAt)}</strong>
            </div>
            {request.identityCardExpiryDate && (
              <div>
                Validade do B.I.:{' '}
                <strong
                  className={
                    requestBiValidity?.isExpired
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-slate-900 dark:text-white'
                  }
                >
                  {formatDateAO(request.identityCardExpiryDate)}
                  {requestBiValidity?.isExpired ? ' (Expirado)' : ''}
                </strong>
              </div>
            )}
            {request.documentDeliveryMethod && (
              <div className="sm:col-span-2 space-y-1.5">
                <div>
                  Documentos (B.I., Fotografia e Anexos):{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {request.documentDeliveryMethod === 'anexar_digital'
                      ? `Anexados digitalmente (${[
                          request.biDocumentFileName,
                          request.photoDocumentFileName,
                          request.extraRequestedDocumentFileName,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Ficheiro enviado'})`
                      : 'Entrega presencial na Secretaria'}
                  </strong>
                </div>
                {(request.biQualityStatus || request.photoQualityStatus) && (
                  <div className="flex flex-wrap gap-1.5">
                    {request.biQualityStatus && (
                      <StoredQualityPill
                        status={request.biQualityStatus}
                        note={request.biQualityNote}
                        label="B.I."
                      />
                    )}
                    {request.photoQualityStatus && (
                      <StoredQualityPill
                        status={request.photoQualityStatus}
                        note={request.photoQualityNote}
                        label="Fotografia"
                      />
                    )}
                  </div>
                )}
              </div>
            )}

            {(request.enrollmentFeeReported ||
              request.enrollmentFeePaymentMode === 'pagar_depois' ||
              linkedFeeProof) && (
              <div className="sm:col-span-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/70 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <Banknote className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      Taxa de Inscrição:{' '}
                      {request.enrollmentFeeReported
                        ? `${request.enrollmentFeeReported.feeTitle} · ${formatKz(
                            request.enrollmentFeeReported.amountInCents
                          )}`
                        : 'A regularizar posteriormente'}
                    </span>
                  </span>

                  {linkedFeeProof ? (
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                        linkedFeeProof.status === 'confirmado'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-700'
                          : linkedFeeProof.status === 'rejeitado'
                          ? 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-700'
                          : 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-700'
                      }`}
                    >
                      {linkedFeeProof.status === 'confirmado'
                        ? 'Validada pela Tesouraria'
                        : linkedFeeProof.status === 'rejeitado'
                        ? 'Comprovativo Rejeitado'
                        : 'Em conferência na Tesouraria'}
                    </span>
                  ) : request.enrollmentFeePaymentMode === 'pagar_depois' ? (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold border bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-700">
                      Regularizar depois na Tesouraria
                    </span>
                  ) : null}
                </div>
                {linkedFeeProof?.rejectionReason && (
                  <p className="text-[11px] text-rose-700 dark:text-rose-400">
                    <strong>Motivo (Tesouraria):</strong> {linkedFeeProof.rejectionReason}
                  </p>
                )}
              </div>
            )}

            {(request.candidateSignatureBase64 || request.guardianSignatureBase64) && (
              <div className="sm:col-span-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/70 space-y-2">
                <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <PenTool className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                  <span>Assinaturas Digitais Registadas no Ato da Inscrição</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {request.candidateSignatureBase64 && (
                    <div className="p-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60">
                      <div className="text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Candidato
                        {request.candidateSignedAt
                          ? ` · ${formatDateTimeAO(request.candidateSignedAt)}`
                          : ''}
                      </div>
                      <div className="bg-white rounded p-1 flex justify-center">
                        <img
                          src={request.candidateSignatureBase64}
                          alt="Assinatura do Candidato"
                          className="h-12 w-auto object-contain"
                        />
                      </div>
                    </div>
                  )}
                  {request.guardianSignatureBase64 && (
                    <div className="p-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60">
                      <div className="text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Encarregado de Educação
                        {request.guardianSignedAt
                          ? ` · ${formatDateTimeAO(request.guardianSignedAt)}`
                          : ''}
                      </div>
                      <div className="bg-white rounded p-1 flex justify-center">
                        <img
                          src={request.guardianSignatureBase64}
                          alt="Assinatura do Encarregado"
                          className="h-12 w-auto object-contain"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {request.underReviewStartedByName && (
              <div className="sm:col-span-2">
                Análise iniciada por: <strong className="text-slate-900 dark:text-white">{request.underReviewStartedByName}</strong>
                {underReviewRoleLabel ? ` (${underReviewRoleLabel})` : ''}
                {request.underReviewStartedAt ? ` em ${formatDateTimeAO(request.underReviewStartedAt)}` : ''}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

