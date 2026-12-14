export interface AudioChannel {
  amplitude: number;
  beat: boolean;
  active: boolean;
}

export type AudioChannelName = 'input' | 'output';

export interface AudioBus {
  readonly input: AudioChannel;
  readonly output: AudioChannel;
  setInput(amplitude: number, beat?: boolean, active?: boolean): void;
  setOutput(amplitude: number, beat?: boolean, active?: boolean): void;
  clear(channel?: AudioChannelName): void;
}

export function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export const audioBus: AudioBus = createAudioBus();

export function createAudioBus(): AudioBus {
  const input: AudioChannel = { amplitude: 0, beat: false, active: false };
  const output: AudioChannel = { amplitude: 0, beat: false, active: false };

  const write = (
    channel: AudioChannel,
    amplitude: number,
    beat = false,
    active = true,
  ) => {
    channel.amplitude = clampUnit(amplitude);
    channel.beat = beat;
    channel.active = active;
  };

  const reset = (channel: AudioChannel) => {
    channel.amplitude = 0;
    channel.beat = false;
    channel.active = false;
  };

  return {
    input,
    output,
    setInput(amplitude, beat, active) {
      write(input, amplitude, beat, active);
    },
    setOutput(amplitude, beat, active) {
      write(output, amplitude, beat, active);
    },
    clear(channel) {
      if (channel !== 'output') reset(input);
      if (channel !== 'input') reset(output);
    },
  };
}
