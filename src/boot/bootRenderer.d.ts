export const BOOT_SECONDS: number;
export const SHUTDOWN_SECONDS: number;
export function createBootRenderer(
  scene: HTMLCanvasElement,
  hud: HTMLCanvasElement,
  glyphs: Record<string, string>,
): {
  frame(seconds: number, shuttingDown: boolean): void;
  resize(cssWidth: number, cssHeight: number, pixelRatio: number, scale: number): void;
  dispose(): void;
};
