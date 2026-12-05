import React, { useState } from 'react';
import { Member } from '../../types';
import {
  buildQuickUnchangedReconfirmationInput,
  evaluateQuickReconfirmationEligibility,
  isAutoArchivedForNonReconfirmation,
  MemberReconfirmationInput,
  MemberRegistrationFormData,
} from '../../services/enrollmentService';
import { useClub } from '../../context/ClubContext';
import { MemberRegistrationForm } from './MemberRegistrationForm';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Edit3,
  FileCheck,
  HeartPulse,
  Loader2,
  MapPin,
  Phone,
  ShieldCheck,
  User,
  Zap,
} from 'lucide-react';
import { evaluateIdentityCardValidity, formatDateAO, formatDateTimeAO } from '../../utils/date';

interface MemberReconfirmationFormProps {
  member: Member;
  currentPeriodId?: string;
  onSubmit: (
    data: MemberReconfirmationInput
  ) => Promise<{ success: boolean; error?: string }> | { success: boolean; error?: string };
  onCancel: () => void;
}

const CATEGORY_LABELS: Record<Member['category'], string> = {
  embaixador: 'Embaixador',
  lider: 'Líder',
  aspirante: 'Aspirante',
};

export const MemberReconfirmationForm: React.FC<MemberReconfirmationFormProps> = ({
  member,
  currentPeriodId,
  onSubmit,
  onCancel,
}) => {
  const { state } = useClub();
  const [viewMode, setViewMode] = useState<'summary' | 'edit'>('summary');
  const [isQuickSubmitting, setIsQuickSubmitting] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);

  const alreadyReconfirmedThisPeriod = Boolean(
    currentPeriodId && member.lastReconfirmedPeriodId === currentPeriodId
  );
  const biValidity = evaluateIdentityCardValidity(member.identityCardExpiryDate);
  const eligibility = evaluateQuickReconfirmationEligibility(member);

  const pendingReviewRequest = (state.reconfirmationRequests || []).find(
    (r) => r.memberId === member.id && r.status === 'pendente'
  );

  const initialData: Partial<MemberRegistrationFormData> = {
    manualNumber: member.manualNumber,
    fullName: member.fullName,
    birthDate: member.birthDate,
    gender: member.gender,
    identityCardNumber: member.identityCardNumber,
    identityCardExpiryDate: member.identityCardExpiryDate || '',
    phone: member.phone,
    email: member.email,
    address: member.address,
    category: member.category,
    unitOrTeam: member.unitOrTeam,
    guardianName: member.guardianName,
    guardianPhone: member.guardianPhone,
    emergencyName: member.emergencyContact?.name,
    emergencyRelationship: member.emergencyContact?.relationship,
    emergencyPhone: member.emergencyContact?.phone,
    bloodType: member.bloodType,
    allergiesOrMedicalNotes: member.allergiesOrMedicalNotes,
    investitureDate: member.investitureDate,
    professionalCourse: member.professionalCourse,
    joinedDate: member.joinedDate,
    biDocumentFileName: member.biDocumentFileName,
    biDocumentBase64: member.biDocumentBase64,
    photoDocumentFileName: member.photoDocumentFileName,
    photoDocumentBase64: member.photoDocumentBase64,
    documentDeliveryMethod: 'anexar_digital',
  };

  const handleQuickConfirm = async () => {
    if (!eligibility.canQuickReconfirm || isQuickSubmitting) return;
    setQuickError(null);
    setIsQuickSubmitting(true);
    try {
      const payload = buildQuickUnchangedReconfirmationInput(member);
      const res = await onSubmit(payload);
      if (!res.success) {
        setQuickError(
          res.error || 'Não foi possível concluir a reconfirmação rápida. Tente atualizar pelo formulário.'
        );
      }
    } catch (err: any) {
      setQuickError(err?.message || 'Erro inesperado ao submeter a reconfirmação em 1 clique.');
    } finally {
      setIsQuickSubmitting(false);
    }
  };

  const handleFormSubmit = async (data: MemberRegistrationFormData) => {
    const reconfInput: MemberReconfirmationInput = {
      fullName: data.fullName,
      birthDate: data.birthDate,
      gender: data.gender,
      identityCardNumber: data.identityCardNumber,
      identityCardExpiryDate: data.identityCardExpiryDate,
      phone: data.phone,
      email: data.email,
      address: data.address,
      guardianName: data.guardianName,
      guardianPhone: data.guardianPhone,
      emergencyName: data.emergencyName,
      emergencyRelationship: data.emergencyRelationship,
      emergencyPhone: data.emergencyPhone,
      bloodType: data.bloodType,
      allergiesOrMedicalNotes: data.allergiesOrMedicalNotes,
      investitureDate: data.investitureDate,
      professionalCourse: data.professionalCourse,
      biDocumentFileName: data.biDocumentFileName,
      biDocumentBase64: data.biDocumentBase64,
      photoDocumentFileName: data.photoDocumentFileName,
      photoDocumentBase64: data.photoDocumentBase64,
      newAttachedDocuments: [],
    };
    return await onSubmit(reconfInput);
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho informativo oficial */}
      <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-900 dark:text-blue-300 block">
              Reconfirmação de Membro Registado
            </span>
            <h4 className="text-sm font-black text-slate-900 dark:text-white">{member.fullName}</h4>
            <p className="text-[11px] text-slate-700 dark:text-slate-300 mt-0.5">
              Matrícula: <strong className="font-mono">{member.manualNumber}</strong> · Categoria:{' '}
              <strong>{CATEGORY_LABELS[member.category]}</strong> · Equipa:{' '}
              <strong>{member.unitOrTeam?.trim() || 'Sem Equipa'}</strong>
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                member.status === 'ativo'
                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700'
                  : member.status === 'arquivado'
                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 border-rose-300 dark:border-rose-700'
                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700'
              }`}
            >
              Estado atual:{' '}
              {member.status === 'ativo'
                ? 'Ativo'
                : isAutoArchivedForNonReconfirmation(member)
                ? 'Não Ativo (Arquivado sem Reconfirmação)'
                : member.status === 'arquivado'
                ? 'Não Ativo (Arquivado)'
                : 'Não Ativo (Inativo)'}
            </span>
            {alreadyReconfirmedThisPeriod && member.lastReconfirmedAt && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-3 h-3" />
                <span>Reconfirmado em {formatDateTimeAO(member.lastReconfirmedAt)}</span>
              </span>
            )}
          </div>
        </div>
        <p className="text-[11px] text-blue-950/90 dark:text-blue-200/90 leading-relaxed">
          {isAutoArchivedForNonReconfirmation(member)
            ? 'A sua ficha encontra-se arquivada automaticamente por falta de reconfirmação no período anterior. Confirme os seus dados em 1 clique (se nada mudou) ou atualize o formulário para voltar imediatamente ao estado Ativo.'
            : viewMode === 'summary'
            ? 'Confira o resumo dos seus dados abaixo. Se tudo estiver correto, conclua a reconfirmação em apenas 1 clique sem precisar preencher o formulário.'
            : 'Utilize o formulário oficial abaixo para atualizar apenas os dados ou documentos que mudaram.'}
        </p>
      </div>

      {pendingReviewRequest && (
        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200 text-xs flex items-start gap-2">
          <Clock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Pedido de Alteração em Análise ({pendingReviewRequest.id}):</span>{' '}
            Já submeteu {pendingReviewRequest.changedFields.length} alteração(ões) para validação da Secretaria em{' '}
            <strong>{formatDateTimeAO(pendingReviewRequest.submittedAt)}</strong>. Se confirmar sem alterações agora, mantém a sua permanência ativa com os dados atuais; ou pode editar novamente para atualizar o pedido pendente.
          </div>
        </div>
      )}

      {biValidity.isExpired && (
        <div className="p-3 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">B.I. Expirado:</span> O seu Bilhete de Identidade expirou em{' '}
            <strong>{formatDateAO(member.identityCardExpiryDate)}</strong>. Atualize a data de validade e anexe o documento renovado se já tiver tratado.
          </div>
        </div>
      )}

      {!biValidity.isExpired && biValidity.isExpiringSoon && (
        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Aviso Preventivo do B.I.:</span> O seu B.I. vence em{' '}
            <strong>{formatDateAO(member.identityCardExpiryDate)}</strong> ({biValidity.label}). Pode concluir a reconfirmação em 1 clique agora, mas lembre-se de atualizar a ficha assim que renovar o documento.
          </div>
        </div>
      )}

      {viewMode === 'summary' ? (
        <div className="space-y-4">
          {/* Bloco do Cartão-Resumo Visual */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-4 text-xs shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <h5 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wide">
                    Reconfirmação em 1 Clique · Conferência de Dados
                  </h5>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Verifique os dados registados atualmente na sua ficha oficial
                  </p>
                </div>
              </div>
              {alreadyReconfirmedThisPeriod && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Já Reconfirmado</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Identificação & B.I. */}
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-900 dark:text-blue-300 uppercase tracking-wider">
                  <User className="w-3.5 h-3.5" />
                  <span>Identificação &amp; B.I.</span>
                </div>
                <div className="space-y-1 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Nome Completo:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">{member.fullName || '—'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Nascimento / Sexo:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">
                      {member.birthDate ? formatDateAO(member.birthDate) : '—'} ·{' '}
                      {member.gender === 'F' ? 'Feminino' : 'Masculino'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Nº do B.I.:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white text-right">
                      {member.identityCardNumber || '—'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Validade do B.I.:</span>
                    <span
                      className={`font-semibold text-right ${
                        biValidity.isExpired
                          ? 'text-rose-700 dark:text-rose-400 font-bold'
                          : biValidity.isExpiringSoon
                          ? 'text-amber-700 dark:text-amber-400 font-bold'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {member.identityCardExpiryDate ? formatDateAO(member.identityCardExpiryDate) : 'Não preenchida'}
                      {biValidity.isExpired
                        ? ' (Expirado)'
                        : biValidity.isExpiringSoon
                        ? ` (${biValidity.label})`
                        : member.identityCardExpiryDate
                        ? ' (Válido)'
                        : ''}
                    </span>
                  </div>
                </div>
              </div>

              {/* Contactos & Morada */}
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-900 dark:text-blue-300 uppercase tracking-wider">
                  <Phone className="w-3.5 h-3.5" />
                  <span>Contactos &amp; Morada</span>
                </div>
                <div className="space-y-1 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Telefone Principal:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">{member.phone || '—'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">E-mail:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right break-all">{member.email || '—'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1 shrink-0">
                      <MapPin className="w-3 h-3" />
                      <span>Município / Bairro:</span>
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">{member.address || '—'}</span>
                  </div>
                </div>
              </div>

              {/* Encarregado & Emergência */}
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-900 dark:text-blue-300 uppercase tracking-wider">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Encarregado &amp; Emergência</span>
                </div>
                <div className="space-y-1 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Encarregado:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">
                      {member.guardianName?.trim() || 'Não indicado'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Tel. Encarregado:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">
                      {member.guardianPhone?.trim() || '—'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Contacto Emergência:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">
                      {member.emergencyContact?.name
                        ? `${member.emergencyContact.name}${member.emergencyContact.phone ? ` (${member.emergencyContact.phone})` : ''}`
                        : 'Não indicado'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Saúde, Carreira & Documentos */}
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-900 dark:text-blue-300 uppercase tracking-wider">
                  <HeartPulse className="w-3.5 h-3.5" />
                  <span>Saúde, Carreira &amp; Documentos</span>
                </div>
                <div className="space-y-1 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Alergias / Cuidados:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">
                      {member.allergiesOrMedicalNotes?.trim() || '—'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Grupo Sanguíneo:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">
                      {member.bloodType?.trim() || 'Não informado'}
                    </span>
                  </div>
                  {(member.category === 'embaixador' || member.category === 'lider') && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Data de Investidura:</span>
                      <span className="font-semibold text-slate-900 dark:text-white text-right">
                        {member.investitureDate ? formatDateAO(member.investitureDate) : 'Não preenchida'}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2 pt-0.5 border-t border-slate-200/70 dark:border-slate-700/70">
                    <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <FileCheck className="w-3 h-3" />
                      <span>Documentos Digitais:</span>
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">
                      {member.biDocumentBase64 || member.photoDocumentBase64
                        ? `${member.biDocumentBase64 ? 'B.I. anexado' : 'Sem B.I. digital'} · ${
                            member.photoDocumentBase64 ? 'Foto anexada' : 'Sem foto digital'
                          }`
                        : 'Entregues / Registados na Secretaria'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {!eligibility.canQuickReconfirm && eligibility.reason && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200 text-[11px] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Reconfirmação em 1 Clique indisponível neste momento: </span>
                  {eligibility.reason}
                </div>
              </div>
            )}

            {quickError && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200 text-[11px] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
                <span>{quickError}</span>
              </div>
            )}

            {/* Botões de Decisão em 1 Clique */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={onCancel}
                disabled={isQuickSubmitting}
                className="px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setQuickError(null);
                    setViewMode('edit');
                  }}
                  disabled={isQuickSubmitting}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                    !eligibility.canQuickReconfirm
                      ? 'bg-blue-900 hover:bg-blue-800 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-800 text-blue-900 dark:text-blue-200 border border-blue-300 dark:border-blue-700 hover:bg-blue-50 dark:hover:bg-slate-700'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Preciso atualizar algum dado</span>
                </button>

                <button
                  type="button"
                  onClick={handleQuickConfirm}
                  disabled={!eligibility.canQuickReconfirm || isQuickSubmitting}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isQuickSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>A reconfirmar...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Sim, os meus dados continuam iguais</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setViewMode('summary')}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 dark:text-blue-300 hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar ao Resumo Rápido (1 Clique)</span>
            </button>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Alterações submetidas seguem para validação da Secretaria
            </span>
          </div>

          <MemberRegistrationForm
            mode="self_enrollment"
            units={state.settings.units || []}
            initialData={initialData}
            initialCategory={member.category}
            onSubmit={handleFormSubmit}
            onCancel={onCancel}
            submitLabel="Submeter Reconfirmação Atualizada"
          />
        </div>
      )}
    </div>
  );
};
