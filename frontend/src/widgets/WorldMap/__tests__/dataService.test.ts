import { describe, it, expect } from 'vitest';
import {
  generateDemoDataset, filterEvents, collectCategories, mulberry32, IXP_POINTS,
} from '../WorldMapDataService';
import type { MapEvent } from '../types';

describe('demo dataset (seeded)', () => {
  it('is deterministic for the same seed', () => {
    const a = generateDemoDataset(42);
    const b = generateDemoDataset(42);
    expect(a.nodes).toEqual(b.nodes);
    expect(a.arcs).toEqual(b.arcs);
    expect(a.events).toEqual(b.events);
  });

  it('differs for different seeds', () => {
    const a = generateDemoDataset(1);
    const b = generateDemoDataset(2);
    expect(a.nodes.map((n) => n.weight)).not.toEqual(b.nodes.map((n) => n.weight));
  });

  it('marks every demo datum as simulated', () => {
    const ds = generateDemoDataset();
    expect(ds.nodes.every((n) => n.simulated)).toBe(true);
    expect(ds.arcs.every((a) => a.simulated)).toBe(true);
    expect(ds.events.every((e) => e.simulated)).toBe(true);
    expect(ds.events.every((e) => e.status === 'SIMULATION')).toBe(true);
  });

  it('uses real IXP coordinates', () => {
    const ds = generateDemoDataset();
    expect(ds.nodes.length).toBe(IXP_POINTS.length);
    const ams = ds.nodes.find((n) => n.label.includes('Amsterdam'));
    expect(ams?.lat).toBeCloseTo(52.37, 1);
    expect(ams?.lon).toBeCloseTo(4.9, 1);
  });

  it('emits source status for the demo generator', () => {
    const ds = generateDemoDataset();
    expect(ds.sources[0].id).toBe('demo');
    expect(ds.sources[0].status).toBe('ok');
    expect(ds.sources[0].detail).toMatch(/simulation/i);
  });
});

describe('event filters', () => {
  const ev = (over: Partial<MapEvent>): MapEvent => ({
    id: 'e', lat: 0, lon: 0, title: 't', category: 'probe',
    severity: 'low', sourceName: 's', timestamp: '', status: 'open',
    simulated: true, ...over,
  });

  it('returns everything when no filters are active', () => {
    const list = [ev({}), ev({ category: 'auth' })];
    expect(filterEvents(list, new Set(), new Set())).toHaveLength(2);
  });

  it('filters by category', () => {
    const list = [ev({ id: '1', category: 'probe' }), ev({ id: '2', category: 'auth' })];
    const out = filterEvents(list, new Set(['auth']), new Set());
    expect(out.map((e) => e.id)).toEqual(['2']);
  });

  it('filters by severity and excludes null-severity events', () => {
    const list = [
      ev({ id: '1', severity: 'high' }),
      ev({ id: '2', severity: 'low' }),
      ev({ id: '3', severity: null }),
    ];
    const out = filterEvents(list, new Set(), new Set(['high']));
    expect(out.map((e) => e.id)).toEqual(['1']);
  });

  it('collects sorted unique categories', () => {
    const list = [ev({ category: 'zeta' }), ev({ category: 'alpha' }), ev({ category: 'zeta' })];
    expect(collectCategories(list)).toEqual(['alpha', 'zeta']);
  });
});

describe('mulberry32', () => {
  it('produces values in [0, 1)', () => {
    const rnd = mulberry32(7);
    for (let i = 0; i < 100; i++) {
      const v = rnd();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
