import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SelectCardLogic, selectModel } from '../src/cards/select';
import { collectActions, ent, hass, mountCard } from './helpers';

class T extends SelectCardLogic {
  static override cardType = 'x-select';
  protected renderBody() {
    return html``;
  }
  choosing(id: string, option: string) {
    this.choose(id, option);
  }
}
customElements.define('x-select', T);

const ID = 'input_select.x';
const OPTS = ['low', 'high_speed', 'off'];
const st = (state: string, attrs: Record<string, unknown> = { options: OPTS }) => ({
  [ID]: ent(state, { friendly_name: 'Fan mode', ...attrs }, ID),
});
const mount = (cfg: Record<string, unknown> = {}, h = hass(st('high_speed'))) =>
  mountCard<T>('x-select', { entity: ID, ...cfg }, h);

afterEach(() => {
  document.body.replaceChildren();
});

describe('selectModel', () => {
  const model = (state: string, attrs?: Record<string, unknown>, cfg = {}) =>
    selectModel({ entity: ID, ...cfg }, st(state, attrs)[ID]);

  it('is null without an entity or its state', () => {
    expect(selectModel({}, undefined)).toBeNull();
    expect(selectModel({}, st('low')[ID])).toBeNull();
    expect(selectModel({ entity: ID }, undefined)).toBeNull();
  });

  it('follows attributes.options and marks the current one', () => {
    const m = model('high_speed')!;
    expect(m.options).toEqual([
      { value: 'low', text: 'low', current: false },
      { value: 'high_speed', text: 'high speed', current: true },
      { value: 'off', text: 'off', current: false },
    ]);
    expect(m).toMatchObject({ entityId: ID, state: 'high_speed', stateText: 'high speed' });
  });

  it('options config sets subset and order', () => {
    expect(
      model('low', undefined, { options: ['off', 'low'] })!.options.map((o) => o.value),
    ).toEqual(['off', 'low']);
    expect(model('low', undefined, { options: null })!.options).toHaveLength(3);
  });

  it('has no options when the options attribute is not a list', () => {
    for (const options of ['low,high', 3, { a: 1 }, null]) {
      expect(model('low', { options })!.options).toEqual([]);
    }
  });

  it('names it: config, friendly name, entity id', () => {
    expect(model('low')!.name).toBe('Fan mode');
    expect(model('low', undefined, { name: 'MODE' })!.name).toBe('MODE');
    expect(model('low', { friendly_name: undefined })!.name).toBe(ID);
  });

  it('dead for unavailable and unknown', () => {
    expect(model('unavailable')!.dead).toBe(true);
    expect(model('unknown')!.dead).toBe(true);
    expect(model('low')!.dead).toBe(false);
  });
});

describe('select card logic', () => {
  it('rejects a non-list options', () => {
    const c = new T();
    expect(() =>
      c.setConfig({ type: 'custom:x-select', entity: ID, options: 'low' } as never),
    ).toThrow('options must be a list');
  });

  it('choose calls select_option on the entity domain and fires no hass-action', async () => {
    const h = hass(st('high_speed'));
    const spy = vi.spyOn(h, 'callService');
    const c = await mount({}, h);
    const events = collectActions(c);
    c.choosing(ID, 'low');
    expect(spy).toHaveBeenCalledExactlyOnceWith('input_select', 'select_option', {
      entity_id: ID,
      option: 'low',
    });
    c.choosing('select.m', 'b');
    expect(spy).toHaveBeenLastCalledWith('select', 'select_option', {
      entity_id: 'select.m',
      option: 'b',
    });
    expect(events.length).toBe(0);
  });

  it('re-renders only for its own entity', async () => {
    const own = st('high_speed');
    const c = await mount({}, hass(own));
    const spy = vi.spyOn(c as unknown as { renderBody(): unknown }, 'renderBody');
    c.hass = hass({ ...own, 'sensor.z': ent('1', {}, 'sensor.z') });
    await c.updateComplete;
    expect(spy).not.toHaveBeenCalled();
    c.hass = hass({ ...st('low'), 'sensor.z': ent('1', {}, 'sensor.z') });
    await c.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('has a two-row card size and a full-width grid', async () => {
    const c = await mount();
    expect(c.getCardSize()).toBe(2);
    expect(c.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
  });

  it('editor: entity, name and min, with the YAML helper on entity', () => {
    const form = T.getConfigForm();
    expect(form.schema.map((f) => f.name)).toEqual(['entity', 'name', 'min']);
    expect(form.computeHelper?.({ name: 'entity' })).toBe(
      'Options are edited in YAML (use the code editor).',
    );
    expect(form.computeHelper?.({ name: 'min' })).toBeUndefined();
  });

  it('stub: first select or input_select, else select.example', () => {
    const h = hass({ 'light.k': ent('on', {}, 'light.k'), ...st('low') });
    expect(T.getStubConfig(h)).toEqual({ type: 'custom:x-select', entity: ID });
    expect(T.getStubConfig(hass({})).entity).toBe('select.example');
  });
});
