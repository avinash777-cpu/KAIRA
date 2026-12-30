/**
 * Minimal HTTP server exposing the holographic response backend.
 *
 * Built on Node.js built-ins only (no Express, no extra dependencies). A single
 * SSE endpoint accepts a user message, streams genuine AI response chunks, and
 * emits the typed lifecycle event contract. The server is intentionally small:
 * it does not own auth, file management, system control, or browsing.
 *
 * Frontend integration contract:
 *   POST /v1/responses  { message, taskId?, taskKind?, stream? }
 *     → text/event-stream of ResponseEvent frames
 *   POST /v1/tts        { text, lang?, voice? }
 *     → audio/mpeg bytes (never cached, never written to disk)
 *   GET  /v1/health     → { ok, configured, activeCount, tts }
 */

import dotenv from 'dotenv';
dotenv.config({ path: new URL('../.env', import.meta.url) });

import { createServer, type Server as HttpServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { ResponseService } from './responseService';
import { BackendConfig, ResponseRequest } from './types';
import { getSystemMetrics } from './systemMetrics';
import {
  TtsRateLimiter,
  describeSynthesisError,
  TtsService,
  TtsValidationError,
  validateTtsRequest,
} from './ttsService';
import { SttService, SttNotConfiguredError, SttProviderError, SttTimeoutError, SttDeadlineError } from './sttService';
import type { SttResult } from './sttService';
import { handleHud } from './hud-backend.mjs';
import { AppLauncher } from './appLauncher';
import { FileFinder } from './fileFinder';
import { ScreenReader } from './screenReader';
import { listFolder } from './computer';
import { performAction, type Action } from './actions';
import { TaskPlanner } from './taskPlanner';
import { IntentRouter } from './intentRouter';

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';

function jsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let buf = '';
    req.on('data', (chunk) => { buf += chunk; });
    req.on('end', () => {
      if (!buf.trim()) resolve(null);
      else {
        try { resolve(JSON.parse(buf)); } catch (err) { reject(new Error('invalid json')); }
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': String(Buffer.byteLength(body)),
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  });
  res.end(body);
}

function sendSseHeaders(res: ServerResponse): void {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  });
}

async function handleSttRequest(req: IncomingMessage, res: ServerResponse, stt: SttService): Promise<SttResult> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    req.on('end', async () => {
      try {
        const buffer = Buffer.concat(chunks);
        if (buffer.length === 0) {
          reject(new SttProviderError('Empty audio data'));
          return;
        }
        const contentType = req.headers['content-type'] ?? '';
        const boundaryMatch = contentType.match(/boundary=([^;]+)/);
        if (!boundaryMatch) {
          reject(new SttProviderError('Missing multipart boundary'));
          return;
        }
        const boundary = boundaryMatch[1].replace(/^"|"$/g, '');
        const result = await parseMultipartAudio(buffer, boundary, stt);
        resolve(result);
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function parseMultipartAudio(buffer: Buffer, boundary: string, stt: SttService): Promise<SttResult> {
  const delimiter = Buffer.from(`--${boundary}`);
  const parts = splitMultipart(buffer, delimiter);
  for (const part of parts) {
    const headerEnd = part.indexOf(Buffer.from('\r\n\r\n'));
    if (headerEnd === -1) continue;
    const headers = part.slice(0, headerEnd).toString();
    const body = part.slice(headerEnd + 4);
    if (headers.includes('name="file"') || headers.includes("name='file'")) {
      const contentTypeMatch = headers.match(/Content-Type:\s*([^\r\n]+)/i);
      const mimeType = contentTypeMatch ? contentTypeMatch[1].trim() : 'audio/webm';
      return stt.transcribe(body, mimeType);
    }
  }
  return Promise.reject(new SttProviderError('No audio file found in multipart data'));
}

function splitMultipart(buffer: Buffer, delimiter: Buffer): Buffer[] {
  const parts: Buffer[] = [];
  let start = 0;
  while (true) {
    const idx = buffer.indexOf(delimiter, start);
    if (idx === -1) break;
    if (idx > start) {
      const part = buffer.slice(start, idx);
      if (part.length > 2) parts.push(part.slice(0, -2)); // Remove trailing \r\n
    }
    start = idx + delimiter.length;
    if (buffer.slice(start, start + 2).equals(Buffer.from('--'))) break; // End boundary
  }
  return parts;
}

export interface BackendServerOptions {
  tts?: TtsService;
  ttsRateLimiter?: TtsRateLimiter;
  sttRateLimiter?: TtsRateLimiter;
  apps?: AppLauncher;
  files?: FileFinder;
  stt?: SttService;
}

export function createBackendServer(
  service: ResponseService,
  options: BackendServerOptions = {},
): HttpServer {
  const tts = options.tts ?? new TtsService();
  // One request per spoken sentence, so speech needs far more headroom than
  // recognition and must not share its budget.
  const ttsRateLimiter = options.ttsRateLimiter ?? new TtsRateLimiter(120, 60_000);
  const sttRateLimiter = options.sttRateLimiter ?? new TtsRateLimiter(30, 60_000);
  const stt = options.stt ?? new SttService();
  const apps = options.apps ?? new AppLauncher();
  const files = options.files ?? new FileFinder();
  const screenReader = new ScreenReader();
  const planner = new TaskPlanner();
  const intents = new IntentRouter();

  return createServer(async (req, res) => {
    if (handleHud(req, res)) return;
    const url = new URL(req.url ?? '', `http://${HOST}:${PORT}`);
    const method = req.method ?? 'GET';
    const path = url.pathname;

    // CORS preflight.
    if (method === 'OPTIONS') {
      if (path === '/api/stt' || path === '/v1/stt' || path === '/api/tts' || path === '/v1/tts') {
        console.log(`[backend] OPTIONS ${path} -> 204 (CORS preflight, origin=${req.headers.origin ?? 'none'})`);
      }
      res.writeHead(204, {
        'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
      });
      res.end();
      return;
    }

    // Health.
    if (path === '/v1/health' && method === 'GET') {
      sendJson(res, 200, {
        ok: true,
        configured: service.isConfigured,
        activeCount: service.activeCount,
        service: 'holographic-response-backend',
        tts: { available: true },
      });
      return;
    }

    // What a sentence means. Only KAIRA's own page may ask.
    if (path === '/v1/intent' && method === 'POST') {
      const origin = req.headers.origin;
      if (origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        sendJson(res, 403, { error: { code: 'forbidden_origin' } });
        return;
      }
      try {
        const body = await jsonBody(req) as { text?: unknown; filesOnScreen?: unknown; screenPanelOpen?: unknown };
        if (!intents.configured || typeof body?.text !== 'string' || !body.text.trim()) {
          sendJson(res, 200, { intent: 'chat' });
          return;
        }
        sendJson(res, 200, await intents.route(body.text, {
          filesOnScreen: Math.max(0, Number(body.filesOnScreen) || 0),
          screenPanelOpen: body.screenPanelOpen === true,
        }));
      } catch {
        sendJson(res, 200, { intent: 'chat' });
      }
      return;
    }

    // Folder names (Desktop, Documents, ...). Only KAIRA's own page may ask.
    if (path === '/v1/computer/list' && method === 'GET') {
      const origin = req.headers.origin;
      if (origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        sendJson(res, 403, { error: { code: 'forbidden_origin' } });
        return;
      }
      try {
        const listing = await listFolder(url.searchParams.get('where') ?? '');
        if (!listing) {
          sendJson(res, 404, { error: { code: 'unknown_place' } });
          return;
        }
        sendJson(res, 200, listing);
      } catch (err) {
        console.log(`[backend] folder list failed: ${(err as NodeJS.ErrnoException).code ?? 'unknown'}`);
        sendJson(res, 403, { error: { code: 'folder_unreadable' } });
      }
      return;
    }

    // Instant actions press keys and click, so a page Origin on this machine is required (not just allowed).
    if (path === '/v1/actions' && method === 'POST') {
      if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.origin ?? '')
        || !(req.headers['content-type'] ?? '').startsWith('application/json')) {
        sendJson(res, 403, { error: { code: 'forbidden_origin' } });
        return;
      }
      try {
        const result = await performAction(await jsonBody(req) as Action);
        sendJson(res, result === 'invalid' ? 400 : 200, { result });
      } catch {
        console.error('[backend] action failed');
        sendJson(res, 500, { result: 'failed' });
      }
      return;
    }

    // One step of an on-screen task; same strict origin rule as actions.
    if (path === '/v1/task/step' && method === 'POST') {
      if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.origin ?? '')) {
        sendJson(res, 403, { error: { code: 'forbidden_origin' } });
        return;
      }
      if (!planner.configured) {
        sendJson(res, 503, { error: { code: 'task_not_configured' } });
        return;
      }
      if (Number(req.headers['content-length'] ?? 0) > 2_000_000) {
        sendJson(res, 413, { error: { code: 'image_too_large' } });
        return;
      }
      try {
        const body = await jsonBody(req) as { image?: unknown; goal?: unknown; history?: unknown };
        if (typeof body?.image !== 'string' || !/^data:image\/(jpeg|png);base64,/.test(body.image) || typeof body.goal !== 'string') {
          sendJson(res, 400, { error: { code: 'bad_request' } });
          return;
        }
        const history = Array.isArray(body.history) ? body.history.filter((h): h is string => typeof h === 'string') : [];
        sendJson(res, 200, await planner.next(body.image, body.goal, history));
      } catch (err) {
        const busy = err instanceof Error && /planner_(429|5\d\d)/.test(err.message);
        sendJson(res, 502, { error: { code: busy ? 'task_busy' : 'task_failed' } });
      }
      return;
    }

    // Screen reading: only KAIRA's own page may send a screenshot.
    if (path === '/v1/screen' && method === 'POST') {
      const origin = req.headers.origin;
      if (origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        sendJson(res, 403, { error: { code: 'forbidden_origin' } });
        return;
      }
      if (!screenReader.configured) {
        sendJson(res, 503, { error: { code: 'screen_not_configured' } });
        return;
      }
      if (Number(req.headers['content-length'] ?? 0) > 2_000_000) {
        sendJson(res, 413, { error: { code: 'image_too_large' } });
        return;
      }
      try {
        const body = await jsonBody(req) as { image?: unknown; lang?: unknown };
        if (typeof body?.image !== 'string' || !/^data:image\/(jpeg|png);base64,/.test(body.image)) {
          sendJson(res, 400, { error: { code: 'bad_image' } });
          return;
        }
        const lang = body.lang === 'hi' || body.lang === 'te' ? body.lang : 'en';
        const question = typeof (body as { question?: unknown }).question === 'string' ? (body as { question: string }).question : '';
        sendJson(res, 200, await screenReader.read(body.image, lang, question));
      } catch (err) {
        console.log(`[backend] screen read failed: ${err instanceof Error ? err.message : 'unknown'}`);
        const busy = err instanceof Error && /^vision_(429|5\d\d)$/.test(err.message);
        sendJson(res, 502, { error: { code: busy ? 'screen_busy' : 'screen_read_failed' } });
      }
      return;
    }

    // Files: Spotlight search and open. Only KAIRA's own page may call these.
    if (path === '/v1/files/find' || path === '/v1/files/open') {
      const origin = req.headers.origin;
      if (origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        sendJson(res, 403, { error: { code: 'forbidden_origin' } });
        return;
      }
      if (!files.supported) {
        sendJson(res, 501, { error: { code: 'files_unsupported' } });
        return;
      }
      try {
        if (path === '/v1/files/find' && method === 'GET') {
          const limit = Number(url.searchParams.get('limit')) || 5;
          sendJson(res, 200, { files: await files.find(url.searchParams.get('q') ?? '', limit) });
          return;
        }
        if (path === '/v1/files/open' && method === 'POST') {
          const body = await jsonBody(req) as { path?: unknown; reveal?: unknown };
          const how = typeof body?.path === 'string' ? await files.open(body.path, body.reveal === true) : null;
          if (!how) {
            sendJson(res, 404, { error: { code: 'file_not_found' } });
            return;
          }
          sendJson(res, 200, { ok: true, how });
          return;
        }
      } catch {
        sendJson(res, 502, { error: { code: 'file_search_failed' } });
        return;
      }
      sendJson(res, 405, { error: { code: 'method_not_allowed' } });
      return;
    }

    // Mac apps: look up, icon, and open. Only KAIRA's own page may call these.
    if (path === '/v1/apps/resolve' || path === '/v1/apps/icon' || path === '/v1/apps/open') {
      const origin = req.headers.origin;
      if (origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        sendJson(res, 403, { error: { code: 'forbidden_origin' } });
        return;
      }
      if (!apps.supported) {
        sendJson(res, 501, { error: { code: 'apps_unsupported' } });
        return;
      }
      try {
        if (path === '/v1/apps/open' && method === 'POST') {
          const body = await jsonBody(req) as { name?: unknown };
          const app = typeof body?.name === 'string' ? await apps.find(body.name) : null;
          if (!app) {
            console.log('[backend] app open: not found');
            sendJson(res, 404, { error: { code: 'app_not_found' } });
            return;
          }
          await apps.open(app);
          console.log(`[backend] app open: ${app.name}`);
          sendJson(res, 200, { ok: true, name: app.name });
          return;
        }
        if (method === 'GET') {
          const app = await apps.find(url.searchParams.get('name') ?? '');
          if (!app) {
            sendJson(res, 404, { error: { code: 'app_not_found' } });
            return;
          }
          if (path === '/v1/apps/resolve') {
            sendJson(res, 200, { name: app.name });
            return;
          }
          const png = await apps.icon(app);
          if (!png) {
            sendJson(res, 404, { error: { code: 'icon_unavailable' } });
            return;
          }
          res.writeHead(200, {
            'Content-Type': 'image/png',
            'Content-Length': String(png.length),
            'Cache-Control': 'max-age=3600',
            'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
          });
          res.end(png);
          return;
        }
      } catch {
        sendJson(res, 502, { error: { code: 'app_launch_failed' } });
        return;
      }
      sendJson(res, 405, { error: { code: 'method_not_allowed' } });
      return;
    }

    // System metrics for the System Core widget.
    if (path === '/v1/system-metrics' && method === 'GET') {
      try {
        const metrics = await getSystemMetrics();
        sendJson(res, 200, metrics);
      } catch {
        sendJson(res, 500, { error: 'system metrics unavailable', code: 'system_metrics_unavailable' });
      }
      return;
    }

    // Text-to-speech: streamed MP3 bytes synthesized in memory.
    if ((path === '/v1/tts' || path === '/api/tts') && method === 'POST') {
      const clientKey = req.socket.remoteAddress ?? 'unknown';
      const rate = ttsRateLimiter.check(clientKey);
      if (!rate.allowed) {
        res.setHeader('Retry-After', String(rate.retryAfterSeconds));
        sendJson(res, 429, { error: { code: 'rate_limited' } });
        return;
      }

      let body: unknown;
      try {
        body = await jsonBody(req);
      } catch {
        sendJson(res, 400, { error: { code: 'invalid_json' } });
        return;
      }

      let input;
      try {
        input = validateTtsRequest(body);
      } catch (err) {
        if (err instanceof TtsValidationError) {
          sendJson(res, err.status, { error: { code: err.code } });
        } else {
          sendJson(res, 400, { error: { code: 'validation_error' } });
        }
        return;
      }

      const synthesisStartedAt = Date.now();
      try {
        const audio = await tts.synthesize(input);
        res.writeHead(200, {
          'Content-Type': 'audio/mpeg',
          'Content-Length': String(audio.length),
          'Cache-Control': 'no-store',
          Connection: 'keep-alive',
          'Keep-Alive': 'timeout=5, max=100',
          'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
        });
        res.end(audio);
      } catch (err) {
        // Never echo the spoken text or provider internals.
        console.warn(
          `[KAIRA tts] synthesis failed lang=${input.lang} after ${Date.now() - synthesisStartedAt}ms: ${describeSynthesisError(err)}`,
        );
        sendJson(res, 502, { error: { code: 'tts_unavailable' } });
      }
      return;
    }

    // Speech-to-text: accepts audio file, returns transcription with language detection.
    if ((path === '/v1/stt' || path === '/api/stt') && method === 'POST') {
      const sttStartedAt = Date.now();
      const sttBytes = Number(req.headers['content-length'] ?? 0) || 0;
      const sttDone = (status: number) => {
        console.log(`[backend] ${method} ${path} status=${status} bytes=${sttBytes} ms=${Date.now() - sttStartedAt}`);
      };
      console.log(`[backend] ${method} ${path} start bytes=${sttBytes} origin=${req.headers.origin ?? 'none'} content-type=${req.headers['content-type'] ?? 'none'}`);

      const clientKey = req.socket.remoteAddress ?? 'unknown';
      const rate = sttRateLimiter.check(clientKey);
      if (!rate.allowed) {
        res.setHeader('Retry-After', String(rate.retryAfterSeconds));
        sendJson(res, 429, { error: { code: 'rate_limited' } });
        sttDone(429);
        return;
      }

      const contentType = req.headers['content-type'] ?? '';
      if (!contentType.includes('multipart/form-data')) {
        sendJson(res, 400, { error: { code: 'invalid_content_type', message: 'Expected multipart/form-data' } });
        sttDone(400);
        return;
      }

      try {
        const result = await handleSttRequest(req, res, stt);
        sendJson(res, 200, result);
        sttDone(200);
      } catch (err) {
        if (err instanceof SttNotConfiguredError) {
          sendJson(res, 503, { error: { code: 'stt_not_configured', message: err.message } });
          sttDone(503);
        } else if (err instanceof SttTimeoutError) {
          sendJson(res, 408, { error: { code: 'stt_timeout', message: err.message } });
          sttDone(408);
        } else if (err instanceof SttDeadlineError) {
          sendJson(res, 504, { error: { code: 'stt_timeout', message: err.message, pending: err.pending } });
          sttDone(504);
        } else if (err instanceof SttProviderError) {
          // Surface the upstream provider reason (never the key) so the debug panel can show it.
          sendJson(res, 502, { error: { code: 'stt_provider_error', message: err.message, upstream: err.upstreamText ?? null } });
          sttDone(502);
        } else {
          sendJson(res, 500, { error: { code: 'stt_internal_error', message: 'Transcription failed' } });
          sttDone(500);
        }
      }
      return;
    }

    // Response stream (SSE).
    if (path === '/v1/responses' && method === 'POST') {
      let body: unknown;
      try { body = await jsonBody(req); } catch {
        sendJson(res, 400, { error: 'invalid json', code: 'invalid_json' });
        return;
      }

      const request = body as ResponseRequest;
      try {
        sendSseHeaders(res);
        // Avoid buffering: flush the headers immediately.
        res.flushHeaders?.();
        await service.handleResponseStream(res, request);
      } catch (err) {
        // Only reachable if headers weren't sent yet.
        if (!res.headersSent) {
          const code = err instanceof Error && (err as { code?: string }).code === 'validation_error'
            ? 'validation_error' : 'internal_error';
          const status = code === 'validation_error' ? 400 : 500;
          sendJson(res, status, { error: err instanceof Error ? err.message : 'request failed', code });
        }
      }
      return;
    }

    sendJson(res, 404, { error: 'not found', code: 'not_found' });
  });
}

const isMainModule = import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('server.ts');
if (isMainModule) {
  const service = new ResponseService();
  const server = createBackendServer(service);

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      // eslint-disable-next-line no-console
      console.error(`[backend] port ${PORT} on ${HOST} is already in use. Another backend instance may be running.`);
    } else {
      // eslint-disable-next-line no-console
      console.error(`[backend] failed to start on ${HOST}:${PORT}: ${err.message}`);
    }
    process.exit(1);
  });

  server.listen(PORT, HOST, () => {
    // eslint-disable-next-line no-console
    console.log(`[backend] listening on http://${HOST}:${PORT} (configured=${service.isConfigured})`);
  });

  const shutdown = (signal: string) => {
    // eslint-disable-next-line no-console
    console.log(`[backend] ${signal} received, shutting down`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref?.();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
