import { ModuleName, PermissionAction, RoleType, UserAccount } from '../types';
import { ClubDatabaseState } from './storageService';
import {
  hasApproveMemberAccountPermission,
  hasPermission,
  canApproveOrExecuteExpense,
  canAnalyzeReportedReceipts,
  canRegularizeQuotas,
} from './permissionService';
import {
  getStrictLinkedMember,
  isDirectionMember,
  isPendingMemberAccountConfirmation,
} from './accountSyncService';
import {
  calculateClubQuotaTotals,
  calculateMemberQuotaSummary,
  getUnresolvedRejectedProofs,
  resolveQuotaConfig,
  summarizeQuotaAgreement,
} from './quotaService';
import { normalizeActivityType } from '../utils/activityUtils';
import { evaluateIdentityCardValidity, formatDateAO, getTodayISODate } from '../utils/date';
import { formatKz } from '../utils/currency';
import { hasMemberConfirmedRead, isMemberMessageRecipient } from '../utils/messageUtils';
import { getUnresolvedRejectedPortalRequests } from './memberRequestService';
import {
  getActiveLeaveForMember,
  getExpiringTemporaryLeaves,
  getPendingLeavesForMember,
  getPendingSecretariatLeavesCount,
  getPendingTemporaryLeavesCount,
} from './temporaryLeaveService';

export interface DashboardPendingActionItem {
  id: string;
  title: string;
  description: string;
  count: number;
  targetModule: ModuleName;
  targetTab?: string;
  actionLabel: string;
  severity: 'urgente' | 'atencao' | 'normal';
}

function checkPermission(
  role: RoleType,
  module: ModuleName,
  action: PermissionAction,
  permissionsMatrix?: Record<RoleType, Record<ModuleName, PermissionAction[]>>
): boolean {
  if (role === 'admin_tecnico') return true;
  if (permissionsMatrix && permissionsMatrix[role] && Array.isArray(permissionsMatrix[role][module])) {
    return permissionsMatrix[role][module].includes(action);
  }
  return hasPermission(role, module, action);
}

function computeActiveQuotaTotals(state: ClubDatabaseState) {
  const quotaConfig = resolveQuotaConfig(state.settings, state.fees || []);
  const today = getTodayISODate();
  const activeMembers = (state.members || []).filter((m) => m.status === 'ativo');
  const summaries = activeMembers.map((m) =>
    calculateMemberQuotaSummary(
      m,
      quotaConfig,
      state.fees || [],
      state.receipts || [],
      today,
      state.quotaWaivers || [],
      state.quotaExemptions || []
    )
  );
  return calculateClubQuotaTotals(summaries);
}

/**
 * Constrói a fila de "Ações Pendentes" orientada ao cargo do utilizador autenticado,
 * respeitando estritamente as competências e restrições de cada perfil.
 */
export function buildRolePendingActions(params: {
  state: ClubDatabaseState;
  currentUser: UserAccount;
  permissionsMatrix?: Record<RoleType, Record<ModuleName, PermissionAction[]>>;
}): DashboardPendingActionItem[] {
  const { state, currentUser } = params;
  const permissionsMatrix = params.permissionsMatrix || state.settings.permissionsMatrix;
  const role = currentUser.role;
  const items: DashboardPendingActionItem[] = [];

  const canMembersView = checkPermission(role, 'members', 'VIEW', permissionsMatrix);
  const pendingEnrollments = (state.enrollmentRequests || []).filter(
    (r) =>
      r.status === 'pendente' ||
      r.status === 'em_analise' ||
      r.status === 'aguardando_tesouraria'
  ).length;
  const pendingDirectorEnrollments = (state.enrollmentRequests || []).filter(
    (r) => r.status === 'aguardando_diretor'
  ).length;
  const pendingReconfs = (state.reconfirmationRequests || []).filter(
    (r) => r.status === 'pendente'
  ).length;
  const pendingDirectorReconfFee = (state.members || []).filter(
    (m) => m.reconfirmationFeeStatus === 'recusado_tesouraria'
  ).length;
  const conditionedReconfCount = (state.members || []).filter(
    (m) => m.reconfirmationTreasuryConditionStatus === 'aguardando_tesouraria'
  ).length;
  const pendingTemporaryLeaves = getPendingTemporaryLeavesCount(state.temporaryLeaves);
  const pendingSecretariatLeaves = getPendingSecretariatLeavesCount(state.temporaryLeaves);
  const expiringTemporaryLeaves = getExpiringTemporaryLeaves(
    state.temporaryLeaves,
    getTodayISODate(),
    7
  );
  const pendingUpdates = (state.requests || []).filter(
    (r) => r.category === 'atualizacao_dados' && (r.status === 'pendente' || r.status === 'em_analise')
  ).length;
  const pendingDeletions = (state.deletionRequests || []).filter(
    (r) => r.status === 'pendente'
  ).length;
  const pendingAccounts = (state.users || []).filter((u) =>
    isPendingMemberAccountConfirmation(u)
  ).length;
  const pendingProofs = (state.paymentProofs || []).filter(
    (p) => p.status === 'submetido'
  ).length;
  const pendingExpenses = (state.expenses || []).filter(
    (e) => e.status === 'solicitado'
  ).length;
  const approvedUnpaidExpenses = (state.expenses || []).filter(
    (e) => e.status === 'aprovado'
  ).length;
  const pendingActivityApprovals = (state.activities || []).filter(
    (a) => Boolean(a.requiresDirectorApproval) && a.isApprovedByDirector !== true
  ).length;
  const pendingSuggestions = (state.suggestions || []).filter(
    (s) => s.status === 'pendente'
  ).length;
  const pendingChaplaincy = (state.chaplaincyRequests || []).filter(
    (c) => c.status === 'pendente'
  ).length;
  const pendingViceOps = (state.viceSecretaryAuthorizations || []).filter(
    (a) => a.status === 'pendente'
  ).length;
  const pendingViceMinuteReqs = (state.activities || []).filter(
    (act) =>
      normalizeActivityType(act.type) === 'reuniao_comissao' &&
      Boolean(act.viceMinutePermissionRequestedAt) &&
      !act.viceMinutePermissionGranted
  ).length;
  const readyInvestitures = (state.trainingProgress || []).filter(
    (tp) =>
      !tp.finalAuthorizedApproval &&
      tp.totalRequirements > 0 &&
      tp.completedRequirements.length >= tp.totalRequirements
  ).length;

  // 1. Diretor e Administrador Técnico
  if (role === 'diretor' || role === 'admin_tecnico') {
    if (pendingDeletions > 0 && canMembersView) {
      items.push({
        id: 'pending-deletions',
        title: 'Eliminações / Arquivamentos por Autorizar',
        description: `${pendingDeletions} pedido(s) da Secretaria aguardam decisão formal da Direção.`,
        count: pendingDeletions,
        targetModule: 'members',
        targetTab: 'authorizations',
        actionLabel: 'Analisar Pedidos',
        severity: 'urgente',
      });
    }

    if (pendingAccounts > 0 && hasApproveMemberAccountPermission(role, permissionsMatrix)) {
      items.push({
        id: 'pending-member-accounts',
        title: 'Contas de Membro por Confirmar',
        description: `${pendingAccounts} conta(s) criada(s) no auto-registo aguardam confirmação.`,
        count: pendingAccounts,
        targetModule: role === 'admin_tecnico' ? 'audit' : 'members',
        targetTab: role === 'admin_tecnico' ? 'accounts' : 'enrollments',
        actionLabel: 'Confirmar Contas',
        severity: 'urgente',
      });
    }

    if (pendingExpenses > 0 && canApproveOrExecuteExpense(role, 'approve', permissionsMatrix)) {
      items.push({
        id: 'pending-expenses-approve',
        title: 'Despesas Aguardando Aprovação',
        description: `${pendingExpenses} pedido(s) de despesa precisam de autorização da Direção.`,
        count: pendingExpenses,
        targetModule: 'treasury',
        targetTab: 'expenses',
        actionLabel: 'Aprovar Despesas',
        severity: 'atencao',
      });
    }

    if (pendingActivityApprovals > 0) {
      items.push({
        id: 'pending-activities-portal',
        title: 'Atividades por Autorizar pela Direção',
        description: `${pendingActivityApprovals} atividade(s) aguardam aprovação formal.`,
        count: pendingActivityApprovals,
        targetModule: 'activities',
        targetTab: 'atividades',
        actionLabel: 'Rever Atividades',
        severity: 'atencao',
      });
    }

    if (pendingDirectorEnrollments > 0 && canMembersView) {
      items.push({
        id: 'pending-director-rejected-fee-enrollments',
        title: 'Inscrições com Comprovativo Recusado (Decisão Diretor)',
        description: `${pendingDirectorEnrollments} inscrição(ões) aprovada(s) pela Secretaria tiveram comprovativo recusado pela Tesouraria e aguardam decisão definitiva do Diretor.`,
        count: pendingDirectorEnrollments,
        targetModule: 'members',
        targetTab: 'enrollments',
        actionLabel: 'Decidir Agora',
        severity: 'urgente',
      });
    }

    if (pendingDirectorReconfFee > 0 && canMembersView) {
      items.push({
        id: 'pending-director-rejected-reconf-fee',
        title: 'Taxas de Reconfirmação Recusadas (Decisão Diretor)',
        description: `${pendingDirectorReconfFee} membro(s) tiveram o pagamento da taxa na reconfirmação recusado pela Tesouraria. Solicite reenvio/numerário ou atenue para liberar acesso.`,
        count: pendingDirectorReconfFee,
        targetModule: 'members',
        targetTab: 'enrollments',
        actionLabel: 'Decidir Reconfirmações',
        severity: 'urgente',
      });
    }

    if (conditionedReconfCount > 0 && canMembersView) {
      items.push({
        id: 'pending-director-conditioned-reconf',
        title: 'Reconfirmações Condicionadas à Tesouraria',
        description: `${conditionedReconfCount} membro(s) aguardam regularização de quotas ou acordo na Tesouraria para concluir a reconfirmação.`,
        count: conditionedReconfCount,
        targetModule: 'members',
        targetTab: 'enrollments',
        actionLabel: 'Acompanhar',
        severity: 'atencao',
      });
    }

    if (pendingSecretariatLeaves > 0) {
      items.push({
        id: 'pending-director-secretariat-leaves',
        title: 'Pedidos de Licença (Portal) por Validar',
        description: `${pendingSecretariatLeaves} pedido(s) submetido(s) por membros no Portal aguardam validação da Secretaria.`,
        count: pendingSecretariatLeaves,
        targetModule: 'members',
        targetTab: 'list',
        actionLabel: 'Validar Pedidos',
        severity: 'atencao',
      });
    }

    if (pendingTemporaryLeaves > 0) {
      items.push({
        id: 'pending-director-temporary-leaves',
        title: 'Licenças Temporárias a Aprovar',
        description: `${pendingTemporaryLeaves} pedido(s) de licença registado(s) pela Secretaria aguardam aprovação para pausa automática de quotas.`,
        count: pendingTemporaryLeaves,
        targetModule: 'treasury',
        targetTab: 'quotas',
        actionLabel: 'Analisar Licenças',
        severity: 'atencao',
      });
    }

    if (expiringTemporaryLeaves.length > 0) {
      items.push({
        id: 'expiring-director-temporary-leaves',
        title: 'Licenças Temporárias a Terminar (Próximos 7 dias)',
        description: `${expiringTemporaryLeaves.length} licença(s) aprovada(s) termina(m) até ${formatDateAO(
          expiringTemporaryLeaves[expiringTemporaryLeaves.length - 1].endDate
        )}. A cobrança de quotas será retomada após o regresso.`,
        count: expiringTemporaryLeaves.length,
        targetModule: 'members',
        targetTab: 'list',
        actionLabel: 'Ver Membros',
        severity: 'normal',
      });
    }

    if (pendingEnrollments + pendingReconfs > 0 && canMembersView) {
      items.push({
        id: 'pending-enrollments-director',
        title: 'Inscrições e Reconfirmações em Espera',
        description: `${pendingEnrollments} inscrição(ões) e ${pendingReconfs} reconfirmação(ões) com alterações.`,
        count: pendingEnrollments + pendingReconfs,
        targetModule: 'members',
        targetTab: 'enrollments',
        actionLabel: 'Abrir Fila',
        severity: 'atencao',
      });
    }

    if (pendingSuggestions > 0) {
      items.push({
        id: 'pending-suggestions',
        title: 'Sugestões de Membros por Responder',
        description: `${pendingSuggestions} sugestão(ões) aguarda(m) resposta ou leitura oficial.`,
        count: pendingSuggestions,
        targetModule: 'suggestions',
        actionLabel: 'Ler Sugestões',
        severity: 'normal',
      });
    }

    if (role === 'diretor' && pendingChaplaincy > 0) {
      items.push({
        id: 'pending-chaplaincy-director',
        title: 'Pedidos de Capelania Pendentes',
        description: `${pendingChaplaincy} pedido(s) de oração ou aconselhamento sem resposta.`,
        count: pendingChaplaincy,
        targetModule: 'chaplaincy',
        targetTab: 'gestao',
        actionLabel: 'Acompanhar',
        severity: 'atencao',
      });
    }

    if (role === 'admin_tecnico') {
      const resetRequests = (state.users || []).filter((u) => Boolean(u.passwordResetRequested)).length;
      if (resetRequests > 0) {
        items.push({
          id: 'pending-password-resets',
          title: 'Pedidos de Redefinição de Senha',
          description: `${resetRequests} utilizador(es) solicitaram nova palavra-passe temporária.`,
          count: resetRequests,
          targetModule: 'audit',
          targetTab: 'accounts',
          actionLabel: 'Gerir Contas',
          severity: 'urgente',
        });
      }
    }

    if (readyInvestitures > 0 && checkPermission(role, 'training', 'APPROVE', permissionsMatrix)) {
      items.push({
        id: 'pending-investitures',
        title: 'Investiduras Prontas para Homologação',
        description: `${readyInvestitures} membro(s) completaram 100% dos requisitos e aguardam aprovação final.`,
        count: readyInvestitures,
        targetModule: 'training',
        targetTab: 'classes',
        actionLabel: 'Homologar',
        severity: 'normal',
      });
    }

    return items;
  }

  // 2. Secretário
  if (role === 'secretario') {
    if (pendingViceOps + pendingViceMinuteReqs > 0) {
      items.push({
        id: 'pending-vice-secretary-auth',
        title: 'Operações e Atas do Vice-Secretário',
        description: `${pendingViceOps} operação(ões) e ${pendingViceMinuteReqs} pedido(s) de ata aguardam autorização do Secretário.`,
        count: pendingViceOps + pendingViceMinuteReqs,
        targetModule: 'members',
        targetTab: 'authorizations',
        actionLabel: 'Autorizar Agora',
        severity: 'urgente',
      });
    }

    if (pendingEnrollments + pendingReconfs > 0) {
      items.push({
        id: 'pending-enrollments-secretary',
        title: 'Solicitações de Inscrição & Reconfirmação',
        description: `${pendingEnrollments} inscrição(ões) e ${pendingReconfs} reconfirmação(ões) para análise.`,
        count: pendingEnrollments + pendingReconfs,
        targetModule: 'members',
        targetTab: 'enrollments',
        actionLabel: 'Analisar Fila',
        severity: 'atencao',
      });
    }

    if (pendingUpdates > 0) {
      items.push({
        id: 'pending-updates-secretary',
        title: 'Pedidos de Atualização de Dados',
        description: `${pendingUpdates} pedido(s) de alteração cadastral enviado(s) pelo Portal do Membro.`,
        count: pendingUpdates,
        targetModule: 'members',
        targetTab: 'updates',
        actionLabel: 'Rever Pedidos',
        severity: 'atencao',
      });
    }

    if (pendingAccounts > 0 && hasApproveMemberAccountPermission(role, permissionsMatrix)) {
      items.push({
        id: 'pending-accounts-secretary',
        title: 'Contas de Membro por Confirmar',
        description: `${pendingAccounts} conta(s) aguardam confirmação institucional.`,
        count: pendingAccounts,
        targetModule: 'members',
        targetTab: 'enrollments',
        actionLabel: 'Confirmar Contas',
        severity: 'urgente',
      });
    }

    if (pendingSecretariatLeaves > 0) {
      items.push({
        id: 'pending-secretary-temporary-leaves',
        title: 'Pedidos de Licença pelo Portal',
        description: `${pendingSecretariatLeaves} membro(s) solicitaram licença temporária no Portal e aguardam encaminhamento à Tesouraria.`,
        count: pendingSecretariatLeaves,
        targetModule: 'members',
        targetTab: 'list',
        actionLabel: 'Validar Pedidos',
        severity: 'urgente',
      });
    }

    if (expiringTemporaryLeaves.length > 0) {
      items.push({
        id: 'expiring-secretary-temporary-leaves',
        title: 'Licenças Temporárias a Terminar (7 dias)',
        description: `${expiringTemporaryLeaves.length} membro(s) com regresso previsto até ${formatDateAO(
          expiringTemporaryLeaves[expiringTemporaryLeaves.length - 1].endDate
        )}. Confirme o retorno ou prolongamento.`,
        count: expiringTemporaryLeaves.length,
        targetModule: 'members',
        targetTab: 'list',
        actionLabel: 'Gerir Licenças',
        severity: 'atencao',
      });
    }

    return items;
  }

  // 3. Vice-Secretário (nunca vê Solicitação de Inscrição nem Autorizações da Direção)
  if (role === 'vice_secretario') {
    if (pendingUpdates > 0) {
      items.push({
        id: 'pending-updates-vice',
        title: 'Pedidos de Atualização de Dados',
        description: `${pendingUpdates} pedido(s) submetido(s) pelos membros aguardam análise.`,
        count: pendingUpdates,
        targetModule: 'members',
        targetTab: 'updates',
        actionLabel: 'Analisar Pedidos',
        severity: 'atencao',
      });
    }

    if (pendingViceOps > 0) {
      items.push({
        id: 'waiting-secretary-vice',
        title: 'Operações a Aguardar Secretário',
        description: `${pendingViceOps} operação(ões) registada(s) por si aguardam aprovação final do Secretário.`,
        count: pendingViceOps,
        targetModule: 'members',
        targetTab: 'secretary_vice',
        actionLabel: 'Acompanhar Estado',
        severity: 'normal',
      });
    }

    if (pendingSecretariatLeaves > 0) {
      items.push({
        id: 'pending-vice-temporary-leaves',
        title: 'Pedidos de Licença pelo Portal',
        description: `${pendingSecretariatLeaves} pedido(s) de licença submetido(s) por membros aguardam análise da Secretaria.`,
        count: pendingSecretariatLeaves,
        targetModule: 'members',
        targetTab: 'list',
        actionLabel: 'Analisar Pedidos',
        severity: 'atencao',
      });
    }

    if (expiringTemporaryLeaves.length > 0) {
      items.push({
        id: 'expiring-vice-temporary-leaves',
        title: 'Licenças Temporárias a Terminar (7 dias)',
        description: `${expiringTemporaryLeaves.length} membro(s) com regresso previsto nos próximos 7 dias.`,
        count: expiringTemporaryLeaves.length,
        targetModule: 'members',
        targetTab: 'list',
        actionLabel: 'Ver Licenças',
        severity: 'normal',
      });
    }

    return items;
  }

  // 4. Tesoureiro
  if (role === 'tesoureiro') {
    if (pendingProofs > 0) {
      items.push({
        id: 'pending-proofs-treasurer',
        title: 'Comprovativos Reportados por Analisar',
        description: `${pendingProofs} comprovativo(s) enviado(s) pelo Portal do Membro aguardam conferência e recibo.`,
        count: pendingProofs,
        targetModule: 'treasury',
        targetTab: 'proofs',
        actionLabel: 'Conferir Comprovativos',
        severity: 'urgente',
      });
    }

    if (approvedUnpaidExpenses > 0 && canApproveOrExecuteExpense(role, 'pay', permissionsMatrix)) {
      items.push({
        id: 'pending-expenses-pay',
        title: 'Despesas Aprovadas para Pagamento',
        description: `${approvedUnpaidExpenses} despesa(s) aprovada(s) pela Direção pronta(s) para liquidação.`,
        count: approvedUnpaidExpenses,
        targetModule: 'treasury',
        targetTab: 'expenses',
        actionLabel: 'Registar Pagamento',
        severity: 'atencao',
      });
    }

    if (pendingExpenses > 0 && canApproveOrExecuteExpense(role, 'approve', permissionsMatrix)) {
      items.push({
        id: 'pending-expenses-approve-treasurer',
        title: 'Despesas Solicitadas por Aprovar',
        description: `${pendingExpenses} pedido(s) de despesa aguardam apreciação.`,
        count: pendingExpenses,
        targetModule: 'treasury',
        targetTab: 'expenses',
        actionLabel: 'Analisar Despesas',
        severity: 'atencao',
      });
    }

    const proposedAgreementsCount = (state.quotaAgreements || []).filter(
      (ag) => ag && ag.status === 'proposto'
    ).length;
    if (proposedAgreementsCount > 0) {
      items.push({
        id: 'pending-quota-agreement-proposals',
        title: 'Propostas de Acordo Parcelado por Analisar',
        description: `${proposedAgreementsCount} membro(s) solicitou(aram) parcelamento de quotas em atraso.`,
        count: proposedAgreementsCount,
        targetModule: 'treasury',
        targetTab: 'quotas',
        actionLabel: 'Analisar Acordos',
        severity: 'atencao',
      });
    }

    if (conditionedReconfCount > 0) {
      items.push({
        id: 'pending-treasury-conditioned-reconf',
        title: 'Reconfirmações Aguardando Liberação Financeira',
        description: `${conditionedReconfCount} membro(s) dependem da conferência de quotas, acordo ou bolsa na Tesouraria para liberar a reconfirmação.`,
        count: conditionedReconfCount,
        targetModule: 'treasury',
        targetTab: 'quotas',
        actionLabel: 'Ver Condicionantes',
        severity: 'urgente',
      });
    }

    if (pendingTemporaryLeaves > 0) {
      items.push({
        id: 'pending-treasury-temporary-leaves',
        title: 'Licenças Aguardando Pausa de Quotas',
        description: `${pendingTemporaryLeaves} membro(s) têm pedido de licença temporária da Secretaria aguardando confirmação para pausar quotas.`,
        count: pendingTemporaryLeaves,
        targetModule: 'treasury',
        targetTab: 'quotas',
        actionLabel: 'Analisar Licenças',
        severity: 'urgente',
      });
    }

    if (expiringTemporaryLeaves.length > 0) {
      items.push({
        id: 'expiring-treasury-temporary-leaves',
        title: 'Pausas de Quotas a Terminar (7 dias)',
        description: `${expiringTemporaryLeaves.length} membro(s) em licença regressam até ${formatDateAO(
          expiringTemporaryLeaves[expiringTemporaryLeaves.length - 1].endDate
        )}, retomando a cobrança regular de quotas.`,
        count: expiringTemporaryLeaves.length,
        targetModule: 'treasury',
        targetTab: 'quotas',
        actionLabel: 'Rever Quotas',
        severity: 'normal',
      });
    }

    const quotaTotals = computeActiveQuotaTotals(state);
    if (quotaTotals.inDebtCount > 0) {
      items.push({
        id: 'pending-quotas-debt',
        title: 'Membros com Quotas em Dívida',
        description: `${quotaTotals.inDebtCount} membro(s) com saldo pendente (${formatKz(quotaTotals.totalBalanceDueInCents)}).`,
        count: quotaTotals.inDebtCount,
        targetModule: 'treasury',
        targetTab: 'quotas',
        actionLabel: 'Regularizar Quotas',
        severity: 'normal',
      });
    }

    return items;
  }

  // 5. Vice-Tesoureiro (respeitando delegações do Tesoureiro)
  if (role === 'vice_tesoureiro') {
    const canAnalyzeProofs = canAnalyzeReportedReceipts(
      role,
      state.settings.viceTreasurerConfig,
      permissionsMatrix
    );
    const canRegQuotas = canRegularizeQuotas(
      role,
      state.settings.viceTreasurerConfig,
      permissionsMatrix
    );

    if (pendingProofs > 0 && canAnalyzeProofs) {
      items.push({
        id: 'pending-proofs-vice',
        title: 'Comprovativos Reportados para Análise',
        description: `${pendingProofs} comprovativo(s) aguarda(m) validação (delegação ativa pelo Tesoureiro).`,
        count: pendingProofs,
        targetModule: 'treasury',
        targetTab: 'proofs',
        actionLabel: 'Analisar Agora',
        severity: 'atencao',
      });
    }

    if (canRegQuotas) {
      const proposedAgreementsCount = (state.quotaAgreements || []).filter(
        (ag) => ag && ag.status === 'proposto'
      ).length;
      if (proposedAgreementsCount > 0) {
        items.push({
          id: 'pending-quota-agreement-proposals-vice',
          title: 'Propostas de Acordo Parcelado',
          description: `${proposedAgreementsCount} proposta(s) de parcelamento aguardam análise da Tesouraria.`,
          count: proposedAgreementsCount,
          targetModule: 'treasury',
          targetTab: 'quotas',
          actionLabel: 'Ver Acordos',
          severity: 'atencao',
        });
      }

      const quotaTotals = computeActiveQuotaTotals(state);
      if (quotaTotals.inDebtCount > 0) {
        items.push({
          id: 'pending-quotas-vice',
          title: 'Quotas Pendentes para Regularização',
          description: `${quotaTotals.inDebtCount} membro(s) com saldo em aberto (delegação ativa).`,
          count: quotaTotals.inDebtCount,
          targetModule: 'treasury',
          targetTab: 'quotas',
          actionLabel: 'Ver Quotas',
          severity: 'normal',
        });
      }
    }

    return items;
  }

  // 6. Diretor-associado
  if (role === 'diretor_associado') {
    if (readyInvestitures > 0 && checkPermission(role, 'training', 'APPROVE', permissionsMatrix)) {
      items.push({
        id: 'pending-investitures-assoc',
        title: 'Investiduras Prontas para Homologação',
        description: `${readyInvestitures} membro(s) concluíram 100% do currículo e aguardam aprovação.`,
        count: readyInvestitures,
        targetModule: 'associate_director',
        targetTab: 'formacao',
        actionLabel: 'Homologar Formação',
        severity: 'atencao',
      });
    }

    const unassignedCount = (state.members || []).filter(
      (m) => m.status === 'ativo' && !m.unitOrTeam?.trim() && !isDirectionMember(m, state.users || [])
    ).length;
    if (unassignedCount > 0) {
      items.push({
        id: 'pending-unassigned-assoc',
        title: 'Membros Ativos Sem Equipa',
        description: `${unassignedCount} membro(s) ativo(s) ainda não foram integrados numa equipa.`,
        count: unassignedCount,
        targetModule: 'associate_director',
        targetTab: 'equipas',
        actionLabel: 'Alocar às Equipas',
        severity: 'atencao',
      });
    }

    const openActivityTasks = (state.activities || []).reduce(
      (sum, act) => sum + (act.tasks || []).filter((t) => t.status !== 'concluido').length,
      0
    );
    if (openActivityTasks > 0) {
      items.push({
        id: 'pending-activity-tasks-assoc',
        title: 'Tarefas de Atividades em Aberto',
        description: `${openActivityTasks} tarefa(s) operacional(ais) em curso nas atividades do clube.`,
        count: openActivityTasks,
        targetModule: 'activities',
        targetTab: 'atividades',
        actionLabel: 'Monitorizar',
        severity: 'normal',
      });
    }

    return items;
  }

  // 7. Instrutor
  if (role === 'instrutor') {
    if (readyInvestitures > 0 && checkPermission(role, 'training', 'APPROVE', permissionsMatrix)) {
      items.push({
        id: 'pending-investitures-instrutor',
        title: 'Investiduras Prontas para Validação',
        description: `${readyInvestitures} membro(s) completaram todos os requisitos e aguardam homologação.`,
        count: readyInvestitures,
        targetModule: 'training',
        targetTab: 'classes',
        actionLabel: 'Validar Investiduras',
        severity: 'atencao',
      });
    }
    const ongoingTraining = (state.trainingProgress || []).filter(
      (tp) => !tp.finalAuthorizedApproval
    ).length;
    if (ongoingTraining > 0) {
      items.push({
        id: 'ongoing-training-instrutor',
        title: 'Registos de Formação em Curso',
        description: `${ongoingTraining} módulo(s) ou medalha(s) em acompanhamento curricular.`,
        count: ongoingTraining,
        targetModule: 'training',
        targetTab: 'classes',
        actionLabel: 'Aceder à Formação',
        severity: 'normal',
      });
    }
    return items;
  }

  // 8. Capelão
  if (role === 'capelao') {
    if (pendingChaplaincy > 0) {
      items.push({
        id: 'pending-chaplaincy',
        title: 'Pedidos de Oração e Aconselhamento',
        description: `${pendingChaplaincy} pedido(s) espiritual(ais) aguarda(m) atendimento da Capelania.`,
        count: pendingChaplaincy,
        targetModule: 'chaplaincy',
        targetTab: 'gestao',
        actionLabel: 'Responder Pedidos',
        severity: 'urgente',
      });
    }
    return items;
  }

  // 9. Membro (inclui líderes de equipa designados via unit.leaderUserId)
  if (role === 'membro') {
    const linkedMember = getStrictLinkedMember(currentUser, state.members || []);

    const ledUnitIds = new Set(
      (state.settings.units || [])
        .filter((u) => u.active !== false && u.leaderUserId === currentUser.id)
        .map((u) => u.id)
    );
    if (ledUnitIds.size > 0) {
      const pendingTeamTasks = (state.teamTasks || []).filter(
        (t) => ledUnitIds.has(t.unitId) && t.status !== 'concluido'
      ).length;
      if (pendingTeamTasks > 0) {
        items.push({
          id: 'pending-team-tasks',
          title: 'Tarefas Pendentes da Equipa',
          description: `${pendingTeamTasks} tarefa(s) da equipa que lidera por concluir.`,
          count: pendingTeamTasks,
          targetModule: 'my_team',
          targetTab: 'tasks',
          actionLabel: 'Gerir Tarefas',
          severity: 'atencao',
        });
      }
    }

    if (linkedMember) {
      if (linkedMember.documentationStatus === 'falta_documento') {
        items.push({
          id: 'member-missing-docs',
          title: 'Documentação em Falta na Secretaria',
          description: linkedMember.missingDocumentsNote?.trim()
            ? `Solicitado pela Secretaria: ${linkedMember.missingDocumentsNote}`
            : 'A Secretaria assinalou documentos em falta na sua ficha oficial.',
          count: 1,
          targetModule: 'member_portal',
          targetTab: 'geral',
          actionLabel: 'Enviar Documento',
          severity: 'urgente',
        });
      }

      const biVal = evaluateIdentityCardValidity(linkedMember.identityCardExpiryDate);
      if (biVal.isExpired || biVal.isExpiringSoon) {
        items.push({
          id: 'member-bi-validity',
          title: biVal.isExpired
            ? 'Bilhete de Identidade Expirado'
            : 'Bilhete de Identidade a Expirar em Breve',
          description: biVal.isExpired
            ? 'A validade do seu B.I. expirou. Envie a nova data e cópia para a Secretaria.'
            : `O seu B.I. ${biVal.label.toLowerCase()}. Atualize antecipadamente com a Secretaria.`,
          count: 1,
          targetModule: 'member_portal',
          targetTab: 'geral',
          actionLabel: 'Atualizar B.I.',
          severity: biVal.isExpired ? 'urgente' : 'atencao',
        });
      }

      const unresolvedRejectedPortalReqs = getUnresolvedRejectedPortalRequests(
        state.requests || [],
        linkedMember.id
      );
      if (unresolvedRejectedPortalReqs.length > 0) {
        items.push({
          id: 'member-rejected-portal-requests',
          title: 'Pedido à Secretaria Rejeitado',
          description: `${unresolvedRejectedPortalReqs.length} pedido(s) cadastral(is) ou documental(is) precisa(m) de correção e reenvio.`,
          count: unresolvedRejectedPortalReqs.length,
          targetModule: 'member_portal',
          targetTab: 'geral',
          actionLabel: 'Corrigir e Reenviar',
          severity: 'atencao',
        });
      }

      const unresolvedRejected = getUnresolvedRejectedProofs(
        state.paymentProofs || [],
        linkedMember.id
      );
      if (unresolvedRejected.length > 0) {
        items.push({
          id: 'member-rejected-proofs',
          title: 'Comprovativo Rejeitado pela Tesouraria',
          description: `${unresolvedRejected.length} comprovativo(s) necessita(m) de reenvio corrigido no Portal.`,
          count: unresolvedRejected.length,
          targetModule: 'member_portal',
          targetTab: 'geral',
          actionLabel: 'Reenviar Agora',
          severity: 'urgente',
        });
      }

      const activeMemberAgreement = (state.quotaAgreements || []).find(
        (ag) => ag && ag.memberId === linkedMember.id && ag.status === 'ativo'
      );
      if (activeMemberAgreement) {
        const agSummary = summarizeQuotaAgreement(activeMemberAgreement, getTodayISODate());
        if (agSummary.overdueCount > 0) {
          items.push({
            id: 'member-agreement-overdue',
            title: 'Parcelas do Acordo em Atraso',
            description: `${agSummary.overdueCount} parcela(s) vencida(s) no acordo ${activeMemberAgreement.id} (${formatKz(agSummary.overdueAmountInCents)}).`,
            count: agSummary.overdueCount,
            targetModule: 'member_portal',
            targetTab: 'geral',
            actionLabel: 'Pagar Parcela',
            severity: 'urgente',
          });
        }
      }

      if (linkedMember.reconfirmationTreasuryConditionStatus === 'aguardando_tesouraria') {
        items.push({
          id: 'member-reconf-treasury-condition',
          title: 'Reconfirmação Aguardando Liberação Financeira',
          description:
            linkedMember.reconfirmationTreasuryConditionReason ||
            'A ativação final da sua reconfirmação aguarda a confirmação das quotas ou aprovação do acordo na Tesouraria.',
          count: 1,
          targetModule: 'member_portal',
          targetTab: 'geral',
          actionLabel: 'Consultar Estado',
          severity: 'atencao',
        });
      }

      const memberToday = getTodayISODate();
      const memberActiveLeave = getActiveLeaveForMember(
        state.temporaryLeaves,
        linkedMember,
        memberToday
      );
      const memberPendingLeaves = getPendingLeavesForMember(state.temporaryLeaves, linkedMember);
      if (memberActiveLeave) {
        const isEndingSoon = expiringTemporaryLeaves.some((l) => l.id === memberActiveLeave.id);
        items.push({
          id: isEndingSoon ? 'member-expiring-temporary-leave' : 'member-active-temporary-leave',
          title: isEndingSoon
            ? 'Licença Temporária a Terminar em Breve'
            : 'Licença Temporária Ativa',
          description: isEndingSoon
            ? `A sua licença ${memberActiveLeave.id} termina em ${formatDateAO(
                memberActiveLeave.endDate
              )}${
                memberActiveLeave.linkedExemptionId
                  ? '. Após essa data, a cobrança regular de quotas será retomada.'
                  : '.'
              }`
            : `Licença ${memberActiveLeave.id} em vigor de ${formatDateAO(
                memberActiveLeave.startDate
              )} até ${formatDateAO(memberActiveLeave.endDate)}${
                memberActiveLeave.linkedExemptionId ? ' com quotas pausadas automaticamente.' : '.'
              }`,
          count: 1,
          targetModule: 'member_portal',
          targetTab: 'geral',
          actionLabel: 'Ver Estado',
          severity: isEndingSoon ? 'atencao' : 'normal',
        });
      } else if (memberPendingLeaves.length > 0) {
        const firstPending = memberPendingLeaves[0];
        items.push({
          id: 'member-pending-temporary-leave',
          title: 'Pedido de Licença em Análise',
          description:
            firstPending.status === 'pendente_secretaria'
              ? `O pedido ${firstPending.id} foi enviado e aguarda análise inicial da Secretaria.`
              : `O pedido ${firstPending.id} aguarda confirmação da Tesouraria para pausa de quotas.`,
          count: memberPendingLeaves.length,
          targetModule: 'member_portal',
          targetTab: 'geral',
          actionLabel: 'Acompanhar',
          severity: 'normal',
        });
      }

      const quotaConfig = resolveQuotaConfig(state.settings, state.fees || []);
      const summary = calculateMemberQuotaSummary(
        linkedMember,
        quotaConfig,
        state.fees || [],
        state.receipts || [],
        memberToday,
        state.quotaWaivers || [],
        state.quotaExemptions || []
      );
      if (summary.balanceDueInCents > 0) {
        items.push({
          id: 'member-quota-balance',
          title: 'Saldo de Quotas em Aberto',
          description: `Valor pendente de ${formatKz(summary.balanceDueInCents)} (${summary.remainingPeriods} período(s)).`,
          count: summary.remainingPeriods || 1,
          targetModule: 'member_portal',
          targetTab: 'geral',
          actionLabel: 'Reportar Pagamento',
          severity: 'atencao',
        });
      }

      const unreadMsgs = (state.messages || []).filter(
        (m) => isMemberMessageRecipient(m, linkedMember) && !hasMemberConfirmedRead(m, linkedMember.id)
      ).length;
      if (unreadMsgs > 0) {
        items.push({
          id: 'member-unread-msgs',
          title: 'Mensagens Por Ler',
          description: `${unreadMsgs} mensagem(ns) oficial(ais) da Direção ou Equipa por confirmar leitura.`,
          count: unreadMsgs,
          targetModule: 'member_portal',
          targetTab: 'mensagens',
          actionLabel: 'Ler Mensagens',
          severity: 'normal',
        });
      }
    }
  }

  return items;
}
