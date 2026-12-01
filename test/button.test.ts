import { html } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';

import { ButtonCardLogic } from '../src/cards/button';
import { collectActions, ent, hass, mountCard, pointer } from './helpers';

class T extends ButtonCardLogic {
  static override cardType = 'x-button';
  protected renderBody() {
    return html`<span class="name">${this.config.name}</span>`;
  }
  get isLit() {
    return this.lit;
  }
  get isSmall() {
    return this.small;
  }
}
customElements.define('x-button', T);

const light = (state: string) => hass({ 'light.a': ent(state, {}, 'light.a') });
const mount = (cfg: Record<string, unknown>, h = light('off')) =>
  mountCard<T>('x-button', { name: 'Lamp', ...cfg }, h);
const haCard = (c: T) => c.shadowRoot!.querySelector('ha-card')!;

afterEach(() => {
  document.body.replaceChildren();
});

describe('button card logic', () => {
  it('is lit while the entity is on', async () => {
    expect((await mount({ entity: 'light.a' }, light('on'))).isLit).toBe(true);
    expect((await mount({ entity: 'light.a' }, light('off'))).isLit).toBe(false);
    expect((await mount({})).isLit).toBe(false);
  });

  it('small uses the stacked grid size, large is the default', async () => {
    const small = await mount({ size: 'small' });
    expect(small.isSmall).toBe(true);
    expect(small.getGridOptions()).toEqual({ columns: 3, rows: 2 });
    const large = await mount({});
    expect(large.isSmall).toBe(false);
    expect(large.getGridOptions()).toEqual({ columns: 6, rows: 1 });
  });

  it('defaults tap to toggle with an entity, none without', async () => {
    const withEntity = await mount({ entity: 'light.a' });
    const events = collectActions(withEntity);
    pointer(haCard(withEntity), 'pointerdown');
    pointer(haCard(withEntity), 'pointerup');
    expect(events).toHaveLength(1);
    expect(events[0].detail.config.tap_action).toEqual({ action: 'toggle' });
    const bare = await mount({});
    const none = collectActions(bare);
    pointer(haCard(bare), 'pointerdown');
    pointer(haCard(bare), 'pointerup');
    expect(none).toHaveLength(0);
  });

  it('editor offers icon_color and size', () => {
    const names = T.getConfigForm().schema.map((f) => f.name);
    expect(names).toContain('icon_color');
    expect(names).toContain('size');
  });

  it('stub: first light, switch or input_boolean; type follows cardType', () => {
    const h = hass({ 'sensor.s': ent('1', {}, 'sensor.s'), 'switch.k': ent('on', {}, 'switch.k') });
    expect(T.getStubConfig(h)).toEqual({
      type: 'custom:x-button',
      name: 'Button',
      entity: 'switch.k',
    });
    expect(T.getStubConfig(hass({}))).toEqual({ type: 'custom:x-button', name: 'Button' });
  });
});
