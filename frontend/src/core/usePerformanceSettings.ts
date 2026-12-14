import { useState, useEffect, useCallback, useRef } from 'react';
import type { PerformanceSettings } from './types';

const STORAGE_KEY = 'ai-core-perf';

const DEFAULT_SETTINGS: PerformanceSettings = {
  reducedMotion: false,
  lowPerformance: false,
  maxParticles: 300,
  renderScale: 1.0,
  enablePostProcessing: true,
  enableVolumetricLighting: true,
  enableReflections: true,
};

function softwareRenderer(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const dbg = (gl as WebGLRenderingContext).getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    return /swiftshader|llvmpipe|software|basic render/i.test(renderer);
  } catch {
    return false;
  }
}

function detectDefaults(): PerformanceSettings {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency ?? 8 : 8;
  const lowEnd = cores <= 4 || softwareRenderer();
  return {
    reducedMotion: prefersReducedMotion,
    lowPerformance: lowEnd,
    maxParticles: lowEnd ? 150 : 300,
    renderScale: lowEnd ? 0.75 : 1.0,
    enablePostProcessing: !lowEnd,
    enableVolumetricLighting: !lowEnd,
    enableReflections: !lowEnd,
  };
}

export function usePerformanceSettings(): [
  PerformanceSettings,
  (partial: Partial<PerformanceSettings>) => void,
  () => void,
] {
  const [settings, setSettings] = useState<PerformanceSettings>(() => {
    if (typeof window === 'undefined') return DEFAULT_SETTINGS;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) };
    } catch {}
    return detectDefaults();
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {}
    if (typeof document !== "undefined") {
      document.documentElement.dataset.fx = settings.reducedMotion ? "off" : "on";
    }
  }, [settings]);

  const updateSettings = useCallback((partial: Partial<PerformanceSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(detectDefaults());
  }, []);

  return [settings, updateSettings, resetSettings];
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return reduced;
}