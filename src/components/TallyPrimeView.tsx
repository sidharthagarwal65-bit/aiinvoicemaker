import React, { useState } from 'react';
import { Copy, Check, Download } from 'lucide-react';
import { GstDocument, StoreProfile, TallyPrimeMapping } from '../types/gst';
import { generateTallyPrimeXML } from '../utils/gstMath';

interface TallyPrimeViewProps {
  doc: GstDocument;
  storeProfile: StoreProfile;
  onChange: (updated: GstDocument) => void;
}

export function TallyPrimeView({ doc, storeProfile, onChange }: TallyPrimeViewProps) {
  const [copiedXml, setCopiedXml] = useState(false);

  const xmlOutput = generateTallyPrimeXML(doc, storeProfile);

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

  return (
    <div className="space-y-4">
      <div className="p-4 bg-slate-50/70 border border-slate-200 rounded-md space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-semibold text-slate-900">TallyPrime Ledger Mapping</h3>
            <p className="text-[11px] text-slate-500">
              Adjust ledger names to match your TallyPrime Chart of Accounts before XML import
            </p>
          </div>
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
              Accounting Ledger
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

      <div className="border border-slate-200 rounded-md overflow-hidden">
        <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-800">
            TallyPrime Voucher Import XML (Gateway of Tally &gt; Import &gt; Vouchers)
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyXml}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {copiedXml ? <Check className="w-3.5 h-3.5 text-green-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedXml ? 'Copied XML' : 'Copy XML'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadXml}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-teal-700 text-white rounded hover:bg-teal-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .xml</span>
            </button>
          </div>
        </div>
        <pre className="p-4 bg-slate-900 text-slate-100 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-[380px]">
          <code>{xmlOutput}</code>
        </pre>
      </div>
    </div>
  );
}
