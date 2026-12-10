#!/usr/bin/env node
// Release checklist step 1: every place that names TP's version must agree with APP_VERSION in index.html.
// Usage: node tools/check_versions.mjs   (exit 1 and a list of mismatches if any place disagrees)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = read('index.html');
const v = /^const APP_VERSION='(\d+\.\d+\.\d+)';/m.exec(html)?.[1];
if (!v) { console.error('index.html has no line "const APP_VERSION=\'x.y.z\';"'); process.exit(1); }

const checks = [
  ['index.html <title>', /<title>Thistle Plot v(\d+\.\d+\.\d+) /.exec(html)?.[1]],
  ['index.html #app-version badge', /id="app-version"[^>]*>v(\d+\.\d+\.\d+)</.exec(html)?.[1]],
  ['package.json version', JSON.parse(read('package.json')).version],
  ['CITATION.cff version', /^version: (\S+)/m.exec(read('CITATION.cff'))?.[1]],
  ['README.md "current vX.Y.Z"', /current v(\d+\.\d+\.\d+)/.exec(read('README.md'))?.[1]],
  ['docs/help_quick.md "(vX.Y.Z)"', /\(v(\d+\.\d+\.\d+)\)/.exec(read('docs/help_quick.md'))?.[1]],
  ['docs/help_full.md "Known limitations of vX.Y.Z"', /Known limitations of v(\d+\.\d+\.\d+)/.exec(read('docs/help_full.md'))?.[1]],
  ['docs/help_hist.md newest row', /^\| (\d+\.\d+\.\d+) \(/m.exec(read('docs/help_hist.md'))?.[1]],
];
const bad = checks.filter(([, got]) => got !== v);
if (bad.length) {
  console.error(`APP_VERSION is ${v}, but:`);
  for (const [where, got] of bad) console.error(`  ${where}: ${got ?? 'not found'}`);
  process.exit(1);
}
console.log(`All ${checks.length + 1} version mentions agree: v${v}`);
