import type { CoreEvent } from './events';

export type CoreEventListener = (event: CoreEvent) => void;

export class CoreEventBus {
  private _listeners = new Set<CoreEventListener>();

  get size() {
    return this._listeners.size;
  }

  subscribe(listener: CoreEventListener): () => void {
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  }

  emit(event: CoreEvent): void {
    for (const listener of Array.from(this._listeners)) listener(event);
  }

  clear(): void {
    this._listeners.clear();
  }
}

export const coreEvents = new CoreEventBus();
