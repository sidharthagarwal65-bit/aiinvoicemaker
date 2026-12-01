import React, { useState } from 'react';
import { Copy, Check, Download, FileSpreadsheet, FileText } from 'lucide-react';
import { GstDocument, StoreProfile, TallyPrimeMapping } from '../types/gst';
import {
  buildTallyDoubleEntryRows,
  buildVoucherNarration,
  formatINR,
  generateGstrCsv,
  generateTallyPrimeXML,
  numberToIndianWords,
  round2,
} from '../utils/gstMath';
import { downloadA4TaxInvoicePdf, downloadTallyVoucherPdf } from '../utils/invoicePdf';

interface TallyPrimeViewProps {
  doc: GstDocument;
  storeProfile: StoreProfile;
  onChange: (updated: GstDocument) => void;
}

type TallySubView = 'item_invoice' | 'accounting_dr_cr' | 'xml_import';

export function TallyPrimeView({ doc, storeProfile, onChange }: TallyPrimeViewProps) {
  const [subView, setSubView] = useState<TallySubView>('item_invoice');
  const [copiedXml, setCopiedXml] = useState(false);
  const [includeMasters, setIncludeMasters] = useState(false);

  const isPurchase = doc.tally_prime_mapping.voucher_type === 'Purchase';
  const isInterState = doc.invoice_meta.tax_type === 'INTER_STATE_IGST';
  const xmlOutput = generateTallyPrimeXML(doc, storeProfile, includeMasters);
  const ledgerRows = buildTallyDoubleEntryRows(doc);
  const totalDr = round2(ledgerRows.reduce((s, r) => s + r.debit, 0));
  const totalCr = round2(ledgerRows.reduce((s, r) => s + r.credit, 0));
  const narration = buildVoucherNarration(doc);

  const updateMapping = (field: keyof TallyPrimeMapping, value: string) => {
    onChange({
      ...doc,
      tally_prime_mapping: {
        ...doc.tally_prime_mapping,
        [field]: value,
      },
    });
  };

  const handleCopyXml = async () => {
    await navigator.clipboard.writeText(xmlOutput);
    setCopiedXml(true);
    setTimeout(() => setCopiedXml(false), 2000);
  };

  const handleDownloadXml = () => {
    const blob = new Blob([xmlOutput], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.invoice_meta.invoice_number.replace(/[^a-zA-Z0-9_-]/g, '_')}_TallyPrime.xml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsv = () => {
    const csv = generateGstrCsv(doc, storeProfile);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.invoice_meta.invoice_number.replace(/[^a-zA-Z0-9_-]/g, '_')}_GSTR_Tally.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Primary TallyPrime Download & Export Action Strip */}
      <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
          {(
            [
              ['item_invoice', 'Tally Item Invoice'],
              ['accounting_dr_cr', 'Dr / Cr Ledger View'],
              ['xml_import', 'Tally XML Import'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubView(key)}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                subView === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => downloadA4TaxInvoicePdf(doc, storeProfile)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Tally Invoice (PDF)</span>
          </button>
          <button
            type="button"
            onClick={() => downloadTallyVoucherPdf(doc, storeProfile)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-md hover:bg-slate-100 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Voucher PDF</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-md hover:bg-slate-100 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel CSV</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadXml}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Tally .xml</span>
          </button>
        </div>
      </div>

      {subView === 'item_invoice' && (
        <div className="border border-slate-300 rounded-md overflow-hidden bg-[#FEFDF8]">
          {/* TallyPrime Authentic Voucher Header Bar */}
          <div className="px-4 py-2 bg-[#004D40] text-white flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3">
              <span className="font-display font-bold bg-[#00695C] px-2.5 py-0.5 rounded">
                {doc.tally_prime_mapping.voucher_type}
              </span>
              <span className="font-mono font-semibold">
                No. {doc.invoice_meta.invoice_number}
              </span>
            </div>
            <div className="font-mono tabular-nums text-teal-100">
              {storeProfile.business_name} · {doc.invoice_meta.invoice_date}
            </div>
          </div>

          {/* TallyPrime Party & Ledger Header */}
          <div className="p-4 border-b border-slate-300 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-[#FAF8EE]">
            <div className="space-y-1.5">
              <div className="flex items-baseline gap-2">
                <span className="text-slate-600 w-32 shrink-0">Party A/c name :</span>
                <span className="font-semibold text-slate-900">
                  {doc.tally_prime_mapping.party_ledger_name}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-slate-600 w-32 shrink-0">
                  {isPurchase ? 'Purchase ledger :' : 'Sales ledger :'}
                </span>
                <span className="font-semibold text-slate-900">
                  {doc.tally_prime_mapping.accounting_ledger}
                </span>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-baseline gap-2">
                <span className="text-slate-600 w-32 shrink-0">Party GSTIN :</span>
                <span className="font-mono text-slate-900">
                  {doc.party_details.gstin || 'Unregistered / Consumer'}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-slate-600 w-32 shrink-0">Place of Supply :</span>
                <span className="text-slate-900">
                  {doc.party_details.state} ({doc.party_details.state_code}) ·{' '}
                  {isInterState ? 'IGST' : 'CGST + SGST'}
                </span>
              </div>
            </div>
          </div>

          {/* TallyPrime Item Invoice Grid */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-300 bg-[#F3EFE0] text-[11px] font-semibold text-slate-700">
                  <th className="py-2 px-4">Name of Item / Ledger</th>
                  <th className="py-2 px-3 text-center">HSN/SAC</th>
                  <th className="py-2 px-3 text-right">Quantity</th>
                  <th className="py-2 px-3 text-right">Rate</th>
                  <th className="py-2 px-2 text-center">per</th>
                  <th className="py-2 px-3 text-right">Disc.</th>
                  <th className="py-2 px-4 text-right">Amount (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {doc.line_items.map((item, idx) => (
                  <tr key={idx} className="hover:bg-amber-50/40">
                    <td className="py-2 px-4 font-medium text-slate-900">
                      {item.item_name}
                      <span className="ml-2 text-[11px] font-mono text-slate-500">
                        (GST {item.gst_rate_percent}%)
                      </span>
                    </td>
                    <td className="py-2 px-3 text-center font-mono tabular-nums text-slate-600">
                      {item.hsn_code}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900">
                      {item.unit_price.toFixed(2)}
                    </td>
                    <td className="py-2 px-2 text-center font-mono text-slate-600">{item.unit}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                      {item.discount_amount > 0 ? item.discount_amount.toFixed(2) : '-'}
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {item.taxable_value.toFixed(2)}
                    </td>
                  </tr>
                ))}

                {/* Tax & Round Off Ledgers directly inside Item Invoice */}
                {!isInterState ? (
                  <>
                    {doc.totals.total_cgst > 0 && (
                      <tr className="bg-[#FAF8EE]">
                        <td className="py-2 px-4 font-semibold italic text-slate-800" colSpan={6}>
                          {doc.tally_prime_mapping.cgst_ledger}
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {doc.totals.total_cgst.toFixed(2)}
                        </td>
                      </tr>
                    )}
                    {doc.totals.total_sgst > 0 && (
                      <tr className="bg-[#FAF8EE]">
                        <td className="py-2 px-4 font-semibold italic text-slate-800" colSpan={6}>
                          {doc.tally_prime_mapping.sgst_ledger}
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {doc.totals.total_sgst.toFixed(2)}
                        </td>
                      </tr>
                    )}
                  </>
                ) : (
                  doc.totals.total_igst > 0 && (
                    <tr className="bg-[#FAF8EE]">
                      <td className="py-2 px-4 font-semibold italic text-slate-800" colSpan={6}>
                        {doc.tally_prime_mapping.igst_ledger}
                      </td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {doc.totals.total_igst.toFixed(2)}
                      </td>
                    </tr>
                  )
                )}

                {Math.abs(doc.totals.round_off) > 0 && (
                  <tr className="bg-[#FAF8EE]">
                    <td className="py-2 px-4 italic text-slate-700" colSpan={6}>
                      Round Off
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-800">
                      {doc.totals.round_off >= 0 ? '' : '-'}
                      {Math.abs(doc.totals.round_off).toFixed(2)}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-400 bg-[#F3EFE0] font-bold text-xs">
                  <td className="py-2.5 px-4 text-slate-900" colSpan={6}>
                    Total Invoice Value · {numberToIndianWords(doc.totals.grand_total)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-sm text-teal-900">
                    {formatINR(doc.totals.grand_total)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="px-4 py-2.5 border-t border-slate-300 bg-[#FAF8EE] text-xs flex items-baseline gap-2">
            <span className="font-semibold text-slate-700 shrink-0">Narration:</span>
            <span className="text-slate-700">{narration}</span>
          </div>
        </div>
      )}

      {subView === 'accounting_dr_cr' && (
        <div className="border border-slate-200 rounded-md overflow-hidden">
          <div className="px-4 py-2.5 bg-teal-800 text-white flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3">
              <span className="font-display font-bold tracking-wide uppercase">
                {doc.tally_prime_mapping.voucher_type} Voucher (Double-Entry)
              </span>
              <span className="font-mono">No. {doc.invoice_meta.invoice_number}</span>
            </div>
            <div className="font-mono text-teal-100 tabular-nums">
              {storeProfile.business_name} · {doc.invoice_meta.invoice_date}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2 px-4">Particulars (Ledger Account)</th>
                  <th className="py-2 px-3">Under Group</th>
                  <th className="py-2 px-3 text-right w-[130px]">Debit (₹)</th>
                  <th className="py-2 px-4 text-right w-[130px]">Credit (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {ledgerRows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    <td className="py-2 px-4 font-medium text-slate-900">{row.particulars}</td>
                    <td className="py-2 px-3 text-slate-500">{row.subtext || '-'}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900">
                      {row.debit > 0 ? formatINR(row.debit) : ''}
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-900">
                      {row.credit > 0 ? formatINR(row.credit) : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold text-xs">
                  <td className="py-2 px-4 text-slate-800" colSpan={2}>
                    Voucher Total (Dr = Cr Balanced)
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900">
                    {formatINR(totalDr)}
                  </td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-900">
                    {formatINR(totalCr)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {subView === 'xml_import' && (
        <div className="space-y-3">
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 space-y-1.5">
            <div className="font-semibold text-slate-900">
              How to import directly into TallyPrime
            </div>
            <p>
              1. Click <span className="font-semibold">Tally .xml</span> above to download the
              voucher file. 2. Open TallyPrime and go to{' '}
              <span className="font-mono font-medium">
                Alt+O (Import) &gt; Transactions &gt; XML
              </span>{' '}
              and select the downloaded file.
            </p>
            <label className="inline-flex items-center gap-2 pt-1 text-xs text-slate-800 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeMasters}
                onChange={(e) => setIncludeMasters(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span>
                Also include new Party, Ledger &amp; StockItem Master definitions (only check if
                these ledgers/items do not exist yet in your Tally company)
              </span>
            </label>
          </div>

          <div className="border border-slate-200 rounded-md overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                TallyPrime XML Import File Preview
              </span>
              <button
                type="button"
                onClick={handleCopyXml}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
              >
                {copiedXml ? (
                  <Check className="w-3.5 h-3.5 text-green-700" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedXml ? 'Copied XML' : 'Copy XML'}</span>
              </button>
            </div>
            <pre className="p-4 bg-slate-900 text-slate-100 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-[300px]">
              <code>{xmlOutput}</code>
            </pre>
          </div>
        </div>
      )}

      {/* Editable Tally Ledger Names */}
      <div className="p-4 bg-slate-50/70 border border-slate-200 rounded-md space-y-3">
        <div>
          <h3 className="text-xs font-semibold text-slate-900">TallyPrime Ledger Mapping</h3>
          <p className="text-[11px] text-slate-500">
            Customize ledger names to match your TallyPrime Chart of Accounts
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Voucher Type
            </label>
            <select
              value={doc.tally_prime_mapping.voucher_type}
              onChange={(e) => updateMapping('voucher_type', e.target.value)}
              className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900"
            >
              <option value="Sales">Sales</option>
              <option value="Purchase">Purchase</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Party Ledger Name
            </label>
            <input
              type="text"
              value={doc.tally_prime_mapping.party_ledger_name}
              onChange={(e) => updateMapping('party_ledger_name', e.target.value)}
              className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Default Accounting Ledger
            </label>
            <input
              type="text"
              value={doc.tally_prime_mapping.accounting_ledger}
              onChange={(e) => updateMapping('accounting_ledger', e.target.value)}
              className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              CGST Ledger
            </label>
            <input
              type="text"
              value={doc.tally_prime_mapping.cgst_ledger}
              onChange={(e) => updateMapping('cgst_ledger', e.target.value)}
              className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              SGST Ledger
            </label>
            <input
              type="text"
              value={doc.tally_prime_mapping.sgst_ledger}
              onChange={(e) => updateMapping('sgst_ledger', e.target.value)}
              className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              IGST Ledger
            </label>
            <input
              type="text"
              value={doc.tally_prime_mapping.igst_ledger}
              onChange={(e) => updateMapping('igst_ledger', e.target.value)}
              className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
