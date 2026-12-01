import React, { useMemo, useState } from 'react';
import { Search, Trash2, ExternalLink, FileSpreadsheet } from 'lucide-react';
import { DocumentType, SavedVoucher } from '../types/gst';
import { formatINR } from '../utils/gstMath';

interface VoucherRegisterViewProps {
  vouchers: SavedVoucher[];
  onOpenVoucher: (voucher: SavedVoucher) => void;
  onDeleteVoucher: (id: string) => void;
  onStartNewScan: () => void;
}

const DOC_TYPE_LABEL: Record<DocumentType, string> = {
  SALES_INVOICE: 'Sales Invoice',
  PURCHASE_BILL: 'Purchase Bill',
  COUNTER_ESTIMATE: 'Counter Estimate',
};

export function VoucherRegisterView({
  vouchers,
  onOpenVoucher,
  onDeleteVoucher,
  onStartNewScan,
}: VoucherRegisterViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | DocumentType>('ALL');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vouchers.filter((v) => {
      if (typeFilter !== 'ALL' && v.document.document_type !== typeFilter) return false;
      if (!q) return true;
      return (
        v.document.party_details.name.toLowerCase().includes(q) ||
        v.document.invoice_meta.invoice_number.toLowerCase().includes(q) ||
        (v.document.party_details.gstin ?? '').toLowerCase().includes(q)
      );
    });
  }, [vouchers, searchQuery, typeFilter]);

  const summary = useMemo(() => {
    return filtered.reduce(
      (acc, v) => {
        acc.taxable += v.document.totals.total_taxable_value;
        acc.tax +=
          v.document.totals.total_cgst +
          v.document.totals.total_sgst +
          v.document.totals.total_igst;
        acc.grand += v.document.totals.grand_total;
        return acc;
      },
      { taxable: 0, tax: 0, grand: 0 }
    );
  }, [filtered]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Taxable Turnover (Filtered)</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {formatINR(summary.taxable)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Total GST (CGST + SGST + IGST)</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {formatINR(summary.tax)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Grand Invoice Value</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-teal-800">
            {formatINR(summary.grand)}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search party name, invoice no., or GSTIN..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:bg-white focus:border-teal-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto">
            {(
              [
                ['ALL', 'All Vouchers'],
                ['SALES_INVOICE', 'Sales'],
                ['PURCHASE_BILL', 'Purchase'],
                ['COUNTER_ESTIMATE', 'Estimates'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTypeFilter(key)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <div className="mx-auto w-10 h-10 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 mb-3">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              {vouchers.length === 0 ? 'No saved GST vouchers yet' : 'No matching vouchers found'}
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {vouchers.length === 0
                ? 'Scan a retail counter photo, handwritten slip, or supplier invoice and save it to your local register for TallyPrime export.'
                : 'Adjust your search query or voucher type filter to view saved records.'}
            </p>
            {vouchers.length === 0 && (
              <button
                type="button"
                onClick={onStartNewScan}
                className="mt-4 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 whitespace-nowrap"
              >
                Scan First Document
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Invoice No.</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Party &amp; GSTIN</th>
                  <th className="py-2.5 px-3 text-right">Items</th>
                  <th className="py-2.5 px-3 text-right">Taxable (₹)</th>
                  <th className="py-2.5 px-3 text-right">GST (₹)</th>
                  <th className="py-2.5 px-4 text-right">Grand Total (₹)</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filtered.map((entry) => {
                  const totalTax =
                    entry.document.totals.total_cgst +
                    entry.document.totals.total_sgst +
                    entry.document.totals.total_igst;
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {entry.document.invoice_meta.invoice_number}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {entry.document.invoice_meta.invoice_date}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        {DOC_TYPE_LABEL[entry.document.document_type]}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900">
                          {entry.document.party_details.name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {entry.document.party_details.gstin || 'Unregistered / Cash'} ·{' '}
                          {entry.document.party_details.state} ({entry.document.party_details.state_code})
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {entry.document.line_items.length}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {entry.document.totals.total_taxable_value.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {totalTax.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatINR(entry.document.totals.grand_total)}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenVoucher(entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-300 rounded text-slate-700 hover:bg-slate-100"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Open</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteVoucher(entry.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                            title="Delete saved voucher"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
