import { describe, it, expect, vi } from 'vitest';
import { CoreEventBus } from '../eventBus';

describe('CoreEventBus', () => {
  it('delivers events to subscribed listeners', () => {
    const bus = new CoreEventBus();
    const listener = vi.fn();
    bus.subscribe(listener);

    bus.emit({ type: 'LISTEN_START' });

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ type: 'LISTEN_START' });
  });

  it('stops delivery after unsubscribe', () => {
    const bus = new CoreEventBus();
    const listener = vi.fn();
    const off = bus.subscribe(listener);

    off();
    bus.emit({ type: 'PROCESS_START' });

    expect(listener).not.toHaveBeenCalled();
    expect(bus.size).toBe(0);
  });

  it('delivers to every listener and clears them on demand', () => {
    const bus = new CoreEventBus();
    const first = vi.fn();
    const second = vi.fn();
    bus.subscribe(first);
    bus.subscribe(second);

    bus.emit({ type: 'SUCCESS', resultKey: 3 });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);

    bus.clear();
    bus.emit({ type: 'ERROR', message: 'nope' });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
    expect(bus.size).toBe(0);
  });

  it('does not skip listeners that unsubscribe during an emit', () => {
    const bus = new CoreEventBus();
    const second = vi.fn();
    const offFirst = bus.subscribe(() => offFirst());
    bus.subscribe(second);

    bus.emit({ type: 'PAUSE' });

    expect(second).toHaveBeenCalledTimes(1);
  });

  it('does not deliver the current event to listeners added during it', () => {
    const bus = new CoreEventBus();
    const late = vi.fn();
    bus.subscribe(() => {
      bus.subscribe(late);
    });

    bus.emit({ type: 'RESUME' });

    expect(late).not.toHaveBeenCalled();
    expect(bus.size).toBe(2);
  });
});
