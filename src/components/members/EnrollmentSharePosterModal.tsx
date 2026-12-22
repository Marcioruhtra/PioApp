import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  MessageSquare,
  Printer,
  QrCode,
  Share2,
  X,
} from 'lucide-react';
import { formatKz } from '../../utils/currency';

export type EnrollmentShareTargetMode = 'nova' | 'reconfirmacao' | 'estado' | 'portal';

interface EnrollmentSharePosterModalProps {
  isOpen: boolean;
  onClose: () => void;
  clubName: string;
  address?: string;
  phone?: string;
  alternatePhone?: string;
  email?: string;
  isEnrollmentsOpen: boolean;
  isReconfirmationOpen: boolean;
  openLabel?: string | null;
  closeLabel?: string | null;
  feeEnabled?: boolean;
  feeRequired?: boolean;
  feeTitle?: string;
  feeAmountInCents?: number;
  savedTemplates?: Partial<Record<EnrollmentShareTargetMode, string>>;
  canSaveSharedTemplates?: boolean;
  onSaveSharedTemplates?: (
    templates: Record<EnrollmentShareTargetMode, string>
  ) => { success: boolean; error?: string };
}

const TARGET_MODE_META: Record<
  EnrollmentShareTargetMode,
  {
    label: string;
    posterTitle: string;
    posterSubtitle: string;
    step2Text: string;
  }
> = {
  nova: {
    label: 'Nova Inscrição',
    posterTitle: 'Inscrições Abertas',
    posterSubtitle: 'Submeta a sua ficha oficial de admissão online diretamente no portal do Clube.',
    step2Text: 'Preencha os seus dados pessoais, contactos e anexe o B.I. e fotografia.',
  },
  reconfirmacao: {
    label: 'Reconfirmação Anual',
    posterTitle: 'Reconfirmação de Dados',
    posterSubtitle: 'Atualize os seus dados e confirme a permanência ativa para o novo ciclo.',
    step2Text: 'Indique o seu Nº de Membro/B.I. e data de nascimento para atualizar a sua ficha.',
  },
  estado: {
    label: 'Consultar Estado',
    posterTitle: 'Consulta de Inscrições',
    posterSubtitle: 'Verifique em tempo real o andamento da sua inscrição, documentos e recibo.',
    step2Text: 'Introduza o seu número do B.I. e data de nascimento para consultar o processo.',
  },
  portal: {
    label: 'Portal Geral',
    posterTitle: 'Portal de Inscrições e Reconfirmação',
    posterSubtitle: 'Aceda ao formulário de inscrição, reconfirmação anual ou consulta de estado.',
    step2Text: 'Escolha a opção pretendida no ecrã e siga as orientações oficiais da Secretaria.',
  },
};

export const EnrollmentSharePosterModal: React.FC<EnrollmentSharePosterModalProps> = ({
  isOpen,
  onClose,
  clubName,
  address,
  phone,
  alternatePhone,
  email,
  isEnrollmentsOpen,
  isReconfirmationOpen,
  openLabel,
  closeLabel,
  feeEnabled,
  feeRequired,
  feeTitle,
  feeAmountInCents,
  savedTemplates,
  canSaveSharedTemplates = false,
  onSaveSharedTemplates,
}) => {
  const defaultMode: EnrollmentShareTargetMode = isEnrollmentsOpen
    ? isReconfirmationOpen
      ? 'portal'
      : 'nova'
    : isReconfirmationOpen
    ? 'reconfirmacao'
    : 'estado';

  const [targetMode, setTargetMode] = useState<EnrollmentShareTargetMode>(defaultMode);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedState, setCopiedState] = useState<'link' | 'message' | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTargetMode(defaultMode);
    setCopiedState(null);
  }, [isOpen, defaultMode]);

  const targetUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}?inscri=${targetMode}`;
  }, [targetMode]);

  useEffect(() => {
    if (!isOpen || !targetUrl) return;
    let active = true;
    QRCode.toDataURL(targetUrl, {
      width: 440,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [isOpen, targetUrl]);

  const modeMeta = TARGET_MODE_META[targetMode];

  const defaultTemplates = useMemo<Record<EnrollmentShareTargetMode, string>>(
    () => ({
      nova: `*${clubName}*
Inscrições Abertas

Submeta a sua ficha oficial de admissão online diretamente no portal do Clube.
{periodo}
{taxa}

Aceda diretamente pelo link:
{link}`,
      reconfirmacao: `*${clubName}*
Reconfirmação de Dados

Atualize os seus dados e confirme a permanência ativa para o novo ciclo.
{periodo}
{taxa}

Aceda diretamente pelo link:
{link}`,
      estado: `*${clubName}*
Consulta de Inscrições

Verifique em tempo real o andamento da sua inscrição, documentos e recibo.

Aceda diretamente pelo link:
{link}`,
      portal: `*${clubName}*
Portal de Inscrições e Reconfirmação

Aceda ao formulário de inscrição, reconfirmação anual ou consulta de estado.
{periodo}
{taxa}

Aceda diretamente pelo link:
{link}`,
    }),
    [clubName]
  );

  const resolveInitialTemplates = (): Record<EnrollmentShareTargetMode, string> => {
    let localFallback: Partial<Record<EnrollmentShareTargetMode, string>> = {};
    try {
      const saved = localStorage.getItem('CLUBE_SHARE_TEMPLATES_V2');
      if (saved) localFallback = JSON.parse(saved) || {};
    } catch {
      localFallback = {};
    }
    return {
      nova: savedTemplates?.nova ?? localFallback.nova ?? defaultTemplates.nova,
      reconfirmacao:
        savedTemplates?.reconfirmacao ??
        localFallback.reconfirmacao ??
        defaultTemplates.reconfirmacao,
      estado: savedTemplates?.estado ?? localFallback.estado ?? defaultTemplates.estado,
      portal: savedTemplates?.portal ?? localFallback.portal ?? defaultTemplates.portal,
    };
  };

  const [templates, setTemplates] = useState<Record<EnrollmentShareTargetMode, string>>(
    resolveInitialTemplates
  );
  const [saveFeedback, setSaveFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isEditingTemplate, setIsEditingTemplate] = useState(false);

  // Sincroniza quando o modal abre ou quando os modelos da nuvem são atualizados por outro utilizador
  useEffect(() => {
    if (!isOpen) return;
    let localFallback: Partial<Record<EnrollmentShareTargetMode, string>> = {};
    try {
      const saved = localStorage.getItem('CLUBE_SHARE_TEMPLATES_V2');
      if (saved) localFallback = JSON.parse(saved) || {};
    } catch {
      localFallback = {};
    }

    const allCloudPresent =
      Boolean(savedTemplates?.nova) &&
      Boolean(savedTemplates?.reconfirmacao) &&
      Boolean(savedTemplates?.estado) &&
      Boolean(savedTemplates?.portal);
    if (allCloudPresent) {
      try {
        localStorage.removeItem('CLUBE_SHARE_TEMPLATES_V2');
      } catch {}
    }

    setTemplates({
      nova: savedTemplates?.nova ?? localFallback.nova ?? defaultTemplates.nova,
      reconfirmacao:
        savedTemplates?.reconfirmacao ??
        localFallback.reconfirmacao ??
        defaultTemplates.reconfirmacao,
      estado: savedTemplates?.estado ?? localFallback.estado ?? defaultTemplates.estado,
      portal: savedTemplates?.portal ?? localFallback.portal ?? defaultTemplates.portal,
    });
    setSaveFeedback(null);
  }, [
    isOpen,
    savedTemplates?.nova,
    savedTemplates?.reconfirmacao,
    savedTemplates?.estado,
    savedTemplates?.portal,
    defaultTemplates,
  ]);

  const currentTemplate = templates[targetMode] || defaultTemplates[targetMode];
  const syncedTemplateValue = savedTemplates?.[targetMode] ?? defaultTemplates[targetMode];
  const allModesInCloud = Boolean(
    savedTemplates?.nova &&
      savedTemplates?.reconfirmacao &&
      savedTemplates?.estado &&
      savedTemplates?.portal
  );
  const hasLocalDraftDiff = (['nova', 'reconfirmacao', 'estado', 'portal'] as const).some(
    (mode) =>
      (templates[mode] || defaultTemplates[mode]) !==
      (savedTemplates?.[mode] ?? defaultTemplates[mode])
  );
  const hasUnsavedTeamChanges = Boolean(onSaveSharedTemplates && hasLocalDraftDiff);
  const isCurrentModeCloudSynced = Boolean(savedTemplates?.[targetMode]);

  useEffect(() => {
    try {
      if (hasLocalDraftDiff) {
        localStorage.setItem('CLUBE_SHARE_TEMPLATES_V2', JSON.stringify(templates));
      } else if (allModesInCloud) {
        localStorage.removeItem('CLUBE_SHARE_TEMPLATES_V2');
      }
    } catch {}
  }, [templates, hasLocalDraftDiff, allModesInCloud]);

  const setCurrentTemplate = (val: string | ((prev: string) => string)) => {
    setSaveFeedback(null);
    setTemplates((prev) => {
      const current = prev[targetMode] || defaultTemplates[targetMode];
      const nextVal = typeof val === 'function' ? val(current) : val;
      return { ...prev, [targetMode]: nextVal };
    });
  };

  const handleSaveForTeam = () => {
    if (!onSaveSharedTemplates) return;
    const res = onSaveSharedTemplates(templates);
    if (res.success) {
      try {
        localStorage.removeItem('CLUBE_SHARE_TEMPLATES_V2');
      } catch {}
      setSaveFeedback({
        type: 'success',
        text: 'Modelos guardados e sincronizados para toda a equipa.',
      });
    } else {
      setSaveFeedback({
        type: 'error',
        text: res.error || 'Não foi possível guardar os modelos.',
      });
    }
  };

  const shareMessage = useMemo(() => {
    const periodStr = (openLabel || closeLabel) ? [openLabel ? `Abertura: ${openLabel}` : "", closeLabel ? `Encerramento: ${closeLabel}` : ""].filter(Boolean).join(" | ") : "";
    const taxaStr = (feeEnabled && feeAmountInCents && feeAmountInCents > 0) ? `${feeTitle || "Taxa de Inscrição"}: ${formatKz(feeAmountInCents)}${feeRequired ? " (Obrigatória)" : " (Opcional)"}` : "";

    return currentTemplate
      .replace(/{clube}/g, clubName)
      .replace(/{titulo}/g, modeMeta.posterTitle)
      .replace(/{subtitulo}/g, modeMeta.posterSubtitle)
      .replace(/{modo}/g, modeMeta.label)
      .replace(/{periodo}/g, periodStr)
      .replace(/{taxa}/g, taxaStr)
      .replace(/{link}/g, targetUrl)
      .replace(/{endereco}/g, address || "")
      .replace(/{email}/g, email || "")
      .replace(/{telefone}/g, phone || "");
  }, [currentTemplate, clubName, modeMeta, openLabel, closeLabel, feeEnabled, feeRequired, feeTitle, feeAmountInCents, targetUrl, address, email, phone]);
  const whatsappHref = useMemo(
    () => `https://wa.me/?text=${encodeURIComponent(shareMessage)}`,
    [shareMessage]
  );

  if (!isOpen) return null;

  const handleCopy = async (kind: 'link' | 'message', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedState(kind);
      window.setTimeout(() => {
        setCopiedState((prev) => (prev === kind ? null : prev));
      }, 2200);
    } catch {
      // Fallback silencioso caso o navegador bloqueie clipboard em iframe restrito
    }
  };

  const handleDownloadQrPng = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `QR-Code-${targetMode}-Clube.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handlePrintPoster = () => {
    window.print();
  };

  const modalContent = (
    <div className="print-modal-wrapper fixed inset-0 z-50 flex items-start justify-center p-4 bg-slate-950/65 backdrop-blur-xs overflow-y-auto">
      <div
        className="printable-document-modal relative w-full max-w-4xl bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-4 print:my-0 print:shadow-none print:border-0"
        role="dialog"
        aria-modal="true"
      >
        {/* Cabeçalho de controlo (oculto na impressão) */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 bg-slate-50 dark:bg-slate-950/60 print:hidden">
          <div className="space-y-0.5">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <QrCode className="w-4 h-4 text-blue-900 dark:text-blue-400 shrink-0" />
              <span>Partilha Direta do Link & Cartaz Oficial (QR Code)</span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Copie o link direto, envie pelo WhatsApp ou imprima o cartaz A4 para afixar na igreja e secretaria.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Barra de seleção e partilha rápida (oculta na impressão) */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'portal', label: 'Portal Geral' },
                  { id: 'nova', label: 'Nova Inscrição' },
                  { id: 'reconfirmacao', label: 'Reconfirmação' },
                  { id: 'estado', label: 'Consultar Estado' },
                ] as Array<{ id: EnrollmentShareTargetMode; label: string }>
              ).map((opt) => {
                const active = targetMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTargetMode(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-blue-900 text-white border-blue-900'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadQrPng}
                disabled={!qrDataUrl}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar QR (PNG)</span>
              </button>
              <button
                type="button"
                onClick={handlePrintPoster}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-blue-900 hover:bg-blue-800 text-white inline-flex items-center gap-1.5 shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimir Cartaz A4</span>
              </button>
            </div>
          </div>

          
                    {/* Editor de Texto de Convite Personalizado com Variáveis */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
                <span>Mensagem de Convite para ({modeMeta.label})</span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditingTemplate(!isEditingTemplate)}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  {isEditingTemplate ? "Ocultar Editor" : "Personalizar Texto deste Modo"}
                </button>
                {currentTemplate !== defaultTemplates[targetMode] && (
                  <button
                    type="button"
                    onClick={() => setCurrentTemplate(defaultTemplates[targetMode])}
                    className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline cursor-pointer"
                  >
                    Restaurar Padrão
                  </button>
                )}
              </div>
            </div>

            {isEditingTemplate && (
              <div className="space-y-2.5 bg-slate-100 dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">Variáveis disponíveis:</span>
                  <button type="button" onClick={() => setCurrentTemplate(t => t + " {clube} ")} className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono hover:bg-slate-50 cursor-pointer">{String("{clube}")}</button>
                  <button type="button" onClick={() => setCurrentTemplate(t => t + " {titulo} ")} className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono hover:bg-slate-50 cursor-pointer">{String("{titulo}")}</button>
                  <button type="button" onClick={() => setCurrentTemplate(t => t + " {subtitulo} ")} className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono hover:bg-slate-50 cursor-pointer">{String("{subtitulo}")}</button>
                  <button type="button" onClick={() => setCurrentTemplate(t => t + " {modo} ")} className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono hover:bg-slate-50 cursor-pointer">{String("{modo}")}</button>
                  <button type="button" onClick={() => setCurrentTemplate(t => t + " {periodo} ")} className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono hover:bg-slate-50 cursor-pointer">{String("{periodo}")}</button>
                  <button type="button" onClick={() => setCurrentTemplate(t => t + " {taxa} ")} className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono hover:bg-slate-50 cursor-pointer">{String("{taxa}")}</button>
                  <button type="button" onClick={() => setCurrentTemplate(t => t + " {link} ")} className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono hover:bg-slate-50 cursor-pointer">{String("{link}")}</button>
                  <button type="button" onClick={() => setCurrentTemplate(t => t + " {telefone} ")} className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono hover:bg-slate-50 cursor-pointer">{String("{telefone}")}</button>
                </div>
                <textarea
                  rows={5}
                  value={currentTemplate}
                  onChange={(e) => setCurrentTemplate(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">
                    {saveFeedback ? (
                      <span className={saveFeedback.type === 'success' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-rose-600 font-semibold'}>
                        {saveFeedback.text}
                      </span>
                    ) : hasUnsavedTeamChanges ? (
                      <span className="text-amber-700 dark:text-amber-400 font-medium">
                        Existem alterações por guardar para toda a equipa.
                      </span>
                    ) : isCurrentModeCloudSynced ? (
                      <span>Sincronizado para Secretaria e Direção em todos os dispositivos.</span>
                    ) : currentTemplate !== syncedTemplateValue ? (
                      <span>Personalizado localmente — guarde para partilhar com a equipa.</span>
                    ) : (
                      <span>A usar o texto padrão do clube.</span>
                    )}
                  </span>
                  {canSaveSharedTemplates && onSaveSharedTemplates && (
                    <button
                      type="button"
                      onClick={handleSaveForTeam}
                      disabled={!hasUnsavedTeamChanges}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-700 hover:bg-indigo-800 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Guardar para toda a equipa</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

{/* Link direto + botões de cópia/WhatsApp */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-mono text-slate-800 dark:text-slate-100 truncate select-all">
              {targetUrl}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopy('link', targetUrl)}
                className="px-3 py-2 rounded-lg text-xs font-bold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-600 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedState === 'link' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedState === 'link' ? 'Link Copiado' : 'Copiar Link'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopy('message', shareMessage)}
                className="px-3 py-2 rounded-lg text-xs font-bold bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/70 text-indigo-950 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedState === 'message' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <MessageSquare className="w-3.5 h-3.5" />
                )}
                <span>{copiedState === 'message' ? 'Convite Copiado' : 'Copiar Convite'}</span>
              </button>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-lg text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
                <ExternalLink className="w-3 h-3 opacity-80" />
              </a>
            </div>
          </div>
        </div>

        {/* Pré-visualização do Cartaz Oficial A4 (única zona impressa) */}
        <div className="p-5 sm:p-8 bg-slate-100 dark:bg-slate-950/70 print:p-0 print:bg-white">
          <div className="print-paper-surface mx-auto max-w-[680px] bg-white text-slate-900 border-2 border-slate-900 rounded-xl p-6 sm:p-8 shadow-sm print:shadow-none print:rounded-none print:max-w-none print:p-6 space-y-5 print-break-inside-avoid">
            {/* Cabeçalho Institucional do Cartaz */}
            <div className="text-center border-b-2 border-slate-900 pb-4 space-y-2">
              <img
                src="/assets/aistudio/logo.png"
                alt="Logótipo do Clube"
                className="w-16 h-16 mx-auto object-contain"
              />
              <p className="text-xs font-extrabold uppercase tracking-widest text-blue-900">
                {clubName}
              </p>
              <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-slate-950">
                {modeMeta.posterTitle}
              </h1>
              <p className="text-xs sm:text-sm text-slate-700 max-w-lg mx-auto leading-relaxed">
                {modeMeta.posterSubtitle}
              </p>
            </div>

            {/* Datas e Estado Ativo */}
            {(openLabel || closeLabel || (feeEnabled && (feeAmountInCents ?? 0) > 0)) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                {(openLabel || closeLabel) && (
                  <div className="space-y-0.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                      Período Oficial
                    </span>
                    {openLabel && (
                      <p className="text-slate-900 font-semibold tabular-nums">
                        Abertura: {openLabel}
                      </p>
                    )}
                    {closeLabel && (
                      <p className="text-slate-900 font-semibold tabular-nums">
                        Encerramento: {closeLabel}
                      </p>
                    )}
                  </div>
                )}
                {feeEnabled && (feeAmountInCents ?? 0) > 0 && (
                  <div className="space-y-0.5 sm:text-right">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                      {feeTitle || 'Taxa Administrativa'}
                    </span>
                    <p className="text-sm font-black text-slate-950 tabular-nums">
                      {formatKz(feeAmountInCents || 0)}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      {feeRequired ? 'Comprovativo obrigatório na inscrição' : 'Pagamento opcional / na Secretaria'}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Bloco Central QR Code */}
            <div className="flex flex-col items-center text-center py-2 space-y-3">
              <div className="p-3 bg-white border-2 border-slate-900 rounded-xl shadow-xs">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR Code para ${modeMeta.label}`}
                    className="w-52 h-52 sm:w-56 sm:h-56 object-contain"
                  />
                ) : (
                  <div className="w-52 h-52 flex items-center justify-center text-xs text-slate-400">
                    A gerar QR Code...
                  </div>
                )}
              </div>
              <div className="space-y-1">
                <p className="text-xs font-black uppercase tracking-wider text-blue-900">
                  Aponte a câmara do telemóvel para aceder
                </p>
                <p className="text-[11px] font-mono text-slate-700 break-all max-w-md mx-auto">
                  {targetUrl}
                </p>
              </div>
            </div>

            {/* Passos Práticos para o Candidato */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-200 pt-4 text-left">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-blue-900 block">
                  Passo 1 · Aceder
                </span>
                <p className="text-[11px] text-slate-700 leading-snug">
                  Leia o QR Code acima ou abra o link oficial no navegador do telemóvel.
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-blue-900 block">
                  Passo 2 · Submeter
                </span>
                <p className="text-[11px] text-slate-700 leading-snug">
                  {modeMeta.step2Text}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-blue-900 block">
                  Passo 3 · Acompanhar
                </span>
                <p className="text-[11px] text-slate-700 leading-snug">
                  Guarde o seu código de protocolo e consulte o estado pelo número do B.I.
                </p>
              </div>
            </div>

            {/* Rodapé de Contactos do Clube */}
            <div className="border-t-2 border-slate-900 pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[10.5px] text-slate-700">
              <div className="space-y-0.5">
                {address && (
                  <p>
                    <strong className="text-slate-950">Endereço:</strong> {address}
                  </p>
                )}
                {email && (
                  <p>
                    <strong className="text-slate-950">E-mail:</strong> {email}
                  </p>
                )}
              </div>
              <div className="sm:text-right">
                {phone && (
                  <p>
                    <strong className="text-slate-950">Secretaria / WhatsApp:</strong> {phone}
                    {alternatePhone ? ` / ${alternatePhone}` : ''}
                  </p>
                )}
                <p className="text-[10px] text-slate-500">
                  Destino: {modeMeta.label}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof window === 'undefined' || !window.document?.body) {
    return modalContent;
  }

  return createPortal(modalContent, window.document.body);
};
