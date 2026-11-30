import { expect, it } from 'vitest';

import { registerCard } from '../src/register';

const DOCS = 'https://github.com/giampierobono/bober-terminal-cards';

it('defines the element once and lists it in customCards', () => {
  class A extends HTMLElement {}
  registerCard({ type: 'bober-test', name: 'Bober Test', description: 'x' }, A, DOCS);
  registerCard({ type: 'bober-test', name: 'Bober Test', description: 'x' }, A, DOCS);
  expect(customElements.get('bober-test')).toBe(A);
  expect(window.customCards!.filter((c) => c.type === 'bober-test')).toHaveLength(1);
  expect(window.customCards!.find((c) => c.type === 'bober-test')).toEqual({
    type: 'bober-test',
    name: 'Bober Test',
    description: 'x',
    preview: true,
    documentationURL:
      'https://github.com/giampierobono/bober-terminal-cards/blob/main/docs/cards/bober-test.md',
  });
});

it('builds the documentation URL from docsUrl', () => {
  class B extends HTMLElement {}
  registerCard({ type: 'x-card', name: 'X', description: 'x' }, B, 'https://example.test/repo');
  expect(window.customCards!.find((c) => c.type === 'x-card')!.documentationURL).toBe(
    'https://example.test/repo/blob/main/docs/cards/x-card.md',
  );
});
