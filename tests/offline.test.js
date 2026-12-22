// The offline list must match what is on disk, or phones would keep old files or miss new ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { table, written } from '../tools/offline.mjs';

test('sw.js lists every file the game loads, exactly as it is now (if not: node tools/offline.mjs)', () => { assert.deepEqual(written(readFileSync('sw.js', 'utf8')), table()); });
test('every file named in the code is on that list', () => {
  const list = table(), seen = new Set(), html = readFileSync('index.html', 'utf8'), css = readFileSync('css/ashline.css', 'utf8'); for (const [, f] of html.matchAll(/(?:href|src)="([^":]+)"/g)) seen.add(f); for (const [, f] of css.matchAll(/url\(["']?([^)"':]+)/g)) seen.add(new URL(f, 'http://x/css/').pathname.slice(1));
  for (const f of Object.keys(list)) if (f.endsWith('.js')) for (const [, i] of readFileSync(f, 'utf8').matchAll(/^(?:import|export)[^'"\n]*from\s*['"](\.[^'"]+)['"]/gm)) seen.add(new URL(i, 'http://x/' + f).pathname.slice(1)); assert.ok(seen.size > 25, `${seen.size}`); for (const f of seen) assert.ok(list[f], f);
});
