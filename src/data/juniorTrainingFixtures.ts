import { JuniorTrainingRoleType } from '../types';

export interface JuniorEmittedDocument {
  id: string;
  number: string;
  kindLabel: string;
  title: string;
  subtitle: string;
  issuedAt: string;
  issuedBy: string;
  roleLabel: string;
  highlights: Array<{ label: string; value: string }>;
  bodyLines?: string[];
  table?: {
    headers: string[];
    rows: string[][];
  };
  footerNote?: string;
  signatureLeft: string;
  signatureRight: string;
}

export interface JuniorMissionDef {
  id: string;
  title: string;
  hint: string;
  targetTab: string;
}

export interface JuniorTrainingStats {
  totalMissions: number;
  completedMissions: number;
  percent: number;
  allDone: boolean;
}

export interface JuniorAuditItem {
  id: string;
  timestamp: string;
  action: string;
  detail: string;
  actor: string;
}

export interface JuniorMember {
  id: string;
  manualNumber: string;
  fullName: string;
  birthDate: string;
  category: 'aspirante' | 'embaixador' | 'lider';
  team: string;
  phone: string;
  biNumber: string;
  docStatus: 'regularizado' | 'falta_documento';
  missingNote?: string;
  quotaDebtInCents: number;
  status: 'ativo' | 'licenca';
}

export interface JuniorAccount {
  id: string;
  name: string;
  kind: 'caixa' | 'banco' | 'fundo';
  balanceInCents: number;
}

export interface JuniorReceipt {
  id: string;
  number: string;
  memberName: string;
  memberNumber: string;
  feeLabel: string;
  method: 'Dinheiro' | 'Multicaixa' | 'Transferência';
  accountId: string;
  accountName: string;
  amountInCents: number;
  issuedAt: string;
}

export interface JuniorProof {
  id: string;
  memberName: string;
  memberNumber: string;
  reference: string;
  feeLabel: string;
  amountInCents: number;
  submittedAt: string;
  status: 'pendente' | 'aprovado' | 'rejeitado';
  decisionReason?: string;
}

export interface JuniorExpense {
  id: string;
  number: string;
  title: string;
  category: string;
  requestedBy: string;
  isOwnDirectorRequest?: boolean;
  amountInCents: number;
  accountId: string;
  status: 'pendente' | 'aprovada' | 'rejeitada';
  reason?: string;
  createdAt: string;
}

export interface JuniorTransfer {
  id: string;
  fromName: string;
  toName: string;
  amountInCents: number;
  reason: string;
  createdAt: string;
}

export interface JuniorClosing {
  id: string;
  number: string;
  monthLabel: string;
  expectedInCents: number;
  countedInCents: number;
  differenceInCents: number;
  status: 'fechado' | 'reaberto';
  reopenReason?: string;
  closedAt: string;
}

export interface JuniorEnrollment {
  id: string;
  protocol: string;
  fullName: string;
  birthDate: string;
  biNumber: string;
  phone: string;
  category: 'aspirante' | 'embaixador' | 'lider';
  team: string;
  hasBi: boolean;
  hasPhoto: boolean;
  hasTreasuryDebt?: boolean;
  status: 'pendente' | 'aprovado' | 'pendente_doc' | 'homologado';
  note?: string;
  submittedAt: string;
}

export interface JuniorMeeting {
  id: string;
  title: string;
  date: string;
  location: string;
  attendance: Record<string, 'presente' | 'falta' | 'justificada'>;
  agenda: string;
  decisions: string;
  minuteNumber?: string;
}

export interface JuniorCircular {
  id: string;
  number: string;
  title: string;
  audience: string;
  content: string;
  issuedAt: string;
}

export interface JuniorLeave {
  id: string;
  memberName: string;
  category: string;
  startDate: string;
  endDate: string;
  reason: string;
  createdAt: string;
}

export interface JuniorTeam {
  id: string;
  name: string;
  leader: string;
  membersCount: number;
  attendanceRate: number;
  score: number;
}

export interface JuniorDirective {
  id: string;
  number: string;
  teamName: string;
  title: string;
  priority: 'Alta' | 'Normal';
  dueDate: string;
  instructions: string;
  status: 'pendente' | 'em_curso' | 'concluida';
  createdAt: string;
}

export interface JuniorEvaluation {
  id: string;
  number: string;
  teamName: string;
  discipline: number;
  punctuality: number;
  uniform: number;
  teamwork: number;
  total: number;
  notes: string;
  createdAt: string;
}

export interface JuniorActivityPlan {
  id: string;
  number: string;
  title: string;
  date: string;
  location: string;
  leadTeam: string;
  tasks: Array<{ id: string; label: string; done: boolean }>;
}

export interface JuniorDecisionLetter {
  id: string;
  number: string;
  subject: string;
  recipient: string;
  content: string;
  issuedAt: string;
}

export const TRAINING_CLUB_NAME = "Clube Modelo · Pioneiros D'Alvorada (Formação)";

export const JUNIOR_MISSIONS_BY_ROLE: Record<JuniorTrainingRoleType, JuniorMissionDef[]> = {
  tesoureiro: [
    {
      id: 't_receipt',
      title: 'Emitir 1 recibo de quota',
      hint: 'Abra "Quotas e Recibos", escolha um membro exemplo e emita um recibo numerado.',
      targetTab: 'receipts',
    },
    {
      id: 't_proof',
      title: 'Analisar 1 comprovativo',
      hint: 'Em "Comprovativos", aprove ou rejeite um pagamento enviado com justificação.',
      targetTab: 'proofs',
    },
    {
      id: 't_expense',
      title: 'Registar 1 despesa',
      hint: 'Em "Despesas e Transf.", lance uma despesa com categoria e justificação.',
      targetTab: 'expenses',
    },
    {
      id: 't_transfer',
      title: 'Transferir entre contas',
      hint: 'Em "Despesas e Transf.", mova fundos entre duas contas exemplo.',
      targetTab: 'expenses',
    },
    {
      id: 't_closing',
      title: 'Emitir o fecho mensal',
      hint: 'Em "Fecho Mensal", confira o saldo contado e emita o relatório oficial.',
      targetTab: 'closing',
    },
  ],
  secretario: [
    {
      id: 's_member',
      title: 'Registar 1 novo membro',
      hint: 'Em "Membros e Fichas", cadastre um membro fictício completo.',
      targetTab: 'members',
    },
    {
      id: 's_enrollment',
      title: 'Triar 1 inscrição pendente',
      hint: 'Em "Inscrições", aprove uma ficha completa ou peça documento em falta.',
      targetTab: 'enrollments',
    },
    {
      id: 's_minute',
      title: 'Emitir 1 ata de reunião',
      hint: 'Em "Atas e Chamada", registe presenças, deliberações e emita a ata.',
      targetTab: 'minutes',
    },
    {
      id: 's_declaration',
      title: 'Emitir 1 declaração ou licença',
      hint: 'Em "Declarações", gere uma declaração oficial ou registe licença temporária.',
      targetTab: 'declarations',
    },
    {
      id: 's_circular',
      title: 'Publicar 1 circular',
      hint: 'Em "Circulares", redija e emita um aviso oficial do clube exemplo.',
      targetTab: 'circulars',
    },
  ],
  diretor_associado: [
    {
      id: 'da_directive',
      title: 'Emitir 1 diretiva a equipa',
      hint: 'Em "Diretivas", envie uma orientação operacional para uma das equipas.',
      targetTab: 'directives',
    },
    {
      id: 'da_progress',
      title: 'Atualizar estado de 1 diretiva',
      hint: 'Em "Diretivas", avance o andamento para "Em curso" ou "Concluída".',
      targetTab: 'directives',
    },
    {
      id: 'da_evaluation',
      title: 'Avaliar 1 equipa',
      hint: 'Em "Avaliações", pontue os 4 critérios e emita a ficha de avaliação.',
      targetTab: 'evaluations',
    },
    {
      id: 'da_activity',
      title: 'Planear 1 atividade ou tarefa',
      hint: 'Em "Atividades", crie um plano ou adicione uma tarefa operacional.',
      targetTab: 'activities',
    },
    {
      id: 'da_briefing',
      title: 'Emitir guia de atividade',
      hint: 'Em "Atividades", gere e pré-visualize o guia operacional para impressão.',
      targetTab: 'activities',
    },
  ],
  diretor: [
    {
      id: 'd_expense',
      title: 'Despachar 1 despesa pendente',
      hint: 'Em "Despesas", aprove ou rejeite uma solicitação de verba do clube.',
      targetTab: 'expenses',
    },
    {
      id: 'd_independence',
      title: 'Aplicar regra de independência',
      hint: 'Em "Despesas", tente aprovar a despesa própria da Direção para ver o bloqueio.',
      targetTab: 'expenses',
    },
    {
      id: 'd_homologate',
      title: 'Homologar 1 inscrição condicionada',
      hint: 'Em "Homologação", decida sobre a inscrição com pendência financeira.',
      targetTab: 'approvals',
    },
    {
      id: 'd_reopen',
      title: 'Reabrir 1 mês fiscal',
      hint: 'Em "Homologação", reabra o fecho fiscal com justificação obrigatória.',
      targetTab: 'approvals',
    },
    {
      id: 'd_letter',
      title: 'Emitir 1 ofício ou relatório',
      hint: 'Em "Ofícios e Relatório", redija uma decisão executiva ou emita o resumo.',
      targetTab: 'letters',
    },
  ],
};

export function computeJuniorTrainingStats(
  roleType: JuniorTrainingRoleType,
  completedIds: string[]
): JuniorTrainingStats {
  const defs = JUNIOR_MISSIONS_BY_ROLE[roleType];
  const uniqueCompleted = new Set(completedIds);
  const completedMissions = defs.filter((m) => uniqueCompleted.has(m.id)).length;
  const totalMissions = defs.length;
  const percent = totalMissions > 0 ? Math.round((completedMissions / totalMissions) * 100) : 0;
  return {
    totalMissions,
    completedMissions,
    percent,
    allDone: totalMissions > 0 && completedMissions === totalMissions,
  };
}

export function formatShortTrainingDate(isoOrDate?: string): string {
  if (!isoOrDate) return '—';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleDateString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatTrainingDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function createInitialTrainingMembers(): JuniorMember[] {
  return [
    {
      id: 'FM-01',
      manualNumber: 'EMB-EX-001',
      fullName: 'Mateus Cassule',
      birthDate: '2007-04-12',
      category: 'embaixador',
      team: 'Águias de Benguela',
      phone: '+244 923 000 101',
      biNumber: '004921847LA041',
      docStatus: 'regularizado',
      quotaDebtInCents: 150000,
      status: 'ativo',
    },
    {
      id: 'FM-02',
      manualNumber: 'EMB-EX-002',
      fullName: 'Ana Tchissola',
      birthDate: '2006-09-23',
      category: 'lider',
      team: 'Leões do Kuito',
      phone: '+244 924 000 202',
      biNumber: '005118392HA038',
      docStatus: 'regularizado',
      quotaDebtInCents: 0,
      status: 'ativo',
    },
    {
      id: 'FM-03',
      manualNumber: 'EMB-EX-003',
      fullName: 'David Ndala',
      birthDate: '2009-01-19',
      category: 'aspirante',
      team: 'Pioneiros do Huambo',
      phone: '+244 931 000 303',
      biNumber: '006304115BE052',
      docStatus: 'falta_documento',
      missingNote: 'Falta cópia do B.I. atualizado',
      quotaDebtInCents: 100000,
      status: 'ativo',
    },
    {
      id: 'FM-04',
      manualNumber: 'EMB-EX-004',
      fullName: 'Rebeca Mpanzu',
      birthDate: '2008-06-05',
      category: 'embaixador',
      team: 'Águias de Benguela',
      phone: '+244 912 000 404',
      biNumber: '007290441LA044',
      docStatus: 'regularizado',
      quotaDebtInCents: 50000,
      status: 'ativo',
    },
    {
      id: 'FM-05',
      manualNumber: 'EMB-EX-005',
      fullName: 'Jonas Catumbela',
      birthDate: '2005-11-30',
      category: 'lider',
      team: 'Leões do Kuito',
      phone: '+244 922 000 505',
      biNumber: '003812704LA019',
      docStatus: 'regularizado',
      quotaDebtInCents: 0,
      status: 'ativo',
    },
  ];
}

export function createInitialTrainingAccounts(): JuniorAccount[] {
  return [
    { id: 'ACC-CAIXA', name: 'Caixa Sede (Exemplo)', kind: 'caixa', balanceInCents: 4500000 },
    { id: 'ACC-BAI', name: 'Conta BAI Exemplo', kind: 'banco', balanceInCents: 12500000 },
    { id: 'ACC-ACAMP', name: 'Fundo de Acampamento', kind: 'fundo', balanceInCents: 3000000 },
  ];
}

export function createInitialTrainingProofs(): JuniorProof[] {
  return [
    {
      id: 'PR-01',
      memberName: 'Mateus Cassule',
      memberNumber: 'EMB-EX-001',
      reference: 'MCX-EX-88412',
      feeLabel: 'Quotas de Março (3 domingos)',
      amountInCents: 150000,
      submittedAt: new Date(Date.now() - 4 * 3600_000).toISOString(),
      status: 'pendente',
    },
    {
      id: 'PR-02',
      memberName: 'Rebeca Mpanzu',
      memberNumber: 'EMB-EX-004',
      reference: 'TRF-EX-22019',
      feeLabel: 'Quota Semanal + Inscrição Retiro',
      amountInCents: 250000,
      submittedAt: new Date(Date.now() - 26 * 3600_000).toISOString(),
      status: 'pendente',
    },
  ];
}

export function createInitialTrainingExpenses(): JuniorExpense[] {
  return [
    {
      id: 'EXP-01',
      number: 'DESP-FORM-001',
      title: 'Material de papelaria para secretaria',
      category: 'Administração',
      requestedBy: 'Ana Tchissola (Secretaria)',
      amountInCents: 850000,
      accountId: 'ACC-CAIXA',
      status: 'pendente',
      createdAt: new Date(Date.now() - 12 * 3600_000).toISOString(),
    },
    {
      id: 'EXP-02',
      number: 'DESP-FORM-002',
      title: 'Transporte para encontro distrital (solicitado pelo Diretor)',
      category: 'Atividades',
      requestedBy: 'Diretor Titular (própria solicitação)',
      isOwnDirectorRequest: true,
      amountInCents: 4500000,
      accountId: 'ACC-BAI',
      status: 'pendente',
      createdAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
    },
  ];
}

export function createInitialTrainingEnrollments(): JuniorEnrollment[] {
  return [
    {
      id: 'EN-01',
      protocol: 'INS-FORM-2026-011',
      fullName: 'Esperança Kiala',
      birthDate: '2009-07-14',
      biNumber: '008451209LA033',
      phone: '+244 926 111 777',
      category: 'aspirante',
      team: 'Pioneiros do Huambo',
      hasBi: true,
      hasPhoto: true,
      hasTreasuryDebt: false,
      status: 'pendente',
      submittedAt: new Date(Date.now() - 20 * 3600_000).toISOString(),
    },
    {
      id: 'EN-02',
      protocol: 'INS-FORM-2026-012',
      fullName: 'Paulo Bumba',
      birthDate: '2007-02-28',
      biNumber: '009123456LA045',
      phone: '+244 934 222 888',
      category: 'embaixador',
      team: 'Águias de Benguela',
      hasBi: true,
      hasPhoto: false,
      hasTreasuryDebt: true,
      status: 'pendente',
      note: 'Aguarda validação da foto e acerto de quota pendente anterior.',
      submittedAt: new Date(Date.now() - 8 * 3600_000).toISOString(),
    },
  ];
}

export function createInitialTrainingMeetings(): JuniorMeeting[] {
  return [
    {
      id: 'MT-01',
      title: 'Reunião Regular de Planeamento Semanal',
      date: new Date().toISOString().slice(0, 10),
      location: 'Sala Multiusos da Sede (Exemplo)',
      attendance: {
        'FM-01': 'presente',
        'FM-02': 'presente',
        'FM-03': 'falta',
        'FM-04': 'presente',
        'FM-05': 'justificada',
      },
      agenda: '1. Oração inicial e devocional\n2. Calendário de ordem unida\n3. Preparação do encontro de jovens',
      decisions: 'Aprovada saída de campo para o próximo domingo às 07h30.',
    },
  ];
}

export function createInitialTrainingTeams(): JuniorTeam[] {
  return [
    { id: 'TM-01', name: 'Águias de Benguela', leader: 'Mateus Cassule', membersCount: 12, attendanceRate: 92, score: 86 },
    { id: 'TM-02', name: 'Leões do Kuito', leader: 'Ana Tchissola', membersCount: 11, attendanceRate: 95, score: 91 },
    { id: 'TM-03', name: 'Pioneiros do Huambo', leader: 'David Ndala', membersCount: 10, attendanceRate: 81, score: 78 },
  ];
}

export function createInitialTrainingDirectives(): JuniorDirective[] {
  return [
    {
      id: 'DIR-01',
      number: 'DIR-FORM-2026-001',
      teamName: 'Águias de Benguela',
      title: 'Preparação de uniforme e bandeira para desfile',
      priority: 'Alta',
      dueDate: new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10),
      instructions: 'Confirmar fardamento completo dos 12 integrantes e ensaio às 15h00.',
      status: 'pendente',
      createdAt: new Date(Date.now() - 2 * 86400_000).toISOString(),
    },
  ];
}

export function createInitialTrainingActivities(): JuniorActivityPlan[] {
  return [
    {
      id: 'ACT-01',
      number: 'ATIV-FORM-2026-001',
      title: 'Caminhada de Liderança e Civismo',
      date: new Date(Date.now() + 10 * 86400_000).toISOString().slice(0, 10),
      location: 'Parque Municipal (Exemplo)',
      leadTeam: 'Leões do Kuito',
      tasks: [
        { id: 'TK-1', label: 'Confirmar autorização dos encarregados', done: true },
        { id: 'TK-2', label: 'Organizar estojo de primeiros socorros', done: false },
      ],
    },
  ];
}
