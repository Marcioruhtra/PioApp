import React from 'react';

interface OfficialDocumentBannerProps {
  label: string;
  value: string;
  isMono?: boolean;
  accentColorClass?: string;
  compact?: boolean;
}

export const OfficialDocumentBanner: React.FC<OfficialDocumentBannerProps> = ({
  label,
  value,
  isMono = true,
  accentColorClass = "bg-slate-900 text-white",
  compact = false,
}) => {
  return (
    <div
      className={`${accentColorClass} ${
        compact ? 'px-3 py-1.5 text-[11px] mb-2' : 'px-4 py-2 text-xs sm:text-sm mb-4'
      } rounded-xs flex justify-between items-center font-bold uppercase tracking-wide`}
    >
      <span className="text-slate-200">{label}</span>
      <span className={`${isMono ? 'font-mono' : ''} text-white ${compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'}`}>
        {value}
      </span>
    </div>
  );
};
