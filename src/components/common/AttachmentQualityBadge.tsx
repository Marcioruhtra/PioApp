import React from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert, Sparkles } from 'lucide-react';
import { AttachmentQualityStatus } from '../../types';
import { AttachmentQualityReport } from '../../utils/attachmentQuality';

interface AttachmentQualityBadgeProps {
  report: AttachmentQualityReport;
  compact?: boolean;
}

export const AttachmentQualityBadge: React.FC<AttachmentQualityBadgeProps> = ({
  report,
  compact = false,
}) => {
  const isApproved = report.status === 'aprovado';
  const isWarning = report.status === 'aviso';

  const containerStyle = isApproved
    ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-900/20 dark:text-emerald-200'
    : isWarning
    ? 'border-amber-200 bg-amber-50/90 text-amber-900 dark:border-amber-800/60 dark:bg-amber-900/20 dark:text-amber-200'
    : 'border-rose-300 bg-rose-50/95 text-rose-900 dark:border-rose-800/70 dark:bg-rose-900/25 dark:text-rose-200';

  const statusBadgeStyle = isApproved
    ? 'bg-emerald-600 text-white'
    : isWarning
    ? 'bg-amber-500 text-white'
    : 'bg-rose-600 text-white';

  const statusLabel = isApproved
    ? 'Qualidade Aprovada'
    : isWarning
    ? 'Atenção na Legibilidade'
    : 'Anexo Recusado';

  return (
    <div className={`rounded-lg border p-2.5 text-xs space-y-2 ${containerStyle}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold">
          {isApproved ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : isWarning ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          )}
          <span>{statusLabel}</span>
          {report.dimensions && (
            <span className="font-normal opacity-80 text-[11px]">
              ({report.dimensions.width}×{report.dimensions.height} px)
            </span>
          )}
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${statusBadgeStyle}`}
        >
          <Sparkles className="w-2.5 h-2.5" />
          {report.score}/100
        </span>
      </div>

      <p className="text-[11px] leading-snug opacity-95">{report.summaryMessage}</p>

      {!compact && report.checks.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {report.checks.map((check) => {
            const chipClass =
              check.severity === 'ok'
                ? 'bg-emerald-100/90 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                : check.severity === 'warning'
                ? 'bg-amber-100/90 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                : 'bg-rose-100/90 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800';
            return (
              <span
                key={check.code}
                title={check.detail}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${chipClass}`}
              >
                {check.severity === 'ok' ? '✓' : check.severity === 'warning' ? '!' : '✕'}{' '}
                {check.label}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface StoredQualityPillProps {
  status?: AttachmentQualityStatus;
  note?: string;
  label?: string;
}

export const StoredQualityPill: React.FC<StoredQualityPillProps> = ({
  status,
  note,
  label,
}) => {
  if (!status) return null;

  const isApproved = status === 'aprovado';
  const isWarning = status === 'aviso';

  const pillClass = isApproved
    ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-700'
    : isWarning
    ? 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-700'
    : 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-700';

  const statusText = isApproved
    ? 'Qualidade OK'
    : isWarning
    ? 'Qualidade Moderada'
    : 'Qualidade Insuficiente';

  return (
    <span
      title={note || statusText}
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold ${pillClass}`}
    >
      {isApproved ? (
        <CheckCircle2 className="w-3 h-3 shrink-0" />
      ) : isWarning ? (
        <AlertTriangle className="w-3 h-3 shrink-0" />
      ) : (
        <ShieldAlert className="w-3 h-3 shrink-0" />
      )}
      <span>{label ? `${label}: ${statusText}` : statusText}</span>
    </span>
  );
};
