interface Window {
  /** Present only inside the KAIRA desktop app. */
  kairaDesktop?: {
    captureScreen(): Promise<{ image: string; width: number; height: number; bounds?: { x: number; y: number; width: number; height: number } } | null>;
    show(): void;
    quit(): void;
  };
}
