import React from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, FileCheck2 } from 'lucide-react';
import {
  JuniorEmittedDocument,
  TRAINING_CLUB_NAME,
  formatTrainingDateTime,
} from '../../data/juniorTrainingFixtures';

interface JuniorDocumentPreviewProps {
  document: JuniorEmittedDocument;
  onClose: () => void;
}

export const JuniorDocumentPreview: React.FC<JuniorDocumentPreviewProps> = ({
  document: docItem,
  onClose,
}) => {
  const modal = (
    <div className="print-modal-wrapper fixed inset-0 z-[70] flex items-start justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-xs overflow-y-auto print:p-0 print:bg-white print:block">
      <div className="printable-document-modal w-full max-w-3xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden my-4 print:border-none print:shadow-none print:m-0 print:rounded-none print:max-w-none">
        {/* Barra superior de controlo (oculta na impressão) */}
        <div className="px-4 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2 min-w-0">
            <FileCheck2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">{docItem.title}</p>
              <p className="text-[11px] text-slate-400 font-mono tabular-nums truncate">
                {docItem.number} · Modelo de Formação Prática
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir / Gerar PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar pré-visualização"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Folha A4 imprimível */}
        <div className="print-paper-surface bg-white text-slate-900 p-6 sm:p-10 space-y-6">
          {/* Cabeçalho institucional */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-900 pb-4">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/assets/aistudio/logo.png"
                alt="Emblema"
                className="w-12 h-12 object-contain shrink-0"
              />
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                  {TRAINING_CLUB_NAME}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">{docItem.subtitle}</p>
                <p className="text-[11px] font-semibold text-amber-800 mt-1">
                  Exemplo de formação — documento sem valor oficial nem contabilidade real
                </p>
              </div>
            </div>
            <div className="sm:text-right shrink-0 text-xs font-mono tabular-nums space-y-0.5">
              <div className="font-bold text-slate-900">{docItem.number}</div>
              <div className="text-[11px] text-slate-500">{docItem.kindLabel}</div>
              <div className="text-[11px] text-slate-500">
                {formatTrainingDateTime(docItem.issuedAt)}
              </div>
            </div>
          </div>

          {/* Título principal */}
          <div>
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">{docItem.title}</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Emitido por {docItem.issuedBy} · {docItem.roleLabel}
            </p>
          </div>

          {/* Campos de resumo */}
          {docItem.highlights.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 border-t border-b border-slate-200 py-4 text-xs">
              {docItem.highlights.map((item, idx) => (
                <div key={idx} className="flex justify-between gap-4 border-b border-slate-100 pb-1.5 last:border-b-0">
                  <span className="text-slate-500 shrink-0">{item.label}</span>
                  <span className="font-semibold text-slate-900 text-right font-mono tabular-nums">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Corpo textual */}
          {docItem.bodyLines && docItem.bodyLines.length > 0 && (
            <div className="space-y-2 text-xs text-slate-800 leading-relaxed whitespace-pre-line">
              {docItem.bodyLines.map((line, idx) => (
                <p key={idx}>{line}</p>
              ))}
            </div>
          )}

          {/* Tabela de detalhe */}
          {docItem.table && docItem.table.rows.length > 0 && (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    {docItem.table.headers.map((header, idx) => (
                      <th key={idx} className="py-2 px-3 font-semibold text-slate-700">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {docItem.table.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className={`py-2 px-3 text-slate-800 ${cIdx === row.length - 1 ? 'font-mono tabular-nums' : ''}`}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {docItem.footerNote && (
            <p className="text-[11px] text-slate-500 italic">{docItem.footerNote}</p>
          )}

          {/* Assinaturas */}
          <div className="pt-10 grid grid-cols-2 gap-8 sm:gap-14 max-w-xl mx-auto">
            <div className="text-center">
              <div className="border-t border-slate-400 pt-1.5 text-xs font-semibold text-slate-800">
                {docItem.signatureLeft}
              </div>
              <div className="text-[11px] text-slate-500">{docItem.issuedBy}</div>
            </div>
            <div className="text-center">
              <div className="border-t border-slate-400 pt-1.5 text-xs font-semibold text-slate-800">
                {docItem.signatureRight}
              </div>
              <div className="text-[11px] text-slate-500">Supervisão de Formação</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modal, document.body);
  }
  return modal;
};
