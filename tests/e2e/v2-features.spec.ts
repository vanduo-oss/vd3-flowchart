import { expect, test, type ConsoleMessage } from '@playwright/test';

// Real-browser v2 smoke: the fixture imports the BUILT dist entries
// (/dist/index.js, /dist/bpmn.js, /dist/yjs.js) and exercises the v2 features
// end to end: mermaid import with a subgraph container, waypoint update,
// BPMN XML round-trip, the collab seam (broadcast + presence + yjs rejection
// without the optional peer), theme/grid, find, and a non-blank exportPng.

interface V2Window {
  __ready?: boolean;
  __v2: {
    mime: string;
    bpmnNodes: number;
    bpmnEdges: number;
    broadcasted: number;
    yjsError: string | null;
  };
  editor: {
    toJSON: () => {
      version: string;
      viewport: { x: number; y: number; scale: number };
      nodes: Array<{ id: string; parentId?: string }>;
      edges: Array<{ id: string; points?: unknown[] }>;
    };
    selectEdge: (id: string) => unknown;
    find: (text: string) => string[];
    zoomToSelection: () => unknown;
    markHistory: (label: string) => unknown;
  };
  exportPng: (options?: { scale?: number; background?: string }) => Promise<string>;
  toJSON: () => unknown;
  toMermaid: () => string;
  find: (text: string) => string[];
  zoomToSelection: () => unknown;
  markHistory: (label: string) => unknown;
}

test.describe('v2 features — built dist entries', () => {
  const errors: string[] = [];

  test.beforeEach(async ({ page }) => {
    errors.length = 0;
    page.on('console', (msg: ConsoleMessage) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(String(err)));

    await page.goto('/tests/e2e/fixtures/v2-features.html');
    await page.waitForFunction(() => (window as unknown as V2Window).__ready === true);
  });

  test('mermaid import renders the container lane and the waypoint edge', async ({ page }) => {
    await expect(page.locator('#flowchart .vd-flowchart-node.is-container')).toHaveCount(1);
    // 3 mermaid nodes + the subgraph lane.
    await expect(page.locator('#flowchart g.vd-flowchart-node')).toHaveCount(4);
    await expect(page.locator('#flowchart .vd-flowchart-container-header')).toHaveCount(1);
    await expect(page.locator('#flowchart .vd-flowchart-edge-path')).toHaveCount(2);

    const doc = await page.evaluate(() => (window as unknown as V2Window).editor.toJSON());
    expect(doc.version).toBe('1.4.0');
    const lane = doc.nodes.find(
      (n) => n.parentId === undefined && doc.nodes.some((k) => k.parentId === n.id),
    );
    expect(lane).toBeTruthy();
    const waypointEdge = doc.edges.find((e) => Array.isArray(e.points) && e.points.length === 1);
    expect(waypointEdge).toBeTruthy();
    // Selected edge shows draggable waypoint handles.
    await page.evaluate(() => {
      const w = window as unknown as V2Window;
      const doc2 = w.editor.toJSON();
      const e = doc2.edges.find((x) => x.points);
      w.editor.selectEdge?.(e.id);
    });
    await expect(page.locator('#flowchart .vd-flowchart-waypoint')).toHaveCount(1);
  });

  test('bpmn subpath round-trips and the collab seam works', async ({ page }) => {
    const v2 = await page.evaluate(() => (window as unknown as V2Window).__v2);
    expect(v2.mime).toBe('application/vnd.vd3-flowchart+json');
    expect(v2.bpmnNodes).toBe(2);
    expect(v2.bpmnEdges).toBe(1);
    expect(v2.broadcasted).toBeGreaterThan(0);
    expect(v2.yjsError).toContain('yjs');
    // Presence cursor rendered in the overlay layer.
    await expect(page.locator('#flowchart .vd-flowchart-presence-cursor')).toHaveCount(1);
  });

  test('theme + gridLines + find + markHistory + zoomToSelection run in the browser', async ({
    page,
  }) => {
    const shell = page.locator('#flowchart .vd-flowchart-shell');
    await expect(shell).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('#flowchart .vd-flowchart-grid--major')).toHaveCount(1);

    const matches = await page.evaluate(() => (window as unknown as V2Window).find('start'));
    expect(matches).toContain('A');
    await expect(page.locator('#flowchart .vd-flowchart-find-highlight').first()).toBeVisible();

    const historyBefore = await page.evaluate(
      () => (window as unknown as V2Window).editor.toJSON().nodes.length,
    );
    await page.evaluate(() => (window as unknown as V2Window).markHistory('e2e-mark'));
    await page.evaluate(() => (window as unknown as V2Window).zoomToSelection());
    const scale = await page.evaluate(
      () => (window as unknown as V2Window).editor.toJSON().viewport.scale,
    );
    expect(scale).toBeGreaterThan(0);
    expect(historyBefore).toBe(4);

    const mermaid = await page.evaluate(() => (window as unknown as V2Window).toMermaid());
    expect(mermaid).toContain('graph LR');
    expect(mermaid).toContain('subgraph');
  });

  test('exportPng resolves a non-blank PNG data URL', async ({ page }) => {
    const dataUrl = await page.evaluate(() =>
      (window as unknown as V2Window).exportPng({ scale: 1, background: '#ffffff' }),
    );
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);

    // Decode the PNG in-page and assert the canvas is not a single flat color:
    // the diagram's node fills must be present.
    const nonBlank = await page.evaluate(async (url) => {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
        image.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d');
      if (!context) return false;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      const colors = new Set<number>();
      for (let index = 0; index < data.length; index += 4) {
        colors.add((data[index] << 16) | (data[index + 1] << 8) | data[index + 2]);
        if (colors.size > 8) return true;
      }
      return colors.size > 1; // more than one flat color => content was drawn
    }, dataUrl);
    expect(nonBlank).toBe(true);
  });

  test('no console errors', async () => {
    expect(errors).toEqual([]);
  });
});
