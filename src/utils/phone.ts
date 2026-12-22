export interface CountryPhonePrefix {
  code: string;
  country: string;
  label: string;
  flag: string;
}

export const COUNTRY_PHONE_PREFIXES: CountryPhonePrefix[] = [
  { code: '+244', country: 'AO', label: 'Angola', flag: '🇦🇴' },
  { code: '+351', country: 'PT', label: 'Portugal', flag: '🇵🇹' },
  { code: '+55', country: 'BR', label: 'Brasil', flag: '🇧🇷' },
  { code: '+258', country: 'MZ', label: 'Moçambique', flag: '🇲🇿' },
  { code: '+238', country: 'CV', label: 'Cabo Verde', flag: '🇨🇻' },
  { code: '+239', country: 'ST', label: 'São Tomé e Príncipe', flag: 'ST' },
  { code: '+27', country: 'ZA', label: 'África do Sul', flag: '🇿🇦' },
  { code: '+33', country: 'FR', label: 'França', flag: '🇫🇷' },
  { code: '+34', country: 'ES', label: 'Espanha', flag: '🇪🇸' },
  { code: '+44', country: 'GB', label: 'Reino Unido', flag: '🇬🇧' },
  { code: '+1', country: 'US', label: 'EUA / Canadá', flag: '🇺🇸' },
];

export const DEFAULT_PHONE_PREFIX = '+244';

// Prefixes sorted longest-first so "+244" / "+351" match before "+1" / "+27"
const SORTED_PREFIX_CODES = [...COUNTRY_PHONE_PREFIXES]
  .map((item) => item.code)
  .sort((a, b) => b.length - a.length);

/**
 * Splits a stored phone string into its international prefix and local number.
 * Defaults to Angola (+244) when no known prefix is present.
 */
export function splitPhonePrefix(phone?: string): { prefix: string; localNumber: string } {
  const raw = String(phone || '').trim();
  if (!raw) {
    return { prefix: DEFAULT_PHONE_PREFIX, localNumber: '' };
  }

  // Normalize leading "00" international access code to "+"
  const normalizedStart = raw.startsWith('00') ? `+${raw.slice(2)}` : raw;

  for (const code of SORTED_PREFIX_CODES) {
    if (normalizedStart.startsWith(code)) {
      const rest = normalizedStart.slice(code.length).trim();
      return { prefix: code, localNumber: rest };
    }
    const digitsOnlyCode = code.slice(1);
    // Match values saved without "+" like "244 923 000 111" or "244923000111"
    if (
      normalizedStart.startsWith(`${digitsOnlyCode} `) ||
      (digitsOnlyCode.length >= 2 &&
        normalizedStart.replace(/\D/g, '').startsWith(digitsOnlyCode) &&
        normalizedStart.replace(/\D/g, '').length >= digitsOnlyCode.length + 9 &&
        !normalizedStart.startsWith('+'))
    ) {
      const withoutSpaces = normalizedStart.replace(/\D/g, '');
      const localDigits = withoutSpaces.slice(digitsOnlyCode.length);
      return { prefix: code, localNumber: localDigits };
    }
  }

  return { prefix: DEFAULT_PHONE_PREFIX, localNumber: raw };
}

/**
 * Formats prefix + local number into a single stored string.
 * Returns empty string when the local number is blank so optional phones stay empty.
 */
export function formatPhoneWithPrefix(prefix: string, localNumber: string): string {
  const cleanLocal = String(localNumber || '').trim();
  if (!cleanLocal) return '';

  const cleanPrefix = String(prefix || DEFAULT_PHONE_PREFIX).trim() || DEFAULT_PHONE_PREFIX;
  if (cleanLocal.startsWith('+')) {
    return cleanLocal;
  }

  return `${cleanPrefix} ${cleanLocal}`;
}

/**
 * Extracts canonical international digits for comparison.
 * - Removes spaces, dashes, parentheses, dots and other non-digits.
 * - Converts leading "00" international prefix to standard digits without "00".
 * - For 9-digit local Angolan numbers (starting with 9 or 2), prepends "244".
 */
export function normalizePhoneForComparison(phone?: string): string {
  const raw = String(phone || '').trim();
  if (!raw) return '';

  const hasExplicitPlus = raw.startsWith('+');
  let digits = raw.replace(/\D/g, '');
  if (!digits) return '';

  const hasExplicitDoubleZero = !hasExplicitPlus && digits.startsWith('00') && digits.length > 9;
  if (hasExplicitDoubleZero) {
    digits = digits.slice(2);
  }

  // Only infer Angola (+244) when no explicit international prefix was written
  if (!hasExplicitPlus && !hasExplicitDoubleZero && digits.length === 9 && (digits.startsWith('9') || digits.startsWith('2'))) {
    digits = `244${digits}`;
  }

  return digits;
}

/**
 * Smart equivalence check for phone numbers.
 * - "+244 923 000 111" matches "923 000 111", "923000111", "00244923000111", and "244923000111".
 * - "+351 912 345 678" matches "00351912345678" and "+351912345678".
 * - "+244 923 000 111" does NOT match "+351 923 000 111".
 */
export function arePhonesEquivalent(a?: string, b?: string): boolean {
  const normA = normalizePhoneForComparison(a);
  const normB = normalizePhoneForComparison(b);

  if (normA.length < 6 || normB.length < 6) {
    return false;
  }

  return normA === normB;
}

/**
 * Builds a normalized `tel:` href from any stored phone number.
 * Returns null if the number does not contain at least 6 digits.
 */
export function buildTelHref(phone?: string): string | null {
  const digits = normalizePhoneForComparison(phone);
  if (digits.length < 6) return null;
  return `tel:+${digits}`;
}

/**
 * Builds a WhatsApp (`https://wa.me/...`) href from any stored phone number.
 * Returns null if the number does not contain at least 6 digits.
 */
export function buildWhatsAppHref(phone?: string, message?: string): string | null {
  const digits = normalizePhoneForComparison(phone);
  if (digits.length < 6) return null;
  const query = message && message.trim() ? `?text=${encodeURIComponent(message.trim())}` : '';
  return `https://wa.me/${digits}${query}`;
}

export interface DuplicateActivePhoneGroup<T extends { id: string; phone?: string; status?: string }> {
  normalizedPhone: string;
  displayPhone: string;
  members: T[];
}

/**
 * Groups active members that share an equivalent primary phone number
 * (comparing with or without international prefix) so staff can fix data collisions.
 */
export function findDuplicateActivePhoneGroups<
  T extends { id: string; phone?: string; status?: string }
>(members: T[] | undefined): DuplicateActivePhoneGroup<T>[] {
  if (!Array.isArray(members) || members.length === 0) return [];
  const buckets = new Map<string, DuplicateActivePhoneGroup<T>>();

  for (const m of members) {
    if (!m || m.status !== 'ativo') continue;
    const norm = normalizePhoneForComparison(m.phone);
    if (norm.length < 6) continue;
    const existing = buckets.get(norm);
    if (existing) {
      if (!existing.members.some((item) => item.id === m.id)) {
        existing.members.push(m);
      }
    } else {
      buckets.set(norm, {
        normalizedPhone: norm,
        displayPhone: String(m.phone || '').trim() || `+${norm}`,
        members: [m],
      });
    }
  }

  return Array.from(buckets.values()).filter((group) => group.members.length >= 2);
}

