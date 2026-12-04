export const BOOT_SECONDS: number;
export const SHUTDOWN_SECONDS: number;
export function createBootRenderer(
  canvas: HTMLCanvasElement,
  glyphs: Record<string, string>,
): { frame(seconds: number, shuttingDown: boolean): void; dispose(): void };
