import {
  AccountSplitConfig,
  ClubSettings,
  ExpenseRequest,
  FeeDefinition,
  Member,
  MemberQuotaExemption,
  ModuleName,
  MonthlyClosing,
  MonthlyClosingAccountSnapshot,
  PaymentMethod,
  PaymentProofReport,
  PaymentReceipt,
  PermissionAction,
  QuotaAgreementFrequency,
  QuotaConfig,
  QuotaDebtWaiver,
  QuotaExemptionKind,
  QuotaInstallment,
  QuotaPaymentAgreement,
  ReceiptSplitAllocation,
  RoleType,
  TreasuryAccount,
  TreasuryAccountTransfer,
} from '../types';
import { ROLE_PERMISSIONS_MATRIX, hasPermission } from './permissionService';
import { getAngolaCurrentYear, getTodayISODate } from '../utils/date';

export { getTodayISODate };

export type MemberQuotaStatus = 'regularizado' | 'parcial' | 'em_atraso' | 'antecipado';

export interface MemberQuotaSummary {
  member: Member;
  unitQuotaInCents: number;
  frequency: QuotaConfig['frequency'];
  effectiveStartDate: string;
  periodsCharged: number;
  grossDueInCents: number;
  totalWaivedInCents: number;
  totalExemptionDiscountInCents: number;
  totalDueInCents: number;
  totalPaidInCents: number;
  balanceDueInCents: number;
  creditInCents: number;
  paidPeriodsEquivalent: number;
  remainingPeriods: number;
  progressPercent: number;
  status: MemberQuotaStatus;
  quotaReceipts: PaymentReceipt[];
  quotaWaivers: QuotaDebtWaiver[];
  quotaExemptions: MemberQuotaExemption[];
  activeExemption?: MemberQuotaExemption | null;
  lastPaymentDate?: string;
  lastWaiverDate?: string;
}

export interface ClubQuotaTotals {
  totalMembers: number;
  totalGrossDueInCents: number;
  totalWaivedInCents: number;
  totalExemptionDiscountInCents: number;
  totalDueInCents: number;
  totalPaidInCents: number;
  totalBalanceDueInCents: number;
  totalCreditInCents: number;
  regularizedCount: number;
  partialCount: number;
  overdueCount: number;
  inDebtCount: number;
  complianceRatePercent: number;
}

const MS_PER_DAY = 86_400_000;
export const DEFAULT_SUNDAY_QUOTA_CENTS = 50_000; // 500,00 Kz por domingo
export const DEFAULT_QUOTA_FEE_ID = 'FEE-QUOTA-DOMINGO';

/**
 * Analisa uma data ISO (YYYY-MM-DD ou timestamp ISO) como data de calendário UTC pura,
 * evitando desvios de fuso horário local.
 */
export function parseISOCalendarDateUTC(dateStr?: string): Date | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    return null;
  }
  return d;
}

export function formatCalendarDateISO(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addCalendarDaysISO(dateStr: string, days: number): string {
  const parsed = parseISOCalendarDateUTC(dateStr);
  if (!parsed) return dateStr;
  return formatCalendarDateISO(new Date(parsed.getTime() + days * MS_PER_DAY));
}

export function getFirstDayOfNextMonthISO(dateStr: string): string {
  const parsed = parseISOCalendarDateUTC(dateStr);
  if (!parsed) return dateStr;
  const nextMonth = new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth() + 1, 1));
  return formatCalendarDateISO(nextMonth);
}

/**
 * Calcula a nova data de início de contagem de quotas após uma limpeza da nuvem,
 * garantindo que os períodos já liquidados/transportados até à data da limpeza não voltem a ser cobrados.
 */
export function advanceCycleStartDateAfterCleanup(
  config: QuotaConfig,
  cleanupDateStr: string = getTodayISODate()
): string {
  const nextStart =
    config.frequency === 'mensal'
      ? getFirstDayOfNextMonthISO(cleanupDateStr)
      : addCalendarDaysISO(cleanupDateStr, 1);

  const currentStartParsed = parseISOCalendarDateUTC(config.cycleStartDate);
  const nextStartParsed = parseISOCalendarDateUTC(nextStart);
  if (currentStartParsed && nextStartParsed && currentStartParsed.getTime() > nextStartParsed.getTime()) {
    return formatCalendarDateISO(currentStartParsed);
  }
  return nextStart;
}

/**
 * Conta exatamente quantos domingos existem entre startDateStr e endDateStr (ambos inclusivos).
 * Cada domingo representa um dia regular de atividade onde a Quota do clube é cobrada.
 */
export function countChargeableSundays(startDateStr: string, endDateStr: string): number {
  const start = parseISOCalendarDateUTC(startDateStr);
  const end = parseISOCalendarDateUTC(endDateStr);
  if (!start || !end) return 0;

  const startMs = start.getTime();
  const endMs = end.getTime();
  if (startMs > endMs) return 0;

  const dayOfWeek = start.getUTCDay(); // 0 = Domingo
  const daysToFirstSunday = (7 - dayOfWeek) % 7;
  const firstSundayMs = startMs + daysToFirstSunday * MS_PER_DAY;
  if (firstSundayMs > endMs) return 0;

  return Math.floor((endMs - firstSundayMs) / (7 * MS_PER_DAY)) + 1;
}

/**
 * Lista todas as datas de domingos cobráveis (YYYY-MM-DD) num intervalo.
 */
export function listChargeableSundays(startDateStr: string, endDateStr: string): string[] {
  const start = parseISOCalendarDateUTC(startDateStr);
  const end = parseISOCalendarDateUTC(endDateStr);
  if (!start || !end) return [];

  const startMs = start.getTime();
  const endMs = end.getTime();
  if (startMs > endMs) return [];

  const daysToFirstSunday = (7 - start.getUTCDay()) % 7;
  let currentMs = startMs + daysToFirstSunday * MS_PER_DAY;
  const result: string[] = [];
  while (currentMs <= endMs) {
    result.push(formatCalendarDateISO(new Date(currentMs)));
    currentMs += 7 * MS_PER_DAY;
  }
  return result;
}

/**
 * Conta meses inclusivos entre duas datas no mesmo ciclo.
 */
export function countChargeableMonths(startDateStr: string, endDateStr: string): number {
  const start = parseISOCalendarDateUTC(startDateStr);
  const end = parseISOCalendarDateUTC(endDateStr);
  if (!start || !end) return 0;
  if (start.getTime() > end.getTime()) return 0;

  const monthsDiff =
    (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    (end.getUTCMonth() - start.getUTCMonth()) +
    1;
  return Math.max(0, monthsDiff);
}

export function listChargeableMonthKeys(startDateStr: string, endDateStr: string): string[] {
  const start = parseISOCalendarDateUTC(startDateStr);
  const end = parseISOCalendarDateUTC(endDateStr);
  if (!start || !end || start.getTime() > end.getTime()) return [];

  const result: string[] = [];
  let y = start.getUTCFullYear();
  let m = start.getUTCMonth() + 1;
  const endY = end.getUTCFullYear();
  const endM = end.getUTCMonth() + 1;

  while (y < endY || (y === endY && m <= endM)) {
    result.push(`${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return result;
}

export const QUOTA_EXEMPTION_KIND_LABELS: Record<QuotaExemptionKind, string> = {
  bolsa: 'Bolsa / Apadrinhamento',
  isencao_total: 'Isenção Total (100%)',
  desconto_percentual: 'Desconto Percentual Temporário',
  valor_fixo: 'Tarifa Fixa Reduzida',
};

export function doesExemptionBelongToMember(
  exemption: MemberQuotaExemption,
  member: Member
): boolean {
  if (!exemption || !member) return false;
  if (exemption.memberId && exemption.memberId === member.id) return true;
  if (member.manualNumber && exemption.memberManualNumber === member.manualNumber) return true;
  if (member.manualNumber && exemption.memberId === member.manualNumber) return true;
  return false;
}

export function computeExemptionNetPeriodAmountInCents(
  unitQuotaInCents: number,
  exemption: Pick<MemberQuotaExemption, 'kind' | 'discountPercent' | 'customUnitAmountInCents'>
): number {
  const unit = Math.max(0, Math.round(unitQuotaInCents || 0));
  if (unit === 0) return 0;

  if (exemption.kind === 'isencao_total') {
    return 0;
  }

  if (
    exemption.kind === 'valor_fixo' ||
    (exemption.kind === 'bolsa' && typeof exemption.customUnitAmountInCents === 'number')
  ) {
    const custom = Math.max(0, Math.round(exemption.customUnitAmountInCents || 0));
    return Math.min(unit, custom);
  }

  if (
    exemption.kind === 'desconto_percentual' ||
    (exemption.kind === 'bolsa' && typeof exemption.discountPercent === 'number')
  ) {
    const pct = Math.max(0, Math.min(100, Number(exemption.discountPercent || 0)));
    return Math.max(0, Math.round((unit * (100 - pct)) / 100));
  }

  // Bolsa padrão sem customização: cobertura de 100%
  return 0;
}

export function isExemptionActiveOnDate(
  exemption: MemberQuotaExemption,
  referenceDateStr: string = getTodayISODate()
): boolean {
  if (!exemption || exemption.status !== 'ativa') return false;
  const ref = referenceDateStr.slice(0, 10);
  const start = (exemption.startDate || '').slice(0, 10);
  const end = (exemption.endDate || '').slice(0, 10);
  if (!start || !end) return false;
  return start <= ref && ref <= end;
}

/**
 * Verifica pela Grelha de Permissões (ou matriz institucional) se o papel pode definir/alterar o valor das quotas.
 */
export function hasConfigureQuotaPermission(
  role: RoleType,
  permissionsMatrix?: Record<RoleType, Record<ModuleName, PermissionAction[]>>
): boolean {
  if (role === 'admin_tecnico') return true;
  if (permissionsMatrix && permissionsMatrix[role] && Array.isArray(permissionsMatrix[role].treasury)) {
    return permissionsMatrix[role].treasury.includes('CONFIGURE_QUOTAS');
  }
  return (
    hasPermission(role, 'treasury', 'CONFIGURE_QUOTAS') ||
    Boolean(ROLE_PERMISSIONS_MATRIX[role]?.treasury?.includes('CONFIGURE_QUOTAS'))
  );
}

/**
 * Verifica pela Grelha de Permissões (definida pelo Administrador) se o papel pode zerar dívidas de quotas.
 */
export function hasWaiveQuotaDebtPermission(
  role: RoleType,
  permissionsMatrix?: Record<RoleType, Record<ModuleName, PermissionAction[]>>
): boolean {
  if (role === 'admin_tecnico') return true;
  if (permissionsMatrix && permissionsMatrix[role] && Array.isArray(permissionsMatrix[role].treasury)) {
    return permissionsMatrix[role].treasury.includes('WAIVE_QUOTA_DEBT');
  }
  return (
    hasPermission(role, 'treasury', 'WAIVE_QUOTA_DEBT') ||
    Boolean(ROLE_PERMISSIONS_MATRIX[role]?.treasury?.includes('WAIVE_QUOTA_DEBT'))
  );
}

export function hasManageQuotaExemptionsPermission(
  role: RoleType,
  permissionsMatrix?: Record<RoleType, Record<ModuleName, PermissionAction[]>>
): boolean {
  if (role === 'admin_tecnico' || role === 'diretor' || role === 'tesoureiro') return true;
  if (role === 'vice_tesoureiro') return false;
  return (
    hasWaiveQuotaDebtPermission(role, permissionsMatrix) ||
    hasConfigureQuotaPermission(role, permissionsMatrix)
  );
}

/**
 * Obtém a configuração efetiva das Quotas com fallback seguro para bases legadas.
 */
export function resolveQuotaConfig(
  settings?: Partial<ClubSettings>,
  fees: FeeDefinition[] = []
): QuotaConfig {
  const year = settings?.currentYear || getAngolaCurrentYear();
  const configured = settings?.quotaConfig;

  const dailyQuotaFee =
    fees.find((f) => f.id === configured?.activeQuotaFeeId) ||
    fees.find((f) => f.id === DEFAULT_QUOTA_FEE_ID) ||
    fees.find((f) => f.active && f.category === 'quota_diaria') ||
    fees.find((f) => f.active && f.category === 'quota_mensal');

  const fallbackAmount = dailyQuotaFee?.amountInCents && dailyQuotaFee.amountInCents > 0
    ? Math.round(dailyQuotaFee.amountInCents)
    : DEFAULT_SUNDAY_QUOTA_CENTS;

  return {
    amountInCents:
      typeof configured?.amountInCents === 'number' && configured.amountInCents >= 0
        ? Math.round(configured.amountInCents)
        : fallbackAmount,
    categoryAmountsInCents: configured?.categoryAmountsInCents,
    frequency: configured?.frequency === 'mensal' ? 'mensal' : 'domingo',
    cycleStartDate: configured?.cycleStartDate || `${year}-01-01`,
    respectMemberJoinDate: configured?.respectMemberJoinDate ?? true,
    activeQuotaFeeId: configured?.activeQuotaFeeId || dailyQuotaFee?.id || DEFAULT_QUOTA_FEE_ID,
    defaultAccountId: configured?.defaultAccountId || dailyQuotaFee?.accountId || undefined,
    defaultAccountName: configured?.defaultAccountName || dailyQuotaFee?.accountName || undefined,
    updatedAt: configured?.updatedAt,
    updatedByUserId: configured?.updatedByUserId,
    updatedByName: configured?.updatedByName,
  };
}

/**
 * Retorna o valor unitário de Quota aplicável ao membro (suporta diferenciação opcional por categoria).
 */
export function resolveUnitQuotaForMember(member: Member, config: QuotaConfig): number {
  const override = config.categoryAmountsInCents?.[member.category];
  if (typeof override === 'number' && !Number.isNaN(override) && override >= 0) {
    return Math.round(override);
  }
  return Math.max(0, Math.round(config.amountInCents || 0));
}

/**
 * Determina se um recibo pertence a pagamento válido de Quota dentro do ciclo ativo.
 */
export function isQuotaReceiptForCycle(
  receipt: PaymentReceipt,
  config: QuotaConfig,
  fees: FeeDefinition[]
): boolean {
  if (!receipt || receipt.isCancelled || receipt.status === 'anulado') return false;

  const fee = fees.find((f) => f.id === receipt.feeDefinitionId);
  const titleLower = (receipt.feeTitle || '').toLowerCase();
  const isQuotaCategory =
    receipt.feeDefinitionId === config.activeQuotaFeeId ||
    receipt.feeDefinitionId === DEFAULT_QUOTA_FEE_ID ||
    fee?.category === 'quota_diaria' ||
    fee?.category === 'quota_mensal' ||
    titleLower.includes('quota');

  if (!isQuotaCategory) return false;

  // Considera recibos do mesmo ano fiscal (ou posterior) para preservar pagamentos antecipados no ano corrente
  const cycleYear = Number((config.cycleStartDate || '').slice(0, 4));
  const receiptYear = Number((receipt.paidAt || '').slice(0, 4));
  if (cycleYear > 0 && receiptYear > 0 && receiptYear < cycleYear) {
    return false;
  }

  return true;
}

export function doesReceiptBelongToMember(receipt: PaymentReceipt, member: Member): boolean {
  if (!receipt || !member) return false;
  if (receipt.memberId && receipt.memberId === member.id) return true;
  if (member.manualNumber && receipt.memberId && receipt.memberId === member.manualNumber) return true;
  if (
    receipt.memberName &&
    member.fullName &&
    receipt.memberName.trim().toLowerCase() === member.fullName.trim().toLowerCase()
  ) {
    return true;
  }
  return false;
}

export function doesWaiverBelongToMember(waiver: QuotaDebtWaiver, member: Member): boolean {
  if (!waiver || !member) return false;
  if (waiver.memberId && waiver.memberId === member.id) return true;
  if (member.manualNumber && waiver.memberId && waiver.memberId === member.manualNumber) return true;
  if (
    waiver.memberName &&
    member.fullName &&
    waiver.memberName.trim().toLowerCase() === member.fullName.trim().toLowerCase()
  ) {
    return true;
  }
  return false;
}

/**
 * Calcula e recalcula em tempo real quanto o membro deve de Quota, quanto já pagou,
 * eventuais dívidas zeradas/perdoadas, saldo devedor ou crédito antecipado, com precisão em cêntimos inteiros.
 */
export function calculateMemberQuotaSummary(
  member: Member,
  config: QuotaConfig,
  fees: FeeDefinition[],
  receipts: PaymentReceipt[],
  referenceDateStr: string = getTodayISODate(),
  quotaWaivers: QuotaDebtWaiver[] = [],
  quotaExemptions: MemberQuotaExemption[] = []
): MemberQuotaSummary {
  const unitQuotaInCents = resolveUnitQuotaForMember(member, config);

  const cycleStartParsed = parseISOCalendarDateUTC(config.cycleStartDate);
  const refParsed = parseISOCalendarDateUTC(referenceDateStr) || parseISOCalendarDateUTC(getTodayISODate())!;

  let effectiveStartDate = cycleStartParsed
    ? formatCalendarDateISO(cycleStartParsed)
    : `${new Date().getUTCFullYear()}-01-01`;

  if (config.respectMemberJoinDate) {
    const memberJoinParsed =
      parseISOCalendarDateUTC(member.joinedDate) || parseISOCalendarDateUTC(member.createdAt);
    if (memberJoinParsed && cycleStartParsed && memberJoinParsed.getTime() > cycleStartParsed.getTime()) {
      effectiveStartDate = formatCalendarDateISO(memberJoinParsed);
    }
  }

  const refDateISO = formatCalendarDateISO(refParsed);
  const chargeableDates =
    config.frequency === 'mensal'
      ? listChargeableMonthKeys(effectiveStartDate, refDateISO)
      : listChargeableSundays(effectiveStartDate, refDateISO);
  const periodsCharged = chargeableDates.length;

  const memberExemptions = (quotaExemptions || [])
    .filter((ex) => ex && doesExemptionBelongToMember(ex, member))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const activeExemptionsList = memberExemptions.filter((ex) => ex.status === 'ativa');

  let totalExemptionDiscountInCents = 0;
  if (unitQuotaInCents > 0 && activeExemptionsList.length > 0 && chargeableDates.length > 0) {
    for (const periodKey of chargeableDates) {
      let bestNet = unitQuotaInCents;
      for (const ex of activeExemptionsList) {
        const startCmp =
          config.frequency === 'mensal'
            ? (ex.startDate || '').slice(0, 7)
            : (ex.startDate || '').slice(0, 10);
        const endCmp =
          config.frequency === 'mensal'
            ? (ex.endDate || '').slice(0, 7)
            : (ex.endDate || '').slice(0, 10);
        if (startCmp && endCmp && startCmp <= periodKey && periodKey <= endCmp) {
          const candidateNet = computeExemptionNetPeriodAmountInCents(unitQuotaInCents, ex);
          if (candidateNet < bestNet) {
            bestNet = candidateNet;
          }
        }
      }
      totalExemptionDiscountInCents += Math.max(0, unitQuotaInCents - bestNet);
    }
  }

  const activeExemption =
    activeExemptionsList.find((ex) => isExemptionActiveOnDate(ex, refDateISO)) || null;

  const carryDebt = Math.max(0, Math.round(member.quotaCarryOver?.debtInCents || 0));
  const carryCredit = Math.max(0, Math.round(member.quotaCarryOver?.creditInCents || 0));
  const carryWaived = Math.max(0, Math.round(member.quotaCarryOver?.waivedInCents || 0));

  const newPeriodsGrossDueInCents = Math.max(0, periodsCharged * unitQuotaInCents);
  const grossDueInCents = newPeriodsGrossDueInCents + carryDebt + carryWaived;

  const cycleYear = Number((config.cycleStartDate || '').slice(0, 4)) || getAngolaCurrentYear();
  const memberWaivers = (quotaWaivers || [])
    .filter(
      (w) =>
        w &&
        !w.isReversed &&
        doesWaiverBelongToMember(w, member) &&
        (!w.cycleYear || w.cycleYear >= cycleYear)
    )
    .sort((a, b) => (b.waivedAt || '').localeCompare(a.waivedAt || ''));

  const activeWaivedInCents = memberWaivers.reduce(
    (sum, w) => sum + Math.max(0, Math.round(w.amountWaivedInCents || 0)),
    0
  );
  const totalWaivedInCents = carryWaived + activeWaivedInCents;

  const totalDueInCents = Math.max(
    0,
    grossDueInCents - totalWaivedInCents - totalExemptionDiscountInCents
  );

  const quotaReceipts = receipts
    .filter((r) => isQuotaReceiptForCycle(r, config, fees) && doesReceiptBelongToMember(r, member))
    .sort((a, b) => (b.paidAt || '').localeCompare(a.paidAt || ''));

  const receiptsPaidInCents = quotaReceipts.reduce(
    (sum, r) => sum + Math.max(0, Math.round(r.amountPaidInCents || 0)),
    0
  );
  const totalPaidInCents = receiptsPaidInCents + carryCredit;

  const balanceDueInCents = Math.max(0, totalDueInCents - totalPaidInCents);
  const creditInCents = Math.max(0, totalPaidInCents - totalDueInCents);

  const paidPeriodsEquivalent =
    unitQuotaInCents > 0 ? Math.floor(totalPaidInCents / unitQuotaInCents) : 0;
  const remainingPeriods =
    unitQuotaInCents > 0 ? Math.ceil(balanceDueInCents / unitQuotaInCents) : 0;

  const progressPercent =
    totalDueInCents > 0
      ? Math.min(100, Math.round((totalPaidInCents / totalDueInCents) * 100))
      : 100;

  let status: MemberQuotaStatus = 'regularizado';
  if (balanceDueInCents === 0 && creditInCents > 0) {
    status = 'antecipado';
  } else if (balanceDueInCents === 0) {
    status = 'regularizado';
  } else if (totalPaidInCents > 0) {
    status = 'parcial';
  } else {
    status = 'em_atraso';
  }

  return {
    member,
    unitQuotaInCents,
    frequency: config.frequency,
    effectiveStartDate,
    periodsCharged,
    grossDueInCents,
    totalWaivedInCents,
    totalExemptionDiscountInCents,
    totalDueInCents,
    totalPaidInCents,
    balanceDueInCents,
    creditInCents,
    paidPeriodsEquivalent,
    remainingPeriods,
    progressPercent,
    status,
    quotaReceipts,
    quotaWaivers: memberWaivers,
    quotaExemptions: memberExemptions,
    activeExemption,
    lastPaymentDate: quotaReceipts[0]?.paidAt,
    lastWaiverDate: memberWaivers[0]?.waivedAt,
  };
}

/**
 * Totais agregados de Quotas do Clube a partir dos resumos individuais.
 */
export function calculateClubQuotaTotals(summaries: MemberQuotaSummary[]): ClubQuotaTotals {
  let totalGrossDueInCents = 0;
  let totalWaivedInCents = 0;
  let totalExemptionDiscountInCents = 0;
  let totalDueInCents = 0;
  let totalPaidInCents = 0;
  let totalPaidCappedInCents = 0;
  let totalBalanceDueInCents = 0;
  let totalCreditInCents = 0;
  let regularizedCount = 0;
  let partialCount = 0;
  let overdueCount = 0;
  let inDebtCount = 0;

  for (const s of summaries) {
    totalGrossDueInCents += s.grossDueInCents;
    totalWaivedInCents += s.totalWaivedInCents;
    totalExemptionDiscountInCents += s.totalExemptionDiscountInCents || 0;
    totalDueInCents += s.totalDueInCents;
    totalPaidInCents += s.totalPaidInCents;
    totalPaidCappedInCents += Math.min(s.totalPaidInCents, s.totalDueInCents);
    totalBalanceDueInCents += s.balanceDueInCents;
    totalCreditInCents += s.creditInCents;

    if (s.status === 'regularizado' || s.status === 'antecipado') {
      regularizedCount++;
    } else if (s.status === 'parcial') {
      partialCount++;
      inDebtCount++;
    } else {
      overdueCount++;
      inDebtCount++;
    }
  }

  const complianceRatePercent =
    totalDueInCents > 0
      ? Math.min(100, Math.round((totalPaidCappedInCents / totalDueInCents) * 100))
      : 100;

  return {
    totalMembers: summaries.length,
    totalGrossDueInCents,
    totalWaivedInCents,
    totalExemptionDiscountInCents,
    totalDueInCents,
    totalPaidInCents,
    totalBalanceDueInCents,
    totalCreditInCents,
    regularizedCount,
    partialCount,
    overdueCount,
    inDebtCount,
    complianceRatePercent,
  };
}

/**
 * Identifica se uma definição de taxa corresponde à Quota Regular fixa (gerida exclusivamente na aba Quotas),
 * não devendo aparecer na gestão geral de "Rubricas Financeiras".
 */
export function isFixedQuotaRubric(
  fee?: Partial<FeeDefinition> | null,
  settings?: Partial<ClubSettings>,
  fees: FeeDefinition[] = []
): boolean {
  if (!fee) return false;
  if (fee.id === DEFAULT_QUOTA_FEE_ID) return true;

  const activeQuotaFeeId = settings?.quotaConfig?.activeQuotaFeeId;
  if (activeQuotaFeeId && fee.id === activeQuotaFeeId) return true;

  const titleLower = (fee.title || '').trim().toLowerCase();
  if (
    titleLower === 'quota regular (cada domingo)' ||
    titleLower === 'quota regular (mensal)'
  ) {
    return true;
  }

  const resolvedConfig = resolveQuotaConfig(settings, fees);
  if (resolvedConfig.activeQuotaFeeId && fee.id === resolvedConfig.activeQuotaFeeId) {
    return true;
  }

  return false;
}

/**
 * Constrói a opção fixa da Quota Regular ("Quota Regular (Cada Domingo)" / "Quota Regular (Mensal)")
 * com o valor oficial definido na configuração de Quotas, mesmo em bases limpas onde a rubrica
 * não tenha sido gravada em `state.fees`.
 */
export function buildFixedQuotaFeeDefinition(
  settings?: Partial<ClubSettings>,
  fees: FeeDefinition[] = []
): FeeDefinition {
  const quotaConfig = resolveQuotaConfig(settings, fees);
  const feeId = quotaConfig.activeQuotaFeeId || DEFAULT_QUOTA_FEE_ID;
  const existingFixed = (fees || []).find(
    (f) => f && (f.id === feeId || f.id === DEFAULT_QUOTA_FEE_ID)
  );
  const isMonthly = quotaConfig.frequency === 'mensal';
  const defaultTitle = isMonthly
    ? 'Quota Regular (Mensal)'
    : 'Quota Regular (Cada Domingo)';

  return {
    id: existingFixed?.id || feeId,
    title:
      !existingFixed || existingFixed.id === DEFAULT_QUOTA_FEE_ID
        ? defaultTitle
        : existingFixed.title,
    category: isMonthly ? 'quota_mensal' : 'quota_diaria',
    periodicity: isMonthly ? 'mensal' : 'diaria',
    amountInCents: quotaConfig.amountInCents,
    targetCategory: existingFixed?.targetCategory || 'todas',
    accountId: quotaConfig.defaultAccountId || existingFixed?.accountId || undefined,
    accountName: quotaConfig.defaultAccountName || existingFixed?.accountName || undefined,
    active: true,
    year: settings?.currentYear || getAngolaCurrentYear(),
  };
}

/**
 * Retorna apenas as rubricas geridas na aba "Rubricas Financeiras",
 * omitindo a quota fixa ("Quota Regular (Cada Domingo)") que possui aba própria.
 */
export function getRubricsCatalogFees(
  fees: FeeDefinition[] = [],
  settings?: Partial<ClubSettings>
): FeeDefinition[] {
  return (fees || []).filter((fee) => !isFixedQuotaRubric(fee, settings, fees));
}

/**
 * Retorna a lista completa de opções para "Taxa / Quota Institucional" (e Portal do Membro),
 * garantindo que a Quota Regular fixa ("Quota Regular (Cada Domingo)") esteja SEMPRE presente
 * sem duplicações, seguida das demais rubricas configuradas.
 */
export function getSelectableInstitutionalFees(
  fees: FeeDefinition[] = [],
  settings?: Partial<ClubSettings>
): FeeDefinition[] {
  const fixedQuota = buildFixedQuotaFeeDefinition(settings, fees);
  const regularRubrics = getRubricsCatalogFees(fees, settings).filter(
    (fee) => fee.id !== fixedQuota.id
  );
  return [fixedQuota, ...regularRubrics];
}

/**
 * Resolve a conta institucional exata associada a um recibo:
 * 1) `receipt.accountId` salvo na emissão/regularização/aprovação;
 * 2) `receipt.accountName` ou menção de conta nas notas;
 * 3) Fallback por método de pagamento respeitando IDs reais (inclusive bases limpas como ACC-1).
 */
export function resolveReceiptTargetAccountId(
  receipt: Pick<PaymentReceipt, 'accountId' | 'accountName' | 'paymentMethod' | 'notes'>,
  accounts: TreasuryAccount[] = []
): string | undefined {
  if (!Array.isArray(accounts) || accounts.length === 0) return undefined;

  if (receipt.accountId) {
    const exactById = accounts.find((acc) => acc.id === receipt.accountId);
    if (exactById) return exactById.id;
  }

  if (receipt.accountName) {
    const cleanName = receipt.accountName.trim().toLowerCase();
    const exactByName = accounts.find((acc) => acc.name.trim().toLowerCase() === cleanName);
    if (exactByName) return exactByName.id;
  }

  if (receipt.notes) {
    const noteLower = receipt.notes.toLowerCase();
    const matchedInNotes = accounts.find((acc) =>
      noteLower.includes(acc.name.trim().toLowerCase())
    );
    if (matchedInNotes) return matchedInNotes.id;
  }

  if (receipt.paymentMethod === 'numerario') {
    return (
      accounts.find((acc) => acc.id === 'ACC-01')?.id ||
      accounts.find((acc) => acc.type === 'caixa' && acc.active)?.id ||
      accounts.find((acc) => acc.type === 'caixa')?.id ||
      accounts.find((acc) => acc.active)?.id ||
      accounts[0]?.id
    );
  }

  return (
    accounts.find((acc) => acc.id === 'ACC-02')?.id ||
    accounts.find((acc) => acc.type === 'banco' && acc.active)?.id ||
    accounts.find((acc) => acc.type === 'banco')?.id ||
    accounts.find((acc) => acc.active)?.id ||
    accounts[0]?.id
  );
}

/**
 * Identifica a conta considerada "Conta Geral" (ou primeira conta caixa/ativa).
 */
export function resolveGeneralAccountId(
  accounts: TreasuryAccount[] = [],
  splitConfig?: AccountSplitConfig | null
): string | undefined {
  if (!Array.isArray(accounts) || accounts.length === 0) return undefined;
  if (splitConfig?.generalAccountId) {
    const configured = accounts.find((a) => a.id === splitConfig.generalAccountId && a.active);
    if (configured) return configured.id;
  }
  return (
    accounts.find((a) => a.active && a.name.trim().toLowerCase() === 'caixa geral')?.id ||
    accounts.find((a) => a.active && (a.id === 'ACC-1' || a.id === 'ACC-01'))?.id ||
    accounts.find((a) => a.active && a.type === 'caixa')?.id ||
    accounts.find((a) => a.active)?.id ||
    accounts[0]?.id
  );
}

/**
 * Resolve a conta padrão onde os valores de entrada devem estar (definida pelo Tesoureiro).
 */
export function resolveDefaultInflowAccount(
  accounts: TreasuryAccount[] = [],
  settings?: Partial<ClubSettings>,
  preferredMethod?: PaymentReceipt['paymentMethod']
): TreasuryAccount | undefined {
  if (!Array.isArray(accounts) || accounts.length === 0) return undefined;

  if (settings?.defaultInflowAccountId) {
    const configured =
      accounts.find((a) => a.id === settings.defaultInflowAccountId && a.active) ||
      accounts.find((a) => a.id === settings.defaultInflowAccountId);
    if (configured) return configured;
  }

  if (preferredMethod === 'numerario') {
    return (
      accounts.find((a) => a.active && a.type === 'caixa') ||
      accounts.find((a) => a.type === 'caixa') ||
      accounts.find((a) => a.active) ||
      accounts[0]
    );
  }

  const generalId = resolveGeneralAccountId(accounts, settings?.accountSplitConfig);
  if (generalId) {
    const generalAcc = accounts.find((a) => a.id === generalId);
    if (generalAcc) return generalAcc;
  }

  return accounts.find((a) => a.active) || accounts[0];
}

export type FeeTargetAccountSource =
  | 'quota_config'
  | 'rubric'
  | 'fallback'
  | 'default_inflow'
  | 'none';

/**
 * Resolve com detalhe qual conta institucional deve receber o valor de uma rubrica/quota:
 * 1) Alocação de Quotas (quando a rubrica corresponde às Quotas);
 * 2) Conta vinculada diretamente à Rubrica (`fee.accountId` / `fee.accountName`);
 * 3) Fallback explícito (ex: conta previamente selecionada numa rubrica legada sem vínculo);
 * 4) Conta Padrão de Entradas definida pelo Tesoureiro (`settings.defaultInflowAccountId`).
 */
export function resolveFeeTargetAccountDetail(params: {
  feeDefinitionId?: string;
  fees?: FeeDefinition[];
  accounts?: TreasuryAccount[];
  settings?: Partial<ClubSettings>;
  paymentMethod?: PaymentReceipt['paymentMethod'];
  fallbackAccountId?: string;
}): {
  account?: TreasuryAccount;
  isLinkedToRubric: boolean;
  source: FeeTargetAccountSource;
} {
  const {
    feeDefinitionId,
    fees = [],
    accounts = [],
    settings,
    paymentMethod,
    fallbackAccountId,
  } = params;

  if (!Array.isArray(accounts) || accounts.length === 0) {
    return { account: undefined, isLinkedToRubric: false, source: 'none' };
  }

  const findAccountById = (accId?: string) => {
    if (!accId) return undefined;
    return accounts.find((a) => a.id === accId && a.active) || accounts.find((a) => a.id === accId);
  };

  const findAccountByName = (accName?: string) => {
    if (!accName || !accName.trim()) return undefined;
    const clean = accName.trim().toLowerCase();
    return (
      accounts.find((a) => a.active && a.name.trim().toLowerCase() === clean) ||
      accounts.find((a) => a.name.trim().toLowerCase() === clean)
    );
  };

  const fee = feeDefinitionId ? fees.find((f) => f.id === feeDefinitionId) : undefined;
  const quotaConfig = resolveQuotaConfig(settings, fees);
  const isQuotaFee = Boolean(
    feeDefinitionId &&
      (isFixedQuotaRubric(fee || { id: feeDefinitionId }, settings, fees) ||
        fee?.category === 'quota_diaria' ||
        fee?.category === 'quota_mensal')
  );

  if (isQuotaFee) {
    const quotaAcc =
      findAccountById(quotaConfig.defaultAccountId) ||
      findAccountByName(quotaConfig.defaultAccountName);
    if (quotaAcc) {
      return { account: quotaAcc, isLinkedToRubric: true, source: 'quota_config' };
    }
  }

  if (fee) {
    const rubricAcc =
      findAccountById(fee.accountId) || findAccountByName(fee.accountName);
    if (rubricAcc) {
      return { account: rubricAcc, isLinkedToRubric: true, source: 'rubric' };
    }
  }

  if (fallbackAccountId) {
    const fallbackAcc = findAccountById(fallbackAccountId);
    if (fallbackAcc) {
      return { account: fallbackAcc, isLinkedToRubric: false, source: 'fallback' };
    }
  }

  const defaultInflowAcc = resolveDefaultInflowAccount(accounts, settings, paymentMethod);
  if (defaultInflowAcc) {
    return { account: defaultInflowAcc, isLinkedToRubric: false, source: 'default_inflow' };
  }

  return { account: accounts[0], isLinkedToRubric: false, source: 'default_inflow' };
}

export function resolveFeeTargetAccount(params: {
  feeDefinitionId?: string;
  fees?: FeeDefinition[];
  accounts?: TreasuryAccount[];
  settings?: Partial<ClubSettings>;
  paymentMethod?: PaymentReceipt['paymentMethod'];
  fallbackAccountId?: string;
}): TreasuryAccount | undefined {
  return resolveFeeTargetAccountDetail(params).account;
}

/**
 * Calcula a distribuição de uma entrada financeira entre contas quando a conta de destino
 * coincide com a Conta Geral configurada e existe divisão percentual ativa (soma = 100%).
 * Nunca duplica valores: o somatório das alocações é exatamente igual a `amountInCents`.
 */
export function resolveInflowAccountCredits(params: {
  amountInCents: number;
  targetAccountId?: string;
  accounts: TreasuryAccount[];
  splitConfig?: AccountSplitConfig | null;
}): {
  allocations: ReceiptSplitAllocation[];
  primaryAccountId: string;
  primaryAccountName: string;
  isSplitApplied: boolean;
} {
  const { accounts = [], splitConfig } = params;
  const amount = Math.max(0, Math.round(params.amountInCents || 0));
  const fallbackAcc = accounts.find((a) => a.active) || accounts[0];
  const targetAcc =
    (params.targetAccountId ? accounts.find((a) => a.id === params.targetAccountId) : undefined) ||
    fallbackAcc;

  if (!targetAcc) {
    return {
      allocations: [],
      primaryAccountId: params.targetAccountId || '',
      primaryAccountName: 'Conta Geral',
      isSplitApplied: false,
    };
  }

  const activeAccounts = accounts.filter((a) => a.active);
  const generalAccountId = resolveGeneralAccountId(accounts, splitConfig);

  if (
    amount > 0 &&
    activeAccounts.length > 1 &&
    splitConfig?.enabled &&
    generalAccountId &&
    targetAcc.id === generalAccountId &&
    Array.isArray(splitConfig.splits) &&
    splitConfig.splits.length > 0
  ) {
    const validSplits = splitConfig.splits
      .map((s) => {
        const acc = activeAccounts.find((a) => a.id === s.accountId);
        const pct = Number(s.percentage);
        return acc && Number.isFinite(pct) && pct > 0 ? { acc, pct } : null;
      })
      .filter((x): x is { acc: TreasuryAccount; pct: number } => Boolean(x));

    const pctSum = validSplits.reduce((sum, item) => sum + item.pct, 0);
    if (validSplits.length > 0 && Math.abs(pctSum - 100) <= 0.05) {
      const allocations: ReceiptSplitAllocation[] = validSplits.map((item) => ({
        accountId: item.acc.id,
        accountName: item.acc.name,
        amountInCents: Math.floor((amount * item.pct) / pctSum),
      }));

      const allocatedTotal = allocations.reduce((sum, a) => sum + a.amountInCents, 0);
      let remainder = amount - allocatedTotal;
      let idx = 0;
      while (remainder > 0 && allocations.length > 0) {
        allocations[idx % allocations.length].amountInCents += 1;
        remainder -= 1;
        idx += 1;
      }

      if (allocations.length === 1) {
        return {
          allocations,
          primaryAccountId: allocations[0].accountId,
          primaryAccountName: allocations[0].accountName,
          isSplitApplied: true,
        };
      }

      return {
        allocations,
        primaryAccountId: targetAcc.id,
        primaryAccountName: `${targetAcc.name} (Divisão Automática)`,
        isSplitApplied: true,
      };
    }
  }

  return {
    allocations: [
      {
        accountId: targetAcc.id,
        accountName: targetAcc.name,
        amountInCents: amount,
      },
    ],
    primaryAccountId: targetAcc.id,
    primaryAccountName: targetAcc.name,
    isSplitApplied: false,
  };
}

/**
 * Aplica créditos de entrada às contas financeiras respeitando as alocações calculadas.
 */
export function applyCreditsToTreasuryAccounts(
  accounts: TreasuryAccount[] = [],
  allocations: ReceiptSplitAllocation[] = []
): TreasuryAccount[] {
  if (!Array.isArray(allocations) || allocations.length === 0) return accounts;
  const creditsByAccountId = new Map<string, number>();
  for (const alloc of allocations) {
    if (!alloc.accountId || alloc.amountInCents <= 0) continue;
    creditsByAccountId.set(
      alloc.accountId,
      (creditsByAccountId.get(alloc.accountId) || 0) + Math.round(alloc.amountInCents)
    );
  }
  return accounts.map((acc) => {
    const credit = creditsByAccountId.get(acc.id);
    if (!credit) return acc;
    return {
      ...acc,
      currentBalanceInCents: acc.currentBalanceInCents + credit,
    };
  });
}

/**
 * Estorna o valor de um recibo anulado da(s) conta(s) exata(s) em que foi lançado
 * (respeitando divisão percentual se aplicável ou deduzindo da conta principal).
 */
export function reverseReceiptFromTreasuryAccounts(
  receipt: Pick<PaymentReceipt, 'accountId' | 'accountName' | 'paymentMethod' | 'notes' | 'amountPaidInCents' | 'splitAllocations'>,
  accounts: TreasuryAccount[] = []
): {
  updatedAccounts: TreasuryAccount[];
  targetAccountId?: string;
  targetAccountName?: string;
} {
  if (Array.isArray(receipt.splitAllocations) && receipt.splitAllocations.length > 0) {
    const debitByAccount = new Map<string, number>();
    const names: string[] = [];
    for (const alloc of receipt.splitAllocations) {
      if (!alloc.accountId || alloc.amountInCents <= 0) continue;
      debitByAccount.set(
        alloc.accountId,
        (debitByAccount.get(alloc.accountId) || 0) + Math.round(alloc.amountInCents)
      );
      if (alloc.accountName && !names.includes(alloc.accountName)) {
        names.push(alloc.accountName);
      }
    }
    if (debitByAccount.size > 0) {
      const updatedAccounts = accounts.map((acc) => {
        const debit = debitByAccount.get(acc.id);
        if (!debit) return acc;
        return {
          ...acc,
          currentBalanceInCents: acc.currentBalanceInCents - debit,
        };
      });
      return {
        updatedAccounts,
        targetAccountId: receipt.splitAllocations[0]?.accountId,
        targetAccountName: names.join(', '),
      };
    }
  }

  const targetAccountId = resolveReceiptTargetAccountId(receipt, accounts);
  if (!targetAccountId) {
    return { updatedAccounts: accounts };
  }

  let targetAccountName: string | undefined;
  const updatedAccounts = accounts.map((acc) => {
    if (acc.id === targetAccountId) {
      targetAccountName = acc.name;
      return {
        ...acc,
        currentBalanceInCents: acc.currentBalanceInCents - receipt.amountPaidInCents,
      };
    }
    return acc;
  });

  return { updatedAccounts, targetAccountId, targetAccountName };
}

/**
 * Verifica se uma data ISO pertence exatamente ao ano e mês (1-12) do fecho fiscal.
 */
export function isIsoDateInFiscalMonth(
  dateStr: string | undefined,
  year: number,
  month: number
): boolean {
  if (!dateStr || typeof dateStr !== 'string') return false;
  const trimmed = dateStr.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})/);
  if (isoMatch) {
    return Number(isoMatch[1]) === year && Number(isoMatch[2]) === month;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() + 1 === month;
}

/**
 * Calcula receitas, despesas pagas e saldo apurado estritamente para o mês/ano fiscal alvo,
 * excluindo recibos anulados e despesas não liquidadas.
 */
export function calculateMonthlyFiscalSummary(
  receipts: PaymentReceipt[] = [],
  expenses: ExpenseRequest[] = [],
  year: number,
  month: number
): {
  totalIncomeInCents: number;
  totalExpenseInCents: number;
  closingBalanceInCents: number;
} {
  const totalIncomeInCents = (receipts || [])
    .filter(
      (r) =>
        r &&
        !r.isCancelled &&
        r.status !== 'anulado' &&
        isIsoDateInFiscalMonth(r.paidAt, year, month)
    )
    .reduce((acc, curr) => acc + Math.max(0, Math.round(curr.amountPaidInCents || 0)), 0);

  const totalExpenseInCents = (expenses || [])
    .filter(
      (e) =>
        e &&
        e.status === 'pago' &&
        isIsoDateInFiscalMonth(e.paidAt || e.createdAt, year, month)
    )
    .reduce((acc, curr) => acc + Math.max(0, Math.round(curr.amountInCents || 0)), 0);

  return {
    totalIncomeInCents,
    totalExpenseInCents,
    closingBalanceInCents: totalIncomeInCents - totalExpenseInCents,
  };
}

export function extractYearMonthFromIso(
  dateStr?: string
): { year: number; month: number } | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    if (year > 0 && month >= 1 && month <= 12) {
      return { year, month };
    }
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return {
    year: parsed.getUTCFullYear(),
    month: parsed.getUTCMonth() + 1,
  };
}

export function isFiscalPeriodLocked(
  monthlyClosings: MonthlyClosing[] = [],
  year: number,
  month: number
): boolean {
  return (monthlyClosings || []).some(
    (c) => c.year === year && c.month === month && !c.isReopened
  );
}

export function isDateInLockedFiscalPeriod(
  monthlyClosings: MonthlyClosing[] = [],
  dateStr?: string
): { locked: boolean; year?: number; month?: number; closing?: MonthlyClosing } {
  const ym = extractYearMonthFromIso(dateStr);
  if (!ym) return { locked: false };
  const closing = (monthlyClosings || []).find(
    (c) => c.year === ym.year && c.month === ym.month && !c.isReopened
  );
  if (!closing) return { locked: false, year: ym.year, month: ym.month };
  return { locked: true, year: ym.year, month: ym.month, closing };
}

function isDateOnOrBeforeFiscalMonthEnd(
  dateStr: string | undefined,
  year: number,
  month: number
): boolean {
  const ym = extractYearMonthFromIso(dateStr);
  if (!ym) return false;
  return ym.year < year || (ym.year === year && ym.month <= month);
}

export interface MonthlyReconciliationPreview {
  year: number;
  month: number;
  totalIncomeInCents: number;
  totalExpenseInCents: number;
  closingBalanceInCents: number;
  receiptsCount: number;
  cancelledReceiptsCount: number;
  expensesCount: number;
  pendingProofsCount: number;
  pendingExpensesCount: number;
  systemAccountsBalanceInCents: number;
  reconciledPhysicalBalanceInCents: number;
  varianceInCents: number;
  reconciliationStatus: 'conciliado' | 'divergente';
  accountSnapshots: MonthlyClosingAccountSnapshot[];
}

export function calculateMonthlyReconciliationPreview(params: {
  receipts?: PaymentReceipt[];
  expenses?: ExpenseRequest[];
  accounts?: TreasuryAccount[];
  paymentProofs?: PaymentProofReport[];
  accountTransfers?: TreasuryAccountTransfer[];
  year: number;
  month: number;
  verifiedBalancesByAccountId?: Record<string, number>;
}): MonthlyReconciliationPreview {
  const {
    receipts = [],
    expenses = [],
    accounts = [],
    paymentProofs = [],
    accountTransfers = [],
    year,
    month,
    verifiedBalancesByAccountId = {},
  } = params;

  const {
    totalIncomeInCents,
    totalExpenseInCents,
    closingBalanceInCents,
  } = calculateMonthlyFiscalSummary(receipts, expenses, year, month);

  const periodValidReceipts = (receipts || []).filter(
    (r) =>
      r &&
      !r.isCancelled &&
      r.status !== 'anulado' &&
      isIsoDateInFiscalMonth(r.paidAt, year, month)
  );
  const cancelledReceiptsCount = (receipts || []).filter(
    (r) =>
      r &&
      (r.isCancelled || r.status === 'anulado') &&
      isIsoDateInFiscalMonth(r.paidAt, year, month)
  ).length;

  const periodPaidExpenses = (expenses || []).filter(
    (e) =>
      e &&
      e.status === 'pago' &&
      isIsoDateInFiscalMonth(e.paidAt || e.createdAt, year, month)
  );

  const periodTransfers = (accountTransfers || []).filter(
    (t) => t && isIsoDateInFiscalMonth(t.transferredAt, year, month)
  );

  const pendingProofsCount = (paymentProofs || []).filter(
    (p) =>
      p &&
      p.status === 'submetido' &&
      isDateOnOrBeforeFiscalMonthEnd(p.paymentDate || p.createdAt, year, month)
  ).length;

  const pendingExpensesCount = (expenses || []).filter(
    (e) =>
      e &&
      (e.status === 'solicitado' || e.status === 'aprovado') &&
      isDateOnOrBeforeFiscalMonthEnd(e.createdAt, year, month)
  ).length;

  const accountSnapshots: MonthlyClosingAccountSnapshot[] = (accounts || []).map((acc) => {
    const incomeInPeriodInCents = periodValidReceipts.reduce((sum, r) => {
      if (Array.isArray(r.splitAllocations) && r.splitAllocations.length > 0) {
        const alloc = r.splitAllocations.find((s) => s.accountId === acc.id);
        return sum + Math.max(0, Math.round(alloc?.amountInCents || 0));
      }
      const resolvedId = resolveReceiptTargetAccountId(r, accounts);
      if (resolvedId === acc.id) {
        return sum + Math.max(0, Math.round(r.amountPaidInCents || 0));
      }
      return sum;
    }, 0);

    const expenseInPeriodInCents = periodPaidExpenses
      .filter((e) => {
        if (e.accountId) return e.accountId === acc.id;
        const fallbackAcc = accounts.find((a) => a.active) || accounts[0];
        return fallbackAcc ? fallbackAcc.id === acc.id : false;
      })
      .reduce((sum, e) => sum + Math.max(0, Math.round(e.amountInCents || 0)), 0);

    const transferInCents = periodTransfers
      .filter((t) => t.toAccountId === acc.id)
      .reduce((sum, t) => sum + Math.max(0, Math.round(t.amountInCents || 0)), 0);

    const transferOutCents = periodTransfers
      .filter((t) => t.fromAccountId === acc.id)
      .reduce((sum, t) => sum + Math.max(0, Math.round(t.amountInCents || 0)), 0);

    const systemBalanceInCents = Math.round(acc.currentBalanceInCents || 0);
    const hasCustomVerified =
      Object.prototype.hasOwnProperty.call(verifiedBalancesByAccountId, acc.id) &&
      typeof verifiedBalancesByAccountId[acc.id] === 'number' &&
      !Number.isNaN(verifiedBalancesByAccountId[acc.id]);

    const verifiedBalanceInCents = hasCustomVerified
      ? Math.round(verifiedBalancesByAccountId[acc.id])
      : systemBalanceInCents;

    return {
      accountId: acc.id,
      accountName: acc.name,
      accountType: acc.type,
      incomeInPeriodInCents,
      expenseInPeriodInCents,
      netMovementInPeriodInCents:
        incomeInPeriodInCents - expenseInPeriodInCents + transferInCents - transferOutCents,
      systemBalanceInCents,
      verifiedBalanceInCents,
      differenceInCents: verifiedBalanceInCents - systemBalanceInCents,
    };
  });

  const systemAccountsBalanceInCents = accountSnapshots.reduce(
    (sum, s) => sum + s.systemBalanceInCents,
    0
  );
  const reconciledPhysicalBalanceInCents = accountSnapshots.reduce(
    (sum, s) => sum + s.verifiedBalanceInCents,
    0
  );
  const varianceInCents =
    reconciledPhysicalBalanceInCents - systemAccountsBalanceInCents;

  return {
    year,
    month,
    totalIncomeInCents,
    totalExpenseInCents,
    closingBalanceInCents,
    receiptsCount: periodValidReceipts.length,
    cancelledReceiptsCount,
    expensesCount: periodPaidExpenses.length,
    pendingProofsCount,
    pendingExpensesCount,
    systemAccountsBalanceInCents,
    reconciledPhysicalBalanceInCents,
    varianceInCents,
    reconciliationStatus: varianceInCents === 0 ? 'conciliado' : 'divergente',
    accountSnapshots,
  };
}

export interface AccountLedgerEntry {
  id: string;
  date: string;
  kind: 'entrada' | 'saida' | 'anulado';
  documentNumber: string;
  title: string;
  counterparty: string;
  paymentMethod?: string;
  categoryOrFee: string;
  amountInCents: number;
  signedAmountInCents: number;
  runningBalanceInCents: number;
  notes?: string;
  isCancelled: boolean;
}

export interface AccountLedgerResult {
  account: TreasuryAccount;
  openingBalanceInCents: number;
  totalInflowInCents: number;
  totalOutflowInCents: number;
  netMovementInCents: number;
  closingBalanceInCents: number;
  entriesCount: number;
  cancelledCount: number;
  entries: AccountLedgerEntry[];
}

/**
 * Constrói o Extrato / Livro-Caixa cronológico de uma conta institucional específica,
 * reconciliando entradas (recibos ativos), saídas (despesas pagas) e registos anulados,
 * com saldo progressivo linha a linha alinhado ao saldo atual da conta.
 */
export function buildAccountLedger(params: {
  account: TreasuryAccount;
  accounts?: TreasuryAccount[];
  receipts?: PaymentReceipt[];
  expenses?: ExpenseRequest[];
  accountTransfers?: TreasuryAccountTransfer[];
}): AccountLedgerResult {
  const { account, accounts = [account], receipts = [], expenses = [], accountTransfers = [] } = params;

  const rawEntries: Omit<AccountLedgerEntry, 'runningBalanceInCents'>[] = [];
  let totalInflowInCents = 0;
  let totalOutflowInCents = 0;
  let cancelledCount = 0;

  for (const r of receipts || []) {
    if (!r) continue;
    const hasSplits = Array.isArray(r.splitAllocations) && r.splitAllocations.length > 0;
    const matchingSplit = hasSplits
      ? r.splitAllocations!.find((s) => s.accountId === account.id && s.amountInCents > 0)
      : undefined;

    if (hasSplits) {
      if (!matchingSplit) continue;
    } else {
      const resolvedAccountId = resolveReceiptTargetAccountId(r, accounts);
      if (resolvedAccountId !== account.id) continue;
    }

    const isCancelled = Boolean(r.isCancelled || r.status === 'anulado');
    const amt = Math.max(
      0,
      Math.round(matchingSplit ? matchingSplit.amountInCents : r.amountPaidInCents || 0)
    );
    const splitNote = matchingSplit
      ? `Divisão automática de ${(r.amountPaidInCents / 100).toLocaleString('pt-AO', { minimumFractionDigits: 2 })} Kz`
      : '';
    const mergedNotes = [splitNote, r.notes].filter(Boolean).join(' · ') || undefined;

    if (isCancelled) {
      cancelledCount++;
      rawEntries.push({
        id: `REC-${r.id}`,
        date: r.paidAt || '',
        kind: 'anulado',
        documentNumber: r.receiptNumber || r.id,
        title: `${r.feeTitle} (Anulado)`,
        counterparty: r.memberName,
        paymentMethod: r.paymentMethod,
        categoryOrFee: r.periodLabel || r.feeTitle,
        amountInCents: amt,
        signedAmountInCents: 0,
        notes: r.cancellationReason ? `Motivo: ${r.cancellationReason}` : mergedNotes,
        isCancelled: true,
      });
    } else {
      totalInflowInCents += amt;
      rawEntries.push({
        id: `REC-${r.id}`,
        date: r.paidAt || '',
        kind: 'entrada',
        documentNumber: r.receiptNumber || r.id,
        title: r.feeTitle,
        counterparty: r.memberName,
        paymentMethod: r.paymentMethod,
        categoryOrFee: r.periodLabel || r.feeTitle,
        amountInCents: amt,
        signedAmountInCents: amt,
        notes: mergedNotes,
        isCancelled: false,
      });
    }
  }

  const fallbackAccount = accounts.find((a) => a.active) || accounts[0];
  for (const e of expenses || []) {
    if (!e || e.status !== 'pago') continue;
    const expAccountId = e.accountId || fallbackAccount?.id;
    if (expAccountId !== account.id) continue;

    const amt = Math.max(0, Math.round(e.amountInCents || 0));
    totalOutflowInCents += amt;
    rawEntries.push({
      id: `EXP-${e.id}`,
      date: e.paidAt || e.createdAt || '',
      kind: 'saida',
      documentNumber: e.id,
      title: e.title,
      counterparty: e.requestedByName,
      categoryOrFee: e.category,
      amountInCents: amt,
      signedAmountInCents: -amt,
      notes: e.description,
      isCancelled: false,
    });
  }

  for (const trf of accountTransfers || []) {
    if (!trf || trf.amountInCents <= 0) continue;
    const amt = Math.max(0, Math.round(trf.amountInCents || 0));
    if (trf.fromAccountId === account.id) {
      totalOutflowInCents += amt;
      rawEntries.push({
        id: `TRF-OUT-${trf.id}`,
        date: trf.transferredAt || '',
        kind: 'saida',
        documentNumber: trf.id,
        title: `Transferência Enviada → ${trf.toAccountName}`,
        counterparty: trf.transferredByName,
        categoryOrFee: 'Transferência entre Contas',
        amountInCents: amt,
        signedAmountInCents: -amt,
        notes: trf.reason,
        isCancelled: false,
      });
    }
    if (trf.toAccountId === account.id) {
      totalInflowInCents += amt;
      rawEntries.push({
        id: `TRF-IN-${trf.id}`,
        date: trf.transferredAt || '',
        kind: 'entrada',
        documentNumber: trf.id,
        title: `Transferência Recebida ← ${trf.fromAccountName}`,
        counterparty: trf.transferredByName,
        categoryOrFee: 'Transferência entre Contas',
        amountInCents: amt,
        signedAmountInCents: amt,
        notes: trf.reason,
        isCancelled: false,
      });
    }
  }

  // Ordenação cronológica ascendente para cálculo exato do saldo progressivo
  rawEntries.sort((a, b) => {
    const cmp = (a.date || '').localeCompare(b.date || '');
    if (cmp !== 0) return cmp;
    return a.id.localeCompare(b.id);
  });

  const closingBalanceInCents = Math.round(account.currentBalanceInCents || 0);
  const netMovementInCents = totalInflowInCents - totalOutflowInCents;
  const openingBalanceInCents = closingBalanceInCents - netMovementInCents;

  let running = openingBalanceInCents;
  const entries: AccountLedgerEntry[] = rawEntries.map((item) => {
    running += item.signedAmountInCents;
    return {
      ...item,
      runningBalanceInCents: running,
    };
  });

  return {
    account,
    openingBalanceInCents,
    totalInflowInCents,
    totalOutflowInCents,
    netMovementInCents,
    closingBalanceInCents,
    entriesCount: entries.length,
    cancelledCount,
    entries,
  };
}

export interface QuickProofOption {
  id: string;
  kind: 'agreement_installment' | 'quota_balance' | 'quota_single' | 'fee_item';
  feeDefinitionId: string;
  label: string;
  subtitle: string;
  amountInCents: number;
  quotaAgreementId?: string;
  quotaInstallmentId?: string;
  quotaInstallmentNumber?: number;
}

export const QUOTA_AGREEMENT_FREQUENCY_LABELS: Record<QuotaAgreementFrequency, string> = {
  semanal: 'Semanal',
  quinzenal: 'Quinzenal',
  mensal: 'Mensal',
};

function parseIsoDateParts(isoDate: string): { year: number; month: number; day: number } | null {
  const clean = String(isoDate || '').slice(0, 10);
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatUtcIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function generateInstallmentDueDate(
  firstDueDateISO: string,
  indexZeroBased: number,
  frequency: QuotaAgreementFrequency
): string {
  const parts = parseIsoDateParts(firstDueDateISO) || parseIsoDateParts(getTodayISODate())!;
  if (indexZeroBased <= 0) {
    return formatUtcIsoDate(parts.year, parts.month, parts.day);
  }

  if (frequency === 'semanal' || frequency === 'quinzenal') {
    const stepDays = frequency === 'semanal' ? 7 : 14;
    const utc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + indexZeroBased * stepDays));
    return formatUtcIsoDate(utc.getUTCFullYear(), utc.getUTCMonth() + 1, utc.getUTCDate());
  }

  // Mensal: avança meses preservando o dia ou o último dia do mês destino
  const totalMonths = parts.year * 12 + (parts.month - 1) + indexZeroBased;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const targetDay = Math.min(parts.day, daysInTargetMonth);
  return formatUtcIsoDate(targetYear, targetMonth, targetDay);
}

/**
 * Gera o plano exato de parcelas garantindo soma 100% idêntica a totalAmountInCents
 * e evitando valores quebrados em cêntimos sempre que o total estiver em Kwanzas inteiros.
 */
export function generateQuotaInstallmentSchedule(params: {
  agreementId: string;
  totalAmountInCents: number;
  installmentsCount: number;
  frequency: QuotaAgreementFrequency;
  firstDueDate: string;
}): QuotaInstallment[] {
  const safeTotal = Math.max(0, Math.round(params.totalAmountInCents || 0));
  const safeCount = Math.max(2, Math.min(24, Math.round(params.installmentsCount || 2)));
  const cleanFirstDate = parseIsoDateParts(params.firstDueDate)
    ? params.firstDueDate.slice(0, 10)
    : getTodayISODate();

  const amountsInCents: number[] = [];
  if (safeTotal % 100 === 0 && safeTotal >= safeCount * 100) {
    const totalKz = Math.round(safeTotal / 100);
    const baseKz = Math.floor(totalKz / safeCount);
    const remKz = totalKz % safeCount;
    for (let i = 0; i < safeCount; i++) {
      amountsInCents.push((baseKz + (i < remKz ? 1 : 0)) * 100);
    }
  } else {
    const baseCents = Math.floor(safeTotal / safeCount);
    const remCents = safeTotal % safeCount;
    for (let i = 0; i < safeCount; i++) {
      amountsInCents.push(baseCents + (i < remCents ? 1 : 0));
    }
  }

  return amountsInCents.map((amt, index) => ({
    id: `${params.agreementId}-P${String(index + 1).padStart(2, '0')}`,
    installmentNumber: index + 1,
    dueDate: generateInstallmentDueDate(cleanFirstDate, index, params.frequency),
    amountInCents: amt,
    status: 'pendente',
  }));
}

export interface QuotaAgreementSummary {
  totalCount: number;
  paidCount: number;
  pendingCount: number;
  overdueCount: number;
  overdueInstallments: QuotaInstallment[];
  overdueAmountInCents: number;
  paidAmountInCents: number;
  remainingAmountInCents: number;
  nextPendingInstallment: QuotaInstallment | null;
  progressPercent: number;
  isOverdue: boolean;
}

export function summarizeQuotaAgreement(
  agreement: QuotaPaymentAgreement,
  todayISO: string = getTodayISODate()
): QuotaAgreementSummary {
  const installments = Array.isArray(agreement.installments) ? agreement.installments : [];
  const totalCount = installments.length;
  const paidInstallments = installments.filter((i) => i.status === 'pago');
  const pendingInstallments = installments
    .filter((i) => i.status !== 'pago')
    .sort((a, b) => a.installmentNumber - b.installmentNumber);

  const overdueInstallments =
    agreement.status === 'ativo'
      ? pendingInstallments.filter((i) => Boolean(i.dueDate) && i.dueDate.slice(0, 10) < todayISO)
      : [];

  const paidAmountInCents = paidInstallments.reduce(
    (sum, i) => sum + Math.max(0, Math.round(i.paidAmountInCents ?? i.amountInCents ?? 0)),
    0
  );
  const agreedTotal = Math.max(
    0,
    Math.round(
      agreement.agreedTotalInCents ||
        installments.reduce((sum, i) => sum + Math.max(0, Math.round(i.amountInCents || 0)), 0)
    )
  );
  const remainingAmountInCents = Math.max(
    0,
    pendingInstallments.reduce((sum, i) => sum + Math.max(0, Math.round(i.amountInCents || 0)), 0)
  );
  const overdueAmountInCents = overdueInstallments.reduce(
    (sum, i) => sum + Math.max(0, Math.round(i.amountInCents || 0)),
    0
  );

  const progressPercent =
    agreedTotal > 0
      ? Math.min(100, Math.round((paidAmountInCents / agreedTotal) * 100))
      : totalCount > 0
      ? Math.min(100, Math.round((paidInstallments.length / totalCount) * 100))
      : 0;

  return {
    totalCount,
    paidCount: paidInstallments.length,
    pendingCount: pendingInstallments.length,
    overdueCount: overdueInstallments.length,
    overdueInstallments,
    overdueAmountInCents,
    paidAmountInCents,
    remainingAmountInCents,
    nextPendingInstallment: pendingInstallments[0] || null,
    progressPercent,
    isOverdue: overdueInstallments.length > 0,
  };
}

export function getActiveOrProposedAgreementForMember(
  agreements: QuotaPaymentAgreement[] = [],
  memberId?: string | null
): QuotaPaymentAgreement | undefined {
  if (!memberId || !Array.isArray(agreements)) return undefined;
  const memberAgreements = agreements.filter((a) => a && a.memberId === memberId);
  return (
    memberAgreements.find((a) => a.status === 'ativo') ||
    memberAgreements.find((a) => a.status === 'proposto')
  );
}

export function settleAgreementInstallment(params: {
  agreement: QuotaPaymentAgreement;
  installmentId?: string;
  installmentNumber?: number;
  paidAt: string;
  paidAmountInCents: number;
  paymentMethod: PaymentMethod;
  receiptId: string;
  proofId?: string;
  notes?: string;
}): QuotaPaymentAgreement {
  const { agreement, installmentId, installmentNumber, paidAt, paidAmountInCents, paymentMethod, receiptId, proofId, notes } =
    params;

  let matched = false;
  const nextInstallments = agreement.installments.map((inst) => {
    const isTarget =
      inst.status !== 'pago' &&
      ((installmentId && inst.id === installmentId) ||
        (installmentNumber !== undefined && inst.installmentNumber === installmentNumber));
    if (!isTarget && (!installmentId && installmentNumber === undefined)) {
      return inst;
    }
    if (isTarget) {
      matched = true;
      return {
        ...inst,
        status: 'pago' as const,
        paidAt,
        paidAmountInCents: Math.max(0, Math.round(paidAmountInCents || inst.amountInCents)),
        paymentMethod,
        linkedReceiptId: receiptId,
        ...(proofId ? { linkedProofId: proofId } : {}),
        ...(notes ? { notes } : {}),
      };
    }
    return inst;
  });

  // Se nenhum ID específico bateu, liquida a próxima parcela pendente
  const finalInstallments = matched
    ? nextInstallments
    : (() => {
        const firstPending = nextInstallments.find((i) => i.status !== 'pago');
        if (!firstPending) return nextInstallments;
        return nextInstallments.map((inst) =>
          inst.id === firstPending.id
            ? {
                ...inst,
                status: 'pago' as const,
                paidAt,
                paidAmountInCents: Math.max(0, Math.round(paidAmountInCents || inst.amountInCents)),
                paymentMethod,
                linkedReceiptId: receiptId,
                ...(proofId ? { linkedProofId: proofId } : {}),
                ...(notes ? { notes } : {}),
              }
            : inst
        );
      })();

  const allPaid = finalInstallments.length > 0 && finalInstallments.every((i) => i.status === 'pago');

  return {
    ...agreement,
    installments: finalInstallments,
    status: allPaid ? 'concluido' : agreement.status,
    ...(allPaid ? { completedAt: paidAt } : {}),
    updatedAt: paidAt,
  };
}

/**
 * Retorna comprovativos rejeitados de um membro que ainda não possuem um reenvio corrigido posterior.
 */
export function getUnresolvedRejectedProofs(
  proofs: PaymentProofReport[] = [],
  memberId?: string | null
): PaymentProofReport[] {
  if (!memberId) return [];
  const memberProofs = proofs.filter((p) => p && p.memberId === memberId);
  const replacedIds = new Set(
    memberProofs
      .map((p) => p.resubmittedFromProofId)
      .filter((id): id is string => Boolean(id))
  );
  return memberProofs
    .filter((p) => p.status === 'rejeitado' && !replacedIds.has(p.id))
    .sort((a, b) => (b.verifiedAt || b.createdAt || '').localeCompare(a.verifiedAt || a.createdAt || ''));
}

/**
 * Constrói atalhos inteligentes para o formulário de Reportar Pagamento no Portal do Membro,
 * ligando diretamente a dívida de quotas em aberto, parcelas de acordo ativo e taxas/contribuições ativas da Tesouraria.
 */
export function buildQuickProofItemsForMember(params: {
  memberQuotaSummary: MemberQuotaSummary | null;
  selectableFees: FeeDefinition[];
  defaultQuotaFeeId?: string;
  quotaAgreements?: QuotaPaymentAgreement[];
  todayISO?: string;
}): QuickProofOption[] {
  const { memberQuotaSummary, selectableFees, defaultQuotaFeeId, quotaAgreements = [], todayISO } = params;
  const items: QuickProofOption[] = [];

  const quotaFee =
    selectableFees.find((f) => f.id === defaultQuotaFeeId) ||
    selectableFees.find((f) => f.id === DEFAULT_QUOTA_FEE_ID) ||
    selectableFees.find((f) => f.category === 'quota_diaria' || f.category === 'quota_mensal') ||
    selectableFees[0];

  if (memberQuotaSummary && quotaFee) {
    const activeAgreement = quotaAgreements.find(
      (ag) => ag && ag.memberId === memberQuotaSummary.member.id && ag.status === 'ativo'
    );
    if (activeAgreement) {
      const agSummary = summarizeQuotaAgreement(activeAgreement, todayISO);
      if (agSummary.nextPendingInstallment) {
        const nextInst = agSummary.nextPendingInstallment;
        const isOverdue = Boolean(nextInst.dueDate) && nextInst.dueDate.slice(0, 10) < (todayISO || getTodayISODate());
        items.push({
          id: `quick-agreement-${activeAgreement.id}-${nextInst.id}`,
          kind: 'agreement_installment',
          feeDefinitionId: quotaFee.id,
          label: `Parcela ${nextInst.installmentNumber}/${agSummary.totalCount} · Acordo ${activeAgreement.id}`,
          subtitle: `${isOverdue ? 'Em atraso · ' : ''}Vencimento: ${nextInst.dueDate} · ${quotaFee.title}`,
          amountInCents: nextInst.amountInCents,
          quotaAgreementId: activeAgreement.id,
          quotaInstallmentId: nextInst.id,
          quotaInstallmentNumber: nextInst.installmentNumber,
        });
      }
    }

    if (memberQuotaSummary.balanceDueInCents > 0) {
      const periods = memberQuotaSummary.remainingPeriods;
      items.push({
        id: 'quick-quota-balance',
        kind: 'quota_balance',
        feeDefinitionId: quotaFee.id,
        label: 'Regularizar Saldo Total de Quotas em Aberto',
        subtitle: `${periods > 0 ? `${periods} ${memberQuotaSummary.frequency === 'domingo' ? 'domingo(s)' : 'mês(es)'} em aberto` : 'Saldo de regularização'} · ${quotaFee.title}`,
        amountInCents: memberQuotaSummary.balanceDueInCents,
      });
    }

    if (
      memberQuotaSummary.unitQuotaInCents > 0 &&
      memberQuotaSummary.unitQuotaInCents !== memberQuotaSummary.balanceDueInCents
    ) {
      items.push({
        id: 'quick-quota-single',
        kind: 'quota_single',
        feeDefinitionId: quotaFee.id,
        label: memberQuotaSummary.frequency === 'domingo' ? 'Pagar 1 Quota (Domingo)' : 'Pagar 1 Quota Mensal',
        subtitle: quotaFee.title,
        amountInCents: memberQuotaSummary.unitQuotaInCents,
      });
    }
  }

  for (const fee of selectableFees) {
    if (quotaFee && fee.id === quotaFee.id) continue;
    if (!fee.active || fee.amountInCents <= 0) continue;
    items.push({
      id: `quick-fee-${fee.id}`,
      kind: 'fee_item',
      feeDefinitionId: fee.id,
      label: fee.title,
      subtitle:
        fee.category === 'contribuicao_atividade'
          ? 'Contribuição de Atividade'
          : fee.category === 'doacao'
          ? 'Doação / Oferta'
          : 'Taxa Institucional',
      amountInCents: fee.amountInCents,
    });
  }

  return items;
}

/**
 * Localiza o recibo oficial emitido na Tesouraria a partir de um comprovativo confirmado.
 */
export function findMatchingReceiptForProof(
  proof: PaymentProofReport,
  receipts: PaymentReceipt[] = []
): PaymentReceipt | undefined {
  if (!proof || !Array.isArray(receipts)) return undefined;
  if (proof.linkedReceiptId) {
    const exact = receipts.find((r) => r.id === proof.linkedReceiptId);
    if (exact) return exact;
  }
  if (proof.linkedQuotaReceiptId) {
    const exactQuota = receipts.find((r) => r.id === proof.linkedQuotaReceiptId);
    if (exactQuota) return exactQuota;
  }
  const combinedBaseAmount = proof.combinedQuotaSettlement?.includeOverdueQuotas
    ? proof.combinedQuotaSettlement.baseFeeAmountInCents
    : undefined;
  return (
    receipts.find(
      (r) =>
        r.memberId === proof.memberId &&
        Boolean(proof.referenceCode) &&
        r.referenceOrProof === proof.referenceCode &&
        (r.amountPaidInCents === proof.amountInCents ||
          (combinedBaseAmount !== undefined && combinedBaseAmount > 0 && r.amountPaidInCents === combinedBaseAmount))
    ) ||
    receipts.find(
      (r) =>
        r.memberId === proof.memberId &&
        r.feeDefinitionId === proof.feeDefinitionId &&
        r.amountPaidInCents === proof.amountInCents &&
        (!proof.createdAt || !r.paidAt || r.paidAt >= proof.createdAt)
    )
  );
}

/**
 * Localiza os recibos emitidos a partir de um comprovativo confirmado (incluindo liquidação conjunta de taxa + quotas em atraso).
 */
export function findMatchingReceiptsForProof(
  proof: PaymentProofReport,
  receipts: PaymentReceipt[] = []
): { mainReceipt?: PaymentReceipt; quotaReceipt?: PaymentReceipt; allReceipts: PaymentReceipt[] } {
  if (!proof || !Array.isArray(receipts)) {
    return { allReceipts: [] };
  }

  let mainReceipt = proof.linkedReceiptId
    ? receipts.find((r) => r.id === proof.linkedReceiptId)
    : undefined;
  let quotaReceipt = proof.linkedQuotaReceiptId
    ? receipts.find((r) => r.id === proof.linkedQuotaReceiptId)
    : undefined;

  if (!mainReceipt) {
    mainReceipt = findMatchingReceiptForProof(proof, receipts);
  }

  if (!quotaReceipt && proof.combinedQuotaSettlement?.includeOverdueQuotas && proof.combinedQuotaSettlement.quotaAmountInCents > 0) {
    const settlement = proof.combinedQuotaSettlement;
    quotaReceipt = receipts.find(
      (r) =>
        r.id !== mainReceipt?.id &&
        r.memberId === proof.memberId &&
        r.feeDefinitionId === settlement.quotaFeeDefinitionId &&
        r.amountPaidInCents === settlement.quotaAmountInCents &&
        (Boolean(proof.referenceCode) && r.referenceOrProof === proof.referenceCode
          ? true
          : !proof.createdAt || !r.paidAt || r.paidAt >= proof.createdAt)
    );
  }

  if (mainReceipt && quotaReceipt && mainReceipt.id === quotaReceipt.id) {
    // Caso o comprovativo seja exclusivamente de quotas em atraso sem taxa base
    mainReceipt = undefined;
  }

  const allReceipts: PaymentReceipt[] = [];
  if (mainReceipt) allReceipts.push(mainReceipt);
  if (quotaReceipt && !allReceipts.some((r) => r.id === quotaReceipt!.id)) {
    allReceipts.push(quotaReceipt);
  }

  return { mainReceipt, quotaReceipt, allReceipts };
}
