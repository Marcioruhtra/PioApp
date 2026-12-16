import React, { useMemo } from 'react';
import { Check, CheckSquare, ClipboardCheck } from 'lucide-react';
import {
  EnrollmentReviewChecklistKey,
  EnrollmentReviewChecklistState,
  MemberEnrollmentRequest,
} from '../../types';
import { evaluateIdentityCardValidity, formatDateTimeAO } from '../../utils/date';

export const ENROLLMENT_CHECKLIST_ITEMS: Array<{
  key: EnrollmentReviewChecklistKey;
  label: string;
}> = [
  { key: 'bi_identidade', label: 'B.I. e Identificação conferidos' },
  { key: 'fotografia', label: 'Fotografia tipo passe conforme' },
  { key: 'categoria_idade', label: 'Idade e Categoria adequadas' },
  { key: 'encarregado_contactos', label: 'Contactos e emergência confirmados' },
];

export const countCompletedEnrollmentChecklist = (
  checklist?: EnrollmentReviewChecklistState
): number => {
  if (!checklist) return 0;
  return ENROLLMENT_CHECKLIST_ITEMS.filter((item) => Boolean(checklist[item.key])).length;
};

export const isEnrollmentChecklistComplete = (
  checklist?: EnrollmentReviewChecklistState
): boolean => countCompletedEnrollmentChecklist(checklist) === ENROLLMENT_CHECKLIST_ITEMS.length;

const computeAgeYears = (birthDateIso?: string, refDate?: Date): number | null => {
  if (!birthDateIso) return null;
  const parsed = new Date(`${birthDateIso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  const now = refDate || new Date();
  let age = now.getFullYear() - parsed.getFullYear();
  const monthDiff = now.getMonth() - parsed.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < parsed.getDate())) {
    age -= 1;
  }
  return age >= 0 ? age : null;
};

const CATEGORY_DISPLAY: Record<MemberEnrollmentRequest['category'], string> = {
  aspirante: 'Aspirante',
  embaixador: 'Embaixador',
  lider: 'Líder',
};

interface EnrollmentVerificationChecklistProps {
  request: MemberEnrollmentRequest;
  nowTick: Date;
  onToggleItem: (key: EnrollmentReviewChecklistKey, checked: boolean) => void;
  onToggleAll: (checked: boolean) => void;
  onFocusAttachment?: (slot: 'bi' | 'foto') => void;
  compact?: boolean;
}

export const EnrollmentVerificationChecklist: React.FC<EnrollmentVerificationChecklistProps> = ({
  request,
  nowTick,
  onToggleItem,
  onToggleAll,
  onFocusAttachment,
  compact = false,
}) => {
  const checklist = request.reviewChecklist || {};
  const completedCount = countCompletedEnrollmentChecklist(checklist);
  const allComplete = completedCount === ENROLLMENT_CHECKLIST_ITEMS.length;

  const hints = useMemo<Record<EnrollmentReviewChecklistKey, { text: string; warn?: boolean }>>(() => {
    const biVal = evaluateIdentityCardValidity(request.identityCardExpiryDate, nowTick);
    const biAttached = Boolean(request.biDocumentBase64);
    const photoAttached = Boolean(request.photoDocumentBase64);
    const age = computeAgeYears(request.birthDate, nowTick);

    return {
      bi_identidade: {
        text: `${request.identityCardNumber} · ${biAttached ? 'Anexo digital' : 'Presencial'}${
          biVal.isExpired ? ' · B.I. Expirado' : ''
        }`,
        warn: biVal.isExpired,
      },
      fotografia: {
        text: photoAttached ? 'Fotografia anexada' : 'Entrega presencial / sem anexo',
      },
      categoria_idade: {
        text: `${age !== null ? `${age} anos` : 'Idade n/d'} · ${
          CATEGORY_DISPLAY[request.category] || request.category
        }`,
      },
      encarregado_contactos: {
        text: `${request.phone}${
          request.emergencyContact?.name
            ? ` · Emerg.: ${request.emergencyContact.name}`
            : ' · Contacto Próprio'
        }`,
      },
    };
  }, [request, nowTick]);

  return (
    <div
      className={`rounded-xl border transition-colors ${
        allComplete
          ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800'
          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
      } ${compact ? 'p-3 space-y-2' : 'p-3.5 space-y-2.5'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 dark:text-white">
          <ClipboardCheck
            className={`w-4 h-4 shrink-0 ${
              allComplete
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-blue-900 dark:text-blue-400'
            }`}
          />
          <span>Checklist Rápida de Conferência</span>
          <span
            className={`ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums border ${
              allComplete
                ? 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-900/60 dark:text-emerald-200 dark:border-emerald-700'
                : 'bg-white text-slate-700 border-slate-300 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-600'
            }`}
          >
            {completedCount}/{ENROLLMENT_CHECKLIST_ITEMS.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onToggleAll(!allComplete)}
          className="px-2.5 py-1 rounded text-[11px] font-bold border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <CheckSquare className="w-3 h-3" />
          <span>{allComplete ? 'Desmarcar todos' : 'Marcar todos'}</span>
        </button>
      </div>

      <div className={`grid gap-1.5 ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
        {ENROLLMENT_CHECKLIST_ITEMS.map((item) => {
          const checked = Boolean(checklist[item.key]);
          const hint = hints[item.key];
          const canFocusAttachment =
            onFocusAttachment && (item.key === 'bi_identidade' || item.key === 'fotografia');

          return (
            <div
              key={item.key}
              className={`p-2 rounded-lg border flex items-start justify-between gap-2 transition-colors ${
                checked
                  ? 'bg-white dark:bg-slate-900/90 border-emerald-300 dark:border-emerald-700'
                  : 'bg-white/90 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700'
              }`}
            >
              <label className="flex items-start gap-2 flex-1 min-w-0 cursor-pointer">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => onToggleItem(item.key, !checked)}
                  className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    checked
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'bg-white dark:bg-slate-800 border-slate-400 dark:border-slate-500 text-transparent hover:border-blue-700'
                  }`}
                >
                  <Check className="w-3 h-3" />
                </button>
                <span
                  onClick={() => onToggleItem(item.key, !checked)}
                  className="min-w-0 flex-1"
                >
                  <span
                    className={`block text-[11px] font-bold leading-tight ${
                      checked
                        ? 'text-emerald-950 dark:text-emerald-200'
                        : 'text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {item.label}
                  </span>
                  <span
                    className={`block text-[10px] leading-tight mt-0.5 truncate ${
                      hint.warn
                        ? 'font-bold text-rose-700 dark:text-rose-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {hint.text}
                  </span>
                </span>
              </label>

              {canFocusAttachment && (
                <button
                  type="button"
                  onClick={() =>
                    onFocusAttachment(item.key === 'bi_identidade' ? 'bi' : 'foto')
                  }
                  className="text-[10px] font-bold text-blue-800 dark:text-blue-400 hover:underline shrink-0 cursor-pointer"
                >
                  Ver
                </button>
              )}
            </div>
          );
        })}
      </div>

      {checklist.updatedByName && checklist.updatedAt && (
        <p className="text-[10px] text-slate-500 dark:text-slate-400">
          Conferido por <strong>{checklist.updatedByName}</strong> em{' '}
          {formatDateTimeAO(checklist.updatedAt)}
        </p>
      )}
    </div>
  );
};
