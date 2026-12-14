import { html } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';

import { lanDeviceModel, LanDevicesCardLogic, lanDevicesModel } from '../src/cards/lan-devices';
import { ent, hass, mountCard } from './helpers';

class T extends LanDevicesCardLogic {
  static override cardType = 'x-lan-devices';
  protected renderBody() {
    return html``;
  }
  model() {
    return this.devicesModel();
  }
}
customElements.define('x-lan-devices', T);

afterEach(() => {
  document.body.replaceChildren();
});

const E = 'sensor.lan_devices';
const states = (devices: unknown, state = '1') => hass({ [E]: ent(state, { devices }, E) });
const mount = (cfg: Record<string, unknown> = {}, h = states([])) =>
  mountCard<T>('x-lan-devices', { entity: E, ...cfg }, h);

const TV = {
  name: 'Living room TV',
  ip: '192.0.2.10',
  mac: '02:00:00:00:00:01',
  kind: 'tv',
  vendor: 'Example Inc.',
  online: true,
  last_seen_age: 42,
};

describe('lanDeviceModel', () => {
  it('reads every field', () => {
    expect(lanDeviceModel(TV)).toEqual({
      name: 'Living room TV',
      ip: '192.0.2.10',
      mac: '02:00:00:00:00:01',
      kind: 'tv',
      vendor: 'Example Inc.',
      online: true,
      seen: { value: 42, unit: 'second' },
    });
  });
  it.each([
    ['nothing', {}],
    ['empty strings', { name: '', ip: '', mac: '', kind: '', vendor: '' }],
    ['odd types', { name: {}, ip: [], mac: null, kind: true, vendor: {}, last_seen_age: 'x' }],
  ])('%s gives nulls', (_n, d) => {
    expect(lanDeviceModel(d)).toEqual({
      name: null,
      ip: null,
      mac: null,
      kind: null,
      vendor: null,
      online: false,
      seen: null,
    });
  });
  it('is online only when the sensor says true', () => {
    expect(lanDeviceModel({ online: 'false' }).online).toBe(false);
  });
});

describe('lanDevicesModel', () => {
  it('counts the online devices and keeps the order of the sensor', () => {
    const m = lanDevicesModel([TV, { ...TV, name: 'Phone', online: false }]);
    expect([m.online, m.devices.map((d) => d.name)]).toEqual([1, ['Living room TV', 'Phone']]);
  });
  it.each([
    ['a string', 'oops'],
    ['an object', { a: TV }],
    ['null', null],
    ['undefined', undefined],
    ['odd items', [null, 3, 'x', []]],
  ])('%s gives no devices', (_n, v) => {
    expect(lanDevicesModel(v)).toEqual({ devices: [], online: 0 });
  });
});

describe('LanDevicesCardLogic', () => {
  it('needs an entity', () => {
    expect(() => new T().setConfig({ type: 'custom:x-lan-devices' } as never)).toThrow(
      'entity is required',
    );
  });
  it('reads the devices attribute', async () => {
    const el = await mount({}, states([TV]));
    expect(el.model()).toMatchObject({ online: 1, stale: false });
  });
  it.each(['unknown', 'unavailable'])('is stale while the sensor is %s', async (state) => {
    const el = await mount({}, states([TV], state));
    expect(el.model().stale).toBe(true);
  });
  it('is stale without the sensor', async () => {
    const el = await mount({}, hass({}));
    expect(el.model()).toEqual({ devices: [], online: 0, stale: true });
  });
  it('picks a sensor with devices for the stub', () => {
    expect(T.getStubConfig(states([TV]))).toEqual({ type: 'custom:x-lan-devices', entity: E });
  });
  it('edits title and entity', () => {
    expect(T.getConfigForm().schema.map((s) => s.name)).toEqual(['title', 'entity']);
  });
});
