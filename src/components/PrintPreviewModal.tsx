import React, { useState } from 'react';
import { X, Download, Printer } from 'lucide-react';
import { GstDocument, StoreProfile } from '../types/gst';
import { InvoiceSheetContent, PrintLayoutMode } from './PrintableInvoice';
import {
  downloadA4TaxInvoicePdf,
  downloadSimpleBillPdf,
  downloadThermalPosPdf,
} from '../utils/invoicePdf';

interface PrintPreviewModalProps {
  doc: GstDocument;
  store: StoreProfile;
  mode: PrintLayoutMode;
  onModeChange: (mode: PrintLayoutMode) => void;
  onClose: () => void;
}

export function PrintPreviewModal({
  doc,
  store,
  mode,
  onModeChange,
  onClose,
}: PrintPreviewModalProps) {
  const [printNotice, setPrintNotice] = useState<string | null>(null);

  const handleDownloadPdf = () => {
    if (mode === 'thermal') {
      downloadThermalPosPdf(doc, store);
    } else if (mode === 'simple') {
      downloadSimpleBillPdf(doc, store);
    } else {
      downloadA4TaxInvoicePdf(doc, store);
    }
  };

  const handleBrowserPrint = () => {
    setPrintNotice(
      'Print dialog requested. If your browser blocks printing inside an embedded preview, use "Download PDF" to save and print the bill.'
    );
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-3 sm:p-6 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Invoice Print and PDF Preview"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Bill Print &amp; PDF Preview
            </h2>
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
              <button
                type="button"
                onClick={() => onModeChange('simple')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  mode === 'simple'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Simple Bill
              </button>
              <button
                type="button"
                onClick={() => onModeChange('a4')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  mode === 'a4'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                GST / Tally A4
              </button>
              <button
                type="button"
                onClick={() => onModeChange('thermal')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  mode === 'thermal'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                80mm Thermal POS
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={handleBrowserPrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Now</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-200/60"
              aria-label="Close preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {printNotice && (
          <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-900">
            {printNotice}
          </div>
        )}

        <div className="flex-1 overflow-auto p-4 sm:p-6 bg-slate-200/60">
          <div className="bg-white p-4 sm:p-6 border border-slate-300 mx-auto max-w-[820px]">
            <InvoiceSheetContent doc={doc} store={store} mode={mode} />
          </div>
        </div>
      </div>
    </div>
  );
}
