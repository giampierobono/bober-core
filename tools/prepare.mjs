// Installs the git hooks in the core's own checkout. When npm installs the
// core as a git dependency there is no .git directory, so this does nothing.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

if (existsSync(join(process.cwd(), '.git'))) {
  let cli;
  try {
    cli = createRequire(import.meta.url).resolve('simple-git-hooks/cli.js');
  } catch {
    // simple-git-hooks is not installed (no dev dependencies): nothing to do.
  }
  if (cli) {
    const result = spawnSync(process.execPath, [cli], { cwd: process.cwd(), stdio: 'inherit' });
    process.exit(result.status ?? 1);
  }
}
