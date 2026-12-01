/**
 * Edge audio carries silence at both ends of every clip, which is heard as a gap
 * between sentences. This returns the part of a clip worth playing, keeping a
 * little padding so sentences still sound separate.
 */

/** Samples quieter than this (about -50 dBFS) count as silence. */
const SILENCE_THRESHOLD = 0.003;
const LEAD_PAD_S = 0.03;
const TAIL_PAD_S = 0.12;

export interface PlayRange {
  /** Seconds into the clip where playback starts. */
  offset: number;
  /** Seconds of audio to play. */
  duration: number;
}

export function speechRange(
  samples: Float32Array,
  sampleRate: number,
): PlayRange {
  const total = samples.length / sampleRate;
  let first = 0;
  while (first < samples.length && Math.abs(samples[first]) < SILENCE_THRESHOLD) first += 1;
  // An entirely quiet clip is played unchanged.
  if (first === samples.length) return { offset: 0, duration: total };
  let last = samples.length - 1;
  while (last > first && Math.abs(samples[last]) < SILENCE_THRESHOLD) last -= 1;
  const offset = Math.max(0, first / sampleRate - LEAD_PAD_S);
  const end = Math.min(total, (last + 1) / sampleRate + TAIL_PAD_S);
  return { offset, duration: end - offset };
}
