import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

const script = resolve(import.meta.dirname, '../tools/prepare.mjs');
const dirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'bober-core-prepare-'));
  dirs.push(dir);
  return dir;
}

function runPrepare(cwd: string) {
  return spawnSync('node', [script], { cwd, encoding: 'utf8' });
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('tools/prepare.mjs', () => {
  it('prepare is a no-op outside a git checkout', () => {
    const cwd = tempDir();
    const result = runPrepare(cwd);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
    expect(existsSync(join(cwd, '.git', 'hooks'))).toBe(false);
  });

  it('prepare installs the pre-commit hook in its own checkout', () => {
    const cwd = tempDir();
    expect(spawnSync('git', ['init', '-q'], { cwd }).status).toBe(0);
    writeFileSync(
      join(cwd, 'package.json'),
      JSON.stringify({ 'simple-git-hooks': { 'pre-commit': 'echo ok' } }),
    );
    const result = runPrepare(cwd);
    expect(result.status).toBe(0);
    expect(existsSync(join(cwd, '.git', 'hooks', 'pre-commit'))).toBe(true);
  });
});
