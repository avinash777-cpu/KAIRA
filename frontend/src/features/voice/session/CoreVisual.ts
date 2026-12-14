import type { CoreStateController } from '../../../core/CoreStateController';
import { audioBus } from '../../../core/audio/audioBus';
import { speechGate } from '../audio/SpeechGate';
import {
  VISUAL_GRACE_MS,
  VISUAL_HANGOVER_MS,
  VISUAL_LEVEL_ATTACK,
  VISUAL_LEVEL_RELEASE,
  VISUAL_MIN_ON_MS,
} from '../config';

/**
 * The only module allowed to write the Core's listening state and input level.
 *
 * The visual is driven by the speech gate plus a small envelope, never by the
 * state machine flipping through intermediate states. Once it is on it stays on
 * for at least VISUAL_MIN_ON_MS, survives a short word gap for
 * VISUAL_HANGOVER_MS, and fades its level instead of snapping to zero. The
 * CAPTURING -> PROCESSING hand-off therefore keeps the listening look until the
 * hangover completes; only then does the Core move to processing.
 */
export type CoreVisualFlowState =
  | 'SLEEPING'
  | 'CAPTURING'
  | 'PROCESSING'
  | 'ANSWERING'
  | 'FOLLOW_UP'
  | 'PAUSED';

let controller: CoreStateController | null = null;
let flowState: CoreVisualFlowState = 'SLEEPING';
let visualOn = false;
let visualOnAt = 0;
let gateClosedAt = 0;
let graceUntil = 0;
let smoothedLevel = 0;
let emittedListening = false;
let gateUnsub: (() => void) | null = null;

function isArmed(state: CoreVisualFlowState): boolean {
  return state === 'CAPTURING' || state === 'FOLLOW_UP';
}

function emitListening(): void {
  if (!controller) return;
  const force = flowState === 'CAPTURING';
  if (!force && (controller.phase === 'processing' || controller.phase === 'responding')) return;
  if (controller.phase !== 'listening') controller.setState('listening');
  audioBus.setInput(smoothedLevel, false, true);
  emittedListening = true;
}

function emitArmedIdle(): void {
  if (!controller) return;
  audioBus.clear('input');
  emittedListening = false;
  if (controller.phase !== 'idle') controller.setState('idle');
}

function emitIdle(): void {
  if (!controller) return;
  audioBus.clear('input');
  emittedListening = false;
  if (controller.phase === 'responding') return;
  if (controller.responseComplete) return;
  if (controller.phase !== 'idle') controller.setState('idle');
}

function emitProcessing(): void {
  if (!controller) return;
  audioBus.clear('input');
  if (controller.phase !== 'processing') controller.setState('processing');
  emittedListening = false;
}

function emitAnswering(): void {
  if (!controller) return;
  audioBus.clear('input');
  if (controller.phase !== 'responding') controller.setState('speaking');
  emittedListening = false;
}

function finishVisual(): void {
  visualOn = false;
  gateClosedAt = 0;
  smoothedLevel = 0;
  if (flowState === 'PROCESSING') {
    stopGate();
    emitProcessing();
  } else if (flowState === 'ANSWERING') {
    stopGate();
    emitAnswering();
  } else if (flowState === 'FOLLOW_UP') {
    emitArmedIdle();
  } else {
    emitIdle();
  }
}

function ensureGate(): void {
  if (gateUnsub) return;
  gateUnsub = speechGate.subscribe(onGate, 'normal');
}

function stopGate(): void {
  if (!gateUnsub) return;
  gateUnsub();
  gateUnsub = null;
}

function onGate(isOpen: boolean, level: number): void {
  if (!controller) return;
  const now = performance.now();

  if (isOpen) {
    if (isArmed(flowState)) {
      gateClosedAt = 0;
      if (!visualOn) {
        visualOn = true;
        visualOnAt = now;
      }
    }
  } else if (visualOn && gateClosedAt === 0) {
    gateClosedAt = now;
  }

  if (!visualOn) {
    if (emittedListening) emitIdle();
    return;
  }

  const target = isOpen ? Math.min(1, Math.max(0, level)) : 0;
  const factor = isOpen ? VISUAL_LEVEL_ATTACK : VISUAL_LEVEL_RELEASE;
  smoothedLevel += (target - smoothedLevel) * factor;
  if (smoothedLevel < 0.001) smoothedLevel = 0;

  if (controller.phase === 'idle' || controller.phase === 'listening' || flowState === 'CAPTURING') {
    emitListening();
  }

  if (!isOpen) {
    const graceDone = flowState !== 'CAPTURING' || now >= graceUntil;
    const minOnDone = now - visualOnAt >= VISUAL_MIN_ON_MS;
    const hangoverDone = now - gateClosedAt >= VISUAL_HANGOVER_MS;
    if (graceDone && minOnDone && hangoverDone) finishVisual();
  }
}

function onVisibilityChange(): void {
  if (document.hidden) {
    stopGate();
    audioBus.clear('input');
    return;
  }
  if (isArmed(flowState) || visualOn) ensureGate();
}

/**
 * Switches the visual flow state. Safe to call repeatedly with the same value:
 * the gate is only (re)subscribed when needed and no Core state is re-sent.
 */
export function setCoreVisualFlowState(next: CoreVisualFlowState): void {
  flowState = next;
  const now = performance.now();

  switch (next) {
    case 'SLEEPING':
    case 'PAUSED':
      stopGate();
      visualOn = false;
      gateClosedAt = 0;
      smoothedLevel = 0;
      emitIdle();
      break;

    case 'CAPTURING':
      ensureGate();
      visualOn = true;
      visualOnAt = now;
      graceUntil = now + VISUAL_GRACE_MS;
      gateClosedAt = speechGate.getIsOpen() ? 0 : now;
      emitListening();
      break;

    case 'FOLLOW_UP':
      ensureGate();
      // Armed but quiet: looks idle until the gate opens on real speech.
      if (!visualOn) emitArmedIdle();
      break;

    case 'PROCESSING':
      if (visualOn) {
        // Keep the listening tail alive until the hangover completes.
        if (gateClosedAt === 0 && !speechGate.getIsOpen()) gateClosedAt = now;
      } else {
        stopGate();
        emitProcessing();
      }
      break;

    case 'ANSWERING':
      if (visualOn) {
        if (gateClosedAt === 0 && !speechGate.getIsOpen()) gateClosedAt = now;
      } else {
        stopGate();
        emitAnswering();
      }
      break;
  }
}

export function startCoreVisual(nextController: CoreStateController): () => void {
  controller = nextController;
  flowState = 'SLEEPING';
  visualOn = false;
  visualOnAt = 0;
  gateClosedAt = 0;
  graceUntil = 0;
  smoothedLevel = 0;
  emittedListening = false;
  document.addEventListener('visibilitychange', onVisibilityChange);

  return () => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    stopGate();
    audioBus.clear('input');
    controller = null;
    visualOn = false;
    smoothedLevel = 0;
  };
}
