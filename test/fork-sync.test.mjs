import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/sync-fork.sh', import.meta.url));
const workflow = await readFile(new URL('../.github/workflows/fork-sync.yml', import.meta.url), 'utf8');
const push = workflow.split('        run: |\n')[1];

async function fixture(t) {
  const cwd = await mkdtemp(path.join(os.tmpdir(), 'playground-sync-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const env = { ...process.env, GIT_ALLOW_PROTOCOL: 'file', GITHUB_REF: 'refs/heads/demo', GITHUB_OUTPUT: path.join(cwd, 'output') };
  const run = (command, ...args) => execFileSync(command, args, { cwd, env, encoding: 'utf8', stdio: 'pipe' }).trim();
  const git = (...args) => run('git', ...args);
  git('init', '--quiet', '--initial-branch=main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'url.' + cwd + '.insteadOf', 'https://github.com/joomengine/playground.git');
  git('init', '--bare', '--quiet', 'remote.git');
  git('remote', 'add', 'origin', path.join(cwd, 'remote.git'));
  const commit = async (file, text) => {
    await mkdir(path.dirname(path.join(cwd, file)), { recursive: true });
    await writeFile(path.join(cwd, file), text);
    git('add', file);
    git('commit', '-m', text);
    return git('rev-parse', 'HEAD');
  };
  const prepare = async () => {
    await writeFile(env.GITHUB_OUTPUT, '');
    run('bash', script);
    const output = await readFile(env.GITHUB_OUTPUT, 'utf8');
    return Object.fromEntries(output.trim().split('\n').filter(Boolean).map(line => line.split('=')));
  };
  const publish = ({ candidate, workflows }) => {
    Object.assign(env, { CANDIDATE: candidate, WORKFLOWS: workflows });
    run('bash', '-eo', 'pipefail', '-c', push);
  };
  await commit('README.md', 'initial');
  git('branch', 'demo');
  return { git, commit, prepare, publish };
}

test('sync keeps site intact, includes upstream workflows and is idempotent', async t => {
  const { git, commit, prepare, publish } = await fixture(t);
  const upstream = await commit('.github/workflows/example.yml', 'upstream');
  git('switch', 'demo');
  const fork = await commit('site/deploys/recipe.json', 'demo');
  git('push', 'origin', 'demo');
  const result = await prepare();
  assert.equal(result.workflows, 'true');
  assert.equal(git('rev-parse', result.candidate + '^1'), fork);
  assert.equal(git('rev-parse', result.candidate + '^2'), upstream);
  assert.equal(git('rev-parse', 'HEAD'), fork);
  publish(result);
  git('merge', '--ff-only', 'origin/demo');
  assert.equal(git('diff', '--name-only', upstream), 'site/deploys/recipe.json');
  assert.equal(git('rev-parse', 'HEAD:site'), git('rev-parse', fork + ':site'));
  assert.deepEqual(await prepare(), {});
});

test('a clean fork fast-forwards but a concurrent site edit cannot be overwritten', async t => {
  const { git, commit, prepare, publish } = await fixture(t);
  const upstream = await commit('README.md', 'updated');
  git('switch', 'demo');
  const result = await prepare();
  assert.deepEqual(result, { candidate: upstream, workflows: 'false' });
  const current = await commit('site/theme.css', 'new');
  git('push', 'origin', 'demo');
  assert.throws(() => publish(result), /rejected/);
  assert.equal(git('--git-dir=remote.git', 'rev-parse', 'demo'), current);
});

test('sync refuses upstream site changes, conflicting edits and local source drift', async t => {
  const { git, commit, prepare } = await fixture(t);
  await commit('site/theme.css', 'upstream theme');
  git('switch', 'demo');
  await assert.rejects(prepare);
  await commit('site/theme.css', 'fork theme');
  await assert.rejects(prepare, /conflicts/);
  await commit('README.md', 'fork override');
  await assert.rejects(prepare, /outside site/);
});
