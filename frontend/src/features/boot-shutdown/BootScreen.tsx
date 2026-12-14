import { useEffect, useRef } from 'react';
import { GLYPHS } from '../app-launch/launchFont';
import { BOOT_SECONDS, SHUTDOWN_SECONDS, createBootRenderer } from './bootRenderer';
import { setPowerPhase, usePowerPhase } from './power';
import './boot.css';

const DARK_MS = 700;
const LIGHTS_MS = 8600;
const LIGHTS_OUT_MS = 5800;
const BLACKOUT_MS = 800;

// Timed phases: what each one turns into, and after how long.
const NEXT = {
  dark: ['lights', DARK_MS],
  lights: ['on', LIGHTS_MS],
  lightsout: ['blackout', LIGHTS_OUT_MS],
  blackout: ['shutdown', BLACKOUT_MS],
} as const;

function Scene({ shuttingDown }: { shuttingDown: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const done = () => setPowerPhase(shuttingDown ? 'off' : 'dark');
    let renderer: ReturnType<typeof createBootRenderer> | null = null;
    let raf = 0;
    try {
      const host = ref.current;
      if (!host) return undefined;
      // Fresh canvases per run: a released WebGL context cannot be reused.
      const scene = document.createElement('canvas');
      const hud = document.createElement('canvas');
      scene.className = hud.className = 'boot__canvas';
      host.replaceChildren(scene, hud);
      renderer = createBootRenderer(scene, hud, GLYPHS);
    } catch (err) {
      console.warn('[boot] animation unavailable:', err);
      done();
      return undefined;
    }
    const length = shuttingDown ? SHUTDOWN_SECONDS : BOOT_SECONDS;
    let scale = 1;
    const fit = () => renderer?.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1, scale);
    fit();
    window.addEventListener('resize', fit);
    let start: number | null = null;
    let last = 0;
    let slow = 0;
    const tick = (now: number) => {
      start ??= now;
      const seconds = (now - start) / 1000;
      // If the GPU cannot hold 60 fps, lower only the 3D resolution, in steps.
      slow = last && now - last > 19 ? slow + 1 : Math.max(0, slow - 1);
      last = now;
      if (slow > 4 && scale > 0.4) { scale -= 0.12; slow = 0; fit(); }
      renderer?.frame(Math.min(seconds, length), shuttingDown);
      if (seconds < length) raf = requestAnimationFrame(tick);
      else done();
    };
    raf = requestAnimationFrame(tick);
    const skip = (e: KeyboardEvent) => { if (e.key === 'Escape') done(); };
    window.addEventListener('keydown', skip);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', skip);
      window.removeEventListener('resize', fit);
      renderer?.dispose();
    };
  }, [shuttingDown]);
  return <div ref={ref} className="boot__stage" aria-hidden="true" />;
}

/** `?fps=1` shows the live frame rate, to check performance on real hardware. */
function useFpsMeter(): void {
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('fps') !== '1') return undefined;
    const box = document.createElement('div');
    box.className = 'boot__fps';
    document.body.appendChild(box);
    let frames = 0;
    let since = performance.now();
    let raf = requestAnimationFrame(function count(now) {
      frames += 1;
      if (now - since >= 1000) {
        box.textContent = `${Math.round((frames * 1000) / (now - since))} FPS`;
        frames = 0;
        since = now;
      }
      raf = requestAnimationFrame(count);
    });
    return () => { cancelAnimationFrame(raf); box.remove(); };
  }, []);
}

/** Full-screen boot and shutdown sequence, then the room-lights reveal. */
export default function BootScreen() {
  const phase = usePowerPhase();
  useFpsMeter();
  useEffect(() => {
    if (!(phase in NEXT)) return undefined;
    const [next, ms] = NEXT[phase as keyof typeof NEXT];
    const timer = setTimeout(() => setPowerPhase(next), ms);
    return () => clearTimeout(timer);
  }, [phase]);

  if (phase !== 'boot' && phase !== 'shutdown' && phase !== 'off') return null;
  return (
    <div className="boot" data-testid="boot-screen">
      {phase === 'off' ? (
        <button type="button" className="boot__power" onClick={() => setPowerPhase(window.WebGL2RenderingContext ? 'boot' : 'on')}>
          POWER ON
        </button>
      ) : (
        <Scene shuttingDown={phase === 'shutdown'} />
      )}
    </div>
  );
}
