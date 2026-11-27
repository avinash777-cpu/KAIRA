/**
 * How long a completed response stays on screen before it is dismissed.
 *
 * The duration grows with the amount of text so the reader is never rushed,
 * but stays bounded: short answers get enough time to register, while very
 * long answers eventually return the core to standby.
 */
export const RESPONSE_HOLD_MIN_MS = 15_000;
export const RESPONSE_HOLD_MAX_MS = 90_000;

const RESPONSE_HOLD_BASE_MS = 6_000;
const RESPONSE_READ_MS_PER_CHAR = 55;

export function responseHoldMs(text: string): number {
  const chars = Array.from(text).length;
  const reading = RESPONSE_HOLD_BASE_MS + chars * RESPONSE_READ_MS_PER_CHAR;
  return Math.min(RESPONSE_HOLD_MAX_MS, Math.max(RESPONSE_HOLD_MIN_MS, reading));
}
