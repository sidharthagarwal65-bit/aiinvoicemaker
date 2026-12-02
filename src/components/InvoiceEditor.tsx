import React from 'react';
import { Plus, Trash2, AlertTriangle, CheckCircle2, Calculator } from 'lucide-react';
import {
  DocumentType,
  GstDocument,
  INDIAN_STATE_CODES,
  LineItem,
  RETAIL_HSN_DIRECTORY,
  RetailUnit,
  TaxType,
} from '../types/gst';
import {
  computeHsnSummary,
  convertPricesInclusiveToExclusive,
  formatINR,
  numberToIndianWords,
  recalculateInvoice,
  validateGSTIN,
} from '../utils/gstMath';

interface InvoiceEditorProps {
  doc: GstDocument;
  onChange: (updated: GstDocument) => void;
}

const GST_SLABS = [0, 5, 12, 18, 28];
const UNITS: RetailUnit[] = ['PCS', 'KG', 'PKT', 'BOX', 'LTR'];

export function InvoiceEditor({ doc, onChange }: InvoiceEditorProps) {
  const gstinCheck = validateGSTIN(doc.party_details.gstin);
  const hasEstimatedPrices = doc.line_items.some((item) => item.price_estimated);
  const hsnSummary = computeHsnSummary(doc);

  const updateDoc = (next: GstDocument) => {
    onChange(recalculateInvoice(next));
  };

  const handlePartyChange = (field: keyof GstDocument['party_details'], value: string) => {
    const nextParty = {
      ...doc.party_details,
      [field]: field === 'gstin' && !value.trim() ? null : value,
    };
    if (field === 'gstin') {
      const check = validateGSTIN(value);
      if (check.valid && check.stateCode && check.stateName) {
        nextParty.state_code = check.stateCode;
        nextParty.state = check.stateName;
      }
    }
    if (field === 'state_code') {
      const found = INDIAN_STATE_CODES.find((s) => s.code === value);
      if (found) nextParty.state = found.name;
    }
    updateDoc({ ...doc, party_details: nextParty });
  };

  const handleMetaChange = (field: keyof GstDocument['invoice_meta'], value: string) => {
    updateDoc({
      ...doc,
      invoice_meta: {
        ...doc.invoice_meta,
        [field]: value,
      },
    });
  };

  const handleDocumentTypeChange = (document_type: DocumentType) => {
    updateDoc({ ...doc, document_type });
  };

  const handleItemChange = (index: number, patch: Partial<LineItem>) => {
    if (patch.hsn_code) {
      const matched = RETAIL_HSN_DIRECTORY.find((h) => h.hsn === patch.hsn_code?.trim());
      if (matched && patch.gst_rate_percent === undefined) {
        patch.gst_rate_percent = matched.gstRate;
      }
    }
    const nextItems = doc.line_items.map((item, idx) => (idx === index ? { ...item, ...patch } : item));
    updateDoc({ ...doc, line_items: nextItems });
  };

  const handleAddItem = () => {
    const blankItem: LineItem = {
      item_name: 'New Retail Item',
      hsn_code: '21069099',
      quantity: 1,
      unit: 'PCS',
      unit_price: 0,
      price_estimated: false,
      discount_amount: 0,
      taxable_value: 0,
      gst_rate_percent: 18,
      cgst_rate: 9,
      cgst_amount: 0,
      sgst_rate: 9,
      sgst_amount: 0,
      igst_rate: 0,
      igst_amount: 0,
      line_total: 0,
    };
    updateDoc({ ...doc, line_items: [...doc.line_items, blankItem] });
  };

  const handleDeleteItem = (index: number) => {
    const nextItems = doc.line_items.filter((_, idx) => idx !== index);
    updateDoc({ ...doc, line_items: nextItems });
  };

  const isInterState = doc.invoice_meta.tax_type === 'INTER_STATE_IGST';

  return (
    <div className="space-y-4">
      <datalist id="hsn-quick-list">
        {RETAIL_HSN_DIRECTORY.map((entry) => (
          <option key={entry.hsn} value={entry.hsn}>
            {entry.description} ({entry.gstRate}% GST)
          </option>
        ))}
      </datalist>

      {(doc.needs_manual_review || hasEstimatedPrices || doc.review_notes) && (
        <div className="flex items-start gap-2.5 p-3 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5 min-w-0">
            <div className="font-semibold">
              {doc.needs_manual_review ? 'Manual Review Recommended' : 'Extraction Notes'}
              {hasEstimatedPrices ? ' · Estimated MRP detected on highlighted rows' : ''}
            </div>
            {doc.review_notes && <p className="text-amber-800">{doc.review_notes}</p>}
          </div>
        </div>
      )}

      {/* Invoice Header & Party Details */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-50/70 border border-slate-200 rounded-md">
        <div className="space-y-3">
          <div className="text-xs font-semibold text-slate-700">Voucher &amp; Tax Classification</div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Document Type
              </label>
              <select
                value={doc.document_type}
                onChange={(e) => handleDocumentTypeChange(e.target.value as DocumentType)}
                className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900"
              >
                <option value="SALES_INVOICE">GST Sales Invoice</option>
                <option value="PURCHASE_BILL">Purchase Bill</option>
                <option value="COUNTER_ESTIMATE">Simple Bill / Estimate (0% GST)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                GST Tax Regime
              </label>
              <select
                value={doc.invoice_meta.tax_type}
                onChange={(e) => handleMetaChange('tax_type', e.target.value as TaxType)}
                className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900"
              >
                <option value="INTRA_STATE_CGST_SGST">Intra-State (CGST + SGST)</option>
                <option value="INTER_STATE_IGST">Inter-State (IGST)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Invoice Number
              </label>
              <input
                type="text"
                value={doc.invoice_meta.invoice_number}
                onChange={(e) => handleMetaChange('invoice_number', e.target.value)}
                className="w-full font-mono text-xs bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Invoice Date
              </label>
              <input
                type="date"
                value={doc.invoice_meta.invoice_date}
                onChange={(e) => handleMetaChange('invoice_date', e.target.value)}
                className="w-full font-mono text-xs bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900"
              />
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              {doc.document_type === 'PURCHASE_BILL' ? 'Supplier Details' : 'Buyer / Party Details'}
            </span>
            <span className="text-[11px] text-slate-500 font-mono tabular-nums">
              Confidence {Math.round(doc.confidence_score * 100)}%
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Party Name
              </label>
              <input
                type="text"
                value={doc.party_details.name}
                onChange={(e) => handlePartyChange('name', e.target.value)}
                className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-medium text-slate-600">15-Digit GSTIN</label>
                {doc.party_details.gstin && (
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                      gstinCheck.valid ? 'text-green-700' : 'text-red-700'
                    }`}
                  >
                    {gstinCheck.valid ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Valid</span>
                      </>
                    ) : (
                      <span>Invalid format</span>
                    )}
                  </span>
                )}
              </div>
              <input
                type="text"
                maxLength={15}
                placeholder="Unregistered / Cash"
                value={doc.party_details.gstin ?? ''}
                onChange={(e) => handlePartyChange('gstin', e.target.value.toUpperCase())}
                className="w-full font-mono text-xs uppercase bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Place of Supply (State &amp; Code)
              </label>
              <select
                value={doc.party_details.state_code}
                onChange={(e) => handlePartyChange('state_code', e.target.value)}
                className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900"
              >
                {INDIAN_STATE_CODES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Line Items Table */}
      <div className="border border-slate-200 rounded-md overflow-hidden">
        <div className="px-3 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-800">
            Line Items ({doc.line_items.length})
          </span>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                updateDoc({
                  ...doc,
                  document_type: 'COUNTER_ESTIMATE',
                  line_items: doc.line_items.map((item) => ({
                    ...item,
                    gst_rate_percent: 0,
                  })),
                })
              }
              title="Convert to a simple non-GST retail bill / cash memo (0% tax on all rows)"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <span>Simple Bill (0% GST)</span>
            </button>
            <button
              type="button"
              onClick={() => onChange(convertPricesInclusiveToExclusive(doc))}
              title="Convert GST-inclusive MRP rates into pre-tax base rates so final totals match MRP"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Calculator className="w-3.5 h-3.5 text-teal-700" />
              <span>MRP Tax-Inclusive Split</span>
            </button>
            <button
              type="button"
              onClick={handleAddItem}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Row</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-white text-[11px] font-semibold text-slate-600">
                <th className="py-2 px-2.5 min-w-[160px]">Item Description</th>
                <th className="py-2 px-2 w-[92px]">HSN</th>
                <th className="py-2 px-2 w-[64px] text-right">Qty</th>
                <th className="py-2 px-2 w-[72px]">Unit</th>
                <th className="py-2 px-2 w-[86px] text-right">Rate (₹)</th>
                <th className="py-2 px-2 w-[70px] text-right">Disc (₹)</th>
                <th className="py-2 px-2 w-[70px]">GST %</th>
                <th className="py-2 px-2 w-[88px] text-right">Taxable</th>
                <th className="py-2 px-2 w-[82px] text-right">
                  {isInterState ? 'IGST' : 'CGST+SGST'}
                </th>
                <th className="py-2 px-2.5 w-[94px] text-right">Total (₹)</th>
                <th className="py-2 px-2 w-[36px]" aria-label="Delete row" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs bg-white">
              {doc.line_items.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-8 text-center text-slate-500">
                    No line items yet. Click &ldquo;Add Row&rdquo; to insert a taxable item.
                  </td>
                </tr>
              ) : (
                doc.line_items.map((item, idx) => (
                  <tr
                    key={idx}
                    className={`hover:bg-slate-50/80 ${
                      item.price_estimated ? 'bg-amber-50/40' : ''
                    }`}
                  >
                    <td className="py-1.5 px-2.5 align-top">
                      <input
                        type="text"
                        value={item.item_name}
                        onChange={(e) => handleItemChange(idx, { item_name: e.target.value })}
                        className="w-full text-xs text-slate-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded px-1.5 py-1 focus:outline-none"
                      />
                      {item.price_estimated && (
                        <div className="px-1.5 text-[10px] font-medium text-amber-700">
                          Estimated MRP — verify price
                        </div>
                      )}
                    </td>
                    <td className="py-1.5 px-2 align-top">
                      <input
                        type="text"
                        list="hsn-quick-list"
                        value={item.hsn_code}
                        onChange={(e) => handleItemChange(idx, { hsn_code: e.target.value })}
                        className="w-full font-mono text-xs tabular-nums text-slate-700 bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded px-1.5 py-1 focus:outline-none"
                      />
                    </td>
                    <td className="py-1.5 px-2 align-top">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={item.quantity}
                        onChange={(e) =>
                          handleItemChange(idx, { quantity: parseFloat(e.target.value) || 0 })
                        }
                        className="w-full text-right font-mono text-xs tabular-nums text-slate-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded px-1.5 py-1 focus:outline-none"
                      />
                    </td>
                    <td className="py-1.5 px-2 align-top">
                      <select
                        value={item.unit}
                        onChange={(e) =>
                          handleItemChange(idx, { unit: e.target.value as RetailUnit })
                        }
                        className="w-full text-xs text-slate-700 bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded px-1 py-1 focus:outline-none"
                      >
                        {UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-1.5 px-2 align-top">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={item.unit_price}
                        onChange={(e) =>
                          handleItemChange(idx, {
                            unit_price: parseFloat(e.target.value) || 0,
                            price_estimated: false,
                          })
                        }
                        className="w-full text-right font-mono text-xs tabular-nums text-slate-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded px-1.5 py-1 focus:outline-none"
                      />
                    </td>
                    <td className="py-1.5 px-2 align-top">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={item.discount_amount}
                        onChange={(e) =>
                          handleItemChange(idx, {
                            discount_amount: parseFloat(e.target.value) || 0,
                          })
                        }
                        className="w-full text-right font-mono text-xs tabular-nums text-slate-700 bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded px-1.5 py-1 focus:outline-none"
                      />
                    </td>
                    <td className="py-1.5 px-2 align-top">
                      <select
                        value={item.gst_rate_percent}
                        onChange={(e) =>
                          handleItemChange(idx, {
                            gst_rate_percent: Number(e.target.value),
                          })
                        }
                        className="w-full font-mono text-xs tabular-nums text-slate-800 bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded px-1 py-1 focus:outline-none"
                      >
                        {GST_SLABS.map((slab) => (
                          <option key={slab} value={slab}>
                            {slab}%
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700 align-top">
                      {item.taxable_value.toFixed(2)}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-600 align-top">
                      {isInterState
                        ? item.igst_amount.toFixed(2)
                        : (item.cgst_amount + item.sgst_amount).toFixed(2)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums font-semibold text-slate-900 align-top">
                      {item.line_total.toFixed(2)}
                    </td>
                    <td className="py-1.5 px-2 text-center align-top">
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(idx)}
                        className="p-1 text-slate-400 hover:text-red-600 rounded"
                        title="Remove line item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* GST Totals Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
        <div className="p-3.5 rounded-md border border-slate-200 bg-slate-50/70 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500">Amount Chargeable (in words)</div>
          <div className="text-xs font-medium text-slate-900 mt-1">
            {numberToIndianWords(doc.totals.grand_total)}
          </div>
        </div>

        <div className="p-3.5 rounded-md border border-slate-200 bg-white space-y-1.5 text-xs">
          <div className="flex justify-between text-slate-600">
            <span>Total Taxable Value</span>
            <span className="font-mono tabular-nums text-slate-900">
              {formatINR(doc.totals.total_taxable_value)}
            </span>
          </div>
          {!isInterState ? (
            <>
              <div className="flex justify-between text-slate-600">
                <span>CGST Total</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatINR(doc.totals.total_cgst)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>SGST Total</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatINR(doc.totals.total_sgst)}
                </span>
              </div>
            </>
          ) : (
            <div className="flex justify-between text-slate-600">
              <span>IGST Total</span>
              <span className="font-mono tabular-nums text-slate-900">
                {formatINR(doc.totals.total_igst)}
              </span>
            </div>
          )}
          <div className="flex justify-between text-slate-500">
            <span>Round Off</span>
            <span className="font-mono tabular-nums">
              {doc.totals.round_off >= 0 ? '+' : ''}
              {doc.totals.round_off.toFixed(2)}
            </span>
          </div>
          <div className="pt-2 mt-1 border-t border-slate-200 flex justify-between items-baseline">
            <span className="font-display font-semibold text-sm text-slate-900">Grand Total</span>
            <span className="font-mono tabular-nums font-bold text-base text-teal-800">
              {formatINR(doc.totals.grand_total)}
            </span>
          </div>
        </div>
      </div>

      {/* HSN-wise Tax Analysis Table (TallyPrime standard) */}
      {hsnSummary.length > 0 && (
        <div className="border border-slate-200 rounded-md overflow-hidden">
          <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-800">
            HSN / SAC Tax Analysis Summary
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-white text-[11px] font-semibold text-slate-600">
                  <th className="py-2 px-3">HSN / SAC</th>
                  <th className="py-2 px-3 text-right">Taxable Value (₹)</th>
                  {!isInterState ? (
                    <>
                      <th className="py-2 px-3 text-right">CGST %</th>
                      <th className="py-2 px-3 text-right">CGST (₹)</th>
                      <th className="py-2 px-3 text-right">SGST %</th>
                      <th className="py-2 px-3 text-right">SGST (₹)</th>
                    </>
                  ) : (
                    <>
                      <th className="py-2 px-3 text-right">IGST %</th>
                      <th className="py-2 px-3 text-right">IGST (₹)</th>
                    </>
                  )}
                  <th className="py-2 px-3 text-right">Total Tax (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white font-mono tabular-nums">
                {hsnSummary.map((row, idx) => (
                  <tr key={idx}>
                    <td className="py-1.5 px-3 text-slate-900 font-medium">{row.hsn_code}</td>
                    <td className="py-1.5 px-3 text-right text-slate-700">
                      {row.taxable_value.toFixed(2)}
                    </td>
                    {!isInterState ? (
                      <>
                        <td className="py-1.5 px-3 text-right text-slate-600">{row.cgst_rate}%</td>
                        <td className="py-1.5 px-3 text-right text-slate-700">
                          {row.cgst_amount.toFixed(2)}
                        </td>
                        <td className="py-1.5 px-3 text-right text-slate-600">{row.sgst_rate}%</td>
                        <td className="py-1.5 px-3 text-right text-slate-700">
                          {row.sgst_amount.toFixed(2)}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-1.5 px-3 text-right text-slate-600">{row.igst_rate}%</td>
                        <td className="py-1.5 px-3 text-right text-slate-700">
                          {row.igst_amount.toFixed(2)}
                        </td>
                      </>
                    )}
                    <td className="py-1.5 px-3 text-right font-semibold text-slate-900">
                      {row.total_tax.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
