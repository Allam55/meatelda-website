#!/usr/bin/env node
// Build the site and publish dist/ to the gh-pages branch of the "origin" remote (GitHub Pages).
//   node tools/deploy.mjs                 → build + deploy
//   node tools/deploy.mjs --no-build      → deploy the existing dist/
// Source code stays on "main"; the built site is force-pushed as a single fresh commit on "gh-pages".
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const run = (cmd, args, cwd = ROOT, capture = false) => {
  const r = spawnSync(cmd, args, { cwd, stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit', encoding: 'utf8', shell: false });
  if (r.status !== 0) { if (capture) process.stderr.write(r.stderr || ''); throw new Error(`${cmd} ${args.join(' ')} failed (${r.status})`); }
  return capture ? (r.stdout || '').trim() : '';
};

if (!process.argv.includes('--no-build')) run(process.execPath, ['build.mjs']);
if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('dist/ is empty — build first');

const remote = run('git', ['remote', 'get-url', 'origin'], ROOT, true);
const name = run('git', ['config', 'user.name'], ROOT, true) || 'MEATELDA';
const email = run('git', ['config', 'user.email'], ROOT, true) || 'info@meatelda.com';
const sha = (() => { try { return run('git', ['rev-parse', '--short', 'HEAD'], ROOT, true); } catch { return 'local'; } })();

fs.rmSync(path.join(DIST, '.git'), { recursive: true, force: true });
run('git', ['init', '-q', '-b', 'gh-pages'], DIST);
run('git', ['config', 'user.name', name], DIST);
run('git', ['config', 'user.email', email], DIST);
run('git', ['config', 'core.autocrlf', 'false'], DIST);
// reuse the account the main repository signs in with, so the saved sign-in is found without a prompt
const ghUser = (() => { try { return run('git', ['config', 'credential.https://github.com.username'], ROOT, true); } catch { return ''; } })();
if (ghUser) run('git', ['config', 'credential.https://github.com.username', ghUser], DIST);
run('git', ['add', '-A'], DIST);
run('git', ['commit', '-q', '-m', `Deploy site from ${sha} (${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC)`], DIST);
console.log(`Publishing dist/ → ${remote} (gh-pages)…`);
run('git', ['push', '--force', remote, 'gh-pages:gh-pages'], DIST);
fs.rmSync(path.join(DIST, '.git'), { recursive: true, force: true });
const cname = fs.existsSync(path.join(DIST, 'CNAME')) ? fs.readFileSync(path.join(DIST, 'CNAME'), 'utf8').trim() : '';
console.log(`Done. Live in ~1 minute at ${cname ? 'https://' + cname : 'your GitHub Pages URL'}`);
