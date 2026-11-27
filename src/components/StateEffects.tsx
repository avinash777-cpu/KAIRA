import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { CoreStateController } from '../core/CoreStateController';
import {
  EMPTY_EFFECT_WEIGHTS,
  stepEffectWeights,
  targetEffectWeights,
  type StateEffectWeights,
} from '../core/animation/stateEffectWeights';
import { PHASE_DURATIONS } from '../core/animation/phases';

export const EFFECT_WHITE = '#FFFFFF';
export const EFFECT_GRAY = '#E4E4E4';
const EFFECT_Z = 0.18;
const EFFECT_RENDER_ORDER = 24;

// Placeholder: the next PROCESSING animation is added here.
export function processingEffect(): void {}

// Slower blend than the old 8: processing and responding now crossfade
// smoothly into each other instead of snapping between overlays.
const EFFECT_RATE = 6;

const RESPOND_PERIOD = 3.2;
const RESPOND_BASE = 2.35;
const RESPOND_RANGE = 2.6;

// ─── Activation / deactivation — energy awakening and dissipation.
// Atomic disassembly/reconstruction is owned by AICore3D (DispersionDriver);
// StateEffects draws no central or outer ring during activation. The particle
// globe stays exclusively dots and nothing replaces the retired rings.

// Success — completion flash + convergence.
const SUCCESS_FLASH_R0 = 0.45;
const SUCCESS_FLASH_R1 = 0.52;

// Error — inverted dim pulse.
const ERROR_PULSE_R = 2.6;

// Pause — frozen dimmed halo.
const PAUSE_HALO_R = 3.4;

// Gesture-ready — slow rotating marker beacon (placeholder, no gesture input).
const GESTURE_MARKER_R = 4.0;
const GESTURE_MARKER_LEN = 0.5;
const GESTURE_SPEED = 0.5;

export function effectMaterial(color: string): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
}

export interface StateEffectsProps {
  c: CoreStateController;
  reduced?: boolean;
  low?: boolean;
}

interface StateEffectsProbe {
  weights: StateEffectWeights;
  phase: () => string;
  audio: () => number;
  beat: () => boolean;
  inputActive: () => boolean;
  outputActive: () => boolean;
}

/**
 * State-specific overlays. One useFrame subscriber inside the existing Canvas;
 * no independent loop, React state, or per-frame allocation.
 */
export function StateEffects({ c, reduced = false }: StateEffectsProps) {
  const weights = useRef<StateEffectWeights>({ ...EMPTY_EFFECT_WEIGHTS });
  const respondingRef = useRef<THREE.Group>(null);
  const responseARef = useRef<THREE.Mesh>(null);
  const responseBRef = useRef<THREE.Mesh>(null);
  const responseCRef = useRef<THREE.Mesh>(null);

  const responseMats = useMemo(
    () => [effectMaterial(EFFECT_WHITE), effectMaterial(EFFECT_GRAY), effectMaterial(EFFECT_WHITE)],
    [],
  );
  const responseMeshes = useMemo(
    () => [responseARef, responseBRef, responseCRef],
    [],
  );

  const successFlashRef = useRef<THREE.Mesh>(null);
  const errorPulseRef = useRef<THREE.Mesh>(null);
  const pauseHaloRef = useRef<THREE.Mesh>(null);
  const gestureMarkerRef = useRef<THREE.Mesh>(null);

  const responseGeo = useMemo(() => new THREE.RingGeometry(0.972, 1, 96), []);

  const successFlashMat = useMemo(() => effectMaterial(EFFECT_WHITE), []);
  const errorPulseMat = useMemo(() => effectMaterial(EFFECT_GRAY), []);
  const pauseHaloMat = useMemo(() => effectMaterial(EFFECT_GRAY), []);
  const gestureMarkerMat = useMemo(() => effectMaterial(EFFECT_GRAY), []);

  const successFlashGeo = useMemo(() => new THREE.RingGeometry(SUCCESS_FLASH_R0, SUCCESS_FLASH_R1, 64), []);
  const errorPulseGeo = useMemo(() => new THREE.RingGeometry(ERROR_PULSE_R - 0.035, ERROR_PULSE_R + 0.035, 64), []);
  const pauseHaloGeo = useMemo(() => new THREE.RingGeometry(PAUSE_HALO_R - 0.035, PAUSE_HALO_R + 0.035, 64), []);
  const gestureMarkerGeo = useMemo(() => new THREE.PlaneGeometry(0.04, GESTURE_MARKER_LEN), []);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const probe: StateEffectsProbe = {
      weights: weights.current,
      phase: () => c.phase,
      audio: () => c.activeAudio,
      beat: () => c.activeBeat,
      inputActive: () => c.inputActive,
      outputActive: () => c.outputActive,
    };
    (window as unknown as { __stateEffects?: StateEffectsProbe }).__stateEffects = probe;
    return () => {
      delete (window as unknown as { __stateEffects?: StateEffectsProbe }).__stateEffects;
    };
  }, [c]);

  useFrame(({ clock }, dt) => {
    const target = targetEffectWeights(c.phase);
    if (reduced) {
      weights.current.listening = target.listening;
      weights.current.processing = target.processing;
      weights.current.responding = target.responding;
      weights.current.activating = target.activating;
      weights.current.success = target.success;
      weights.current.error = target.error;
      weights.current.paused = target.paused;
      weights.current.gestureReady = target.gestureReady;
    } else {
      stepEffectWeights(weights.current, target, dt, EFFECT_RATE);
    }

    const w = weights.current;
    const audio = c.activeAudio;

    if (weights.current.processing > 0.01) processingEffect();

    if (respondingRef.current) {
      const visible = w.responding > 0.01;
      respondingRef.current.visible = visible;
      if (visible) {
        const outputActive = c.outputActive;
        const output = outputActive ? audio : 0;
        for (let i = 0; i < 3; i++) {
          const p = reduced ? 0 : (c.phaseElapsed / RESPOND_PERIOD + i / 3) % 1;
          const scale = reduced
            ? RESPOND_BASE + i * 0.75
            : RESPOND_BASE + p * RESPOND_RANGE + (outputActive ? output * 0.04 : 0);
          const alpha = reduced
            ? 0.35
            : (1 - p) * (outputActive ? 0.48 + output * 0.40 : 0.37);
          const mesh = responseMeshes[i].current;
          if (mesh) mesh.scale.setScalar(scale);
          responseMats[i].opacity = Math.min(1, w.responding * alpha);
        }
      }
    }

    // Activation draws no rings; AtomicDispersion owns the awakening motion.

    // Energy trails were removed — dispersion is handled by AtomicDispersion.

    // Success — completion flash + convergence.
    if (successFlashRef.current) {
      const visible = w.success > 0.01;
      successFlashRef.current.visible = visible;
      if (visible) {
        const p = Math.min(1, c.phaseElapsed / PHASE_DURATIONS.success);
        successFlashRef.current.scale.setScalar(1 + p * 3);
        successFlashMat.opacity = Math.min(1, w.success * (1 - p) * 0.9);
      }
    }

    // Error — inverted dim pulse.
    if (errorPulseRef.current) {
      const visible = w.error > 0.01;
      errorPulseRef.current.visible = visible;
      if (visible) {
        const p = (clock.elapsedTime % 1.6) / 1.6;
        errorPulseRef.current.scale.setScalar(1 + p * 0.6);
        errorPulseMat.opacity = Math.min(1, w.error * 0.58 * (1 - p));
      }
    }

    // Pause — frozen dimmed halo.
    if (pauseHaloRef.current) {
      const visible = w.paused > 0.01;
      pauseHaloRef.current.visible = visible;
      if (visible) {
        pauseHaloMat.opacity = Math.min(1, w.paused * 0.46);
      }
    }

    // Gesture-ready — slow rotating marker beacon (placeholder, no gesture input).
    if (gestureMarkerRef.current) {
      const visible = w.gestureReady > 0.01;
      gestureMarkerRef.current.visible = visible;
      if (visible) {
        const t = reduced ? 0 : clock.elapsedTime * GESTURE_SPEED;
        gestureMarkerRef.current.rotation.z = t;
        gestureMarkerRef.current.position.set(Math.cos(t) * GESTURE_MARKER_R, Math.sin(t) * GESTURE_MARKER_R, EFFECT_Z);
        gestureMarkerMat.opacity = Math.min(1, w.gestureReady * 0.6);
      }
    }
  });

  return (
    <>
      <group ref={respondingRef} position={[0, 0, EFFECT_Z]} visible={false}>
        <mesh
          ref={responseARef}
          geometry={responseGeo}
          material={responseMats[0]}
          renderOrder={EFFECT_RENDER_ORDER}
        />
        <mesh
          ref={responseBRef}
          geometry={responseGeo}
          material={responseMats[1]}
          renderOrder={EFFECT_RENDER_ORDER}
        />
        <mesh
          ref={responseCRef}
          geometry={responseGeo}
          material={responseMats[2]}
          renderOrder={EFFECT_RENDER_ORDER}
        />
      </group>

      <mesh
        ref={successFlashRef}
        geometry={successFlashGeo}
        material={successFlashMat}
        renderOrder={EFFECT_RENDER_ORDER}
      />

      <mesh
        ref={errorPulseRef}
        geometry={errorPulseGeo}
        material={errorPulseMat}
        renderOrder={EFFECT_RENDER_ORDER}
      />

      <mesh
        ref={pauseHaloRef}
        geometry={pauseHaloGeo}
        material={pauseHaloMat}
        renderOrder={EFFECT_RENDER_ORDER}
      />

      <mesh
        ref={gestureMarkerRef}
        geometry={gestureMarkerGeo}
        material={gestureMarkerMat}
        renderOrder={EFFECT_RENDER_ORDER}
      />
    </>
  );
}

export default StateEffects;
