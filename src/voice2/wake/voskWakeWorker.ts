// Vosk wake word worker — grammar-free recognizer, wake matching in code

import type { Model } from 'vosk-browser';
import type { KaldiRecognizer } from 'vosk-browser/dist/model';

let model: Model | null = null;
let recognizer: KaldiRecognizer | null = null;
const SAMPLE_RATE = 16000;
let loaded = false;
let firstAudioFed = false;
let recognizerReady = false;

const WAKE_PHRASES = [
  'kaira',
  'hey kaira',
  'hi kaira',
  'a kaira',
  'kyra',
  'kira',
  'kara',
  'hey kyra',
  'hey kira',
  'hey kara',
];

let lastWakeTime = 0;
const DEBOUNCE_MS = 1500;

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function checkWakeMatch(text: string, isPartial = false): void {
  const now = Date.now();
  if (now - lastWakeTime < DEBOUNCE_MS) return;

  const normalized = normalizeText(text);
  for (const phrase of WAKE_PHRASES) {
    if (normalized.includes(phrase)) {
      lastWakeTime = now;
      postMessage({ type: 'wake', phrase, text, isPartial });
      return;
    }
  }
}

async function initVosk(modelUrl: string): Promise<void> {
  try {
    const vosk = await import('vosk-browser');

    console.log('[KAIRA voice] Vosk worker: Loading model from', modelUrl);
    model = await vosk.createModel(modelUrl, -2);
    console.log('[KAIRA voice] Vosk worker: Model loaded, building Recognizer (no grammar)...');
    
    // Create recognizer WITHOUT grammar - do wake matching in code
    recognizer = new model.KaldiRecognizer(SAMPLE_RATE);
    recognizer.setWords(true);

    // Set up event listeners for partial and final results
    recognizer.on('partialresult', (message: any) => {
      const text = message.result?.partial ?? '';
      if (text) {
        postMessage({ type: 'partial', text });
        checkWakeMatch(text, true);
      }
    });

    recognizer.on('result', (message: any) => {
      const text = message.result?.text ?? '';
      if (text) {
        postMessage({ type: 'final', text });
        checkWakeMatch(text, false);
      }
    });

    recognizerReady = true;
    loaded = true;
    console.log('[KAIRA voice] Vosk worker: Recognizer created successfully (no grammar)');
    postMessage({ type: 'loaded', recognizerState: 'listening' });
  } catch (e) {
    const errMsg = (e as Error).message;
    console.error('[KAIRA voice] Vosk worker: Recognizer creation failed:', errMsg);
    postMessage({ type: 'error', error: `Recognizer creation failed: ${errMsg}` });
    postMessage({ type: 'recognizerState', state: 'error' });
  }
}

function processAudio(pcmData: Float32Array): void {
  if (!recognizerReady || !recognizer) return;

  if (!firstAudioFed) {
    firstAudioFed = true;
    console.log('[KAIRA voice] Vosk worker: First audio chunk fed to recognizer');
  }

  recognizer.acceptWaveformFloat(pcmData, SAMPLE_RATE);
}

function reset(): void {
  if (recognizer) {
    recognizer.remove();
    recognizer = null;
  }
  if (model) {
    model.terminate();
    model = null;
  }
  loaded = false;
  recognizerReady = false;
  firstAudioFed = false;
  lastWakeTime = 0;
}

self.onmessage = async (e: MessageEvent) => {
  const { type, data } = e.data;
  switch (type) {
    case 'init': {
      console.log('[KAIRA voice] Vosk worker: Starting model load...');
      await initVosk(data.modelUrl);
      break;
    }
    case 'audio':
      processAudio(data.pcm);
      break;
    case 'reset':
      reset();
      break;
  }
};

export {};