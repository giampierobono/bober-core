// Installs the git hooks in the core's own checkout.
//
// npm also runs `prepare` when it installs the core as a git dependency: it
// fetches the commit into a temporary directory, installs the dev dependencies
// there, runs `prepare`, and packs the `files` into node_modules. For a GitHub
// URL npm downloads the commit as a tarball, which has no .git directory, so
// this does nothing. For other git URLs, or when that download fails, npm
// clones the repository instead; the hooks then land in that throwaway clone.
// The installed package never contains a .git directory.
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
