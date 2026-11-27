import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { CoreStateController } from '../core/CoreStateController';
import { stepWeight } from '../core/animation/stateEffectWeights';
import type { TaskKind, TaskOutcomeStatus } from '../core/animation/tasks';
import { TASK_VISUALS } from '../core/animation/taskVisuals';
import { EFFECT_GRAY, EFFECT_WHITE, effectMaterial } from './StateEffects';

const EFFECT_DIM = '#9A9A9A';
const TASK_Z = 0.22;
const TASK_RENDER_ORDER = 25;

const ORBIT_RADII = [4.82, 5.34, 5.86] as const;
const ORBIT_WIDTH = 0.028;
const ORBIT_ARCS = [1.05, 1.55, 0.72] as const;
const ORBIT_STARTS = [0.15, 2.2, 4.1] as const;

const SEG_R = 6.16;
const SEG_WIDTH = 0.045;
const SEG_ARC = 0.3;
const SEG_COUNT = 6;

const PULSE_BASE = 3.0;
const PULSE_RANGE = 3.4;

const SWEEP_LEN = 5.6;
const SWEEP_Y = SWEEP_LEN / 2;
const SWEEP_W = 0.028;
const SWEEP_GLOW_W = 0.15;
const SWEEP_START = Math.PI / 4;

const LOCK_R = 2.85;
const LOCK_TICK_LEN = 0.34;
const LOCK_DURATION = 0.9;

const OUTCOME_SUCCEEDED = 1.15;
const OUTCOME_FAILED = 1.0;
const OUTCOME_CANCELLED = 0.85;
const OUTCOME_INTERRUPTED = 0.7;

export interface TaskEffectsProps {
  c: CoreStateController;
  reduced?: boolean;
}

interface TaskParams {
  orbitSpeeds: [number, number, number];
  orbitOpacity: [number, number, number];
  segmentSpeed: number;
  segmentDirection: number;
  segmentGain: number;
  segmentRotate: number;
  pulseDirections: [number, number];
  pulsePeriod: number;
  pulseGain: number;
  sweepSpeed: number;
  sweepOpacity: number;
}

function createParams(): TaskParams {
  return {
    orbitSpeeds: [0, 0, 0],
    orbitOpacity: [0, 0, 0],
    segmentSpeed: 0,
    segmentDirection: 1,
    segmentGain: 0,
    segmentRotate: 0,
    pulseDirections: [1, 1],
    pulsePeriod: 2,
    pulseGain: 0,
    sweepSpeed: 0,
    sweepOpacity: 0,
  };
}

function outcomeDurationFor(kind: TaskKind, status: TaskOutcomeStatus): number {
  if (status === 'succeeded') {
    return kind === 'application-launch' ? 1.25 : OUTCOME_SUCCEEDED;
  }
  if (status === 'failed') return OUTCOME_FAILED;
  if (kind === 'gaming-session') return 0.6;
  if (status === 'interrupted') return OUTCOME_INTERRUPTED;
  return OUTCOME_CANCELLED;
}

function outcomeIntensity(status: TaskOutcomeStatus): number {
  if (status === 'succeeded') return 0.8;
  if (status === 'failed') return 0.35;
  return 0.3;
}

/**
 * Task-specific overlays. One useFrame subscriber, shared geometry/material
 * instances, no React state, and no independent animation loop.
 */
export function TaskEffects({ c, reduced = false }: TaskEffectsProps) {
  const intensity = useRef(0);
  const elapsed = useRef(0);
  const orbitRot = useRef<[number, number, number]>([
    ORBIT_STARTS[0],
    ORBIT_STARTS[1],
    ORBIT_STARTS[2],
  ]);
  const segmentRot = useRef(0);
  const sweepRot = useRef(SWEEP_START);
  const startedKey = useRef(-1);
  const outcomeKey = useRef(-1);
  const outcomeT = useRef(0);
  const outcomeKind = useRef<TaskKind | null>(null);
  const outcomeStatus = useRef<TaskOutcomeStatus | null>(null);
  const outcomeResultCount = useRef(0);
  const outcomeDuration = useRef(0);
  const params = useRef<TaskParams>(createParams());

  const taskGroupRef = useRef<THREE.Group>(null);
  const orbitRefs = useRef<Array<THREE.Group | null>>([]);
  const segmentGroupRef = useRef<THREE.Group>(null);
  const pulseRefs = useRef<Array<THREE.Mesh | null>>([]);
  const sweepGroupRef = useRef<THREE.Group>(null);
  const completionRef = useRef<THREE.Mesh>(null);
  const lockGroupRef = useRef<THREE.Group>(null);

  const orbitMats = useMemo(
    () => ORBIT_RADII.map(() => effectMaterial(EFFECT_GRAY)),
    [],
  );
  const segmentMats = useMemo(
    () => Array.from({ length: SEG_COUNT }, (_, i) => effectMaterial(i % 2 === 0 ? EFFECT_WHITE : EFFECT_GRAY)),
    [],
  );
  const pulseMats = useMemo(
    () => [effectMaterial(EFFECT_WHITE), effectMaterial(EFFECT_GRAY)],
    [],
  );
  const sweepMat = useMemo(() => effectMaterial(EFFECT_WHITE), []);
  const sweepGlowMat = useMemo(() => effectMaterial(EFFECT_DIM), []);
  const completionMat = useMemo(() => effectMaterial(EFFECT_WHITE), []);
  const lockMat = useMemo(() => effectMaterial(EFFECT_WHITE), []);

  const orbitGeos = useMemo(
    () => ORBIT_RADII.map((r, i) =>
      new THREE.RingGeometry(r - ORBIT_WIDTH / 2, r + ORBIT_WIDTH / 2, 64, 1, 0, ORBIT_ARCS[i])),
    [],
  );
  const segmentGeo = useMemo(
    () => new THREE.RingGeometry(SEG_R - SEG_WIDTH / 2, SEG_R + SEG_WIDTH / 2, 16, 1, -SEG_ARC / 2, SEG_ARC),
    [],
  );
  const pulseGeo = useMemo(() => new THREE.RingGeometry(0.972, 1, 96), []);
  const sweepGeo = useMemo(() => new THREE.PlaneGeometry(SWEEP_W, SWEEP_LEN), []);
  const sweepGlowGeo = useMemo(() => new THREE.PlaneGeometry(SWEEP_GLOW_W, SWEEP_LEN), []);
  const lockRingGeo = useMemo(() => new THREE.RingGeometry(LOCK_R - 0.035, LOCK_R + 0.035, 64), []);
  const lockTickGeo = useMemo(() => new THREE.PlaneGeometry(0.04, LOCK_TICK_LEN), []);

  useFrame((_, dt) => {
    const step = Math.min(Math.max(dt, 0), 0.1);
    const task = c.task;
    const outcome = c.taskOutcome;

    if (c.taskOutcomeKey !== outcomeKey.current) {
      outcomeKey.current = c.taskOutcomeKey;
      outcomeT.current = 0;
      outcomeKind.current = outcome?.kind ?? null;
      outcomeStatus.current = outcome?.status ?? null;
      outcomeResultCount.current = outcome?.resultCount ?? 0;
      outcomeDuration.current = outcome ? outcomeDurationFor(outcome.kind, outcome.status) : 0;
    }
    if (outcome) {
      outcomeT.current = Math.min(
        outcomeT.current + step,
        Math.max(0.001, outcomeDuration.current),
      );
    }
    const outcomeActive = outcome !== null && outcomeT.current < outcomeDuration.current;

    const kind = task?.kind ?? (outcomeActive ? outcomeKind.current : null);
    const targetIntensity = task
      ? c.phase === 'paused'
        ? 0
        : 1
      : outcomeActive && outcomeStatus.current
        ? outcomeIntensity(outcomeStatus.current)
        : 0;
    intensity.current = reduced
      ? targetIntensity
      : stepWeight(intensity.current, targetIntensity, dt, 6);

    const visible = intensity.current > 0.005 && kind !== null;
    if (taskGroupRef.current) taskGroupRef.current.visible = visible;

    if (visible && kind) {
      if (startedKey.current !== c.taskStartedKey) {
        startedKey.current = c.taskStartedKey;
        elapsed.current = 0;
        orbitRot.current[0] = ORBIT_STARTS[0];
        orbitRot.current[1] = ORBIT_STARTS[1];
        orbitRot.current[2] = ORBIT_STARTS[2];
        segmentRot.current = 0;
        sweepRot.current = SWEEP_START;
      }
      if (!reduced) elapsed.current += step;

      const t = reduced ? 0.35 : elapsed.current;
      const cfg = TASK_VISUALS[kind];
      const p = params.current;

      p.orbitSpeeds[0] = stepWeight(p.orbitSpeeds[0], cfg.orbitSpeeds[0], dt, 5);
      p.orbitSpeeds[1] = stepWeight(p.orbitSpeeds[1], cfg.orbitSpeeds[1], dt, 5);
      p.orbitSpeeds[2] = stepWeight(p.orbitSpeeds[2], cfg.orbitSpeeds[2], dt, 5);
      p.orbitOpacity[0] = stepWeight(p.orbitOpacity[0], cfg.orbitOpacity[0], dt, 5);
      p.orbitOpacity[1] = stepWeight(p.orbitOpacity[1], cfg.orbitOpacity[1], dt, 5);
      p.orbitOpacity[2] = stepWeight(p.orbitOpacity[2], cfg.orbitOpacity[2], dt, 5);
      p.segmentSpeed = stepWeight(p.segmentSpeed, cfg.segmentSpeed, dt, 5);
      p.segmentDirection = stepWeight(p.segmentDirection, cfg.segmentDirection, dt, 5);
      p.segmentGain = stepWeight(p.segmentGain, cfg.segmentGain, dt, 5);
      p.segmentRotate = stepWeight(p.segmentRotate, cfg.segmentRotate, dt, 5);
      p.pulseDirections[0] = stepWeight(p.pulseDirections[0], cfg.pulseDirections[0], dt, 5);
      p.pulseDirections[1] = stepWeight(p.pulseDirections[1], cfg.pulseDirections[1], dt, 5);
      p.pulsePeriod = stepWeight(p.pulsePeriod, cfg.pulsePeriod, dt, 5);
      p.pulseGain = stepWeight(p.pulseGain, cfg.pulseGain, dt, 5);
      p.sweepSpeed = stepWeight(p.sweepSpeed, cfg.sweepSpeed, dt, 5);
      p.sweepOpacity = stepWeight(p.sweepOpacity, cfg.sweepOpacity, dt, 5);

      for (let i = 0; i < ORBIT_RADII.length; i++) {
        const group = orbitRefs.current[i];
        const opacity = Math.min(1, intensity.current * p.orbitOpacity[i] * 1.18);
        orbitMats[i].opacity = opacity;
        if (group) {
          group.visible = opacity > 0.01;
          if (!reduced) orbitRot.current[i] += p.orbitSpeeds[i] * step;
          group.rotation.z = reduced ? ORBIT_STARTS[i] : orbitRot.current[i];
        }
      }

      if (segmentGroupRef.current) {
        segmentGroupRef.current.visible = intensity.current > 0.01;
        if (!reduced) segmentRot.current += p.segmentRotate * step;
        segmentGroupRef.current.rotation.z = reduced ? 0 : segmentRot.current;
      }
      const head = ((t * p.segmentSpeed * SEG_COUNT * p.segmentDirection) % SEG_COUNT + SEG_COUNT) % SEG_COUNT;
      for (let i = 0; i < SEG_COUNT; i++) {
        let glow: number;
        if (reduced) {
          glow = i < 3 ? 0.45 : 0.15;
        } else {
          const d = Math.abs(((i - head + SEG_COUNT * 1.5) % SEG_COUNT) - SEG_COUNT / 2);
          glow = Math.max(0, 1 - d / 1.1);
          glow *= glow;
        }
        const opacity = Math.min(1, intensity.current * p.segmentGain * (0.125 + 0.875 * glow));
        segmentMats[i].opacity = opacity;
      }

      const period = Math.max(0.2, p.pulsePeriod);
      for (let j = 0; j < 2; j++) {
        const phase = ((t / period + j * 0.5) % 1 + 1) % 1;
        const q = reduced
          ? 0.35 + j * 0.3
          : 0.5 + 0.5 * p.pulseDirections[j] * (2 * phase - 1);
        const scale = PULSE_BASE + PULSE_RANGE * q;
        const alpha = reduced ? 0.22 - j * 0.06 : Math.pow(1 - phase, 2);
        const mesh = pulseRefs.current[j];
        if (mesh) {
          mesh.visible = intensity.current * p.pulseGain * alpha > 0.01;
          mesh.scale.setScalar(scale);
        }
        pulseMats[j].opacity = Math.min(1, intensity.current * p.pulseGain * alpha * 1.15);
      }

      if (sweepGroupRef.current) {
        const opacity = Math.min(1, intensity.current * p.sweepOpacity);
        sweepGroupRef.current.visible = opacity > 0.01;
        if (!reduced) sweepRot.current += p.sweepSpeed * step;
        sweepGroupRef.current.rotation.z = reduced ? SWEEP_START : sweepRot.current;
        sweepMat.opacity = opacity;
        sweepGlowMat.opacity = Math.min(1, opacity * 0.35);
      }
    } else {
      for (let i = 0; i < ORBIT_RADII.length; i++) {
        const group = orbitRefs.current[i];
        if (group) group.visible = false;
        orbitMats[i].opacity = 0;
      }
      for (let i = 0; i < SEG_COUNT; i++) segmentMats[i].opacity = 0;
      if (segmentGroupRef.current) segmentGroupRef.current.visible = false;
      for (let j = 0; j < 2; j++) {
        const mesh = pulseRefs.current[j];
        if (mesh) mesh.visible = false;
        pulseMats[j].opacity = 0;
      }
      if (sweepGroupRef.current) sweepGroupRef.current.visible = false;
      sweepMat.opacity = 0;
      sweepGlowMat.opacity = 0;
    }

    const completion = completionRef.current;
    if (completion) {
      const active = outcomeActive && outcomeKind.current !== null;
      completion.visible = active;
      if (active && outcomeStatus.current) {
        const duration = Math.max(0.001, outcomeDuration.current);
        const progress = Math.min(1, outcomeT.current / duration);
        const status = outcomeStatus.current;
        let scale: number;
        let alpha: number;
        if (status === 'succeeded') {
          scale = 3.1 + 3.3 * progress;
          alpha = (1 - progress) * 0.85;
        } else if (status === 'failed') {
          scale = 6.2 - 3.0 * progress;
          alpha = (1 - progress) * 0.68;
        } else {
          scale = 5.4 - 1.9 * progress;
          alpha = (1 - progress) * 0.52;
        }
        if (outcomeKind.current === 'application-launch' && status === 'succeeded') {
          scale = 3.0 + 2.4 * progress;
          alpha = (1 - progress) * 0.9;
        }
        completion.scale.setScalar(reduced ? 4.2 : scale);
        completionMat.opacity = reduced ? 0.4 * (1 - progress) : alpha;
      } else {
        completionMat.opacity = 0;
      }
    }

    const lock = lockGroupRef.current;
    if (lock) {
      const lockActive = outcomeActive
        && outcomeKind.current === 'file-search'
        && outcomeStatus.current === 'succeeded'
        && outcomeResultCount.current > 0
        && outcomeT.current < LOCK_DURATION;
      lock.visible = lockActive;
      if (lockActive) {
        const progress = Math.min(1, outcomeT.current / LOCK_DURATION);
        lock.scale.setScalar(reduced ? 1 : 1 + 0.45 * (1 - progress) * (1 - progress));
        lockMat.opacity = (1 - progress) * 1.0;
      } else {
        lockMat.opacity = 0;
      }
    }
  });

  return (
    <>
      <group ref={taskGroupRef} position={[0, 0, TASK_Z]} visible={false}>
        {ORBIT_RADII.map((_, i) => (
          <group
            key={`orbit-${i}`}
            ref={(el) => {
              orbitRefs.current[i] = el;
            }}
          >
            <mesh
              geometry={orbitGeos[i]}
              material={orbitMats[i]}
              renderOrder={TASK_RENDER_ORDER}
            />
          </group>
        ))}

        <group ref={segmentGroupRef}>
          {Array.from({ length: SEG_COUNT }, (_, i) => (
            <group key={`segment-${i}`} rotation={[0, 0, (i / SEG_COUNT) * Math.PI * 2]}>
              <mesh
                geometry={segmentGeo}
                material={segmentMats[i]}
                renderOrder={TASK_RENDER_ORDER}
              />
            </group>
          ))}
        </group>

        {[0, 1].map((i) => (
          <mesh
            key={`pulse-${i}`}
            ref={(el) => {
              pulseRefs.current[i] = el;
            }}
            geometry={pulseGeo}
            material={pulseMats[i]}
            renderOrder={TASK_RENDER_ORDER}
          />
        ))}

        <group ref={sweepGroupRef}>
          <mesh
            geometry={sweepGlowGeo}
            material={sweepGlowMat}
            position={[0, SWEEP_Y, 0]}
            renderOrder={TASK_RENDER_ORDER - 1}
          />
          <mesh
            geometry={sweepGeo}
            material={sweepMat}
            position={[0, SWEEP_Y, 0]}
            renderOrder={TASK_RENDER_ORDER}
          />
        </group>
      </group>

      <mesh
        ref={completionRef}
        geometry={pulseGeo}
        material={completionMat}
        position={[0, 0, TASK_Z]}
        renderOrder={TASK_RENDER_ORDER}
        visible={false}
      />

      <group ref={lockGroupRef} position={[0, 0, TASK_Z + 0.01]} visible={false}>
        <mesh geometry={lockRingGeo} material={lockMat} renderOrder={TASK_RENDER_ORDER} />
        {[0, 1, 2, 3].map((i) => (
          <group key={`lock-${i}`} rotation={[0, 0, (i * Math.PI) / 2]}>
            <mesh
              geometry={lockTickGeo}
              material={lockMat}
              position={[0, LOCK_R, 0]}
              renderOrder={TASK_RENDER_ORDER}
            />
          </group>
        ))}
      </group>
    </>
  );
}

export default TaskEffects;
