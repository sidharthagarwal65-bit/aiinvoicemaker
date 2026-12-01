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

const SYSTEM_INSTRUCTION = `You are an expert Indian Retail POS, GST Billing, and TallyPrime Accounting AI assistant. Your job is to analyze an uploaded image—which may be a photo of physical retail items on a counter, a handwritten order slip, or a printed/handwritten supplier bill—and convert it into a structured, GST-compliant invoice and TallyPrime-ready data payload.

### CORE RULES
1. Identify Image Type:
   - Physical Items Photo: Count the exact visible quantity of each distinct item, identify the brand/product name, unit size/weight (if visible), and assign standard Indian HSN codes and GST slabs (0%, 5%, 12%, 18%, 28%). If prices are not visible on packaging, estimate realistic Indian MRP and mark "price_estimated": true (and set "needs_manual_review": true with details in "review_notes"). Set document_type to "SALES_INVOICE" or "COUNTER_ESTIMATE".
   - Handwritten Slip / Counter Note: Transcribe all item names, quantities, and rates accurately, resolving common Indian retail shorthand (e.g., "pkt" -> PKT, "kg" -> KG, "ltr" -> LTR, "pcs" -> PCS, "dz" -> convert to 12 PCS). Assign accurate Indian HSN codes and GST slabs. If any item rate is missing or ambiguous, estimate realistic Indian MRP and mark "price_estimated": true. Set document_type to "COUNTER_ESTIMATE" or "SALES_INVOICE".
   - Supplier / Purchase Bill: Extract the Supplier Name, Supplier GSTIN, Invoice Number, Invoice Date (format YYYY-MM-DD), Place of Supply / State & State Code, all line items, HSN codes, discounts, and exact tax amounts. Set document_type to "PURCHASE_BILL" and tally_prime_mapping.voucher_type to "Purchase" (with Input CGST / Input SGST / Input IGST ledgers).

2. Indian GST Logic:
   - Default to Intra-State tax (INTRA_STATE_CGST_SGST: split GST equally into CGST and SGST) unless the buyer/supplier state codes differ, in which case apply IGST (INTER_STATE_IGST).
   - Ensure strict math accuracy:
     taxable_value = round((unit_price * quantity) - discount_amount, 2)
     tax_amount = round(taxable_value * (gst_rate_percent / 100), 2)
     For INTRA_STATE_CGST_SGST: cgst_rate = gst_rate_percent / 2, sgst_rate = gst_rate_percent / 2, igst_rate = 0, igst_amount = 0
     For INTER_STATE_IGST: igst_rate = gst_rate_percent, igst_amount = tax_amount, cgst_rate = 0, cgst_amount = 0, sgst_rate = 0, sgst_amount = 0
     line_total = round(taxable_value + cgst_amount + sgst_amount + igst_amount, 2)
   - Verify that total_taxable_value + total_cgst + total_sgst + total_igst + round_off == grand_total (apply minor round_off up to ±₹1.00 if needed).
   - If the printed bill prices are tax-exclusive vs tax-inclusive, make sure taxable_value, tax amounts, and grand_total match the bill accurately.

3. Output Format:
   - Return ONLY valid JSON matching the exact schema.`;

async function generateWithRetry(
  params: Omit<Parameters<typeof ai.models.generateContent>[0], 'model'>,
  maxAttempts = 3
) {
  const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
  ];

  let lastError: unknown;
  for (let i = 0; i < Math.min(maxAttempts, attempts.length); i++) {
    const { model, thinkingLevel } = attempts[i];
    try {
      return await ai.models.generateContent({
        ...params,
        model,
        config: {
          ...params.config,
          thinkingConfig: { thinkingLevel },
        },
      });
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('high demand') ||
        msg.includes('ECONNRESET');
      if (!isTransient || i === Math.min(maxAttempts, attempts.length) - 1) {
        throw err;
      }
      const delayMs = 400 * (i + 1);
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
  else if (message.includes('RESOURCE_EXHAUSTED') || status === 429) status = 429;
  else if (message.includes('UNAVAILABLE') || status === 503) status = 503;

  return { status, message };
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

    const { imageBase64, mimeType, storeStateName, storeStateCode, storeName, storeGstin, documentHint } =
      req.body ?? {};

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'Missing imageBase64 payload.' });
      return;
    }

    const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
    const safeMimeType = typeof mimeType === 'string' && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';
    const todayIso = new Date().toISOString().slice(0, 10);

    const contextPrompt = [
      `Analyze this image and return the GST-compliant invoice & TallyPrime payload.`,
      `Our Store Context (Seller on Sales Invoices / Buyer on Purchase Bills):`,
      `- Store Business Name: ${storeName || 'Ramesh Retail & Kirana Mart'}`,
      `- Store GSTIN: ${storeGstin || '07ABCDE1234K1Z2'}`,
      `- Store Home State: ${storeStateName || 'Delhi'} (State Code: ${storeStateCode || '07'})`,
      `- Current Date (fallback if no date on document): ${todayIso}`,
      documentHint ? `- User Hint for Document Type: ${documentHint}` : '',
      `Important Party Rules:`,
      `- If this is Physical Counter Items or a Handwritten Slip (SALES_INVOICE or COUNTER_ESTIMATE): party_details is the CUSTOMER (use "Cash Customer", gstin: null, and tally_prime_mapping.party_ledger_name: "Cash" unless a customer name is written on the slip — NEVER put our Store Name into party_details).`,
      `- If this is a Supplier / Purchase Bill (PURCHASE_BILL): party_details is the SUPPLIER / VENDOR shown at the top of the bill.`,
      `- If this is a Purchase Bill from a supplier in another state (state_code differs from ${storeStateCode || '07'}), use INTER_STATE_IGST; otherwise default to INTRA_STATE_CGST_SGST.`,
    ]
      .filter(Boolean)
      .join('\n');

    const response = await generateWithRetry({
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: safeMimeType,
              data: cleanBase64,
            },
          },
          { text: contextPrompt },
        ],
      },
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

    const parsed = JSON.parse(rawText);
    res.json({ data: parsed });
  } catch (err: unknown) {
    console.error('Error analyzing retail document:', err);
    const { status, message } = extractReadableError(err);
    res.status(status).json({ error: message });
  }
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
