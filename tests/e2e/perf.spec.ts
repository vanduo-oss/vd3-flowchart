import { expect, test, type ConsoleMessage } from '@playwright/test';

// Performance gates (v2-performance change): seeded docs of 1k / 5k / 10k
// nodes against the BUILT dist in Chromium. Each metric is a 5-trial median
// measured with performance.now() in-page (pan uses rAF frame deltas over 20
// frames). Budgets follow the design doc's 10k bar; smaller sizes scale down.

/* eslint-disable @typescript-eslint/no-explicit-any */
interface PerfWindow {
  __ready?: boolean;
  __editor: any;
  __workerEditor: any;
  __seed: (n: number) => any;
  __computeLayout: (doc: any, mode: string, options?: any) => Map<string, { x: number; y: number }>;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const SIZES = [1000, 5000, 10000] as const;

// Budgets in ms (5-trial median, this-class hardware: Apple M4 + Chromium).
const BUDGETS: Record<
  (typeof SIZES)[number],
  { initial: number; edit: number; pan: number; undo: number }
> = {
  1000: { initial: 900, edit: 60, pan: 33, undo: 80 },
  5000: { initial: 1600, edit: 90, pan: 33, undo: 120 },
  10000: { initial: 2500, edit: 120, pan: 33, undo: 150 },
};

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

async function seed(page: import('@playwright/test').Page, n: number) {
  await page.evaluate((count) => {
    const w = window as unknown as PerfWindow;
    w.__editor.load(w.__seed(count));
    w.__editor.flushRender();
  }, n);
}

test.describe('performance budgets (5-trial median)', () => {
  test.setTimeout(240_000);
  const errors: string[] = [];

  test.beforeEach(async ({ page }) => {
    errors.length = 0;
    page.on('console', (msg: ConsoleMessage) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(String(err)));
    await page.goto('/tests/e2e/fixtures/perf.html');
    await page.waitForFunction(() => (window as unknown as PerfWindow).__ready === true);
  });

  for (const n of SIZES) {
    test.describe(`${n} nodes`, () => {
      test('initial render + layout', async ({ page }) => {
        const budget = BUDGETS[n].initial;
        const samples: number[] = [];
        for (let trial = 0; trial < 5; trial += 1) {
          const ms = await page.evaluate((count) => {
            const w = window as unknown as PerfWindow;
            const ed = w.__editor;
            const doc = w.__seed(count);
            const t0 = performance.now();
            ed.load(doc);
            ed.flushRender();
            ed.layout('grid');
            ed.flushRender();
            return performance.now() - t0;
          }, n);
          samples.push(ms);
        }
        const med = median(samples);
        process.stdout.write(
          `[perf] n=${n} initial=${med.toFixed(1)}ms budget=${budget}ms samples=[${samples
            .map((s) => s.toFixed(0))
            .join(',')}]\n`,
        );
        expect(
          med,
          `initial render+layout median ${med.toFixed(1)}ms exceeds budget ${budget}ms at ${n} nodes`,
        ).toBeLessThan(budget);
      });

      test('label edit commit latency', async ({ page }) => {
        await seed(page, n);
        const budget = BUDGETS[n].edit;
        const samples: number[] = [];
        for (let trial = 0; trial < 5; trial += 1) {
          // Let the previous trial's deferred JSON-textarea layout settle so the
          // trial measures the commit (mutation -> afterRender), not that debt.
          await page.evaluate(
            () =>
              new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(() => resolve(null))),
              ),
          );
          const ms = await page.evaluate(() => {
            const w = window as unknown as PerfWindow;
            const ed = w.__editor;
            const nodes = ed.documentData.nodes;
            const node = nodes[Math.floor(nodes.length / 2)];
            return new Promise<number>((resolve) => {
              const t0 = performance.now();
              const handler = () => {
                ed.off('afterRender', handler);
                resolve(performance.now() - t0);
              };
              ed.on('afterRender', handler);
              ed.updateNode(node.id, { text: `Edited ${Math.random()}` });
            });
          });
          samples.push(ms);
        }
        const med = median(samples);
        process.stdout.write(
          `[perf] n=${n} edit=${med.toFixed(1)}ms budget=${budget}ms samples=[${samples
            .map((s) => s.toFixed(1))
            .join(',')}]\n`,
        );
        expect(
          med,
          `label edit median ${med.toFixed(1)}ms exceeds budget ${budget}ms at ${n} nodes`,
        ).toBeLessThan(budget);
      });

      test('pan frame time (median of 20 rAF frames, 5 trials)', async ({ page }) => {
        await seed(page, n);
        const budget = BUDGETS[n].pan;
        const samples: number[] = [];
        for (let trial = 0; trial < 5; trial += 1) {
          const med = await page.evaluate(() => {
            const w = window as unknown as PerfWindow;
            const ed = w.__editor;
            const vp = ed.documentData.viewport;
            return new Promise<number>((resolve) => {
              const deltas: number[] = [];
              let prev = performance.now();
              let index = 0;
              const step = () => {
                vp.x = index * 60;
                vp.y = (index % 7) * 24;
                ed.render({ inspector: false, json: false });
                requestAnimationFrame(() => {
                  const now = performance.now();
                  deltas.push(now - prev);
                  prev = now;
                  index += 1;
                  if (index < 20) step();
                  else {
                    deltas.sort((a, b) => a - b);
                    resolve(deltas[Math.floor(deltas.length / 2)]);
                  }
                });
              };
              step();
            });
          });
          samples.push(med);
        }
        const med = median(samples);
        process.stdout.write(
          `[perf] n=${n} pan-frame=${med.toFixed(1)}ms budget=${budget}ms samples=[${samples
            .map((s) => s.toFixed(1))
            .join(',')}]\n`,
        );
        expect(
          med,
          `pan frame median ${med.toFixed(1)}ms exceeds budget ${budget}ms at ${n} nodes`,
        ).toBeLessThan(budget);
      });

      test('undo latency', async ({ page }) => {
        await seed(page, n);
        const budget = BUDGETS[n].undo;
        const samples: number[] = [];
        for (let trial = 0; trial < 5; trial += 1) {
          await page.evaluate(
            () =>
              new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(() => resolve(null))),
              ),
          );
          const ms = await page.evaluate(() => {
            const w = window as unknown as PerfWindow;
            const ed = w.__editor;
            ed.addNode({ type: 'rect', x: 20, y: 20, text: 'tmp' });
            ed.flushRender();
            return new Promise<number>((resolve) => {
              const t0 = performance.now();
              const handler = () => {
                ed.off('afterRender', handler);
                resolve(performance.now() - t0);
              };
              ed.on('afterRender', handler);
              ed.undo();
            });
          });
          samples.push(ms);
        }
        const med = median(samples);
        process.stdout.write(
          `[perf] n=${n} undo=${med.toFixed(1)}ms budget=${budget}ms samples=[${samples
            .map((s) => s.toFixed(1))
            .join(',')}]\n`,
        );
        expect(
          med,
          `undo median ${med.toFixed(1)}ms exceeds budget ${budget}ms at ${n} nodes`,
        ).toBeLessThan(budget);
      });
    });
  }

  test('layoutInWorker (dist/layout-worker.js) returns the same positions as sync computeLayout', async ({
    page,
  }) => {
    const result = await page.evaluate(async () => {
      const w = window as unknown as PerfWindow;
      const ed = w.__workerEditor;
      const doc = w.__seed(1000);
      ed.load(doc);
      ed.flushRender();
      const docBefore = ed.toJSON();
      await ed.layoutAsync('grid');
      const applied = new Map(
        ed.documentData.nodes.map((node: { id: string; x: number; y: number }) => [
          node.id,
          { x: node.x, y: node.y },
        ]),
      );
      const sync = w.__computeLayout(docBefore, 'grid');
      let same = sync.size === applied.size;
      sync.forEach((pos, id) => {
        const got = applied.get(id);
        if (!got || got.x !== pos.x || got.y !== pos.y) same = false;
      });
      return { same, count: sync.size, workerCreated: Boolean(ed.layoutWorker) };
    });
    expect(result.workerCreated).toBe(true);
    expect(result.count).toBe(1000);
    expect(result.same).toBe(true);
  });

  test.afterEach(() => {
    expect(errors, `console errors: ${errors.join(' | ')}`).toEqual([]);
  });
});
