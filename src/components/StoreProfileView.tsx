import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { INDIAN_STATE_CODES, StoreProfile } from '../types/gst';
import { validateGSTIN } from '../utils/gstMath';

interface StoreProfileViewProps {
  profile: StoreProfile;
  onSave: (updated: StoreProfile) => void;
}

export function StoreProfileView({ profile, onSave }: StoreProfileViewProps) {
  const [form, setForm] = useState<StoreProfile>(profile);
  const [savedNotice, setSavedNotice] = useState(false);

  const gstCheck = validateGSTIN(form.gstin);

  const handleGstinChange = (raw: string) => {
    const val = raw.toUpperCase();
    const check = validateGSTIN(val);
    if (check.valid && check.stateCode && check.stateName) {
      setForm({
        ...form,
        gstin: val,
        state_code: check.stateCode,
        state: check.stateName,
      });
    } else {
      setForm({ ...form, gstin: val });
    }
  };

  const handleStateChange = (code: string) => {
    const found = INDIAN_STATE_CODES.find((s) => s.code === code);
    if (found) {
      setForm({ ...form, state_code: found.code, state: found.name });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(form);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <div className="max-w-2xl bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200">
        <h2 className="font-display text-sm font-semibold text-slate-900">
          Retail Store &amp; TallyPrime Company Profile
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Your home state code determines Intra-State (CGST + SGST) vs. Inter-State (IGST), and bank details print on every Tax Invoice PDF.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Business / Trade Name (TallyPrime Company Name)
          </label>
          <input
            type="text"
            required
            value={form.business_name}
            onChange={(e) => setForm({ ...form, business_name: e.target.value })}
            className="w-full text-sm bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:border-teal-600"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700">Store GSTIN (15-digit)</label>
              {form.gstin && (
                <span
                  className={`text-[11px] font-medium ${
                    gstCheck.valid ? 'text-green-700' : 'text-red-700'
                  }`}
                >
                  {gstCheck.valid ? 'Valid GSTIN' : 'Invalid format'}
                </span>
              )}
            </div>
            <input
              type="text"
              maxLength={15}
              value={form.gstin}
              onChange={(e) => handleGstinChange(e.target.value)}
              className="w-full font-mono text-sm uppercase bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Home State &amp; GST State Code
            </label>
            <select
              value={form.state_code}
              onChange={(e) => handleStateChange(e.target.value)}
              className="w-full text-sm bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:border-teal-600"
            >
              {INDIAN_STATE_CODES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Registered Store Address
          </label>
          <textarea
            rows={2}
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full text-sm bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:border-teal-600"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
            <input
              type="text"
              value={form.phone ?? ''}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full text-sm bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:border-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              value={form.email ?? ''}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full text-sm bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:border-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Invoice Prefix</label>
            <input
              type="text"
              value={form.default_invoice_prefix}
              onChange={(e) => setForm({ ...form, default_invoice_prefix: e.target.value })}
              className="w-full font-mono text-sm bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:border-teal-600"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200 space-y-3">
          <div className="text-xs font-semibold text-slate-800">
            Invoice Bank &amp; UPI Details (Printed on Tax Invoices)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Bank Name</label>
              <input
                type="text"
                value={form.bank_name ?? ''}
                onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
                className="w-full text-sm bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Account Number
              </label>
              <input
                type="text"
                value={form.account_number ?? ''}
                onChange={(e) => setForm({ ...form, account_number: e.target.value })}
                className="w-full font-mono text-sm bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">IFSC Code</label>
              <input
                type="text"
                value={form.ifsc_code ?? ''}
                onChange={(e) => setForm({ ...form, ifsc_code: e.target.value.toUpperCase() })}
                className="w-full font-mono text-sm uppercase bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">UPI ID</label>
              <input
                type="text"
                value={form.upi_id ?? ''}
                onChange={(e) => setForm({ ...form, upi_id: e.target.value })}
                className="w-full font-mono text-sm bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>
        </div>

        <div className="pt-2 flex items-center gap-3">
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 transition-colors"
          >
            Save Store Profile
          </button>
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-green-700">
              <CheckCircle2 className="w-4 h-4" />
              <span>Store profile updated</span>
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
