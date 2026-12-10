import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ClubSettings,
  EnrollmentCompletionCertificate,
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

export function downloadProtocolSheetPdf(params: {
  settings: Partial<ClubSettings>;
  request?: MemberEnrollmentRequest;
  registeredMember?: Member;
  linkedProof?: PaymentProofReport;
  receipts?: PaymentReceipt[];
}): void {
  const { settings, request, registeredMember, linkedProof, receipts = [] } = params;
  if (!request && !registeredMember) return;

  const clubName = settings.clubName || "Clube de Embaixadores Pioneiros D'Alvorada";
  const address = settings.address || 'Rua do Grupo Desportivo da Banca, Maianga, Luanda, Angola';
  const phone = settings.phone || '931793101';
  const email = settings.email || 'ebxpioneirosdalvorada2019@hotmail.com';
  const year = settings.currentYear || getAngolaCurrentYear();

  const isEnrollmentMode = Boolean(request && !registeredMember);
  const protocolCode = request?.protocolNumber || registeredMember?.enrollmentProtocol || registeredMember?.manualNumber || registeredMember?.id || 'N/A';
  const manualNumber = registeredMember?.manualNumber || request?.manualNumber || 'A atribuir';
  const fullName = registeredMember?.fullName || request?.fullName || '';
  const birthDate = registeredMember?.birthDate || request?.birthDate || '';
  const gender = registeredMember?.gender || request?.gender || 'M';
  const biNumber = registeredMember?.identityCardNumber || request?.identityCardNumber || '';
  const biExpiry = registeredMember?.identityCardExpiryDate || request?.identityCardExpiryDate || '';
  const memberPhone = registeredMember?.phone || request?.phone || '';
  const memberEmail = registeredMember?.email || request?.email || 'Não informado';
  const memberAddress = registeredMember?.address || request?.address || '';
  const category = registeredMember?.category || request?.category || 'aspirante';
  const unitOrTeam = registeredMember?.unitOrTeam || request?.unitOrTeam || 'Sem Equipa';
  const guardianName = registeredMember?.guardianName || request?.guardianName || 'Não indicado';
  const guardianPhone = registeredMember?.guardianPhone || request?.guardianPhone || '-';
  const emergencyName = registeredMember?.emergencyContact?.name || request?.emergencyContact?.name || '-';
  const emergencyPhone = registeredMember?.emergencyContact?.phone || request?.emergencyContact?.phone || '-';
  const allergies = registeredMember?.allergiesOrMedicalNotes || request?.allergiesOrMedicalNotes || 'Nenhuma';
  const bloodType = registeredMember?.bloodType || request?.bloodType || 'Não informado';
  const acceptedCommitment = Boolean(registeredMember?.acceptedCommitment ?? request?.acceptedCommitment);
  const commitmentDetails = resolveMemberCommitmentDetails(
    birthDate,
    registeredMember?.commitmentType || request?.commitmentType
  );

  const phaseInfo = request ? getEnrollmentPhaseInfo(request.status) : null;
  const statusLabel = registeredMember
    ? `${registeredMember.status.toUpperCase()} (${resolveMemberDocumentationStatus(registeredMember) === 'falta_documento' ? 'Falta de Documento' : 'Regularizado'})`
    : phaseInfo?.label || 'Em Processamento';

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();

  // Cabeçalho
  doc.setFillColor(30, 58, 138);
  doc.rect(0, 0, pageWidth, 27, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text(toPdfText(clubName).toUpperCase(), 14, 10.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(toPdfText(`${address}  |  Tel: ${phone}  |  ${email}`), 14, 16.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(
    isEnrollmentMode
      ? 'FICHA-PROTOCOLO DE INSCRIÇÃO'
      : 'FICHA-PROTOCOLO DE MEMBRO & RECONFIRMAÇÃO',
    14,
    23
  );
  doc.setFontSize(9.5);
  doc.text(toPdfText(`Protocolo: ${protocolCode}`), pageWidth - 14, 23, { align: 'right' });

  // Barra de estado
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, 31, pageWidth - 28, 11, 1.5, 1.5, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(toPdfText(`Titular: ${fullName}   |   Matrícula: ${manualNumber}`), 18, 37.8);
  doc.text(toPdfText(`Estado: ${statusLabel}`), pageWidth - 18, 37.8, { align: 'right' });

  // Tabela de dados
  const rows: Array<[string, string]> = [
    ['Nome Completo', fullName],
    ['Categoria / Equipa', `${CATEGORY_LABELS[category]} / ${unitOrTeam}`],
    ['Data de Nascimento / Sexo', `${birthDate ? formatDateAO(birthDate) : '-'} / ${gender === 'F' ? 'Feminino' : 'Masculino'}`],
    ['Bilhete de Identidade (B.I.)', `${biNumber}${biExpiry ? ` (Validade: ${formatDateAO(biExpiry)})` : ''}`],
    ['Telefone / E-mail', `${memberPhone} / ${memberEmail}`],
    ['Morada / Município', memberAddress],
    ['Encarregado de Educação', `${guardianName}${guardianPhone !== '-' ? ` (${guardianPhone})` : ''}`],
    ['Contacto de Emergência', `${emergencyName}${emergencyPhone !== '-' ? ` (${emergencyPhone})` : ''}`],
    ['Grupo Sanguíneo / Cuidados Médicos', `${bloodType} / ${allergies}`],
  ];

  if (registeredMember?.lastReconfirmedAt) {
    rows.push(['Última Reconfirmação', formatDateTimeAO(registeredMember.lastReconfirmedAt)]);
  }
  if (request?.submittedAt) {
    rows.push(['Submissão da Inscrição', formatDateTimeAO(request.submittedAt)]);
  }

  if (linkedProof) {
    const receiptLabels =
      receipts.length > 0
        ? `Recibo(s): ${receipts.map((r) => r.receiptNumber).join(', ')}`
        : linkedProof.status === 'confirmado'
        ? 'Validado pela Tesouraria'
        : linkedProof.status === 'rejeitado'
        ? 'Rejeitado pela Tesouraria'
        : 'Aguardando Validação da Tesouraria';
    rows.push([
      'Regularização Financeira',
      `${linkedProof.feeTitle} - ${formatKz(linkedProof.amountInCents)} (${receiptLabels})`,
    ]);
  } else if (receipts.length > 0) {
    rows.push([
      'Recibos Confirmados',
      receipts.map((r) => `${r.receiptNumber} (${r.feeTitle} - ${formatKz(r.amountPaidInCents)})`).join('; '),
    ]);
  }

  autoTable(doc, {
    startY: 46,
    margin: { left: 14, right: 14 },
    head: [['Campo Oficial', 'Registo Confirmado no Sistema']],
    body: rows.map(([label, val]) => [toPdfText(label), toPdfText(val)]),
    theme: 'grid',
    headStyles: {
      fillColor: [30, 58, 138],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    columnStyles: {
      0: { cellWidth: 56, fontStyle: 'bold', fillColor: [248, 250, 252] },
    },
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.4,
      textColor: [15, 23, 42],
    },
  });

  let nextY = ((doc as any).lastAutoTable?.finalY || 140) + 6;

  // Bloco de Compromisso Pessoal
  if (nextY < 235) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    const commitmentLines = doc.splitTextToSize(
      toPdfText(commitmentDetails.text),
      pageWidth - 36
    );
    const boxHeight = Math.min(48, 14 + commitmentLines.length * 4);
    doc.roundedRect(14, nextY, pageWidth - 28, boxHeight, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 58, 138);
    doc.text(
      toPdfText(
        `${commitmentDetails.heading} (${acceptedCommitment ? 'ACEITE DIGITALMENTE' : 'COMPROMISSO INSTITUCIONAL'})`
      ),
      18,
      nextY + 5.5
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(51, 65, 85);
    doc.text(commitmentLines.slice(0, 8), 18, nextY + 10.5);
    nextY += boxHeight + 8;
  }

  // Caixa de confirmação de sucesso (sem espaços de assinatura)
  const successHeadline = registeredMember
    ? isEnrollmentMode
      ? 'INSCRIÇÃO CONCLUÍDA COM SUCESSO'
      : 'RECONFIRMAÇÃO CONCLUÍDA COM SUCESSO'
    : 'FICHA DE INSCRIÇÃO SUBMETIDA COM SUCESSO';
  const successBody = registeredMember
    ? isEnrollmentMode
      ? `A inscrição de ${fullName} foi concluída e validada com sucesso no sistema oficial do ${clubName}. Este comprovativo dispensa assinaturas físicas.`
      : `A reconfirmação de ${fullName} foi concluída e validada com sucesso no sistema oficial do ${clubName}. Este comprovativo dispensa assinaturas físicas.`
    : `A solicitação de inscrição de ${fullName} (Protocolo ${protocolCode}) foi registada com sucesso no sistema oficial do ${clubName} e encontra-se em processamento, dispensando assinaturas físicas.`;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const confirmBoxWidth = pageWidth - 28;
  const confirmLines = doc.splitTextToSize(toPdfText(successBody), confirmBoxWidth - 14);
  const confirmBoxHeight = 13 + confirmLines.length * 4.2 + 3;
  let confirmBoxY = Math.max(nextY + 4, 232);
  if (confirmBoxY + confirmBoxHeight > 276) {
    confirmBoxY = Math.max(nextY + 2, 276 - confirmBoxHeight);
  }
  if (confirmBoxY + confirmBoxHeight > 278) {
    doc.addPage();
    confirmBoxY = 20;
  }

  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(16, 185, 129);
  doc.roundedRect(14, confirmBoxY, confirmBoxWidth, confirmBoxHeight, 2, 2, 'FD');

  doc.setTextColor(6, 78, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(toPdfText(successHeadline), pageWidth / 2, confirmBoxY + 7.5, { align: 'center' });

  doc.setTextColor(4, 120, 87);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(confirmLines, pageWidth / 2, confirmBoxY + 13, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    toPdfText(`${clubName}  |  Ano Social ${year}  |  Protocolo ${protocolCode}`),
    pageWidth / 2,
    285,
    { align: 'center' }
  );

  const safeFile = String(protocolCode || manualNumber || 'ficha').replace(/[^A-Za-z0-9_-]/g, '_');
  doc.save(`Ficha-Protocolo-${safeFile}.pdf`);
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
}): void {
  const { certificate, settings, member } = params;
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
  const declarationText = isInscricao
    ? `Certificamos para os devidos efeitos institucionais que o(a) candidato(a) ${certificate.memberName} concluiu com êxito todo o processo de inscrição no ${clubName}, encontrando-se oficialmente registado(a) com a matrícula ${certificate.memberManualNumber}.`
    : `Certificamos para os devidos efeitos institucionais que o(a) membro ${certificate.memberName} concluiu com êxito a sua reconfirmação no ${clubName}${certificate.reconfirmationPeriodLabel ? ` (${certificate.reconfirmationPeriodLabel})` : ''}, mantendo o seu vínculo ativo com a matrícula ${certificate.memberManualNumber}.`;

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

  const validatorRoleLabel = certificate.validatedByRole
    ? VALIDATOR_ROLE_LABELS[certificate.validatedByRole] || certificate.validatedByRole
    : undefined;
  const validatorDisplay = certificate.validatedByName
    ? `${certificate.validatedByName}${validatorRoleLabel ? ` (${validatorRoleLabel})` : ''}`
    : 'Sistema Oficial do Clube';

  const unitDisplay = member?.unitOrTeam || certificate.unitOrTeam || 'Sem Equipa';
  const birthDisplay = member?.birthDate || certificate.birthDate;

  const rows: Array<[string, string]> = [
    ['Número do Comprovativo', certificate.certificateNumber],
    ['Tipo de Processo', certificate.title],
    ['Nome Completo do Membro', certificate.memberName],
    ['Nº de Matrícula Oficial', certificate.memberManualNumber],
    ['Bilhete de Identidade (B.I.)', certificate.identityCardNumber],
    ...(birthDisplay ? [['Data de Nascimento', formatDateAO(birthDisplay)] as [string, string]] : []),
    ['Categoria / Equipa', `${CATEGORY_LABELS[certificate.category] || certificate.category} / ${unitDisplay}`],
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
  rows.push(['Data e Hora da Conclusão', formatDateTimeAO(certificate.issuedAt)]);
  rows.push(['Validado por', validatorDisplay]);
  if (certificate.notes) {
    rows.push(['Observações Oficiais', certificate.notes]);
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

  const finalY = ((doc as any).lastAutoTable?.finalY || tableStartY + 80) + 10;

  // Caixa oficial de confirmação de sucesso (sem espaços de assinatura)
  const successTitle = isInscricao
    ? 'INSCRIÇÃO CONCLUÍDA COM SUCESSO'
    : 'RECONFIRMAÇÃO CONCLUÍDA COM SUCESSO';
  const successMessage = isInscricao
    ? `Parabéns! A inscrição de ${certificate.memberName} foi concluída e validada com sucesso no sistema oficial do ${clubName}. Este documento digital comprova a admissão ativa sem necessidade de assinatura física.`
    : `A reconfirmação de ${certificate.memberName} foi concluída e validada com sucesso no sistema oficial do ${clubName}. Este documento digital comprova a continuidade do vínculo ativo sem necessidade de assinatura física.`;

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

  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(16, 185, 129);
  doc.roundedRect(14, boxY, boxWidth, boxHeight, 2.5, 2.5, 'FD');

  doc.setTextColor(6, 78, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(toPdfText(successTitle), pageWidth / 2, boxY + 8, { align: 'center' });

  doc.setTextColor(4, 120, 87);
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

