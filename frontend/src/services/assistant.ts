import { coreEvents } from '../core/animation/eventBus';
import type { CoreStateController } from '../core/CoreStateController';
import type { ClientContext } from '../../../backend/types';
import { detectLanguage } from '../../../backend/shared/language';
import { parseStreamingLines, prepareDisplayText } from '../features/voice/reply/textPrep';
import { replyDebug } from '../features/voice/session/replyDebug';

export interface AssistantConfig {
  baseUrl: string;
  controller: CoreStateController;
}

export interface AssistantRequestOptions {
  message: string;
  taskId?: string;
  taskKind?: string;
  stream?: boolean;
  signal?: AbortSignal;
  /**
   * Language of this turn. Voice turns pass the STT winner; typed turns omit it
   * and fall back to script detection on the message text.
   */
  language?: 'en' | 'hi' | 'te';
  /** Fires for each streamed text delta; also fires once with the full text when a reply had no deltas. */
  onChunk?: (delta: string, accumulated: string) => void;
  /** Fires once when the reply text is final. */
  onComplete?: (text: string) => void;
}

interface StreamTextState {
  sawChunks: boolean;
  text: string;
}

export interface AssistantEvent {
  type: 'response_started' | 'response_chunk' | 'response_completed' | 'response_debug' | 'response_error' | 'response_cancelled';
  data: any;
}

function collectClientContext(detectedLanguage?: 'en' | 'hi' | 'te'): ClientContext {
  let timezone = 'UTC';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    timezone = 'UTC';
  }
  const locale = typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en';
  return { timezone, locale, nowIso: new Date().toISOString(), detectedLanguage };
}

export class AssistantService {
  private baseUrl: string;
  private controller: CoreStateController;
  private abortController: AbortController | null = null;
  private isStreaming = false;
  private requestSeq = 0;
  private displayBuffer = '';

  constructor(config: AssistantConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.controller = config.controller;
  }

  /**
   * Send a message to the assistant backend and stream the response.
   * Returns a promise that resolves when the stream completes or errors.
   */
  async sendMessage(options: AssistantRequestOptions): Promise<void> {
    if (this.isStreaming) {
      this.cancel();
    }

    const requestId = ++this.requestSeq;
    const abortController = new AbortController();
    this.abortController = abortController;
    const signal = options.signal
      ? AbortSignal.any([abortController.signal, options.signal])
      : abortController.signal;

    this.isStreaming = true;
    this.controller.pushUserMessage(options.message);
    this.controller.beginResponse('answer');

    try {
      // Processing owns the phase until the first real content chunk arrives.
      coreEvents.emit({ type: 'PROCESS_START' });

      // Voice turns pass the STT winner explicitly; typed turns derive the
      // language from the message script so it never leaks from an earlier turn.
      const detectedLanguage = options.language ?? detectLanguage(options.message);

      const response = await fetch(`${this.baseUrl}/v1/responses`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
        },
        body: JSON.stringify({
          message: options.message,
          taskId: options.taskId,
          taskKind: options.taskKind,
          stream: options.stream ?? true,
          clientContext: collectClientContext(detectedLanguage),
        }),
        signal,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP ${response.status}`);
      }

      if (!response.body) {
        throw new Error('No response body');
      }

      await this.processStream(response.body, requestId, options, { sawChunks: false, text: '' });

    } catch (err) {
      if (requestId !== this.requestSeq) return;
      if (err instanceof Error && err.name === 'AbortError') {
        this.controller.cancelResponse();
        return;
      }
      const message = err instanceof Error ? err.message : 'Unknown error';
      this.handleError(message);
      throw err;
    } finally {
      // A newer request may already own the controller; never clear its state.
      if (this.abortController === abortController) {
        this.isStreaming = false;
        this.abortController = null;
      }
    }
  }

  private async processStream(
    body: ReadableStream<Uint8Array>,
    requestId: number,
    options: AssistantRequestOptions,
    streamText: StreamTextState,
  ): Promise<void> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        // Check for abort/staleness before reading the next chunk
        if (requestId !== this.requestSeq) return;
        if (this.abortController?.signal.aborted) {
          throw new Error('Aborted');
        }

        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        let index: number;
        while ((index = buffer.indexOf('\n\n')) >= 0) {
          const frame = buffer.slice(0, index);
          buffer = buffer.slice(index + 2);

          if (!frame.trim()) continue;

          const event = this.parseFrame(frame);
          if (event) {
            this.handleEvent(event, requestId, options, streamText);
            
            // Stop processing on terminal events
            if (event.type === 'response_completed' || event.type === 'response_error' || event.type === 'response_cancelled') {
              return;
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  private parseFrame(frame: string): AssistantEvent | null {
    const lines = frame.split('\n');
    let eventType: string | null = null;
    let data = '';

    for (const line of lines) {
      if (line.startsWith('event: ')) {
        eventType = line.slice(7).trim();
      } else if (line.startsWith('data: ')) {
        data = line.slice(6).trim();
      }
    }

    if (!eventType || !data) return null;

    try {
      const parsed = JSON.parse(data);
      return { type: eventType as AssistantEvent['type'], data: parsed };
    } catch {
      return null;
    }
  }

  private handleEvent(
    event: AssistantEvent,
    requestId: number,
    options: AssistantRequestOptions = { message: '' },
    streamText: StreamTextState = { sawChunks: false, text: '' },
  ): void {
    if (requestId !== this.requestSeq) return;

    switch (event.type) {
      case 'response_started':
        // Keep processing until real content arrives; connection setup is not a response.
        this.displayBuffer = '';
        replyDebug.reset();
        if (typeof event.data?.model === 'string') {
          replyDebug.set({ model: event.data.model });
        }
        break;

      case 'response_debug':
        replyDebug.set({
          model: typeof event.data?.model === 'string' ? event.data.model : null,
          note: typeof event.data?.note === 'string' ? event.data.note : null,
          fallback: event.data?.fallback === true,
        });
        break;

      case 'response_chunk':
        if (event.data?.delta) {
          this.ensureResponding();
          this.controller.appendResponseText(event.data.delta);
          // Parse display text from the delta
          this.displayBuffer += event.data.delta;
          const { displayLines, rest } = parseStreamingLines(this.displayBuffer, false);
          this.displayBuffer = rest;
          for (const line of displayLines) {
            this.controller.appendResponseDisplayText(line + '\n');
          }
          if (!streamText.sawChunks) {
            console.log('[KAIRA voice] First reply chunk');
          }
          streamText.sawChunks = true;
          streamText.text += event.data.delta;
          options.onChunk?.(event.data.delta, streamText.text);
        }
        break;

      case 'response_completed': {
        const text = event.data?.text;
        if (typeof text === 'string' && text.length > 0) {
          this.ensureResponding();
          this.controller.completeResponse(text, 'answer');
          // Finalize display text
          this.displayBuffer += text;
          const displayText = prepareDisplayText(this.displayBuffer);
          this.controller.completeResponseDisplayText(displayText);
          this.displayBuffer = '';
          streamText.text = text;
          if (!streamText.sawChunks) options.onChunk?.(text, text);
          options.onComplete?.(text);
        } else {
          this.controller.cancelResponse();
        }
        // Ordinary answers stay in 'responding' phase; do NOT emit SUCCESS.
        // SUCCESS is only for genuine task completions via TASK_SUCCEED.
        break;
      }

      case 'response_error':
        this.handleError(event.data?.message || 'Assistant error', event.data?.code);
        break;

      case 'response_cancelled':
        this.controller.cancelResponse();
        break;
    }
  }

  private ensureResponding(): void {
    const phase = this.controller.phase;
    if (phase === 'responding') return;
    if (phase !== 'processing' && phase !== 'executing') {
      // Recover if the user changed state while the request was in flight.
      coreEvents.emit({ type: 'PROCESS_START' });
    }
    coreEvents.emit({ type: 'RESPOND_START' });
  }

  private handleError(message: string, code?: string): void {
    this.controller.setResponseText(`Error: ${message}`, 'answer');
    coreEvents.emit({ type: 'ERROR', message });
    
    // Log error without exposing credentials
    console.error('[AssistantService] Error:', code ? `[${code}]` : '', message);
    
    // Throw to ensure the promise rejects
    throw new Error(message);
  }

  /**
   * Cancel the current streaming request.
   */
  cancel(): void {
    this.requestSeq += 1;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.isStreaming = false;
    this.controller.cancelResponse();
  }

  get streaming(): boolean {
    return this.isStreaming;
  }
}

/**
 * Create an AssistantService instance with configuration from environment.
 * The baseUrl should point to the backend (e.g., http://127.0.0.1:8787).
 */
export function createAssistantService(controller: CoreStateController): AssistantService {
  // In production, this would come from a config file or build-time injection
  // For now, default to the local backend
  const baseUrl = import.meta.env.VITE_ASSISTANT_API_BASE || 'http://127.0.0.1:8787';
  return new AssistantService({ baseUrl, controller });
}