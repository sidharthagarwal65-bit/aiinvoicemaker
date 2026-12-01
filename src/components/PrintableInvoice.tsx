import React from 'react';
import { GstDocument, StoreProfile } from '../types/gst';
import { formatINR, numberToIndianWords } from '../utils/gstMath';

interface PrintableInvoiceProps {
  doc: GstDocument;
  store: StoreProfile;
}

export function PrintableInvoice({ doc, store }: PrintableInvoiceProps) {
  const isPurchase = doc.document_type === 'PURCHASE_BILL';
  const isInterState = doc.invoice_meta.tax_type === 'INTER_STATE_IGST';

  const title =
    doc.document_type === 'PURCHASE_BILL'
      ? 'PURCHASE BILL RECORD'
      : doc.document_type === 'COUNTER_ESTIMATE'
        ? 'COUNTER ESTIMATE / BILL'
        : 'TAX INVOICE';

  return (
    <div className="hidden print-only text-black bg-white text-xs leading-normal">
      <div className="border border-black p-4 space-y-4">
        <div className="text-center border-b border-black pb-3">
          <div className="text-sm font-bold tracking-wide uppercase">{title}</div>
          <div className="text-lg font-bold mt-1">
            {isPurchase ? doc.party_details.name : store.business_name}
          </div>
          {!isPurchase && <div className="text-xs">{store.address}</div>}
          <div className="text-xs font-mono mt-0.5">
            GSTIN: {isPurchase ? doc.party_details.gstin || 'Unregistered' : store.gstin || 'Unregistered'} |
            State: {isPurchase ? `${doc.party_details.state} (${doc.party_details.state_code})` : `${store.state} (${store.state_code})`}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 border-b border-black pb-3">
          <div>
            <div className="font-bold">{isPurchase ? 'Billed To (Buyer):' : 'Billed To (Party):'}</div>
            <div className="font-semibold mt-0.5">
              {isPurchase ? store.business_name : doc.party_details.name}
            </div>
            <div>
              State: {isPurchase ? `${store.state} (${store.state_code})` : `${doc.party_details.state} (${doc.party_details.state_code})`}
            </div>
            <div className="font-mono">
              GSTIN: {isPurchase ? store.gstin : doc.party_details.gstin || 'Unregistered / Cash'}
            </div>
          </div>

          <div className="text-right space-y-0.5">
            <div>
              <span className="font-bold">Invoice No: </span>
              <span className="font-mono">{doc.invoice_meta.invoice_number}</span>
            </div>
            <div>
              <span className="font-bold">Invoice Date: </span>
              <span className="font-mono">{doc.invoice_meta.invoice_date}</span>
            </div>
            <div>
              <span className="font-bold">Tax Mode: </span>
              <span>{isInterState ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}</span>
            </div>
          </div>
        </div>

        <table className="w-full border-collapse border border-black text-[11px]">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-black p-1.5 text-left">#</th>
              <th className="border border-black p-1.5 text-left">Description of Goods</th>
              <th className="border border-black p-1.5 text-left">HSN</th>
              <th className="border border-black p-1.5 text-right">Qty</th>
              <th className="border border-black p-1.5 text-right">Rate (₹)</th>
              <th className="border border-black p-1.5 text-right">Taxable (₹)</th>
              <th className="border border-black p-1.5 text-right">GST %</th>
              <th className="border border-black p-1.5 text-right">Tax (₹)</th>
              <th className="border border-black p-1.5 text-right">Total (₹)</th>
            </tr>
          </thead>
          <tbody>
            {doc.line_items.map((item, idx) => (
              <tr key={idx}>
                <td className="border border-black p-1.5 font-mono">{idx + 1}</td>
                <td className="border border-black p-1.5">{item.item_name}</td>
                <td className="border border-black p-1.5 font-mono">{item.hsn_code}</td>
                <td className="border border-black p-1.5 text-right font-mono">
                  {item.quantity} {item.unit}
                </td>
                <td className="border border-black p-1.5 text-right font-mono">
                  {item.unit_price.toFixed(2)}
                </td>
                <td className="border border-black p-1.5 text-right font-mono">
                  {item.taxable_value.toFixed(2)}
                </td>
                <td className="border border-black p-1.5 text-right font-mono">
                  {item.gst_rate_percent}%
                </td>
                <td className="border border-black p-1.5 text-right font-mono">
                  {(isInterState ? item.igst_amount : item.cgst_amount + item.sgst_amount).toFixed(2)}
                </td>
                <td className="border border-black p-1.5 text-right font-mono font-semibold">
                  {item.line_total.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="grid grid-cols-2 gap-4 pt-1">
          <div className="border border-black p-2.5">
            <div className="font-bold">Amount Chargeable (in words):</div>
            <div className="mt-1">{numberToIndianWords(doc.totals.grand_total)}</div>
          </div>
          <div className="border border-black p-2.5 space-y-1 font-mono">
            <div className="flex justify-between">
              <span>Total Taxable Value</span>
              <span>{formatINR(doc.totals.total_taxable_value)}</span>
            </div>
            {!isInterState ? (
              <>
                <div className="flex justify-between">
                  <span>Total CGST</span>
                  <span>{formatINR(doc.totals.total_cgst)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Total SGST</span>
                  <span>{formatINR(doc.totals.total_sgst)}</span>
                </div>
              </>
            ) : (
              <div className="flex justify-between">
                <span>Total IGST</span>
                <span>{formatINR(doc.totals.total_igst)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Round Off</span>
              <span>{doc.totals.round_off.toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-bold text-sm border-t border-black pt-1">
              <span>Grand Total</span>
              <span>{formatINR(doc.totals.grand_total)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
