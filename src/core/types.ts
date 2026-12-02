export type AIState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'screenAnalysis'
  | 'fileSearch'
  | 'webResearch'
  | 'speaking'
  | 'automation'
  | 'gaming'
  | 'success'
  | 'error';

export interface AIStateConfig {
  name: AIState;
  duration: number;
  intensity: number;
  colorShift: [number, number, number];
  ringSpeedMultiplier: number;
  particleEmissionRate: number;
  pulseFrequency: number;
  breathingAmplitude: number;
  enableAudioReactivity: boolean;
  enableScanPlane: boolean;
  enableDataTrails: boolean;
  /** Tint mixed into ring emissive colors so state identity reads on the mechanism itself. */
  ringTint?: [number, number, number];
  /** 0 = neutral white mechanism, 1 = fully tinted. */
  ringTintStrength?: number;
  /** Show volumetric light shafts during this state. */
  shafts?: boolean;
  /** Show inward energy pulses (listening-style convergence). */
  inwardPulses?: boolean;
  /** Show orbital source node markers (web research). */
  nodeMarkers?: boolean;
}

export const AI_STATE_CONFIGS: Record<AIState, AIStateConfig> = {
  idle: {
    name: 'idle',
    duration: 0,
    intensity: 0.3,
    colorShift: [1.0, 1.0, 1.0],
    ringSpeedMultiplier: 1.0,
    particleEmissionRate: 0.5,
    pulseFrequency: 0.15,
    breathingAmplitude: 0.02,
    enableAudioReactivity: false,
    enableScanPlane: false,
    enableDataTrails: false,
    ringTintStrength: 0,
    shafts: false,
  },
  listening: {
    name: 'listening',
    duration: 0,
    intensity: 0.6,
    colorShift: [0.2, 1.0, 0.8],
    ringSpeedMultiplier: 1.2,
    particleEmissionRate: 1.5,
    pulseFrequency: 2.0,
    breathingAmplitude: 0.05,
    enableAudioReactivity: true,
    enableScanPlane: false,
    enableDataTrails: false,
    ringTint: [0.4, 0.85, 1.0],
    ringTintStrength: 0.3,
    shafts: true,
    inwardPulses: true,
  },
  processing: {
    name: 'processing',
    duration: 0,
    // No processing animation: the core looks the same as idle while thinking.
    intensity: 0.3,
    colorShift: [1.0, 1.0, 1.0],
    ringSpeedMultiplier: 1.0,
    particleEmissionRate: 0.5,
    pulseFrequency: 0.15,
    breathingAmplitude: 0.02,
    enableAudioReactivity: false,
    enableScanPlane: false,
    enableDataTrails: false,
    ringTintStrength: 0,
    shafts: false,
  },
  screenAnalysis: {
    name: 'screenAnalysis',
    duration: 0,
    intensity: 0.7,
    colorShift: [0.0, 0.9, 1.0],
    ringSpeedMultiplier: 1.5,
    particleEmissionRate: 1.0,
    pulseFrequency: 1.0,
    breathingAmplitude: 0.03,
    enableAudioReactivity: false,
    enableScanPlane: true,
    enableDataTrails: false,
    ringTint: [0.3, 0.8, 1.0],
    ringTintStrength: 0.2,
    shafts: true,
  },
  fileSearch: {
    name: 'fileSearch',
    duration: 0,
    intensity: 0.65,
    colorShift: [1.0, 0.6, 0.0],
    ringSpeedMultiplier: 1.3,
    particleEmissionRate: 2.0,
    pulseFrequency: 0.8,
    breathingAmplitude: 0.04,
    enableAudioReactivity: false,
    enableScanPlane: false,
    enableDataTrails: true,
    ringTint: [1.0, 0.7, 0.3],
    ringTintStrength: 0.25,
    shafts: false,
  },
  webResearch: {
    name: 'webResearch',
    duration: 0,
    intensity: 0.7,
    colorShift: [0.4, 0.2, 1.0],
    ringSpeedMultiplier: 1.4,
    particleEmissionRate: 2.5,
    pulseFrequency: 1.5,
    breathingAmplitude: 0.05,
    enableAudioReactivity: false,
    enableScanPlane: false,
    enableDataTrails: true,
    ringTint: [0.55, 0.45, 1.0],
    ringTintStrength: 0.3,
    shafts: true,
    nodeMarkers: true,
  },
  speaking: {
    name: 'speaking',
    duration: 0,
    intensity: 0.8,
    colorShift: [1.0, 0.3, 0.5],
    ringSpeedMultiplier: 1.8,
    particleEmissionRate: 2.0,
    pulseFrequency: 3.0,
    breathingAmplitude: 0.06,
    enableAudioReactivity: true,
    enableScanPlane: false,
    enableDataTrails: false,
    ringTint: [1.0, 0.6, 0.7],
    ringTintStrength: 0.2,
    shafts: false,
  },
  automation: {
    name: 'automation',
    duration: 0,
    intensity: 0.75,
    colorShift: [0.0, 1.0, 0.4],
    ringSpeedMultiplier: 2.0,
    particleEmissionRate: 1.5,
    pulseFrequency: 1.2,
    breathingAmplitude: 0.04,
    enableAudioReactivity: false,
    enableScanPlane: false,
    enableDataTrails: true,
    ringTint: [0.4, 1.0, 0.7],
    ringTintStrength: 0.25,
    shafts: true,
  },
  gaming: {
    name: 'gaming',
    duration: 0,
    intensity: 0.85,
    colorShift: [0.6, 0.0, 1.0],
    ringSpeedMultiplier: 2.5,
    particleEmissionRate: 3.0,
    pulseFrequency: 5.0,
    breathingAmplitude: 0.1,
    enableAudioReactivity: true,
    enableScanPlane: false,
    enableDataTrails: true,
    ringTint: [0.7, 0.45, 1.0],
    ringTintStrength: 0.55,
    shafts: false,
  },
  success: {
    name: 'success',
    duration: 1500,
    intensity: 1.0,
    colorShift: [0.0, 1.0, 0.3],
    ringSpeedMultiplier: 2.0,
    particleEmissionRate: 4.0,
    pulseFrequency: 8.0,
    breathingAmplitude: 0.15,
    enableAudioReactivity: false,
    enableScanPlane: false,
    enableDataTrails: true,
    ringTint: [0.7, 1.0, 0.85],
    ringTintStrength: 0.4,
    shafts: true,
  },
  error: {
    name: 'error',
    duration: 1200,
    intensity: 1.0,
    colorShift: [1.0, 0.1, 0.1],
    ringSpeedMultiplier: 1.5,
    particleEmissionRate: 3.0,
    pulseFrequency: 6.0,
    breathingAmplitude: 0.12,
    enableAudioReactivity: false,
    enableScanPlane: false,
    enableDataTrails: false,
    ringTint: [1.0, 0.4, 0.45],
    ringTintStrength: 0.5,
    shafts: false,
  },
};

export interface AnimationState {
  current: AIState;
  previous: AIState;
  progress: number;
  isTransitioning: boolean;
  transitionStart: number;
  transitionDuration: number;
}

export interface AudioAnalysisData {
  amplitude: number;
  frequencies: Float32Array;
  bass: number;
  mid: number;
  treble: number;
  beatDetected: boolean;
}

export interface PerformanceSettings {
  reducedMotion: boolean;
  lowPerformance: boolean;
  maxParticles: number;
  renderScale: number;
  enablePostProcessing: boolean;
  enableVolumetricLighting: boolean;
  enableReflections: boolean;
}

export const DEFAULT_PERFORMANCE_SETTINGS: PerformanceSettings = {
  reducedMotion: false,
  lowPerformance: false,
  maxParticles: 500,
  renderScale: 1.0,
  enablePostProcessing: true,
  enableVolumetricLighting: true,
  enableReflections: true,
};

export interface RingConfig {
  radius: number;
  thickness: number;
  segments: number;
  rotationAxis: [number, number, number];
  baseSpeed: number;
  color: [number, number, number];
  opacity: number;
  metallic: number;
  roughness: number;
  transmission: number;
  ior: number;
}

export const RING_CONFIGS: RingConfig[] = [
  {
    radius: 1.8,
    thickness: 0.04,
    segments: 128,
    rotationAxis: [0, 1, 0],
    baseSpeed: 0.15,
    color: [0.2, 0.9, 1.0],
    opacity: 0.35,
    metallic: 0.8,
    roughness: 0.1,
    transmission: 0.6,
    ior: 1.5,
  },
  {
    radius: 2.4,
    thickness: 0.03,
    segments: 96,
    rotationAxis: [1, 0.3, 0],
    baseSpeed: -0.12,
    color: [0.7, 0.5, 1.0],
    opacity: 0.3,
    metallic: 0.7,
    roughness: 0.15,
    transmission: 0.5,
    ior: 1.45,
  },
  {
    radius: 3.0,
    thickness: 0.025,
    segments: 80,
    rotationAxis: [0.2, 0, 1],
    baseSpeed: 0.09,
    color: [1.0, 0.6, 0.2],
    opacity: 0.25,
    metallic: 0.6,
    roughness: 0.2,
    transmission: 0.4,
    ior: 1.4,
  },
  {
    radius: 3.6,
    thickness: 0.02,
    segments: 64,
    rotationAxis: [-0.3, 0.5, 0.2],
    baseSpeed: -0.07,
    color: [0.0, 1.0, 0.4],
    opacity: 0.2,
    metallic: 0.5,
    roughness: 0.25,
    transmission: 0.35,
    ior: 1.35,
  },
  {
    radius: 4.2,
    thickness: 0.015,
    segments: 48,
    rotationAxis: [0.5, -0.2, 0.4],
    baseSpeed: 0.05,
    color: [1.0, 0.8, 0.1],
    opacity: 0.15,
    metallic: 0.4,
    roughness: 0.3,
    transmission: 0.3,
    ior: 1.3,
  },
];

export interface ShardConfig {
  count: number;
  sizeRange: [number, number];
  distanceRange: [number, number];
  rotationSpeedRange: [number, number];
  colorVariation: number;
}

export const SHARD_CONFIG: ShardConfig = {
  count: 24,
  sizeRange: [0.08, 0.25],
  distanceRange: [2.8, 5.5],
  rotationSpeedRange: [0.02, 0.08],
  colorVariation: 0.3,
};

export interface ParticleConfig {
  maxCount: number;
  sizeRange: [number, number];
  lifetimeRange: [number, number];
  speedRange: [number, number];
  colorStops: Array<{ position: number; color: [number, number, number] }>;
}

export const PARTICLE_CONFIG: ParticleConfig = {
  maxCount: 500,
  sizeRange: [0.015, 0.04],
  lifetimeRange: [1.0, 4.0],
  speedRange: [0.5, 2.5],
  colorStops: [
    { position: 0.0, color: [1.0, 1.0, 1.0] },
    { position: 0.3, color: [0.2, 0.9, 1.0] },
    { position: 0.6, color: [0.7, 0.5, 1.0] },
    { position: 1.0, color: [0.0, 1.0, 0.4] },
  ],
};

export interface OrbitalLineConfig {
  count: number;
  radiusRange: [number, number];
  segments: number;
  dashPattern: [number, number];
  animationSpeed: number;
}

export const ORBITAL_LINE_CONFIG: OrbitalLineConfig = {
  count: 12,
  radiusRange: [2.0, 5.0],
  segments: 64,
  dashPattern: [0.15, 0.25],
  animationSpeed: 0.3,
};

export interface RadialMarkConfig {
  count: number;
  radius: number;
  lengthRange: [number, number];
  width: number;
}

export const RADIAL_MARK_CONFIG: RadialMarkConfig = {
  count: 36,
  radius: 4.5,
  lengthRange: [0.15, 0.4],
  width: 0.008,
};

export interface LightShaftConfig {
  count: number;
  angleRange: [number, number];
  length: number;
  width: number;
  opacity: number;
}

export const LIGHT_SHAFT_CONFIG: LightShaftConfig = {
  count: 6,
  angleRange: [-Math.PI / 6, Math.PI / 6],
  length: 8.0,
  width: 0.3,
  opacity: 0.08,
};