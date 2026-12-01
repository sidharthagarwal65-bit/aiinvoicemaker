import React from 'react';
import { GstDocument, StoreProfile } from '../types/gst';
import { computeHsnSummary, formatINR, numberToIndianWords, round2 } from '../utils/gstMath';

export type PrintLayoutMode = 'simple' | 'a4' | 'thermal';

interface PrintableInvoiceProps {
  doc: GstDocument;
  store: StoreProfile;
  mode?: PrintLayoutMode;
}

export function InvoiceSheetContent({ doc, store, mode = 'a4' }: PrintableInvoiceProps) {
  const isPurchase = doc.document_type === 'PURCHASE_BILL';
  const isInterState = doc.invoice_meta.tax_type === 'INTER_STATE_IGST';
  const hsnSummary = computeHsnSummary(doc);
  const totalTax = round2(doc.totals.total_cgst + doc.totals.total_sgst + doc.totals.total_igst);
  const totalQty = round2(doc.line_items.reduce((s, i) => s + i.quantity, 0));

  const heading =
    doc.document_type === 'PURCHASE_BILL'
      ? 'Tax Invoice (Purchase Record)'
      : doc.document_type === 'COUNTER_ESTIMATE'
        ? 'Counter Estimate / Bill'
        : 'Tax Invoice';

  const supplierName = isPurchase ? doc.party_details.name : store.business_name;
  const supplierAddress = isPurchase
    ? `${doc.party_details.state} (State Code: ${doc.party_details.state_code})`
    : store.address;
  const supplierGstin = isPurchase
    ? doc.party_details.gstin || 'Unregistered'
    : store.gstin || 'Unregistered';
  const supplierState = isPurchase
    ? `${doc.party_details.state}, Code : ${doc.party_details.state_code}`
    : `${store.state}, Code : ${store.state_code}`;

  const buyerName = isPurchase ? store.business_name : doc.party_details.name;
  const buyerGstin = isPurchase
    ? store.gstin || 'Unregistered'
    : doc.party_details.gstin || 'Unregistered / Cash';
  const buyerState = isPurchase
    ? `${store.state}, Code : ${store.state_code}`
    : `${doc.party_details.state}, Code : ${doc.party_details.state_code}`;

  if (mode === 'simple') {
    return (
      <div className="w-full max-w-[680px] mx-auto bg-white text-slate-900 p-4 sm:p-6 text-xs leading-relaxed">
        <div className="text-center border-b border-slate-300 pb-3">
          <div className="font-display font-bold text-lg text-slate-900">{supplierName}</div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            {supplierAddress}
            {!isPurchase && store.phone ? ` · Ph: ${store.phone}` : ''}
          </div>
          <div className="mt-2 font-semibold uppercase tracking-wide text-xs text-teal-800">
            Retail Bill / Cash Memo
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 py-3 border-b border-slate-200 text-xs">
          <div>
            <span className="text-slate-500">Customer / Party: </span>
            <span className="font-semibold text-slate-900">{buyerName}</span>
          </div>
          <div className="font-mono text-[11px] text-slate-700">
            Bill No: <span className="font-semibold">{doc.invoice_meta.invoice_number}</span> · Date:{' '}
            <span className="font-semibold">{doc.invoice_meta.invoice_date}</span>
          </div>
        </div>

        <table className="w-full border-collapse my-3 text-xs">
          <thead>
            <tr className="border-b-2 border-slate-300 bg-slate-50 text-[11px] font-semibold text-slate-700">
              <th className="py-2 px-2 text-center w-8">#</th>
              <th className="py-2 px-2 text-left">Item Description</th>
              <th className="py-2 px-2 text-right w-20">Qty</th>
              <th className="py-2 px-2 text-right w-24">Rate (₹)</th>
              <th className="py-2 px-2 text-right w-28">Amount (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {doc.line_items.map((item, idx) => (
              <tr key={idx}>
                <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-500">
                  {idx + 1}
                </td>
                <td className="py-2 px-2 font-medium text-slate-900">{item.item_name}</td>
                <td className="py-2 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                  {item.quantity} {item.unit}
                </td>
                <td className="py-2 px-2 text-right font-mono tabular-nums">
                  {item.unit_price.toFixed(2)}
                </td>
                <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold">
                  {item.line_total.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="border-t border-slate-300 pt-3 flex flex-col sm:flex-row justify-between gap-4">
          <div className="text-[11px] text-slate-600 space-y-1">
            <div>
              <span className="font-semibold text-slate-800">Amount in Words:</span>{' '}
              {numberToIndianWords(doc.totals.grand_total)}
            </div>
            {store.upi_id && (
              <div className="font-mono text-slate-700">UPI ID: {store.upi_id}</div>
            )}
          </div>

          <div className="w-full sm:w-56 space-y-1 text-xs">
            {totalTax > 0 && (
              <>
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">
                    {formatINR(doc.totals.total_taxable_value)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>GST Total</span>
                  <span className="font-mono tabular-nums">{formatINR(totalTax)}</span>
                </div>
              </>
            )}
            {Math.abs(doc.totals.round_off) > 0 && (
              <div className="flex justify-between text-slate-500">
                <span>Round Off</span>
                <span className="font-mono tabular-nums">{doc.totals.round_off.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-sm border-t border-slate-300 pt-1.5 text-slate-900">
              <span>Grand Total</span>
              <span className="font-mono tabular-nums">{formatINR(doc.totals.grand_total)}</span>
            </div>
          </div>
        </div>

        <div className="text-center text-[10px] text-slate-500 mt-6 pt-3 border-t border-slate-200">
          Thank you for your business!
        </div>
      </div>
    );
  }

  if (mode === 'thermal') {
    return (
      <div className="w-[310px] mx-auto bg-white text-black border border-slate-300 p-4 font-mono text-[11px] leading-snug">
        <div className="text-center border-b border-dashed border-black pb-2">
          <div className="font-bold text-sm uppercase">{store.business_name}</div>
          <div className="text-[10px] mt-0.5">{store.address}</div>
          <div className="text-[10px] mt-0.5">GSTIN: {store.gstin || 'Unregistered'}</div>
          {store.phone && <div className="text-[10px]">Ph: {store.phone}</div>}
          <div className="font-bold text-xs mt-1.5 uppercase">{heading}</div>
        </div>

        <div className="py-2 border-b border-dashed border-black space-y-0.5 text-[10px]">
          <div className="flex justify-between">
            <span>Bill No: {doc.invoice_meta.invoice_number}</span>
            <span>Dt: {doc.invoice_meta.invoice_date}</span>
          </div>
          <div>Party: {buyerName}</div>
          {doc.party_details.gstin && <div>Party GSTIN: {doc.party_details.gstin}</div>}
        </div>

        <table className="w-full text-[10px] border-b border-dashed border-black my-2">
          <thead>
            <tr className="border-b border-dashed border-black">
              <th className="text-left py-1">Item</th>
              <th className="text-right py-1">Qty</th>
              <th className="text-right py-1">Rate</th>
              <th className="text-right py-1">Amt</th>
            </tr>
          </thead>
          <tbody>
            {doc.line_items.map((item, idx) => (
              <tr key={idx}>
                <td className="py-1 pr-1">
                  <div>{item.item_name}</div>
                  <div className="text-[9px] text-slate-600">
                    HSN {item.hsn_code} · GST {item.gst_rate_percent}%
                  </div>
                </td>
                <td className="py-1 text-right align-top whitespace-nowrap">
                  {item.quantity} {item.unit}
                </td>
                <td className="py-1 text-right align-top">{item.unit_price.toFixed(2)}</td>
                <td className="py-1 text-right align-top font-semibold">
                  {item.line_total.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="space-y-1 text-[10px] border-b border-dashed border-black pb-2">
          <div className="flex justify-between">
            <span>Taxable Value</span>
            <span>{formatINR(doc.totals.total_taxable_value)}</span>
          </div>
          {!isInterState ? (
            <>
              <div className="flex justify-between">
                <span>CGST</span>
                <span>{formatINR(doc.totals.total_cgst)}</span>
              </div>
              <div className="flex justify-between">
                <span>SGST</span>
                <span>{formatINR(doc.totals.total_sgst)}</span>
              </div>
            </>
          ) : (
            <div className="flex justify-between">
              <span>IGST</span>
              <span>{formatINR(doc.totals.total_igst)}</span>
            </div>
          )}
          {Math.abs(doc.totals.round_off) > 0 && (
            <div className="flex justify-between">
              <span>Round Off</span>
              <span>{doc.totals.round_off.toFixed(2)}</span>
            </div>
          )}
        </div>

        <div className="flex justify-between font-bold text-xs py-2 border-b border-dashed border-black">
          <span>NET PAYABLE</span>
          <span>{formatINR(doc.totals.grand_total)}</span>
        </div>

        <div className="text-center text-[10px] pt-2 space-y-0.5">
          {store.upi_id && <div>UPI ID: {store.upi_id}</div>}
          <div>Thank you for your business!</div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[780px] mx-auto bg-white text-black text-[11px] leading-snug">
      <div className="flex items-baseline justify-between mb-1">
        <span className="w-32" />
        <h2 className="text-sm font-bold text-center">{heading}</h2>
        <span className="text-[10px] italic text-slate-600 w-32 text-right">
          (ORIGINAL FOR RECIPIENT)
        </span>
      </div>

      <div className="border border-black">
        {/* TallyPrime Authentic 2-Column Top Grid */}
        <div className="grid grid-cols-2 border-b border-black">
          <div className="border-r border-black flex flex-col">
            <div className="p-2 border-b border-black space-y-0.5">
              <div className="font-bold text-[13px]">{supplierName}</div>
              <div className="text-[10.5px]">{supplierAddress}</div>
              <div className="font-mono text-[10.5px]">GSTIN/UIN: {supplierGstin}</div>
              <div>State Name : {supplierState}</div>
              {!isPurchase && (store.phone || store.email) && (
                <div className="text-[10px] text-slate-700">
                  {[store.phone && `Contact: ${store.phone}`, store.email]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
            </div>

            <div className="p-2 space-y-0.5 flex-1">
              <div className="text-[10px] text-slate-600">
                {isPurchase ? 'Buyer (Your Store)' : 'Buyer (Bill to)'}
              </div>
              <div className="font-bold text-[12px]">{buyerName}</div>
              <div className="font-mono text-[10.5px]">GSTIN/UIN : {buyerGstin}</div>
              <div>State Name : {buyerState}</div>
              <div>Place of Supply : {doc.party_details.state}</div>
            </div>
          </div>

          <div className="flex flex-col">
            <div className="grid grid-cols-2 border-b border-black">
              <div className="p-2 border-r border-black">
                <div className="text-[10px] text-slate-600">Invoice No.</div>
                <div className="font-mono font-bold">{doc.invoice_meta.invoice_number}</div>
              </div>
              <div className="p-2">
                <div className="text-[10px] text-slate-600">Dated</div>
                <div className="font-mono font-bold">{doc.invoice_meta.invoice_date}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 border-b border-black">
              <div className="p-2 border-r border-black">
                <div className="text-[10px] text-slate-600">Voucher Type</div>
                <div className="font-semibold">{doc.tally_prime_mapping.voucher_type}</div>
              </div>
              <div className="p-2">
                <div className="text-[10px] text-slate-600">Mode/Terms of Payment</div>
                <div className="font-semibold">
                  {doc.party_details.name === 'Cash Customer' ? 'Cash / UPI' : 'Credit / Regular'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 border-b border-black">
              <div className="p-2 border-r border-black">
                <div className="text-[10px] text-slate-600">Party Ledger A/c</div>
                <div className="font-semibold truncate">
                  {doc.tally_prime_mapping.party_ledger_name}
                </div>
              </div>
              <div className="p-2">
                <div className="text-[10px] text-slate-600">Tax Regime</div>
                <div className="font-semibold">
                  {isInterState ? 'IGST (Inter-State)' : 'CGST + SGST'}
                </div>
              </div>
            </div>

            <div className="p-2 flex-1">
              <div className="text-[10px] text-slate-600">Accounting Ledger</div>
              <div className="font-semibold">{doc.tally_prime_mapping.accounting_ledger}</div>
            </div>
          </div>
        </div>

        {/* TallyPrime Particulars Table with Inline Tax Rows */}
        <table className="w-full border-collapse border-b border-black text-[11px]">
          <thead>
            <tr className="bg-slate-100 border-b border-black">
              <th className="border-r border-black p-1.5 text-center w-8">Sl</th>
              <th className="border-r border-black p-1.5 text-left">Description of Goods</th>
              <th className="border-r border-black p-1.5 text-center">HSN/SAC</th>
              <th className="border-r border-black p-1.5 text-center">GST</th>
              <th className="border-r border-black p-1.5 text-right">Quantity</th>
              <th className="border-r border-black p-1.5 text-right">Rate</th>
              <th className="border-r border-black p-1.5 text-center">per</th>
              <th className="border-r border-black p-1.5 text-right">Disc.</th>
              <th className="p-1.5 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {doc.line_items.map((item, idx) => (
              <tr key={idx} className="border-b border-slate-200">
                <td className="border-r border-black p-1.5 text-center font-mono tabular-nums">
                  {idx + 1}
                </td>
                <td className="border-r border-black p-1.5 font-semibold">{item.item_name}</td>
                <td className="border-r border-black p-1.5 text-center font-mono tabular-nums">
                  {item.hsn_code}
                </td>
                <td className="border-r border-black p-1.5 text-center font-mono tabular-nums">
                  {item.gst_rate_percent}%
                </td>
                <td className="border-r border-black p-1.5 text-right font-mono tabular-nums whitespace-nowrap">
                  {item.quantity} {item.unit}
                </td>
                <td className="border-r border-black p-1.5 text-right font-mono tabular-nums">
                  {item.unit_price.toFixed(2)}
                </td>
                <td className="border-r border-black p-1.5 text-center font-mono">
                  {item.unit}
                </td>
                <td className="border-r border-black p-1.5 text-right font-mono tabular-nums">
                  {item.discount_amount > 0 ? item.discount_amount.toFixed(2) : '-'}
                </td>
                <td className="p-1.5 text-right font-mono tabular-nums font-semibold">
                  {item.taxable_value.toFixed(2)}
                </td>
              </tr>
            ))}

            {!isInterState ? (
              <>
                {doc.totals.total_cgst > 0 && (
                  <tr className="border-b border-slate-200">
                    <td className="border-r border-black p-1" />
                    <td className="border-r border-black p-1.5 text-right font-semibold italic">
                      {doc.tally_prime_mapping.cgst_ledger}
                    </td>
                    <td className="border-r border-black p-1" />
                    <td className="border-r border-black p-1" />
                    <td className="border-r border-black p-1" />
                    <td className="border-r border-black p-1" />
                    <td className="border-r border-black p-1" />
                    <td className="border-r border-black p-1" />
                    <td className="p-1.5 text-right font-mono tabular-nums font-semibold">
                      {doc.totals.total_cgst.toFixed(2)}
                    </td>
                  </tr>
                )}
                {doc.totals.total_sgst > 0 && (
                  <tr className="border-b border-slate-200">
                    <td className="border-r border-black p-1" />
                    <td className="border-r border-black p-1.5 text-right font-semibold italic">
                      {doc.tally_prime_mapping.sgst_ledger}
                    </td>
                    <td className="border-r border-black p-1" />
                    <td className="border-r border-black p-1" />
                    <td className="border-r border-black p-1" />
                    <td className="border-r border-black p-1" />
                    <td className="border-r border-black p-1" />
                    <td className="border-r border-black p-1" />
                    <td className="p-1.5 text-right font-mono tabular-nums font-semibold">
                      {doc.totals.total_sgst.toFixed(2)}
                    </td>
                  </tr>
                )}
              </>
            ) : (
              doc.totals.total_igst > 0 && (
                <tr className="border-b border-slate-200">
                  <td className="border-r border-black p-1" />
                  <td className="border-r border-black p-1.5 text-right font-semibold italic">
                    {doc.tally_prime_mapping.igst_ledger}
                  </td>
                  <td className="border-r border-black p-1" />
                  <td className="border-r border-black p-1" />
                  <td className="border-r border-black p-1" />
                  <td className="border-r border-black p-1" />
                  <td className="border-r border-black p-1" />
                  <td className="border-r border-black p-1" />
                  <td className="p-1.5 text-right font-mono tabular-nums font-semibold">
                    {doc.totals.total_igst.toFixed(2)}
                  </td>
                </tr>
              )
            )}

            {Math.abs(doc.totals.round_off) > 0 && (
              <tr className="border-b border-slate-200">
                <td className="border-r border-black p-1" />
                <td className="border-r border-black p-1.5 text-right italic">Round Off</td>
                <td className="border-r border-black p-1" />
                <td className="border-r border-black p-1" />
                <td className="border-r border-black p-1" />
                <td className="border-r border-black p-1" />
                <td className="border-r border-black p-1" />
                <td className="border-r border-black p-1" />
                <td className="p-1.5 text-right font-mono tabular-nums">
                  {doc.totals.round_off >= 0 ? '' : '-'}
                  {Math.abs(doc.totals.round_off).toFixed(2)}
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="border-t border-black bg-slate-50 font-bold">
              <td className="border-r border-black p-1.5" />
              <td className="border-r border-black p-1.5 text-right">Total</td>
              <td className="border-r border-black p-1.5" />
              <td className="border-r border-black p-1.5" />
              <td className="border-r border-black p-1.5 text-right font-mono tabular-nums">
                {totalQty} Nos
              </td>
              <td className="border-r border-black p-1.5" />
              <td className="border-r border-black p-1.5" />
              <td className="border-r border-black p-1.5" />
              <td className="p-1.5 text-right font-mono tabular-nums text-xs">
                {formatINR(doc.totals.grand_total)}
              </td>
            </tr>
          </tfoot>
        </table>

        {/* Amount in words */}
        <div className="p-2 border-b border-black flex items-start justify-between gap-4">
          <div>
            <div className="text-[10px] text-slate-600">Amount Chargeable (in words)</div>
            <div className="font-bold">{numberToIndianWords(doc.totals.grand_total)}</div>
          </div>
          <div className="text-[10px] text-slate-600 shrink-0">E. &amp; O.E</div>
        </div>

        {/* HSN-wise Tax Analysis Table */}
        {hsnSummary.length > 0 && (
          <table className="w-full border-collapse border-b border-black text-[10px]">
            <thead>
              <tr className="bg-slate-100 border-b border-black">
                <th className="border-r border-black p-1 text-left">HSN/SAC</th>
                <th className="border-r border-black p-1 text-right">Taxable Value</th>
                {!isInterState ? (
                  <>
                    <th className="border-r border-black p-1 text-right">Central Tax %</th>
                    <th className="border-r border-black p-1 text-right">Central Tax Amt</th>
                    <th className="border-r border-black p-1 text-right">State Tax %</th>
                    <th className="border-r border-black p-1 text-right">State Tax Amt</th>
                  </>
                ) : (
                  <>
                    <th className="border-r border-black p-1 text-right">Integrated Tax %</th>
                    <th className="border-r border-black p-1 text-right">Integrated Tax Amt</th>
                  </>
                )}
                <th className="p-1 text-right">Total Tax Amt</th>
              </tr>
            </thead>
            <tbody>
              {hsnSummary.map((row, idx) => (
                <tr key={idx} className="border-b border-slate-200">
                  <td className="border-r border-black p-1 font-mono tabular-nums">
                    {row.hsn_code}
                  </td>
                  <td className="border-r border-black p-1 text-right font-mono tabular-nums">
                    {row.taxable_value.toFixed(2)}
                  </td>
                  {!isInterState ? (
                    <>
                      <td className="border-r border-black p-1 text-right font-mono tabular-nums">
                        {row.cgst_rate}%
                      </td>
                      <td className="border-r border-black p-1 text-right font-mono tabular-nums">
                        {row.cgst_amount.toFixed(2)}
                      </td>
                      <td className="border-r border-black p-1 text-right font-mono tabular-nums">
                        {row.sgst_rate}%
                      </td>
                      <td className="border-r border-black p-1 text-right font-mono tabular-nums">
                        {row.sgst_amount.toFixed(2)}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="border-r border-black p-1 text-right font-mono tabular-nums">
                        {row.igst_rate}%
                      </td>
                      <td className="border-r border-black p-1 text-right font-mono tabular-nums">
                        {row.igst_amount.toFixed(2)}
                      </td>
                    </>
                  )}
                  <td className="p-1 text-right font-mono tabular-nums font-semibold">
                    {row.total_tax.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-black bg-slate-50 font-bold font-mono tabular-nums">
                <td className="border-r border-black p-1">Total</td>
                <td className="border-r border-black p-1 text-right">
                  {doc.totals.total_taxable_value.toFixed(2)}
                </td>
                {!isInterState ? (
                  <>
                    <td className="border-r border-black p-1" />
                    <td className="border-r border-black p-1 text-right">
                      {doc.totals.total_cgst.toFixed(2)}
                    </td>
                    <td className="border-r border-black p-1" />
                    <td className="border-r border-black p-1 text-right">
                      {doc.totals.total_sgst.toFixed(2)}
                    </td>
                  </>
                ) : (
                  <>
                    <td className="border-r border-black p-1" />
                    <td className="border-r border-black p-1 text-right">
                      {doc.totals.total_igst.toFixed(2)}
                    </td>
                  </>
                )}
                <td className="p-1 text-right">{totalTax.toFixed(2)}</td>
              </tr>
            </tfoot>
          </table>
        )}

        {/* Tax Amount in Words */}
        <div className="p-2 border-b border-black">
          <span className="text-[10px] text-slate-600">Tax Amount (in words) : </span>
          <span className="font-bold">{numberToIndianWords(totalTax)}</span>
        </div>

        {/* Bank Details, Declaration & Signatory */}
        <div className="grid grid-cols-2">
          <div className="p-2.5 border-r border-black space-y-1">
            <div className="font-bold text-[10px]">Company&apos;s Bank Details</div>
            {(store.bank_name || store.account_number) && (
              <div className="font-mono text-[10px] space-y-0.5">
                <div>Bank Name : {store.bank_name || '-'}</div>
                <div>A/c No. : {store.account_number || '-'}</div>
                <div>
                  Branch &amp; IFS Code : {store.ifsc_code || '-'}
                  {store.upi_id ? ` · UPI: ${store.upi_id}` : ''}
                </div>
              </div>
            )}
            <div className="font-bold text-[10px] pt-1">Declaration</div>
            <div className="text-[9.5px] text-slate-700">
              We declare that this invoice shows the actual price of the goods described and that
              all particulars are true and correct.
            </div>
          </div>

          <div className="p-2.5 flex flex-col justify-between text-right">
            <div className="font-bold">for {supplierName}</div>
            <div className="pt-10 text-[10px] font-semibold">Authorised Signatory</div>
          </div>
        </div>
      </div>

      <div className="text-center text-[9.5px] text-slate-600 mt-1.5 space-y-0.5">
        <div>
          SUBJECT TO {(isPurchase ? doc.party_details.state : store.state).toUpperCase()} JURISDICTION
        </div>
        <div>This is a Computer Generated Invoice</div>
      </div>
    </div>
  );
}

export function PrintableInvoice({ doc, store, mode = 'a4' }: PrintableInvoiceProps) {
  return (
    <div id="printable-invoice-root" className="hidden print-only bg-white text-black p-2">
      <InvoiceSheetContent doc={doc} store={store} mode={mode} />
    </div>
  );
}
