import { describe, it, expect } from 'vitest';
import { audioBus, clampUnit, createAudioBus } from '../audioBus';

describe('audio bus', () => {
  it('starts with silent inactive channels and stable references', () => {
    const bus = createAudioBus();
    expect(bus.input).toEqual({ amplitude: 0, beat: false, active: false });
    expect(bus.output).toEqual({ amplitude: 0, beat: false, active: false });
    expect(bus.input).toBe(bus.input);
    expect(bus.output).toBe(bus.output);
  });

  it('writes clamped input and output channels independently', () => {
    const bus = createAudioBus();
    bus.setInput(0.7, true);
    bus.setOutput(1.4, false, false);
    expect(bus.input).toEqual({ amplitude: 0.7, beat: true, active: true });
    expect(bus.output).toEqual({ amplitude: 1, beat: false, active: false });
  });

  it('normalizes non-finite and out-of-range amplitudes', () => {
    expect(clampUnit(-1)).toBe(0);
    expect(clampUnit(2)).toBe(1);
    expect(clampUnit(Number.NaN)).toBe(0);
    expect(clampUnit(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('clears one channel without touching the other', () => {
    const bus = createAudioBus();
    bus.setInput(0.4, true);
    bus.setOutput(0.8, true);
    bus.clear('input');
    expect(bus.input).toEqual({ amplitude: 0, beat: false, active: false });
    expect(bus.output.amplitude).toBe(0.8);
  });

  it('clears both channels by default', () => {
    const bus = createAudioBus();
    bus.setInput(0.4, true);
    bus.setOutput(0.8, true);
    bus.clear();
    expect(bus.input.active).toBe(false);
    expect(bus.output.active).toBe(false);
  });

  it('exposes one shared bus without sharing state with new buses', () => {
    audioBus.clear();
    const other = createAudioBus();
    audioBus.setInput(0.5, true);
    expect(audioBus.input.amplitude).toBe(0.5);
    expect(other.input.amplitude).toBe(0);
    audioBus.clear();
  });
});
