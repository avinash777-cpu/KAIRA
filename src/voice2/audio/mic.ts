/**
 * Single shared microphone stream + AudioContext + AudioWorklet tap.
 * - One getUserMedia call for the whole app
 * - One AudioContext (resumed on first user gesture / visibilitychange)
 * - One AudioWorklet (pcm-tap) posting 16kHz mono Float32 frames
 * - Ring buffer keeping last 2 seconds of audio (pre-roll)
 * - Level meter writing --kaira-level CSS variable from a single rAF (30fps cap)
 */

const TARGET_SAMPLE_RATE = 16000;
const RING_BUFFER_SECONDS = 2;
const FRAME_MS = 30;
const FRAME_SAMPLES = Math.ceil(TARGET_SAMPLE_RATE * FRAME_MS / 1000);
const RING_BUFFER_FRAMES = Math.ceil(RING_BUFFER_SECONDS * 1000 / FRAME_MS);
const LEVEL_FPS_CAP = 30;
const LEVEL_FRAME_INTERVAL = 1000 / LEVEL_FPS_CAP;

let audioContext: AudioContext | null = null;
let mediaStream: MediaStream | null = null;
let workletNode: AudioWorkletNode | null = null;
let sourceNode: MediaStreamAudioSourceNode | null = null;
let analyserNode: AnalyserNode | null = null;
let running = false;
let startPromise: Promise<boolean> | null = null;
let levelRaf: number | null = null;
let lastLevelTime = 0;
let currentLevel = 0;
let peakLevel5s = 0;
let peakLevelTimer: number | null = null;

const frameListeners = new Set<(frame: Float32Array) => void>();
const ringBuffer: Float32Array[] = [];
let ringWritePos = 0;
let ringFramesCount = 0;

let lastError: string | null = null;
let lastUpdateTime = 0;
let framesReceived = 0;
let framesReceivedLastSecond = 0;
let fpsTimer: number | null = null;

type MicState = 'idle' | 'starting' | 'running' | 'stopped' | 'error';
let micState: MicState = 'idle';

function setMicState(newState: MicState) {
  micState = newState;
}

function getMicState(): MicState {
  return micState;
}

function getTrackReadyState(): MediaStreamTrackState | null {
  return mediaStream?.getAudioTracks()[0]?.readyState ?? null;
}

function isMicReady(): boolean {
  const track = mediaStream?.getAudioTracks()[0];
  return track?.readyState === 'live';
}

function setError(err: string | null) {
  lastError = err;
  lastUpdateTime = Date.now();
  if (err) setMicState('error');
}

function getLastError(): string | null {
  return lastError;
}

function getLastUpdateTime(): number {
  return lastUpdateTime;
}

function addFrameListener(cb: (frame: Float32Array) => void): () => void {
  frameListeners.add(cb);
  return () => frameListeners.delete(cb);
}

function getRingBufferFrames(): Float32Array[] {
  const frames: Float32Array[] = [];
  if (ringFramesCount === 0) return frames;
  const start = ringWritePos - ringFramesCount;
  for (let i = 0; i < ringFramesCount; i++) {
    const idx = (start + i + RING_BUFFER_FRAMES) % RING_BUFFER_FRAMES;
    frames.push(ringBuffer[idx]);
  }
  return frames;
}

function clearRingBuffer(): void {
  ringWritePos = 0;
  ringFramesCount = 0;
}

function pushFrame(frame: Float32Array): void {
  ringBuffer[ringWritePos] = frame;
  ringWritePos = (ringWritePos + 1) % RING_BUFFER_FRAMES;
  if (ringFramesCount < RING_BUFFER_FRAMES) ringFramesCount++;
}

function computeRMS(frame: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < frame.length; i++) {
    sum += frame[i] * frame[i];
  }
  return Math.sqrt(sum / frame.length);
}

function updateLevel(): void {
  if (!analyserNode) return;

  const now = performance.now();
  if (now - lastLevelTime < LEVEL_FRAME_INTERVAL) return;
  lastLevelTime = now;

  const data = new Uint8Array(analyserNode.frequencyBinCount);
  analyserNode.getByteFrequencyData(data);
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
  const rms = Math.sqrt(sum / data.length) / 255;

  currentLevel = rms;
  if (rms > peakLevel5s) peakLevel5s = rms;

  if (typeof document !== 'undefined') {
    document.documentElement.style.setProperty('--kaira-level', rms.toFixed(4));
  }
}

function startLevelLoop(): void {
  if (levelRaf) return;
  lastLevelTime = performance.now();
  peakLevel5s = 0;
  if (peakLevelTimer) clearInterval(peakLevelTimer);
  peakLevelTimer = window.setInterval(() => { peakLevel5s = 0; }, 5000);

  function loop() {
    updateLevel();
    levelRaf = requestAnimationFrame(loop);
  }
  loop();
}

function stopLevelLoop(): void {
  if (levelRaf) {
    cancelAnimationFrame(levelRaf);
    levelRaf = null;
  }
  if (peakLevelTimer) {
    clearInterval(peakLevelTimer);
    peakLevelTimer = null;
  }
  if (typeof document !== 'undefined') {
    document.documentElement.style.setProperty('--kaira-level', '0');
  }
}

function startFpsCounter(): void {
  if (fpsTimer) return;
  framesReceivedLastSecond = 0;
  fpsTimer = window.setInterval(() => {
    framesReceivedLastSecond = framesReceived;
    framesReceived = 0;
  }, 1000);
}

function stopFpsCounter(): void {
  if (fpsTimer) {
    clearInterval(fpsTimer);
    fpsTimer = null;
  }
}

async function ensureAudioContext(): Promise<AudioContext> {
  if (audioContext) {
    if (audioContext.state === 'suspended') {
      try { await audioContext.resume(); } catch {}
    }
    return audioContext;
  }

  audioContext = new AudioContext({ sampleRate: TARGET_SAMPLE_RATE });
  if (audioContext.state === 'suspended') {
    try { await audioContext.resume(); } catch {}
  }
  return audioContext;
}

async function loadWorklet(ctx: AudioContext): Promise<void> {
  try {
    await ctx.audioWorklet.addModule('/worklets/pcm-tap.js');
  } catch (e) {
    throw new Error('AudioWorklet load failed: ' + (e as Error).message);
  }
}

async function startMic(): Promise<boolean> {
  if (running && mediaStream && audioContext) {
    if (audioContext.state === 'suspended') {
      try { await audioContext.resume(); } catch {}
    }
    setMicState('running');
    startLevelLoop();
    startFpsCounter();
    return true;
  }

  if (startPromise) {
    return startPromise;
  }

  // Missing on insecure origins and in test environments.
  if (!navigator.mediaDevices?.getUserMedia) {
    setError('Microphone is not available in this browser');
    console.warn('[KAIRA voice] Mic: microphone API not available');
    return false;
  }

  startPromise = (async () => {
    setMicState('starting');
    setError(null);
    console.log('[KAIRA voice] Mic: waiting for getUserMedia...');

    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      console.log('[KAIRA voice] Mic: getUserMedia OK, track:', mediaStream.getAudioTracks()[0]?.label);
    } catch (e) {
      startPromise = null;
      setError('Mic permission denied or unavailable');
      setMicState('error');
      console.error('[KAIRA voice] Mic: getUserMedia failed:', (e as Error).message);
      return false;
    }

    try {
      const ctx = await ensureAudioContext();
      console.log('[KAIRA voice] Mic: AudioContext ready, loading worklet...');
      await loadWorklet(ctx);

      sourceNode = ctx.createMediaStreamSource(mediaStream);
      analyserNode = ctx.createAnalyser();
      analyserNode.fftSize = 256;
      analyserNode.smoothingTimeConstant = 0.8;
      sourceNode.connect(analyserNode);

      workletNode = new AudioWorkletNode(ctx, 'pcm-tap', {
        processorOptions: { sourceSampleRate: ctx.sampleRate },
      });
      workletNode.port.onmessage = (e) => {
        const frame = e.data as Float32Array;
        framesReceived++;
        pushFrame(frame);
        for (const cb of frameListeners) cb(frame);
      };
      sourceNode.connect(workletNode);
      workletNode.connect(ctx.destination);

      clearRingBuffer();
      running = true;
      startPromise = null;
      setMicState('running');
      startLevelLoop();
      startFpsCounter();
      console.log('[KAIRA voice] Mic: running');
      return true;
    } catch (e) {
      startPromise = null;
      const msg = 'Audio setup failed: ' + (e as Error).message;
      setError(msg);
      setMicState('error');
      stopMic();
      console.error('[KAIRA voice] Mic: setup failed:', msg);
      return false;
    }
  })();

  return startPromise;
}

function stopMic(): void {
  running = false;
  startPromise = null;
  setMicState('stopped');

  if (workletNode) {
    try { workletNode.disconnect(); } catch {}
    workletNode = null;
  }
  if (sourceNode) {
    try { sourceNode.disconnect(); } catch {}
    sourceNode = null;
  }
  if (analyserNode) {
    try { analyserNode.disconnect(); } catch {}
    analyserNode = null;
  }
  if (mediaStream) {
    mediaStream.getTracks().forEach(t => t.stop());
    mediaStream = null;
  }

  stopLevelLoop();
  stopFpsCounter();
}

function getStream(): MediaStream | null {
  return mediaStream;
}

function getContext(): AudioContext | null {
  return audioContext;
}

function isRunning(): boolean {
  return running && !!mediaStream && !!audioContext;
}

function getAnalyser(): AnalyserNode | null {
  return analyserNode;
}

function getCurrentLevel(): number {
  return currentLevel;
}

function getPeakLevel5s(): number {
  return peakLevel5s;
}

function getFramesPerSecond(): number {
  return framesReceivedLastSecond;
}

function getSampleRate(): number {
  return audioContext?.sampleRate ?? TARGET_SAMPLE_RATE;
}

function getTrackLabel(): string | null {
  return mediaStream?.getAudioTracks()[0]?.label ?? null;
}

export const mic = {
  start: startMic,
  stop: stopMic,
  getStream,
  getContext,
  isRunning,
  isMicReady,
  getAnalyser,
  getCurrentLevel,
  getPeakLevel5s,
  getFramesPerSecond,
  getSampleRate,
  getTrackReadyState,
  getTrackLabel,
  getMicState,
  getLastError,
  getLastUpdateTime,
  addFrameListener,
  getRingBufferFrames,
  clearRingBuffer,
};

if (typeof window !== 'undefined') {
  const resumeOnGesture = async () => {
    if (audioContext?.state === 'suspended') {
      try { await audioContext.resume(); } catch {}
    }
  };
  ['click', 'keydown', 'touchstart'].forEach(evt => {
    window.addEventListener(evt, resumeOnGesture, { once: true, passive: true });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && audioContext?.state === 'suspended') {
      audioContext.resume().catch(() => {});
    }
  });
}