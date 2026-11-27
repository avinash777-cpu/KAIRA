import type { TaskKind } from './tasks';

export interface TaskVisualConfig {
  orbitSpeeds: readonly [number, number, number];
  orbitOpacity: readonly [number, number, number];
  segmentSpeed: number;
  segmentDirection: number;
  segmentGain: number;
  segmentRotate: number;
  pulseDirections: readonly [number, number];
  pulsePeriod: number;
  pulseGain: number;
  sweepSpeed: number;
  sweepOpacity: number;
}

export const TASK_VISUALS: Record<TaskKind, TaskVisualConfig> = {
  'file-search': {
    orbitSpeeds: [0.62, -0.34, 0.18],
    orbitOpacity: [0.46, 0.3, 0.22],
    segmentSpeed: 0.42,
    segmentDirection: 1,
    segmentGain: 0.82,
    segmentRotate: 0.06,
    pulseDirections: [1, 1],
    pulsePeriod: 2.2,
    pulseGain: 0.34,
    sweepSpeed: 0.9,
    sweepOpacity: 0.36,
  },
  'web-research': {
    orbitSpeeds: [0.78, 0.54, -0.26],
    orbitOpacity: [0.48, 0.4, 0.24],
    segmentSpeed: 0.3,
    segmentDirection: 1,
    segmentGain: 0.7,
    segmentRotate: 0.12,
    pulseDirections: [1, 1],
    pulsePeriod: 3.0,
    pulseGain: 0.28,
    sweepSpeed: 1.25,
    sweepOpacity: 0.42,
  },
  'study-analysis': {
    orbitSpeeds: [0.28, 0.34, -0.18],
    orbitOpacity: [0.26, 0.4, 0.24],
    segmentSpeed: 0.34,
    segmentDirection: 1,
    segmentGain: 0.7,
    segmentRotate: 0.04,
    pulseDirections: [1, 1],
    pulsePeriod: 2.6,
    pulseGain: 0.3,
    sweepSpeed: 0.58,
    sweepOpacity: 0.3,
  },
  'system-operation': {
    orbitSpeeds: [0.24, 0.18, 0.42],
    orbitOpacity: [0.24, 0.24, 0.44],
    segmentSpeed: 0.6,
    segmentDirection: 1,
    segmentGain: 0.86,
    segmentRotate: 0.02,
    pulseDirections: [1, 1],
    pulsePeriod: 1.7,
    pulseGain: 0.42,
    sweepSpeed: 0.34,
    sweepOpacity: 0.26,
  },
  'application-launch': {
    orbitSpeeds: [1.15, 0.9, 0.55],
    orbitOpacity: [0.58, 0.42, 0.34],
    segmentSpeed: 0.9,
    segmentDirection: 1,
    segmentGain: 1,
    segmentRotate: 0.18,
    pulseDirections: [1, 1],
    pulsePeriod: 1.9,
    pulseGain: 0.48,
    sweepSpeed: 1.9,
    sweepOpacity: 0.5,
  },
  'application-close': {
    orbitSpeeds: [-0.9, -0.6, -0.4],
    orbitOpacity: [0.52, 0.36, 0.3],
    segmentSpeed: 0.95,
    segmentDirection: -1,
    segmentGain: 1,
    segmentRotate: -0.16,
    pulseDirections: [-1, -1],
    pulsePeriod: 1.6,
    pulseGain: 0.44,
    sweepSpeed: -1.7,
    sweepOpacity: 0.48,
  },
  'gaming-session': {
    orbitSpeeds: [0.55, -0.85, 0.5],
    orbitOpacity: [0.5, 0.42, 0.3],
    segmentSpeed: 0.85,
    segmentDirection: 1,
    segmentGain: 0.94,
    segmentRotate: 0.12,
    pulseDirections: [1, 1],
    pulsePeriod: 1.35,
    pulseGain: 0.5,
    sweepSpeed: 1.45,
    sweepOpacity: 0.38,
  },
};
