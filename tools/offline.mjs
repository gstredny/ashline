// Writes the list of files a phone must hold to play with no signal into sw.js, each with a fingerprint of its contents.
// node tools/offline.mjs           Run it after changing anything the page loads. npm test fails if you forget.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), LINE = /const FILES = \{[^\n]*\};/;
export const print = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
export function files(root = ROOT) {
  const walk = (d) => readdirSync(root + d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}${e.name}/`) : [d + e.name]));
  return ['index.html', 'manifest.webmanifest', ...['css/', 'src/', 'vendor/', 'assets/'].flatMap(walk)].filter((f) => !/LICENSE|\.md$|\/\./.test(f)).sort();
}
export const table = (root = ROOT, changed = {}) => Object.fromEntries(files(root).map((f) => [f, print(changed[f] ?? readFileSync(root + f))]));
export const written = (sw) => JSON.parse(sw.match(LINE)[0].slice('const FILES = '.length, -1));
export const write = (sw, t) => { if (!LINE.test(sw)) throw new Error('sw.js has no FILES line'); return sw.replace(LINE, () => `const FILES = ${JSON.stringify(t)};`); };
if (process.argv[1] === fileURLToPath(import.meta.url)) { const t = table(); writeFileSync(ROOT + 'sw.js', write(readFileSync(ROOT + 'sw.js', 'utf8'), t)); console.log(`${Object.keys(t).length} files listed in sw.js`); }
