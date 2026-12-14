// AudioWorklet that resamples to 16kHz mono and posts Float32 frames (20-40ms)

const TARGET_SAMPLE_RATE = 16000;
const FRAME_MS = 30; // 30ms frames
let frameSize = 0;
let resampleRatio = 1;
let buffer = new Float32Array(0);
let bufferPos = 0;

class PCMTapProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const processorOptions = options.processorOptions || {};
    const sourceSampleRate = processorOptions.sourceSampleRate || sampleRate;
    resampleRatio = sourceSampleRate / TARGET_SAMPLE_RATE;
    frameSize = Math.ceil(TARGET_SAMPLE_RATE * FRAME_MS / 1000);
    buffer = new Float32Array(frameSize * 2); // double for safety
    bufferPos = 0;

    this.port.onmessage = (e) => {
      if (e.data === 'reset') {
        bufferPos = 0;
      }
    };
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;

    const channelData = input[0]; // mono
    if (!channelData || channelData.length === 0) return true;

    // Simple linear interpolation resampling
    for (let i = 0; i < channelData.length; i++) {
      const srcIndex = i * resampleRatio;
      const srcIndexFloor = Math.floor(srcIndex);
      const frac = srcIndex - srcIndexFloor;

      let sample;
      if (srcIndexFloor + 1 < channelData.length) {
        sample = channelData[srcIndexFloor] * (1 - frac) + channelData[srcIndexFloor + 1] * frac;
      } else {
        sample = channelData[srcIndexFloor] || 0;
      }

      buffer[bufferPos++] = sample;

      if (bufferPos >= frameSize) {
        this.port.postMessage(buffer.slice(0, frameSize), [buffer.slice(0, frameSize).buffer]);
        bufferPos = 0;
      }
    }

    return true;
  }
}

registerProcessor('pcm-tap', PCMTapProcessor);