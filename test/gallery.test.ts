import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GalleryCardLogic, type GalleryImage, galleryShotModel } from '../src/cards/gallery';
import { ent, hass, mountCard } from './helpers';

class T extends GalleryCardLogic {
  static override cardType = 'x-gallery';
  protected renderBody() {
    return html``;
  }
  shot(im: GalleryImage) {
    return this.shotModel(im);
  }
  fail(src: string) {
    this.pictureFailed(src);
  }
  open(im: GalleryImage) {
    this.openImage(im);
  }
}
customElements.define('x-gallery', T);

const A = 'image.a';
const B = 'image.b';
const IMAGES = [
  { entity: A, label: 'visit' },
  { entity: B, label: '' },
];

const states = () => ({
  [A]: ent('2026-11-29T11:55:00Z', { entity_picture: '/api/image_proxy/image.a?token=1' }, A),
  [B]: ent('2026-11-29T09:00:00Z', {}, B),
});
const mount = (cfg: Record<string, unknown> = {}) =>
  mountCard<T>('x-gallery', { images: IMAGES, ...cfg }, hass(states()));

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('galleryShotModel', () => {
  it('gives the picture URL, the label or entity id, and the raw state', () => {
    const s = states();
    expect(galleryShotModel(IMAGES[0], s[A], new Set())).toEqual({
      src: '/api/image_proxy/image.a?token=1',
      label: 'visit',
      updated: '2026-11-29T11:55:00Z',
    });
    expect(galleryShotModel(IMAGES[1], s[B], new Set())).toEqual({
      src: undefined,
      label: B,
      updated: '2026-11-29T09:00:00Z',
    });
    expect(galleryShotModel({ entity: A }, undefined, new Set())).toEqual({
      src: undefined,
      label: A,
      updated: undefined,
    });
  });
  it('has no src for a failed URL, an empty one or a non-string one', () => {
    const s = states();
    expect(
      galleryShotModel(IMAGES[0], s[A], new Set([s[A].attributes.entity_picture as string])).src,
    ).toBeUndefined();
    expect(
      galleryShotModel(IMAGES[0], ent('x', { entity_picture: '' }, A), new Set()).src,
    ).toBeUndefined();
    expect(
      galleryShotModel(IMAGES[0], ent('x', { entity_picture: 3 }, A), new Set()).src,
    ).toBeUndefined();
  });
});

describe('GalleryCardLogic', () => {
  it('hides a failed picture and shows it again for a new URL', async () => {
    const c = await mount();
    const spy = vi.spyOn(c as unknown as { renderBody(): unknown }, 'renderBody');
    c.fail('/api/image_proxy/image.a?token=1');
    await c.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
    expect(c.shot(IMAGES[0]).src).toBeUndefined();
    c.hass = hass({
      ...states(),
      [A]: ent('2026-11-29T11:55:00Z', { entity_picture: '/new.jpg' }, A),
    });
    await c.updateComplete;
    expect(c.shot(IMAGES[0]).src).toBe('/new.jpg');
  });

  it('opens the more-info dialog of an image', async () => {
    const c = await mount();
    const infos: string[] = [];
    c.addEventListener('hass-more-info', (e) =>
      infos.push((e as CustomEvent<{ entityId: string }>).detail.entityId),
    );
    c.open(IMAGES[1]);
    expect(infos).toEqual([B]);
  });

  it('has a card size that grows with the images', async () => {
    expect((await mount()).getCardSize()).toBe(3);
    const c = await mount({ images: [1, 2, 3, 4].map((i) => ({ entity: `image.i${i}` })) });
    expect(c.getCardSize()).toBe(5);
    expect(c.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
  });

  it('ticks every 30 s and watches every image', async () => {
    const c = await mount();
    const p = c as unknown as { tickMs(): number; watchedEntities(): string[] };
    expect(p.tickMs()).toBe(30000);
    expect(p.watchedEntities()).toEqual([A, B]);
  });

  it('re-renders only for image entities', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const c = await mount();
    const spy = vi.spyOn(c as unknown as { renderBody(): unknown }, 'renderBody');
    const same = c.hass!.states;
    c.hass = hass({ ...same, 'sensor.other': ent('1', {}, 'sensor.other') });
    await c.updateComplete;
    expect(spy).toHaveBeenCalledTimes(0);
    c.hass = hass({ ...same, [B]: ent('2026-11-29T11:00:00Z', {}, B) });
    await c.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('validates images', () => {
    const card = new T();
    expect(() => card.setConfig({ type: 'x-gallery' } as never)).toThrow(/images/);
    expect(() => card.setConfig({ type: 'x-gallery', images: 'x' } as never)).toThrow(/images/);
    expect(() => card.setConfig({ type: 'x-gallery', images: [null] } as never)).toThrow(/entity/);
    expect(() => card.setConfig({ type: 'x-gallery', images: [] })).not.toThrow();
  });

  it('has an editor schema and a stub config', () => {
    const form = T.getConfigForm();
    expect(form.schema.map((f) => f.name)).toEqual(['title', 'min']);
    expect(form.computeHelper?.({ name: 'title' })).toMatch(/YAML/);
    expect(form.computeHelper?.({ name: 'min' })).toBeUndefined();
    const stub = T.getStubConfig(
      hass({ 'light.k': ent('on', {}, 'light.k'), 'image.i': ent('x', {}, 'image.i') }),
    );
    expect(stub).toMatchObject({
      type: 'custom:x-gallery',
      images: [{ entity: 'image.i' }],
    });
    expect(T.getStubConfig(hass({}))).toMatchObject({
      images: [{ entity: 'image.example' }],
    });
  });
});
