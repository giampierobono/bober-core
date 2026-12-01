import { html } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CameraCardLogic, cameraLive, cameraModel, type CameraPtz } from '../src/cards/camera';
import type { HomeAssistant } from '../src/types';
import { ent, hass, mountCard, root } from './helpers';

/** Places the stream card like a card set does, and exposes the protected hooks. */
class T extends CameraCardLogic {
  static override cardType = 'x-camera';
  protected renderBody() {
    return html`<div class="cam">${this.inner ?? html`<div class="placeholder"></div>`}</div>`;
  }
  button(key: keyof CameraPtz) {
    return this.ptzButton(key);
  }
  press(id: string) {
    this.pressPtz(id);
  }
  overlay() {
    return this.model();
  }
}
customElements.define('x-camera', T);

/** With a card-mod style for the inner card. */
class TMod extends T {
  static override cardType = 'x-camera-mod';
  protected override innerCardMod() {
    return 'ha-card { color: inherit; }';
  }
}
customElements.define('x-camera-mod', TMod);

/** Stand-in for hui-picture-entity-card: records its config and every `hass` set. */
class FakePictureCard extends HTMLElement {
  config: Record<string, unknown> = {};
  hassSets: (HomeAssistant | undefined)[] = [];
  set hass(h: HomeAssistant | undefined) {
    this.hassSets.push(h);
  }
}
customElements.define('fake-picture-card', FakePictureCard);

const CAM = 'camera.example_1';
const PTZ = {
  left: 'button.pan_left',
  right: 'button.pan_right',
  up: 'input_button.tilt_up',
  down: 'button.tilt_down',
};

let created: FakePictureCard[] = [];
const createCardElement = vi.fn((config: Record<string, unknown>) => {
  const el = new FakePictureCard();
  el.config = config;
  created.push(el);
  return el;
});

type HelperWindow = Window & { loadCardHelpers?: unknown };

beforeEach(() => {
  created = [];
  createCardElement.mockClear();
  (window as HelperWindow).loadCardHelpers = () => Promise.resolve({ createCardElement });
});

afterEach(() => {
  document.body.replaceChildren();
  delete (window as HelperWindow).loadCardHelpers;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const states = (camState: string | null, extra: Record<string, string> = {}) => {
  const s: Record<string, ReturnType<typeof ent>> = {};
  if (camState !== null) s[CAM] = ent(camState, { friendly_name: 'Example live' }, CAM);
  for (const id of Object.values(PTZ)) s[id] = ent('unknown', {}, id);
  for (const [id, v] of Object.entries(extra)) s[id] = ent(v, {}, id);
  return s;
};

const last = <L>(l: L[]): L | undefined => l[l.length - 1];

/** Waits for the async inner card creation and the render it triggers. */
async function settle(c: T): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await Promise.resolve();
    await c.updateComplete;
  }
}

async function mount(
  config: Record<string, unknown> = {},
  camState: string | null = 'streaming',
  tag = 'x-camera',
) {
  const h = hass(states(camState));
  const c = await mountCard<T>(tag, { entity: CAM, ...config }, h);
  await settle(c);
  return c;
}

describe('cameraLive', () => {
  it('is true for streaming, recording and idle (a working camera that is not streaming)', () => {
    expect(cameraLive('streaming')).toBe(true);
    expect(cameraLive('recording')).toBe(true);
    expect(cameraLive('idle')).toBe(true);
  });
  it('is false for dead states and a missing state', () => {
    for (const s of ['unavailable', 'unknown', 'off', undefined]) {
      expect(cameraLive(s)).toBe(false);
    }
  });
});

describe('cameraModel', () => {
  it('is live with the raw state and the friendly name', () => {
    expect(cameraModel(ent('streaming', { friendly_name: 'Front' }, CAM), CAM)).toEqual({
      live: true,
      state: 'streaming',
      name: 'Front',
    });
    expect(cameraModel(ent('idle', {}, CAM), CAM)).toEqual({
      live: true,
      state: 'idle',
      name: CAM,
    });
  });
  it('is not live for a dead state, and unavailable for a missing entity', () => {
    expect(cameraModel(ent('off', { friendly_name: '' }, CAM), CAM)).toEqual({
      live: false,
      state: 'off',
      name: CAM,
    });
    expect(cameraModel(undefined, CAM)).toEqual({ live: false, state: 'unavailable', name: CAM });
  });
});

describe('CameraCardLogic', () => {
  it('creates the picture-entity card once with the stream options', async () => {
    const c = await mount({ aspect: '4x3' });
    expect(createCardElement).toHaveBeenCalledTimes(1);
    expect(created[0].config).toEqual({
      type: 'picture-entity',
      entity: CAM,
      camera_view: 'live',
      show_name: false,
      show_state: false,
      aspect_ratio: '4x3',
      tap_action: { action: 'more-info' },
    });
    expect(root(c).querySelector('.cam')!.contains(created[0])).toBe(true);
    expect(last(created[0].hassSets)).toBe(c.hass);
    expect(c.overlay()).toEqual({ live: true, state: 'streaming', name: 'Example live' });
  });

  it('defaults the aspect to 16x9 and adds the card set card-mod style', async () => {
    await mount({}, 'streaming', 'x-camera-mod');
    expect(created[0].config.aspect_ratio).toBe('16x9');
    expect(created[0].config.card_mod).toEqual({ style: 'ha-card { color: inherit; }' });
  });

  it('gives each pad direction its entity and disables a missing or unavailable one', async () => {
    const c = await mount({ ptz: { left: PTZ.left, up: PTZ.up, down: 'button.gone' } });
    c.hass = hass({ ...states('streaming', { [PTZ.up]: 'unavailable' }) });
    await c.updateComplete;
    expect(c.button('left')).toEqual({ id: PTZ.left, disabled: false });
    expect(c.button('up')).toEqual({ id: PTZ.up, disabled: true });
    expect(c.button('down')).toEqual({ id: 'button.gone', disabled: true });
    expect(c.button('right')).toBeNull();
    const none = await mount();
    expect(none.button('left')).toBeNull();
  });

  it('presses input_button and button entities in their own domain', async () => {
    const c = await mount({ ptz: PTZ });
    const call = vi.spyOn(c.hass!, 'callService');
    c.press(PTZ.up);
    c.press(PTZ.left);
    expect(call.mock.calls).toEqual([
      ['input_button', 'press', { entity_id: PTZ.up }],
      ['button', 'press', { entity_id: PTZ.left }],
    ]);
  });

  it('has a grid size that grows with the pad', async () => {
    expect((await mount()).getCardSize()).toBe(5);
    const c = await mount({ ptz: PTZ });
    expect(c.getCardSize()).toBe(6);
    expect(c.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
  });

  it('keeps the same inner card across hass updates and clock ticks, only setting its hass', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const c = await mount({ ptz: PTZ });
    const inner = created[0];
    const before = inner.hassSets.length;
    for (let i = 0; i < 10; i++) {
      // Alternate a watched change (re-renders) with an unrelated one (no render).
      const prev = c.hass!.states;
      const h =
        i % 2
          ? hass({ ...prev, [CAM]: ent(i % 4 === 1 ? 'idle' : 'streaming', {}, CAM) })
          : hass({ ...prev, 'sensor.other': ent(String(i), {}, 'sensor.other') });
      c.hass = h;
      await c.updateComplete;
      expect(last(inner.hassSets)).toBe(h);
      vi.advanceTimersByTime(1000);
      await c.updateComplete;
    }
    expect(createCardElement).toHaveBeenCalledTimes(1);
    expect(inner.hassSets.length - before).toBe(10);
    expect(root(c).querySelector('fake-picture-card')).toBe(inner);
    expect(inner.isConnected).toBe(true);
  });

  it('recreates the inner card only when entity or aspect change', async () => {
    const c = await mount();
    c.setConfig({ type: 'x-camera', entity: CAM, label: 'X' });
    await settle(c);
    expect(createCardElement).toHaveBeenCalledTimes(1);
    c.setConfig({ type: 'x-camera', entity: CAM, aspect: '1x1' });
    await settle(c);
    expect(createCardElement).toHaveBeenCalledTimes(2);
    expect(root(c).querySelector('fake-picture-card')).toBe(created[1]);
    expect(created[1].config.aspect_ratio).toBe('1x1');
    c.hass = hass({ ...states('streaming'), 'camera.other': ent('streaming', {}, 'camera.other') });
    c.setConfig({ type: 'x-camera', entity: 'camera.other', aspect: '1x1' });
    await settle(c);
    expect(createCardElement).toHaveBeenCalledTimes(3);
    expect(created[2].config.entity).toBe('camera.other');
    expect(root(c).querySelectorAll('fake-picture-card').length).toBe(1);
  });

  it('creates no stream card for an offline camera', async () => {
    for (const st of ['unavailable', 'unknown', 'off']) {
      const c = await mount({}, st);
      expect(root(c).querySelector('fake-picture-card')).toBeNull();
      expect(root(c).querySelector('.cam .placeholder')).not.toBeNull();
    }
    const missing = await mount({}, null);
    expect(root(missing).querySelector('fake-picture-card')).toBeNull();
    expect(createCardElement).not.toHaveBeenCalled();
  });

  it('removes the stream card when the camera goes offline and recreates it when it is back', async () => {
    const c = await mount();
    expect(root(c).querySelector('fake-picture-card')).toBe(created[0]);
    c.hass = hass(states('unavailable'));
    await settle(c);
    expect(root(c).querySelector('fake-picture-card')).toBeNull();
    expect(root(c).querySelector('.cam .placeholder')).not.toBeNull();
    expect(createCardElement).toHaveBeenCalledTimes(1);
    c.hass = hass(states('streaming'));
    await settle(c);
    expect(createCardElement).toHaveBeenCalledTimes(2);
    expect(root(c).querySelector('fake-picture-card')).toBe(created[1]);
  });

  it('a camera that goes offline while the stream card loads gets none', async () => {
    let resolve: (v: unknown) => void = () => undefined;
    (window as HelperWindow).loadCardHelpers = () =>
      new Promise((r) => {
        resolve = r as (v: unknown) => void;
      });
    const c = await mountCard<T>('x-camera', { entity: CAM }, hass(states('streaming')));
    c.hass = hass(states('unavailable'));
    await c.updateComplete;
    resolve({ createCardElement });
    await settle(c);
    expect(root(c).querySelector('fake-picture-card')).toBeNull();
  });

  it('keeps the placeholder when loadCardHelpers rejects', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    (window as HelperWindow).loadCardHelpers = () => Promise.reject(new Error('boom'));
    const c = await mount();
    expect(root(c).querySelector('.cam .placeholder')).not.toBeNull();
  });

  it('does not retry a rejected loader on clock ticks, only when entity or aspect change', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const load = vi.fn(() => Promise.reject(new Error('boom')));
    (window as HelperWindow).loadCardHelpers = load;
    const c = await mount();
    for (let i = 0; i < 3; i++) {
      vi.advanceTimersByTime(1000);
      await settle(c);
    }
    expect(load).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
    c.setConfig({ type: 'x-camera', entity: CAM, aspect: '4x3' });
    await settle(c);
    expect(load).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('watches the camera and the PTZ entities, and re-renders only for them', async () => {
    // The 1 s HUD clock must not tick into the render count.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const c = await mount({ ptz: PTZ });
    const watched = (c as unknown as { watchedEntities(): string[] }).watchedEntities();
    expect(watched).toEqual([CAM, PTZ.left, PTZ.right, PTZ.up, PTZ.down]);
    const spy = vi.spyOn(c as unknown as { renderBody(): unknown }, 'renderBody');
    const same = c.hass!.states;
    c.hass = hass({ ...same, 'sensor.other': ent('1', {}, 'sensor.other') });
    await c.updateComplete;
    expect(spy).toHaveBeenCalledTimes(0);
    c.hass = hass({ ...same, [PTZ.up]: ent('unavailable', {}, PTZ.up) });
    await c.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('validates entity and ptz', () => {
    const card = new T();
    expect(() => card.setConfig({ type: 'x-camera' } as never)).toThrow(/entity/);
    expect(() => card.setConfig({ type: 'x-camera', entity: CAM, ptz: ['x'] } as never)).toThrow(
      /ptz/,
    );
    expect(() => card.setConfig({ type: 'x-camera', entity: CAM, ptz: 'x' } as never)).toThrow(
      /ptz/,
    );
    expect(() => card.setConfig({ type: 'x-camera', entity: CAM, ptz: null })).not.toThrow();
  });

  it('has an editor schema and a stub config', () => {
    const form = T.getConfigForm();
    expect(form.schema.map((f) => f.name)).toEqual(['entity', 'label', 'aspect']);
    expect(form.computeHelper?.({ name: 'entity' })).toMatch(/YAML/);
    expect(form.computeHelper?.({ name: 'label' })).toBeUndefined();
    const stub = T.getStubConfig(
      hass({ 'light.k': ent('on', {}, 'light.k'), 'camera.c': ent('idle', {}, 'camera.c') }),
    );
    expect(stub).toMatchObject({ type: 'custom:x-camera', entity: 'camera.c' });
    expect(T.getStubConfig(hass({ 'light.k': ent('on', {}, 'light.k') }))).toMatchObject({
      entity: 'camera.example',
    });
  });
});
