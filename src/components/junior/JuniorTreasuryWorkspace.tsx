import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  FileText,
  Printer,
  Receipt,
  Wallet,
  X,
} from 'lucide-react';
import {
  JuniorAccount,
  JuniorClosing,
  JuniorEmittedDocument,
  JuniorExpense,
  JuniorMember,
  JuniorProof,
  JuniorReceipt,
  JuniorTransfer,
  createInitialTrainingAccounts,
  createInitialTrainingExpenses,
  createInitialTrainingMembers,
  createInitialTrainingProofs,
  formatTrainingDateTime,
} from '../../data/juniorTrainingFixtures';
import { formatKz } from '../../utils/currency';

interface JuniorTreasuryWorkspaceProps {
  traineeName: string;
  activeTab: string;
  onTabChange: (tab: string) => void;
  onCompleteMission: (missionId: string) => void;
  onEmitDocument: (doc: JuniorEmittedDocument) => void;
  onRecordLog: (action: string, detail: string) => void;
  resetToken: number;
}

const TABS = [
  { id: 'overview', label: 'Painel e Contas' },
  { id: 'receipts', label: 'Quotas e Recibos' },
  { id: 'proofs', label: 'Comprovativos' },
  { id: 'expenses', label: 'Despesas e Transf.' },
  { id: 'closing', label: 'Fecho Mensal' },
];

export const JuniorTreasuryWorkspace: React.FC<JuniorTreasuryWorkspaceProps> = ({
  traineeName,
  activeTab,
  onTabChange,
  onCompleteMission,
  onEmitDocument,
  onRecordLog,
  resetToken,
}) => {
  const [accounts, setAccounts] = useState<JuniorAccount[]>(createInitialTrainingAccounts);
  const [members, setMembers] = useState<JuniorMember[]>(createInitialTrainingMembers);
  const [receipts, setReceipts] = useState<JuniorReceipt[]>([
    {
      id: 'R-SEED',
      number: 'REC-FORM-2026-0001',
      memberName: 'Ana Tchissola',
      memberNumber: 'EMB-EX-002',
      feeLabel: 'Quota Mensal de Exemplo',
      method: 'Multicaixa',
      accountId: 'ACC-BAI',
      accountName: 'Conta BAI Exemplo',
      amountInCents: 200000,
      issuedAt: new Date(Date.now() - 86400_000).toISOString(),
    },
  ]);
  const [proofs, setProofs] = useState<JuniorProof[]>(createInitialTrainingProofs);
  const [expenses, setExpenses] = useState<JuniorExpense[]>(createInitialTrainingExpenses);
  const [transfers, setTransfers] = useState<JuniorTransfer[]>([]);
  const [closings, setClosings] = useState<JuniorClosing[]>([]);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Recibo form
  const [recMemberId, setRecMemberId] = useState('FM-01');
  const [recFeeLabel, setRecFeeLabel] = useState('Quota Semanal (Exemplo)');
  const [recAmountKz, setRecAmountKz] = useState('500');
  const [recMethod, setRecMethod] = useState<'Dinheiro' | 'Multicaixa' | 'Transferência'>('Dinheiro');
  const [recAccountId, setRecAccountId] = useState('ACC-CAIXA');

  // Rejeição de comprovativo
  const [rejectingProofId, setRejectingProofId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Despesa form
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState('Material e Papelaria');
  const [expAmountKz, setExpAmountKz] = useState('1500');
  const [expAccountId, setExpAccountId] = useState('ACC-CAIXA');

  // Transferência form
  const [trFromId, setTrFromId] = useState('ACC-CAIXA');
  const [trToId, setTrToId] = useState('ACC-ACAMP');
  const [trAmountKz, setTrAmountKz] = useState('2000');
  const [trReason, setTrReason] = useState('Reforço do fundo de acampamento');

  // Fecho mensal form
  const [closingMonth, setClosingMonth] = useState('Março de 2026');
  const [countedCashKz, setCountedCashKz] = useState('45000');

  useEffect(() => {
    setAccounts(createInitialTrainingAccounts());
    setMembers(createInitialTrainingMembers());
    setReceipts([
      {
        id: 'R-SEED',
        number: 'REC-FORM-2026-0001',
        memberName: 'Ana Tchissola',
        memberNumber: 'EMB-EX-002',
        feeLabel: 'Quota Mensal de Exemplo',
        method: 'Multicaixa',
        accountId: 'ACC-BAI',
        accountName: 'Conta BAI Exemplo',
        amountInCents: 200000,
        issuedAt: new Date(Date.now() - 86400_000).toISOString(),
      },
    ]);
    setProofs(createInitialTrainingProofs());
    setExpenses(createInitialTrainingExpenses());
    setTransfers([]);
    setClosings([]);
    setFeedback(null);
    setRejectingProofId(null);
    setRejectReason('');
  }, [resetToken]);

  const totalBalanceInCents = useMemo(
    () => accounts.reduce((acc, a) => acc + a.balanceInCents, 0),
    [accounts]
  );
  const pendingProofsCount = proofs.filter((p) => p.status === 'pendente').length;
  const totalReceiptsInCents = receipts.reduce((acc, r) => acc + r.amountInCents, 0);
  const caixaAccount = accounts.find((a) => a.id === 'ACC-CAIXA') || accounts[0];

  const notify = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
  };

  const openReceiptDocument = (receipt: JuniorReceipt) => {
    onEmitDocument({
      id: receipt.id,
      number: receipt.number,
      kindLabel: 'Recibo de Quota',
      title: `Recibo de Pagamento · ${receipt.memberName}`,
      subtitle: 'Tesouraria Prática · Emissão de Quotas (Kz)',
      issuedAt: receipt.issuedAt,
      issuedBy: traineeName,
      roleLabel: 'Tesoureiro Júnior (Formação)',
      highlights: [
        { label: 'Membro', value: `${receipt.memberName} (${receipt.memberNumber})` },
        { label: 'Descrição', value: receipt.feeLabel },
        { label: 'Método', value: receipt.method },
        { label: 'Conta de Destino', value: receipt.accountName },
        { label: 'Valor Recebido', value: formatKz(receipt.amountInCents) },
      ],
      bodyLines: [
        'Recebemos do membro acima identificado o montante indicado para regularização de contribuições no ambiente de formação prática.',
      ],
      footerNote: 'Este recibo pertence apenas ao exercício de Tesoureiro Júnior e não movimenta o caixa oficial.',
      signatureLeft: 'O Tesoureiro Júnior',
      signatureRight: 'Visto da Tesouraria',
    });
  };

  const handleEmitReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    const member = members.find((m) => m.id === recMemberId);
    const account = accounts.find((a) => a.id === recAccountId);
    const parsedKz = Number(recAmountKz.replace(',', '.'));
    if (!member || !account || !Number.isFinite(parsedKz) || parsedKz <= 0) {
      notify('err', 'Preencha um valor válido em Kwanzas e selecione membro e conta.');
      return;
    }
    const cents = Math.round(parsedKz * 100);
    const nextNum = `REC-FORM-2026-${String(receipts.length + 1).padStart(4, '0')}`;
    const newRec: JuniorReceipt = {
      id: `R-${Date.now()}`,
      number: nextNum,
      memberName: member.fullName,
      memberNumber: member.manualNumber,
      feeLabel: recFeeLabel.trim() || 'Quota de Treino',
      method: recMethod,
      accountId: account.id,
      accountName: account.name,
      amountInCents: cents,
      issuedAt: new Date().toISOString(),
    };
    setReceipts((prev) => [newRec, ...prev]);
    setAccounts((prev) =>
      prev.map((a) => (a.id === account.id ? { ...a, balanceInCents: a.balanceInCents + cents } : a))
    );
    setMembers((prev) =>
      prev.map((m) =>
        m.id === member.id
          ? { ...m, quotaDebtInCents: Math.max(0, m.quotaDebtInCents - cents) }
          : m
      )
    );
    onCompleteMission('t_receipt');
    onRecordLog('Emissão de Recibo', `${nextNum} · ${member.fullName} · ${formatKz(cents)}`);
    notify('ok', `Recibo ${nextNum} emitido (${formatKz(cents)}) e saldo de "${account.name}" atualizado.`);
    openReceiptDocument(newRec);
  };

  const handleApproveProof = (proof: JuniorProof) => {
    const account = accounts.find((a) => a.id === 'ACC-BAI') || accounts[0];
    const nextNum = `REC-FORM-2026-${String(receipts.length + 1).padStart(4, '0')}`;
    const newRec: JuniorReceipt = {
      id: `R-${Date.now()}`,
      number: nextNum,
      memberName: proof.memberName,
      memberNumber: proof.memberNumber,
      feeLabel: `${proof.feeLabel} (Ref. ${proof.reference})`,
      method: 'Transferência',
      accountId: account.id,
      accountName: account.name,
      amountInCents: proof.amountInCents,
      issuedAt: new Date().toISOString(),
    };
    setProofs((prev) =>
      prev.map((p) => (p.id === proof.id ? { ...p, status: 'aprovado' } : p))
    );
    setReceipts((prev) => [newRec, ...prev]);
    setAccounts((prev) =>
      prev.map((a) =>
        a.id === account.id
          ? { ...a, balanceInCents: a.balanceInCents + proof.amountInCents }
          : a
      )
    );
    onCompleteMission('t_proof');
    onRecordLog('Comprovativo Aprovado', `${proof.reference} -> ${nextNum} (${formatKz(proof.amountInCents)})`);
    notify('ok', `Comprovativo ${proof.reference} aprovado e convertido no recibo ${nextNum}.`);
    openReceiptDocument(newRec);
  };

  const handleRejectProof = (proof: JuniorProof) => {
    const reason = rejectReason.trim();
    if (reason.length < 4) {
      notify('err', 'Indique uma justificação clara para rejeitar o comprovativo.');
      return;
    }
    setProofs((prev) =>
      prev.map((p) =>
        p.id === proof.id ? { ...p, status: 'rejeitado', decisionReason: reason } : p
      )
    );
    setRejectingProofId(null);
    setRejectReason('');
    onCompleteMission('t_proof');
    onRecordLog('Comprovativo Rejeitado', `${proof.reference} · Motivo: ${reason}`);
    notify('ok', `Comprovativo ${proof.reference} rejeitado com justificação registada.`);
  };

  const handleCreateExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const title = expTitle.trim();
    const parsedKz = Number(expAmountKz.replace(',', '.'));
    const account = accounts.find((a) => a.id === expAccountId);
    if (title.length < 3 || !account || !Number.isFinite(parsedKz) || parsedKz <= 0) {
      notify('err', 'Informe descrição, conta e valor válido em Kwanzas.');
      return;
    }
    const cents = Math.round(parsedKz * 100);
    if (cents > account.balanceInCents) {
      notify('err', `Saldo insuficiente em "${account.name}" para registar esta despesa.`);
      return;
    }
    const nextNum = `DESP-FORM-${String(expenses.length + 1).padStart(3, '0')}`;
    const newExp: JuniorExpense = {
      id: `EXP-${Date.now()}`,
      number: nextNum,
      title,
      category: expCategory,
      requestedBy: traineeName,
      amountInCents: cents,
      accountId: account.id,
      status: 'aprovada',
      createdAt: new Date().toISOString(),
    };
    setExpenses((prev) => [newExp, ...prev]);
    setAccounts((prev) =>
      prev.map((a) =>
        a.id === account.id ? { ...a, balanceInCents: a.balanceInCents - cents } : a
      )
    );
    setExpTitle('');
    onCompleteMission('t_expense');
    onRecordLog('Despesa Registada', `${nextNum} · ${title} · ${formatKz(cents)}`);
    notify('ok', `Despesa ${nextNum} lançada (${formatKz(cents)}) e debitada em "${account.name}".`);
  };

  const handleTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (trFromId === trToId) {
      notify('err', 'Selecione contas diferentes de origem e destino.');
      return;
    }
    const fromAcc = accounts.find((a) => a.id === trFromId);
    const toAcc = accounts.find((a) => a.id === trToId);
    const parsedKz = Number(trAmountKz.replace(',', '.'));
    if (!fromAcc || !toAcc || !Number.isFinite(parsedKz) || parsedKz <= 0) {
      notify('err', 'Informe um valor válido para transferência.');
      return;
    }
    const cents = Math.round(parsedKz * 100);
    if (cents > fromAcc.balanceInCents) {
      notify('err', `Saldo insuficiente em "${fromAcc.name}".`);
      return;
    }
    const transfer: JuniorTransfer = {
      id: `TR-${Date.now()}`,
      fromName: fromAcc.name,
      toName: toAcc.name,
      amountInCents: cents,
      reason: trReason.trim() || 'Transferência interna de exemplo',
      createdAt: new Date().toISOString(),
    };
    setTransfers((prev) => [transfer, ...prev]);
    setAccounts((prev) =>
      prev.map((a) => {
        if (a.id === fromAcc.id) return { ...a, balanceInCents: a.balanceInCents - cents };
        if (a.id === toAcc.id) return { ...a, balanceInCents: a.balanceInCents + cents };
        return a;
      })
    );
    onCompleteMission('t_transfer');
    onRecordLog('Transferência Interna', `${fromAcc.name} → ${toAcc.name} · ${formatKz(cents)}`);
    notify('ok', `Transferência de ${formatKz(cents)} concluída entre contas exemplo.`);
  };

  const openClosingDocument = (closing: JuniorClosing) => {
    onEmitDocument({
      id: closing.id,
      number: closing.number,
      kindLabel: 'Relatório de Fecho',
      title: `Fecho Mensal de Tesouraria · ${closing.monthLabel}`,
      subtitle: 'Reconciliação de Caixa e Contas Bancárias',
      issuedAt: closing.closedAt,
      issuedBy: traineeName,
      roleLabel: 'Tesoureiro Júnior (Formação)',
      highlights: [
        { label: 'Mês de Referência', value: closing.monthLabel },
        { label: 'Saldo Esperado (Caixa)', value: formatKz(closing.expectedInCents) },
        { label: 'Contagem Física', value: formatKz(closing.countedInCents) },
        {
          label: 'Diferença',
          value: `${closing.differenceInCents >= 0 ? '+' : ''}${formatKz(closing.differenceInCents)}`,
        },
        { label: 'Total Consolidado', value: formatKz(totalBalanceInCents) },
      ],
      table: {
        headers: ['Conta Exemplo', 'Tipo', 'Saldo Final'],
        rows: accounts.map((a) => [
          a.name,
          a.kind === 'caixa' ? 'Caixa Física' : a.kind === 'banco' ? 'Banco' : 'Fundo Reservado',
          formatKz(a.balanceInCents),
        ]),
      },
      footerNote: 'Documento gerado no módulo prático de Tesoureiro Júnior sem efeito fiscal real.',
      signatureLeft: 'O Tesoureiro Júnior',
      signatureRight: 'Direção Geral',
    });
  };

  const handleCloseMonth = (e: React.FormEvent) => {
    e.preventDefault();
    const countedKz = Number(countedCashKz.replace(',', '.'));
    if (!Number.isFinite(countedKz) || countedKz < 0) {
      notify('err', 'Informe o valor contado na caixa física em Kwanzas.');
      return;
    }
    const countedCents = Math.round(countedKz * 100);
    const expectedCents = caixaAccount?.balanceInCents || 0;
    const diff = countedCents - expectedCents;
    const number = `FECHO-FORM-2026-${String(closings.length + 1).padStart(2, '0')}`;
    const closing: JuniorClosing = {
      id: `CL-${Date.now()}`,
      number,
      monthLabel: closingMonth.trim() || 'Mês Exemplo',
      expectedInCents: expectedCents,
      countedInCents: countedCents,
      differenceInCents: diff,
      status: 'fechado',
      closedAt: new Date().toISOString(),
    };
    setClosings((prev) => [closing, ...prev]);
    onCompleteMission('t_closing');
    onRecordLog('Fecho Mensal Emitido', `${number} · ${closing.monthLabel} · Dif.: ${formatKz(diff)}`);
    notify('ok', `Fecho mensal ${number} emitido com reconciliação registada.`);
    openClosingDocument(closing);
  };

  return (
    <div className="space-y-6">
      {/* Navegação interna do módulo */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700 w-fit max-w-full overflow-x-auto">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
            {tab.id === 'proofs' && pendingProofsCount > 0 ? ` (${pendingProofsCount})` : ''}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* TAB 1: Painel e Contas */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">Saldo consolidado (exemplo)</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {formatKz(totalBalanceInCents)}
              </div>
              <div className="text-xs text-slate-500 mt-1">{accounts.length} contas ativas</div>
            </div>
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">Recibos emitidos</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                {formatKz(totalReceiptsInCents)}
              </div>
              <div className="text-xs text-slate-500 mt-1">{receipts.length} documento(s)</div>
            </div>
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">Comprovativos a analisar</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
                {pendingProofsCount}
              </div>
              <button
                type="button"
                onClick={() => onTabChange('proofs')}
                className="text-xs font-semibold text-blue-900 dark:text-blue-400 hover:underline mt-1 cursor-pointer"
              >
                Abrir fila de análise
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-slate-500" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Contas Financeiras Exemplo</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5 font-medium">Conta</th>
                    <th className="py-3 px-5 font-medium">Classificação</th>
                    <th className="py-3 px-5 font-medium text-right">Saldo Atual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {accounts.map((acc) => (
                    <tr key={acc.id}>
                      <td className="py-3 px-5 font-semibold text-slate-900 dark:text-white">{acc.name}</td>
                      <td className="py-3 px-5 text-slate-500 dark:text-slate-400 capitalize">{acc.kind}</td>
                      <td className="py-3 px-5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatKz(acc.balanceInCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Situação de Quotas (Membros Exemplo)</h3>
              <button
                type="button"
                onClick={() => onTabChange('receipts')}
                className="text-xs font-semibold text-blue-900 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Emitir recibo
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5 font-medium">Membro</th>
                    <th className="py-3 px-5 font-medium">Equipa</th>
                    <th className="py-3 px-5 font-medium text-right">Dívida Simulada</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {members.map((m) => (
                    <tr key={m.id}>
                      <td className="py-3 px-5 font-medium text-slate-900 dark:text-white">
                        {m.fullName}
                        <span className="text-slate-400 font-mono text-[11px] ml-2">{m.manualNumber}</span>
                      </td>
                      <td className="py-3 px-5 text-slate-600 dark:text-slate-300">{m.team}</td>
                      <td
                        className={`py-3 px-5 text-right font-mono font-semibold tabular-nums ${
                          m.quotaDebtInCents > 0
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {m.quotaDebtInCents > 0 ? formatKz(m.quotaDebtInCents) : 'Em dia'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Quotas e Recibos */}
      {activeTab === 'receipts' && (
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
          <form
            onSubmit={handleEmitReceipt}
            className="xl:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 h-fit"
          >
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-blue-900 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Emitir Recibo de Quota</h3>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Membro exemplo</label>
                <select
                  value={recMemberId}
                  onChange={(e) => setRecMemberId(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.manualNumber}) — Dívida: {formatKz(m.quotaDebtInCents)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Referência / Quota</label>
                <input
                  type="text"
                  value={recFeeLabel}
                  onChange={(e) => setRecFeeLabel(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Valor (Kz)</label>
                  <input
                    type="text"
                    value={recAmountKz}
                    onChange={(e) => setRecAmountKz(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Método</label>
                  <select
                    value={recMethod}
                    onChange={(e) => setRecMethod(e.target.value as typeof recMethod)}
                    className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="Dinheiro">Dinheiro</option>
                    <option value="Multicaixa">Multicaixa</option>
                    <option value="Transferência">Transferência</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Conta de destino</label>
                <select
                  value={recAccountId}
                  onChange={(e) => setRecAccountId(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatKz(a.balanceInCents)})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Emitir e Pré-visualizar Recibo</span>
            </button>
          </form>

          <div className="xl:col-span-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Recibos Emitidos ({receipts.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {receipts.map((rec) => (
                <div key={rec.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {rec.memberName}
                      <span className="text-slate-400 font-mono text-[11px] ml-2">{rec.number}</span>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {rec.feeLabel} · {rec.method} · {rec.accountName} · {formatTrainingDateTime(rec.issuedAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatKz(rec.amountInCents)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openReceiptDocument(rec)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Abrir PDF</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Comprovativos */}
      {activeTab === 'proofs' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Fila de Comprovativos Submetidos (Exemplo)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Aprovar gera automaticamente um recibo numerado e soma o valor à conta bancária.
            </p>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {proofs.map((proof) => (
              <div key={proof.id} className="p-5 space-y-3 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {proof.memberName}
                      <span className="text-slate-400 font-mono ml-2">{proof.reference}</span>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {proof.feeLabel} · Submetido em {formatTrainingDateTime(proof.submittedAt)}
                    </div>
                    {proof.decisionReason && (
                      <div className="text-rose-700 dark:text-rose-300 mt-1">
                        Motivo da rejeição: {proof.decisionReason}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold tabular-nums text-sm text-slate-900 dark:text-white">
                      {formatKz(proof.amountInCents)}
                    </span>
                    <span
                      className={`font-semibold capitalize ${
                        proof.status === 'aprovado'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : proof.status === 'rejeitado'
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {proof.status}
                    </span>
                  </div>
                </div>

                {proof.status === 'pendente' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleApproveProof(proof)}
                      className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Aprovar e Emitir Recibo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectingProofId(rejectingProofId === proof.id ? null : proof.id);
                        setRejectReason('');
                      }}
                      className="px-3.5 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-semibold cursor-pointer"
                    >
                      Rejeitar com motivo
                    </button>
                  </div>
                )}

                {rejectingProofId === proof.id && proof.status === 'pendente' && (
                  <div className="flex flex-col sm:flex-row gap-2 pt-2">
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Ex: Referência bancária ilegível ou valor divergente"
                      className="flex-1 p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => handleRejectProof(proof)}
                      className="px-3.5 py-2 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-semibold cursor-pointer"
                    >
                      Confirmar Rejeição
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: Despesas e Transferências */}
      {activeTab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleCreateExpense}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Registar Nova Despesa</h3>
            <input
              type="text"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="Ex: Compra de resmas de papel A4"
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={expAmountKz}
                onChange={(e) => setExpAmountKz(e.target.value)}
                placeholder="Valor Kz"
                className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
              />
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option>Material e Papelaria</option>
                <option>Transporte</option>
                <option>Alimentação</option>
                <option>Atividades</option>
              </select>
            </div>
            <select
              value={expAccountId}
              onChange={(e) => setExpAccountId(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({formatKz(a.balanceInCents)})
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-slate-900 dark:bg-blue-700 hover:bg-slate-800 dark:hover:bg-blue-600 text-white font-semibold cursor-pointer"
            >
              Lançar Despesa de Treino
            </button>
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
              {expenses.slice(0, 4).map((ex) => (
                <div key={ex.id} className="flex justify-between gap-2 text-[11px]">
                  <span className="text-slate-600 dark:text-slate-300 truncate">{ex.title}</span>
                  <span className="font-mono tabular-nums text-rose-700 dark:text-rose-400 shrink-0">
                    -{formatKz(ex.amountInCents)}
                  </span>
                </div>
              ))}
            </div>
          </form>

          <form
            onSubmit={handleTransfer}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 text-xs"
          >
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-blue-900 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Transferência Entre Contas</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Origem</label>
                <select
                  value={trFromId}
                  onChange={(e) => setTrFromId(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Destino</label>
                <select
                  value={trToId}
                  onChange={(e) => setTrToId(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <input
              type="text"
              value={trAmountKz}
              onChange={(e) => setTrAmountKz(e.target.value)}
              placeholder="Valor Kz"
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
            />
            <input
              type="text"
              value={trReason}
              onChange={(e) => setTrReason(e.target.value)}
              placeholder="Motivo da transferência"
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-semibold cursor-pointer"
            >
              Executar Transferência
            </button>
            {transfers.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                {transfers.map((tr) => (
                  <div key={tr.id} className="flex justify-between gap-2 text-[11px]">
                    <span className="text-slate-600 dark:text-slate-300 truncate">
                      {tr.fromName} → {tr.toName}
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white shrink-0">
                      {formatKz(tr.amountInCents)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      )}

      {/* TAB 5: Fecho Mensal */}
      {activeTab === 'closing' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleCloseMonth}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 text-xs"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Reconciliação e Fecho Mensal</h3>
            <p className="text-slate-500 dark:text-slate-400">
              Compare o saldo registado em <strong>{caixaAccount?.name}</strong> (
              <span className="font-mono tabular-nums">{formatKz(caixaAccount?.balanceInCents || 0)}</span>) com a
              contagem física antes de emitir o mapa oficial.
            </p>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Mês de referência</label>
              <input
                type="text"
                value={closingMonth}
                onChange={(e) => setClosingMonth(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Contagem física na caixa (Kz)
              </label>
              <input
                type="text"
                value={countedCashKz}
                onChange={(e) => setCountedCashKz(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Concluir e Emitir Fecho Mensal</span>
            </button>
          </form>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Fechos Emitidos ({closings.length})
              </h3>
            </div>
            {closings.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Ainda não emitiu nenhum fecho mensal neste treino.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {closings.map((cl) => (
                  <div key={cl.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {cl.monthLabel}
                        <span className="text-slate-400 font-mono ml-2">{cl.number}</span>
                      </div>
                      <div className="text-slate-500 mt-0.5 font-mono tabular-nums">
                        Diferença: {formatKz(cl.differenceInCents)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openClosingDocument(cl)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium cursor-pointer"
                    >
                      Abrir PDF
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
