import React, { useMemo, useState } from 'react';
import { Search, Copy, Check } from 'lucide-react';
import { RETAIL_HSN_DIRECTORY } from '../types/gst';

export function HsnDirectoryView() {
  const [query, setQuery] = useState('');
  const [rateFilter, setRateFilter] = useState<number | 'ALL'>('ALL');
  const [copiedHsn, setCopiedHsn] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return RETAIL_HSN_DIRECTORY.filter((item) => {
      if (rateFilter !== 'ALL' && item.gstRate !== rateFilter) return false;
      if (!q) return true;
      return (
        item.hsn.includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [query, rateFilter]);

  const handleCopyHsn = async (hsn: string) => {
    await navigator.clipboard.writeText(hsn);
    setCopiedHsn(hsn);
    setTimeout(() => setCopiedHsn(null), 1500);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search retail product, HSN code, or category..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:bg-white focus:border-teal-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto">
          {(['ALL', 0, 5, 12, 18, 28] as const).map((rate) => (
            <button
              key={String(rate)}
              type="button"
              onClick={() => setRateFilter(rate)}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                rateFilter === rate
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {rate === 'ALL' ? 'All Slabs' : `${rate}%`}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <th className="py-2.5 px-4 w-[130px]">HSN Code</th>
              <th className="py-2.5 px-3">Retail Commodity / Goods</th>
              <th className="py-2.5 px-3">Category</th>
              <th className="py-2.5 px-3 w-[90px]">Unit</th>
              <th className="py-2.5 px-3 text-right w-[100px]">GST Slab</th>
              <th className="py-2.5 px-3 text-right w-[120px]">CGST / SGST</th>
              <th className="py-2.5 px-4 text-right w-[90px]">Copy</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {filtered.map((item) => (
              <tr key={item.hsn} className="hover:bg-slate-50">
                <td className="py-2.5 px-4 font-mono tabular-nums font-medium text-slate-900">
                  {item.hsn}
                </td>
                <td className="py-2.5 px-3 text-slate-800">{item.description}</td>
                <td className="py-2.5 px-3 text-slate-500">{item.category}</td>
                <td className="py-2.5 px-3 font-mono text-slate-600">{item.typicalUnit}</td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                  {item.gstRate}%
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                  {item.gstRate / 2}% + {item.gstRate / 2}%
                </td>
                <td className="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => handleCopyHsn(item.hsn)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-slate-300 rounded text-slate-700 hover:bg-slate-100"
                  >
                    {copiedHsn === item.hsn ? (
                      <>
                        <Check className="w-3 h-3 text-green-700" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>HSN</span>
                      </>
                    )}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
