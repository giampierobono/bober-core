import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

// A second line of defence behind the ESLint guard: if the lint config ever
// loses a rule, this still fails.
const BANNED =
  /outerHTML|insertAdjacentHTML|document\.write|createContextualFragment|parseFromString|setHTMLUnsafe|parseHTMLUnsafe|unsafe-(html|svg|mathml)|unsafeHTML|unsafeSVG|unsafeStatic|static-html/;

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? sources(join(dir, e.name))
      : e.name.endsWith('.ts')
        ? [join(dir, e.name)]
        : [],
  );
}

describe('unsafe HTML sinks', () => {
  const files = sources(join(import.meta.dirname, '..', 'src'));

  it('are absent from src', () => {
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      const hit = readFileSync(file, 'utf8')
        .split('\n')
        .filter((line) => !line.trimStart().startsWith('//') && BANNED.test(line));
      expect(hit, file).toEqual([]);
    }
  });

  it('allow innerHTML only on the inert template in markup.ts', () => {
    const hits = files.flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .filter((line) => /\.innerHTML\s*=/.test(line))
        .map((line) => `${file.split('/').pop() ?? file}: ${line.trim()}`),
    );
    expect(hits).toEqual(['markup.ts: parser.innerHTML = source;']);
  });
});
