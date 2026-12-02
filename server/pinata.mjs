import { createServer } from 'node:http';
import { handleDistributionRequest } from "./distributions.mjs";

const origins = new Set(['http://localhost:5173', 'http://127.0.0.1:5173']);
const hosts = new Set(['localhost:5173', '127.0.0.1:5173', '127.0.0.1:3001', 'localhost:3001']);
export function createUploadServer({ env = process.env, fetchImpl = fetch } = {}) {
  let windowStart = 0;
  let requests = 0;
  return createServer(async (req, res) => {
    const json = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    if (!hosts.has(req.headers.host)) return json(403, { error: 'Local access only.' });
    if (handleDistributionRequest(req, res)) return;
    // This prototype is loopback-only, with strict browser origin checking, not a public API.
    if (req.method !== 'POST' || req.url !== '/api/pinata/upload-url') return json(404, { error: 'Not found.' });
    if (!origins.has(req.headers.origin) || req.headers['content-type'] !== 'application/json') {
      return json(403, { error: 'Use the local approval UI.' });
    }
    if (Date.now() - windowStart > 60_000) { windowStart = Date.now(); requests = 0; }
    if (++requests > 10) return json(429, { error: 'Too many upload requests. Try again in a minute.' });
    let body;
    try {
      let raw = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        raw += chunk;
        if (Buffer.byteLength(raw) > 2048) return json(413, { error: 'Request too large.' });
      }
      body = JSON.parse(raw);
    } catch { return json(400, { error: 'Invalid JSON request.' }); }
    if (!body || typeof body.name !== 'string' || body.name.length > 200 || !body.name.toLowerCase().endsWith('.txt') ||
        !Number.isInteger(body.size) || body.size < 1 || body.size > 100_000 || body.fictional !== true) {
      return json(400, { error: 'Select a fictional .txt file between 1 and 100,000 bytes.' });
    }
    if (!env.PINATA_JWT || !env.PINATA_GATEWAY) return json(503, { error: 'Configure PINATA_JWT and PINATA_GATEWAY in the server .env file.' });
    try {
      // Gateway remains server configuration; no environment variables are sent to the browser.
      const gateway = new URL(env.PINATA_GATEWAY.includes('://') ? env.PINATA_GATEWAY : `https://${env.PINATA_GATEWAY}`);
      if (gateway.protocol !== 'https:' || gateway.username || gateway.password) throw new Error('Invalid gateway');
      const response = await fetchImpl('https://uploads.pinata.cloud/v3/files/sign', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.PINATA_JWT}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: Math.floor(Date.now() / 1000), expires: 60,
          max_file_size: 100_000, allow_mime_types: ['text/plain'], filename: body.name }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error('Signing failed');
      const { data } = await response.json();
      const url = new URL(data);
      if (url.origin !== 'https://uploads.pinata.cloud' || url.username || url.password) throw new Error('Invalid upload URL');
      return json(200, { url: url.href });
    } catch {
      // Never forward upstream bodies/errors: they may contain credentials or signed URLs.
      return json(502, { error: 'Could not create a Pinata upload URL. Check server configuration and try again.' });
    }
  });
}
