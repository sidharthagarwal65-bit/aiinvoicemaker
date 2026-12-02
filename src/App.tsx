import React, { useEffect, useState } from 'react';
import { Menu, Printer, Save, Check, Plus, FileText, Download } from 'lucide-react';
import { Sidebar, WorkspaceTab } from './components/Sidebar';
import { ImageCapturePane } from './components/ImageCapturePane';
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
  BillDetectionResult,
  DEFAULT_STORE_PROFILE,
  GstDocument,
  SavedVoucher,
  StoreProfile,
} from './types/gst';
import { parseQuickTextBill, recalculateInvoice } from './utils/gstMath';
import { compressImageDataUrl } from './utils/imageCompress';
import { downloadA4TaxInvoicePdf, downloadSimpleBillPdf } from './utils/invoicePdf';

type OutputTab = 'invoice' | 'tally' | 'json';

const STORAGE_PROFILE_KEY = 'vyaparledger_store_profile_v1';
const STORAGE_VOUCHERS_KEY = 'vyaparledger_saved_vouchers_v1';

function createBlankInvoice(store: StoreProfile, simple = false): GstDocument {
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
        unit_price: simple ? 0 : 100,
        price_estimated: false,
        discount_amount: 0,
        taxable_value: simple ? 0 : 100,
        gst_rate_percent: gstRate,
        cgst_rate: gstRate / 2,
        cgst_amount: simple ? 0 : 9,
        sgst_rate: gstRate / 2,
        sgst_amount: simple ? 0 : 9,
        igst_rate: 0,
        igst_amount: 0,
        line_total: simple ? 0 : 118,
      },
    ],
    totals: {
      total_taxable_value: simple ? 0 : 100,
      total_cgst: simple ? 0 : 9,
      total_sgst: simple ? 0 : 9,
      total_igst: 0,
      round_off: 0,
      grand_total: simple ? 0 : 118,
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

const BREADCRUMB_TITLES: Record<WorkspaceTab, string> = {
  scanner: 'Scanner & Billing',
  register: 'Voucher Register',
  hsn: 'HSN & GST Slabs',
  profile: 'Store Profile',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('scanner');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [storeProfile, setStoreProfile] = useState<StoreProfile>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_PROFILE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // Fallback to default
    }
    return DEFAULT_STORE_PROFILE;
  });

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
  const [detectionResult, setDetectionResult] = useState<BillDetectionResult | null>(null);

  const [activeDoc, setActiveDoc] = useState<GstDocument | null>(null);
  const [outputTab, setOutputTab] = useState<OutputTab>('invoice');
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [printMode, setPrintMode] = useState<PrintLayoutMode>('a4');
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

  const analyzeImagePayload = async (
    targetDataUrl: string,
    targetMimeType: string,
    targetHint?: string
  ) => {
    setIsAnalyzing(true);
    setAnalyzeError(null);
    setDetectionResult(null);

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
        detected?: boolean;
        detection?: BillDetectionResult;
        data?: GstDocument;
        error?: string;
      } = {};
      try {
        payload = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error(
          response.ok
            ? 'Server returned an unexpected non-JSON response.'
            : `Server error (${response.status}): ${rawText.slice(0, 180)}`
        );
      }

      if (!response.ok) {
        throw new Error(payload?.error || `Request failed with status ${response.status}`);
      }

      if (payload.detection) {
        setDetectionResult(payload.detection);
      }

      if (!payload?.data) {
        throw new Error('Server returned an invalid invoice payload.');
      }

      const normalized = recalculateInvoice(payload.data);
      const totalTax =
        normalized.totals.total_cgst + normalized.totals.total_sgst + normalized.totals.total_igst;
      setPrintMode(totalTax === 0 ? 'simple' : 'a4');
      setActiveDoc(normalized);
      setOutputTab('invoice');
      if (window.innerWidth < 1280) {
        window.setTimeout(() => {
          invoicePanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 80);
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setAnalyzeError('Request timed out after 90 seconds. Please click Retry Extraction or enter items manually.');
      } else {
        const msg = err instanceof Error ? err.message : 'Unable to analyze document.';
        setAnalyzeError(msg);
      }
      if (window.innerWidth < 1280) {
        window.setTimeout(() => {
          invoicePanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 80);
      }
    } finally {
      window.clearTimeout(timeoutId);
      setIsAnalyzing(false);
    }
  };

  // Clipboard paste support on Scanner tab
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
                setDetectionResult(null);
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
    setDetectionResult(null);
    void analyzeImagePayload(dataUrl, mimeType, effectiveHint);
  };

  const handleResetWorkspace = () => {
    setActiveTab('scanner');
    setImageDataUrl(null);
    setImageMimeType('image/jpeg');
    setImageLabel('');
    setDocumentHint('');
    setAnalyzeError(null);
    setDetectionResult(null);
    setActiveDoc(null);
    setOutputTab('invoice');
  };

  const handleAnalyze = () => {
    if (!imageDataUrl) return;
    void analyzeImagePayload(imageDataUrl, imageMimeType, documentHint);
  };

  const scrollToInvoiceOnMobile = () => {
    if (window.innerWidth < 1280) {
      window.setTimeout(() => {
        invoicePanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
  };

  const handleStartManualBill = (simple: boolean) => {
    setAnalyzeError(null);
    setPrintMode(simple ? 'simple' : 'a4');
    setActiveDoc(createBlankInvoice(storeProfile, simple));
    setOutputTab('invoice');
    scrollToInvoiceOnMobile();
  };

  const handleCreateFromText = (rawText: string) => {
    const parsedDoc = parseQuickTextBill(rawText, storeProfile);
    setAnalyzeError(null);
    setDetectionResult(null);
    setPrintMode('simple');
    setActiveDoc(parsedDoc);
    setOutputTab('invoice');
    scrollToInvoiceOnMobile();
  };

  const handleSaveToRegister = () => {
    if (!activeDoc) return;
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
        {/* Top Bar Contract: Breadcrumb on left, 1 primary CTA on right */}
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
              <span>New Scan</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto no-print">
          {activeTab === 'scanner' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <div className="xl:col-span-5">
                <ImageCapturePane
                  imageDataUrl={imageDataUrl}
                  imageMimeType={imageMimeType}
                  imageLabel={imageLabel}
                  documentHint={documentHint}
                  isAnalyzing={isAnalyzing}
                  error={analyzeError}
                  detectionResult={detectionResult}
                  onImageSelected={handleImageSelected}
                  onClearImage={() => {
                    setImageDataUrl(null);
                    setImageMimeType('image/jpeg');
                    setImageLabel('');
                    setAnalyzeError(null);
                    setDetectionResult(null);
                  }}
                  onHintChange={setDocumentHint}
                  onAnalyze={handleAnalyze}
                  onCreateFromText={handleCreateFromText}
                  onCreateBlankManual={() => handleStartManualBill(true)}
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
                        disabled={!activeDoc}
                        onClick={() => setOutputTab(key)}
                        className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                          outputTab === key && activeDoc
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900 disabled:opacity-50'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {activeDoc && (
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
                  )}
                </div>

                <div className="p-4">
                  {isAnalyzing ? (
                    <div className="space-y-4" aria-busy="true" aria-label="Analyzing document">
                      <div className="flex items-center justify-between text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-md px-3.5 py-2.5">
                        <span className="font-medium">
                          Extracting items, HSN codes, GST slabs &amp; TallyPrime ledgers...
                        </span>
                        <span className="font-mono text-[11px] text-teal-700">Processing</span>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="h-28 bg-slate-100 rounded-md animate-pulse" />
                        <div className="h-28 bg-slate-100 rounded-md animate-pulse" />
                      </div>
                      <div className="border border-slate-200 rounded-md overflow-hidden">
                        <div className="h-9 bg-slate-100 border-b border-slate-200" />
                        {[1, 2, 3, 4].map((row) => (
                          <div
                            key={row}
                            className="h-10 border-b border-slate-200 last:border-b-0 px-3 flex items-center gap-3"
                          >
                            <div className="h-3.5 flex-1 bg-slate-100 rounded animate-pulse" />
                            <div className="h-3.5 w-16 bg-slate-100 rounded animate-pulse" />
                            <div className="h-3.5 w-14 bg-slate-100 rounded animate-pulse" />
                            <div className="h-3.5 w-20 bg-slate-100 rounded animate-pulse" />
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : !activeDoc ? (
                    <div className="py-10 sm:py-14 px-4 text-center space-y-6">
                      {analyzeError && (
                        <div
                          role="alert"
                          className="max-w-xl mx-auto text-left p-4 rounded-md bg-red-50 border border-red-200 text-xs text-red-900 space-y-3"
                        >
                          <div>
                            <div className="font-semibold text-red-950">
                              AI Bill Extraction Could Not Complete
                            </div>
                            <p className="mt-1 text-red-800">{analyzeError}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {imageDataUrl && (
                              <button
                                type="button"
                                onClick={handleAnalyze}
                                className="px-3.5 py-1.5 text-xs font-medium bg-red-700 text-white rounded-md hover:bg-red-800 transition-colors"
                              >
                                Retry AI Extraction
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleStartManualBill(true)}
                              className="px-3.5 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 transition-colors"
                            >
                              Create Simple Bill Now
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartManualBill(false)}
                              className="px-3.5 py-1.5 text-xs font-medium bg-white border border-red-300 text-red-900 rounded-md hover:bg-red-100 transition-colors"
                            >
                              Create GST Invoice Now
                            </button>
                          </div>
                        </div>
                      )}

                      <div>
                        <div className="mx-auto w-11 h-11 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 mb-3">
                          <FileText className="w-5 h-5" />
                        </div>
                        <h3 className="font-display text-sm font-semibold text-slate-900">
                          Ready to detect &amp; generate Simple Bills, GST Invoices &amp; TallyPrime vouchers
                        </h3>
                        <p className="text-xs text-slate-500 mt-1.5 max-w-md mx-auto leading-relaxed">
                          Upload a bill photo, PDF, or type an item list on the left — or start a Simple Bill or GST Invoice manually below.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left max-w-xl mx-auto">
                        <div className="p-3 rounded-md border border-slate-200 bg-slate-50/70">
                          <div className="text-xs font-semibold text-slate-900">Physical Items</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Counts visible stock, assigns HSN codes &amp; GST slabs, flags estimated MRPs.
                          </div>
                        </div>
                        <div className="p-3 rounded-md border border-slate-200 bg-slate-50/70">
                          <div className="text-xs font-semibold text-slate-900">Handwritten Slips</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Resolves pkt, kg, ltr, pcs, dz shorthand into structured line items.
                          </div>
                        </div>
                        <div className="p-3 rounded-md border border-slate-200 bg-slate-50/70">
                          <div className="text-xs font-semibold text-slate-900">Supplier Bills</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Extracts supplier GSTIN, invoice date, CGST/SGST vs IGST &amp; Tally Purchase voucher.
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleStartManualBill(true)}
                          className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 transition-colors"
                        >
                          Create Simple Bill (No GST)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartManualBill(false)}
                          className="px-4 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-800 rounded-md hover:bg-slate-50 transition-colors"
                        >
                          Create GST Invoice
                        </button>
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

      {activeDoc && printPreviewOpen && (
        <PrintPreviewModal
          doc={activeDoc}
          store={storeProfile}
          mode={printMode}
          onModeChange={setPrintMode}
          onClose={() => setPrintPreviewOpen(false)}
        />
      )}

      {activeDoc && <PrintableInvoice doc={activeDoc} store={storeProfile} mode={printMode} />}
      <OfflineIndicator />
    </div>
  );
}
