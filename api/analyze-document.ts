import type { IncomingMessage, ServerResponse } from 'http';
import { analyzeBillPayload, type AnalyzeBillRequestBody } from '../lib/billExtractor.ts';

interface VercelRequest extends IncomingMessage {
  body?: unknown;
}

async function readJsonBody(req: VercelRequest): Promise<AnalyzeBillRequestBody> {
  if (req.body && typeof req.body === 'object') {
    return req.body as AnalyzeBillRequestBody;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body) as AnalyzeBillRequestBody;
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as AnalyzeBillRequestBody;
}

export default async function handler(req: VercelRequest, res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Method not allowed. Use POST.' }));
    return;
  }

  try {
    const body = await readJsonBody(req);
    const result = await analyzeBillPayload(body);
    res.statusCode = result.status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(result.body));
  } catch (err: unknown) {
    const message =
      err instanceof SyntaxError
        ? 'Invalid JSON request payload.'
        : err instanceof Error
          ? err.message
          : 'Unexpected error processing bill upload.';
    res.statusCode = err instanceof SyntaxError ? 400 : 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: message }));
  }
}
