/**
 * Utilitários de Data e Hora adaptados para Angola (Africa/Luanda, UTC+01:00, DD/MM/AAAA)
 */

export const ANGOLA_TIMEZONE = 'Africa/Luanda';
export const ANGOLA_UTC_OFFSET_MINUTES = 60; // WAT (UTC+01:00) durante todo o ano

export interface AngolaDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  isoDate: string; // AAAA-MM-DD
  timeHHMM: string; // HH:mm
}

let cachedLuandaFormatter: Intl.DateTimeFormat | null = null;

function getLuandaFormatter(): Intl.DateTimeFormat | null {
  if (cachedLuandaFormatter) return cachedLuandaFormatter;
  try {
    cachedLuandaFormatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: ANGOLA_TIMEZONE,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    return cachedLuandaFormatter;
  } catch {
    return null;
  }
}

/**
 * Converte qualquer data/timestamp para os componentes exatos no fuso horário local de Angola (Africa/Luanda).
 * Datas puras ISO (AAAA-MM-DD) são preservadas sem deslocamento de fuso horário.
 */
export function getAngolaDateParts(
  dateStringOrTimestamp?: string | number | Date | null
): AngolaDateParts | null {
  if (dateStringOrTimestamp === undefined || dateStringOrTimestamp === null || dateStringOrTimestamp === '') {
    return null;
  }

  if (typeof dateStringOrTimestamp === 'string') {
    const isoDateMatch = dateStringOrTimestamp.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoDateMatch) {
      const year = Number(isoDateMatch[1]);
      const month = Number(isoDateMatch[2]);
      const day = Number(isoDateMatch[3]);
      return {
        year,
        month,
        day,
        hour: 0,
        minute: 0,
        second: 0,
        isoDate: `${isoDateMatch[1]}-${isoDateMatch[2]}-${isoDateMatch[3]}`,
        timeHHMM: '00:00',
      };
    }
  }

  const d = dateStringOrTimestamp instanceof Date ? dateStringOrTimestamp : new Date(dateStringOrTimestamp);
  if (isNaN(d.getTime())) return null;

  const formatter = getLuandaFormatter();
  if (formatter) {
    try {
      const parts = formatter.formatToParts(d);
      const map: Record<string, string> = {};
      for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = p.value;
      }
      const year = Number(map.year);
      const month = Number(map.month);
      const day = Number(map.day);
      const hour = Number(map.hour) % 24;
      const minute = Number(map.minute);
      const second = Number(map.second);
      if ([year, month, day, hour, minute, second].every((n) => !Number.isNaN(n))) {
        return {
          year,
          month,
          day,
          hour,
          minute,
          second,
          isoDate: `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
          timeHHMM: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
        };
      }
    } catch {
      // Fallback para cálculo exato UTC+1 abaixo
    }
  }

  const shifted = new Date(d.getTime() + ANGOLA_UTC_OFFSET_MINUTES * 60_000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const second = shifted.getUTCSeconds();

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    isoDate: `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    timeHHMM: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}

export function getAngolaCurrentYear(referenceDate: Date = new Date()): number {
  return getAngolaDateParts(referenceDate)?.year ?? new Date().getUTCFullYear();
}

export function getAngolaCurrentMonth(referenceDate: Date = new Date()): number {
  return getAngolaDateParts(referenceDate)?.month ?? new Date().getUTCMonth() + 1;
}

export function formatDateAO(dateStringOrTimestamp?: string | number | Date | null): string {
  if (!dateStringOrTimestamp) return '-';

  try {
    const parts = getAngolaDateParts(dateStringOrTimestamp);
    if (!parts) return String(dateStringOrTimestamp);

    const day = String(parts.day).padStart(2, '0');
    const month = String(parts.month).padStart(2, '0');
    return `${day}/${month}/${parts.year}`;
  } catch {
    return String(dateStringOrTimestamp);
  }
}

export function formatDateTimeAO(dateStringOrTimestamp?: string | number | Date | null): string {
  if (!dateStringOrTimestamp) return '-';

  try {
    const parts = getAngolaDateParts(dateStringOrTimestamp);
    if (!parts) return String(dateStringOrTimestamp);

    const day = String(parts.day).padStart(2, '0');
    const month = String(parts.month).padStart(2, '0');
    return `${day}/${month}/${parts.year} às ${parts.timeHHMM}`;
  } catch {
    return String(dateStringOrTimestamp);
  }
}

export function formatTimeAO(dateStringOrTimestamp?: string | number | Date | null): string {
  if (!dateStringOrTimestamp) return '-';
  try {
    const parts = getAngolaDateParts(dateStringOrTimestamp);
    return parts ? parts.timeHHMM : String(dateStringOrTimestamp);
  } catch {
    return String(dateStringOrTimestamp);
  }
}

export function getTodayISODate(referenceDate: Date = new Date()): string {
  const parts = getAngolaDateParts(referenceDate);
  if (parts) return parts.isoDate;
  const shifted = new Date(Date.now() + ANGOLA_UTC_OFFSET_MINUTES * 60_000);
  return shifted.toISOString().slice(0, 10);
}

export function getNowAngolaTimeString(referenceDate: Date = new Date()): string {
  const parts = getAngolaDateParts(referenceDate);
  if (parts) return parts.timeHHMM;
  const shifted = new Date(Date.now() + ANGOLA_UTC_OFFSET_MINUTES * 60_000);
  return shifted.toISOString().slice(11, 16);
}

export function getNowISOString(): string {
  return new Date().toISOString();
}

/**
 * Converte data (AAAA-MM-DD) e hora (HH:mm) interpretadas explicitamente no fuso horário de Angola (UTC+01:00)
 * para um objeto Date (instante exato UTC).
 */
export function parseAngolaDateTime(
  dateStr?: string,
  timeStr?: string,
  defaultTime: string = '00:00',
  defaultSeconds: number = 0
): Date | null {
  const cleanDate = String(dateStr || '').trim();
  if (!cleanDate) return null;

  const dateMatch = cleanDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dateMatch) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const checkDate = new Date(Date.UTC(year, month - 1, day));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day
  ) {
    return null;
  }

  const cleanTime = String(timeStr || '').trim() || defaultTime;
  const timeMatch = cleanTime.match(/^(\d{2}):(\d{2})$/);
  if (!timeMatch) return null;

  const hours = Number(timeMatch[1]);
  const minutes = Number(timeMatch[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;

  const utcMs = Date.UTC(year, month - 1, day, hours - 1, minutes, defaultSeconds, 0);
  const parsed = new Date(utcMs);
  return isNaN(parsed.getTime()) ? null : parsed;
}

export function getMonthNamePT(monthNumber: number): string {
  const months = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];
  return months[monthNumber - 1] || `Mês ${monthNumber}`;
}

/**
 * Gera automaticamente o Número de Matrícula do membro segundo o padrão oficial:
 * EBX-XXXMMAA
 */
export function generateManualNumber(identityCardNumber: string, birthDate: string): string {
  const cleanBI = (identityCardNumber || '').trim().replace(/\s+/g, '').toUpperCase();
  const last3BI = cleanBI.length >= 3 ? cleanBI.slice(-3) : cleanBI.padEnd(3, '0').slice(-3);

  let mm = '01';
  let aa = '00';

  if (birthDate) {
    const parts = birthDate.split('-');
    if (parts.length === 3) {
      const year = parts[0];
      const month = parts[1];
      mm = month.padStart(2, '0');
      aa = year.length >= 2 ? year.slice(-2) : '00';
    }
  }

  return `EBX-${last3BI}${mm}${aa}`;
}

/**
 * Calcula a idade exata em anos a partir de uma data ISO (AAAA-MM-DD), considerando a data local de Angola.
 */
export function calculateAgeYears(birthDateStr?: string, referenceDate: Date = new Date()): number | null {
  if (!birthDateStr) return null;
  const parts = birthDateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => isNaN(n))) return null;

  const [birthYear, birthMonth, birthDay] = parts;
  if (birthYear < 1900 || birthMonth < 1 || birthMonth > 12 || birthDay < 1 || birthDay > 31) {
    return null;
  }

  const refParts = getAngolaDateParts(referenceDate);
  if (!refParts) return null;

  let age = refParts.year - birthYear;
  if (refParts.month < birthMonth || (refParts.month === birthMonth && refParts.day < birthDay)) {
    age -= 1;
  }

  return age >= 0 ? age : null;
}

export type IdentityCardValidityStatus = 'valido' | 'a_expirar' | 'expirado' | 'nao_informada';

export interface IdentityCardValidityResult {
  status: IdentityCardValidityStatus;
  isExpired: boolean;
  isExpiringSoon: boolean;
  daysRemaining: number | null;
  label: string;
}

function parseISODateParts(dateStr?: string): { year: number; month: number; day: number } | null {
  if (!dateStr) return null;
  const match = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/**
 * Avalia o estado de validade do Bilhete de Identidade (B.I.) comparando com a data atual de Angola.
 */
export function evaluateIdentityCardValidity(
  expiryDate?: string,
  referenceDate: Date = new Date()
): IdentityCardValidityResult {
  const parts = parseISODateParts(expiryDate);
  if (!parts) {
    return {
      status: 'nao_informada',
      isExpired: false,
      isExpiringSoon: false,
      daysRemaining: null,
      label: 'Não informada',
    };
  }

  const refParts = getAngolaDateParts(referenceDate);
  const expiryUTC = Date.UTC(parts.year, parts.month - 1, parts.day);
  const todayUTC = refParts
    ? Date.UTC(refParts.year, refParts.month - 1, refParts.day)
    : Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth(), referenceDate.getUTCDate());
  const daysRemaining = Math.round((expiryUTC - todayUTC) / 86400000);

  if (daysRemaining < 0) {
    return {
      status: 'expirado',
      isExpired: true,
      isExpiringSoon: false,
      daysRemaining,
      label: 'B.I. Expirado',
    };
  }

  if (daysRemaining === 0) {
    return {
      status: 'a_expirar',
      isExpired: false,
      isExpiringSoon: true,
      daysRemaining: 0,
      label: 'Expira hoje',
    };
  }

  if (daysRemaining <= 30) {
    return {
      status: 'a_expirar',
      isExpired: false,
      isExpiringSoon: true,
      daysRemaining,
      label: daysRemaining === 1 ? 'Expira amanhã' : `Expira em ${daysRemaining} dias`,
    };
  }

  return {
    status: 'valido',
    isExpired: false,
    isExpiringSoon: false,
    daysRemaining,
    label: 'Válido',
  };
}

const WEEKDAY_NAMES_PT = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
  'Domingo',
];

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export interface WeeklyBirthdayEntry<T extends { birthDate: string; fullName: string }> {
  member: T;
  birthdayDateISO: string;
  dayOfWeekIndex: number; // 0 = Segunda .. 6 = Domingo
  weekdayLabel: string;
  dayMonthLabel: string;
  isToday: boolean;
  turningAge: number | null;
}

export function getCurrentWeekWindow(referenceDate: Date = new Date()): {
  start: Date;
  end: Date;
  startLabel: string;
  endLabel: string;
  days: Array<{ date: Date; iso: string; year: number; month: number; day: number; dayOfWeekIndex: number; weekdayLabel: string; dayMonthLabel: string; isToday: boolean }>;
} {
  const refParts = getAngolaDateParts(referenceDate) ?? {
    year: referenceDate.getUTCFullYear(),
    month: referenceDate.getUTCMonth() + 1,
    day: referenceDate.getUTCDate(),
    hour: 12,
    minute: 0,
    second: 0,
    isoDate: '',
    timeHHMM: '12:00',
  };

  const refCalendarUTC = new Date(Date.UTC(refParts.year, refParts.month - 1, refParts.day));
  const offsetFromMonday = (refCalendarUTC.getUTCDay() + 6) % 7;
  const startUTC = new Date(Date.UTC(refParts.year, refParts.month - 1, refParts.day - offsetFromMonday));
  const endUTC = new Date(Date.UTC(startUTC.getUTCFullYear(), startUTC.getUTCMonth(), startUTC.getUTCDate() + 6));

  const days = Array.from({ length: 7 }, (_, i) => {
    const dUTC = new Date(Date.UTC(startUTC.getUTCFullYear(), startUTC.getUTCMonth(), startUTC.getUTCDate() + i));
    const y = dUTC.getUTCFullYear();
    const m = dUTC.getUTCMonth() + 1;
    const day = dUTC.getUTCDate();
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayMonthLabel = `${String(day).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
    return {
      // Âncora ao meio-dia UTC (13:00 Angola) para manter consistência visual caso seja lido como Date
      date: new Date(Date.UTC(y, m - 1, day, 12, 0, 0)),
      iso,
      year: y,
      month: m,
      day,
      dayOfWeekIndex: i,
      weekdayLabel: WEEKDAY_NAMES_PT[i],
      dayMonthLabel,
      isToday: y === refParts.year && m === refParts.month && day === refParts.day,
    };
  });

  return {
    start: startUTC,
    end: endUTC,
    startLabel: days[0].dayMonthLabel,
    endLabel: days[6].dayMonthLabel,
    days,
  };
}

/**
 * Retorna os membros (ativos/inativos, excluindo arquivados e transferidos) que fazem aniversário na semana atual (Segunda a Domingo) em Angola.
 */
export function getWeeklyBirthdayMembers<
  T extends { birthDate: string; fullName: string; status?: string }
>(members: T[], referenceDate: Date = new Date()): WeeklyBirthdayEntry<T>[] {
  const week = getCurrentWeekWindow(referenceDate);
  const results: WeeklyBirthdayEntry<T>[] = [];

  for (const member of members || []) {
    if (!member) continue;
    if (member.status === 'arquivado' || member.status === 'transferido') continue;

    const birth = parseISODateParts(member.birthDate);
    if (!birth) continue;

    const matchedDay = week.days.find((wd) => {
      if (wd.month === birth.month && wd.day === birth.day) return true;
      if (birth.month === 2 && birth.day === 29 && !isLeapYear(wd.year)) {
        return wd.month === 2 && wd.day === 28;
      }
      return false;
    });

    if (matchedDay) {
      const turningAge = matchedDay.year - birth.year;
      results.push({
        member,
        birthdayDateISO: matchedDay.iso,
        dayOfWeekIndex: matchedDay.dayOfWeekIndex,
        weekdayLabel: matchedDay.weekdayLabel,
        dayMonthLabel: matchedDay.dayMonthLabel,
        isToday: matchedDay.isToday,
        turningAge: turningAge >= 0 ? turningAge : null,
      });
    }
  }

  return results.sort((a, b) => {
    if (a.dayOfWeekIndex !== b.dayOfWeekIndex) {
      return a.dayOfWeekIndex - b.dayOfWeekIndex;
    }
    return String(a.member.fullName || '').localeCompare(String(b.member.fullName || ''), 'pt');
  });
}

/**
 * Retorna os membros (não arquivados nem transferidos) cujo Bilhete de Identidade (B.I.) já expirou.
 */
export function getExpiredIdentityCardMembers<
  T extends { identityCardExpiryDate?: string; fullName: string; status?: string }
>(members: T[], referenceDate: Date = new Date()): Array<{ member: T; validity: IdentityCardValidityResult }> {
  const expired: Array<{ member: T; validity: IdentityCardValidityResult }> = [];
  for (const member of members || []) {
    if (!member) continue;
    if (member.status === 'arquivado' || member.status === 'transferido') continue;
    const validity = evaluateIdentityCardValidity(member.identityCardExpiryDate, referenceDate);
    if (validity.isExpired) {
      expired.push({ member, validity });
    }
  }
  return expired.sort((a, b) => {
    const da = a.validity.daysRemaining ?? 0;
    const db = b.validity.daysRemaining ?? 0;
    if (da !== db) return da - db;
    return String(a.member.fullName || '').localeCompare(String(b.member.fullName || ''), 'pt');
  });
}

/**
 * Retorna os membros (não arquivados nem transferidos) cujo Bilhete de Identidade (B.I.)
 * expira dentro dos próximos N dias (predefinição: 30 dias).
 */
export function getExpiringIdentityCardMembers<
  T extends { identityCardExpiryDate?: string; fullName: string; status?: string }
>(
  members: T[],
  referenceDate: Date = new Date(),
  withinDays: number = 30
): Array<{ member: T; validity: IdentityCardValidityResult }> {
  const expiring: Array<{ member: T; validity: IdentityCardValidityResult }> = [];
  for (const member of members || []) {
    if (!member) continue;
    if (member.status === 'arquivado' || member.status === 'transferido') continue;
    const validity = evaluateIdentityCardValidity(member.identityCardExpiryDate, referenceDate);
    if (
      !validity.isExpired &&
      validity.daysRemaining !== null &&
      validity.daysRemaining >= 0 &&
      validity.daysRemaining <= withinDays
    ) {
      expiring.push({ member, validity });
    }
  }
  return expiring.sort((a, b) => {
    const da = a.validity.daysRemaining ?? 0;
    const db = b.validity.daysRemaining ?? 0;
    if (da !== db) return da - db;
    return String(a.member.fullName || '').localeCompare(String(b.member.fullName || ''), 'pt');
  });
}
