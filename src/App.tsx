import React, { useEffect, useState } from 'react';
import { Menu, Printer, Save, Check, Plus, Download, X } from 'lucide-react';
import { Sidebar, WorkspaceTab } from './components/Sidebar';
import { BillMakerPane } from './components/BillMakerPane';
import { InvoiceEditor } from './components/InvoiceEditor';
import { TallyPrimeView } from './components/TallyPrimeView';
import { JsonPayloadView } from './components/JsonPayloadView';
import { VoucherRegisterView } from './components/VoucherRegisterView';
import { HsnDirectoryView } from './components/HsnDirectoryView';
import { StoreProfileView } from './components/StoreProfileView';
import { PrintableInvoice, PrintLayoutMode } from './components/PrintableInvoice';
import { PrintPreviewModal } from './components/PrintPreviewModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import {
  DEFAULT_STORE_PROFILE,
  GstDocument,
  LineItem,
  SavedVoucher,
  StoreProfile,
} from './types/gst';
import { parseQuickTextBill, recalculateInvoice, validateGSTIN } from './utils/gstMath';
import { compressImageDataUrl } from './utils/imageCompress';
import { downloadA4TaxInvoicePdf, downloadSimpleBillPdf } from './utils/invoicePdf';

type OutputTab = 'invoice' | 'tally' | 'json';

const STORAGE_PROFILE_KEY = 'vyaparledger_store_profile_v1';
const STORAGE_VOUCHERS_KEY = 'vyaparledger_saved_vouchers_v1';

function loadInitialStoreProfile(): StoreProfile {
  try {
    const saved = localStorage.getItem(STORAGE_PROFILE_KEY);
    if (saved) return JSON.parse(saved);
  } catch {
    // Fallback to default
  }
  return DEFAULT_STORE_PROFILE;
}

function createBlankInvoice(store: StoreProfile, simple = true): GstDocument {
  const today = new Date().toISOString().slice(0, 10);
  const gstRate = simple ? 0 : 18;
  return recalculateInvoice({
    document_type: simple ? 'COUNTER_ESTIMATE' : 'SALES_INVOICE',
    confidence_score: 1,
    needs_manual_review: false,
    review_notes: '',
    party_details: {
      name: 'Cash Customer',
      gstin: null,
      state: store.state,
      state_code: store.state_code,
    },
    invoice_meta: {
      invoice_number: `${store.default_invoice_prefix}-${String(Date.now()).slice(-3)}`,
      invoice_date: today,
      tax_type: 'INTRA_STATE_CGST_SGST',
    },
    line_items: [
      {
        item_name: simple ? 'Retail Item' : 'Sample Retail Item',
        hsn_code: simple ? '0000' : '21069099',
        quantity: 1,
        unit: 'PCS',
        unit_price: 0,
        price_estimated: false,
        discount_amount: 0,
        taxable_value: 0,
        gst_rate_percent: gstRate,
        cgst_rate: gstRate / 2,
        cgst_amount: 0,
        sgst_rate: gstRate / 2,
        sgst_amount: 0,
        igst_rate: 0,
        igst_amount: 0,
        line_total: 0,
      },
    ],
    totals: {
      total_taxable_value: 0,
      total_cgst: 0,
      total_sgst: 0,
      total_igst: 0,
      round_off: 0,
      grand_total: 0,
    },
    tally_prime_mapping: {
      voucher_type: 'Sales',
      party_ledger_name: 'Cash',
      accounting_ledger: simple ? 'GST Sales @ 0%' : 'GST Sales @ 18%',
      cgst_ledger: 'Output CGST',
      sgst_ledger: 'Output SGST',
      igst_ledger: 'Output IGST',
    },
  });
}

function isPlaceholderOnly(items: LineItem[]): boolean {
  if (items.length !== 1) return false;
  const item = items[0];
  return (
    item.unit_price === 0 &&
    (item.item_name === 'Retail Item' ||
      item.item_name === 'Sample Retail Item' ||
      item.item_name === 'Retail Item (Edit Name)')
  );
}

const BREADCRUMB_TITLES: Record<WorkspaceTab, string> = {
  scanner: 'Bill Maker & POS',
  register: 'Voucher Register',
  hsn: 'HSN & GST Slabs',
  profile: 'Store Profile',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('scanner');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [storeProfile, setStoreProfile] = useState<StoreProfile>(loadInitialStoreProfile);

  const [savedVouchers, setSavedVouchers] = useState<SavedVoucher[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_VOUCHERS_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // Fallback to empty
    }
    return [];
  });

  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string>('image/jpeg');
  const [imageLabel, setImageLabel] = useState<string>('');
  const [documentHint, setDocumentHint] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const [activeDoc, setActiveDoc] = useState<GstDocument>(() =>
    createBlankInvoice(loadInitialStoreProfile(), true)
  );
  const [outputTab, setOutputTab] = useState<OutputTab>('invoice');
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [printMode, setPrintMode] = useState<PrintLayoutMode>('simple');
  const invoicePanelRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(storeProfile));
    } catch {
      // Ignore storage quota issues
    }
  }, [storeProfile]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_VOUCHERS_KEY, JSON.stringify(savedVouchers));
    } catch {
      // Ignore storage quota issues
    }
  }, [savedVouchers]);

  const scrollToInvoiceOnMobile = () => {
    if (window.innerWidth < 1280) {
      window.setTimeout(() => {
        invoicePanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
  };

  const analyzeImagePayload = async (
    targetDataUrl: string,
    targetMimeType: string,
    targetHint?: string
  ) => {
    setIsAnalyzing(true);
    setAnalyzeError(null);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 90000);

    try {
      const response = await fetch('/api/analyze-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64: targetDataUrl,
          mimeType: targetMimeType,
          storeName: storeProfile.business_name,
          storeGstin: storeProfile.gstin,
          storeStateName: storeProfile.state,
          storeStateCode: storeProfile.state_code,
          documentHint: targetHint || undefined,
        }),
      });

      const rawText = await response.text();
      let payload: {
        data?: GstDocument;
        error?: string;
      } = {};
      try {
        payload = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error(
          response.ok
            ? 'Server returned an unexpected response.'
            : `Server error (${response.status}): Could not reach bill extraction API.`
        );
      }

      if (!response.ok) {
        throw new Error(payload?.error || `Request failed with status ${response.status}`);
      }

      if (!payload?.data) {
        throw new Error('Server returned an empty bill payload.');
      }

      const normalized = recalculateInvoice(payload.data);
      const totalTax =
        normalized.totals.total_cgst + normalized.totals.total_sgst + normalized.totals.total_igst;
      setPrintMode(totalTax === 0 ? 'simple' : 'a4');
      setActiveDoc(normalized);
      setOutputTab('invoice');
      scrollToInvoiceOnMobile();
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setAnalyzeError(
          'Photo upload timed out after 90 seconds. You can retry or enter items directly in Quick Bill Maker.'
        );
      } else {
        const msg = err instanceof Error ? err.message : 'Unable to read bill photo.';
        setAnalyzeError(msg);
      }
    } finally {
      window.clearTimeout(timeoutId);
      setIsAnalyzing(false);
    }
  };

  // Clipboard paste support on Bill Maker tab
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (activeTab !== 'scanner') return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (!blob) continue;
          const reader = new FileReader();
          reader.onload = async () => {
            if (typeof reader.result === 'string') {
              try {
                const { dataUrl, mimeType } = await compressImageDataUrl(reader.result);
                setImageDataUrl(dataUrl);
                setImageMimeType(mimeType);
                setImageLabel('Pasted Clipboard Image');
                setAnalyzeError(null);
                void analyzeImagePayload(dataUrl, mimeType, documentHint);
              } catch (err: unknown) {
                setAnalyzeError(
                  err instanceof Error ? err.message : 'Could not read pasted image.'
                );
              }
            }
          };
          reader.readAsDataURL(blob);
          break;
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  });

  const handleImageSelected = (
    dataUrl: string,
    mimeType: string,
    label: string,
    hint?: string
  ) => {
    const effectiveHint = hint !== undefined ? hint : documentHint;
    setImageDataUrl(dataUrl);
    setImageMimeType(mimeType);
    setImageLabel(label);
    if (hint !== undefined) {
      setDocumentHint(hint);
    }
    setAnalyzeError(null);
    void analyzeImagePayload(dataUrl, mimeType, effectiveHint);
  };

  const handleResetWorkspace = () => {
    const keepSimple = activeDoc.document_type === 'COUNTER_ESTIMATE';
    setActiveTab('scanner');
    setImageDataUrl(null);
    setImageMimeType('image/jpeg');
    setImageLabel('');
    setDocumentHint('');
    setAnalyzeError(null);
    setActiveDoc(createBlankInvoice(storeProfile, keepSimple));
    setPrintMode(keepSimple ? 'simple' : 'a4');
    setOutputTab('invoice');
  };

  const handleAnalyze = () => {
    if (!imageDataUrl) return;
    void analyzeImagePayload(imageDataUrl, imageMimeType, documentHint);
  };

  const handleAddItem = (newItem: LineItem) => {
    setAnalyzeError(null);
    setActiveDoc((prev) => {
      const nextItems = isPlaceholderOnly(prev.line_items)
        ? [newItem]
        : [...prev.line_items, newItem];
      const updated = recalculateInvoice({
        ...prev,
        line_items: nextItems,
      });
      const totalTax =
        updated.totals.total_cgst + updated.totals.total_sgst + updated.totals.total_igst;
      setPrintMode(totalTax === 0 && updated.document_type === 'COUNTER_ESTIMATE' ? 'simple' : 'a4');
      return updated;
    });
    setOutputTab('invoice');
    scrollToInvoiceOnMobile();
  };

  const handleCreateFromText = (rawText: string) => {
    const parsedDoc = parseQuickTextBill(rawText, storeProfile);
    setAnalyzeError(null);
    setActiveDoc((prev) => {
      const nextItems = isPlaceholderOnly(prev.line_items)
        ? parsedDoc.line_items
        : [...prev.line_items, ...parsedDoc.line_items];
      const updated = recalculateInvoice({
        ...prev,
        line_items: nextItems,
      });
      const totalTax =
        updated.totals.total_cgst + updated.totals.total_sgst + updated.totals.total_igst;
      setPrintMode(totalTax === 0 && updated.document_type === 'COUNTER_ESTIMATE' ? 'simple' : 'a4');
      return updated;
    });
    setOutputTab('invoice');
    scrollToInvoiceOnMobile();
  };

  const handleChangeBillMode = (mode: 'simple' | 'gst' | 'purchase') => {
    setActiveDoc((prev) => {
      if (mode === 'simple') {
        setPrintMode('simple');
        return recalculateInvoice({
          ...prev,
          document_type: 'COUNTER_ESTIMATE',
          line_items: prev.line_items.map((item) => ({ ...item, gst_rate_percent: 0 })),
        });
      }
      setPrintMode('a4');
      return recalculateInvoice({
        ...prev,
        document_type: mode === 'purchase' ? 'PURCHASE_BILL' : 'SALES_INVOICE',
        line_items: prev.line_items.map((item) => ({
          ...item,
          hsn_code: item.hsn_code === '0000' ? '21069099' : item.hsn_code,
          gst_rate_percent: item.gst_rate_percent === 0 ? 18 : item.gst_rate_percent,
        })),
      });
    });
  };

  const handleUpdateParty = (patch: { name?: string; gstin?: string | null }) => {
    setActiveDoc((prev) => {
      const nextParty = {
        ...prev.party_details,
        ...patch,
      };
      let nextTaxType = prev.invoice_meta.tax_type;
      if (patch.gstin !== undefined) {
        const check = validateGSTIN(patch.gstin);
        if (check.valid && check.stateCode && check.stateName) {
          nextParty.state_code = check.stateCode;
          nextParty.state = check.stateName;
          nextTaxType =
            check.stateCode === storeProfile.state_code
              ? 'INTRA_STATE_CGST_SGST'
              : 'INTER_STATE_IGST';
        }
      }
      return recalculateInvoice({
        ...prev,
        party_details: nextParty,
        invoice_meta: {
          ...prev.invoice_meta,
          tax_type: nextTaxType,
        },
      });
    });
  };

  const handleSaveToRegister = () => {
    const entry: SavedVoucher = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      saved_at: new Date().toISOString(),
      document: activeDoc,
    };
    setSavedVouchers((prev) => [entry, ...prev]);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2000);
  };

  const handleOpenVoucher = (voucher: SavedVoucher) => {
    const normalized = recalculateInvoice(voucher.document);
    const totalTax =
      normalized.totals.total_cgst + normalized.totals.total_sgst + normalized.totals.total_igst;
    setPrintMode(totalTax === 0 ? 'simple' : 'a4');
    setActiveDoc(normalized);
    setActiveTab('scanner');
    setOutputTab('invoice');
  };

  const handleDeleteVoucher = (id: string) => {
    setSavedVouchers((prev) => prev.filter((v) => v.id !== id));
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        voucherCount={savedVouchers.length}
        storeProfile={storeProfile}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-8 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500">Workspace</span>
              <span className="text-slate-400">/</span>
              <h1 className="font-display font-semibold text-slate-900 truncate">
                {BREADCRUMB_TITLES[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleResetWorkspace}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Bill</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto no-print">
          {activeTab === 'scanner' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <div className="xl:col-span-5">
                <BillMakerPane
                  activeDoc={activeDoc}
                  imageDataUrl={imageDataUrl}
                  imageMimeType={imageMimeType}
                  imageLabel={imageLabel}
                  documentHint={documentHint}
                  isAnalyzing={isAnalyzing}
                  error={analyzeError}
                  onImageSelected={handleImageSelected}
                  onClearImage={() => {
                    setImageDataUrl(null);
                    setImageMimeType('image/jpeg');
                    setImageLabel('');
                    setAnalyzeError(null);
                  }}
                  onHintChange={setDocumentHint}
                  onAnalyze={handleAnalyze}
                  onAddItem={handleAddItem}
                  onCreateFromText={handleCreateFromText}
                  onChangeBillMode={handleChangeBillMode}
                  onUpdateParty={handleUpdateParty}
                />
              </div>

              <div
                ref={invoicePanelRef}
                className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden scroll-mt-16"
              >
                <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                    {(
                      [
                        ['invoice', 'Bill / GST Invoice'],
                        ['tally', 'TallyPrime View'],
                        ['json', 'JSON Payload'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setOutputTab(key)}
                        className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                          outputTab === key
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
                      onClick={handleSaveToRegister}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      {savedFeedback ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-green-700" />
                          <span>Saved</span>
                        </>
                      ) : (
                        <>
                          <Save className="w-3.5 h-3.5" />
                          <span>Save</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const totalTax =
                          activeDoc.totals.total_cgst +
                          activeDoc.totals.total_sgst +
                          activeDoc.totals.total_igst;
                        if (totalTax === 0 || printMode === 'simple') {
                          downloadSimpleBillPdf(activeDoc, storeProfile);
                        } else {
                          downloadA4TaxInvoicePdf(activeDoc, storeProfile);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Bill PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintPreviewOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print / Preview</span>
                    </button>
                  </div>
                </div>

                <div className="p-4 space-y-4">
                  {analyzeError && !isAnalyzing && (
                    <div
                      role="alert"
                      className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-900 flex items-start justify-between gap-3"
                    >
                      <div>
                        <span className="font-semibold">Photo Upload Notice: </span>
                        <span>{analyzeError}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAnalyzeError(null)}
                        className="p-0.5 text-red-600 hover:text-red-900 shrink-0"
                        aria-label="Dismiss notice"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {isAnalyzing ? (
                    <div className="space-y-4" aria-busy="true" aria-label="Extracting bill items">
                      <div className="flex items-center justify-between text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-md px-3.5 py-2.5">
                        <span className="font-medium">
                          Reading items, rates, HSN codes &amp; totals into your bill...
                        </span>
                        <span className="font-mono text-[11px] text-teal-700">Processing</span>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="h-28 bg-slate-100 rounded-md" />
                        <div className="h-28 bg-slate-100 rounded-md" />
                      </div>
                      <div className="border border-slate-200 rounded-md overflow-hidden">
                        <div className="h-9 bg-slate-100 border-b border-slate-200" />
                        {[1, 2, 3, 4].map((row) => (
                          <div
                            key={row}
                            className="h-10 border-b border-slate-200 last:border-b-0 px-3 flex items-center gap-3"
                          >
                            <div className="h-3.5 flex-1 bg-slate-100 rounded" />
                            <div className="h-3.5 w-16 bg-slate-100 rounded" />
                            <div className="h-3.5 w-14 bg-slate-100 rounded" />
                            <div className="h-3.5 w-20 bg-slate-100 rounded" />
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      {outputTab === 'invoice' && (
                        <InvoiceEditor doc={activeDoc} onChange={setActiveDoc} />
                      )}
                      {outputTab === 'tally' && (
                        <TallyPrimeView
                          doc={activeDoc}
                          storeProfile={storeProfile}
                          onChange={setActiveDoc}
                        />
                      )}
                      {outputTab === 'json' && <JsonPayloadView doc={activeDoc} />}
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'register' && (
            <VoucherRegisterView
              vouchers={savedVouchers}
              onOpenVoucher={handleOpenVoucher}
              onDeleteVoucher={handleDeleteVoucher}
              onStartNewScan={() => setActiveTab('scanner')}
            />
          )}

          {activeTab === 'hsn' && <HsnDirectoryView />}

          {activeTab === 'profile' && (
            <StoreProfileView profile={storeProfile} onSave={setStoreProfile} />
          )}
        </main>
      </div>

      {printPreviewOpen && (
        <PrintPreviewModal
          doc={activeDoc}
          store={storeProfile}
          mode={printMode}
          onModeChange={setPrintMode}
          onClose={() => setPrintPreviewOpen(false)}
        />
      )}

      <PrintableInvoice doc={activeDoc} store={storeProfile} mode={printMode} />
      <OfflineIndicator />
    </div>
  );
}
