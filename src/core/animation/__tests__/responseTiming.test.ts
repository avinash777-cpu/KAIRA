import { describe, expect, it } from 'vitest';
import {
  RESPONSE_HOLD_MAX_MS,
  RESPONSE_HOLD_MIN_MS,
  responseHoldMs,
} from '../responseTiming';

describe('response hold timing', () => {
  it('keeps short answers on screen for at least 15 seconds', () => {
    expect(responseHoldMs('')).toBe(RESPONSE_HOLD_MIN_MS);
    expect(responseHoldMs('Short answer.')).toBe(RESPONSE_HOLD_MIN_MS);
  });

  it('grows with the amount of text', () => {
    const medium = 'word '.repeat(200);
    expect(responseHoldMs(medium)).toBeGreaterThan(RESPONSE_HOLD_MIN_MS);
    expect(responseHoldMs(medium)).toBeLessThan(RESPONSE_HOLD_MAX_MS);
  });

  it('caps very long answers at 90 seconds', () => {
    expect(responseHoldMs('word '.repeat(4000))).toBe(RESPONSE_HOLD_MAX_MS);
  });
});
