// The build: tools/assemble.sh makes a folder with every file the page names, under itch.io's
// limits; the service worker's list is in it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ROOT } from './load.mjs';

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}

test('the build holds everything, under 900 files and 500 MB', () => {
  const out = mkdtempSync(join(tmpdir(), 'spezieria-'));
  execFileSync('sh', [join(ROOT, 'tools/assemble.sh'), out]);
  const files = walk(out);
  assert.ok(files.length < 900, `${files.length} files`);
  const bytes = files.reduce((s, f) => s + statSync(f).size, 0);
  assert.ok(bytes < 500e6, `${bytes} bytes`);
  // The service worker's list (the site adds sw.js) is all there.
  const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  const core = sw.slice(sw.indexOf('const CORE = ['), sw.indexOf('];', sw.indexOf('const CORE = [')));
  const list = [...core.matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((f) => f !== './');
  const expanded = [];
  for (const m of sw.matchAll(/\[([^\]]+)\]\.map\(\(\w\) => `([^`]+)`\)/g)) {
    const names = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
    for (const n of names) expanded.push(m[2].replace(/\$\{\w\}/, n));
  }
  for (const f of [...list, ...expanded]) assert.ok(existsSync(join(out, f)), `sw.js names ${f}, not in the build`);
  // Every file the page and its code name relatively is there.
  for (const f of files.filter((x) => /\.(html|css)$/.test(x))) {
    const text = readFileSync(f, 'utf8');
    for (const m of text.matchAll(/(?:src|href)="([^"#:]+)"/g)) {
      if (m[1].includes('${')) continue;
      assert.ok(existsSync(join(out, m[1])), `${f.slice(out.length)} names ${m[1]}`);
    }
  }
  assert.ok(!files.some((f) => f.endsWith('sw.js')), 'no service worker in the platforms\' build');
});
