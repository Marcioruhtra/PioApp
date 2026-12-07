/**
 * Validação Prévia de Qualidade e Legibilidade dos Anexos
 * Analisa resolução, contraste, exposição, nitidez (desfoque), integridade de PDFs e tamanho
 * antes de aceitar ou enviar documentos (B.I., Fotografia, Comprovativos de Pagamento e Documentos).
 */

import { AttachmentQualityStatus } from '../types';
import { formatAttachmentSize, MAX_UPLOAD_FILE_BYTES } from './fileUpload';

export type AttachmentSlot = 'bi' | 'foto' | 'comprovativo' | 'documento';

export interface ImageQualityMetrics {
  width: number;
  height: number;
  fileSizeBytes: number;
  meanLuma: number; // 0..255
  lumaStdDev: number; // 0..128
  sharpnessScore: number; // gradiente médio de nitidez (Laplaciano/diferenças vizinhas)
  clippedDarkRatio: number; // 0..1 proporção de píxeis < 20
  clippedBrightRatio: number; // 0..1 proporção de píxeis > 248
}

export interface AttachmentQualityCheckItem {
  code: string;
  label: string;
  passed: boolean;
  severity: 'ok' | 'warning' | 'error';
  detail: string;
}

export interface AttachmentQualityReport {
  status: AttachmentQualityStatus;
  score: number; // 0..100
  slot: AttachmentSlot;
  fileName: string;
  fileKind: 'image' | 'pdf' | 'document';
  fileSizeBytes: number;
  dimensions?: { width: number; height: number };
  checks: AttachmentQualityCheckItem[];
  summaryMessage: string;
  blockingReason?: string;
  warnings: string[];
}

export const MIN_EMPTY_FILE_BYTES = 1024; // 1 KB

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function getSlotLabel(slot: AttachmentSlot): string {
  switch (slot) {
    case 'bi':
      return 'Bilhete de Identidade (B.I.)';
    case 'foto':
      return 'Fotografia tipo passe';
    case 'comprovativo':
      return 'Comprovativo de pagamento';
    default:
      return 'Documento anexo';
  }
}

/**
 * Avaliação pura e determinística das métricas de qualidade de uma imagem.
 */
export function evaluateImageQualityMetrics(
  metrics: ImageQualityMetrics,
  slot: AttachmentSlot,
  fileName: string
): AttachmentQualityReport {
  const checks: AttachmentQualityCheckItem[] = [];
  const warnings: string[] = [];
  let blockingReason: string | undefined;
  let score = 100;

  const {
    width,
    height,
    fileSizeBytes,
    meanLuma,
    lumaStdDev,
    sharpnessScore,
    clippedDarkRatio,
    clippedBrightRatio,
  } = metrics;

  const slotLabel = getSlotLabel(slot);

  // 1. Tamanho e integridade do ficheiro
  if (!Number.isFinite(fileSizeBytes) || fileSizeBytes < MIN_EMPTY_FILE_BYTES) {
    const reason = `O ficheiro "${fileName}" parece estar vazio ou corrompido (menos de 1 KB).`;
    checks.push({
      code: 'file_size',
      label: 'Integridade do ficheiro',
      passed: false,
      severity: 'error',
      detail: reason,
    });
    blockingReason = blockingReason || reason;
    score -= 60;
  } else if (fileSizeBytes > MAX_UPLOAD_FILE_BYTES) {
    const reason = `O ficheiro excede o limite máximo de 2 MB (${formatAttachmentSize(fileSizeBytes)}).`;
    checks.push({
      code: 'file_size',
      label: 'Tamanho máximo (2 MB)',
      passed: false,
      severity: 'error',
      detail: reason,
    });
    blockingReason = blockingReason || reason;
    score -= 50;
  } else {
    checks.push({
      code: 'file_size',
      label: 'Tamanho adequado',
      passed: true,
      severity: 'ok',
      detail: formatAttachmentSize(fileSizeBytes),
    });
  }

  // 2. Resolução mínima e proporção
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const minRequiredShort = slot === 'foto' ? 150 : 180;
  const minRequiredLong = slot === 'foto' ? 150 : 300;
  const recommendedLong = slot === 'foto' ? 320 : 650;

  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    const reason = `Não foi possível ler as dimensões da imagem "${fileName}".`;
    checks.push({
      code: 'resolution',
      label: 'Resolução da imagem',
      passed: false,
      severity: 'error',
      detail: reason,
    });
    blockingReason = blockingReason || reason;
    score -= 50;
  } else if (minDim < minRequiredShort || maxDim < minRequiredLong) {
    const reason = `Resolução demasiado baixa (${width}×${height} px) para ${slotLabel}. Envie uma imagem com pelo menos ${minRequiredLong} px no lado maior.`;
    checks.push({
      code: 'resolution',
      label: 'Resolução mínima',
      passed: false,
      severity: 'error',
      detail: reason,
    });
    blockingReason = blockingReason || reason;
    score -= 45;
  } else if (maxDim < recommendedLong) {
    const msg = `Resolução moderada (${width}×${height} px). Recomendamos ≥ ${recommendedLong} px para maior nitidez.`;
    checks.push({
      code: 'resolution',
      label: 'Resolução recomendada',
      passed: true,
      severity: 'warning',
      detail: msg,
    });
    warnings.push(msg);
    score -= 12;
  } else {
    checks.push({
      code: 'resolution',
      label: 'Resolução nítida',
      passed: true,
      severity: 'ok',
      detail: `${width}×${height} px`,
    });
  }

  if (slot === 'foto' && width > 0 && height > 0) {
    const aspect = width / height;
    if (aspect > 2.2 || aspect < 0.45) {
      const msg = `Proporção incomum (${width}×${height} px) para Fotografia tipo passe; prefira enquadramento vertical ou quadrado.`;
      checks.push({
        code: 'aspect_ratio',
        label: 'Enquadramento',
        passed: true,
        severity: 'warning',
        detail: msg,
      });
      warnings.push(msg);
      score -= 10;
    }
  }

  // 3. Contraste / Página em branco / Cor sólida
  if (lumaStdDev < 8) {
    const reason = `A imagem "${fileName}" aparenta estar em branco, totalmente escura ou sem conteúdo visível (contraste muito baixo).`;
    checks.push({
      code: 'contrast',
      label: 'Conteúdo e contraste',
      passed: false,
      severity: 'error',
      detail: reason,
    });
    blockingReason = blockingReason || reason;
    score -= 50;
  } else if (lumaStdDev < 22) {
    const msg = 'Baixo contraste detetado; confirme na pré-visualização se os dados estão visíveis.';
    checks.push({
      code: 'contrast',
      label: 'Contraste moderado',
      passed: true,
      severity: 'warning',
      detail: msg,
    });
    warnings.push(msg);
    score -= 14;
  } else {
    checks.push({
      code: 'contrast',
      label: 'Bom contraste',
      passed: true,
      severity: 'ok',
      detail: 'Texto/imagem bem destacado',
    });
  }

  // 4. Iluminação e exposição
  if (meanLuma < 28 && clippedDarkRatio > 0.78) {
    const reason = 'Imagem excessivamente escura. Repita a fotografia num ambiente mais iluminado.';
    checks.push({
      code: 'exposure',
      label: 'Iluminação',
      passed: false,
      severity: 'error',
      detail: reason,
    });
    blockingReason = blockingReason || reason;
    score -= 40;
  } else if (meanLuma < 55) {
    const msg = 'Imagem ligeiramente escura; pode dificultar a leitura na análise.';
    checks.push({
      code: 'exposure',
      label: 'Iluminação reduzida',
      passed: true,
      severity: 'warning',
      detail: msg,
    });
    warnings.push(msg);
    score -= 12;
  } else if (meanLuma > 240 && clippedBrightRatio > 0.8 && lumaStdDev < 24) {
    const msg = 'Imagem muito clara ou com reflexo excessivo de flash; confirme a legibilidade.';
    checks.push({
      code: 'exposure',
      label: 'Excesso de brilho',
      passed: true,
      severity: 'warning',
      detail: msg,
    });
    warnings.push(msg);
    score -= 12;
  } else {
    checks.push({
      code: 'exposure',
      label: 'Iluminação equilibrada',
      passed: true,
      severity: 'ok',
      detail: 'Brilho adequado',
    });
  }

  // 5. Nitidez / Desfoque
  if (sharpnessScore < 2.2) {
    const reason =
      'Imagem muito desfocada ou tremida. Tire uma nova fotografia com a câmara firme e focada.';
    checks.push({
      code: 'sharpness',
      label: 'Nitidez / Foco',
      passed: false,
      severity: 'error',
      detail: reason,
    });
    blockingReason = blockingReason || reason;
    score -= 40;
  } else if (sharpnessScore < 5.5) {
    const msg = 'Nitidez reduzida; verifique na pré-visualização se não está tremida.';
    checks.push({
      code: 'sharpness',
      label: 'Nitidez moderada',
      passed: true,
      severity: 'warning',
      detail: msg,
    });
    warnings.push(msg);
    score -= 12;
  } else {
    checks.push({
      code: 'sharpness',
      label: 'Nitidez adequada',
      passed: true,
      severity: 'ok',
      detail: 'Contornos e detalhes focados',
    });
  }

  const finalScore = clampScore(score);
  const status: AttachmentQualityStatus = blockingReason
    ? 'rejeitado'
    : warnings.length > 0
    ? 'aviso'
    : 'aprovado';

  const summaryMessage =
    status === 'rejeitado'
      ? blockingReason!
      : status === 'aviso'
      ? `Aceite com ${warnings.length} alerta(s) de qualidade (${width}×${height} px · ${finalScore}/100)`
      : `Qualidade verificada e legível (${width}×${height} px · ${finalScore}/100)`;

  return {
    status,
    score: finalScore,
    slot,
    fileName,
    fileKind: 'image',
    fileSizeBytes,
    dimensions: { width, height },
    checks,
    summaryMessage,
    blockingReason,
    warnings,
  };
}

/**
 * Avaliação pura de qualidade/integridade para anexos PDF e documentos não-imagem.
 */
export function evaluateNonImageAttachmentQuality(
  params: {
    fileName: string;
    mimeType?: string;
    fileSizeBytes: number;
    hasValidPdfHeader?: boolean;
  },
  slot: AttachmentSlot
): AttachmentQualityReport {
  const { fileName, mimeType = '', fileSizeBytes, hasValidPdfHeader } = params;
  const isPdf =
    mimeType === 'application/pdf' || fileName.trim().toLowerCase().endsWith('.pdf');
  const checks: AttachmentQualityCheckItem[] = [];
  const warnings: string[] = [];
  let blockingReason: string | undefined;
  let score = 100;

  if (!Number.isFinite(fileSizeBytes) || fileSizeBytes < MIN_EMPTY_FILE_BYTES) {
    const reason = `O ficheiro "${fileName}" está vazio ou corrompido (menos de 1 KB).`;
    checks.push({
      code: 'file_size',
      label: 'Integridade do ficheiro',
      passed: false,
      severity: 'error',
      detail: reason,
    });
    blockingReason = reason;
    score -= 60;
  } else if (fileSizeBytes > MAX_UPLOAD_FILE_BYTES) {
    const reason = `O ficheiro excede o limite máximo de 2 MB (${formatAttachmentSize(fileSizeBytes)}).`;
    checks.push({
      code: 'file_size',
      label: 'Tamanho máximo (2 MB)',
      passed: false,
      severity: 'error',
      detail: reason,
    });
    blockingReason = reason;
    score -= 50;
  } else {
    checks.push({
      code: 'file_size',
      label: 'Tamanho adequado',
      passed: true,
      severity: 'ok',
      detail: formatAttachmentSize(fileSizeBytes),
    });
  }

  if (isPdf) {
    if (hasValidPdfHeader === false) {
      const reason = `O ficheiro "${fileName}" não possui assinatura PDF válida (%PDF-) e pode estar corrompido.`;
      checks.push({
        code: 'pdf_signature',
        label: 'Assinatura PDF íntegra',
        passed: false,
        severity: 'error',
        detail: reason,
      });
      blockingReason = blockingReason || reason;
      score -= 50;
    } else {
      checks.push({
        code: 'pdf_signature',
        label: 'Estrutura PDF válida',
        passed: true,
        severity: 'ok',
        detail: 'Cabeçalho %PDF verificado',
      });
      if (fileSizeBytes >= MIN_EMPTY_FILE_BYTES && fileSizeBytes < 6 * 1024) {
        const msg =
          'PDF muito leve (inferior a 6 KB); confirme na pré-visualização se todas as páginas contêm os dados.';
        checks.push({
          code: 'pdf_density',
          label: 'Conteúdo do PDF',
          passed: true,
          severity: 'warning',
          detail: msg,
        });
        warnings.push(msg);
        score -= 10;
      }
    }
  } else {
    checks.push({
      code: 'doc_format',
      label: 'Formato de documento',
      passed: true,
      severity: 'ok',
      detail: formatAttachmentSize(fileSizeBytes),
    });
  }

  const finalScore = clampScore(score);
  const status: AttachmentQualityStatus = blockingReason
    ? 'rejeitado'
    : warnings.length > 0
    ? 'aviso'
    : 'aprovado';

  const summaryMessage =
    status === 'rejeitado'
      ? blockingReason!
      : status === 'aviso'
      ? `Documento aceite com alerta (${formatAttachmentSize(fileSizeBytes)} · ${finalScore}/100)`
      : `${isPdf ? 'PDF' : 'Documento'} verificado e íntegro (${formatAttachmentSize(fileSizeBytes)} · ${finalScore}/100)`;

  return {
    status,
    score: finalScore,
    slot,
    fileName,
    fileKind: isPdf ? 'pdf' : 'document',
    fileSizeBytes,
    checks,
    summaryMessage,
    blockingReason,
    warnings,
  };
}

function readFileTextSlice(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve('');
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.readAsText(blob);
  });
}

function computeCanvasMetrics(img: HTMLImageElement): Omit<ImageQualityMetrics, 'fileSizeBytes'> {
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;

  const sampleMax = 280;
  let sampleW = width;
  let sampleH = height;
  if (sampleW > sampleH && sampleW > sampleMax) {
    sampleH = Math.max(8, Math.round((sampleH * sampleMax) / sampleW));
    sampleW = sampleMax;
  } else if (sampleH >= sampleW && sampleH > sampleMax) {
    sampleW = Math.max(8, Math.round((sampleW * sampleMax) / sampleH));
    sampleH = sampleMax;
  }

  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      width,
      height,
      meanLuma: 128,
      lumaStdDev: 40,
      sharpnessScore: 10,
      clippedDarkRatio: 0,
      clippedBrightRatio: 0,
    };
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sampleW, sampleH);
  ctx.drawImage(img, 0, 0, sampleW, sampleH);

  const imgData = ctx.getImageData(0, 0, sampleW, sampleH);
  const data = imgData.data;
  const totalPixels = sampleW * sampleH;
  const lumas = new Float32Array(totalPixels);

  let sumLuma = 0;
  let darkCount = 0;
  let brightCount = 0;

  for (let i = 0; i < totalPixels; i++) {
    const offset = i * 4;
    const y = 0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2];
    lumas[i] = y;
    sumLuma += y;
    if (y < 20) darkCount++;
    if (y > 248) brightCount++;
  }

  const meanLuma = sumLuma / totalPixels;
  let sumSqDiff = 0;
  for (let i = 0; i < totalPixels; i++) {
    const d = lumas[i] - meanLuma;
    sumSqDiff += d * d;
  }
  const lumaStdDev = Math.sqrt(sumSqDiff / totalPixels);

  // Energia média de gradiente local (Laplaciano discreto) para medir nitidez
  let edgeSum = 0;
  let edgeCount = 0;
  for (let y = 1; y < sampleH - 1; y++) {
    const row = y * sampleW;
    for (let x = 1; x < sampleW - 1; x++) {
      const idx = row + x;
      const lap = Math.abs(
        4 * lumas[idx] -
          lumas[idx - 1] -
          lumas[idx + 1] -
          lumas[idx - sampleW] -
          lumas[idx + sampleW]
      );
      edgeSum += lap;
      edgeCount++;
    }
  }
  const sharpnessScore = edgeCount > 0 ? edgeSum / edgeCount : 10;

  return {
    width,
    height,
    meanLuma,
    lumaStdDev,
    sharpnessScore,
    clippedDarkRatio: darkCount / totalPixels,
    clippedBrightRatio: brightCount / totalPixels,
  };
}

/**
 * Executa a inspeção prévia de qualidade num `File` selecionado pelo utilizador no navegador.
 */
export async function analyzeFileQuality(
  file: File,
  slot: AttachmentSlot
): Promise<AttachmentQualityReport> {
  if (file.size < MIN_EMPTY_FILE_BYTES || file.size > MAX_UPLOAD_FILE_BYTES) {
    return evaluateNonImageAttachmentQuality(
      {
        fileName: file.name,
        mimeType: file.type,
        fileSizeBytes: file.size,
      },
      slot
    );
  }

  const isImage = file.type.startsWith('image/');
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (isPdf) {
    const headText = await readFileTextSlice(file.slice(0, 16));
    const hasValidPdfHeader = headText.includes('%PDF-');
    return evaluateNonImageAttachmentQuality(
      {
        fileName: file.name,
        mimeType: file.type,
        fileSizeBytes: file.size,
        hasValidPdfHeader,
      },
      slot
    );
  }

  if (isImage) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onerror = () => {
        resolve({
          status: 'rejeitado',
          score: 0,
          slot,
          fileName: file.name,
          fileKind: 'image',
          fileSizeBytes: file.size,
          checks: [
            {
              code: 'read_error',
              label: 'Leitura da imagem',
              passed: false,
              severity: 'error',
              detail: 'Não foi possível ler o ficheiro de imagem.',
            },
          ],
          summaryMessage: 'Não foi possível ler o ficheiro de imagem.',
          blockingReason: 'Não foi possível ler o ficheiro de imagem.',
          warnings: [],
        });
      };
      reader.onload = (e) => {
        const img = new Image();
        img.onerror = () => {
          resolve({
            status: 'rejeitado',
            score: 0,
            slot,
            fileName: file.name,
            fileKind: 'image',
            fileSizeBytes: file.size,
            checks: [
              {
                code: 'image_decode',
                label: 'Formato de imagem',
                passed: false,
                severity: 'error',
                detail: 'O ficheiro selecionado não é uma imagem válida ou está corrompido.',
              },
            ],
            summaryMessage: 'Imagem inválida ou corrompida.',
            blockingReason: 'O ficheiro selecionado não é uma imagem válida ou está corrompido.',
            warnings: [],
          });
        };
        img.onload = () => {
          try {
            const metrics = computeCanvasMetrics(img);
            resolve(
              evaluateImageQualityMetrics(
                {
                  ...metrics,
                  fileSizeBytes: file.size,
                },
                slot,
                file.name
              )
            );
          } catch {
            resolve(
              evaluateNonImageAttachmentQuality(
                {
                  fileName: file.name,
                  mimeType: file.type,
                  fileSizeBytes: file.size,
                },
                slot
              )
            );
          }
        };
        img.src = e.target?.result as string;
      };
      reader.readAsDataURL(file);
    });
  }

  return evaluateNonImageAttachmentQuality(
    {
      fileName: file.name,
      mimeType: file.type,
      fileSizeBytes: file.size,
    },
    slot
  );
}
