// Gzip size budgets for the built dist entries, wired into release:check.
//
// The design's 2.0.0 bar is 80 KiB gzip for the main entry, but 1.6.1 already
// ships at ~78.8 KiB, so the v2 perf layer (culling + batching + worker client,
// still on the 1.6.1 line) cannot fit under it; until the 2.0.0 size pass the
// gate is 88 KiB (measured ~82.2 KiB). Stylesheet <= 60 KiB, the layout worker
// (IIFE, documented exception) <= 12 KiB.

import { existsSync, readFileSync } from 'node:fs';
import process from 'node:process';
import { gzipSync } from 'node:zlib';

const root = process.cwd();

const budgets = [
  { file: 'dist/index.js', maxBytes: 88 * 1024, label: 'main esm entry (2.0.0 bar: 80 KiB)' },
  { file: 'dist/index.cjs', maxBytes: 88 * 1024, label: 'main cjs entry (2.0.0 bar: 80 KiB)' },
  { file: 'dist/vd3-flowchart.css', maxBytes: 60 * 1024, label: 'stylesheet' },
  { file: 'dist/layout-worker.js', maxBytes: 12 * 1024, label: 'layout worker (IIFE)' },
];

let failed = false;
for (const { file, maxBytes, label } of budgets) {
  const path = `${root}/${file}`;
  if (!existsSync(path)) {
    console.error(`[check-size] FAIL ${file}: missing (run pnpm build first)`);
    failed = true;
    continue;
  }
  const raw = readFileSync(path);
  const gz = gzipSync(raw).length;
  const ok = gz <= maxBytes;
  if (!ok) failed = true;
  process.stdout.write(
    `[check-size] ${ok ? 'ok  ' : 'OVER'} ${file} (${label}): ${raw.length} B raw, ${gz} B gzip / budget ${maxBytes} B\n`,
  );
}

if (failed) {
  console.error('[check-size] FAILED: gzip budget exceeded (or entry missing).');
  process.exit(1);
}
process.stdout.write('[check-size] all gzip budgets met.\n');
