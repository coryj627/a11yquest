import { hash } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import https from 'node:https';
import { isAbsolute, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fields } from '../skills/a11yquest-interview/scripts/route.mjs';
import { publicAddress } from '../skills/a11yquest-playwright/scripts/public-guest.mjs';

const model = 'claude-sonnet-5-5';
const effort = 'medium';
// Standard list prices in microdollars per token. No cache, tools or fast tier.
const inputPrice = 2;
const outputPrice = 10;
const inputLimit = 16384;
const outputLimit = 1024;
const reserveCents = Math.ceil((inputLimit * inputPrice + outputLimit * outputPrice) / 10000);
const project = fileURLToPath(new URL('../', import.meta.url));

function privateFile(path, root) {
  if (!isAbsolute(path)) throw new Error();
  const file = realpathSync(path);
  for (const dir of [project, root]) {
    const from = relative(realpathSync(dir), file);
    if (!isAbsolute(from) && !/^\.\.[\\/]/.test(from)) throw new Error();
  }
  const stat = statSync(file);
  if (!stat.isFile() || stat.size > 8192 || (process.platform !== 'win32' && (stat.mode & 0o077))) throw new Error();
  return readFileSync(file, 'utf8').trim();
}

const unusableResponse = Object.freeze({ failure: 'invalid', invalidReason: 'response' });

async function post(endpoint, key, body, signal) {
  const response = await new Promise((resolve, reject) => {
    const request = https.request(endpoint, { method: 'POST', agent: false, signal, rejectUnauthorized: true,
      headers: { 'content-type': 'application/json', 'anthropic-version': '2023-06-01', 'x-api-key': key } }, resolve);
    request.on('error', reject);
    request.end(body);
  });
  try {
    const status = response.statusCode;
    if ([401, 403].includes(status)) return { failure: 'authentication' };
    if (status === 404) return { failure: 'unavailable' };
    if (status !== 200) return { failure: 'provider' };
    if (!/^application\/json(?:\s*;|$)/i.test(response.headers['content-type'])) return unusableResponse;
    const chunks = [];
    let size = 0;
    for await (const chunk of response) {
      size += chunk.length;
      if (size > 65536) return unusableResponse;
      chunks.push(chunk);
    }
    if (!response.complete) return unusableResponse;
    try { return { message: JSON.parse(Buffer.concat(chunks)) }; }
    catch { return unusableResponse; }
  } finally {
    response.destroy();
  }
}

// Load at review and again at release. The secret stays in this server-side
// closure. Neither the author nor observed content supplies a recipient.
export function anthropic(path, root) {
  // Node's HTTP debug trace can include credentials from request headers.
  if (process.env.NODE_DEBUG || process.env.NODE_DEBUG_NATIVE) throw new Error();
  const config = JSON.parse(privateFile(path, root));
  fields(config, ['endpoint', 'keyFile', 'model', 'effort', 'maxCalls', 'timeoutMs', 'totalMs', 'maxCents', 'totalCents']);
  const { endpoint, keyFile, maxCalls = 3, timeoutMs = 30000, totalMs = 90000,
    maxCents = reserveCents, totalCents = 3 * reserveCents } = config;
  if (publicAddress(endpoint).pathname !== '/v1/messages' ||
      ('model' in config && config.model !== model) || ('effort' in config && config.effort !== effort)) throw new Error();
  for (const [value, ceiling] of [[maxCalls, 8], [timeoutMs, 150000], [totalMs, 450000],
    [maxCents, 30], [totalCents, 90]]) {
    if (!Number.isSafeInteger(value) || value < 1 || value > ceiling) throw new Error();
  }
  const key = privateFile(keyFile, root);
  if (!/^[\x21-\x7e]{12,512}$/.test(key) || endpoint.includes(key)) throw new Error();
  const recipient = { provider: 'Anthropic Messages', endpoint, model, effort };
  return {
    recipient, limits: { maxCalls, timeoutMs, totalMs, maxCents, totalCents, reserveCents, inputLimit, outputLimit },
    identity: hash('sha256', key),
    encode(system, context, schema) {
      const body = JSON.stringify({ model, max_tokens: outputLimit, system,
        messages: [{ role: 'user', content: JSON.stringify(context, null, 2) }],
        output_config: { effort, format: { type: 'json_schema', schema } } }, null, 2);
      // Reserve an extra 4096 input tokens for framing and schema overhead.
      if (Buffer.byteLength(body) > inputLimit - 4096 || body.includes(key)) throw new Error();
      return body;
    },
    async send(body, signal, metrics) {
      const response = await post(endpoint, key, body, signal);
      if (response.failure) return response;
      const { message } = response;
      if (message?.type !== 'message' || message.role !== 'assistant') return unusableResponse;
      // Retain a known legacy mismatch for the private receipt only.
      metrics.actualModel = [model, 'claude-sonnet-4-6'].includes(message.model) ? message.model : 'unknown';
      if (message.model !== model) return { failure: 'model' };
      const { input_tokens: input, output_tokens: output, cache_creation_input_tokens: created = 0,
        cache_read_input_tokens: cached = 0 } = message.usage ?? {};
      if (![input, output].every(n => Number.isSafeInteger(n) && n >= 0) || created !== 0 || cached !== 0) {
        return { failure: 'usage' };
      }
      metrics.usage = { input, output };
      metrics.estimatedMicroUsd = input * inputPrice + output * outputPrice;
      if (input > inputLimit || output > outputLimit) return { failure: 'overrun' };
      const blocks = message.content;
      if (message.stop_reason !== 'end_turn' || !Array.isArray(blocks) ||
          blocks.at(-1)?.type !== 'text' || typeof blocks.at(-1).text !== 'string' ||
          blocks.slice(0, -1).some(b => !['thinking', 'redacted_thinking'].includes(b?.type))) {
        return { failure: 'invalid', invalidReason: 'content' };
      }
      try { return { proposal: JSON.parse(blocks.at(-1).text) }; }
      catch { return { failure: 'invalid', invalidReason: 'json' }; }
    },
  };
}
