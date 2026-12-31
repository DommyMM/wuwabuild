// Fails when an image path in public/Data has no file under that exact spelling
//
// Usage: node scripts/check_asset_paths.mjs (runs inside npm run lint)
// Asks git because Windows opens a file under any letter case, while the deployed site 404s on the wrong one
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function listAssets() {
  try {
    const out = execFileSync(
      'git',
      ['-c', 'core.quotepath=off', 'ls-files', '--cached', '--others', '--exclude-standard', 'public/assets'],
      { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] },
    );
    if (out) return out.trim().split('\n').map((file) => file.slice('public'.length));
  } catch {
    // A build checkout without git is on Linux, where the directory listing is already exact
  }
  return fs.readdirSync(path.join(root, 'public/assets'), { recursive: true })
    .map((file) => `/assets/${file.replaceAll('\\', '/')}`);
}

const files = new Set(listAssets());
const bySpelling = new Map([...files].map((file) => [file.toLowerCase(), file]));

const dataDir = path.join(root, 'public/Data');
const refs = new Set();
for (const name of fs.readdirSync(dataDir).filter((file) => file.endsWith('.json'))) {
  for (const [, ref] of fs.readFileSync(path.join(dataDir, name), 'utf8').matchAll(/"(\/assets\/[^"]+\.webp)"/g)) {
    refs.add(ref);
  }
}

const missing = [...refs].filter((ref) => !files.has(ref)).sort();
for (const ref of missing) {
  const actual = bySpelling.get(ref.toLowerCase());
  console.error(actual ? `${ref} is in git as ${actual}` : `${ref} has no file`);
}
if (missing.length) {
  console.error('  fix a spelling with: git rm --cached <old>, then git add <new>');
  process.exit(1);
}
console.log(`Asset paths: ${refs.size} references, all present`);
