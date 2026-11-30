import { render } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';

import { isDropped, MARKUP_CLASSES, MARKUP_MAX_DEPTH, renderMarkup } from '../src/markup';

afterEach(() => {
  document.body.replaceChildren();
});

/** Renders `renderMarkup(source)` into a fresh container attached to the document. */
function mount(source: string): HTMLElement {
  const el = document.createElement('div');
  document.body.appendChild(el);
  render(renderMarkup(source), el);
  return el;
}

/** Every element under the container, with its tag and attribute names. */
function shape(el: HTMLElement): string[] {
  return [...el.querySelectorAll('*')].map(
    (e) => `${e.localName}[${e.getAttributeNames().join(',')}]`,
  );
}

const ALLOWED_TAGS = new Set(['span', 'b', 'i', 'div', 'br', 'small']);

/** No element outside the whitelist and no attribute other than class. */
function expectOnlyWhitelisted(el: HTMLElement): void {
  for (const e of el.querySelectorAll('*')) {
    expect(ALLOWED_TAGS.has(e.localName)).toBe(true);
    expect(e.getAttributeNames().filter((a) => a !== 'class')).toEqual([]);
    for (const c of e.classList) expect(MARKUP_CLASSES).toContain(c);
  }
}

describe('renderMarkup', () => {
  it('keeps an allowed span with an allowed class', () => {
    const el = mount('<span class="g">OK</span>');
    expect(shape(el)).toEqual(['span[class]']);
    const span = el.querySelector('span')!;
    expect(span.className).toBe('g');
    expect(span.textContent).toBe('OK');
  });

  it('keeps b, br and i in order', () => {
    const el = mount('<b>A</b><br><i>b</i>');
    expect(shape(el)).toEqual(['b[]', 'br[]', 'i[]']);
    expect(el.textContent).toBe('Ab');
  });

  it('keeps small and nested div structure', () => {
    const el = mount(
      '<div class="t-row"><span class="d">x</span><small class="t-xs">y</small></div>',
    );
    expect(shape(el)).toEqual(['div[class]', 'span[class]', 'small[class]']);
    const div = el.querySelector('div')!;
    expect(div.className).toBe('t-row');
    expect(div.querySelector(':scope > span.d')!.textContent).toBe('x');
    expect(div.querySelector(':scope > small.t-xs')!.textContent).toBe('y');
  });

  // Ruling R5 (DOMPurify convention): raw-text containers lose their text too.
  it('drops a script with its text', () => {
    const el = mount('<script>alert(1)</script>x');
    expect(el.querySelector('script')).toBeNull();
    expect(shape(el)).toEqual([]);
    expect(el.textContent).toBe('x');
  });

  // happy-dom's parser swallows what follows an svg <style>, so the namespace
  // rule is pinned on elements built directly (a browser parses them properly).
  it.each([
    ['http://www.w3.org/2000/svg', 'style'],
    ['http://www.w3.org/2000/svg', 'script'],
    ['http://www.w3.org/1998/Math/MathML', 'style'],
    ['http://www.w3.org/1999/xhtml', 'script'],
  ])('isDropped: %s <%s>', (ns, tag) => {
    expect(isDropped(document.createElementNS(ns, tag))).toBe(true);
  });

  it('isDropped keeps other svg elements', () => {
    expect(isDropped(document.createElementNS('http://www.w3.org/2000/svg', 'g'))).toBe(false);
  });

  it('drops an uppercase SCRIPT, style, noscript and template with their text', () => {
    const el = mount(
      '<SCRIPT>a()</SCRIPT><style>p{color:red}</style><noscript><b>n</b>o</noscript>' +
        '<template>t<b>u</b></template>s',
    );
    expect(shape(el)).toEqual([]);
    expect(el.textContent).toBe('s');
  });

  it('drops raw-text content inside an unknown element and past the depth cap', () => {
    expect(mount('<a>l<script>x()</script><style>y</style>k</a>').textContent).toBe('lk');
    const levels = MARKUP_MAX_DEPTH + 4;
    const deep = mount('<i>'.repeat(levels) + 'd<script>x()</script>' + '</i>'.repeat(levels));
    expect(deep.textContent).toBe('d');
  });

  it('treats tag names that match Object.prototype members as unknown', () => {
    for (const tag of ['constructor', '__proto__', 'hasownproperty', 'tostring', 'valueof']) {
      const el = mount(`<${tag} class="g">x</${tag}>`);
      expect(shape(el)).toEqual([]);
      expect(el.textContent).toBe('x');
    }
  });

  it('drops an img with onerror entirely', () => {
    const el = mount('<img src=x onerror=alert(1)>');
    expect(shape(el)).toEqual([]);
    expect(el.textContent).toBe('');
  });

  it('turns a javascript: link into its text', () => {
    const el = mount('<a href="javascript:x">l</a>');
    expect(el.querySelector('a')).toBeNull();
    expect(el.textContent).toBe('l');
  });

  it('drops entity-encoded javascript: attributes', () => {
    const el = mount(
      '<span class="g" onclick="&#106;avascript:alert(1)" title="&#x6A;avascript:x">t</span>' +
        '<a href="&#106;&#x61;vascript&colon;alert(1)">l</a>',
    );
    expect(shape(el)).toEqual(['span[class]']);
    expect(el.textContent).toBe('tl');
    expect(el.innerHTML).not.toMatch(/javascript|onclick|href|title/i);
  });

  it('keeps only class, filtered to the vocabulary', () => {
    const el = mount('<span class="g evil" style="color:red" onclick="x">t</span>');
    const span = el.querySelector('span')!;
    expect(span.getAttributeNames()).toEqual(['class']);
    expect(span.className).toBe('g');
    expect(span.textContent).toBe('t');
  });

  it('filters a class with many tokens, keeping the valid ones once and in order', () => {
    const el = mount(
      '<span class="evil g  x t-row g\tblink onload r t-xx row xs l ell">t</span><b class="nope">u</b>',
    );
    expect(el.querySelector('span')!.className).toBe('g t-row blink r ell');
    expect(el.querySelector('b')!.hasAttribute('class')).toBe(false);
  });

  it('splits class tokens on ASCII whitespace only', () => {
    const el = mount('<span class="g\u00a0r">t</span><b class="g\fr\nc">u</b>');
    expect(el.querySelector('span')!.hasAttribute('class')).toBe(false);
    expect(el.querySelector('b')!.className).toBe('g r c');
  });

  it('renders plain text and entities as text', () => {
    expect(mount('5 < 6 & ok').textContent).toBe('5 < 6 & ok');
    const el = mount('&lt;b&gt;x&lt;/b&gt; &amp;');
    expect(shape(el)).toEqual([]);
    expect(el.textContent).toBe('<b>x</b> &');
  });

  it('renders nothing for the empty string', () => {
    const el = mount('');
    expect(shape(el)).toEqual([]);
    expect(el.textContent).toBe('');
  });

  it('drops comments and processing instructions', () => {
    const el = mount('<!-- secret -->a<?pi secret?>b<span><!--x secret-->c</span>');
    expect(el.textContent).toBe('abc');
    expect(el.innerHTML).not.toContain('secret');
  });

  // happy-dom swallows what follows an svg <script>/<style> into it, so each
  // foreign-content case gets its own mount and shows its own text, which
  // keeps every assertion from passing on an empty parse.
  it('turns an svg with a script into its text, with no svg or script', () => {
    const el = mount('a<svg><b>x</b><script>alert(1)</script></svg>');
    expect(el.textContent).toContain('a');
    expect(el.textContent).toContain('x');
    expect(el.textContent).not.toContain('alert');
    expect(el.querySelector('svg, script')).toBeNull();
    expectOnlyWhitelisted(el);
  });

  it('turns math and its text integration point into text, with no math', () => {
    const el = mount('a<math><mi>q</mi><mtext><b>m</b></mtext></math>z');
    expect(el.textContent).toContain('a');
    expect(el.textContent).toContain('q');
    expect(el.textContent).toContain('m');
    expect(el.textContent).toContain('z');
    expect(el.querySelector('math, mi, mtext')).toBeNull();
    expectOnlyWhitelisted(el);
  });

  it('turns svg foreignObject content into text, with no img and no handler', () => {
    const el = mount(
      'a<svg><foreignObject><b>f</b><img src=x onerror=alert(1)></foreignObject></svg>z',
    );
    expect(el.textContent).toContain('a');
    expect(el.textContent).toContain('f');
    expect(el.textContent).toContain('z');
    expect(el.querySelector('svg, foreignObject, img')).toBeNull();
    expect(el.innerHTML).not.toContain('onerror');
    expectOnlyWhitelisted(el);
  });

  it('never produces a template element from a nested template', () => {
    const el = mount('<template><img src=x onerror=alert(1)><b>z</b></template>w');
    expect(el.querySelector('template, img')).toBeNull();
    expectOnlyWhitelisted(el);
    expect(el.textContent).toBe('w');
  });

  it('keeps only text inside an unknown element, even allowed tags', () => {
    const el = mount('<a href="x"><b class="g">in</b><br>side</a><iframe src="x">f</iframe>');
    expect(shape(el)).toEqual([]);
    expect(el.textContent).toBe('insidef');
  });

  it('flattens nesting deeper than the cap to text', () => {
    const levels = MARKUP_MAX_DEPTH + 8;
    const el = mount('<span class="g">'.repeat(levels) + 'deep' + '</span>'.repeat(levels));
    expect(el.querySelectorAll('span')).toHaveLength(MARKUP_MAX_DEPTH);
    expect(el.textContent).toBe('deep');
  });

  it('survives a hostile deeply nested string', () => {
    const levels = 5000;
    const el = mount('<div><b>'.repeat(levels) + 'x' + '</b></div>'.repeat(levels));
    expect(el.querySelectorAll('div, b')).toHaveLength(MARKUP_MAX_DEPTH);
    expect(el.textContent).toBe('x');
  });

  describe('100 KB of markup', { timeout: 30_000 }, () => {
    const unit = '<span class="g evil">OK</span> <b onclick="x">7</b><br><i>a &amp; b</i>\n';
    const copies = Math.ceil(100_000 / unit.length);
    const source = unit.repeat(copies);

    /** Fastest wall time of `fn` over seven runs, in ms (the least noisy estimator). */
    function fastest(fn: () => void): number {
      return Math.min(
        ...Array.from({ length: 7 }, () => {
          const start = performance.now();
          fn();
          return performance.now() - start;
        }),
      );
    }

    it('renders completely', () => {
      expect(source.length).toBeGreaterThanOrEqual(100_000);
      const el = mount(source);
      expect(el.querySelectorAll('span.g')).toHaveLength(copies);
      expect(el.querySelectorAll('b, br, i')).toHaveLength(copies * 3);
      expectOnlyWhitelisted(el);
    });

    // An absolute budget cannot hold here: happy-dom alone is slow to parse
    // 100 KB on a slow ARM runner. So the walk is pinned as linear: input 4x
    // larger takes ~4x the time when linear and ~16x when quadratic, so a
    // bound of 8x leaves a 2x margin on both sides.
    it('builds its templates in linear time', { retry: 2 }, () => {
      const quarter = unit.repeat(Math.ceil(copies / 4));
      renderMarkup(quarter); // warm up both sizes
      renderMarkup(source);
      const small = fastest(() => renderMarkup(quarter));
      const large = fastest(() => renderMarkup(source));
      expect(large).toBeLessThanOrEqual(small * 8);
    });
  });
});

describe('markup vocabulary', () => {
  it('lists the colour, effect and t- classes', () => {
    expect(MARKUP_CLASSES).toEqual([
      'g',
      'c',
      'a',
      'r',
      'd',
      'w',
      'alarm',
      'blink',
      'ell',
      't-xs',
      't-s',
      't-m',
      't-l',
      't-xl',
      't-row',
      't-line',
      't-gap',
      't-track',
    ]);
  });
});
