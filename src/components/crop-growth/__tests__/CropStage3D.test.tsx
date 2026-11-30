import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { CropStage3D, PLANT_FORM_KEYS } from '../CropStage3D';
import type { FieldSky, StageStep } from '@/hooks/useFieldSky';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: unknown, opts?: Record<string, unknown>) => {
      const text = typeof fallback === 'string' ? fallback : key;
      const vars = (typeof fallback === 'object' && fallback ? fallback : opts ?? {}) as Record<string, unknown>;
      return text.replace(/\{\{(\w+)\}\}/g, (_, k) => String(vars[k] ?? ''));
    },
  }),
  initReactI18next: { type: '3rdParty', init: () => {} },
}));

const step = (i: number, over: Partial<StageStep> = {}): StageStep => ({
  id: `s${i}`, code: `STAGE_${i}`, name: `stage_${i}`, dasMin: i * 30, dasMax: i * 30 + 29, heightCm: null, leaves: null,
  ndviMin: null, ndviMax: null, nodeType: 'biological', moistureCritical: false, heatCritical: false, dasReference: 'sowing', ...over,
});
const skyWith = (ladder: StageStep[], index: number | null): FieldSky =>
  ({ stage: { ladder, index, das: 70, next: index != null ? ladder[index + 1] ?? null : null, stageName: index != null ? ladder[index].name : null } } as unknown as FieldSky);

describe('CropStage3D', () => {
  let calls = 0;
  let badNumbers = 0;
  beforeEach(() => {
    calls = 0;
    badNumbers = 0;
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (target, prop) => (prop in target ? target[prop as string] : (...args: unknown[]) => {
        calls += 1;
        if (args.some((a) => typeof a === 'number' && !Number.isFinite(a))) badNumbers += 1;
      }),
      set: (target, prop, value) => { target[prop as string] = value; return true; },
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.stubGlobal('IntersectionObserver', class {
      constructor(private cb: (entries: Array<{ isIntersecting: boolean; target: Element }>) => void) {}
      observe(target: Element) { this.cb([{ isIntersecting: true, target }]); }
      unobserve() {} disconnect() {}
    });
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('shows nothing when the engine has not resolved a stage', () => {
    const { container } = render(<CropStage3D sky={skyWith([step(0), step(1)], null)} />);
    expect(container.firstChild).toBeNull();
  });

  it('draws the plant when the stage arrives after the first render (the page loads the stage later)', async () => {
    const lane = [step(0), step(1), step(2)];
    const { rerender } = render(<CropStage3D sky={skyWith(lane, null)} />);
    rerender(<CropStage3D sky={skyWith(lane, 1)} />);
    await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
    expect(calls).toBeGreaterThan(50);
  });

  it.each(PLANT_FORM_KEYS.flatMap((form) => [[form, 'with'], [form, 'without']] as const))('draws the %s form %s heights, with every coordinate a real number', async (form, heights) => {
    const lane = heights === 'with'
      ? [step(0, { heightCm: 15, leaves: 2 }), step(1, { heightCm: 120, leaves: 9 }), step(2, { heightCm: 300 })]
      : [step(0), step(1), step(2)];
    const { rerender } = render(<CropStage3D sky={skyWith(lane, 0)} plantForm={form} />);
    await act(async () => { await new Promise((r) => setTimeout(r, 150)); });
    rerender(<CropStage3D sky={skyWith(lane, 2)} plantForm={form} />);
    await act(async () => { await new Promise((r) => setTimeout(r, 250)); });
    expect(calls).toBeGreaterThan(50);
    expect(badNumbers).toBe(0);
  });

  it('draws the plant and says the height is missing when the lane has no heights', async () => {
    render(<CropStage3D sky={skyWith([step(0), step(1), step(2)], 2)} plantForm="tall_cane" cropName="Crop" />);
    await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
    expect(calls).toBeGreaterThan(50);
    expect(screen.getByText(/not in the stage table yet/)).toBeTruthy();
    expect(screen.queryByText(/cm tall/)).toBeNull();
  });

  it('shows the table height and no missing-height note when the lane has heights', async () => {
    const lane = [step(0, { heightCm: 20, leaves: 3 }), step(1, { heightCm: 90, leaves: 8, moistureCritical: true }), step(2, { heightCm: 120 })];
    render(<CropStage3D sky={skyWith(lane, 1)} plantForm="not_a_known_form" />);
    await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
    expect(calls).toBeGreaterThan(50);
    expect(screen.getByText('about 90 cm tall')).toBeTruthy();
    expect(screen.getByText('Water matters most at this stage')).toBeTruthy();
    expect(screen.queryByText(/not in the stage table yet/)).toBeNull();
  });
});
