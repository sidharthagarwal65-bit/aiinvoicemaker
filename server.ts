import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '25mb' }));

app.use('/api', (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const GST_DOCUMENT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    detection: {
      type: Type.OBJECT,
      properties: {
        is_bill_or_retail_image: { type: Type.BOOLEAN },
        detected_category: {
          type: Type.STRING,
          enum: ['SUPPLIER_BILL', 'HANDWRITTEN_SLIP', 'PHYSICAL_ITEMS', 'NOT_A_BILL'],
        },
        confidence: { type: Type.NUMBER },
        detected_summary: { type: Type.STRING },
        rejection_reason: { type: Type.STRING },
      },
      required: [
        'is_bill_or_retail_image',
        'detected_category',
        'confidence',
        'detected_summary',
        'rejection_reason',
      ],
    },
    document_type: {
      type: Type.STRING,
      enum: ['SALES_INVOICE', 'PURCHASE_BILL', 'COUNTER_ESTIMATE'],
    },
    confidence_score: { type: Type.NUMBER },
    needs_manual_review: { type: Type.BOOLEAN },
    review_notes: { type: Type.STRING },
    party_details: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        gstin: { type: Type.STRING, nullable: true },
        state: { type: Type.STRING },
        state_code: { type: Type.STRING },
      },
      required: ['name', 'gstin', 'state', 'state_code'],
    },
    invoice_meta: {
      type: Type.OBJECT,
      properties: {
        invoice_number: { type: Type.STRING },
        invoice_date: { type: Type.STRING },
        tax_type: {
          type: Type.STRING,
          enum: ['INTRA_STATE_CGST_SGST', 'INTER_STATE_IGST'],
        },
      },
      required: ['invoice_number', 'invoice_date', 'tax_type'],
    },
    line_items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          item_name: { type: Type.STRING },
          hsn_code: { type: Type.STRING },
          quantity: { type: Type.NUMBER },
          unit: {
            type: Type.STRING,
            enum: ['PCS', 'KG', 'PKT', 'BOX', 'LTR'],
          },
          unit_price: { type: Type.NUMBER },
          price_estimated: { type: Type.BOOLEAN },
          discount_amount: { type: Type.NUMBER },
          taxable_value: { type: Type.NUMBER },
          gst_rate_percent: { type: Type.NUMBER },
          cgst_rate: { type: Type.NUMBER },
          cgst_amount: { type: Type.NUMBER },
          sgst_rate: { type: Type.NUMBER },
          sgst_amount: { type: Type.NUMBER },
          igst_rate: { type: Type.NUMBER },
          igst_amount: { type: Type.NUMBER },
          line_total: { type: Type.NUMBER },
        },
        required: [
          'item_name',
          'hsn_code',
          'quantity',
          'unit',
          'unit_price',
          'price_estimated',
          'discount_amount',
          'taxable_value',
          'gst_rate_percent',
          'cgst_rate',
          'cgst_amount',
          'sgst_rate',
          'sgst_amount',
          'igst_rate',
          'igst_amount',
          'line_total',
        ],
      },
    },
    totals: {
      type: Type.OBJECT,
      properties: {
        total_taxable_value: { type: Type.NUMBER },
        total_cgst: { type: Type.NUMBER },
        total_sgst: { type: Type.NUMBER },
        total_igst: { type: Type.NUMBER },
        round_off: { type: Type.NUMBER },
        grand_total: { type: Type.NUMBER },
      },
      required: [
        'total_taxable_value',
        'total_cgst',
        'total_sgst',
        'total_igst',
        'round_off',
        'grand_total',
      ],
    },
    tally_prime_mapping: {
      type: Type.OBJECT,
      properties: {
        voucher_type: { type: Type.STRING, enum: ['Sales', 'Purchase'] },
        party_ledger_name: { type: Type.STRING },
        accounting_ledger: { type: Type.STRING },
        cgst_ledger: { type: Type.STRING },
        sgst_ledger: { type: Type.STRING },
        igst_ledger: { type: Type.STRING },
      },
      required: [
        'voucher_type',
        'party_ledger_name',
        'accounting_ledger',
        'cgst_ledger',
        'sgst_ledger',
        'igst_ledger',
      ],
    },
  },
  required: [
    'detection',
    'document_type',
    'confidence_score',
    'needs_manual_review',
    'review_notes',
    'party_details',
    'invoice_meta',
    'line_items',
    'totals',
    'tally_prime_mapping',
  ],
};

const SYSTEM_INSTRUCTION = `You are an expert Indian Retail POS, Billing, and TallyPrime Accounting AI assistant with a built-in Bill & Document Detector. Your job is to inspect ANY uploaded image or PDF—including simple kachcha bills, local cash memos, restaurant/grocery receipts, handwritten order slips, printed supplier tax invoices, screenshots, or photos of physical items—and convert it into a structured invoice payload WITHOUT blocking the user.

### STEP 1: PERMISSIVE BILL & RETAIL IMAGE DETECTOR
1. Always try your best to read and extract items from the uploaded file. Populate "detection":
   - "SUPPLIER_BILL": Any printed/digital GST invoice, supplier bill, simple retail receipt, cash memo, restaurant bill, or PDF invoice.
   - "HANDWRITTEN_SLIP": Any handwritten shopping list, kachcha bill, kirana order slip, or counter note with items/quantities/prices.
   - "PHYSICAL_ITEMS": Any photo of physical retail products, groceries, FMCG packs, or goods on a counter/shelf.
   - "NOT_A_BILL": Use ONLY if the image is completely blank or contains zero recognizable text, numbers, or retail goods.
   - Set "is_bill_or_retail_image": true for ALL bills (even very simple non-GST cash memos or partial receipts), handwritten lists, screenshots of orders/bills, and product photos. Provide a concise 1-sentence "detected_summary" and leave "rejection_reason": "".

### STEP 2: SIMPLE BILL vs GST INVOICE EXTRACTION RULES
1. Simple / Non-GST Bills & Cash Memos:
   - Not every bill is a GST or Tally invoice! If the uploaded bill/slip does NOT show GSTIN, HSN codes, or CGST/SGST/IGST tax lines (for example, a simple cash memo, local shop receipt, or kachcha slip):
     * Extract every item name, quantity, unit, and rate faithfully.
     * Set "gst_rate_percent": 0 (with cgst/sgst/igst rates & amounts = 0) and "hsn_code": "0000" (or standard HSN if obvious), and set "document_type": "COUNTER_ESTIMATE" unless the user explicitly requested a GST invoice.
2. Physical Items Photo:
   - Count visible quantities, identify product names/sizes, assign standard Indian HSN codes and GST slabs (0%, 5%, 12%, 18%, 28%). Estimate realistic Indian MRP if not printed ("price_estimated": true, "needs_manual_review": true).
3. Handwritten Slip / Counter Note:
   - Transcribe item names, quantities, and rates, resolving shorthand ("pkt" -> PKT, "kg" -> KG, "ltr" -> LTR, "pcs" -> PCS, "dz" -> 12 PCS).
4. Supplier / Purchase Tax Bill:
   - Extract Supplier Name, GSTIN (or null if simple/unregistered), Invoice Number, Date (YYYY-MM-DD), Place of Supply, line items, HSN codes, discounts, and exact tax amounts. Set "document_type": "PURCHASE_BILL" and tally_prime_mapping.voucher_type to "Purchase" (with Input CGST / Input SGST / Input IGST).
5. Strict Math Accuracy:
   - taxable_value = round((unit_price * quantity) - discount_amount, 2)
   - tax_amount = round(taxable_value * (gst_rate_percent / 100), 2)
   - Intra-state: cgst_rate = gst_rate_percent / 2, sgst_rate = gst_rate_percent / 2, igst_rate = 0, igst_amount = 0
   - Inter-state: igst_rate = gst_rate_percent, igst_amount = tax_amount, cgst_rate = 0, sgst_rate = 0
   - line_total = round(taxable_value + cgst_amount + sgst_amount + igst_amount, 2)
   - Verify total_taxable_value + total_cgst + total_sgst + total_igst + round_off == grand_total.
6. Return ONLY valid JSON matching the exact schema.`;

async function generateWithRetry(
  params: Omit<Parameters<typeof ai.models.generateContent>[0], 'model'>
) {
  const attempts: Array<{ model: string; thinkingLevel?: ThinkingLevel; useSchema: boolean }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, useSchema: true },
    { model: 'gemini-3.1-flash-lite', useSchema: true },
    { model: 'gemini-4-hydrogen', useSchema: false },
    { model: 'gemini-3.1-flash-lite', useSchema: false },
  ];

  let lastError: unknown;
  const trace: string[] = [];
  for (let i = 0; i < attempts.length; i++) {
    const { model, thinkingLevel, useSchema } = attempts[i];
    const nextConfig: Record<string, unknown> = { ...(params.config ?? {}) };
    if (thinkingLevel) {
      nextConfig.thinkingConfig = { thinkingLevel };
    }
    if (!useSchema) {
      delete nextConfig.responseSchema;
    }
    try {
      return await ai.models.generateContent({
        ...params,
        model,
        config: nextConfig,
      });
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      trace.push(`${model}(schema=${useSchema}): ${msg.slice(0, 140)}`);
      console.warn(`Gemini attempt ${i + 1}/${attempts.length} (${model}, schema=${useSchema}) failed: ${msg}`);
      const isRecoverable =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('INTERNAL') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('high demand') ||
        msg.includes('404') ||
        msg.includes('NOT_FOUND') ||
        msg.includes('400') ||
        msg.includes('ECONNRESET') ||
        msg.includes('ETIMEDOUT') ||
        msg.includes('fetch failed');
      if (!isRecoverable || i === attempts.length - 1) {
        if (err && typeof err === 'object') {
          (err as { attemptTrace?: string[] }).attemptTrace = trace;
        }
        throw err;
      }
      const delayMs = Math.min(2500, 600 * Math.pow(1.6, i));
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function extractReadableError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : 'Unexpected server error during document analysis.';
  let message = raw;
  let status = 500;

  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) {
      message = parsed.error.message;
    }
    if (typeof parsed?.error?.code === 'number') {
      status = parsed.error.code;
    }
  } catch {
    // Raw message is already plain text
  }

  if (message.includes('API_KEY_INVALID') || status === 400) status = 400;
  else if (message.includes('PERMISSION_DENIED') || status === 403) status = 403;
  else if (message.includes('NOT_FOUND') || status === 404) status = 404;
  else if (message.includes('RESOURCE_EXHAUSTED') || status === 429) status = 429;
  else if (message.includes('UNAVAILABLE') || status === 503) status = 503;

  return { status, message };
}

function resolveAllowedMimeType(rawMime: unknown, rawDataUrl?: string): string | null {
  let candidate = typeof rawMime === 'string' ? rawMime.toLowerCase().trim() : '';
  if (!candidate && typeof rawDataUrl === 'string') {
    const match = /^data:([^;,]+)[;,]/i.exec(rawDataUrl);
    if (match) candidate = match[1].toLowerCase().trim();
  }
  if (candidate === 'application/pdf') return 'application/pdf';
  if (candidate.startsWith('image/')) return candidate;
  return 'image/jpeg';
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY) });
});

app.post('/api/analyze-document', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured on the server. Please set it in Settings > Secrets.',
      });
      return;
    }

    const {
      imageBase64,
      mimeType,
      textOrder,
      storeStateName,
      storeStateCode,
      storeName,
      storeGstin,
      documentHint,
    } = req.body ?? {};

    const hasImage = typeof imageBase64 === 'string' && imageBase64.trim().length > 0;
    const hasTextOrder = typeof textOrder === 'string' && textOrder.trim().length > 0;

    if (!hasImage && !hasTextOrder) {
      res.status(400).json({ error: 'Provide either an image/PDF or a text item list to create a bill.' });
      return;
    }

    const todayIso = new Date().toISOString().slice(0, 10);

    const contextPrompt = [
      hasImage
        ? `Analyze this uploaded bill, slip, receipt, or retail photo and ALWAYS produce a usable invoice payload.`
        : `Convert this typed/pasted order list into a structured invoice payload.`,
      `Important: Simple non-GST bills, cash memos, kachcha slips, and basic receipts without GSTIN/HSN are completely valid — extract their items with 0% GST if no GST is shown on the bill.`,
      `Our Store Context (Seller on Sales Invoices / Buyer on Purchase Bills):`,
      `- Store Business Name: ${storeName || 'Ramesh Retail & Kirana Mart'}`,
      `- Store GSTIN: ${storeGstin || '07ABCDE1234K1Z2'}`,
      `- Store Home State: ${storeStateName || 'Delhi'} (State Code: ${storeStateCode || '07'})`,
      `- Current Date (fallback if no date on document): ${todayIso}`,
      documentHint ? `- User Hint for Document Type: ${documentHint}` : '',
      hasTextOrder ? `\nOrder / Bill Text:\n${textOrder.trim()}` : '',
      `Important Party Rules:`,
      `- If this is Physical Counter Items, a Simple Cash Memo, or a Handwritten Slip (SALES_INVOICE or COUNTER_ESTIMATE): party_details is the CUSTOMER (use "Cash Customer", gstin: null, and tally_prime_mapping.party_ledger_name: "Cash" unless a customer name is written on the slip — NEVER put our Store Name into party_details).`,
      `- If this is a Supplier / Purchase Bill (PURCHASE_BILL): party_details is the SUPPLIER / VENDOR shown at the top of the bill.`,
      `- If this is a Purchase Bill from a supplier in another state (state_code differs from ${storeStateCode || '07'}), use INTER_STATE_IGST; otherwise default to INTRA_STATE_CGST_SGST.`,
    ]
      .filter(Boolean)
      .join('\n');

    const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];
    if (hasImage) {
      const safeMimeType = resolveAllowedMimeType(mimeType, imageBase64) || 'image/jpeg';
      const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
      if (!cleanBase64 || cleanBase64.length < 32) {
        res.status(400).json({ error: 'Uploaded file appears empty or corrupted. Please choose another image.' });
        return;
      }
      parts.push({
        inlineData: {
          mimeType: safeMimeType,
          data: cleanBase64,
        },
      });
    }
    parts.push({ text: contextPrompt });

    const response = await generateWithRetry({
      contents: { parts },
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: GST_DOCUMENT_RESPONSE_SCHEMA,
      },
    });

    const rawText = response.text;
    if (!rawText) {
      res.status(502).json({ error: 'Model returned an empty response. Please try again with a clearer image.' });
      return;
    }

    const cleanedJsonText = rawText
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    const parsed = JSON.parse(cleanedJsonText);
    const { detection, ...rawInvoiceData } = parsed ?? {};

    const defaultState = String(storeStateName || 'Delhi');
    const defaultStateCode = String(storeStateCode || '07');
    const allowedUnits = new Set(['PCS', 'KG', 'PKT', 'BOX', 'LTR']);
    const normalizedItems = Array.isArray(rawInvoiceData.line_items)
      ? rawInvoiceData.line_items.map((item: Record<string, unknown>) => {
          const rawUnit = String(item?.unit || 'PCS').toUpperCase();
          return {
            item_name: String(item?.item_name || 'Retail Item').trim() || 'Retail Item',
            hsn_code: String(item?.hsn_code || '0000').trim() || '0000',
            quantity: Number(item?.quantity) > 0 ? Number(item.quantity) : 1,
            unit: allowedUnits.has(rawUnit) ? rawUnit : 'PCS',
            unit_price: Number.isFinite(Number(item?.unit_price)) ? Math.max(0, Number(item.unit_price)) : 0,
            price_estimated: Boolean(item?.price_estimated),
            discount_amount: Number.isFinite(Number(item?.discount_amount))
              ? Math.max(0, Number(item.discount_amount))
              : 0,
            taxable_value: Number.isFinite(Number(item?.taxable_value)) ? Number(item.taxable_value) : 0,
            gst_rate_percent: Number.isFinite(Number(item?.gst_rate_percent))
              ? Math.max(0, Number(item.gst_rate_percent))
              : 0,
            cgst_rate: Number.isFinite(Number(item?.cgst_rate)) ? Number(item.cgst_rate) : 0,
            cgst_amount: Number.isFinite(Number(item?.cgst_amount)) ? Number(item.cgst_amount) : 0,
            sgst_rate: Number.isFinite(Number(item?.sgst_rate)) ? Number(item.sgst_rate) : 0,
            sgst_amount: Number.isFinite(Number(item?.sgst_amount)) ? Number(item.sgst_amount) : 0,
            igst_rate: Number.isFinite(Number(item?.igst_rate)) ? Number(item.igst_rate) : 0,
            igst_amount: Number.isFinite(Number(item?.igst_amount)) ? Number(item.igst_amount) : 0,
            line_total: Number.isFinite(Number(item?.line_total)) ? Number(item.line_total) : 0,
          };
        })
      : [];

    const invoiceData = {
      document_type: rawInvoiceData.document_type || 'COUNTER_ESTIMATE',
      confidence_score: Number.isFinite(rawInvoiceData.confidence_score) ? rawInvoiceData.confidence_score : 0.9,
      needs_manual_review: Boolean(rawInvoiceData.needs_manual_review),
      review_notes: typeof rawInvoiceData.review_notes === 'string' ? rawInvoiceData.review_notes : '',
      party_details: {
        name: rawInvoiceData.party_details?.name || 'Cash Customer',
        gstin: rawInvoiceData.party_details?.gstin ?? null,
        state: rawInvoiceData.party_details?.state || defaultState,
        state_code: rawInvoiceData.party_details?.state_code || defaultStateCode,
      },
      invoice_meta: {
        invoice_number: rawInvoiceData.invoice_meta?.invoice_number || `INV-${String(Date.now()).slice(-4)}`,
        invoice_date: rawInvoiceData.invoice_meta?.invoice_date || todayIso,
        tax_type: rawInvoiceData.invoice_meta?.tax_type || 'INTRA_STATE_CGST_SGST',
      },
      line_items: normalizedItems,
      totals: rawInvoiceData.totals ?? {
        total_taxable_value: 0,
        total_cgst: 0,
        total_sgst: 0,
        total_igst: 0,
        round_off: 0,
        grand_total: 0,
      },
      tally_prime_mapping: {
        voucher_type: rawInvoiceData.tally_prime_mapping?.voucher_type || 'Sales',
        party_ledger_name: rawInvoiceData.tally_prime_mapping?.party_ledger_name || 'Cash',
        accounting_ledger: rawInvoiceData.tally_prime_mapping?.accounting_ledger || 'GST Sales @ 0%',
        cgst_ledger: rawInvoiceData.tally_prime_mapping?.cgst_ledger || 'Output CGST',
        sgst_ledger: rawInvoiceData.tally_prime_mapping?.sgst_ledger || 'Output SGST',
        igst_ledger: rawInvoiceData.tally_prime_mapping?.igst_ledger || 'Output IGST',
      },
    };

    // Ensure the user ALWAYS gets a workable bill/invoice without being blocked
    if (invoiceData.line_items.length === 0) {
      invoiceData.needs_manual_review = true;
      invoiceData.review_notes =
        invoiceData.review_notes ||
        detection?.rejection_reason ||
        'Could not clearly read individual line items from this photo. Added an editable row so you can enter items manually.';
      invoiceData.line_items = [
        {
          item_name: 'Retail Item (Edit Name)',
          hsn_code: '0000',
          quantity: 1,
          unit: 'PCS',
          unit_price: 0,
          price_estimated: true,
          discount_amount: 0,
          taxable_value: 0,
          gst_rate_percent: 0,
          cgst_rate: 0,
          cgst_amount: 0,
          sgst_rate: 0,
          sgst_amount: 0,
          igst_rate: 0,
          igst_amount: 0,
          line_total: 0,
        },
      ];
    }

    res.json({
      detected: true,
      detection: detection ?? {
        is_bill_or_retail_image: true,
        detected_category: 'SUPPLIER_BILL',
        confidence: 0.9,
        detected_summary: 'Bill or retail document extracted.',
        rejection_reason: '',
      },
      data: invoiceData,
    });
  } catch (err: unknown) {
    console.error('Error analyzing retail document:', err);
    const { status, message } = extractReadableError(err);
    res.status(status).json({ error: message });
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Requested API endpoint was not found.' });
});

app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.too.large') {
    res.status(413).json({ error: 'Uploaded image is too large. Please use a photo under 20 MB.' });
    return;
  }
  if (err instanceof SyntaxError) {
    res.status(400).json({ error: 'Invalid JSON request payload.' });
    return;
  }
  next(err);
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VyaparLedger server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
