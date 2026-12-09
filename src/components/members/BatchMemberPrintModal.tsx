import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  Award,
  BadgeCheck,
  CreditCard,
  FileText,
  Heart,
  Phone,
  Printer,
  QrCode,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { Member } from '../../types';
import { useClub } from '../../context/ClubContext';
import {
  evaluateIdentityCardValidity,
  formatDateAO,
  formatDateTimeAO,
  getAngolaCurrentYear,
  getTodayISODate,
} from '../../utils/date';
import { getMemberTeamLabel, isDirectionMember } from '../../services/accountSyncService';
import {
  resolveMemberCommitmentDetails,
  resolveMemberDocumentationStatus,
} from '../../services/enrollmentService';

interface BatchMemberPrintModalProps {
  members: Member[];
  onClose: () => void;
  defaultMode?: 'cards' | 'sheets';
}

function getGuardianDisplay(member: Member): string {
  const rawGuardian = member.guardianName?.trim();
  const rawEmergency = member.emergencyContact?.name?.trim();
  const cleanEmergencyName = rawEmergency ? rawEmergency.replace(/\s*\([^)]*\)/g, '').trim() : '';
  return rawGuardian || cleanEmergencyName || rawEmergency || 'Não registado';
}

export const BatchMemberPrintModal: React.FC<BatchMemberPrintModalProps> = ({
  members,
  onClose,
  defaultMode = 'cards',
}) => {
  const { state } = useClub();
  const settings = state.settings;
  const clubName = settings.clubName || "Clube de Embaixadores Pioneiros D'Alvorada";
  const headquarters = settings.city || settings.headquarters || 'Luanda, Angola';
  const clubAddress = settings.address || 'Luanda, Angola';
  const clubPhone = settings.phone || '';
  const clubEmail = settings.email || '';
  const currentYear = settings.currentYear || getAngolaCurrentYear();

  const [mode, setMode] = useState<'cards' | 'sheets'>(defaultMode);
  const [includeBackSide, setIncludeBackSide] = useState(true);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  // Mantém a versão mais recente de cada membro a partir do estado global
  const liveMembers = useMemo(() => {
    const memberMap = new Map(state.members.map((m) => [m.id, m]));
    return (members || []).map((m) => memberMap.get(m.id) || m);
  }, [members, state.members]);

  useEffect(() => {
    let cancelled = false;
    if (liveMembers.length === 0) {
      setQrMap({});
      return;
    }

    const generateAll = async () => {
      const entries = await Promise.all(
        liveMembers.map(async (m) => {
          const showsInvestiture = m.category === 'embaixador' || m.category === 'lider';
          const payload = JSON.stringify({
            id: m.id,
            manualNumber: m.manualNumber,
            fullName: m.fullName,
            category: m.category,
            unitOrTeam: getMemberTeamLabel(m, state.users),
            guardian: getGuardianDisplay(m),
            guardianPhone: m.guardianPhone || m.emergencyContact?.phone || 'N/A',
            investitureDate: m.investitureDate || (showsInvestiture ? 'Sim' : 'N/A'),
            bi: m.identityCardNumber,
            status: m.status,
            validYear: currentYear,
            org: "EBX Pioneiros D'Alvorada",
          });
          try {
            const dataUrl = await QRCode.toDataURL(payload, {
              width: 340,
              margin: 1,
              color: {
                dark: '#1e3a8a',
                light: '#ffffff',
              },
            });
            return [m.id, dataUrl] as const;
          } catch {
            return [m.id, ''] as const;
          }
        })
      );

      if (!cancelled) {
        const next: Record<string, string> = {};
        for (const [id, url] of entries) {
          if (url) next[id] = url;
        }
        setQrMap(next);
      }
    };

    void generateAll();
    return () => {
      cancelled = true;
    };
  }, [liveMembers, state.users, currentYear]);

  // Agrupamento estrito de 2 cartões completos (frente e verso) por folha impressa
  const cardPages = useMemo(() => {
    const pages: Member[][] = [];
    for (let i = 0; i < liveMembers.length; i += 2) {
      pages.push(liveMembers.slice(i, i + 2));
    }
    return pages;
  }, [liveMembers]);

  if (liveMembers.length === 0) return null;

  const handlePrint = () => {
    window.print();
  };

  const todayFormatted = formatDateAO(getTodayISODate());

  const modalContent = (
    <div className="print-modal-wrapper fixed inset-0 z-50 flex items-start justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto print:p-0 print:bg-white print:z-auto print:overflow-visible print:block">
      <style>{`
        @media print {
          @page {
            size: ${mode === 'cards' ? 'A4 landscape' : 'A4 portrait'};
            margin: ${mode === 'cards' ? '5mm' : '10mm'};
          }
        }
      `}</style>
      <div className="printable-document-modal relative w-full max-w-5xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-4 print:border-none print:shadow-none print:m-0 print:rounded-none print:max-w-none print:w-full print:bg-white">
        {/* Barra de Ações Superior (Oculta na Impressão) */}
        <div className="sticky top-0 z-20 px-4 sm:px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-100 truncate">
                Impressão em Lote · Cartões e Fichas
              </h3>
              <p className="text-[11px] text-slate-400 tabular-nums">
                {liveMembers.length} {liveMembers.length === 1 ? 'membro selecionado' : 'membros selecionados'}
                {mode === 'cards' && ` · ${cardPages.length} ${cardPages.length === 1 ? 'folha' : 'folhas'} (máx. 2 cartões por folha)`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Seletor de Modo */}
            <div className="inline-flex rounded-lg bg-slate-800 p-0.5 border border-slate-700">
              <button
                type="button"
                onClick={() => setMode('cards')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'cards'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Cartões Digitais</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('sheets')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'sheets'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Fichas de Membros</span>
              </button>
            </div>

            {mode === 'cards' && (
              <button
                type="button"
                onClick={() => setIncludeBackSide((prev) => !prev)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors whitespace-nowrap cursor-pointer"
              >
                {includeBackSide ? 'Frente e Verso' : 'Apenas Frente'}
              </button>
            )}

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-lg shadow-xs transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir / Gerar PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Conteúdo Imprimível */}
        <div className="p-4 sm:p-6 bg-slate-100 dark:bg-slate-950 print:bg-white print:p-0 space-y-6 print:space-y-0">
          {mode === 'cards' ? (
            <div className="space-y-6 print:space-y-0">
              {cardPages.map((pageMembers, pageIndex) => (
                <div
                  key={`card-sheet-${pageIndex}`}
                  className="[&:not(:last-child)]:print:break-after-page space-y-4 print:space-y-0 print:h-[195mm] print:w-full print:flex print:flex-col"
                >
                  {/* Indicador de folha no ecrã */}
                  <div className="flex items-center justify-between px-1 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider print:hidden">
                    <span>
                      Folha {pageIndex + 1} de {cardPages.length}
                    </span>
                    <span>
                      {pageMembers.length} {pageMembers.length === 1 ? 'cartão completo' : 'cartões completos'} ({includeBackSide ? 'Frente e Verso' : 'Apenas Frente'})
                    </span>
                  </div>

                  {/* Cabeçalho compacto por folha na Impressão */}
                  <div className="hidden print:flex items-center justify-between border-b border-slate-300 pb-1 text-slate-900 shrink-0">
                    <div>
                      <h2 className="text-[11px] font-black uppercase tracking-wider">{clubName}</h2>
                      <p className="text-[9px] text-slate-600">
                        Emissão em Lote de Credenciais Oficiais ({includeBackSide ? 'Frente e Verso' : 'Apenas Frente'}) · Folha {pageIndex + 1} de {cardPages.length}
                      </p>
                    </div>
                    <div className="text-right text-[9px] font-mono text-slate-600 tabular-nums">
                      <div>Esta folha: {pageMembers.length} de 2 máx. · Total: {liveMembers.length}</div>
                      <div>Ano Fiscal {currentYear} · {todayFormatted}</div>
                    </div>
                  </div>

                  <div className="space-y-5 print:space-y-0 print:flex-1 print:flex print:flex-col print:items-center print:justify-center print:gap-[4mm] print:w-full">
                    {pageMembers.map((m) => {
                      const categoryColorClass =
                        {
                          aspirante: 'bg-amber-500 text-white border-amber-300',
                          embaixador: 'bg-blue-600 text-white border-blue-400',
                          lider: 'bg-purple-700 text-white border-purple-400',
                        }[m.category] || 'bg-blue-600 text-white border-blue-400';

                      const categoryLabel =
                        {
                          aspirante: 'Aspirante',
                          embaixador: 'Embaixador',
                          lider: 'Líder',
                        }[m.category] || 'Embaixador';

                      const showsInvestiture = m.category === 'embaixador' || m.category === 'lider';
                      const investitureDateFormatted = m.investitureDate
                        ? formatDateAO(m.investitureDate)
                        : showsInvestiture
                        ? 'Registada'
                        : null;
                      const guardianDisplay = getGuardianDisplay(m);
                      const allergiesNotes = m.allergiesOrMedicalNotes?.trim() || 'Sem registo de alergias';
                      const qrUrl = qrMap[m.id];

                      return (
                        <div
                          key={m.id}
                          className={`print-break-inside-avoid ${
                            includeBackSide
                              ? 'grid grid-cols-1 md:grid-cols-2 gap-4 items-center justify-items-center print:flex print:flex-row print:items-center print:justify-center print:gap-[4.5mm] print:w-full'
                              : 'flex justify-center items-center w-full'
                          }`}
                        >
                          {/* FRENTE */}
                          <div
                            className={`relative bg-slate-900 bg-gradient-to-br from-blue-950 via-slate-900 to-blue-900 text-white rounded-2xl shadow-md border-2 border-amber-400/50 overflow-hidden flex flex-col justify-between w-full max-w-[440px] h-[268px] print:max-w-none mx-auto print:mx-0 print:shadow-none print:border-slate-600 ${
                              includeBackSide
                                ? 'print:w-[140mm] print:h-[89mm]'
                                : 'print:w-[144mm] print:h-[90mm]'
                            }`}
                          >
                            <div className="absolute -right-10 -bottom-10 opacity-5 pointer-events-none">
                              <img src="/assets/aistudio/logo.png" alt="" className="w-56 h-56 print:w-72 print:h-72 object-contain" />
                            </div>

                            <div className="bg-slate-950/90 print:bg-slate-950 px-3.5 py-2 print:px-4 print:py-2.5 border-b border-amber-400/30 flex items-center justify-between gap-2 shrink-0">
                              <div className="flex items-center gap-2 print:gap-2.5 min-w-0 flex-1">
                                <img src="/assets/aistudio/logo.png" alt="Logo" className="w-7 h-7 print:w-9 print:h-9 object-contain shrink-0" />
                                <div className="min-w-0 flex-1">
                                  <h4 className="text-[9.5px] print:text-[12px] font-black uppercase tracking-wider text-amber-400 leading-tight truncate">
                                    {clubName}
                                  </h4>
                                  <p className="text-[7.5px] print:text-[9px] text-slate-300 tracking-wider font-mono uppercase truncate">
                                    Credencial Oficial · {headquarters}
                                  </p>
                                </div>
                              </div>
                              <span className={`px-2 py-0.5 print:px-2.5 print:py-0.5 rounded text-[8.5px] print:text-[10px] font-black uppercase tracking-wider shrink-0 ${categoryColorClass}`}>
                                {categoryLabel}
                              </span>
                            </div>

                            <div className="px-3.5 py-2 print:px-5 print:py-3.5 flex items-center gap-3 print:gap-4.5 z-10 flex-1 min-h-0">
                              <div className="relative shrink-0">
                                <div className="w-[74px] h-[94px] print:w-[96px] print:h-[122px] rounded-xl bg-slate-800 border-2 border-amber-400/80 overflow-hidden flex items-center justify-center">
                                  {m.photoUrl ? (
                                    <img src={m.photoUrl} alt={m.fullName} className="w-full h-full object-cover" />
                                  ) : (
                                    <div className="flex flex-col items-center justify-center text-slate-400 p-1.5 text-center">
                                      <User className="w-7 h-7 print:w-10 print:h-10 stroke-1" />
                                      <span className="text-[7px] print:text-[8.5px] uppercase tracking-wider mt-0.5 font-semibold">Sem Foto</span>
                                    </div>
                                  )}
                                </div>
                                <div className="absolute -bottom-1.5 -right-1.5 bg-emerald-500 text-white rounded-full p-0.5 print:p-1 border-2 border-slate-900">
                                  <BadgeCheck className="w-3 h-3 print:w-3.5 print:h-3.5" />
                                </div>
                              </div>

                              <div className="min-w-0 flex-1 flex flex-col justify-center gap-1.5 print:gap-2.5">
                                <div>
                                  <span className="text-[7px] print:text-[8.5px] uppercase tracking-widest text-slate-300 font-bold block leading-none mb-0.5 print:mb-1">
                                    Nome do Titular
                                  </span>
                                  <h2 className="text-xs print:text-[15px] font-black text-white leading-tight line-clamp-2 uppercase tracking-tight">
                                    {m.fullName}
                                  </h2>
                                </div>

                                <div className="flex items-center justify-between gap-2 bg-slate-950/80 print:bg-slate-950 border border-amber-400/50 rounded-md px-2 py-1 print:px-3 print:py-1.5">
                                  <span className="text-[7px] print:text-[9px] uppercase tracking-wider text-amber-300 font-bold shrink-0">
                                    Nº Matrícula:
                                  </span>
                                  <span className="font-mono font-black text-amber-300 text-[11px] print:text-[13.5px] tracking-wider truncate tabular-nums">
                                    {m.manualNumber || 'S/N'}
                                  </span>
                                </div>

                                <div className="grid grid-cols-2 gap-2 print:gap-3">
                                  <div className="min-w-0">
                                    <span className="text-[7px] print:text-[8.5px] uppercase tracking-widest text-slate-300 block font-semibold leading-none mb-0.5">
                                      Equipa
                                    </span>
                                    <p className="text-[9.5px] print:text-[11.5px] font-bold text-amber-300 truncate leading-tight">
                                      {getMemberTeamLabel(m, state.users)}
                                    </p>
                                  </div>
                                  <div className="min-w-0">
                                    <span className="text-[7px] print:text-[8.5px] uppercase tracking-widest text-slate-300 block font-semibold leading-none mb-0.5">
                                      B.I. (Angola)
                                    </span>
                                    <p className="text-[9.5px] print:text-[11.5px] font-mono font-bold text-slate-100 truncate leading-tight tabular-nums">
                                      {m.identityCardNumber || 'N/A'}
                                    </p>
                                  </div>
                                </div>

                                {showsInvestiture && (
                                  <div>
                                    <div className="inline-flex items-center gap-1 bg-amber-400/15 border border-amber-400/40 px-1.5 py-0.5 print:px-2 print:py-0.5 rounded text-[8px] print:text-[9.5px] text-amber-200 leading-none">
                                      <Award className="w-2.5 h-2.5 print:w-3 print:h-3 text-amber-400 shrink-0" />
                                      <span>
                                        Investidura: <strong>{investitureDateFormatted}</strong>
                                      </span>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="bg-slate-950/95 print:bg-slate-950 px-3.5 py-1.5 print:px-4 print:py-2 border-t border-slate-800 flex items-center justify-between text-[7.5px] print:text-[9px] text-slate-300 shrink-0">
                              <div className="flex items-center gap-1">
                                <ShieldCheck className="w-3 h-3 print:w-3.5 print:h-3.5 text-emerald-400 shrink-0" />
                                <span>Documento Oficial de Identificação</span>
                              </div>
                              <div className="font-mono text-amber-400 font-bold shrink-0 tabular-nums">
                                Ano Fiscal {currentYear}
                              </div>
                            </div>
                          </div>

                          {/* VERSO */}
                          {includeBackSide && (
                            <div className="relative bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-2xl shadow-md border-2 border-slate-300 dark:border-slate-800 overflow-hidden flex flex-col justify-between w-full max-w-[440px] h-[268px] print:w-[140mm] print:max-w-none print:h-[89mm] mx-auto print:mx-0 print:shadow-none print:border-slate-600 print:bg-white print:text-slate-900">
                              <div className="bg-slate-900 text-white px-3.5 py-2 print:px-4 print:py-2.5 flex items-center justify-between border-b border-amber-400/30 shrink-0">
                                <span className="text-[9px] print:text-[11px] font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1">
                                  <QrCode className="w-3.5 h-3.5 print:w-4 print:h-4 shrink-0" />
                                  Validação Digital & Segurança
                                </span>
                                <span className="text-[8px] print:text-[9.5px] font-mono text-slate-300 tabular-nums">
                                  ID: {m.id}
                                </span>
                              </div>

                              <div className="px-3.5 py-2 print:px-5 print:py-3.5 flex items-center gap-3 print:gap-4.5 flex-1 min-h-0">
                                <div className="shrink-0 flex flex-col items-center">
                                  <div className="p-1 print:p-1.5 bg-white rounded-xl border-2 border-blue-900">
                                    {qrUrl ? (
                                      <img
                                        src={qrUrl}
                                        alt={`QR ${m.fullName}`}
                                        className="w-20 h-20 print:w-[120px] print:h-[120px] object-contain"
                                      />
                                    ) : (
                                      <div className="w-20 h-20 print:w-[120px] print:h-[120px] bg-slate-100 flex items-center justify-center">
                                        <QrCode className="w-7 h-7 text-slate-400" />
                                      </div>
                                    )}
                                  </div>
                                  <span className="text-[7px] print:text-[8.5px] font-mono text-slate-500 dark:text-slate-400 print:text-slate-600 mt-1 uppercase font-bold">
                                    Scan p/ Verificar
                                  </span>
                                </div>

                                <div className="min-w-0 flex-1 space-y-1.5 print:space-y-2.5 text-[8.5px] print:text-[10.5px]">
                                  <div className="bg-slate-50 dark:bg-slate-800 print:bg-slate-50 p-1.5 px-2 print:p-2 print:px-3 rounded-lg border border-slate-200 dark:border-slate-700 print:border-slate-200">
                                    <div className="flex items-center justify-between">
                                      <span className="text-slate-500 dark:text-slate-400 print:text-slate-600 font-bold flex items-center gap-1">
                                        <Heart className="w-3 h-3 print:w-3.5 print:h-3.5 text-rose-500 fill-rose-500 shrink-0" /> Grupo Sanguíneo:
                                      </span>
                                      <strong className="font-bold font-mono text-rose-600 dark:text-rose-400 print:text-rose-600 text-[11px] print:text-[13.5px]">
                                        {m.bloodType || 'N/I'}
                                      </strong>
                                    </div>
                                  </div>

                                  <div className="bg-slate-50 dark:bg-slate-800 print:bg-slate-50 p-1.5 px-2 print:p-2 print:px-3 rounded-lg border border-slate-200 dark:border-slate-700 print:border-slate-200">
                                    <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400 print:text-slate-600 font-bold text-[7.5px] print:text-[9px] uppercase">
                                      <Phone className="w-2.5 h-2.5 print:w-3 print:h-3 text-blue-600 shrink-0" />
                                      <span>Emergência / Encarregado</span>
                                    </div>
                                    <p className="font-semibold text-slate-800 dark:text-slate-100 print:text-slate-900 truncate text-[8.5px] print:text-[10.5px] mt-0.5">
                                      {guardianDisplay}
                                    </p>
                                    {(m.guardianPhone || m.emergencyContact?.phone) && (
                                      <p className="font-mono text-[8px] print:text-[10px] text-slate-600 dark:text-slate-300 print:text-slate-700 truncate tabular-nums">
                                        {m.guardianPhone || m.emergencyContact?.phone}
                                      </p>
                                    )}
                                  </div>

                                  <div className="text-[7.5px] print:text-[9.5px] text-slate-500 dark:text-slate-400 print:text-slate-600 leading-tight border-t border-slate-200 dark:border-slate-700 print:border-slate-200 pt-1">
                                    <p className={`line-clamp-2 ${m.allergiesOrMedicalNotes ? 'text-rose-600 dark:text-rose-400 print:text-rose-700 font-semibold' : ''}`}>
                                      <strong>Alergias/Avisos:</strong> {allergiesNotes}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              <div className="bg-slate-50 dark:bg-slate-950 print:bg-slate-50 px-3.5 py-1.5 print:px-4 print:py-2 border-t border-slate-200 dark:border-slate-800 print:border-slate-200 flex items-center justify-between text-[7.5px] print:text-[9px] text-slate-500 print:text-slate-600 shrink-0">
                                <div className="text-center">
                                  <div className="border-b border-slate-400 w-24 print:w-28 mb-0.5 font-serif italic text-[7px] print:text-[8.5px]">
                                    Secretaria Geral
                                  </div>
                                  <span className="text-[6.5px] print:text-[7.5px] uppercase font-bold text-slate-400 print:text-slate-500 block">
                                    Assinatura Autorizada
                                  </span>
                                </div>
                                <div className="text-right font-mono text-[7px] print:text-[8.5px] text-slate-500 print:text-slate-600 leading-tight tabular-nums">
                                  <span>Conferência Geral EBX</span><br />
                                  <span>Nº Embaixador: {m.manualNumber || 'S/N'}</span>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* MODO FICHAS CADASTRAIS DE MEMBROS */
            <div className="space-y-6 print:space-y-0">
              {liveMembers.map((m) => {
                const biVal = evaluateIdentityCardValidity(m.identityCardExpiryDate);
                const docStatus = resolveMemberDocumentationStatus(m);
                const teamLabel = isDirectionMember(m, state.users)
                  ? 'Direção do Clube'
                  : getMemberTeamLabel(m, state.users);
                const commitmentInfo = resolveMemberCommitmentDetails(
                  m.birthDate,
                  m.commitmentType
                );
                const qrUrl = qrMap[m.id];

                return (
                  <div
                    key={m.id}
                    className="print-break-inside-avoid [&:not(:last-child)]:print:break-after-page bg-white text-slate-900 rounded-xl border border-slate-200 shadow-xs p-5 sm:p-7 print:shadow-none print:border-slate-300 print:rounded-none print:p-4 space-y-4 print:space-y-3"
                  >
                    {/* Cabeçalho Institucional da Ficha */}
                    <div className="flex items-start justify-between gap-4 border-b-2 border-slate-800 pb-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src="/assets/aistudio/logo.png"
                          alt="Emblema do Clube"
                          className="w-12 h-12 object-contain shrink-0"
                        />
                        <div className="min-w-0">
                          <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 truncate">
                            {clubName}
                          </h2>
                          <p className="text-[11px] text-slate-600">
                            Ficha Cadastral Oficial de Membro · {headquarters}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {clubAddress}
                            {clubPhone ? ` · Tel.: ${clubPhone}` : ''}
                            {clubEmail ? ` · ${clubEmail}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono text-[11px] tabular-nums">
                        <div className="px-2.5 py-1 rounded bg-slate-900 text-white font-bold">
                          Matrícula: {m.manualNumber || 'S/N'}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-1">
                          Código: {m.id} · Ano {currentYear}
                        </div>
                      </div>
                    </div>

                    {/* Bloco Principal com Fotografia e Resumo */}
                    <div className="flex flex-col sm:flex-row gap-4 items-start bg-slate-50 p-4 rounded-xl border border-slate-200">
                      <div className="w-24 h-28 rounded-lg bg-white border border-slate-300 overflow-hidden shrink-0 flex items-center justify-center">
                        {m.photoUrl ? (
                          <img src={m.photoUrl} alt={m.fullName} className="w-full h-full object-cover" />
                        ) : (
                          <div className="flex flex-col items-center justify-center text-slate-400">
                            <User className="w-8 h-8" />
                            <span className="text-[9px] uppercase font-bold mt-1">Sem Foto</span>
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5 text-xs">
                        <div className="col-span-2 sm:col-span-3">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                            Nome Completo
                          </span>
                          <p className="text-sm font-black text-slate-900 uppercase">{m.fullName}</p>
                        </div>

                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                            Categoria
                          </span>
                          <p className="font-semibold capitalize text-slate-800">{m.category}</p>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                            Equipa / Enquadramento
                          </span>
                          <p className="font-semibold text-slate-800">{teamLabel}</p>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                            Estado / Renovação
                          </span>
                          <p className="font-semibold uppercase text-slate-800 tabular-nums">
                            {m.status} · Ano {m.annualRenewalYear}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Grelha Detalhada de Dados */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div className="p-3.5 rounded-lg border border-slate-200 space-y-2">
                        <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-600 border-b border-slate-100 pb-1">
                          Identificação Civil e Ingresso
                        </h4>
                        <div className="grid grid-cols-2 gap-2 text-[11px] tabular-nums">
                          <div>
                            <span className="text-slate-500 block">Nascimento:</span>
                            <strong className="text-slate-900">{formatDateAO(m.birthDate)}</strong>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Género:</span>
                            <strong className="text-slate-900">{m.gender === 'F' ? 'Feminino' : 'Masculino'}</strong>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Nº B.I. (Angola):</span>
                            <strong className="font-mono text-slate-900">{m.identityCardNumber || 'N/A'}</strong>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Validade do B.I.:</span>
                            <strong className={biVal.isExpired ? 'text-rose-700' : biVal.isExpiringSoon ? 'text-amber-700' : 'text-slate-900'}>
                              {m.identityCardExpiryDate ? `${formatDateAO(m.identityCardExpiryDate)} (${biVal.label})` : 'Não informada'}
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Data de Ingresso:</span>
                            <strong className="text-slate-900">{m.joinedDate ? formatDateAO(m.joinedDate) : 'N/A'}</strong>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Investidura:</span>
                            <strong className="text-slate-900">{m.investitureDate ? formatDateAO(m.investitureDate) : 'N/A'}</strong>
                          </div>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-lg border border-slate-200 space-y-2">
                        <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-600 border-b border-slate-100 pb-1">
                          Contactos, Encarregado e Documentação
                        </h4>
                        <div className="space-y-1.5 text-[11px] tabular-nums">
                          <div>
                            <span className="text-slate-500">Telefone / Email: </span>
                            <strong className="text-slate-900">
                              {m.phone || 'N/A'} {m.email ? `· ${m.email}` : ''}
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-500">Morada: </span>
                            <strong className="text-slate-900">{m.address || 'Não registada'}</strong>
                          </div>
                          <div>
                            <span className="text-slate-500">Encarregado / Emergência: </span>
                            <strong className="text-slate-900">
                              {getGuardianDisplay(m)} ({m.guardianPhone || m.emergencyContact?.phone || 'N/A'})
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-500">Situação Documental: </span>
                            <strong className={docStatus === 'falta_documento' ? 'text-amber-700' : 'text-emerald-700'}>
                              {docStatus === 'falta_documento' ? 'Falta de Documento' : 'Regularizado'}
                            </strong>
                            {docStatus === 'falta_documento' && m.missingDocumentsNote && (
                              <span className="block text-[10px] text-amber-800">{m.missingDocumentsNote}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Saúde e Formação */}
                    <div className="p-3.5 rounded-lg border border-slate-200 text-[11px] grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <span className="text-slate-500 block">Grupo Sanguíneo:</span>
                        <strong className="text-rose-700 font-mono">{m.bloodType || 'Não informado'}</strong>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-slate-500 block">Alergias / Notas Médicas:</span>
                        <strong className="text-slate-900">{m.allergiesOrMedicalNotes || 'Sem registo de alergias'}</strong>
                      </div>
                      {m.professionalCourse && (
                        <div className="sm:col-span-3 border-t border-slate-100 pt-2">
                          <span className="text-slate-500">Formação / Curso Profissional: </span>
                          <strong className="text-slate-900">{m.professionalCourse}</strong>
                        </div>
                      )}
                    </div>

                    {/* Termo de Compromisso Pessoal Aceite */}
                    <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1.5 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1">
                        <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-700">
                          {commitmentInfo.heading}
                        </h4>
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[9.5px] ${
                            m.acceptedCommitment
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {m.acceptedCommitment ? 'Compromisso Aceite' : 'Compromisso Pendente'}
                        </span>
                      </div>
                      <p className="text-[10.5px] text-slate-800 leading-relaxed italic">
                        &ldquo;{commitmentInfo.text}&rdquo;
                      </p>
                      {m.commitmentAcceptedAt && (
                        <p className="text-[9.5px] text-slate-500">
                          Aceite em: {formatDateTimeAO(m.commitmentAcceptedAt)}
                        </p>
                      )}
                    </div>

                    {/* Autenticidade Cadastral e QR */}
                    <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        {qrUrl && (
                          <img
                            src={qrUrl}
                            alt={`QR ${m.fullName}`}
                            className="w-12 h-12 border border-slate-300 rounded p-0.5 bg-white"
                          />
                        )}
                        <div className="text-[10px] text-slate-500 tabular-nums">
                          <p className="font-bold text-slate-700">Autenticidade Cadastral</p>
                          <p>Emitido em {todayFormatted}</p>
                          <p>{clubName}</p>
                        </div>
                      </div>
                    </div>

                    {/* Espaços Centralizados e Lado a Lado para Assinatura no final da folha */}
                    <div className="pt-8 pb-2 grid grid-cols-2 gap-6 sm:gap-12 print:gap-12 max-w-xl mx-auto items-end">
                      <div className="text-center">
                        <div className="border-t border-slate-400 w-full max-w-[240px] mx-auto pt-1.5 text-[11px] font-semibold text-slate-800">
                          Assinatura do Membro
                        </div>
                      </div>
                      <div className="text-center">
                        <div className="border-t border-slate-400 w-full max-w-[240px] mx-auto pt-1.5 text-[11px] font-semibold text-slate-800">
                          Assinatura da Direção
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
