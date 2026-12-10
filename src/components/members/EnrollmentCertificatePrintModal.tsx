import React from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, Printer, ShieldCheck, X } from 'lucide-react';
import { EnrollmentCompletionCertificate, Member, RoleType } from '../../types';
import { useClub } from '../../context/ClubContext';
import { formatDateAO, formatDateTimeAO, getAngolaCurrentYear } from '../../utils/date';
import { formatKz } from '../../utils/currency';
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
  const documentFormalTitle = isInscricao
    ? 'Comprovativo de Inscrição Bem-Sucedida'
    : 'Comprovativo de Reconfirmação Bem-Sucedida';

  const unitDisplay = resolvedMember?.unitOrTeam || certificate.unitOrTeam || 'Sem Equipa';
  const birthDisplay = resolvedMember?.birthDate || certificate.birthDate;
  const validatorRoleLabel = certificate.validatedByRole
    ? VALIDATOR_ROLE_LABELS[certificate.validatedByRole] || certificate.validatedByRole
    : undefined;
  const validatorDisplay = certificate.validatedByName
    ? `${certificate.validatedByName}${validatorRoleLabel ? ` (${validatorRoleLabel})` : ''}`
    : 'Sistema Oficial do Clube';

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = () => {
    downloadEnrollmentCompletionCertificatePdf({
      certificate,
      settings,
      member: resolvedMember,
    });
  };

  const modalContent = (
    <div className="print-modal-wrapper fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto print:p-0 print:bg-white print:static print:z-auto print:overflow-visible print:block">
      <div className="printable-document-modal relative w-full max-w-3xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden my-4 sm:my-6 print:border-none print:shadow-none print:m-0 print:rounded-none print:max-w-none print:w-full print:h-auto print:overflow-visible">
        {/* Barra Superior (oculta na impressão) */}
        <div className="px-5 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-mono font-bold text-slate-200">
              {certificate.certificateNumber}
            </span>
            <span className="text-xs text-slate-400">· {certificate.title}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 text-white rounded shadow-xs transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar PDF</span>
            </button>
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

        {/* Folha A4 Oficial */}
        <div className="p-6 sm:p-10 text-slate-900 bg-white space-y-5 text-xs print:p-4">
          {/* 1. Cabeçalho Oficial */}
          <OfficialDocumentHeader
            clubName={clubName}
            address={address}
            phone={phone}
            alternatePhone={alternatePhone}
            email={email}
            documentTitle={documentFormalTitle}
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
          />

          {/* 3. Banner Escuro de Destaque Oficial */}
          <OfficialDocumentBanner
            label="Estatuto do Processo:"
            value={
              isInscricao
                ? 'Admissão Oficial Concluída e Registada'
                : 'Reconfirmação Anual Ativa e Validada'
            }
            isMono={false}
          />

          {/* 4. Corpo Central Específico */}
          <div className="print-document-body space-y-4 text-xs text-slate-800 leading-relaxed">
            <p className="text-sm leading-relaxed text-slate-800 text-justify font-serif">
              {isInscricao
                ? `Certificamos para os devidos efeitos institucionais que o(a) candidato(a) ${certificate.memberName} concluiu com êxito todo o processo de inscrição no ${clubName}, encontrando-se oficialmente registado(a) com a matrícula ${certificate.memberManualNumber}.`
                : `Certificamos para os devidos efeitos institucionais que o(a) membro ${certificate.memberName} concluiu com êxito a sua reconfirmação de dados no ${clubName}${
                    certificate.reconfirmationPeriodLabel
                      ? ` (${certificate.reconfirmationPeriodLabel})`
                      : ''
                  }, mantendo o seu vínculo ativo com a matrícula ${certificate.memberManualNumber}.`}
            </p>

            <div className="border border-slate-900 overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-800 text-white text-[11px] uppercase tracking-wider">
                    <th className="p-2 border-r border-slate-700 w-56">Dados de Confirmação</th>
                    <th className="p-2">Registo Oficial Validado</th>
                  </tr>
                </thead>
                <tbody className="text-xs divide-y divide-slate-300">
                  <tr>
                    <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                      Número do Comprovativo
                    </td>
                    <td className="p-2 font-mono font-bold text-slate-900">
                      {certificate.certificateNumber}
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                      Tipo de Processo
                    </td>
                    <td className="p-2 font-semibold">{certificate.title}</td>
                  </tr>
                  <tr>
                    <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                      Nome Completo do Membro
                    </td>
                    <td className="p-2 font-bold text-slate-900">{certificate.memberName}</td>
                  </tr>
                  <tr>
                    <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                      Nº de Matrícula Oficial
                    </td>
                    <td className="p-2 font-mono font-bold text-blue-950">
                      {certificate.memberManualNumber}
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                      Bilhete de Identidade (B.I.)
                    </td>
                    <td className="p-2 font-mono">{certificate.identityCardNumber}</td>
                  </tr>
                  {birthDisplay && (
                    <tr>
                      <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                        Data de Nascimento
                      </td>
                      <td className="p-2">{formatDateAO(birthDisplay)}</td>
                    </tr>
                  )}
                  <tr>
                    <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                      Categoria / Equipa
                    </td>
                    <td className="p-2">
                      {CATEGORY_LABELS[certificate.category] || certificate.category} · {unitDisplay}
                    </td>
                  </tr>
                  {certificate.enrollmentProtocol && (
                    <tr>
                      <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                        Protocolo de Inscrição
                      </td>
                      <td className="p-2 font-mono">{certificate.enrollmentProtocol}</td>
                    </tr>
                  )}
                  {(certificate.reconfirmationPeriodLabel || certificate.reconfirmationPeriodId) && (
                    <tr>
                      <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                        Período de Reconfirmação
                      </td>
                      <td className="p-2">
                        {certificate.reconfirmationPeriodLabel || certificate.reconfirmationPeriodId}
                      </td>
                    </tr>
                  )}
                  {certificate.feeReceiptNumbers && certificate.feeReceiptNumbers.length > 0 ? (
                    <tr>
                      <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                        Recibo(s) Financeiro(s)
                      </td>
                      <td className="p-2 font-semibold text-emerald-800">
                        {certificate.feeReceiptNumbers.join(', ')}
                        {certificate.feePaidAmountInCents
                          ? ` (${formatKz(certificate.feePaidAmountInCents)})`
                          : ''}
                      </td>
                    </tr>
                  ) : (
                    certificate.isFeeExemptByDirector && (
                      <tr>
                        <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                          Taxa Administrativa
                        </td>
                        <td className="p-2 font-semibold text-amber-800">
                          Dispensada / Atenuada por decisão do Diretor
                        </td>
                      </tr>
                    )
                  )}
                  <tr>
                    <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                      Data e Hora da Conclusão
                    </td>
                    <td className="p-2">{formatDateTimeAO(certificate.issuedAt)}</td>
                  </tr>
                  <tr>
                    <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                      Validado por
                    </td>
                    <td className="p-2 font-semibold">{validatorDisplay}</td>
                  </tr>
                  {certificate.notes && (
                    <tr>
                      <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                        Observações Oficiais
                      </td>
                      <td className="p-2">{certificate.notes}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Bloco REMESSA Oficial / Confirmação de Sucesso */}
            <OfficialRemessaBox
              title="REMESSA"
              subTitle={isInscricao ? 'REGISTO DE ADMISSÃO' : 'CONTROLO DE RECONFIRMAÇÃO'}
              memberName={certificate.memberName}
              memberId={certificate.memberManualNumber}
              documentNumber={certificate.certificateNumber}
              issuedAt={certificate.issuedAt}
              highlightLabel="Estado de Conclusão:"
              highlightValue={isInscricao ? 'Inscrição Concluída com Sucesso' : 'Reconfirmação Concluída com Sucesso'}
            />

            {/* Caixa de Confirmação de Sucesso (sem espaços de assinatura) */}
            <div className="print-break-inside-avoid p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-center space-y-1">
              <div className="inline-flex items-center justify-center gap-1.5 font-black text-xs text-emerald-900 uppercase tracking-wide">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  {isInscricao ? 'Inscrição Concluída com Sucesso' : 'Reconfirmação Concluída com Sucesso'}
                </span>
              </div>
              <p className="text-[11px] text-emerald-800 leading-relaxed max-w-xl mx-auto">
                {isInscricao
                  ? `Parabéns! A inscrição de ${certificate.memberName} foi concluída e validada com sucesso no sistema oficial do ${clubName}. Este documento digital comprova a admissão ativa sem necessidade de assinatura física.`
                  : `A reconfirmação de ${certificate.memberName} foi concluída e validada com sucesso no sistema oficial do ${clubName}. Este documento digital comprova a continuidade do vínculo ativo sem necessidade de assinatura física.`}
              </p>
            </div>
          </div>

          {/* 6. Rodapé Legal e Código de Validação */}
          <OfficialDocumentFooter
            clubName={clubName}
            documentNumber={certificate.certificateNumber}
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
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar Comprovativo (PDF)</span>
          </button>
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
