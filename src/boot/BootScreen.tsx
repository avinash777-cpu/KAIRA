import { useEffect, useRef } from 'react';
import { GLYPHS } from '../apps/launchFont';
import { BOOT_SECONDS, SHUTDOWN_SECONDS, createBootRenderer } from './bootRenderer';
import { setPowerPhase, usePowerPhase } from './power';
import './boot.css';

const DARK_MS = 700;
const LIGHTS_MS = 4600;

function Scene({ shuttingDown }: { shuttingDown: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const done = () => setPowerPhase(shuttingDown ? 'off' : 'dark');
    let renderer: ReturnType<typeof createBootRenderer> | null = null;
    let raf = 0;
    try {
      if (!ref.current) return undefined;
      renderer = createBootRenderer(ref.current, GLYPHS);
    } catch (err) {
      console.warn('[boot] animation unavailable:', err);
      done();
      return undefined;
    }
    const length = shuttingDown ? SHUTDOWN_SECONDS : BOOT_SECONDS;
    let start: number | null = null;
    const tick = (now: number) => {
      start ??= now;
      const seconds = (now - start) / 1000;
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
      renderer?.dispose();
    };
  }, [shuttingDown]);
  return <canvas ref={ref} className="boot__canvas" aria-hidden="true" />;
}

/** Full-screen boot and shutdown sequence, then the room-lights reveal. */
export default function BootScreen() {
  const phase = usePowerPhase();
  useEffect(() => {
    if (phase !== 'dark' && phase !== 'lights') return undefined;
    const timer = setTimeout(
      () => setPowerPhase(phase === 'dark' ? 'lights' : 'on'),
      phase === 'dark' ? DARK_MS : LIGHTS_MS,
    );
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
