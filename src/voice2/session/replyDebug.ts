export interface ReplyDebugSnapshot {
  readonly model: string | null;
  readonly note: string | null;
  readonly fallback: boolean;
}

const INITIAL: ReplyDebugSnapshot = Object.freeze({
  model: null,
  note: null,
  fallback: false,
});

class ReplyDebugStore {
  private snapshot: ReplyDebugSnapshot = INITIAL;

  getSnapshot = (): ReplyDebugSnapshot => this.snapshot;

  set(patch: Partial<ReplyDebugSnapshot>): void {
    const next: ReplyDebugSnapshot = { ...this.snapshot, ...patch };
    if (
      next.model === this.snapshot.model
      && next.note === this.snapshot.note
      && next.fallback === this.snapshot.fallback
    ) {
      return;
    }
    this.snapshot = Object.freeze(next);
  }

  reset(): void {
    if (this.snapshot === INITIAL) return;
    this.snapshot = INITIAL;
  }
}

export const replyDebug = new ReplyDebugStore();
