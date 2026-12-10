import React from 'react';
import { createPortal } from 'react-dom';
import { Download, Printer, ShieldCheck, X } from 'lucide-react';
import {
  Member,
  MemberEnrollmentRequest,
  PaymentProofReport,
  PaymentReceipt,
} from '../../types';
import { useClub } from '../../context/ClubContext';
import { formatDateAO, formatDateTimeAO, getAngolaCurrentYear } from '../../utils/date';
import { formatKz } from '../../utils/currency';
import {
  getEnrollmentPhaseInfo,
  resolveMemberCommitmentDetails,
  resolveMemberDocumentationStatus,
} from '../../services/enrollmentService';
import { downloadProtocolSheetPdf } from '../../utils/officialPdfDownload';

interface ProtocolSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  request?: MemberEnrollmentRequest;
  registeredMember?: Member;
  linkedProof?: PaymentProofReport;
  receipts?: PaymentReceipt[];
}

const CATEGORY_LABELS: Record<Member['category'], string> = {
  embaixador: 'Embaixador',
  lider: 'Líder',
  aspirante: 'Aspirante',
};

export const ProtocolSheetModal: React.FC<ProtocolSheetModalProps> = ({
  isOpen,
  onClose,
  request,
  registeredMember,
  linkedProof,
  receipts = [],
}) => {
  const { state } = useClub();

  if (!isOpen || (!request && !registeredMember)) return null;

  const settings = state.settings;
  const clubName = settings.clubName || "Clube de Embaixadores Pioneiros D'Alvorada";
  const address = settings.address || 'Rua do Grupo Desportivo da Banca, Maianga, Luanda, Angola';
  const phone = settings.phone || '931793101';
  const alternatePhone = settings.alternatePhone || '';
  const email = settings.email || 'ebxpioneirosdalvorada2019@hotmail.com';
  const currentYear = settings.currentYear || getAngolaCurrentYear();

  const isEnrollmentMode = Boolean(request && !registeredMember);
  const protocolCode =
    request?.protocolNumber ||
    registeredMember?.enrollmentProtocol ||
    registeredMember?.manualNumber ||
    registeredMember?.id ||
    'N/A';
  const manualNumber = registeredMember?.manualNumber || request?.manualNumber || 'A atribuir';
  const fullName = registeredMember?.fullName || request?.fullName || '';
  const birthDate = registeredMember?.birthDate || request?.birthDate || '';
  const gender = registeredMember?.gender || request?.gender || 'M';
  const biNumber = registeredMember?.identityCardNumber || request?.identityCardNumber || '';
  const biExpiry = registeredMember?.identityCardExpiryDate || request?.identityCardExpiryDate || '';
  const memberPhone = registeredMember?.phone || request?.phone || '';
  const memberEmail = registeredMember?.email || request?.email || 'Não informado';
  const memberAddress = registeredMember?.address || request?.address || '';
  const category = registeredMember?.category || request?.category || 'aspirante';
  const unitOrTeam = registeredMember?.unitOrTeam || request?.unitOrTeam || 'Sem Equipa';
  const guardianName = registeredMember?.guardianName || request?.guardianName || 'Não indicado';
  const guardianPhone = registeredMember?.guardianPhone || request?.guardianPhone || '';
  const emergencyName =
    registeredMember?.emergencyContact?.name || request?.emergencyContact?.name || 'Não indicado';
  const emergencyPhone =
    registeredMember?.emergencyContact?.phone || request?.emergencyContact?.phone || '';
  const allergies =
    registeredMember?.allergiesOrMedicalNotes || request?.allergiesOrMedicalNotes || 'Nenhuma';
  const bloodType = registeredMember?.bloodType || request?.bloodType || 'Não informado';

  const acceptedCommitment = Boolean(
    registeredMember?.acceptedCommitment ?? request?.acceptedCommitment
  );
  const commitmentDetails = resolveMemberCommitmentDetails(
    birthDate,
    registeredMember?.commitmentType || request?.commitmentType
  );

  const phaseInfo = request ? getEnrollmentPhaseInfo(request.status) : null;
  const memberDocStatus = registeredMember
    ? resolveMemberDocumentationStatus(registeredMember)
    : null;

  const statusText = registeredMember
    ? `${
        registeredMember.status === 'ativo'
          ? 'Ativo'
          : registeredMember.status === 'inativo'
          ? 'Inativo'
          : registeredMember.status === 'arquivado'
          ? 'Arquivado'
          : 'Transferido'
      } · ${memberDocStatus === 'falta_documento' ? 'Falta de Documento' : 'Regularizado'}`
    : phaseInfo?.label || 'Em Análise';

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = () => {
    downloadProtocolSheetPdf({
      settings,
      request,
      registeredMember,
      linkedProof,
      receipts,
    });
  };

  const modalContent = (
    <div className="print-modal-wrapper fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto print:p-0 print:bg-white print:static print:z-auto print:overflow-visible print:block">
      <div className="printable-document-modal relative w-full max-w-3xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden my-4 sm:my-6 print:border-none print:shadow-none print:m-0 print:rounded-none print:max-w-none print:w-full print:h-auto print:overflow-visible">
        {/* Barra Superior (oculta na impressão) */}
        <div className="px-5 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-mono font-bold text-slate-200">{protocolCode}</span>
            <span className="text-xs text-slate-400">· Ficha-Protocolo Oficial</span>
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
        <div className="p-6 sm:p-8 text-slate-900 bg-white space-y-5 text-xs print:p-4">
          {/* Cabeçalho Institucional */}
          <div className="border-b-2 border-blue-900 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-black text-blue-950 uppercase tracking-wide">
                {clubName}
              </h2>
              <p className="text-[11px] text-slate-600">{address}</p>
              <p className="text-[11px] text-slate-500">
                Tel: {phone}
                {alternatePhone ? ` / ${alternatePhone}` : ''} · {email}
              </p>
            </div>
            <div className="sm:text-right">
              <div className="inline-block px-3 py-1 rounded bg-blue-950 text-white font-bold text-[11px] uppercase tracking-wider">
                {isEnrollmentMode
                  ? 'Ficha-Protocolo de Inscrição'
                  : 'Ficha-Protocolo & Reconfirmação'}
              </div>
              <div className="font-mono font-black text-sm text-blue-900 mt-1">
                {protocolCode}
              </div>
            </div>
          </div>

          {/* Barra Resumo do Titular */}
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-300 grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                Nome Completo
              </span>
              <strong className="text-slate-900 text-xs">{fullName}</strong>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                Matrícula / Categoria
              </span>
              <strong className="text-slate-900 text-xs font-mono">
                {manualNumber} · {CATEGORY_LABELS[category]}
              </strong>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                Estado Atual
              </span>
              <strong className="text-blue-900 text-xs">{statusText}</strong>
            </div>
          </div>

          {/* Tabela Cadastral Oficial */}
          <div className="border border-slate-900 overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-800 text-white text-[10px] uppercase tracking-wider">
                  <th className="p-2 border-r border-slate-700 w-48">Secção / Campo</th>
                  <th className="p-2">Informação Registada</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300 text-[11px]">
                <tr>
                  <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                    Nascimento &amp; Sexo
                  </td>
                  <td className="p-2">
                    {birthDate ? formatDateAO(birthDate) : '—'} ·{' '}
                    {gender === 'F' ? 'Feminino' : 'Masculino'}
                  </td>
                </tr>
                <tr>
                  <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                    Bilhete de Identidade (B.I.)
                  </td>
                  <td className="p-2 font-mono">
                    {biNumber || '—'}
                    {biExpiry ? ` · Validade: ${formatDateAO(biExpiry)}` : ''}
                  </td>
                </tr>
                <tr>
                  <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                    Contactos &amp; Morada
                  </td>
                  <td className="p-2">
                    Tel: {memberPhone || '—'} · E-mail: {memberEmail} · {memberAddress || '—'}
                  </td>
                </tr>
                <tr>
                  <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                    Equipa
                  </td>
                  <td className="p-2">{unitOrTeam}</td>
                </tr>
                <tr>
                  <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                    Encarregado de Educação
                  </td>
                  <td className="p-2">
                    {guardianName}
                    {guardianPhone ? ` (${guardianPhone})` : ''}
                  </td>
                </tr>
                <tr>
                  <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                    Contacto de Emergência
                  </td>
                  <td className="p-2">
                    {emergencyName}
                    {emergencyPhone ? ` (${emergencyPhone})` : ''}
                  </td>
                </tr>
                <tr>
                  <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                    Saúde &amp; Alergias
                  </td>
                  <td className="p-2">
                    Grupo Sanguíneo: {bloodType} · Alergias / Cuidados: {allergies}
                  </td>
                </tr>
                {request?.submittedAt && (
                  <tr>
                    <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                      Data de Submissão
                    </td>
                    <td className="p-2">{formatDateTimeAO(request.submittedAt)}</td>
                  </tr>
                )}
                {registeredMember?.lastReconfirmedAt && (
                  <tr>
                    <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                      Última Reconfirmação
                    </td>
                    <td className="p-2">{formatDateTimeAO(registeredMember.lastReconfirmedAt)}</td>
                  </tr>
                )}
                {(linkedProof || receipts.length > 0) && (
                  <tr>
                    <td className="p-2 border-r border-slate-300 font-semibold bg-slate-50">
                      Situação Financeira / Recibo(s)
                    </td>
                    <td className="p-2 space-y-1">
                      {linkedProof && (
                        <div>
                          <strong>{linkedProof.feeTitle}:</strong> {formatKz(linkedProof.amountInCents)}{' '}
                          ({linkedProof.status === 'confirmado'
                            ? 'Confirmado pela Tesouraria'
                            : linkedProof.status === 'rejeitado'
                            ? 'Rejeitado pela Tesouraria'
                            : 'Em conferência na Tesouraria'})
                        </div>
                      )}
                      {receipts.length > 0 && (
                        <div className="font-semibold text-emerald-800">
                          Recibo(s) Emitido(s):{' '}
                          {receipts
                            .map((r) => `${r.receiptNumber} (${r.feeTitle} · ${formatKz(r.amountPaidInCents)})`)
                            .join(' | ')}
                        </div>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Compromisso Pessoal */}
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-300 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-blue-950 text-[11px] uppercase">
                {commitmentDetails.heading}
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                  acceptedCommitment
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {acceptedCommitment ? 'Aceite Digitalmente' : 'Compromisso Registado'}
              </span>
            </div>
            <p className="text-[11px] text-slate-700 leading-relaxed italic font-serif">
              "{commitmentDetails.text}"
            </p>
          </div>

          {/* Confirmação de Sucesso (sem espaços de assinatura) */}
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-center space-y-1">
            <div className="font-black text-xs text-emerald-900">
              {registeredMember
                ? isEnrollmentMode
                  ? 'Inscrição Concluída com Sucesso'
                  : 'Reconfirmação Concluída com Sucesso'
                : 'Solicitação de Inscrição Registada com Sucesso'}
            </div>
            <p className="text-[11px] text-emerald-800 leading-relaxed">
              {registeredMember
                ? isEnrollmentMode
                  ? `A inscrição de ${fullName} foi validada e concluída com êxito no sistema oficial do ${clubName}, dispensando assinaturas físicas.`
                  : `A reconfirmação de ${fullName} foi validada e concluída com êxito no sistema oficial do ${clubName}, dispensando assinaturas físicas.`
                : `A solicitação de inscrição de ${fullName} (Protocolo ${protocolCode}) foi registada com sucesso no sistema oficial do ${clubName}, dispensando assinaturas físicas.`}
            </p>
          </div>

          <div className="pt-2 border-t border-slate-200 text-center text-[10px] text-slate-500">
            Documento emitido via Consulta Oficial de Estado · Protocolo {protocolCode}
          </div>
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
            <span>Baixar Ficha em PDF</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-900 hover:bg-blue-800 text-white rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir Ficha</span>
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
