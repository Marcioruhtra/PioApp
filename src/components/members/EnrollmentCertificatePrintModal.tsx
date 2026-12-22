import React from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Clock,
  Download,
  FileSearch,
  MessageCircle,
  Printer,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  EnrollmentCompletionCertificate,
  EnrollmentStatus,
  Member,
  RoleType,
} from '../../types';
import { useClub } from '../../context/ClubContext';
import { formatDateAO, formatDateTimeAO, getAngolaCurrentYear } from '../../utils/date';
import { formatKz } from '../../utils/currency';
import {
  buildEnrollmentCertificateWhatsAppHref,
  normalizeIdentityCardNumber,
} from '../../services/enrollmentService';
import { downloadEnrollmentCompletionCertificatePdf } from '../../utils/officialPdfDownload';
import {
  OfficialDocumentHeader,
  OfficialDocumentMetadata,
  OfficialDocumentBanner,
  OfficialRemessaBox,
  OfficialDocumentFooter,
} from '../documents';

interface EnrollmentCertificatePrintModalProps {
  certificate: EnrollmentCompletionCertificate | null;
  member?: Member | null;
  onClose: () => void;
}

const CATEGORY_LABELS: Record<Member['category'], string> = {
  embaixador: 'Embaixador',
  lider: 'Líder',
  aspirante: 'Aspirante',
};

const VALIDATOR_ROLE_LABELS: Partial<Record<RoleType, string>> = {
  diretor: 'Diretor do Clube',
  diretor_associado: 'Diretor Associado',
  secretario: 'Secretário',
  vice_secretario: 'Vice-Secretário',
  tesoureiro: 'Tesoureiro',
  vice_tesoureiro: 'Vice-Tesoureiro',
  admin_tecnico: 'Administrador Técnico',
  membro: 'Portal do Membro',
};

type EnrollmentSheetStatusTone = 'aprovado' | 'rejeitado' | 'analise' | 'aceite';

const resolveEnrollmentSheetStatusConfig = (params: {
  isInscricao: boolean;
  status?: EnrollmentStatus;
  memberName: string;
  clubName: string;
  protocolNumber?: string;
  decisionReason?: string;
}): {
  tone: EnrollmentSheetStatusTone;
  bannerValue: string;
  resumoValue: string;
  boxTitle: string;
  boxMessage: string;
  boxClasses: string;
  titleClasses: string;
  textClasses: string;
  iconClasses: string;
} => {
  const { isInscricao, status, memberName, clubName, protocolNumber, decisionReason } = params;

  if (!isInscricao) {
    return {
      tone: 'aprovado',
      bannerValue: 'Reconfirmação Anual Ativa e Validada',
      resumoValue: 'Reconfirmação Concluída com Sucesso',
      boxTitle: 'Estado da Reconfirmação: Ativo e Validado',
      boxMessage: `Estado da Reconfirmação: Concluída e Validada. O vínculo de ${memberName} encontra-se ativo no sistema oficial do ${clubName}, comprovando a permanência anual sem necessidade de assinatura física.`,
      boxClasses: 'bg-emerald-50 border-emerald-300 text-emerald-950',
      titleClasses: 'text-emerald-900',
      textClasses: 'text-emerald-800',
      iconClasses: 'text-emerald-700',
    };
  }

  if (status === 'rejeitado') {
    return {
      tone: 'rejeitado',
      bannerValue: 'Inscrição Rejeitada no Sistema Oficial',
      resumoValue: 'Inscrição Rejeitada',
      boxTitle: 'Estado da Inscrição: Rejeitada',
      boxMessage: `A inscrição de ${memberName} encontra-se atualmente rejeitada no sistema oficial do ${clubName}${
        decisionReason ? ` (Motivo: ${decisionReason})` : ''
      }.`,
      boxClasses: 'bg-rose-50 border-rose-300 text-rose-950',
      titleClasses: 'text-rose-900',
      textClasses: 'text-rose-800',
      iconClasses: 'text-rose-700',
    };
  }

  if (
    status === 'em_analise' ||
    status === 'aguardando_tesouraria' ||
    status === 'aguardando_diretor'
  ) {
    const phaseLabel =
      status === 'aguardando_tesouraria'
        ? 'Em Análise (Aguardando Tesouraria)'
        : status === 'aguardando_diretor'
        ? 'Em Análise (Aguardando Decisão do Diretor)'
        : 'Em Análise na Secretaria';
    return {
      tone: 'analise',
      bannerValue: `Inscrição ${phaseLabel}`,
      resumoValue: phaseLabel,
      boxTitle: `Estado da Inscrição: ${phaseLabel}`,
      boxMessage: `A inscrição de ${memberName} encontra-se atualmente em análise no sistema oficial do ${clubName}, aguardando validação final sem necessidade de assinatura física.`,
      boxClasses: 'bg-blue-50 border-blue-300 text-blue-950',
      titleClasses: 'text-blue-900',
      textClasses: 'text-blue-800',
      iconClasses: 'text-blue-700',
    };
  }

  if (status === 'pendente') {
    return {
      tone: 'aceite',
      bannerValue: 'Pedido de Inscrição Aceite e Registado',
      resumoValue: 'Pedido Aceite (Aguardando Análise)',
      boxTitle: 'Estado da Inscrição: Pedido Aceite',
      boxMessage: `O pedido de inscrição de ${memberName} foi aceite e registado no sistema oficial do ${clubName}${
        protocolNumber ? ` (Protocolo ${protocolNumber})` : ''
      }, aguardando o início da análise pela Secretaria.`,
      boxClasses: 'bg-indigo-50 border-indigo-300 text-indigo-950',
      titleClasses: 'text-indigo-900',
      textClasses: 'text-indigo-800',
      iconClasses: 'text-indigo-700',
    };
  }

  return {
    tone: 'aprovado',
    bannerValue: 'Admissão Oficial Aprovada e Registada',
    resumoValue: 'Inscrição Aprovada e Concluída',
    boxTitle: 'Estado da Inscrição: Aprovada e Concluída',
    boxMessage: `A inscrição de ${memberName} foi aprovada e validada com sucesso no sistema oficial do ${clubName}. Este documento digital comprova a admissão ativa sem necessidade de assinatura física.`,
    boxClasses: 'bg-emerald-50 border-emerald-300 text-emerald-950',
    titleClasses: 'text-emerald-900',
    textClasses: 'text-emerald-800',
    iconClasses: 'text-emerald-700',
  };
};

export const EnrollmentCertificatePrintModal: React.FC<EnrollmentCertificatePrintModalProps> = ({
  certificate,
  member,
  onClose,
}) => {
  const { state } = useClub();

  if (!certificate) return null;

  const settings = state.settings;
  const clubName = settings.clubName || "Clube de Embaixadores Pioneiros D'Alvorada";
  const address = settings.address || 'Rua do Grupo Desportivo da Banca, Maianga, Luanda, Angola';
  const phone = settings.phone || '931793101';
  const alternatePhone = settings.alternatePhone || '';
  const email = settings.email || 'ebxpioneirosdalvorada2019@hotmail.com';
  const headquarters = settings.city || settings.headquarters || 'Luanda, Angola';
  const year = settings.currentYear || getAngolaCurrentYear();

  const resolvedMember =
    member || state.members.find((m) => m.id === certificate.memberId) || null;
  const isInscricao = certificate.type === 'inscricao';

  const matchedEnrollmentRequest = isInscricao
    ? (state.enrollmentRequests || []).find(
        (r) =>
          (certificate.enrollmentProtocol && r.protocolNumber === certificate.enrollmentProtocol) ||
          (certificate.memberId && r.createdMemberId === certificate.memberId) ||
          (certificate.identityCardNumber &&
            normalizeIdentityCardNumber(r.identityCardNumber) ===
              normalizeIdentityCardNumber(certificate.identityCardNumber))
      ) || null
    : null;

  const currentStatusForSheet: EnrollmentStatus | undefined = isInscricao
    ? matchedEnrollmentRequest?.status || 'aprovado'
    : undefined;

  const statusConfig = resolveEnrollmentSheetStatusConfig({
    isInscricao,
    status: currentStatusForSheet,
    memberName: certificate.memberName,
    clubName,
    protocolNumber: matchedEnrollmentRequest?.protocolNumber || certificate.enrollmentProtocol,
    decisionReason: matchedEnrollmentRequest?.decisionReason,
  });

  const documentFormalTitle = isInscricao
    ? 'Comprovativo de Inscrição'
    : 'Comprovativo de Reconfirmação Bem-Sucedida';

  const unitDisplay = resolvedMember?.unitOrTeam || certificate.unitOrTeam || 'Sem Equipa';
  const birthDisplay = resolvedMember?.birthDate || certificate.birthDate;
  const validatorRoleLabel = certificate.validatedByRole
    ? VALIDATOR_ROLE_LABELS[certificate.validatedByRole] || certificate.validatedByRole
    : undefined;
  const validatorDisplay = certificate.validatedByName
    ? `${certificate.validatedByName}${validatorRoleLabel ? ` (${validatorRoleLabel})` : ''}`
    : 'Sistema Oficial do Clube';

  const isFemale = (resolvedMember?.gender || certificate.gender) === 'F';

  const declarationText = isInscricao
    ? (isFemale
        ? `Certificamos que a candidata ${certificate.memberName} possui registo de inscrição no ${clubName}, associado à matrícula ${certificate.memberManualNumber}.`
        : `Certificamos que o candidato ${certificate.memberName} possui registo de inscrição no ${clubName}, associado à matrícula ${certificate.memberManualNumber}.`)
    : (isFemale
        ? `Certificamos que a membro ${certificate.memberName} concluiu com êxito a sua reconfirmação de dados no ${clubName}${
            certificate.reconfirmationPeriodLabel
              ? ` (${certificate.reconfirmationPeriodLabel})`
              : ''
          }, mantendo o seu vínculo ativo com a matrícula ${certificate.memberManualNumber}.`
        : `Certificamos que o membro ${certificate.memberName} concluiu com êxito a sua reconfirmação de dados no ${clubName}${
            certificate.reconfirmationPeriodLabel
              ? ` (${certificate.reconfirmationPeriodLabel})`
              : ''
          }, mantendo o seu vínculo ativo com a matrícula ${certificate.memberManualNumber}.`);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = () => {
    downloadEnrollmentCompletionCertificatePdf({
      certificate,
      settings,
      member: resolvedMember,
      enrollmentStatus: currentStatusForSheet,
      decisionReason: matchedEnrollmentRequest?.decisionReason,
    });
  };

  const StatusIcon =
    statusConfig.tone === 'rejeitado'
      ? XCircle
      : statusConfig.tone === 'analise'
      ? FileSearch
      : statusConfig.tone === 'aceite'
      ? Clock
      : CheckCircle2;

  const modalContent = (
    <div className="print-modal-wrapper fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto print:p-0 print:bg-white print:static print:z-auto print:overflow-visible print:block">
      <div className="printable-document-modal relative w-full max-w-2xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden my-3 sm:my-4 print:border-none print:shadow-none print:m-0 print:rounded-none print:max-w-none print:w-full print:h-auto print:overflow-visible">
        {/* Barra Superior (oculta na impressão) */}
        <div className="px-4 py-2.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-mono font-bold text-slate-200">
              {certificate.certificateNumber}
            </span>
            <span className="text-xs text-slate-400">· {certificate.title}</span>
          </div>
          <div className="flex items-center gap-2">
            {(() => {
              const targetPhone =
                resolvedMember?.phone || matchedEnrollmentRequest?.phone || '';
              const lookupUrl =
                typeof window !== 'undefined'
                  ? `${window.location.origin}${window.location.pathname}`
                  : '';
              const waHref = buildEnrollmentCertificateWhatsAppHref({
                phone: targetPhone,
                clubName,
                memberName: certificate.memberName,
                certificateNumber: certificate.certificateNumber,
                certificateType: certificate.type,
                memberManualNumber: certificate.memberManualNumber,
                enrollmentProtocol:
                  matchedEnrollmentRequest?.protocolNumber || certificate.enrollmentProtocol,
                statusLabel: statusConfig.resumoValue,
                lookupUrl,
              });
              if (!waHref) return null;
              return (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded shadow-xs transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
              );
            })()}
            {!isInscricao && (
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 text-white rounded shadow-xs transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar PDF</span>
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded shadow-xs transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Folha A4 Oficial (Proporções Compactas para Página Única) */}
        <div className="p-4 sm:p-6 text-slate-900 bg-white space-y-2.5 text-[11px] print:p-2 print:space-y-2">
          {/* 1. Cabeçalho Oficial */}
          <OfficialDocumentHeader
            clubName={clubName}
            address={address}
            phone={phone}
            alternatePhone={alternatePhone}
            email={email}
            documentTitle={documentFormalTitle}
            compact={true}
          />

          {/* 2. Metadados Oficiais */}
          <OfficialDocumentMetadata
            documentType="certificado"
            documentNumber={certificate.certificateNumber}
            issuedAt={certificate.issuedAt}
            memberId={certificate.memberManualNumber}
            recipientName={certificate.memberName}
            recipientLabel="Titular"
            location={headquarters}
            issuedByName={certificate.validatedByName || 'Diretoria Executiva'}
            issuedByRoleLabel={validatorRoleLabel || 'Secretaria'}
            compact={true}
          />

          {/* 3. Banner Escuro de Destaque Oficial */}
          <OfficialDocumentBanner
            label="Estatuto do Processo:"
            value={statusConfig.bannerValue}
            isMono={false}
            compact={true}
          />

          {/* 4. Corpo Central Específico */}
          <div className="print-document-body space-y-2.5 text-[11px] text-slate-800 leading-snug">
            <p className="text-xs leading-snug text-slate-800 text-justify font-serif">
              {declarationText}
            </p>

            <div className="border border-slate-900 overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-800 text-white text-[10px] uppercase tracking-wider">
                    <th className="px-2 py-1 border-r border-slate-700 w-44">Dados de Confirmação</th>
                    <th className="px-2 py-1">Registo Oficial Validado</th>
                  </tr>
                </thead>
                <tbody className="text-[11px] divide-y divide-slate-300">
                  <tr>
                    <td className="px-2 py-1 border-r border-slate-300 font-semibold bg-slate-50">
                      Número do Comprovativo
                    </td>
                    <td className="px-2 py-1 font-mono font-bold text-slate-900">
                      {certificate.certificateNumber}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2 py-1 border-r border-slate-300 font-semibold bg-slate-50">
                      Tipo de Processo
                    </td>
                    <td className="px-2 py-1 font-semibold">{certificate.title}</td>
                  </tr>
                  <tr>
                    <td className="px-2 py-1 border-r border-slate-300 font-semibold bg-slate-50">
                      Nome Completo do Membro
                    </td>
                    <td className="px-2 py-1 font-bold text-slate-900">{certificate.memberName}</td>
                  </tr>
                  <tr>
                    <td className="px-2 py-1 border-r border-slate-300 font-semibold bg-slate-50">
                      Nº de Matrícula Oficial
                    </td>
                    <td className="px-2 py-1 font-mono font-bold text-blue-950">
                      {certificate.memberManualNumber}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2 py-1 border-r border-slate-300 font-semibold bg-slate-50">
                      Bilhete de Identidade (B.I.)
                    </td>
                    <td className="px-2 py-1 font-mono">{certificate.identityCardNumber}</td>
                  </tr>
                  {birthDisplay && (
                    <tr>
                      <td className="px-2 py-1 border-r border-slate-300 font-semibold bg-slate-50">
                        Data de Nascimento
                      </td>
                      <td className="px-2 py-1">{formatDateAO(birthDisplay)}</td>
                    </tr>
                  )}
                  <tr>
                    <td className="px-2 py-1 border-r border-slate-300 font-semibold bg-slate-50">
                      Categoria
                    </td>
                    <td className="px-2 py-1">
                      {CATEGORY_LABELS[certificate.category] || certificate.category}
                    </td>
                  </tr>
                  {certificate.enrollmentProtocol && (
                    <tr>
                      <td className="px-2 py-1 border-r border-slate-300 font-semibold bg-slate-50">
                        Protocolo de Inscrição
                      </td>
                      <td className="px-2 py-1 font-mono">{certificate.enrollmentProtocol}</td>
                    </tr>
                  )}
                  {(certificate.reconfirmationPeriodLabel || certificate.reconfirmationPeriodId) && (
                    <tr>
                      <td className="px-2 py-1 border-r border-slate-300 font-semibold bg-slate-50">
                        Período de Reconfirmação
                      </td>
                      <td className="px-2 py-1">
                        {certificate.reconfirmationPeriodLabel || certificate.reconfirmationPeriodId}
                      </td>
                    </tr>
                  )}
                  {certificate.feeReceiptNumbers && certificate.feeReceiptNumbers.length > 0 ? (
                    <tr>
                      <td className="px-2 py-1 border-r border-slate-300 font-semibold bg-slate-50">
                        Recibo(s) Financeiro(s)
                      </td>
                      <td className="px-2 py-1 font-semibold text-emerald-800">
                        {certificate.feeReceiptNumbers.join(', ')}
                        {certificate.feePaidAmountInCents
                          ? ` (${formatKz(certificate.feePaidAmountInCents)})`
                          : ''}
                      </td>
                    </tr>
                  ) : (
                    certificate.isFeeExemptByDirector && (
                      <tr>
                        <td className="px-2 py-1 border-r border-slate-300 font-semibold bg-slate-50">
                          Taxa Administrativa
                        </td>
                        <td className="px-2 py-1 font-semibold text-amber-800">
                          Dispensada / Atenuada por decisão do Diretor
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>

            {/* Bloco RESUMO Oficial */}
            <OfficialRemessaBox
              title="RESUMO"
              subTitle={isInscricao ? 'REGISTO DE ADMISSÃO' : 'CONTROLO DE RECONFIRMAÇÃO'}
              memberName={certificate.memberName}
              memberId={certificate.memberManualNumber}
              documentNumber={certificate.certificateNumber}
              issuedAt={certificate.issuedAt}
              highlightLabel="Estado Atual:"
              highlightValue={statusConfig.resumoValue}
              compact={true}
            />

            {/* Caixa de Estado Atual da Inscrição / Reconfirmação */}
            <div
              className={`print-break-inside-avoid p-2.5 rounded-lg border text-center space-y-0.5 ${statusConfig.boxClasses}`}
            >
              <div
                className={`inline-flex items-center justify-center gap-1.5 font-black text-[11px] uppercase tracking-wide ${statusConfig.titleClasses}`}
              >
                <StatusIcon className={`w-3.5 h-3.5 shrink-0 ${statusConfig.iconClasses}`} />
                <span>{statusConfig.boxTitle}</span>
              </div>
              <p className={`text-[10.5px] leading-snug max-w-xl mx-auto ${statusConfig.textClasses}`}>
                {statusConfig.boxMessage}
              </p>
            </div>
          </div>

          {/* 6. Rodapé Legal e Código de Validação */}
          <OfficialDocumentFooter
            clubName={clubName}
            documentNumber={certificate.certificateNumber}
            compact={true}
          />
        </div>

        {/* Barra Inferior (oculta na impressão) */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-center gap-3 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-300 rounded-lg transition-colors cursor-pointer"
          >
            Fechar
          </button>
          {!isInscricao && (
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar Comprovativo (PDF)</span>
            </button>
          )}
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-900 hover:bg-blue-800 text-white rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir Comprovativo</span>
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof window === 'undefined' || !window.document?.body) {
    return modalContent;
  }

  return createPortal(modalContent, window.document.body);
};
