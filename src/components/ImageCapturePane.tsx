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
  ScanSearch,
  CheckCircle2,
  Info,
} from 'lucide-react';
import {
  BillDetectionResult,
  DetectedImageCategory,
  SAMPLE_PRESETS,
  SampleDocumentPreset,
} from '../types/gst';
import { compressImageDataUrl } from '../utils/imageCompress';

interface ImageCapturePaneProps {
  imageDataUrl: string | null;
  imageMimeType: string;
  imageLabel: string;
  documentHint: string;
  isAnalyzing: boolean;
  error: string | null;
  detectionResult: BillDetectionResult | null;
  onImageSelected: (dataUrl: string, mimeType: string, label: string, hint?: string) => void;
  onClearImage: () => void;
  onHintChange: (hint: string) => void;
  onAnalyze: () => void;
  onCreateFromText: (text: string) => void;
  onCreateBlankManual: () => void;
}

const CATEGORY_LABELS: Record<DetectedImageCategory, string> = {
  SUPPLIER_BILL: 'Bill / Receipt Detected',
  HANDWRITTEN_SLIP: 'Handwritten Slip / Note',
  PHYSICAL_ITEMS: 'Physical Counter Items',
  NOT_A_BILL: 'Best-Effort Extraction',
};

export function ImageCapturePane({
  imageDataUrl,
  imageMimeType,
  imageLabel,
  documentHint,
  isAnalyzing,
  error,
  detectionResult,
  onImageSelected,
  onClearImage,
  onHintChange,
  onAnalyze,
  onCreateFromText,
  onCreateBlankManual,
}: ImageCapturePaneProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [loadingPresetId, setLoadingPresetId] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [localFileError, setLocalFileError] = useState<string | null>(null);
  const [quickText, setQuickText] = useState('');

  const isPdf = imageMimeType === 'application/pdf';

  const processRawDataUrl = async (rawDataUrl: string, label: string, hint?: string) => {
    try {
      const { dataUrl, mimeType } = await compressImageDataUrl(rawDataUrl);
      setZoom(1);
      setRotation(0);
      setImgFailed(false);
      setLocalFileError(null);
      onImageSelected(dataUrl, mimeType, label, hint);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to prepare this file. Please choose a valid image or PDF bill.';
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
        err instanceof Error ? err.message : 'Unable to load sample retail image.'
      );
      setLoadingPresetId(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  return (
    <section className="bg-white border border-slate-200 rounded-lg flex flex-col">
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-slate-900 truncate">
            Bill &amp; Retail Image Detector
          </h2>
          <p className="text-xs text-slate-500 truncate">
            Works with simple cash memos, handwritten notes, GST bills &amp; counter photos
          </p>
        </div>
        {imageDataUrl && (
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
              title="Remove image"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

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
              Drop any bill, cash memo, slip, or photo here
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Creates simple or GST bills automatically · JPG, PNG, WebP, PDF, TXT/CSV, or Ctrl+V
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
              >
                Choose Bill / Photo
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
            <div className="relative bg-slate-100 border border-slate-200 rounded-md overflow-auto max-h-[340px] min-h-[200px] flex items-center justify-center p-2">
              {isPdf ? (
                <div className="flex flex-col items-center justify-center p-6 text-slate-700">
                  <div className="w-12 h-12 rounded-md bg-white border border-slate-200 flex items-center justify-center text-teal-700 mb-2">
                    <FileText className="w-6 h-6" />
                  </div>
                  <span className="text-xs font-semibold text-slate-900">{imageLabel}</span>
                  <span className="text-[11px] text-slate-500 mt-0.5">
                    PDF Invoice Document Ready for Extraction
                  </span>
                </div>
              ) : !imgFailed ? (
                <img
                  src={imageDataUrl}
                  alt={imageLabel || 'Uploaded retail document'}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  style={{
                    transform: `scale(${zoom}) rotate(${rotation}deg)`,
                    transition: 'transform 150ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                  className="max-w-full max-h-[310px] object-contain rounded"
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

            {isAnalyzing && (
              <div className="p-2.5 rounded-md border border-teal-200 bg-teal-50/70 flex items-center gap-2 text-xs text-teal-900">
                <ScanSearch className="w-4 h-4 text-teal-700 shrink-0" />
                <span>
                  <span className="font-semibold">Bill Detector:</span> Reading items &amp; creating bill...
                </span>
              </div>
            )}

            {!isAnalyzing && detectionResult && (
              <div
                className={`p-2.5 rounded-md border text-xs space-y-0.5 ${
                  detectionResult.detected_category === 'NOT_A_BILL'
                    ? 'border-slate-300 bg-slate-50 text-slate-800'
                    : 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {detectionResult.detected_category === 'NOT_A_BILL' ? (
                    <Info className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  )}
                  <span>
                    {CATEGORY_LABELS[detectionResult.detected_category]} ·{' '}
                    <span className="font-mono tabular-nums">
                      {Math.round((detectionResult.confidence || 0) * 100)}%
                    </span>
                  </span>
                </div>
                {detectionResult.detected_summary && (
                  <p className="text-[11px] opacity-85 pl-5">
                    {detectionResult.detected_summary}
                  </p>
                )}
              </div>
            )}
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
              Bill Mode
            </label>
            <select
              id="doc-hint-select"
              value={documentHint}
              onChange={(e) => onHintChange(e.target.value)}
              className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            >
              <option value="">Auto-detect (Simple or GST)</option>
              <option value="SIMPLE_BILL">Simple Bill / Cash Memo (No GST)</option>
              <option value="PHYSICAL_ITEMS">Physical Retail Items Photo</option>
              <option value="HANDWRITTEN_SLIP">Handwritten Counter Slip</option>
              <option value="SUPPLIER_BILL">Printed / GST Supplier Bill</option>
            </select>
          </div>

          <button
            type="button"
            disabled={!imageDataUrl || isAnalyzing}
            onClick={onAnalyze}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <span>
              {isAnalyzing ? 'Reading & Creating Bill...' : 'Create Bill / Invoice'}
            </span>
            {!isAnalyzing && <ArrowRight className="w-4 h-4" />}
          </button>

          {(localFileError || error) && (
            <div
              role="alert"
              className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800 space-y-2"
            >
              <div>
                <span className="font-semibold">
                  {localFileError ? 'File notice: ' : 'Extraction notice: '}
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
                    Retry Extraction
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCreateBlankManual}
                  className="px-3 py-1 bg-white border border-red-300 text-red-900 rounded text-[11px] font-medium hover:bg-red-100"
                >
                  Make Blank Bill Manually
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-slate-200 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="quick-text-bill" className="text-xs font-medium text-slate-700">
              Quick Bill from Text / Item List
            </label>
            <span className="text-[11px] text-slate-500">Works offline</span>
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
            }}
            className="w-full px-3 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors"
          >
            Make Bill from Text
          </button>
        </div>

        <div className="pt-3 border-t border-slate-200">
          <div className="text-xs font-medium text-slate-700 mb-2">
            Sample Retail Scenarios (One-Click Load &amp; Extract)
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
    </section>
  );
}
