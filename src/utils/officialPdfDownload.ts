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
  QuotaPaymentAgreement,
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
import { summarizeQuotaAgreement, QUOTA_AGREEMENT_FREQUENCY_LABELS } from '../services/quotaService';
import {
  TEMPORARY_LEAVE_CATEGORY_LABELS,
  TEMPORARY_LEAVE_STATUS_LABELS,
} from '../services/temporaryLeaveService';
import { resolveReceiptOperatorSigner } from './documentSigner';
import type { MemberDossierData } from './memberDossier';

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

const TIMELINE_CATEGORY_LABELS: Record<string, string> = {
  cadastro: 'Secretaria / Cadastro',
  formacao: 'Formação',
  equipa: 'Equipa',
  tesouraria: 'Tesouraria / Quotas',
  auditoria: 'Auditoria',
  documento: 'Documentos',
  atividade: 'Atividades',
};

const AGREEMENT_STATUS_PDF_LABELS: Record<QuotaPaymentAgreement['status'], string> = {
  proposto: 'Proposto (Aguarda Tesouraria)',
  ativo: 'Ativo / Em Curso',
  concluido: 'Liquidado (100%)',
  cancelado: 'Cancelado',
  rejeitado: 'Rejeitado',
};

export function downloadMemberHistoricalPassportPdf(params: {
  member: Member;
  dossier: MemberDossierData;
  settings: Partial<ClubSettings>;
  users?: UserAccount[];
  issuedByName?: string;
  includeFinancial?: boolean;
  includeTraining?: boolean;
}): void {
  const {
    member,
    dossier,
    settings,
    users = [],
    issuedByName = 'Sistema Oficial',
    includeFinancial = true,
    includeTraining = true,
  } = params;

  const clubName = settings.clubName || "Clube de Embaixadores Pioneiros D'Alvorada";
  const address = settings.address || 'Rua do Grupo Desportivo da Banca, Maianga, Luanda, Angola';
  const phone = settings.phone || '931793101';
  const email = settings.email || 'ebxpioneirosdalvorada2019@hotmail.com';
  const year = settings.currentYear || getAngolaCurrentYear();

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Cabeçalho institucional do Passaporte
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 30, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text(toPdfText(clubName).toUpperCase(), 14, 10.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(toPdfText(`${address}  |  Tel: ${phone}  |  ${email}`), 14, 16.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(147, 197, 253);
  doc.text('PASSAPORTE HISTORICO DO MEMBRO - DOSSIE COMPLETO', 14, 24);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.text(toPdfText(`Matricula: ${member.manualNumber}`), pageWidth - 14, 11, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(toPdfText(`Emitido em: ${formatDateTimeAO(new Date().toISOString())}`), pageWidth - 14, 17, {
    align: 'right',
  });
  doc.text(toPdfText(`Ano Social ${year}`), pageWidth - 14, 23, { align: 'right' });

  // Bloco de Identificação + Foto (se disponível)
  let currentY = 36;
  const photoDataUrl =
    (member.photoUrl && member.photoUrl.startsWith('data:image/') ? member.photoUrl : undefined) ||
    (member.photoDocumentBase64 && member.photoDocumentBase64.startsWith('data:image/')
      ? member.photoDocumentBase64
      : undefined);

  const hasPhoto = Boolean(photoDataUrl);
  const cardWidth = pageWidth - 28;
  const cardHeight = 42;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, currentY, cardWidth, cardHeight, 2, 2, 'FD');

  let photoRendered = false;
  if (hasPhoto && photoDataUrl) {
    try {
      const imgType = photoDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(photoDataUrl, imgType, pageWidth - 46, currentY + 3, 28, 36);
      photoRendered = true;
    } catch {
      photoRendered = false;
    }
  }

  const textRightLimit = photoRendered ? pageWidth - 52 : pageWidth - 18;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(toPdfText(member.fullName), 18, currentY + 7.5);

  const statusLabel =
    member.status === 'ativo'
      ? 'Ativo'
      : member.status === 'inativo'
      ? 'Inativo'
      : member.status === 'arquivado'
      ? 'Arquivado'
      : 'Transferido';
  const docStatus = resolveMemberDocumentationStatus(member);
  const linkedUserTeam =
    users.find((u) => u.linkedMemberId === member.id)?.role &&
    ['diretor', 'diretor_associado', 'secretario', 'tesoureiro'].includes(
      users.find((u) => u.linkedMemberId === member.id)!.role
    )
      ? 'Direção'
      : member.unitOrTeam || 'Sem Equipa';

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(51, 65, 85);

  const col1X = 18;
  const col2X = Math.min(104, textRightLimit - 45);
  doc.text(
    toPdfText(`Categoria: ${CATEGORY_LABELS[member.category] || member.category}  |  Estado: ${statusLabel}`),
    col1X,
    currentY + 13.5
  );
  doc.text(toPdfText(`Equipa / Unidade: ${linkedUserTeam}`), col1X, currentY + 18.5);
  doc.text(
    toPdfText(
      `Nascimento: ${formatDateAO(member.birthDate)}${dossier.ageYears !== null ? ` (${dossier.ageYears} anos)` : ''}  |  Sexo: ${member.gender === 'F' ? 'Feminino' : 'Masculino'}`
    ),
    col1X,
    currentY + 23.5
  );
  doc.text(
    toPdfText(
      `B.I.: ${member.identityCardNumber || 'N/D'}${member.identityCardExpiryDate ? ` (Val. ${formatDateAO(member.identityCardExpiryDate)})` : ''}`
    ),
    col1X,
    currentY + 28.5
  );
  doc.text(
    toPdfText(
      `Telefone: ${member.phone || 'N/D'}  |  Email: ${member.email || 'N/D'}`
    ),
    col1X,
    currentY + 33.5
  );
  doc.text(toPdfText(`Morada: ${member.address || 'N/D'}`), col1X, currentY + 38.5);

  doc.text(
    toPdfText(`Admissão: ${member.joinedDate ? formatDateAO(member.joinedDate) : 'N/D'}`),
    col2X,
    currentY + 18.5
  );
  doc.text(
    toPdfText(`Investidura: ${member.investitureDate ? formatDateAO(member.investitureDate) : 'N/D'}`),
    col2X,
    currentY + 23.5
  );
  doc.text(
    toPdfText(
      `Documentação: ${docStatus === 'regularizado' ? 'Regularizada' : 'Em Falta'}`
    ),
    col2X,
    currentY + 28.5
  );
  doc.text(
    toPdfText(
      `Emergência: ${member.emergencyContact?.name || 'N/D'} (${member.emergencyContact?.phone || 'N/D'})`
    ),
    col2X,
    currentY + 33.5
  );
  doc.text(
    toPdfText(`Tipo Sanguíneo: ${member.bloodType || 'N/D'}`),
    col2X,
    currentY + 38.5
  );

  currentY += cardHeight + 5;

  // Cartões Resumo (KPIs)
  const kpiWidth = (cardWidth - 9) / 4;
  const kpis: { label: string; value: string; sub: string }[] = [
    {
      label: 'ASSIDUIDADE',
      value: `${dossier.attendance.attendanceRatePercent}%`,
      sub: `${dossier.attendance.presentCount} pres. / ${dossier.attendance.totalRecorded} atos`,
    },
    {
      label: 'FORMACAO',
      value: includeTraining ? `${dossier.training.averageProgressPercent}%` : 'Restrito',
      sub: includeTraining
        ? `${dossier.training.completedCount} concl. / ${dossier.training.items.length} mod.`
        : 'Perfil sem acesso',
    },
    {
      label: 'QUOTAS / SALDO',
      value: includeFinancial
        ? dossier.quotas.summary.balanceDueInCents > 0
          ? formatKz(dossier.quotas.summary.balanceDueInCents)
          : 'Regularizado'
        : 'Restrito',
      sub: includeFinancial
        ? `Pago: ${formatKz(dossier.quotas.summary.totalPaidInCents)}`
        : 'Perfil sem acesso',
    },
    {
      label: 'HISTORICO TOTAL',
      value: `${dossier.timeline.length} marcos`,
      sub: `${dossier.quotas.documents.length + dossier.quotas.certificates.length} doc(s) emitido(s)`,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = 14 + idx * (kpiWidth + 3);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, currentY, kpiWidth, 16, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(toPdfText(kpi.label), x + 3, currentY + 4.5);
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(toPdfText(kpi.value), x + 3, currentY + 9.8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(71, 85, 105);
    doc.text(toPdfText(kpi.sub), x + 3, currentY + 13.8);
  });

  currentY += 22;

  const ensureSpace = (neededMm: number) => {
    if (currentY + neededMm > pageHeight - 22) {
      doc.addPage();
      currentY = 16;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 58, 138);
    doc.text(toPdfText(title.toUpperCase()), 14, currentY);
    doc.setDrawColor(203, 213, 225);
    doc.line(14, currentY + 1.5, pageWidth - 14, currentY + 1.5);
    currentY += 5;
  };

  // Secção 1: Percurso Formativo (Módulos & Medalhas)
  if (includeTraining) {
    drawSectionHeading(`1. Percurso Formativo e Especialidades (${dossier.training.items.length})`);
    if (dossier.training.items.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.2);
      doc.setTextColor(100, 116, 139);
      doc.text('Sem módulos curriculares ou especialidades registadas até ao momento.', 14, currentY + 2);
      currentY += 8;
    } else {
      autoTable(doc, {
        startY: currentY,
        margin: { left: 14, right: 14 },
        head: [['Tipo', 'Designação', 'Requisitos', 'Progresso', 'Instrutor', 'Estado']],
        body: dossier.training.items.map((item) => [
          item.type === 'classe' ? 'Módulo' : 'Medalha',
          toPdfText(item.targetTitle),
          `${item.completedRequirements.length}/${item.totalRequirements}`,
          `${item.progressPercent}%`,
          toPdfText(item.instructorName || '-'),
          item.finalAuthorizedApproval
            ? 'Homologado'
            : item.instructorValidated
            ? 'Validado Instrutor'
            : 'Em Curso',
        ]),
        theme: 'grid',
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 7.8 },
        styles: { font: 'helvetica', fontSize: 7.8, cellPadding: 2, textColor: [15, 23, 42] },
      });
      currentY = ((doc as any).lastAutoTable?.finalY || currentY + 12) + 7;
    }
  }

  // Secção 2: Presenças & Participação em Atividades
  drawSectionHeading(
    `2. Presenças e Participação em Atividades (${dossier.attendance.totalRecorded})`
  );
  if (dossier.attendance.entries.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.2);
    doc.setTextColor(100, 116, 139);
    doc.text('Sem registos de chamada em atividades ou reuniões até ao momento.', 14, currentY + 2);
    currentY += 8;
  } else {
    autoTable(doc, {
      startY: currentY,
      margin: { left: 14, right: 14 },
      head: [['Data', 'Atividade / Reunião', 'Local', 'Situação', 'Observações']],
      body: dossier.attendance.entries.slice(0, 60).map((att) => [
        toPdfText(formatDateAO(att.date)),
        toPdfText(att.title),
        toPdfText(att.location || '-'),
        att.status === 'presente'
          ? 'Presente'
          : att.status === 'justificado'
          ? 'Justificada'
          : 'Falta',
        toPdfText(att.notes || '-'),
      ]),
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 7.8 },
      styles: { font: 'helvetica', fontSize: 7.6, cellPadding: 1.9, textColor: [15, 23, 42] },
    });
    currentY = ((doc as any).lastAutoTable?.finalY || currentY + 12) + 7;
  }

  // Secção 3: Situação Financeira, Acordos Parcelados & Recibos
  if (includeFinancial) {
    drawSectionHeading('3. Situação Financeira, Acordos Parcelados e Recibos');

    autoTable(doc, {
      startY: currentY,
      margin: { left: 14, right: 14 },
      head: [['Indicador de Quotas', 'Valor / Detalhe']],
      body: [
        [
          'Regime e Valor Unitário',
          toPdfText(
            `${formatKz(dossier.quotas.summary.unitQuotaInCents)} / ${
              dossier.quotas.summary.frequency === 'domingo' ? 'Domingo' : 'Mês'
            } (${dossier.quotas.summary.periodsCharged} períodos)`
          ),
        ],
        ['Total Bruto do Ciclo', toPdfText(formatKz(dossier.quotas.summary.grossDueInCents))],
        ...(dossier.quotas.summary.totalExemptionDiscountInCents > 0
          ? [
              [
                'Descontos / Bolsas / Isenções',
                toPdfText(
                  `-${formatKz(dossier.quotas.summary.totalExemptionDiscountInCents)}${
                    dossier.quotas.summary.activeExemption
                      ? ` (Ativa: ${dossier.quotas.summary.activeExemption.startDate} a ${dossier.quotas.summary.activeExemption.endDate})`
                      : ''
                  }`
                ),
              ],
            ]
          : []),
        ['Total Devido Líquido no Ciclo', toPdfText(formatKz(dossier.quotas.summary.totalDueInCents))],
        ['Total Já Liquidado (Confirmado)', toPdfText(formatKz(dossier.quotas.summary.totalPaidInCents))],
        [
          dossier.quotas.summary.creditInCents > 0 ? 'Crédito Antecipado' : 'Saldo em Dívida Atual',
          toPdfText(
            dossier.quotas.summary.creditInCents > 0
              ? `+${formatKz(dossier.quotas.summary.creditInCents)}`
              : formatKz(dossier.quotas.summary.balanceDueInCents)
          ),
        ],
      ],
      theme: 'grid',
      headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255], fontSize: 7.8 },
      columnStyles: { 0: { cellWidth: 68, fontStyle: 'bold', fillColor: [248, 250, 252] } },
      styles: { font: 'helvetica', fontSize: 7.8, cellPadding: 2, textColor: [15, 23, 42] },
    });
    currentY = ((doc as any).lastAutoTable?.finalY || currentY + 12) + 5;

    if (dossier.quotas.agreements.length > 0) {
      ensureSpace(16);
      autoTable(doc, {
        startY: currentY,
        margin: { left: 14, right: 14 },
        head: [['Acordo', 'Periodicidade', 'Total Acordado', 'Parcelas Pagas', 'Próx. Vencimento', 'Estado']],
        body: dossier.quotas.agreements.map((ag) => {
          const agSum = summarizeQuotaAgreement(ag);
          return [
            toPdfText(ag.id),
            toPdfText(`${ag.installmentsCount}x (${QUOTA_AGREEMENT_FREQUENCY_LABELS[ag.frequency]})`),
            toPdfText(formatKz(ag.agreedTotalInCents)),
            `${agSum.paidCount}/${agSum.totalCount} (${agSum.progressPercent}%)`,
            agSum.nextPendingInstallment ? toPdfText(formatDateAO(agSum.nextPendingInstallment.dueDate)) : '-',
            toPdfText(AGREEMENT_STATUS_PDF_LABELS[ag.status] || ag.status),
          ];
        }),
        theme: 'grid',
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 7.6 },
        styles: { font: 'helvetica', fontSize: 7.6, cellPadding: 1.9, textColor: [15, 23, 42] },
      });
      currentY = ((doc as any).lastAutoTable?.finalY || currentY + 10) + 5;
    }

    if (dossier.quotas.receipts.length > 0) {
      ensureSpace(16);
      autoTable(doc, {
        startY: currentY,
        margin: { left: 14, right: 14 },
        head: [['Recibo', 'Data', 'Rubrica / Descrição', 'Método', 'Valor', 'Estado']],
        body: dossier.quotas.receipts.slice(0, 50).map((r) => [
          toPdfText(r.receiptNumber),
          toPdfText(formatDateAO(r.paidAt)),
          toPdfText(`${r.feeTitle} (${r.periodLabel})`),
          toPdfText(String(r.paymentMethod || '').replace(/_/g, ' ')),
          toPdfText(formatKz(r.amountPaidInCents)),
          r.isCancelled ? 'Anulado' : 'Confirmado',
        ]),
        theme: 'grid',
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 7.6 },
        styles: { font: 'helvetica', fontSize: 7.6, cellPadding: 1.9, textColor: [15, 23, 42] },
      });
      currentY = ((doc as any).lastAutoTable?.finalY || currentY + 10) + 7;
    } else {
      currentY += 3;
    }
  }

  // Secção 4: Certificados e Documentos Oficiais Emitidos
  const totalDocsAndCerts = dossier.quotas.certificates.length + dossier.quotas.documents.length;
  drawSectionHeading(`4. Certificados e Documentos Oficiais Emitidos (${totalDocsAndCerts})`);
  if (totalDocsAndCerts === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.2);
    doc.setTextColor(100, 116, 139);
    doc.text('Nenhum certificado ou documento oficial emitido individualmente até ao momento.', 14, currentY + 2);
    currentY += 8;
  } else {
    const docRows: string[][] = [
      ...dossier.quotas.certificates.map((c) => [
        toPdfText(c.certificateNumber),
        toPdfText(formatDateAO(c.issuedAt)),
        c.type === 'inscricao' ? 'Certificado de Inscrição' : 'Comprovativo de Reconfirmação',
        toPdfText(c.reconfirmationPeriodLabel || `Ano ${String(c.issuedAt || '').slice(0, 4)}`),
        toPdfText(c.validatedByName || '-'),
      ]),
      ...dossier.quotas.documents.map((d) => [
        toPdfText(d.documentNumber),
        toPdfText(formatDateAO(d.issuedAt)),
        toPdfText(d.title),
        toPdfText(d.documentType),
        toPdfText(d.issuedByName || '-'),
      ]),
    ];
    autoTable(doc, {
      startY: currentY,
      margin: { left: 14, right: 14 },
      head: [['Código / N.º', 'Data', 'Documento / Certificado', 'Tipo', 'Emitido / Validado por']],
      body: docRows,
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 7.6 },
      styles: { font: 'helvetica', fontSize: 7.6, cellPadding: 1.9, textColor: [15, 23, 42] },
    });
    currentY = ((doc as any).lastAutoTable?.finalY || currentY + 12) + 7;
  }

  // Secção 5: Licenças Temporárias e Pausa Automática de Quotas
  const memberLeaves = dossier.temporaryLeaves || [];
  drawSectionHeading(`5. Licenças Temporárias e Pausa de Quotas (${memberLeaves.length})`);
  if (memberLeaves.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.2);
    doc.setTextColor(100, 116, 139);
    doc.text('Sem licenças temporárias registadas até ao momento.', 14, currentY + 2);
    currentY += 8;
  } else {
    autoTable(doc, {
      startY: currentY,
      margin: { left: 14, right: 14 },
      head: [['Código', 'Categoria', 'Período', 'Estado', 'Pausa de Quotas', 'Motivo']],
      body: memberLeaves.map((lv) => [
        toPdfText(lv.id),
        toPdfText(TEMPORARY_LEAVE_CATEGORY_LABELS[lv.category] || lv.category),
        toPdfText(`${formatDateAO(lv.startDate)} a ${formatDateAO(lv.endDate)}`),
        toPdfText(TEMPORARY_LEAVE_STATUS_LABELS[lv.status] || lv.status),
        toPdfText(lv.linkedExemptionId || 'N/A'),
        toPdfText(lv.reason || '-'),
      ]),
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 7.5 },
      styles: { font: 'helvetica', fontSize: 7.4, cellPadding: 1.8, textColor: [15, 23, 42] },
    });
    currentY = ((doc as any).lastAutoTable?.finalY || currentY + 12) + 7;
  }

  // Secção 6: Linha do Tempo Cronológica Completa (ordem cronológica ascendente como Passaporte)
  const chronologicalTimeline = [...dossier.timeline].sort((a, b) => a.date.localeCompare(b.date));
  drawSectionHeading(`6. Linha do Tempo Cronológica do Membro (${chronologicalTimeline.length} registos)`);
  if (chronologicalTimeline.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.2);
    doc.setTextColor(100, 116, 139);
    doc.text('Sem eventos históricos registados.', 14, currentY + 2);
  } else {
    autoTable(doc, {
      startY: currentY,
      margin: { left: 14, right: 14 },
      head: [['Data', 'Área', 'Evento / Marco', 'Detalhes e Responsável']],
      body: chronologicalTimeline.map((ev) => [
        toPdfText(formatDateAO(ev.date)),
        toPdfText(TIMELINE_CATEGORY_LABELS[ev.category] || ev.category),
        toPdfText(ev.title),
        toPdfText(`${ev.description}${ev.actorName ? ` (Resp.: ${ev.actorName})` : ''}`),
      ]),
      theme: 'grid',
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 7.6 },
      columnStyles: {
        0: { cellWidth: 22 },
        1: { cellWidth: 28 },
        2: { cellWidth: 46, fontStyle: 'bold' },
      },
      styles: { font: 'helvetica', fontSize: 7.4, cellPadding: 1.8, textColor: [15, 23, 42] },
    });
  }

  // Rodapé institucional paginado em todas as páginas
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(100, 116, 139);
    doc.text(
      toPdfText(`Passaporte Histórico · ${member.fullName} (${member.manualNumber}) · Emitido por ${issuedByName}`),
      14,
      pageHeight - 8
    );
    doc.text(
      `Página ${i} de ${pageCount}`,
      pageWidth - 14,
      pageHeight - 8,
      { align: 'right' }
    );
  }

  const safeMemberNum = String(member.manualNumber || member.id).replace(/[^A-Za-z0-9_-]/g, '_');
  doc.save(`Passaporte-Historico-${safeMemberNum}.pdf`);
}


