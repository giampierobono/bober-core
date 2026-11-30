import { html, nothing, type TemplateResult } from 'lit';

/** Classes a markup string may use: the colour and effect classes and the `t-`
 *  size and layout classes, styled by the card set. Every other class is dropped. */
export const MARKUP_CLASSES: readonly string[] = [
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
];

/** Nesting deeper than this is flattened to its text, so a hostile string
 *  cannot grow the render recursion without bound. */
export const MARKUP_MAX_DEPTH = 32;

/** Editor help for a markup option (a panel's `source` and `body`, a clock's `body`). */
export const MARKUP_HELP =
  'Text or a template. Markup: span, b, i, div, br, small with the classes g c a r d w alarm blink ell t-xs t-s t-m t-l t-xl t-row t-line t-gap t-track.';

const ALLOWED_CLASSES = new Set(MARKUP_CLASSES);
const XHTML_NS = 'http://www.w3.org/1999/xhtml';

type Part = TemplateResult | string;
type Cls = string | typeof nothing;

/** One fixed template per allowed tag: no dynamic tag names, only `class` bound.
 *  A Map, so a tag named like an Object.prototype member (`constructor`) is unknown. */
const TAGS = new Map<string, (cls: Cls, kids: Part[]) => TemplateResult>([
  ['span', (cls, kids) => html`<span class=${cls}>${kids}</span>`],
  ['b', (cls, kids) => html`<b class=${cls}>${kids}</b>`],
  ['i', (cls, kids) => html`<i class=${cls}>${kids}</i>`],
  ['div', (cls, kids) => html`<div class=${cls}>${kids}</div>`],
  ['small', (cls, kids) => html`<small class=${cls}>${kids}</small>`],
  ['br', (cls) => html`<br class=${cls} />`],
]);

/** Raw-text and inert containers whose text is dropped too (DOMPurify convention). */
const DROPPED = new Set(['script', 'style', 'template', 'noscript']);

function filterClass(el: Element): Cls {
  const tokens = (el.getAttribute('class') ?? '')
    .split(/[\t\n\f\r ]+/)
    .filter((t) => ALLOWED_CLASSES.has(t));
  return tokens.length ? [...new Set(tokens)].join(' ') : nothing;
}

/** The text of a subtree (text nodes only, no comments), walked without recursion. */
function textOf(root: Node): string {
  let text = '';
  const stack: Node[] = [root];
  for (let node = stack.pop(); node; node = stack.pop()) {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.nodeValue ?? '';
    } else if (node.nodeType === Node.ELEMENT_NODE && !isDropped(node as Element)) {
      const kids = node.childNodes;
      for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
    }
  }
  return text;
}

/** script and style lose their text in every namespace (svg and math have both too);
 *  template and noscript only in XHTML. */
export function isDropped(el: Element): boolean {
  if (el.localName === 'script' || el.localName === 'style') return true;
  return el.namespaceURI === XHTML_NS && DROPPED.has(el.localName);
}

function convertChildren(parent: Node, depth: number): Part[] {
  const parts: Part[] = [];
  parent.childNodes.forEach((child) => {
    const part = convert(child, depth);
    if (part !== '') parts.push(part);
  });
  return parts;
}

function convert(node: Node, depth: number): Part {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue ?? '';
  // Comments, processing instructions and anything else that is not an element.
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node as Element;
  const build = el.namespaceURI === XHTML_NS ? TAGS.get(el.localName) : undefined;
  // Unknown tags (a, img, svg, ...) and over-deep nesting keep their text only;
  // script, style, template and noscript lose it as well (textOf skips them).
  if (!build || depth >= MARKUP_MAX_DEPTH) return textOf(el);
  return build(filterClass(el), convertChildren(el, depth + 1));
}

/**
 * Renders free-form markup (e.g. a template result) through a whitelist: the
 * tags `span b i div br small`, the attribute `class` limited to
 * `MARKUP_CLASSES`; script, style, template and noscript are dropped with
 * their text; everything else keeps only its text. The output is built
 * from Lit templates, so text is always text and no parsed node reaches the
 * live DOM.
 */
export function renderMarkup(source: string): TemplateResult {
  const parser = document.createElement('template');
  // The one allowed innerHTML: a <template>'s content is an inert fragment, so
  // parsing runs no script and loads no resource. Only its nodes are read; they
  // are rebuilt as Lit templates and never attached to the document.
  // eslint-disable-next-line no-restricted-syntax -- inert <template> parse, see above
  parser.innerHTML = source;
  return html`${convertChildren(parser.content, 0)}`;
}
