import React from 'react';
import {
  COUNTRY_PHONE_PREFIXES,
  DEFAULT_PHONE_PREFIX,
  formatPhoneWithPrefix,
  splitPhonePrefix,
} from '../../utils/phone';

interface PhonePrefixInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  className?: string;
  selectClassName?: string;
  inputClassName?: string;
  id?: string;
  ariaLabelPrefix?: string;
}

export const PhonePrefixInput: React.FC<PhonePrefixInputProps> = ({
  value,
  onChange,
  disabled = false,
  required = false,
  placeholder = '923 000 000',
  className = '',
  selectClassName = '',
  inputClassName = '',
  id,
  ariaLabelPrefix = 'Telefone',
}) => {
  const { prefix, localNumber } = splitPhonePrefix(value);

  const handlePrefixChange = (nextPrefix: string) => {
    const cleanPrefix = nextPrefix || DEFAULT_PHONE_PREFIX;
    if (!localNumber.trim()) {
      onChange('');
      return;
    }
    onChange(formatPhoneWithPrefix(cleanPrefix, localNumber));
  };

  const handleNumberChange = (nextLocal: string) => {
    const trimmed = nextLocal.trim();
    if (!trimmed) {
      onChange('');
      return;
    }
    if (trimmed.startsWith('+')) {
      const parsed = splitPhonePrefix(trimmed);
      onChange(formatPhoneWithPrefix(parsed.prefix, parsed.localNumber));
      return;
    }
    onChange(formatPhoneWithPrefix(prefix, nextLocal));
  };

  return (
    <div className={`flex items-stretch gap-2 ${className}`}>
      <select
        aria-label={`Prefixo internacional - ${ariaLabelPrefix}`}
        value={prefix}
        disabled={disabled}
        onChange={(e) => handlePrefixChange(e.target.value)}
        className={`w-[122px] shrink-0 px-2.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60 disabled:cursor-not-allowed ${selectClassName}`}
      >
        {COUNTRY_PHONE_PREFIXES.map((country) => (
          <option key={country.code} value={country.code}>
            {country.country} {country.code}
          </option>
        ))}
      </select>

      <input
        id={id}
        type="tel"
        required={required}
        disabled={disabled}
        value={localNumber}
        onChange={(e) => handleNumberChange(e.target.value)}
        placeholder={placeholder}
        aria-label={`Número - ${ariaLabelPrefix}`}
        className={`flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60 disabled:cursor-not-allowed ${inputClassName}`}
      />
    </div>
  );
};
