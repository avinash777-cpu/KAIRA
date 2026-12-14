/** Voice states shared by the controller, the React hook and the label. */

export const VOICE_STATES = {
  SLEEPING: 'SLEEPING',
  CAPTURING: 'CAPTURING',
  PROCESSING: 'PROCESSING',
  ANSWERING: 'ANSWERING',
  FOLLOW_UP: 'FOLLOW_UP',
  PAUSED: 'PAUSED',
} as const;

export type VoiceState = (typeof VOICE_STATES)[keyof typeof VOICE_STATES];

export type CommandLang = 'en' | 'hi' | 'te';

export type SttWinnerSource = 'auto' | 'en' | 'hi' | 'te';

export type CaptureEndReason = 'speech' | 'silence' | 'max' | 'timeout' | 'none' | 'cancelled';

export interface VoiceSnapshot {
  readonly state: VoiceState;
  readonly lang: CommandLang;
  readonly error: string | null;
  readonly wakeReady: boolean;
  readonly micReady: boolean;
  readonly wakeCount: number;
  readonly voskError: string | null;
  readonly voskPartial: string | null;
  readonly voskFinal: string | null;
  readonly captureEndReason: CaptureEndReason | null;
  readonly captureMs: number;
  readonly captureBytes: number;
  readonly capturePeak: number;
  readonly captureError: string | null;
  readonly discardNote: string | null;
  readonly sttRequestMs: number;
  readonly sttText: string | null;
  readonly sttRawLanguage: string | null;
  readonly sttFinalLanguage: string | null;
  readonly sttError: string | null;
  readonly sttStatus: number | null;
  readonly sttBody: string | null;
  readonly sttRetried: boolean;
  readonly sttCandidates: ReadonlyArray<{ readonly lang: string; readonly avgLogprob: number | null; readonly text: string; readonly source?: SttWinnerSource }>;
  readonly sttEnglishRatio: number | null;
  readonly sttClientRetried: boolean;
  readonly sttWinnerSource: SttWinnerSource | null;
  readonly sttScoreGap: number | null;
  readonly replyLanguage: CommandLang | null;
  readonly replyStatus: ReplyStatus;
}

export type ReplyStatus = 'idle' | 'pending' | 'complete' | 'error';

export const INITIAL_SNAPSHOT: VoiceSnapshot = Object.freeze({
  state: VOICE_STATES.SLEEPING,
  lang: 'en',
  error: null,
  wakeReady: false,
  micReady: false,
  wakeCount: 0,
  voskError: null,
  voskPartial: null,
  voskFinal: null,
  captureEndReason: null,
  captureMs: 0,
  captureBytes: 0,
  capturePeak: 0,
  captureError: null,
  discardNote: null,
  sttRequestMs: 0,
  sttText: null,
  sttRawLanguage: null,
  sttFinalLanguage: null,
  sttError: null,
  sttStatus: null,
  sttBody: null,
  sttRetried: false,
  sttCandidates: [],
  sttEnglishRatio: null,
  sttClientRetried: false,
  sttWinnerSource: null,
  sttScoreGap: null,
  replyLanguage: null,
  replyStatus: 'idle',
});

export function normalizeCommandLang(value: string | null | undefined): CommandLang {
  return value === 'hi' || value === 'te' ? value : 'en';
}