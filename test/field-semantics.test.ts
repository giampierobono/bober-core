import { html, type TemplateResult } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';

import { ClockCardLogic } from '../src/cards/clock';
import { ent, hass, mountCard } from './helpers';

/**
 * The core ships TS source, and a consumer's bundler compiles it with whatever
 * class-field semantics it picks (inside `node_modules` the core's tsconfig is
 * usually ignored). `npm test` runs this file with the core's tsconfig
 * (`useDefineForClassFields: false`); `vitest.define-fields.config.ts` runs the
 * whole suite again with `useDefineForClassFields: true` and no
 * `experimentalDecorators`. `BOBER_FIELDS` names the semantics a run expects.
 */
const expected = process.env.BOBER_FIELDS ?? 'set';

const hasOwn = (o: object, key: string) => Object.prototype.hasOwnProperty.call(o, key);

class Probe {
  field?: number;
}

const NIGHT = 'input_boolean.night';
const night = (state: string) => hass({ [NIGHT]: ent(state, {}, NIGHT) });

class T extends ClockCardLogic {
  static override cardType = 'fields-clock';
  renders = 0;
  protected renderBody(): TemplateResult {
    this.renders++;
    return html`<span class="mode">${this.showNight() ? 'night' : 'day'}</span>`;
  }
  hide(): void {
    this.onNightClick(new MouseEvent('click'));
  }
}
customElements.define('fields-clock', T);

const mode = (c: T) => c.shadowRoot!.querySelector('.mode')!.textContent;

afterEach(() => document.body.replaceChildren());

describe(`reactive properties (${expected} semantics)`, () => {
  it('runs under the expected class-field semantics', () => {
    // Define semantics create an own property even for a field without initialiser.
    expect(hasOwn(new Probe(), 'field') ? 'define' : 'set').toBe(expected);
  });

  it('keeps Lit accessors: no own instance property shadows them', async () => {
    const card = await mountCard<T>('fields-clock', {}, hass({}));
    for (const key of ['hass', 'cardConfig', 'nightHidden']) {
      expect(hasOwn(card, key), key).toBe(false);
    }
    expect([...T.elementProperties.keys()]).toEqual(
      expect.arrayContaining(['hass', 'cardConfig', 'nightHidden']),
    );
  });

  it('re-renders when hass is set', async () => {
    const card = await mountCard<T>('fields-clock', { night_entity: NIGHT });
    const before = card.renders;
    card.hass = night('on');
    await card.updateComplete;
    expect(card.renders).toBe(before + 1);
    expect(mode(card)).toBe('night');
    card.hass = night('off');
    await card.updateComplete;
    expect(card.renders).toBe(before + 2);
    expect(mode(card)).toBe('day');
  });

  it('re-renders when nightHidden changes', async () => {
    const card = await mountCard<T>('fields-clock', { night_entity: NIGHT }, night('on'));
    expect(mode(card)).toBe('night');
    const before = card.renders;
    card.hide();
    await card.updateComplete;
    expect(card.renders).toBe(before + 1);
    expect(mode(card)).toBe('day');
  });
});
