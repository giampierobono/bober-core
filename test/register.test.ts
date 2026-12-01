import { expect, it } from 'vitest';

import { registerCard } from '../src/register';

const DOCS = 'https://example.invalid/x-set';

it('defines the element once and lists it in customCards', () => {
  class A extends HTMLElement {}
  registerCard({ type: 'x-test', name: 'X Test', description: 'x' }, A, DOCS);
  registerCard({ type: 'x-test', name: 'X Test', description: 'x' }, A, DOCS);
  expect(customElements.get('x-test')).toBe(A);
  expect(window.customCards!.filter((c) => c.type === 'x-test')).toHaveLength(1);
  expect(window.customCards!.find((c) => c.type === 'x-test')).toEqual({
    type: 'x-test',
    name: 'X Test',
    description: 'x',
    preview: true,
    documentationURL: 'https://example.invalid/x-set/blob/main/docs/cards/x-test.md',
  });
});

it('builds the documentation URL from docsUrl', () => {
  class B extends HTMLElement {}
  registerCard({ type: 'x-card', name: 'X', description: 'x' }, B, 'https://example.test/repo');
  expect(window.customCards!.find((c) => c.type === 'x-card')!.documentationURL).toBe(
    'https://example.test/repo/blob/main/docs/cards/x-card.md',
  );
});

it('throws on an empty card type', () => {
  class C extends HTMLElement {}
  expect(() => registerCard({ type: '', name: 'X', description: 'x' }, C, DOCS)).toThrow(
    'registerCard: the card type is empty',
  );
});

it('throws when the class has an empty static cardType', () => {
  class D extends HTMLElement {
    static cardType = '';
  }
  expect(() => registerCard({ type: 'x-empty', name: 'X', description: 'x' }, D, DOCS)).toThrow(
    /x-empty has an empty static cardType/,
  );
  expect(customElements.get('x-empty')).toBeUndefined();
});

it('throws when the static cardType names another element', () => {
  class E extends HTMLElement {
    static cardType = 'x-other';
  }
  expect(() => registerCard({ type: 'x-mismatch', name: 'X', description: 'x' }, E, DOCS)).toThrow(
    /x-mismatch has static cardType "x-other"/,
  );
});

it('accepts a class whose static cardType matches the type', () => {
  class F extends HTMLElement {
    static cardType = 'x-match';
  }
  registerCard({ type: 'x-match', name: 'X', description: 'x' }, F, DOCS);
  expect(customElements.get('x-match')).toBe(F);
});
