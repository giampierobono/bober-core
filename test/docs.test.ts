import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

/** The module names (`<name>.ts`) of a source folder. */
const modules = (dir: string): string[] =>
  readdirSync(join(ROOT, dir))
    .filter((f) => f.endsWith('.ts'))
    .map((f) => f.slice(0, -'.ts'.length));

/** The names a source file exports, without the compile-time `CONFIG_KEYS` check. */
const exportsOf = (source: string): string[] =>
  [
    ...source.matchAll(
      /^export (?:abstract |async )*(?:const|function|class|interface|type) (\w+)/gm,
    ),
  ]
    .map((m) => m[1])
    .filter((name) => name !== 'ConfigKeysComplete');

/** The members a logic class adds for its subclasses (not the base hooks it overrides). */
const protectedMembers = (source: string): string[] =>
  [...source.matchAll(/^ {2}protected (?:readonly )?(?:get )?(\w+)\??\s*[(:=]/gm)].map((m) => m[1]);

/** Whether `text` names `name` inside inline code. */
const names = (text: string, name: string): boolean =>
  new RegExp(`\`[^\`\\n]*\\b${name}\\b[^\`\\n]*\``).test(text);

/** The body of the `## <heading>` section of a page. */
const section = (text: string, heading: string): string =>
  text.split(/^## /m).find((s) => s.startsWith(`${heading}\n`)) ?? '';

const SECTIONS = ['Options', 'Model', 'Methods', 'Behaviour', 'Example', 'Used by'];
const cards = modules('src/cards');

describe('card pages', () => {
  it('exist for every card module, and for nothing else', () => {
    const pages = readdirSync(join(ROOT, 'docs/cards')).map((f) => f.replace(/\.md$/, ''));
    expect(pages.sort()).toEqual([...cards].sort());
  });

  it('are all linked from the catalogue', () => {
    const readme = read('README.md');
    const absent = cards.filter((c) => !readme.includes(`[\`${c}\`](docs/cards/${c}.md)`));
    expect(absent).toEqual([]);
  });

  describe.each(cards)('%s', (card) => {
    const path = `docs/cards/${card}.md`;
    const page = existsSync(join(ROOT, path)) ? read(path) : '';
    const source = read(`src/cards/${card}.ts`);

    it('has the standard sections in order', () => {
      const headings = [...page.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
      expect(headings.filter((h) => SECTIONS.includes(h))).toEqual(SECTIONS);
    });

    it('has a table row for every config key', async () => {
      const { CONFIG_KEYS } = (await import(`../src/cards/${card}.ts`)) as {
        CONFIG_KEYS: readonly string[];
      };
      expect(CONFIG_KEYS.length).toBeGreaterThan(0);
      const options = section(page, 'Options');
      const absent = CONFIG_KEYS.filter(
        (k) => !new RegExp(`^\\| \`${k}\`\\s*\\|`, 'm').test(options),
      );
      expect(absent).toEqual([]);
    });

    it('names every export', () => {
      expect(exportsOf(source).filter((name) => !names(page, name))).toEqual([]);
    });

    it('describes every member the class adds', () => {
      const methods = section(page, 'Methods');
      expect(protectedMembers(source).filter((name) => !names(methods, name))).toEqual([]);
    });
  });
});

describe('module reference', () => {
  const text = read('docs/modules.md');

  it.each(modules('src'))('%s has a section that names its exports', (module) => {
    const body = section(text, `\`${module}\``);
    expect(body).not.toBe('');
    const absent = exportsOf(read(`src/${module}.ts`)).filter((name) => !names(body, name));
    expect(absent).toEqual([]);
  });
});

describe('links', () => {
  const pages = [
    'README.md',
    'CONTRIBUTING.md',
    ...readdirSync(join(ROOT, 'docs'), { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.md'))
      .map((f) => join('docs', f)),
  ];

  /** The anchors GitHub gives the headings of a page. */
  const anchors = (text: string): string[] =>
    [...text.matchAll(/^#+ (.+)$/gm)].map((m) =>
      m[1]
        .toLowerCase()
        .replace(/[^\w\- ]/g, '')
        .replace(/ /g, '-'),
    );

  it.each(pages)('%s has no broken relative link', (page) => {
    const broken: string[] = [];
    for (const [, target] of read(page).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^https?:/.test(target)) continue;
      const [file, anchor] = target.split('#');
      const path = file ? relative(ROOT, resolve(ROOT, dirname(page), file)) : page;
      if (!existsSync(join(ROOT, path)) || (anchor && !anchors(read(path)).includes(anchor))) {
        broken.push(target);
      }
    }
    expect(broken).toEqual([]);
  });
});
