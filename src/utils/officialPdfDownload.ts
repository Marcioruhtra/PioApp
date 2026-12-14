import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ClubSettings,
  EnrollmentCompletionCertificate,
  EnrollmentStatus,
  Member,
  MemberEnrollmentRequest,
  PaymentProofReport,
  PaymentReceipt,
  RoleType,
  UserAccount,
} from '../types';
import { formatDateAO, formatDateTimeAO, getAngolaCurrentYear } from './date';
import { formatKz } from './currency';
import {
  getEnrollmentPhaseInfo,
  resolveMemberCommitmentDetails,
  resolveMemberDocumentationStatus,
} from '../services/enrollmentService';
import { resolveReceiptOperatorSigner } from './documentSigner';

const CATEGORY_LABELS: Record<Member['category'], string> = {
  embaixador: 'Embaixador',
  lider: 'Líder',
  aspirante: 'Aspirante',
};

function toPdfText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/\r?\n|\r/g, ' ')
    .replace(/[—–]/g, '-')
    .replace(/·/g, '/')
    .replace(/[«»]/g, '"')
    .trim();
}

export function downloadOfficialReceiptPdf(params: {
  receipt: PaymentReceipt;
  settings: Partial<ClubSettings>;
  member?: Member | null;
  users?: UserAccount[];
}): void {
  const { receipt, settings, member, users = [] } = params;
  const clubName = settings.clubName || "Clube de Embaixadores Pioneiros D'Alvorada";
  const address = settings.address || 'Rua do Grupo Desportivo da Banca, Maianga, Luanda, Angola';
  const phone = settings.phone || '931793101';
  const alternatePhone = settings.alternatePhone || '';
  const email = settings.email || 'ebxpioneirosdalvorada2019@hotmail.com';
  const headquarters = settings.city || settings.headquarters || 'Luanda, Angola';
  const signer = resolveReceiptOperatorSigner(receipt, users);
  const memberManualId = member?.manualNumber || receipt.memberId || 'N/A';

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();

  // Cabeçalho institucional
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(toPdfText(clubName).toUpperCase(), 14, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(toPdfText(address), 14, 17);
  doc.text(
    toPdfText(`Tel: ${phone}${alternatePhone ? ` / ${alternatePhone}` : ''}  |  ${email}`),
    14,
    22
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('COMPROVATIVO DE PAGAMENTO', pageWidth - 14, 12, { align: 'right' });
  doc.setFontSize(9.5);
  doc.text(toPdfText(`Recibo N.º ${receipt.receiptNumber}`), pageWidth - 14, 19, { align: 'right' });

  // Metadados
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(toPdfText(`Titular / Cobrar a: ${receipt.memberName}`), 14, 38);
  doc.text(toPdfText(`Matrícula / ID: ${memberManualId}`), 14, 44);
  doc.text(toPdfText(`Localidade: ${headquarters}`), 14, 50);

  doc.text(toPdfText(`Data de Emissão: ${formatDateAO(receipt.paidAt)}`), pageWidth - 14, 38, {
    align: 'right',
  });
  doc.text(
    toPdfText(`Emitido por: ${signer.name} (${signer.roleLabel})`),
    pageWidth - 14,
    44,
    { align: 'right' }
  );
  doc.text(
    toPdfText(receipt.isCancelled ? 'Estado: ANULADO' : 'Estado: CONFIRMADO'),
    pageWidth - 14,
    50,
    { align: 'right' }
  );

  // Banner do montante
  doc.setFillColor(30, 58, 138);
  doc.roundedRect(14, 56, pageWidth - 28, 13, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('MONTANTE LIQUIDADO:', 19, 64);
  doc.setFontSize(12);
  doc.text(toPdfText(formatKz(receipt.amountPaidInCents)), pageWidth - 19, 64, { align: 'right' });

  // Tabela discriminada
  autoTable(doc, {
    startY: 75,
    margin: { left: 14, right: 14 },
    head: [['Rubrica / Descrição', 'Período / Ref.', 'Data', 'Método', 'Valor']],
    body: [
      [
        toPdfText(receipt.feeTitle),
        toPdfText(receipt.periodLabel || receipt.referenceOrProof || '-'),
        toPdfText(formatDateAO(receipt.paidAt)),
        toPdfText(String(receipt.paymentMethod || '').replace(/_/g, ' ')),
        toPdfText(formatKz(receipt.amountPaidInCents)),
      ],
      [
        { content: 'TOTAL LIQUIDADO', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' } },
        { content: toPdfText(formatKz(receipt.amountPaidInCents)), styles: { fontStyle: 'bold' } },
      ],
    ],
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 3,
      textColor: [15, 23, 42],
    },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 110) + 10;

  if (receipt.notes) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(14, finalY, pageWidth - 28, 16, 1.5, 1.5, 'FD');
    doc.setTextColor(51, 65, 85);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('Observações / Conta de Crédito:', 18, finalY + 5.5);
    doc.setFont('helvetica', 'normal');
    const wrapped = doc.splitTextToSize(toPdfText(receipt.notes), pageWidth - 36);
    doc.text(wrapped.slice(0, 2), 18, finalY + 10.5);
  }

  // Assinaturas
  const sigY = finalY + 38;
  doc.setDrawColor(100, 116, 139);
  doc.line(pageWidth / 2 - 42, sigY, pageWidth / 2 + 42, sigY);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(toPdfText(signer.name), pageWidth / 2, sigY + 5.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(toPdfText(signer.roleLabel), pageWidth / 2, sigY + 10, { align: 'center' });

  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    toPdfText(`${clubName}  |  Documento oficial emitido eletronicamente (${receipt.receiptNumber})`),
    pageWidth / 2,
    285,
    { align: 'center' }
  );

  const safeName = String(receipt.receiptNumber || receipt.id || 'recibo').replace(/[^A-Za-z0-9_-]/g, '_');
  doc.save(`Recibo-${safeName}.pdf`);
}



const VALIDATOR_ROLE_LABELS: Partial<Record<RoleType, string>> = {
  diretor: 'Diretor do Clube',
  diretor_associado: 'Diretor Associado',
  secretario: 'Secretário',
  vice_secretario: 'Vice-Secretário',
  tesoureiro: 'Tesoureiro',
  vice_tesoureiro: 'Vice-Tesoureiro',
  admin_tecnico: 'Administrador Técnico',
  membro: 'Portal do Membro',
};

export function downloadEnrollmentCompletionCertificatePdf(params: {
  certificate: EnrollmentCompletionCertificate;
  settings: Partial<ClubSettings>;
  member?: Member | null;
  enrollmentStatus?: EnrollmentStatus;
  decisionReason?: string;
}): void {
  const { certificate, settings, member, enrollmentStatus, decisionReason } = params;
  const clubName = settings.clubName || "Clube de Embaixadores Pioneiros D'Alvorada";
  const address = settings.address || 'Rua do Grupo Desportivo da Banca, Maianga, Luanda, Angola';
  const phone = settings.phone || '931793101';
  const alternatePhone = settings.alternatePhone || '';
  const email = settings.email || 'ebxpioneirosdalvorada2019@hotmail.com';
  const headquarters = settings.city || settings.headquarters || 'Luanda, Angola';
  const year = settings.currentYear || getAngolaCurrentYear();

  const isInscricao = certificate.type === 'inscricao';
  const headingText = isInscricao
    ? 'COMPROVATIVO DE INSCRIÇÃO BEM-SUCEDIDA'
    : 'COMPROVATIVO DE RECONFIRMAÇÃO BEM-SUCEDIDA';

  const isFemale = (member?.gender || certificate.gender) === 'F';
  const declarationText = isInscricao
    ? (isFemale
        ? `Certificamos que a candidata ${certificate.memberName} concluiu com êxito todo o processo de inscrição no ${clubName}, encontrando-se oficialmente inscrita com a matrícula ${certificate.memberManualNumber}.`
        : `Certificamos que o candidato ${certificate.memberName} concluiu com êxito todo o processo de inscrição no ${clubName}, encontrando-se oficialmente inscrito com a matrícula ${certificate.memberManualNumber}.`)
    : (isFemale
        ? `Certificamos que a membro ${certificate.memberName} concluiu com êxito a sua reconfirmação de dados no ${clubName}${certificate.reconfirmationPeriodLabel ? ` (${certificate.reconfirmationPeriodLabel})` : ''}, mantendo o seu vínculo ativo com a matrícula ${certificate.memberManualNumber}.`
        : `Certificamos que o membro ${certificate.memberName} concluiu com êxito a sua reconfirmação de dados no ${clubName}${certificate.reconfirmationPeriodLabel ? ` (${certificate.reconfirmationPeriodLabel})` : ''}, mantendo o seu vínculo ativo com a matrícula ${certificate.memberManualNumber}.`);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();

  // Cabeçalho institucional (verde esmeralda escuro para inscrição, azul institucional para reconfirmação)
  if (isInscricao) {
    doc.setFillColor(6, 78, 59);
  } else {
    doc.setFillColor(30, 58, 138);
  }
  doc.rect(0, 0, pageWidth, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(toPdfText(clubName).toUpperCase(), 14, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(toPdfText(address), 14, 17);
  doc.text(
    toPdfText(`Tel: ${phone}${alternatePhone ? ` / ${alternatePhone}` : ''}  |  ${email}  |  ${headquarters}`),
    14,
    22.5
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(toPdfText(`Documento N.º ${certificate.certificateNumber}`), pageWidth - 14, 12, {
    align: 'right',
  });
  doc.setFontSize(8.2);
  doc.text(toPdfText(`Emitido em ${formatDateTimeAO(certificate.issuedAt)}`), pageWidth - 14, 18.5, {
    align: 'right',
  });

  // Faixa de título oficial
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(16, 185, 129);
  doc.roundedRect(14, 36, pageWidth - 28, 16, 2, 2, 'FD');
  doc.setTextColor(6, 78, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(headingText, pageWidth / 2, 43.5, { align: 'center' });
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(4, 120, 87);
  doc.text(
    toPdfText(
      isInscricao
        ? 'PROCESSO DE ADMISSÃO VALIDADO E CONCLUÍDO NO SISTEMA OFICIAL'
        : 'ATUALIZAÇÃO E PERMANÊNCIA ANUAL VALIDADAS NO SISTEMA OFICIAL'
    ),
    pageWidth / 2,
    49,
    { align: 'center' }
  );

  // Texto declarativo
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.8);
  const declLines = doc.splitTextToSize(toPdfText(declarationText), pageWidth - 28);
  doc.text(declLines, 14, 61);
  const tableStartY = 61 + declLines.length * 5 + 4;

  const birthDisplay = member?.birthDate || certificate.birthDate;

  const rows: Array<[string, string]> = [
    ['Número do Comprovativo', certificate.certificateNumber],
    ['Tipo de Processo', certificate.title],
    ['Nome Completo do Membro', certificate.memberName],
    ['Nº de Matrícula Oficial', certificate.memberManualNumber],
    ['Bilhete de Identidade (B.I.)', certificate.identityCardNumber],
    ...(birthDisplay ? [['Data de Nascimento', formatDateAO(birthDisplay)] as [string, string]] : []),
    ['Categoria', CATEGORY_LABELS[certificate.category] || certificate.category],
  ];

  if (certificate.enrollmentProtocol) {
    rows.push(['Protocolo de Inscrição', certificate.enrollmentProtocol]);
  }
  if (certificate.reconfirmationPeriodLabel || certificate.reconfirmationPeriodId) {
    rows.push([
      'Período de Reconfirmação',
      certificate.reconfirmationPeriodLabel || certificate.reconfirmationPeriodId || '-',
    ]);
  }
  if (certificate.reconfirmationReviewId) {
    rows.push(['Pedido de Alteração Validado', certificate.reconfirmationReviewId]);
  }
  if (certificate.feeReceiptNumbers && certificate.feeReceiptNumbers.length > 0) {
    rows.push([
      'Recibo(s) Financeiro(s)',
      `${certificate.feeReceiptNumbers.join(', ')}${
        certificate.feePaidAmountInCents ? ` (${formatKz(certificate.feePaidAmountInCents)})` : ''
      }`,
    ]);
  } else if (certificate.isFeeExemptByDirector) {
    rows.push(['Taxa Administrativa', 'Dispensada / Atenuada por decisão do Diretor']);
  }

  autoTable(doc, {
    startY: tableStartY,
    margin: { left: 14, right: 14 },
    head: [['Dados de Confirmação', 'Registo Oficial Validado']],
    body: rows.map(([k, v]) => [toPdfText(k), toPdfText(v)]),
    theme: 'grid',
    headStyles: {
      fillColor: isInscricao ? [6, 78, 59] : [30, 58, 138],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    columnStyles: {
      0: { cellWidth: 62, fontStyle: 'bold', fillColor: [248, 250, 252] },
    },
    styles: {
      font: 'helvetica',
      fontSize: 8.8,
      cellPadding: 3,
      textColor: [15, 23, 42],
    },
  });

  const resumoStartY = ((doc as any).lastAutoTable?.finalY || tableStartY + 80) + 6;
  autoTable(doc, {
    startY: resumoStartY,
    margin: { left: 14, right: 14 },
    head: [['RESUMO', isInscricao ? 'REGISTO DE ADMISSÃO' : 'CONTROLO DE RECONFIRMAÇÃO']],
    body: [
      [toPdfText('Nome do Membro / Titular'), toPdfText(certificate.memberName)],
      [toPdfText('ID de Matrícula (Membro)'), toPdfText(certificate.memberManualNumber)],
      [toPdfText('N.º do Comprovativo / Documento'), toPdfText(certificate.certificateNumber)],
      [toPdfText('Data de Registo'), toPdfText(formatDateAO(certificate.issuedAt))],
      [toPdfText('Estado de Conclusão'), toPdfText(isInscricao ? 'Inscrição Concluída com Sucesso' : 'Reconfirmação Concluída com Sucesso')],
    ],
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    columnStyles: {
      0: { cellWidth: 62, fontStyle: 'bold', fillColor: [248, 250, 252] },
    },
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: 2.5,
      textColor: [15, 23, 42],
    },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || resumoStartY + 40) + 8;

  let successTitle = isInscricao
    ? 'Estado da Inscrição: Aprovada e Concluída'
    : 'Estado da Reconfirmação: Ativo e Validado';
  let successMessage = isInscricao
    ? `A inscrição de ${certificate.memberName} foi aprovada e validada com sucesso no sistema oficial do ${clubName}. Este documento digital comprova a admissão ativa sem necessidade de assinatura física.`
    : `Estado da Reconfirmação: Concluída e Validada. O vínculo de ${certificate.memberName} encontra-se ativo no sistema oficial do ${clubName}, comprovando a permanência anual sem necessidade de assinatura física.`;
  let fillRgb: [number, number, number] = [236, 253, 245];
  let drawRgb: [number, number, number] = [16, 185, 129];
  let titleRgb: [number, number, number] = [6, 78, 59];
  let textRgb: [number, number, number] = [4, 120, 87];

  if (isInscricao && enrollmentStatus === 'rejeitado') {
    successTitle = 'Estado da Inscrição: Rejeitada';
    successMessage = `A inscrição de ${certificate.memberName} encontra-se atualmente rejeitada no sistema oficial do ${clubName}${decisionReason ? ` (Motivo: ${decisionReason})` : ''}.`;
    fillRgb = [255, 241, 242];
    drawRgb = [244, 63, 94];
    titleRgb = [136, 19, 55];
    textRgb = [190, 18, 60];
  } else if (
    isInscricao &&
    (enrollmentStatus === 'em_analise' ||
      enrollmentStatus === 'aguardando_tesouraria' ||
      enrollmentStatus === 'aguardando_diretor')
  ) {
    successTitle = 'Estado da Inscrição: Em Análise';
    successMessage = `A inscrição de ${certificate.memberName} encontra-se atualmente em análise no sistema oficial do ${clubName}, aguardando validação final sem necessidade de assinatura física.`;
    fillRgb = [239, 246, 255];
    drawRgb = [59, 130, 246];
    titleRgb = [30, 58, 138];
    textRgb = [29, 78, 216];
  } else if (isInscricao && enrollmentStatus === 'pendente') {
    successTitle = 'Estado da Inscrição: Pedido Aceite';
    successMessage = `O pedido de inscrição de ${certificate.memberName} foi aceite e registado no sistema oficial do ${clubName}, aguardando o início da análise pela Secretaria.`;
    fillRgb = [238, 242, 255];
    drawRgb = [99, 102, 241];
    titleRgb = [49, 46, 129];
    textRgb = [67, 56, 202];
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const boxWidth = pageWidth - 28;
  const successLines = doc.splitTextToSize(toPdfText(successMessage), boxWidth - 16);
  const boxHeight = 14 + successLines.length * 4.5 + 4;
  let boxY = finalY + 4;
  if (boxY + boxHeight > 274) {
    doc.addPage();
    boxY = 20;
  }

  doc.setFillColor(...fillRgb);
  doc.setDrawColor(...drawRgb);
  doc.roundedRect(14, boxY, boxWidth, boxHeight, 2.5, 2.5, 'FD');

  doc.setTextColor(...titleRgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(toPdfText(successTitle), pageWidth / 2, boxY + 8, { align: 'center' });

  doc.setTextColor(...textRgb);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(successLines, pageWidth / 2, boxY + 14.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    toPdfText(
      `Documento emitido automaticamente na conclusão oficial do processo  |  ${clubName}  |  Ano Social ${year}  |  Código: ${certificate.certificateNumber}`
    ),
    pageWidth / 2,
    284,
    { align: 'center' }
  );

  const safePrefix = isInscricao ? 'Comprovativo-Inscricao' : 'Comprovativo-Reconfirmacao';
  const safeNum = String(certificate.certificateNumber || certificate.memberManualNumber).replace(
    /[^A-Za-z0-9_-]/g,
    '_'
  );
  doc.save(`${safePrefix}-${safeNum}.pdf`);
}

