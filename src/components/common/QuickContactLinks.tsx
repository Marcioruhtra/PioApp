import React from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { buildTelHref, buildWhatsAppHref } from '../../utils/phone';

interface QuickContactLinksProps {
  phone?: string;
  contactName?: string;
  whatsappMessage?: string;
  size?: 'xs' | 'sm';
  showLabels?: boolean;
  className?: string;
}

/**
 * Compact quick-action links for calling or opening a WhatsApp chat using
 * the normalized international phone prefix stored on the member record.
 */
export const QuickContactLinks: React.FC<QuickContactLinksProps> = ({
  phone,
  contactName,
  whatsappMessage,
  size = 'xs',
  showLabels = false,
  className = '',
}) => {
  const telHref = buildTelHref(phone);
  const waHref = buildWhatsAppHref(phone, whatsappMessage);

  if (!telHref && !waHref) return null;

  const pad = showLabels
    ? size === 'sm'
      ? 'px-2 py-1 text-[11px]'
      : 'px-1.5 py-0.5 text-[10px]'
    : size === 'sm'
    ? 'p-1.5'
    : 'p-1';
  const iconSize = size === 'sm' ? 'w-3.5 h-3.5' : 'w-3 h-3';

  return (
    <span className={`inline-flex items-center gap-1 shrink-0 ${className}`}>
      {telHref && (
        <a
          href={telHref}
          onClick={(e) => e.stopPropagation()}
          title={`Ligar para ${contactName || phone}`}
          aria-label={`Ligar para ${contactName || phone}`}
          className={`inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-blue-50 dark:bg-slate-800 dark:hover:bg-blue-950/60 text-slate-600 hover:text-blue-800 dark:text-slate-300 dark:hover:text-blue-300 font-semibold transition-colors ${pad}`}
        >
          <Phone className={iconSize} />
          {showLabels && <span>Ligar</span>}
        </a>
      )}
      {waHref && (
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          title={`Enviar WhatsApp para ${contactName || phone}`}
          aria-label={`Enviar WhatsApp para ${contactName || phone}`}
          className={`inline-flex items-center gap-1 rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 hover:text-emerald-900 dark:text-emerald-300 dark:hover:text-emerald-200 font-semibold transition-colors ${pad}`}
        >
          <MessageCircle className={iconSize} />
          {showLabels && <span>WhatsApp</span>}
        </a>
      )}
    </span>
  );
};
