/**
 * Speech-to-text service using a Whisper-compatible API.
 *
 * Audio is sent to the provider and transcription with language detection is returned.
 * Supports Groq whisper-large-v3 (recommended free tier) or any OpenAI-compatible endpoint.
 * If no provider is configured, returns a clear error so the frontend can fall back.
 */

import { englishWordStats } from './englishWords';

const DEFAULT_WHISPER_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
// Env is read lazily: server.ts loads dotenv after its static imports are
// evaluated, so module-level capture would always see an empty process.env.
function resolveWhisperKey(): string | undefined {
  return process.env.GROQ_API_KEY ?? process.env.WHISPER_API_KEY;
}
function resolveWhisperUrl(): string {
  return process.env.WHISPER_API_URL ?? DEFAULT_WHISPER_URL;
}
// Only forward language codes Groq/Whisper accept. Anything else — empty
// string, "auto", "unknown", undefined or an unsupported code — is omitted
// entirely so the provider auto-detects the language per sentence.
const ALLOWED_WHISPER_LANGUAGES = new Set(['en', 'hi', 'te']);

// English sanity-check thresholds. Forced-English Whisper output on non-English
// speech produces fluent-looking hallucinated English at low confidence, so
// English must be both word-like and nearly the best-scoring candidate.
const ENGLISH_MIN_WORDS = 3;
const ENGLISH_MIN_HIT_RATIO = 0.6;
const ENGLISH_MAX_SCORE_GAP = 0.15;
// One or two word commands ("stop", "open Chrome") skip the extra passes only
// when the auto pass is confident and at least half the words are common English.
const SHORT_ENGLISH_MIN_HIT_RATIO = 0.5;
const SHORT_ENGLISH_MIN_LOGPROB = -0.6;
// When the auto pass detects Hindi/Telugu, trust that detection: the forced
// pass for that language wins unless another script-matching candidate beats it
// by this margin. Whisper mixes up short Hindi/Telugu clips, and the auto
// language header is the only signal that is not biased by a forced decoding.
const NATIVE_AUTO_PRIOR_MAX_SCORE_GAP = 0.5;
// English is held to a stricter standard while the auto pass says the speech is
// Hindi/Telugu: a forced-English pass readily hallucinates fluent-looking
// English from non-English speech.
const ENGLISH_MIN_HIT_RATIO_WHEN_AUTO_NATIVE = 0.8;
const ENGLISH_MIN_WORDS_WHEN_AUTO_NATIVE = 4;
const ENGLISH_MAX_SCORE_GAP_WHEN_AUTO_NATIVE = 0.10;
// Overall per-request budget. Pending Groq passes are aborted at this point and
// the winner is chosen from candidates that already finished.
const STT_REQUEST_DEADLINE_MS = 12_000;

function normalizeWhisperLanguage(value?: string | null): string | null {
  if (!value) return null;
  const code = value.trim().toLowerCase();
  return ALLOWED_WHISPER_LANGUAGES.has(code) ? code : null;
}

export type SttWinnerSource = 'auto' | 'en' | 'hi' | 'te';

export interface SttCandidateScore {
  lang: string;
  avgLogprob: number | null;
  text: string;
  /** Which pass produced this text: the unforced auto pass or a forced one. */
  source: SttWinnerSource;
}

export interface SttResult {
  text: string;
  language: 'en' | 'hi' | 'te';
  rawLanguage: string | null;
  retried: boolean;
  candidates: SttCandidateScore[];
  englishRatio: number | null;
  /** Source of the winning text: 'auto' when the unforced pass won. */
  winnerSource: SttWinnerSource;
  /**
   * Margin by which the winner outscored the best different-language
   * candidate. Negative means the winner scored lower and won on a prior.
   */
  scoreGap: number | null;
  ms: number;
}

type ScriptKind = 'en' | 'hi' | 'te' | 'ar' | 'other';

interface PassResult {
  text: string;
  rawLanguage: string | null;
  avgLogprob: number | null;
  lang: string;
}

function scriptCounts(text: string): { latin: number; devanagari: number; telugu: number; arabic: number } {
  let latin = 0;
  let devanagari = 0;
  let telugu = 0;
  let arabic = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp >= 0x0600 && cp <= 0x06ff) arabic += 1;
    else if (cp >= 0x0900 && cp <= 0x097f) devanagari += 1;
    else if (cp >= 0x0c00 && cp <= 0x0c7f) telugu += 1;
    else if ((cp >= 0x41 && cp <= 0x5a) || (cp >= 0x61 && cp <= 0x7a)) latin += 1;
  }
  return { latin, devanagari, telugu, arabic };
}

function detectScript(text: string): ScriptKind {
  const c = scriptCounts(text);
  const total = c.latin + c.devanagari + c.telugu + c.arabic;
  if (total === 0) return 'other';
  const max = Math.max(c.latin, c.devanagari, c.telugu, c.arabic);
  if (max === c.arabic) return 'ar';
  if (max === c.devanagari) return 'hi';
  if (max === c.telugu) return 'te';
  return 'en';
}

function isMostlyArabic(text: string): boolean {
  const c = scriptCounts(text);
  const total = c.latin + c.devanagari + c.telugu + c.arabic;
  return total > 0 && c.arabic / total >= 0.5;
}

function meanAvgLogprob(segments?: Array<{ avg_logprob?: number }>): number | null {
  if (!segments || segments.length === 0) return null;
  const values = segments
    .map((segment) => segment.avg_logprob)
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function formatScore(score: number | null): string {
  return score === null ? 'null' : score.toFixed(3);
}

function describePassFailure(label: string, err: unknown): string {
  if (err instanceof SttAbortedError) return `${label}=aborted`;
  if (err instanceof SttTimeoutError) return `${label}=timeout`;
  if (err instanceof SttProviderError) {
    if (err.status === 429) return `${label}=rate_limited(429)`;
    return err.status ? `${label}=provider_${err.status}` : `${label}=error`;
  }
  return `${label}=error`;
}

function scriptsMatch(lang: string, script: ScriptKind): boolean {
  if (lang === 'hi') return script === 'hi';
  if (lang === 'te') return script === 'te';
  if (lang === 'en') return script === 'en';
  return false;
}

function toFinalLanguage(script: ScriptKind, rawLanguage: string | null): 'en' | 'hi' | 'te' {
  if (script === 'en' || script === 'hi' || script === 'te') return script;
  const raw = (rawLanguage ?? '').toLowerCase();
  if (raw.startsWith('hi') || raw === 'urdu') return 'hi';
  if (raw.startsWith('te') || raw.startsWith('ta')) return 'te';
  return 'en';
}

// Labels the auto pass for the debug candidates list: prefer the provider's
// normalized language code, then the dominant script, then the raw code.
function autoLanguageLabel(rawLanguage: string | null, text: string): string {
  const normalized = normalizeWhisperLanguage(rawLanguage);
  if (normalized) return normalized;
  const script = detectScript(text);
  if (script === 'en' || script === 'hi' || script === 'te') return script;
  const raw = (rawLanguage ?? '').trim().toLowerCase();
  return raw || 'auto';
}

function winnerSourceFor(lang: string): SttWinnerSource {
  return lang === 'en' || lang === 'hi' || lang === 'te' ? lang : 'auto';
}

// Positive when the winner outscored every candidate for a different language.
function computeWinnerScoreGap(winner: PassResult, pool: PassResult[]): number | null {
  if (winner.avgLogprob === null) return null;
  let bestOther: number | null = null;
  for (const candidate of pool) {
    if (candidate.lang === winner.lang) continue;
    if (candidate.avgLogprob === null) continue;
    bestOther = bestOther === null ? candidate.avgLogprob : Math.max(bestOther, candidate.avgLogprob);
  }
  return bestOther === null ? null : winner.avgLogprob - bestOther;
}

export interface SttError {
  code: 'not_configured' | 'provider_error' | 'invalid_audio' | 'timeout';
  message: string;
}

export class SttService {
  private readonly apiUrl: string;
  private readonly apiKey: string | undefined;
  private readonly timeoutMs: number;

  constructor(options: { apiUrl?: string; apiKey?: string; timeoutMs?: number } = {}) {
    this.apiUrl = options.apiUrl ?? resolveWhisperUrl();
    this.apiKey = options.apiKey ?? resolveWhisperKey();
    this.timeoutMs = options.timeoutMs ?? 15_000;
  }

  isConfigured(): boolean {
    return !!(this.apiKey ?? resolveWhisperKey());
  }

  async transcribe(audioBuffer: Buffer, mimeType: string, language?: string): Promise<SttResult> {
    const apiKey = this.apiKey ?? resolveWhisperKey();
    if (!apiKey) {
      throw new SttNotConfiguredError();
    }

    const startMs = Date.now();
    // STT_LANGUAGE=en in .env: one quick pass, for someone who only speaks one language.
    const requested = normalizeWhisperLanguage(language ?? process.env.STT_LANGUAGE);
    const failures: string[] = [];
    const pending = new Map<string, AbortController>();
    let pendingAtDeadline: string[] = [];
    let deadlineReached = false;

    let deadlineTimer: ReturnType<typeof setTimeout> | null = null;
    let fireDeadline: () => void = () => {};
    const deadlinePromise = new Promise<void>((resolve) => {
      fireDeadline = resolve;
    });
    const clearDeadline = () => {
      if (deadlineTimer !== null) {
        clearTimeout(deadlineTimer);
        deadlineTimer = null;
      }
    };
    deadlineTimer = setTimeout(() => {
      deadlineTimer = null;
      deadlineReached = true;
      fireDeadline();
    }, STT_REQUEST_DEADLINE_MS);

    const runPass = (label: string, languageCode: string | null): Promise<PassResult> => {
      const controller = new AbortController();
      pending.set(label, controller);
      return this.requestTranscription(audioBuffer, mimeType, languageCode, apiKey, controller.signal, label, startMs)
        .finally(() => {
          pending.delete(label);
        });
    };

    let first: PassResult = { text: '', rawLanguage: null, avgLogprob: null, lang: '' };
    const autoOutcome = await Promise.race([
      runPass('auto', requested).then(
        (result) => ({ kind: 'done' as const, result }),
        (error: unknown) => ({ kind: 'failed' as const, error }),
      ),
      deadlinePromise.then(() => ({ kind: 'deadline' as const })),
    ]);

    if (autoOutcome.kind === 'deadline') {
      pendingAtDeadline = [...pending.keys()];
      for (const controller of pending.values()) controller.abort();
      clearDeadline();
      console.error(`[KAIRA voice] STT deadline ${STT_REQUEST_DEADLINE_MS}ms hit; pending passes: ${pendingAtDeadline.join(', ') || 'none'} total=${Date.now() - startMs}ms`);
      throw new SttDeadlineError(pendingAtDeadline);
    }

    if (autoOutcome.kind === 'failed') {
      if (requested) {
        clearDeadline();
        if (autoOutcome.error instanceof SttProviderError || autoOutcome.error instanceof SttTimeoutError) {
          throw autoOutcome.error;
        }
        throw new SttProviderError(`STT pass ${requested} failed`);
      }
      const reason = describePassFailure('auto', autoOutcome.error);
      failures.push(reason);
      console.error(`[KAIRA voice] STT first pass failed: ${reason}`);
    } else {
      first = autoOutcome.result;
    }

    const firstText = first.text;
    const firstRawLanguage = first.rawLanguage;
    const firstScript = detectScript(firstText);

    if (requested) {
      const finalLang = toFinalLanguage(firstScript, firstRawLanguage);
      const ms = Date.now() - startMs;
      clearDeadline();
      const englishRatio = englishWordStats(firstText).ratio;
      console.log(`[KAIRA voice] STT single-pass requested=${requested} raw=${firstRawLanguage ?? 'null'} winner=${finalLang} enWords=${englishRatio.toFixed(2)} total=${ms}ms`);
      return {
        text: firstText,
        language: finalLang,
        rawLanguage: firstRawLanguage,
        retried: false,
        candidates: [{ lang: requested, avgLogprob: first.avgLogprob, text: firstText, source: winnerSourceFor(requested) }],
        englishRatio,
        winnerSource: winnerSourceFor(requested),
        scoreGap: null,
        ms,
      };
    }

    const rawIsEnglish = (firstRawLanguage ?? '').toLowerCase().startsWith('en');
    const firstStats = englishWordStats(firstText);
    const isLongEnglish = firstStats.totalWords >= ENGLISH_MIN_WORDS
      && firstStats.ratio >= ENGLISH_MIN_HIT_RATIO;
    const isShortEnglish = firstStats.totalWords > 0
      && firstStats.totalWords < ENGLISH_MIN_WORDS
      && firstStats.ratio >= SHORT_ENGLISH_MIN_HIT_RATIO
      && first.avgLogprob !== null
      && first.avgLogprob >= SHORT_ENGLISH_MIN_LOGPROB;
    // Forcing English on audio already heard as English repeats the same answer.
    const onlyEnglishRetry = (process.env.STT_RETRY_LANGS ?? 'en').trim() === 'en';
    if (firstText && rawIsEnglish && firstScript === 'en' && (onlyEnglishRetry || isLongEnglish || isShortEnglish)) {
      // Clearly English: return immediately without running the other passes.
      clearDeadline();
      const ms = Date.now() - startMs;
      console.log(`[KAIRA voice] STT early-english raw=${firstRawLanguage ?? 'null'} avgLogprob=${formatScore(first.avgLogprob)} enWords=${firstStats.ratio.toFixed(2)}(${firstStats.hits}/${firstStats.totalWords}) total=${ms}ms`);
      return {
        text: firstText,
        language: 'en',
        rawLanguage: firstRawLanguage,
        retried: false,
        candidates: [{ lang: 'en', avgLogprob: first.avgLogprob, text: firstText, source: 'en' }],
        englishRatio: firstStats.ratio,
        winnerSource: 'en',
        scoreGap: null,
        ms,
      };
    }

    type PassOutcome =
      | { label: string; status: 'ok'; result: PassResult }
      | { label: string; status: 'error'; error: unknown };

    // Every pass costs one request of a small daily quota, so only English is retried
    // unless more are asked for (STT_RETRY_LANGS=en,hi,te).
    const wanted = (process.env.STT_RETRY_LANGS ?? 'en').split(',').map((l) => l.trim());
    // Speech first heard as Hindi or Telugu is always checked in that language too.
    const heard = (firstRawLanguage ?? '').toLowerCase().slice(0, 2);
    const labels = (['en', 'hi', 'te'] as const).filter((l) => l === 'en' || l === heard || wanted.includes(l));
    const passPromises = labels.map((label) => runPass(label, label).then(
      (result): PassOutcome => ({ label, status: 'ok', result }),
      (error: unknown): PassOutcome => ({ label, status: 'error', error }),
    ));

    const parallelOutcome = await Promise.race([
      Promise.all(passPromises).then((all) => ({ kind: 'all-done' as const, all })),
      deadlinePromise.then(() => ({ kind: 'deadline' as const })),
    ]);

    let passOutcomes: PassOutcome[];
    if (parallelOutcome.kind === 'deadline') {
      pendingAtDeadline = [...pending.keys()];
      console.log(`[KAIRA voice] STT deadline ${STT_REQUEST_DEADLINE_MS}ms hit; aborting pending passes: ${pendingAtDeadline.join(', ') || 'none'} total=${Date.now() - startMs}ms`);
      for (const controller of pending.values()) controller.abort();
      passOutcomes = await Promise.all(passPromises);
    } else {
      passOutcomes = parallelOutcome.all;
    }
    clearDeadline();

    const candidates: PassResult[] = [];
    let enCandidate: PassResult | null = null;
    for (const outcome of passOutcomes) {
      if (outcome.status === 'ok' && outcome.result.text) {
        const candidate = { ...outcome.result, lang: outcome.label };
        candidates.push(candidate);
        if (outcome.label === 'en') enCandidate = candidate;
      } else if (outcome.status === 'ok') {
        const reason = `${outcome.label}=empty`;
        failures.push(reason);
        console.error(`[KAIRA voice] STT retry lang=${outcome.label} dropped: ${reason}`);
      } else {
        const reason = describePassFailure(outcome.label, outcome.error);
        failures.push(reason);
        console.error(`[KAIRA voice] STT retry lang=${outcome.label} dropped: ${reason}`);
      }
    }

    // If the forced English pass failed or came back empty, keep the auto first
    // pass as the English candidate when it produced Latin text.
    if (!enCandidate && firstText && firstScript === 'en') {
      enCandidate = { ...first, lang: 'en' };
      candidates.push(enCandidate);
      console.log('[KAIRA voice] STT forced-en unavailable; using first pass as en candidate');
    }

    if (candidates.length === 0 && !firstText) {
      if (deadlineReached) {
        throw new SttDeadlineError(pendingAtDeadline);
      }
      const detail = failures.length > 0 ? failures.join(', ') : 'all passes returned empty text';
      console.error(`[KAIRA voice] STT all passes failed: ${detail} total=${Date.now() - startMs}ms`);
      throw new SttProviderError(`All STT passes failed: ${detail}`);
    }

    // Record the unforced pass as a candidate so the debug panel can compare
    // its text and score against the forced passes. It does not compete in the
    // forced-pass scoring pool; the auto-language prior below encodes how much
    // it is trusted for Hindi/Telugu.
    const autoCandidate: SttCandidateScore | null = firstText
      ? {
          lang: autoLanguageLabel(firstRawLanguage, firstText),
          avgLogprob: first.avgLogprob,
          text: firstText,
          source: 'auto',
        }
      : null;

    const finishFallback = (resultCandidates: SttCandidateScore[]): SttResult => {
      const finalLang = toFinalLanguage(firstScript, firstRawLanguage);
      const ms = Date.now() - startMs;
      return {
        text: firstText,
        language: finalLang,
        rawLanguage: firstRawLanguage,
        retried: true,
        candidates: autoCandidate ? [autoCandidate, ...resultCandidates] : resultCandidates,
        englishRatio: englishWordStats(firstText).ratio,
        winnerSource: 'auto',
        scoreGap: null,
        ms,
      };
    };

    if (candidates.length === 0) {
      const ms = Date.now() - startMs;
      console.log(`[KAIRA voice] STT retries unavailable; falling back to first pass raw=${firstRawLanguage ?? 'null'} total=${ms}ms`);
      return finishFallback([]);
    }

    const usable = candidates.filter((candidate) => candidate.text && !isMostlyArabic(candidate.text));
    if (usable.length === 0) {
      const scores = candidates.map((candidate) => `${candidate.lang}:${formatScore(candidate.avgLogprob)}`).join(', ');
      console.log(`[KAIRA voice] STT all candidates rejected (Arabic); falling back to first pass raw=${firstRawLanguage ?? 'null'} candidates=[${scores}]`);
      return finishFallback(candidates.map((candidate) => ({
        lang: candidate.lang,
        avgLogprob: candidate.avgLogprob,
        text: candidate.text,
        source: winnerSourceFor(candidate.lang),
      })));
    }

    // English sanity check: a forced-English pass on non-English speech yields
    // transliterated or hallucinated English, so require both a common-word hit
    // ratio and a score very close to the best candidate before letting it win.
    const usableEn = usable.find((candidate) => candidate.lang === 'en');
    const enStats = usableEn ? englishWordStats(usableEn.text) : null;
    const enScore = usableEn?.avgLogprob ?? null;
    const bestUsable = usable.reduce<number | null>((best, candidate) => {
      if (candidate.avgLogprob === null) return best;
      return best === null ? candidate.avgLogprob : Math.max(best, candidate.avgLogprob);
    }, null);
    const scoreFor = (lang: string): number | null =>
      usable.find((candidate) => candidate.lang === lang)?.avgLogprob ?? null;

    // If the auto pass itself detected Telugu or Hindi (not Urdu/English) and
    // the forced pass for that language is the best-scoring candidate, English
    // cannot steal the win via the word-list rule.
    const firstRaw = (firstRawLanguage ?? '').toLowerCase();
    const nativeBestBlocksEnglish =
      bestUsable !== null
      && (
        (firstRaw.startsWith('te') && scoreFor('te') === bestUsable)
        || (firstRaw.startsWith('hi') && scoreFor('hi') === bestUsable)
      );

    // Auto-language prior: the auto pass heard Hindi/Telugu. Tighten the
    // English guard regardless of what the forced native pass returned.
    const autoLang: 'hi' | 'te' | null =
      firstRaw.startsWith('te') ? 'te' : firstRaw.startsWith('hi') ? 'hi' : null;
    const autoNativePriorActive = autoLang !== null;

    const englishMinWords = autoNativePriorActive ? ENGLISH_MIN_WORDS_WHEN_AUTO_NATIVE : ENGLISH_MIN_WORDS;
    const englishMinHitRatio = autoNativePriorActive ? ENGLISH_MIN_HIT_RATIO_WHEN_AUTO_NATIVE : ENGLISH_MIN_HIT_RATIO;
    const englishMaxScoreGap = autoNativePriorActive ? ENGLISH_MAX_SCORE_GAP_WHEN_AUTO_NATIVE : ENGLISH_MAX_SCORE_GAP;

    const englishRuleFires =
      usableEn !== undefined
      && enStats !== null
      && !nativeBestBlocksEnglish
      && enStats.totalWords >= englishMinWords
      && enStats.ratio >= englishMinHitRatio
      && enScore !== null
      && bestUsable !== null
      && enScore >= bestUsable - englishMaxScoreGap;

    // The forced pass for the auto-detected language must itself be in the
    // expected script before the prior applies.
    const autoNativeForced = autoLang
      ? usable.find((candidate) => candidate.lang === autoLang && scriptsMatch(candidate.lang, detectScript(candidate.text)))
      : undefined;
    const nativePriorBeaten = autoNativeForced !== undefined
      && autoNativeForced.avgLogprob !== null
      && usable.some((candidate) =>
        candidate !== autoNativeForced
        && scriptsMatch(candidate.lang, detectScript(candidate.text))
        && candidate.avgLogprob !== null
        && candidate.avgLogprob > (autoNativeForced.avgLogprob as number) + NATIVE_AUTO_PRIOR_MAX_SCORE_GAP);
    const nativePriorWinner: PassResult | null =
      autoNativeForced !== undefined
      && autoNativeForced.avgLogprob !== null
      && !nativePriorBeaten
        ? autoNativeForced
        : null;

    let winner: PassResult;
    let winnerReason: 'auto-prior' | 'english' | 'score';
    if (nativePriorWinner) {
      winner = nativePriorWinner;
      winnerReason = 'auto-prior';
    } else if (englishRuleFires && usableEn) {
      winner = usableEn;
      winnerReason = 'english';
    } else {
      // Sanity: prefer candidates whose text script matches the language we
      // asked for. If none match, fall back to the full usable pool.
      const scriptMatching = usable.filter((candidate) => scriptsMatch(candidate.lang, detectScript(candidate.text)));
      const pool = scriptMatching.length > 0 ? scriptMatching : usable;
      pool.sort((a, b) => (b.avgLogprob ?? -Infinity) - (a.avgLogprob ?? -Infinity));
      winner = pool[0];
      winnerReason = 'score';
    }

    const winnerScript = detectScript(winner.text);
    const finalLang = toFinalLanguage(winnerScript, winner.rawLanguage);
    const winnerSource = winnerSourceFor(winner.lang);
    const scoreGap = computeWinnerScoreGap(winner, usable);
    const ms = Date.now() - startMs;
    const scoreLog = usable.map((candidate) => `${candidate.lang}:${formatScore(candidate.avgLogprob)}`).join(', ');
    const enRatioLog = enStats === null ? 'n/a' : `${enStats.ratio.toFixed(2)}(${enStats.hits}/${enStats.totalWords})`;
    const enGapLog = bestUsable !== null && enScore !== null ? (bestUsable - enScore).toFixed(3) : 'n/a';
    console.log(`[KAIRA voice] STT retried firstRaw=${firstRawLanguage ?? 'null'} candidates=[${scoreLog}] enWords=${enRatioLog} enGap=${enGapLog} englishRule=${englishRuleFires ? 'yes' : 'no'}${nativeBestBlocksEnglish ? ' (blocked by native best)' : ''} autoPrior=${nativePriorWinner ? 'yes' : nativePriorBeaten ? 'beaten' : 'no'} reason=${winnerReason} winner=${finalLang} winnerSource=${winnerSource} scoreGap=${scoreGap === null ? 'n/a' : scoreGap.toFixed(3)} total=${ms}ms`);

    const winnerCandidates: SttCandidateScore[] = usable.map((candidate) => ({
      lang: candidate.lang,
      avgLogprob: candidate.avgLogprob,
      text: candidate.text,
      source: winnerSourceFor(candidate.lang),
    }));

    return {
      text: winner.text,
      language: finalLang,
      rawLanguage: winner.rawLanguage,
      retried: true,
      candidates: autoCandidate ? [autoCandidate, ...winnerCandidates] : winnerCandidates,
      englishRatio: enStats?.ratio ?? null,
      winnerSource,
      scoreGap,
      ms,
    };
  }

  private async requestTranscription(
    audioBuffer: Buffer,
    mimeType: string,
    languageCode: string | null,
    apiKey: string,
    externalSignal?: AbortSignal,
    label: string = languageCode ?? 'auto',
    requestStartedAt: number = Date.now(),
  ): Promise<PassResult> {
    const boundary = `----WebKitFormBoundary${Math.random().toString(36).slice(2)}`;
    const body = this.buildMultipartBody(audioBuffer, mimeType, boundary, languageCode);

    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) controller.abort();
      else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
    const startMs = Date.now();
    console.log(`[KAIRA voice] STT pass ${label} start +${startMs - requestStartedAt}ms`);

    try {
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
        },
        body,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      const ms = Date.now() - startMs;

      const retryAfter = response.headers.get('retry-after');
      const remainingRequests = response.headers.get('x-ratelimit-remaining-requests');
      const resetRequests = response.headers.get('x-ratelimit-reset-requests');
      if (retryAfter || remainingRequests || resetRequests) {
        console.log(`[KAIRA voice] STT pass ${label} rate-limit headers retryAfter=${retryAfter ?? 'n/a'} remainingRequests=${remainingRequests ?? 'n/a'} resetRequests=${resetRequests ?? 'n/a'}`);
      }

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        if (response.status === 429) {
          console.error(`[KAIRA voice] STT pass ${label} rate limited (429) retryAfter=${retryAfter ?? 'n/a'} in ${ms}ms`);
        } else {
          console.error(`[KAIRA voice] STT pass ${label} provider status ${response.status} in ${ms}ms: ${errorText}`);
        }
        throw new SttProviderError(`Provider error: ${response.status} ${errorText}`, errorText, response.status);
      }

      const data = await response.json() as {
        text?: string;
        language?: string;
        segments?: Array<{ avg_logprob?: number }>;
      };

      const avgLogprob = meanAvgLogprob(data.segments);
      console.log(`[KAIRA voice] STT pass ${label} ok in ${ms}ms (+${Date.now() - requestStartedAt}ms) raw=${data.language ?? 'null'} avgLogprob=${formatScore(avgLogprob)} chars=${(data.text ?? '').trim().length}`);
      return {
        text: (data.text ?? '').trim(),
        rawLanguage: data.language ?? null,
        avgLogprob,
        lang: languageCode ?? '',
      };
    } catch (err) {
      clearTimeout(timeoutId);
      const ms = Date.now() - startMs;
      if (err instanceof SttNotConfiguredError || err instanceof SttProviderError || err instanceof SttAbortedError) throw err;
      if (err instanceof Error && err.name === 'AbortError') {
        if (externalSignal?.aborted) {
          console.error(`[KAIRA voice] STT pass ${label} aborted in ${ms}ms`);
          throw new SttAbortedError(label);
        }
        console.error(`[KAIRA voice] STT pass ${label} timed out in ${ms}ms`);
        throw new SttTimeoutError();
      }
      console.error(`[KAIRA voice] STT pass ${label} failed in ${ms}ms:`, err instanceof Error ? err.message : 'unknown error');
      throw new SttProviderError(`Transcription failed: ${err instanceof Error ? err.message : 'unknown error'}`);
    } finally {
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }

  private buildMultipartBody(audioBuffer: Buffer, mimeType: string, boundary: string, languageCode: string | null = null): Buffer {
    const ext = this.extFromMime(mimeType);
    const parts: Buffer[] = [];

    // model field
    parts.push(Buffer.from(`--${boundary}\r\n`));
    parts.push(Buffer.from('Content-Disposition: form-data; name="model"\r\n\r\n'));
    // The turbo model is faster and has its own, larger free quota.
    parts.push(Buffer.from(`${process.env.WHISPER_MODEL || 'whisper-large-v3-turbo'}\r\n`));

    // response_format field
    parts.push(Buffer.from(`--${boundary}\r\n`));
    parts.push(Buffer.from('Content-Disposition: form-data; name="response_format"\r\n\r\n'));
    parts.push(Buffer.from('verbose_json\r\n'));

    // language field: omitted unless it is a valid Whisper code, so Groq
    // auto-detects per sentence instead of rejecting an empty/invalid value.
    if (languageCode) {
      parts.push(Buffer.from(`--${boundary}\r\n`));
      parts.push(Buffer.from('Content-Disposition: form-data; name="language"\r\n\r\n'));
      parts.push(Buffer.from(`${languageCode}\r\n`));
    }

    // temperature field (0 = deterministic)
    parts.push(Buffer.from(`--${boundary}\r\n`));
    parts.push(Buffer.from('Content-Disposition: form-data; name="temperature"\r\n\r\n'));
    parts.push(Buffer.from('0\r\n'));

    // file field
    parts.push(Buffer.from(`--${boundary}\r\n`));
    parts.push(Buffer.from(`Content-Disposition: form-data; name="file"; filename="audio.${ext}"\r\n`));
    parts.push(Buffer.from(`Content-Type: ${mimeType}\r\n\r\n`));
    parts.push(audioBuffer);
    parts.push(Buffer.from('\r\n'));

    // closing boundary
    parts.push(Buffer.from(`--${boundary}--\r\n`));

    return Buffer.concat(parts);
  }

  private extFromMime(mime: string): string {
    if (mime.includes('webm')) return 'webm';
    if (mime.includes('mp4') || mime.includes('m4a')) return 'mp4';
    if (mime.includes('ogg')) return 'ogg';
    if (mime.includes('wav')) return 'wav';
    return 'webm';
  }
}

export class SttNotConfiguredError extends Error {
  constructor() {
    super('STT provider not configured. Set GROQ_API_KEY or WHISPER_API_KEY.');
    this.name = 'SttNotConfiguredError';
  }
}

export class SttProviderError extends Error {
  readonly upstreamText?: string;
  readonly status?: number;
  constructor(message: string, upstreamText?: string, status?: number) {
    super(message);
    this.name = 'SttProviderError';
    this.upstreamText = upstreamText;
    this.status = status;
  }
}

export class SttTimeoutError extends Error {
  constructor() {
    super('STT request timed out');
    this.name = 'SttTimeoutError';
  }
}

export class SttAbortedError extends Error {
  readonly label: string;
  constructor(label: string) {
    super(`STT pass ${label} aborted`);
    this.name = 'SttAbortedError';
    this.label = label;
  }
}

export class SttDeadlineError extends Error {
  readonly pending: string[];
  constructor(pending: string[]) {
    super(`STT deadline exceeded; still pending: ${pending.join(', ') || 'none'}`);
    this.name = 'SttDeadlineError';
    this.pending = pending;
  }
}