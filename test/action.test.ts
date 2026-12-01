import { html } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';

import { ActionCardLogic } from '../src/cards/action';
import { ent, hass, mountCard } from './helpers';

class T extends ActionCardLogic {
  static override cardType = 'x-action';
  protected renderBody() {
    return html``;
  }
}
customElements.define('x-action', T);

afterEach(() => {
  document.body.replaceChildren();
});

describe('action card logic', () => {
  it('throws without tap_action', () => {
    const el = new T();
    expect(() => el.setConfig({ type: 'custom:x-action', name: 'X' } as never)).toThrow(
      'tap_action is required',
    );
  });

  it('has a compact grid size', async () => {
    const card = await mountCard<T>(
      'x-action',
      { name: 'X', tap_action: { action: 'none' } },
      hass({}),
    );
    expect(card.getGridOptions()).toEqual({ columns: 6, rows: 1 });
  });

  it('editor offers the fields, including the icon colour', () => {
    expect(T.getConfigForm().schema.map((f) => f.name)).toEqual([
      'name',
      'icon',
      'icon_color',
      'entity',
      'tap_action',
      'hold_action',
    ]);
  });

  it('stub: more-info on the first entity, none without one; type follows cardType', () => {
    const withEntity = T.getStubConfig(hass({ 'light.a': ent('on', {}, 'light.a') }));
    expect(withEntity).toMatchObject({
      type: 'custom:x-action',
      tap_action: { action: 'more-info' },
      entity: 'light.a',
    });
    expect(T.getStubConfig(hass({}))).toMatchObject({ tap_action: { action: 'none' } });
  });
});
