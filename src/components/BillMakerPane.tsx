import React, { useRef, useState } from 'react';
import {
  Upload,
  Camera,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Trash2,
  ArrowRight,
  Image as ImageIcon,
  FileText,
  Plus,
  ListPlus,
  Receipt,
} from 'lucide-react';
import {
  GstDocument,
  LineItem,
  RETAIL_HSN_DIRECTORY,
  RetailUnit,
  SAMPLE_PRESETS,
  SampleDocumentPreset,
} from '../types/gst';
import { compressImageDataUrl } from '../utils/imageCompress';
import { recalculateLineItem } from '../utils/gstMath';

interface BillMakerPaneProps {
  activeDoc: GstDocument;
  imageDataUrl: string | null;
  imageMimeType: string;
  imageLabel: string;
  documentHint: string;
  isAnalyzing: boolean;
  error: string | null;
  onImageSelected: (dataUrl: string, mimeType: string, label: string, hint?: string) => void;
  onClearImage: () => void;
  onHintChange: (hint: string) => void;
  onAnalyze: () => void;
  onAddItem: (item: LineItem) => void;
  onCreateFromText: (text: string) => void;
  onChangeBillMode: (mode: 'simple' | 'gst' | 'purchase') => void;
  onUpdateParty: (patch: { name?: string; gstin?: string | null }) => void;
}

const UNITS: RetailUnit[] = ['PCS', 'KG', 'PKT', 'BOX', 'LTR'];
const GST_SLABS = [0, 5, 12, 18, 28];

const QUICK_POPULAR_ITEMS: Array<{
  name: string;
  hsn: string;
  unit: RetailUnit;
  gst: number;
  rate: number;
}> = [
  { name: 'Basmati Rice (1Kg)', hsn: '10063020', unit: 'KG', gst: 5, rate: 120 },
  { name: 'Wheat Flour / Atta', hsn: '11010000', unit: 'KG', gst: 5, rate: 48 },
  { name: 'Cooking Oil (1 Ltr)', hsn: '15121910', unit: 'LTR', gst: 5, rate: 165 },
  { name: 'Refined Sugar', hsn: '17019990', unit: 'KG', gst: 5, rate: 46 },
  { name: 'Tea Packet', hsn: '09023020', unit: 'PKT', gst: 5, rate: 130 },
  { name: 'Instant Noodles', hsn: '19023010', unit: 'PKT', gst: 18, rate: 14 },
  { name: 'Biscuits Pack', hsn: '19053100', unit: 'PKT', gst: 18, rate: 20 },
  { name: 'Table Butter', hsn: '04051000', unit: 'PKT', gst: 12, rate: 58 },
];

type BuilderTab = 'quick' | 'upload';

export function BillMakerPane({
  activeDoc,
  imageDataUrl,
  imageMimeType,
  imageLabel,
  documentHint,
  isAnalyzing,
  error,
  onImageSelected,
  onClearImage,
  onHintChange,
  onAnalyze,
  onAddItem,
  onCreateFromText,
  onChangeBillMode,
  onUpdateParty,
}: BillMakerPaneProps) {
  const [builderTab, setBuilderTab] = useState<BuilderTab>('quick');

  // Quick Item Form State
  const [itemName, setItemName] = useState('');
  const [itemHsn, setItemHsn] = useState('0000');
  const [itemQty, setItemQty] = useState('1');
  const [itemUnit, setItemUnit] = useState<RetailUnit>('PCS');
  const [itemRate, setItemRate] = useState('');
  const [itemDiscount, setItemDiscount] = useState('0');
  const [itemGst, setItemGst] = useState<number>(0);
  const [quickText, setQuickText] = useState('');
  const itemNameInputRef = useRef<HTMLInputElement>(null);

  // Upload Photo / PDF State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [loadingPresetId, setLoadingPresetId] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [localFileError, setLocalFileError] = useState<string | null>(null);

  const isPdf = imageMimeType === 'application/pdf';

  const currentBillMode: 'simple' | 'gst' | 'purchase' =
    activeDoc.document_type === 'PURCHASE_BILL'
      ? 'purchase'
      : activeDoc.document_type === 'COUNTER_ESTIMATE'
        ? 'simple'
        : 'gst';

  const isSimpleMode = currentBillMode === 'simple';

  const handleModeSwitch = (mode: 'simple' | 'gst' | 'purchase') => {
    onChangeBillMode(mode);
    if (mode === 'simple') {
      setItemGst(0);
    } else if (itemGst === 0) {
      setItemGst(18);
    }
  };

  const handleItemNameChange = (val: string) => {
    setItemName(val);
    const lower = val.trim().toLowerCase();
    if (!lower) return;
    const match = RETAIL_HSN_DIRECTORY.find(
      (entry) =>
        entry.description.toLowerCase() === lower ||
        entry.description.toLowerCase().startsWith(lower)
    );
    if (match) {
      setItemHsn(match.hsn);
      setItemUnit(match.typicalUnit);
      if (!isSimpleMode) {
        setItemGst(match.gstRate);
      }
    }
  };

  const handleAddFormItem = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = itemName.trim();
    if (!cleanName) return;

    const qty = Math.max(0.01, parseFloat(itemQty) || 1);
    const rate = Math.max(0, parseFloat(itemRate) || 0);
    const discount = Math.max(0, parseFloat(itemDiscount) || 0);
    const effectiveGst = isSimpleMode ? 0 : itemGst;

    const rawItem: LineItem = {
      item_name: cleanName,
      hsn_code: isSimpleMode ? '0000' : itemHsn.trim() || '21069099',
      quantity: qty,
      unit: itemUnit,
      unit_price: rate,
      price_estimated: false,
      discount_amount: discount,
      taxable_value: 0,
      gst_rate_percent: effectiveGst,
      cgst_rate: 0,
      cgst_amount: 0,
      sgst_rate: 0,
      sgst_amount: 0,
      igst_rate: 0,
      igst_amount: 0,
      line_total: 0,
    };

    onAddItem(recalculateLineItem(rawItem, activeDoc.invoice_meta.tax_type));
    setItemName('');
    setItemQty('1');
    setItemRate('');
    setItemDiscount('0');
    setItemHsn(isSimpleMode ? '0000' : '21069099');
    itemNameInputRef.current?.focus();
  };

  const handleQuickPopularAdd = (preset: (typeof QUICK_POPULAR_ITEMS)[number]) => {
    const effectiveGst = isSimpleMode ? 0 : preset.gst;
    const rawItem: LineItem = {
      item_name: preset.name,
      hsn_code: isSimpleMode ? '0000' : preset.hsn,
      quantity: 1,
      unit: preset.unit,
      unit_price: preset.rate,
      price_estimated: false,
      discount_amount: 0,
      taxable_value: 0,
      gst_rate_percent: effectiveGst,
      cgst_rate: 0,
      cgst_amount: 0,
      sgst_rate: 0,
      sgst_amount: 0,
      igst_rate: 0,
      igst_amount: 0,
      line_total: 0,
    };
    onAddItem(recalculateLineItem(rawItem, activeDoc.invoice_meta.tax_type));
  };

  const processRawDataUrl = async (rawDataUrl: string, label: string, hint?: string) => {
    try {
      const { dataUrl, mimeType } = await compressImageDataUrl(rawDataUrl);
      setZoom(1);
      setRotation(0);
      setImgFailed(false);
      setLocalFileError(null);
      setBuilderTab('upload');
      onImageSelected(dataUrl, mimeType, label, hint);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to prepare this file. Please choose an image or PDF bill.';
      setLocalFileError(msg);
    }
  };

  const handleFile = async (file: File) => {
    if (file.size === 0) {
      setLocalFileError(`"${file.name}" is empty (0 bytes). Please select a valid file.`);
      return;
    }

    if (file.type.startsWith('text/') || /\.(txt|csv)$/i.test(file.name)) {
      try {
        const text = await file.text();
        if (text.trim()) {
          setLocalFileError(null);
          onCreateFromText(text);
          return;
        }
      } catch {
        setLocalFileError(`Could not read text from "${file.name}".`);
        return;
      }
    }

    const clearlyUnsupportedBinary =
      !file.type.startsWith('image/') &&
      file.type !== 'application/pdf' &&
      /\.(zip|rar|7z|exe|dmg|apk|mp3|mp4|mov)$/i.test(file.name);
    if (clearlyUnsupportedBinary) {
      setLocalFileError(
        `"${file.name}" is a video/archive file. Please pick an image, PDF, or text list.`
      );
      return;
    }

    setLocalFileError(null);
    const reader = new FileReader();
    reader.onerror = () => {
      setLocalFileError('Unable to read the selected file. Please try another bill image.');
    };
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void processRawDataUrl(reader.result, file.name || 'Uploaded Bill');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLoadPreset = async (preset: SampleDocumentPreset) => {
    try {
      setLoadingPresetId(preset.id);
      setLocalFileError(null);
      const res = await fetch(preset.imageUrl);
      if (!res.ok) {
        throw new Error(`Sample image returned HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const reader = new FileReader();
      reader.onerror = () => {
        setLocalFileError('Failed to read sample image data.');
        setLoadingPresetId(null);
      };
      reader.onload = async () => {
        if (typeof reader.result === 'string') {
          await processRawDataUrl(reader.result, preset.label, preset.hint);
        }
        setLoadingPresetId(null);
      };
      reader.readAsDataURL(blob);
    } catch (err: unknown) {
      setLocalFileError(
        err instanceof Error ? err.message : 'Unable to load sample image.'
      );
      setLoadingPresetId(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  return (
    <section className="bg-white border border-slate-200 rounded-lg flex flex-col overflow-hidden">
      {/* Header + 2-Tab Mode Switcher */}
      <div className="px-4 py-3 border-b border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Bill Maker &amp; Quick Entry
            </h2>
            <p className="text-xs text-slate-500">
              Add items directly or upload any bill photo / PDF
            </p>
          </div>
          {builderTab === 'upload' && imageDataUrl && (
            <div className="flex items-center gap-1 shrink-0">
              {!isPdf && (
                <>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}
                    className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    title="Zoom out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}
                    className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    title="Zoom in"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotation((r) => (r + 90) % 360)}
                    className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    title="Rotate 90°"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setRotation(0);
                  setLocalFileError(null);
                  onClearImage();
                }}
                className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-red-50 hover:text-red-700 hover:border-red-200"
                title="Remove file"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
          <button
            type="button"
            onClick={() => setBuilderTab('quick')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors ${
              builderTab === 'quick'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Receipt className="w-3.5 h-3.5 text-teal-700" />
            <span>Quick Bill Maker</span>
          </button>
          <button
            type="button"
            onClick={() => setBuilderTab('upload')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors ${
              builderTab === 'upload'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Upload className="w-3.5 h-3.5 text-teal-700" />
            <span>Photo / PDF to Bill</span>
          </button>
        </div>
      </div>

      {builderTab === 'quick' ? (
        <div className="p-4 space-y-4">
          {/* Bill Type Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">1. Choose Bill Type</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['simple', 'Simple Bill', '0% GST'],
                  ['gst', 'GST Invoice', 'CGST/SGST'],
                  ['purchase', 'Purchase Bill', 'Supplier'],
                ] as const
              ).map(([key, title, sub]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleModeSwitch(key)}
                  className={`px-2.5 py-2 rounded-md border text-left transition-colors ${
                    currentBillMode === key
                      ? 'border-teal-700 bg-teal-50/70 text-teal-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-semibold">{title}</div>
                  <div className="text-[10px] text-slate-500">{sub}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Customer / Party Quick Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                {currentBillMode === 'purchase' ? 'Supplier Name' : 'Customer / Party Name'}
              </label>
              <input
                type="text"
                value={activeDoc.party_details.name}
                onChange={(e) => onUpdateParty({ name: e.target.value })}
                placeholder="Cash Customer"
                className="w-full text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900 focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Party GSTIN (Optional)
              </label>
              <input
                type="text"
                maxLength={15}
                value={activeDoc.party_details.gstin ?? ''}
                onChange={(e) => onUpdateParty({ gstin: e.target.value.toUpperCase() || null })}
                placeholder="Unregistered / Cash"
                className="w-full font-mono text-xs uppercase bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900 focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>

          {/* Add Single Item Form */}
          <form
            onSubmit={handleAddFormItem}
            className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5"
          >
            <div className="text-xs font-semibold text-slate-800">2. Add Item to Bill</div>

            <datalist id="billmaker-item-presets">
              {RETAIL_HSN_DIRECTORY.map((entry) => (
                <option key={entry.hsn} value={entry.description} />
              ))}
            </datalist>

            <div>
              <label htmlFor="quick-item-name" className="block text-[11px] font-medium text-slate-600 mb-1">
                Item Name
              </label>
              <input
                ref={itemNameInputRef}
                id="quick-item-name"
                type="text"
                list="billmaker-item-presets"
                value={itemName}
                onChange={(e) => handleItemNameChange(e.target.value)}
                placeholder="Type item name (e.g. Basmati Rice, Soap, Pen)"
                className="w-full text-xs bg-white border border-slate-300 rounded-md px-2.5 py-2 text-slate-900 focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Qty</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={itemQty}
                  onChange={(e) => setItemQty(e.target.value)}
                  className="w-full font-mono text-xs bg-white border border-slate-300 rounded-md px-2 py-1.5 text-slate-900 focus:outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Unit</label>
                <select
                  value={itemUnit}
                  onChange={(e) => setItemUnit(e.target.value as RetailUnit)}
                  className="w-full text-xs bg-white border border-slate-300 rounded-md px-2 py-1.5 text-slate-900 focus:outline-none focus:border-teal-600"
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Rate (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={itemRate}
                  onChange={(e) => setItemRate(e.target.value)}
                  placeholder="0.00"
                  className="w-full font-mono text-xs bg-white border border-slate-300 rounded-md px-2 py-1.5 text-slate-900 focus:outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  {isSimpleMode ? 'Discount (₹)' : 'GST %'}
                </label>
                {isSimpleMode ? (
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={itemDiscount}
                    onChange={(e) => setItemDiscount(e.target.value)}
                    className="w-full font-mono text-xs bg-white border border-slate-300 rounded-md px-2 py-1.5 text-slate-900 focus:outline-none focus:border-teal-600"
                  />
                ) : (
                  <select
                    value={itemGst}
                    onChange={(e) => setItemGst(Number(e.target.value))}
                    className="w-full font-mono text-xs bg-white border border-slate-300 rounded-md px-2 py-1.5 text-slate-900 focus:outline-none focus:border-teal-600"
                  >
                    {GST_SLABS.map((slab) => (
                      <option key={slab} value={slab}>
                        {slab}%
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {!isSimpleMode && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    HSN Code
                  </label>
                  <input
                    type="text"
                    value={itemHsn}
                    onChange={(e) => setItemHsn(e.target.value)}
                    className="w-full font-mono text-xs bg-white border border-slate-300 rounded-md px-2 py-1.5 text-slate-900 focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Discount (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={itemDiscount}
                    onChange={(e) => setItemDiscount(e.target.value)}
                    className="w-full font-mono text-xs bg-white border border-slate-300 rounded-md px-2 py-1.5 text-slate-900 focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={!itemName.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Item to Bill</span>
            </button>
          </form>

          {/* One-Tap Common Retail Items */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-slate-600">
              One-Tap Common Items (Click to add)
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {QUICK_POPULAR_ITEMS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => handleQuickPopularAdd(preset)}
                  className="flex items-center justify-between px-2.5 py-1.5 text-left text-[11px] bg-white border border-slate-200 rounded-md hover:border-teal-600 hover:bg-teal-50/40 transition-colors"
                >
                  <span className="truncate font-medium text-slate-800">{preset.name}</span>
                  <span className="font-mono tabular-nums text-slate-500 ml-1.5 shrink-0">
                    ₹{preset.rate}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Multi-Item Text Paste */}
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="quick-text-bill" className="text-xs font-medium text-slate-700">
                Paste / Type Multiple Items at Once
              </label>
              <span className="text-[11px] text-slate-500">Instant · Offline</span>
            </div>
            <textarea
              id="quick-text-bill"
              rows={2}
              value={quickText}
              onChange={(e) => setQuickText(e.target.value)}
              placeholder="e.g. 2kg Basmati Rice 240, 3pkt Maggi 42, Milk 1ltr 60"
              className="w-full text-xs bg-slate-50 border border-slate-300 rounded-md px-2.5 py-2 text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 focus:bg-white"
            />
            <button
              type="button"
              disabled={!quickText.trim()}
              onClick={() => {
                if (!quickText.trim()) return;
                onCreateFromText(quickText);
                setQuickText('');
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors"
            >
              <ListPlus className="w-3.5 h-3.5" />
              <span>Add List to Bill</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="p-4 space-y-4">
          {!imageDataUrl ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`border border-dashed rounded-md p-6 text-center transition-colors ${
                isDragging
                  ? 'border-teal-600 bg-teal-50/50'
                  : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
              }`}
            >
              <div className="mx-auto w-10 h-10 rounded-md bg-white border border-slate-200 flex items-center justify-center text-slate-500 mb-3">
                <Upload className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium text-slate-900">
                Upload any bill photo, handwritten slip, or PDF
              </p>
              <p className="text-xs text-slate-500 mt-1">
                JPG, PNG, WebP, PDF, TXT/CSV, or Ctrl+V paste
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
                >
                  Choose Photo / PDF
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Capture Photo</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative bg-slate-100 border border-slate-200 rounded-md overflow-auto max-h-[320px] min-h-[190px] flex items-center justify-center p-2">
                {isPdf ? (
                  <div className="flex flex-col items-center justify-center p-6 text-slate-700">
                    <div className="w-12 h-12 rounded-md bg-white border border-slate-200 flex items-center justify-center text-teal-700 mb-2">
                      <FileText className="w-6 h-6" />
                    </div>
                    <span className="text-xs font-semibold text-slate-900">{imageLabel}</span>
                    <span className="text-[11px] text-slate-500 mt-0.5">PDF Document Ready</span>
                  </div>
                ) : !imgFailed ? (
                  <img
                    src={imageDataUrl}
                    alt={imageLabel || 'Uploaded bill document'}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    style={{
                      transform: `scale(${zoom}) rotate(${rotation}deg)`,
                      transition: 'transform 150ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                    className="max-w-full max-h-[290px] object-contain rounded"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center p-6 text-slate-500">
                    <ImageIcon className="w-8 h-8 mb-2" />
                    <span className="text-xs font-medium">{imageLabel}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="truncate font-medium text-slate-700">{imageLabel}</span>
                <span className="font-mono tabular-nums shrink-0 ml-2">
                  {isPdf ? 'PDF' : `${Math.round(zoom * 100)}% · ${rotation}°`}
                </span>
              </div>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.pdf,application/pdf,text/plain,.txt,.csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
              e.target.value = '';
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
              e.target.value = '';
            }}
          />

          <div className="pt-2 border-t border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="doc-hint-select" className="text-xs font-medium text-slate-700">
                Output Bill Format
              </label>
              <select
                id="doc-hint-select"
                value={documentHint}
                onChange={(e) => onHintChange(e.target.value)}
                className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-800 focus:outline-none focus:border-teal-600"
              >
                <option value="">Auto (Simple or GST)</option>
                <option value="SIMPLE_BILL">Simple Bill / Cash Memo (0% GST)</option>
                <option value="PHYSICAL_ITEMS">Counter Items Photo</option>
                <option value="HANDWRITTEN_SLIP">Handwritten Slip</option>
                <option value="SUPPLIER_BILL">Supplier GST Purchase Bill</option>
              </select>
            </div>

            <button
              type="button"
              disabled={!imageDataUrl || isAnalyzing}
              onClick={onAnalyze}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              <span>{isAnalyzing ? 'Reading Items into Bill...' : 'Extract into Bill'}</span>
              {!isAnalyzing && <ArrowRight className="w-4 h-4" />}
            </button>

            {(localFileError || error) && (
              <div
                role="alert"
                className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800 space-y-2"
              >
                <div>
                  <span className="font-semibold">
                    {localFileError ? 'File notice: ' : 'Upload notice: '}
                  </span>
                  <span>{localFileError || error}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {error && imageDataUrl && !isAnalyzing && (
                    <button
                      type="button"
                      onClick={onAnalyze}
                      className="px-3 py-1 bg-red-700 text-white rounded text-[11px] font-medium hover:bg-red-800"
                    >
                      Retry Upload
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setBuilderTab('quick')}
                    className="px-3 py-1 bg-white border border-red-300 text-red-900 rounded text-[11px] font-medium hover:bg-red-100"
                  >
                    Use Quick Bill Maker
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200">
            <div className="text-xs font-medium text-slate-700 mb-2">
              Try Sample Bills &amp; Slips
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {SAMPLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={loadingPresetId === preset.id || isAnalyzing}
                  onClick={() => handleLoadPreset(preset)}
                  className="group text-left border border-slate-200 rounded-md p-2 hover:border-teal-600 hover:bg-teal-50/30 disabled:opacity-60 transition-colors"
                >
                  <div className="aspect-[4/3] w-full rounded bg-slate-100 overflow-hidden mb-1.5 border border-slate-200">
                    <img
                      src={preset.imageUrl}
                      alt={preset.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-150"
                    />
                  </div>
                  <div className="text-xs font-medium text-slate-900 truncate">
                    {loadingPresetId === preset.id ? 'Loading...' : preset.label}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{preset.subtitle}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
