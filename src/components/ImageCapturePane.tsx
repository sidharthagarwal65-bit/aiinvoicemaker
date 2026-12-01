import React, { useRef, useState } from 'react';
import { Upload, Camera, ZoomIn, ZoomOut, RotateCw, Trash2, ArrowRight, Image as ImageIcon } from 'lucide-react';
import { SAMPLE_PRESETS, SampleDocumentPreset } from '../types/gst';
import { compressImageDataUrl } from '../utils/imageCompress';

interface ImageCapturePaneProps {
  imageDataUrl: string | null;
  imageLabel: string;
  documentHint: string;
  isAnalyzing: boolean;
  error: string | null;
  onImageSelected: (dataUrl: string, mimeType: string, label: string, hint?: string) => void;
  onClearImage: () => void;
  onHintChange: (hint: string) => void;
  onAnalyze: () => void;
}

export function ImageCapturePane({
  imageDataUrl,
  imageLabel,
  documentHint,
  isAnalyzing,
  error,
  onImageSelected,
  onClearImage,
  onHintChange,
  onAnalyze,
}: ImageCapturePaneProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [loadingPresetId, setLoadingPresetId] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [localFileError, setLocalFileError] = useState<string | null>(null);

  const processRawDataUrl = async (rawDataUrl: string, label: string, hint?: string) => {
    const { dataUrl, mimeType } = await compressImageDataUrl(rawDataUrl);
    setZoom(1);
    setRotation(0);
    setImgFailed(false);
    setLocalFileError(null);
    onImageSelected(dataUrl, mimeType, label, hint);
  };

  const handleFile = (file: File) => {
    const looksLikeImage =
      file.type.startsWith('image/') ||
      /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(file.name);
    if (!looksLikeImage) {
      setLocalFileError(`"${file.name}" is not a supported image file. Please upload a JPG, PNG, or WebP image.`);
      return;
    }
    setLocalFileError(null);
    const reader = new FileReader();
    reader.onerror = () => {
      setLocalFileError('Unable to read the selected file. Please try another image.');
    };
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void processRawDataUrl(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLoadPreset = async (preset: SampleDocumentPreset) => {
    try {
      setLoadingPresetId(preset.id);
      const res = await fetch(preset.imageUrl);
      const blob = await res.blob();
      const reader = new FileReader();
      reader.onload = async () => {
        if (typeof reader.result === 'string') {
          await processRawDataUrl(reader.result, preset.label, preset.hint);
        }
        setLoadingPresetId(null);
      };
      reader.readAsDataURL(blob);
    } catch {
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
            Source Image Inspection
          </h2>
          <p className="text-xs text-slate-500 truncate">
            Counter items, handwritten kirana note, or supplier GST bill
          </p>
        </div>
        {imageDataUrl && (
          <div className="flex items-center gap-1 shrink-0">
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
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setRotation(0);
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
              Drop a retail photo, slip, or invoice here
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Auto-generates invoice on upload · Supports JPG, PNG, WebP, or Ctrl+V paste
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
              >
                Choose Image File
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
            <div className="relative bg-slate-100 border border-slate-200 rounded-md overflow-auto max-h-[340px] min-h-[220px] flex items-center justify-center p-2">
              {!imgFailed ? (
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
                {Math.round(zoom * 100)}% · {rotation}°
              </span>
            </div>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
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
            if (file) handleFile(file);
            e.target.value = '';
          }}
        />

        <div className="pt-2 border-t border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between">
            <label htmlFor="doc-hint-select" className="text-xs font-medium text-slate-700">
              Document Detection Mode
            </label>
            <select
              id="doc-hint-select"
              value={documentHint}
              onChange={(e) => onHintChange(e.target.value)}
              className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            >
              <option value="">Auto-detect (Recommended)</option>
              <option value="PHYSICAL_ITEMS">Physical Retail Items Photo</option>
              <option value="HANDWRITTEN_SLIP">Handwritten Counter Slip</option>
              <option value="SUPPLIER_BILL">Printed / Handwritten Supplier Bill</option>
            </select>
          </div>

          <button
            type="button"
            disabled={!imageDataUrl || isAnalyzing}
            onClick={onAnalyze}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <span>{isAnalyzing ? 'Extracting Line Items & GST...' : 'Analyze & Generate GST Invoice'}</span>
            {!isAnalyzing && <ArrowRight className="w-4 h-4" />}
          </button>

          {(localFileError || error) && (
            <div
              role="alert"
              className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800 space-y-2"
            >
              <div>
                <span className="font-semibold">
                  {localFileError ? 'File error: ' : 'Extraction failed: '}
                </span>
                <span>{localFileError || error}</span>
              </div>
              {error && imageDataUrl && !isAnalyzing && (
                <button
                  type="button"
                  onClick={onAnalyze}
                  className="px-3 py-1 bg-red-700 text-white rounded text-[11px] font-medium hover:bg-red-800"
                >
                  Retry Extraction
                </button>
              )}
            </div>
          )}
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
