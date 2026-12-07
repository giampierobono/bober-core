import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type BoberPanelConfig,
  CONFIG_KEYS,
  type ConfigKeysComplete,
  PanelCardLogic,
} from '../src/cards/panel';
import type { HassConnection, HomeAssistant } from '../src/types';
import { ent, flush, hass, mountCard } from './helpers';

class T extends PanelCardLogic {
  static override cardType = 'x-panel';
  protected renderBody() {
    return html``;
  }
}
customElements.define('x-panel', T);

const mount = (config: Partial<BoberPanelConfig>, h: HomeAssistant = hass({})) =>
  mountCard<T>('x-panel', config, h);

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

type Callback = (msg: unknown) => void;

/** A mocked `hass.connection`: one callback per subscribed template. */
function mockConnection() {
  const subs = new Map<string, Callback>();
  const subscribe = vi.fn((cb: Callback, msg: Record<string, unknown>) => {
    subs.set(msg.template as string, cb);
    return Promise.resolve(() => Promise.resolve());
  });
  const connection = { subscribeMessage: subscribe } as unknown as HassConnection;
  return { connection, subs, subscribe };
}

describe('PanelCardLogic', () => {
  it('opens no subscription for plain text', async () => {
    const { connection, subscribe } = mockConnection();
    await mount({ title: 'T', source: 'S', body: 'plain' }, hass({}, { connection }));
    await flush();
    expect(subscribe).not.toHaveBeenCalled();
  });
  it('opens one subscription per templated field and none on a hass update', async () => {
    const { connection, subscribe } = mockConnection();
    const card = await mount(
      { title: '{{ 1 }}', source: '{{ 2 }}', body: '{{ 3 }}', entity: 'sensor.x' },
      hass({ 'sensor.x': ent('1') }, { connection }),
    );
    await flush();
    expect(subscribe).toHaveBeenCalledTimes(3);
    // A watched entity change, so the update really runs the controllers.
    const spy = vi.spyOn(card as unknown as { renderBody: () => unknown }, 'renderBody');
    card.hass = hass({ 'sensor.x': ent('2') }, { connection });
    await card.updateComplete;
    await flush();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(subscribe).toHaveBeenCalledTimes(3);
  });
  it('unsubscribes all three templates on disconnect', async () => {
    const unsub = vi.fn(() => Promise.resolve());
    const subscribe = vi.fn(() => Promise.resolve(unsub));
    const connection = { subscribeMessage: subscribe } as unknown as HassConnection;
    const card = await mount(
      { title: '{{ 1 }}', source: '{{ 2 }}', body: '{{ 3 }}' },
      hass({}, { connection }),
    );
    await flush();
    expect(subscribe).toHaveBeenCalledTimes(3);
    card.remove();
    await flush();
    expect(unsub).toHaveBeenCalledTimes(3);
  });
  it('re-subscribes all three templates when reconnected', async () => {
    const unsub = vi.fn(() => Promise.resolve());
    const subscribe = vi.fn(() => Promise.resolve(unsub));
    const connection = { subscribeMessage: subscribe } as unknown as HassConnection;
    const card = await mount(
      { title: '{{ 1 }}', source: '{{ 2 }}', body: '{{ 3 }}' },
      hass({}, { connection }),
    );
    await flush();
    card.remove();
    await flush();
    document.body.appendChild(card);
    await card.updateComplete;
    await flush();
    expect(subscribe).toHaveBeenCalledTimes(6);
  });
  it('swaps the body subscription when setConfig changes the body template', async () => {
    const unsubs = new Map<string, ReturnType<typeof vi.fn>>();
    const subscribe = vi.fn((_cb: Callback, msg: Record<string, unknown>) => {
      const unsub = vi.fn(() => Promise.resolve());
      unsubs.set(msg.template as string, unsub);
      return Promise.resolve(unsub);
    });
    const connection = { subscribeMessage: subscribe } as unknown as HassConnection;
    const card = await mount({ title: 'T', body: '{{ "old" }}' }, hass({}, { connection }));
    await flush();
    expect(subscribe).toHaveBeenCalledTimes(1);
    card.setConfig({ type: 'x-panel', title: 'T', body: '{{ "new" }}' });
    await card.updateComplete;
    await flush();
    expect(unsubs.get('{{ "old" }}')).toHaveBeenCalledTimes(1);
    expect(subscribe).toHaveBeenCalledTimes(2);
    expect(subscribe.mock.calls[1][1]).toMatchObject({ template: '{{ "new" }}' });
    expect(unsubs.get('{{ "new" }}')).not.toHaveBeenCalled();
  });
  it('rejects an empty panel and an unknown size with readable errors', () => {
    const card = new T();
    const set = (cfg: object) => () => {
      card.setConfig({ type: 'x-panel', ...cfg });
    };
    expect(set({})).toThrow('x-panel: set at least one of title, source, body');
    expect(set({ title: '', source: null, body: '' })).toThrow(
      'x-panel: set at least one of title, source, body',
    );
    expect(set({ title: 'T', size: 'xl' })).toThrow(
      'x-panel: size must be one of s, m, l (got "xl")',
    );
    expect(set({ title: 'T', size: null })).not.toThrow();
    expect(set({ source: 'S' })).not.toThrow();
  });
  it('watches entity when set; unrelated entities do not re-render', async () => {
    const h = hass({ 'sensor.x': ent('1'), 'sensor.y': ent('1', {}, 'sensor.y') });
    const card = await mount({ title: 'T', entity: 'sensor.x' }, h);
    const spy = vi.spyOn(card as unknown as { renderBody: () => unknown }, 'renderBody');
    card.hass = hass({ ...h.states, 'sensor.y': ent('2', {}, 'sensor.y') });
    await card.updateComplete;
    expect(spy).not.toHaveBeenCalled();
    card.hass = hass({ ...h.states, 'sensor.x': ent('2') });
    await card.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
    const bare = await mount({ title: 'T' }, h);
    const bareSpy = vi.spyOn(bare as unknown as { renderBody: () => unknown }, 'renderBody');
    bare.hass = hass({ ...h.states, 'sensor.x': ent('3') });
    await bare.updateComplete;
    expect(bareSpy).not.toHaveBeenCalled();
  });
  it('exposes sizes', async () => {
    const card = await mount({ title: 'T' });
    expect(card.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
    expect(card.getCardSize()).toBe(1);
    const tall = await mount({ title: 'T', body: 'b' });
    expect(tall.getCardSize()).toBe(3);
  });
});

describe('iconModel', () => {
  it('is null without an icon and for an empty icon', async () => {
    expect((await mount({ title: 'T' })).iconModel()).toBeNull();
    expect((await mount({ title: 'T', icon: '' })).iconModel()).toBeNull();
  });
  it('resolves a plain icon with defaults', async () => {
    const card = await mount({ title: 'T', icon: 'mdi:weather-sunny' });
    expect(card.iconModel()).toEqual({ icon: 'mdi:weather-sunny', color: '', anim: '' });
  });
  it('keeps plain colour and animation and drops an unknown animation', async () => {
    const ok = await mount({ title: 'T', icon: 'mdi:x', icon_color: 'red', icon_anim: 'spin' });
    expect(ok.iconModel()).toEqual({ icon: 'mdi:x', color: 'red', anim: 'spin' });
    const bad = await mount({
      title: 'T',
      icon: 'mdi:x',
      icon_anim: 'wobble' as unknown as 'spin',
    });
    expect(bad.iconModel()?.anim).toBe('');
  });
  it('resolves templated icon, colour and animation live', async () => {
    const { connection, subs } = mockConnection();
    const card = await mount(
      {
        title: 'T',
        icon: '{{ i }}',
        icon_color: '{{ c }}',
        icon_anim: '{{ a }}' as unknown as 'spin',
      },
      hass({}, { connection }),
    );
    await flush();
    expect(card.iconModel()).toBeNull();
    const send = (tpl: string, result: string) => subs.get(tpl)!({ result });
    send('{{ i }}', ' mdi:weather-rainy ');
    send('{{ c }}', 'blue');
    send('{{ a }}', 'pulse');
    await card.updateComplete;
    expect(card.iconModel()).toEqual({ icon: 'mdi:weather-rainy', color: 'blue', anim: 'pulse' });
    send('{{ a }}', 'wobble');
    expect(card.iconModel()?.anim).toBe('');
    send('{{ i }}', '');
    expect(card.iconModel()).toBeNull();
  });
  it('still requires one of title, source, body', () => {
    const card = new T();
    expect(() => {
      card.setConfig({ type: 'x-panel', icon: 'mdi:x' });
    }).toThrow('x-panel: set at least one of title, source, body');
  });
});

describe('config keys', () => {
  it('list the icon options and stay complete', () => {
    const complete: ConfigKeysComplete = true;
    expect(complete).toBe(true);
    expect(CONFIG_KEYS).toEqual(expect.arrayContaining(['icon', 'icon_color', 'icon_anim']));
  });
});

describe('editor', () => {
  it('edits title, source, body, icon, entity, size and the actions', () => {
    const schema = T.getConfigForm().schema;
    expect(schema.map((f) => f.name)).toEqual([
      'title',
      'source',
      'body',
      'icon',
      'icon_color',
      'icon_anim',
      'entity',
      'size',
      'tap_action',
      'hold_action',
    ]);
    const field = (name: string) => schema.find((f) => f.name === name)!.selector;
    expect(field('title')).toEqual({ text: {} });
    expect(field('source')).toEqual({ text: { multiline: true } });
    expect(field('body')).toEqual({ text: { multiline: true } });
    expect(field('size')).toEqual({ select: { mode: 'dropdown', options: ['s', 'm', 'l'] } });
    expect(field('icon')).toEqual({ icon: {} });
    expect(field('icon_color')).toEqual({ text: {} });
    expect(field('icon_anim')).toEqual({
      select: { mode: 'dropdown', options: ['spin', 'float', 'pulse'] },
    });
    expect(field('hold_action')).toEqual({ ui_action: {} });
    const form = T.getConfigForm();
    for (const name of ['source', 'body']) {
      expect(form.computeHelper!({ name })).toContain(
        't-xs t-s t-m t-l t-xl t-row t-line t-gap t-track',
      );
    }
    expect(form.computeHelper!({ name: 'title' })).toBeUndefined();
  });
  it('stubs a titled panel with a body', () => {
    expect(T.getStubConfig()).toEqual({
      type: 'custom:x-panel',
      title: 'PANEL',
      body: 'hello',
    });
  });
});
