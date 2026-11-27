import { TTS_API_URL, TTS_REQUEST_TIMEOUT_MS } from '../config';
import type { CommandLang } from '../session/types';

export class TtsRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string | null,
  ) {
    super(message);
    this.name = 'TtsRequestError';
  }
}

export interface TtsSynthesisRequest {
  text: string;
  lang: CommandLang;
  voice: string;
  rate?: string;
  pitch?: string;
  signal?: AbortSignal;
}

export class TtsClient {
  private readonly url: string;

  constructor(url: string = TTS_API_URL) {
    this.url = url;
  }

  async synthesize(request: TtsSynthesisRequest): Promise<ArrayBuffer> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, TTS_REQUEST_TIMEOUT_MS);
    const onAbort = () => controller.abort();

    if (request.signal) {
      if (request.signal.aborted) controller.abort();
      else request.signal.addEventListener('abort', onAbort, { once: true });
    }

    try {
      const response = await fetch(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: request.text,
          lang: request.lang,
          voice: request.voice,
          ...(request.rate ? { rate: request.rate } : {}),
          ...(request.pitch ? { pitch: request.pitch } : {}),
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let code: string | null = null;
        try {
          const data = await response.json() as { error?: { code?: string } };
          code = data?.error?.code ?? null;
        } catch {
          code = null;
        }
        console.error(`[KAIRA tts] /api/tts failed: status=${response.status} code=${code ?? 'none'}`);
        throw new TtsRequestError(`TTS request failed (${response.status})`, response.status, code);
      }

      const audio = await response.arrayBuffer();
      if (audio.byteLength === 0) {
        throw new TtsRequestError('TTS returned no audio', response.status, 'empty_audio');
      }
      return audio;
    } catch (error) {
      if (error instanceof TtsRequestError) throw error;
      if ((error as { name?: string })?.name === 'AbortError') {
        if (timedOut) console.error('[KAIRA tts] /api/tts failed: timeout');
        throw new TtsRequestError(
          timedOut ? 'TTS timed out' : 'TTS stopped',
          0,
          timedOut ? 'timeout' : 'aborted',
        );
      }
      console.error('[KAIRA tts] /api/tts failed: network error');
      throw new TtsRequestError('TTS network error', 0, 'network_error');
    } finally {
      clearTimeout(timer);
      request.signal?.removeEventListener('abort', onAbort);
    }
  }
}

export const ttsClient = new TtsClient();
