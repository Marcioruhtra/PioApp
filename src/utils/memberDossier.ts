import {
  AuditLogEntry,
  ClubActivity,
  EnrollmentCompletionCertificate,
  Member,
  MemberQuotaExemption,
  MemberTemporaryLeave,
  MemberTrainingProgress,
  OfficialDocument,
  PaymentReceipt,
  QuotaPaymentAgreement,
  UserAccount,
} from '../types';
import { ClubDatabaseState } from '../services/storageService';
import {
  calculateMemberQuotaSummary,
  doesExemptionBelongToMember,
  MemberQuotaSummary,
  QUOTA_EXEMPTION_KIND_LABELS,
  resolveQuotaConfig,
} from '../services/quotaService';
import { calculateAgeYears, getTodayISODate } from './date';
import { formatKz } from './currency';
import { getMemberTeamLabel, isDirectionMember } from '../services/accountSyncService';
import {
  doesLeaveBelongToMember,
  getActiveLeaveForMember,
  TEMPORARY_LEAVE_CATEGORY_LABELS,
} from '../services/temporaryLeaveService';

export interface MemberAttendanceEntry {
  activityId: string;
  title: string;
  type: ClubActivity['type'];
  date: string;
  location: string;
  stage: ClubActivity['stage'];
  status: 'presente' | 'justificado' | 'ausente';
  notes?: string;
}

export interface MemberTimelineEvent {
  id: string;
  date: string;
  title: string;
  description: string;
  actorName?: string;
  category: 'cadastro' | 'formacao' | 'equipa' | 'tesouraria' | 'auditoria' | 'documento' | 'atividade';
}

export interface MemberDossierData {
  ageYears: number | null;
  isMinor: boolean;
  missingGuardianInfo: boolean;
  linkedUser: UserAccount | null;
  training: {
    items: (MemberTrainingProgress & { progressPercent: number; isCompleted: boolean })[];
    classesCount: number;
    honorsCount: number;
    completedCount: number;
    averageProgressPercent: number;
  };
  attendance: {
    entries: MemberAttendanceEntry[];
    totalRecorded: number;
    presentCount: number;
    justifiedCount: number;
    absentCount: number;
    attendanceRatePercent: number;
  };
  quotas: {
    summary: MemberQuotaSummary;
    receipts: PaymentReceipt[];
    documents: OfficialDocument[];
    agreements: QuotaPaymentAgreement[];
    exemptions: MemberQuotaExemption[];
    certificates: EnrollmentCompletionCertificate[];
  };
  temporaryLeaves: MemberTemporaryLeave[];
  activeLeave: MemberTemporaryLeave | null;
  timeline: MemberTimelineEvent[];
}

function matchesMemberRef(candidateId: string | undefined, member: Member): boolean {
  if (!candidateId) return false;
  return candidateId === member.id || candidateId === member.manualNumber;
}

function classifyAuditCategory(entry: AuditLogEntry): MemberTimelineEvent['category'] {
  const mod = (entry.module || '').toLowerCase();
  if (mod === 'treasury') return 'tesouraria';
  if (mod === 'training') return 'formacao';
  if (mod === 'documents') return 'documento';
  if (mod === 'activities') return 'atividade';
  if ((entry.action || '').includes('EQUIPA')) return 'equipa';
  if (mod === 'members') return 'cadastro';
  return 'auditoria';
}

export function buildMemberDossierData(
  member: Member,
  state: Pick<
    ClubDatabaseState,
    'users' | 'trainingProgress' | 'activities' | 'settings' | 'fees' | 'receipts' | 'quotaWaivers' | 'documents' | 'auditLogs'
  > &
    Partial<
      Pick<
        ClubDatabaseState,
        'quotaAgreements' | 'quotaExemptions' | 'temporaryLeaves' | 'enrollmentRequests' | 'reconfirmationRequests' | 'enrollmentCertificates'
      >
    >,
  referenceDateStr: string = getTodayISODate()
): MemberDossierData {
  const refDate = referenceDateStr ? new Date(`${referenceDateStr}T12:00:00+01:00`) : new Date();
  const ageYears = calculateAgeYears(member.birthDate, isNaN(refDate.getTime()) ? new Date() : refDate);
  const isMinor = ageYears !== null && ageYears < 18;
  const missingGuardianInfo = false;

  const linkedUser =
    (state.users || []).find(
      (u) =>
        u.linkedMemberId === member.id ||
        u.linkedMemberId === member.manualNumber ||
        (member.manualNumber && u.manualNumber === member.manualNumber) ||
        (member.email && u.email && u.email.trim().toLowerCase() === member.email.trim().toLowerCase())
    ) || null;

  // Formação (Classes & Especialidades)
  const trainingItems = (state.trainingProgress || [])
    .filter((tp) => matchesMemberRef(tp.memberId, member))
    .map((tp) => {
      const total = tp.totalRequirements > 0 ? tp.totalRequirements : 1;
      const progressPercent = Math.min(
        100,
        Math.round((tp.completedRequirements.length / total) * 100)
      );
      const isCompleted =
        tp.finalAuthorizedApproval ||
        (tp.instructorValidated && tp.completedRequirements.length >= tp.totalRequirements);
      return {
        ...tp,
        progressPercent,
        isCompleted,
      };
    });

  const classesCount = trainingItems.filter((t) => t.type === 'classe').length;
  const honorsCount = trainingItems.filter((t) => t.type === 'especialidade').length;
  const completedCount = trainingItems.filter((t) => t.isCompleted).length;
  const averageProgressPercent =
    trainingItems.length > 0
      ? Math.round(
          trainingItems.reduce((sum, item) => sum + item.progressPercent, 0) /
            trainingItems.length
        )
      : 0;

  // Assiduidade & Atividades
  const attendanceEntries: MemberAttendanceEntry[] = [];
  (state.activities || []).forEach((act) => {
    const rec = (act.attendees || []).find((att) => matchesMemberRef(att.memberId, member));
    if (rec) {
      const status: MemberAttendanceEntry['status'] = rec.present
        ? 'presente'
        : rec.justified
        ? 'justificado'
        : 'ausente';
      attendanceEntries.push({
        activityId: act.id,
        title: act.title,
        type: act.type,
        date: act.startDate,
        location: act.location,
        stage: act.stage,
        status,
        notes: rec.notes,
      });
    }
  });
  attendanceEntries.sort((a, b) => b.date.localeCompare(a.date));

  const totalRecorded = attendanceEntries.length;
  const presentCount = attendanceEntries.filter((e) => e.status === 'presente').length;
  const justifiedCount = attendanceEntries.filter((e) => e.status === 'justificado').length;
  const absentCount = attendanceEntries.filter((e) => e.status === 'ausente').length;
  const attendanceRatePercent =
    totalRecorded > 0 ? Math.round(((presentCount + justifiedCount) / totalRecorded) * 100) : 0;

  // Quotas, Acordos Parcelados, Recibos, Certificados e Documentos Oficiais
  const effectiveQuotaConfig = resolveQuotaConfig(state.settings, state.fees || []);
  const summary = calculateMemberQuotaSummary(
    member,
    effectiveQuotaConfig,
    state.fees || [],
    state.receipts || [],
    referenceDateStr,
    state.quotaWaivers || [],
    state.quotaExemptions || []
  );

  const memberReceipts = (state.receipts || [])
    .filter(
      (r) =>
        matchesMemberRef(r.memberId, member) ||
        r.memberName.trim().toLowerCase() === member.fullName.trim().toLowerCase()
    )
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt));

  const memberAgreements = (state.quotaAgreements || [])
    .filter((ag) => ag && matchesMemberRef(ag.memberId, member))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const memberExemptions = (state.quotaExemptions || [])
    .filter((ex) => ex && doesExemptionBelongToMember(ex, member))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const memberLeaves = (state.temporaryLeaves || [])
    .filter((lv) => lv && doesLeaveBelongToMember(lv, member))
    .sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || ''));

  const activeLeave = getActiveLeaveForMember(memberLeaves, member, referenceDateStr);

  const memberDocuments = (state.documents || [])
    .filter(
      (d) =>
        matchesMemberRef(d.issuedToMemberId, member) ||
        (d.issuedToName &&
          d.issuedToName.trim().toLowerCase() === member.fullName.trim().toLowerCase())
    )
    .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));

  const memberCertificates = (state.enrollmentCertificates || [])
    .filter(
      (c) =>
        matchesMemberRef(c.memberId, member) ||
        (c.memberManualNumber && c.memberManualNumber === member.manualNumber)
    )
    .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''));

  // Linha do Tempo Associativa Completa (Passaporte Cronológico)
  const timeline: MemberTimelineEvent[] = [];
  const seenIds = new Set<string>();
  const coveredEntityIds = new Set<string>();
  const pushTimeline = (ev: MemberTimelineEvent) => {
    if (!ev.date || seenIds.has(ev.id)) return;
    seenIds.add(ev.id);
    timeline.push(ev);
  };

  if (member.joinedDate || member.createdAt) {
    const isDir = isDirectionMember(member, state.users || []);
    const teamDisplay = getMemberTeamLabel(member, state.users || []);
    pushTimeline({
      id: `ML-JOIN-${member.id}`,
      date: member.joinedDate || member.createdAt,
      title: 'Admissão Oficial no Clube',
      description: `Ingresso registado na categoria ${member.category.toUpperCase()}${
        isDir ? ` · ${teamDisplay}` : member.unitOrTeam ? ` · Equipa ${member.unitOrTeam}` : ''
      }.`,
      category: 'cadastro',
    });
  }

  if (member.investitureDate) {
    pushTimeline({
      id: `ML-INV-${member.id}`,
      date: member.investitureDate,
      title: 'Cerimónia de Investidura',
      description: `Investido oficialmente na categoria ${
        member.category === 'lider' ? 'Líder' : 'Embaixador'
      }.`,
      category: 'formacao',
    });
  }

  // Inscrições / Reingressos associados
  (state.enrollmentRequests || []).forEach((req) => {
    const matchesEnroll =
      req.createdMemberId === member.id ||
      (member.enrollmentProtocol && req.protocolNumber === member.enrollmentProtocol) ||
      (member.identityCardNumber &&
        req.identityCardNumber &&
        req.identityCardNumber.replace(/[\s.-]+/g, '').toUpperCase() ===
          member.identityCardNumber.replace(/[\s.-]+/g, '').toUpperCase());
    if (!matchesEnroll) return;

    coveredEntityIds.add(req.id);
    pushTimeline({
      id: `ML-ENR-SUB-${req.id}`,
      date: req.submittedAt,
      title: `Pedido de Inscrição (${req.protocolNumber})`,
      description: `Submissão de ficha para categoria ${req.category.toUpperCase()}.`,
      category: 'cadastro',
    });

    if (req.reviewedAt && req.status === 'aprovado') {
      pushTimeline({
        id: `ML-ENR-APP-${req.id}`,
        date: req.reviewedAt,
        title: req.reactivatedFromMemberId ? 'Reingresso Aprovado' : 'Inscrição Aprovada',
        description:
          req.decisionReason ||
          `Matrícula ${req.manualNumber || member.manualNumber} homologada.`,
        actorName: req.reviewedByName,
        category: 'cadastro',
      });
    }
    if (req.reentryFinancialResolution?.appliedAt || req.reentryFinancialResolution?.decidedAt) {
      const resModeLabel =
        req.reentryFinancialResolution.mode === 'criar_acordo'
          ? `Acordo parcelado automático (${req.reentryFinancialResolution.installmentsCount || 3}x)`
          : req.reentryFinancialResolution.mode === 'anistia_perdao'
          ? 'Anistia / perdão de saldo anterior'
          : 'Preservação integral de histórico e saldo';
      pushTimeline({
        id: `ML-ENR-FIN-${req.id}`,
        date:
          req.reentryFinancialResolution.appliedAt ||
          req.reentryFinancialResolution.decidedAt ||
          req.reviewedAt ||
          req.submittedAt,
        title: `Memória Financeira no Reingresso (${req.protocolNumber})`,
        description: `${resModeLabel}${
          req.reentryFinancialResolution.reason ? ` · ${req.reentryFinancialResolution.reason}` : ''
        }`,
        actorName:
          req.reentryFinancialResolution.appliedByName ||
          req.reentryFinancialResolution.decidedByName,
        category: 'tesouraria',
      });
    }
  });

  // Reconfirmações
  (state.reconfirmationRequests || []).forEach((rr) => {
    if (!matchesMemberRef(rr.memberId, member)) return;
    coveredEntityIds.add(rr.id);
    const changesList = Array.isArray(rr.changedFields) ? rr.changedFields : [];
    pushTimeline({
      id: `ML-RECONF-SUB-${rr.id}`,
      date: rr.submittedAt,
      title: 'Pedido de Reconfirmação Anual',
      description:
        changesList.length > 0
          ? `Submetido com ${changesList.length} alteração(ões) cadastral(is) para conferência.`
          : 'Reconfirmação anual submetida.',
      category: 'cadastro',
    });
    if (rr.reviewedAt) {
      pushTimeline({
        id: `ML-RECONF-REV-${rr.id}`,
        date: rr.reviewedAt,
        title:
          rr.status === 'validado'
            ? 'Reconfirmação Validada'
            : rr.status === 'rejeitado'
            ? 'Reconfirmação Devolvida'
            : 'Reconfirmação Analisada',
        description: rr.decisionReason || 'Análise concluída pela Secretaria.',
        actorName: rr.reviewedByName,
        category: 'cadastro',
      });
    }
  });

  if (member.lastReconfirmedAt) {
    pushTimeline({
      id: `ML-LAST-RECONF-${member.id}`,
      date: member.lastReconfirmedAt,
      title: 'Vínculo Anual Reconfirmado',
      description: `Reconfirmação registada${
        member.lastReconfirmedPeriodId ? ` (${member.lastReconfirmedPeriodId})` : ''
      }.`,
      category: 'cadastro',
    });
  }

  // Certificados Oficiais de Inscrição / Reconfirmação
  memberCertificates.forEach((cert) => {
    coveredEntityIds.add(cert.id);
    const yearLabel =
      cert.reconfirmationPeriodLabel ||
      (cert.issuedAt ? `Ano ${cert.issuedAt.slice(0, 4)}` : 'Ano Corrente');
    pushTimeline({
      id: `ML-CERT-${cert.id}`,
      date: cert.issuedAt,
      title:
        cert.type === 'inscricao'
          ? `Comprovativo Oficial de Inscrição (${cert.certificateNumber})`
          : `Comprovativo de Reconfirmação (${cert.certificateNumber})`,
      description: `Emitido para ${yearLabel}${
        cert.feeReceiptNumbers?.length ? ` · Recibo(s): ${cert.feeReceiptNumbers.join(', ')}` : ''
      }.`,
      actorName: cert.validatedByName,
      category: 'documento',
    });
  });

  // Formação Curricular (Módulos & Medalhas)
  trainingItems.forEach((tp) => {
    coveredEntityIds.add(tp.id);
    const typeLabel = tp.type === 'classe' ? 'Módulo' : 'Medalha';
    if (tp.finalAuthorizedApproval) {
      pushTimeline({
        id: `ML-TRN-APP-${tp.id}`,
        date: tp.approvedAt || tp.updatedAt,
        title: `${typeLabel} Concluído: ${tp.targetTitle}`,
        description: `100% homologado (${tp.completedRequirements.length}/${tp.totalRequirements} requisitos) · Instrutor: ${tp.instructorName}.`,
        actorName: tp.approvedByDirectorId ? undefined : tp.instructorName,
        category: 'formacao',
      });
    } else if (tp.completedRequirements.length > 0) {
      pushTimeline({
        id: `ML-TRN-PROG-${tp.id}`,
        date: tp.updatedAt,
        title: `${typeLabel} em Progresso: ${tp.targetTitle}`,
        description: `${tp.progressPercent}% concluído (${tp.completedRequirements.length}/${tp.totalRequirements} requisitos) · Instrutor: ${tp.instructorName}.`,
        actorName: tp.instructorName,
        category: 'formacao',
      });
    }
  });

  // Presenças e Participações em Atividades
  attendanceEntries.forEach((att) => {
    if (att.status === 'ausente' && !att.notes) return;
    pushTimeline({
      id: `ML-ATT-${att.activityId}-${member.id}`,
      date: att.date,
      title:
        att.status === 'presente'
          ? `Presença Confirmada: ${att.title}`
          : `Falta Justificada: ${att.title}`,
      description: `${att.location}${att.notes ? ` · Nota: ${att.notes}` : ''}`,
      category: 'atividade',
    });
  });

  // Recibos Confirmados
  memberReceipts
    .filter((r) => !r.isCancelled && r.status !== 'anulado')
    .forEach((r) => {
      coveredEntityIds.add(r.id);
      pushTimeline({
        id: `ML-REC-${r.id}`,
        date: r.paidAt,
        title: `Pagamento Confirmado (${r.receiptNumber})`,
        description: `${r.feeTitle} (${r.periodLabel}) · ${formatKz(r.amountPaidInCents)}.`,
        actorName: r.treasurerName,
        category: 'tesouraria',
      });
    });

  // Acordos de Pagamento Parcelado
  memberAgreements.forEach((ag) => {
    coveredEntityIds.add(ag.id);
    pushTimeline({
      id: `ML-ACQ-${ag.id}`,
      date: ag.createdAt,
      title: `Acordo de Pagamento Parcelado (${ag.id})`,
      description: `${ag.installmentsCount}x (${ag.frequency}) totalizando ${formatKz(ag.agreedTotalInCents)} · Estado: ${ag.status}.`,
      actorName: ag.createdByName,
      category: 'tesouraria',
    });
    if (ag.completedAt && ag.status === 'concluido') {
      pushTimeline({
        id: `ML-ACQ-DONE-${ag.id}`,
        date: ag.completedAt,
        title: `Acordo Parcelado Liquidado (${ag.id})`,
        description: `Todas as ${ag.installmentsCount} parcelas quitadas (${formatKz(ag.agreedTotalInCents)}).`,
        category: 'tesouraria',
      });
    }
  });

  // Bolsas, Isenções & Descontos Temporários
  memberExemptions.forEach((ex) => {
    coveredEntityIds.add(ex.id);
    const kindLabel = QUOTA_EXEMPTION_KIND_LABELS[ex.kind] || ex.kind;
    pushTimeline({
      id: `ML-BLQ-${ex.id}`,
      date: ex.createdAt,
      title: `${kindLabel} (${ex.id})`,
      description: `Vigência: ${ex.startDate} a ${ex.endDate}${
        ex.sponsorOrProgram ? ` · Padrinho: ${ex.sponsorOrProgram}` : ''
      } · ${ex.reason}`,
      actorName: ex.createdByName,
      category: 'tesouraria',
    });
    if (ex.status === 'revogada' && ex.revokedAt) {
      pushTimeline({
        id: `ML-BLQ-REV-${ex.id}`,
        date: ex.revokedAt,
        title: `Bolsa / Isenção Revogada (${ex.id})`,
        description: ex.revocationReason || 'Benefício encerrado pela Tesouraria/Direção.',
        actorName: ex.revokedByName,
        category: 'tesouraria',
      });
    }
  });

  // Licenças Temporárias (Secretaria <-> Tesouraria)
  memberLeaves.forEach((lv) => {
    coveredEntityIds.add(lv.id);
    const catLabel = TEMPORARY_LEAVE_CATEGORY_LABELS[lv.category] || lv.category;
    pushTimeline({
      id: `ML-LIC-${lv.id}`,
      date: lv.requestedAt,
      title: `Licença Temporária · ${catLabel} (${lv.id})`,
      description: `Período: ${lv.startDate} a ${lv.endDate} · Estado: ${lv.status}${
        lv.linkedExemptionId ? ` · Pausa de quotas: ${lv.linkedExemptionId}` : ''
      } · ${lv.reason}`,
      actorName: lv.requestedByName,
      category: 'cadastro',
    });
    if (lv.endedEarlyAt && (lv.status === 'encerrada' || lv.status === 'cancelada')) {
      pushTimeline({
        id: `ML-LIC-END-${lv.id}`,
        date: lv.endedEarlyAt,
        title:
          lv.status === 'encerrada'
            ? `Regresso de Licença Temporária (${lv.id})`
            : `Licença Temporária Cancelada (${lv.id})`,
        description: lv.endedEarlyReason || `Período ajustado até ${lv.endDate}.`,
        actorName: lv.endedEarlyByName,
        category: 'cadastro',
      });
    }
  });

  // Documentos Oficiais Emitidos
  memberDocuments
    .filter((d) => !d.isCancelled)
    .forEach((d) => {
      coveredEntityIds.add(d.id);
      pushTimeline({
        id: `ML-DOC-${d.id}`,
        date: d.issuedAt,
        title: `${d.title} (${d.documentNumber})`,
        description: `Documento oficial emitido (${d.documentType}).`,
        actorName: d.issuedByName,
        category: 'documento',
      });
    });

  if (member.archivedAt) {
    pushTimeline({
      id: `ML-ARC-${member.id}`,
      date: member.archivedAt,
      title: 'Arquivamento de Ficha',
      description: member.archiveReason || 'Ficha arquivada administrativamente.',
      category: 'cadastro',
    });
  }

  const normalizedName = member.fullName.trim().toLowerCase();
  (state.auditLogs || []).forEach((log) => {
    if (log.entityId && coveredEntityIds.has(log.entityId)) return;
    const matchesTarget =
      matchesMemberRef(log.entityId, member) ||
      (log.entityName && log.entityName.trim().toLowerCase() === normalizedName);
    if (matchesTarget) {
      pushTimeline({
        id: log.id,
        date: log.timestamp,
        title: log.action.replace(/_/g, ' '),
        description: log.details,
        actorName: log.actorName,
        category: classifyAuditCategory(log),
      });
    }
  });

  timeline.sort((a, b) => b.date.localeCompare(a.date));

  return {
    ageYears,
    isMinor,
    missingGuardianInfo,
    linkedUser,
    training: {
      items: trainingItems,
      classesCount,
      honorsCount,
      completedCount,
      averageProgressPercent,
    },
    attendance: {
      entries: attendanceEntries,
      totalRecorded,
      presentCount,
      justifiedCount,
      absentCount,
      attendanceRatePercent,
    },
    quotas: {
      summary,
      receipts: memberReceipts,
      documents: memberDocuments,
      agreements: memberAgreements,
      exemptions: memberExemptions,
      certificates: memberCertificates,
    },
    temporaryLeaves: memberLeaves,
    activeLeave,
    timeline,
  };
}
