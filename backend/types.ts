/**
 * Typed event contract for the holographic AI response HUD backend.
 *
 * These events describe lifecycle stages of an AI response and any associated
 * task. They are transport-agnostic: the backend emits them over SSE, and the
 * frontend HUD consumes them without interpreting them as animation commands.
 *
 * Ordinary answers and task outcomes remain distinct: a question/answer is
 * never labelled as task success, and task success is only emitted after the
 * actual task execution reports success.
 */

export type ResponseEventType =
  | 'response_started'
  | 'response_chunk'
  | 'response_completed'
  | 'response_debug'
  | 'task_started'
  | 'task_progress'
  | 'task_succeeded'
  | 'response_error'
  | 'response_cancelled';

export interface ResponseEventBase {
  type: ResponseEventType;
  /** Unique id for this response/session. */
  responseId: string;
  /** Monotonic sequence within a single response, for ordering guarantees. */
  seq: number;
  /** ISO-8601 timestamp. */
  ts: string;
}

export interface ResponseStartedEvent extends ResponseEventBase {
  type: 'response_started';
  /** The user's original message (echoed for correlation, not re-synthesized). */
  message: string;
  /** Whether streaming is active for this response. */
  stream: boolean;
  /** Provider model selected for this turn (implementation detail for diagnostics). */
  model?: string;
}

export interface ResponseDebugEvent extends ResponseEventBase {
  type: 'response_debug';
  /** Provider model actually used for this turn. */
  model: string;
  /** Optional diagnostic note, e.g. a model fallback. */
  note: string | null;
  /** True when the primary model failed and the default model was used. */
  fallback: boolean;
}

export interface ResponseChunkEvent extends ResponseEventBase {
  type: 'response_chunk';
  /** Incremental text chunk (may be empty for heartbeat). */
  delta: string;
  /** Cumulative text so far (null when not tracked). */
  cumulative: string | null;
}

export interface ResponseCompletedEvent extends ResponseEventBase {
  type: 'response_completed';
  /** Full final response text. */
  text: string;
  /** Whether a task was associated with this response. */
  taskId: string | null;
}

export interface TaskStartedEvent extends ResponseEventBase {
  type: 'task_started';
  taskId: string;
  taskKind: string;
}

export interface TaskProgressEvent extends ResponseEventBase {
  type: 'task_progress';
  taskId: string;
  /** Genuine progress fraction 0..1; null when no real progress exists. */
  progress: number | null;
  stage: string | null;
}

export interface TaskSucceededEvent extends ResponseEventBase {
  type: 'task_succeeded';
  taskId: string;
  /** The real completion message from task execution (never fabricated). */
  message: string;
  resultCount: number | null;
}

export interface ResponseErrorEvent extends ResponseEventBase {
  type: 'response_error';
  taskId: string | null;
  /** User-safe message; internals are never leaked. */
  message: string;
  code: string;
}

export interface ResponseCancelledEvent extends ResponseEventBase {
  type: 'response_cancelled';
  taskId: string | null;
  reason: 'client' | 'provider' | 'timeout';
}

export type ResponseEvent =
  | ResponseStartedEvent
  | ResponseChunkEvent
  | ResponseCompletedEvent
  | ResponseDebugEvent
  | TaskStartedEvent
  | TaskProgressEvent
  | TaskSucceededEvent
  | ResponseErrorEvent
  | ResponseCancelledEvent;

/** SSE wire payload shape. */
export interface SseEvent {
  event: ResponseEventType;
  data: ResponseEvent;
}

/** Request body for starting a response. */
export interface ResponseRequest {
  /** The genuine user question or instruction. Required, non-empty. */
  message: string;
  /** Optional associated task id. */
  taskId?: string;
  /** Optional task kind. */
  taskKind?: string;
  /** Whether the client wants progressive streaming (SSE). Default true. */
  stream?: boolean;
  /** Client context for real-time date/time awareness. */
  clientContext?: ClientContext;
}

/** Client-provided context for real-time date/time. */
export interface ClientContext {
  /** IANA timezone identifier (e.g., "America/New_York"). */
  timezone: string;
  /** BCP 47 language tag (e.g., "en-US"). */
  locale: string;
  /** ISO 8601 timestamp of the client's current time. */
  nowIso: string;
  /** Detected language for this turn (en, hi, te). Used to format reply correctly. */
  detectedLanguage?: 'en' | 'hi' | 'te';
}

/** Configuration loaded from environment (secrets never hardcoded). */
export interface BackendConfig {
  assistantApiBase: string | undefined;
  assistantApiKey: string | undefined;
  assistantModel: string | undefined;
  requestTimeoutMs: number;
}
