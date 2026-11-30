import { LitElement } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { isTemplate, TemplateController } from '../src/template';
import type { HassConnection, HomeAssistant } from '../src/types';
import { flush, hass } from './helpers';

type Callback = (msg: unknown) => void;

/** A mocked connection that records each subscription and resolves it with an unsubscribe spy. */
function mockConnection() {
  const subs: { cb: Callback; msg: Record<string, unknown>; unsub: ReturnType<typeof vi.fn> }[] =
    [];
  const connection: HassConnection = {
    subscribeMessage: vi.fn((cb: Callback, msg: Record<string, unknown>) => {
      const unsub = vi.fn(() => Promise.resolve());
      subs.push({ cb, msg, unsub });
      return Promise.resolve(unsub);
    }),
  };
  return { connection, subs };
}

class TemplateHost extends LitElement {
  source: { hass?: HomeAssistant; template?: string } = {};
  readonly tpl = new TemplateController(this, () => this.source);
}
customElements.define('template-host', TemplateHost);

async function mount(source: TemplateHost['source']): Promise<TemplateHost> {
  const el = new TemplateHost();
  el.source = source;
  document.body.appendChild(el);
  await el.updateComplete;
  await flush();
  return el;
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('isTemplate', () => {
  it('detects {{ and {%', () => {
    expect(isTemplate('{{ 1 }}')).toBe(true);
    expect(isTemplate('{% if x %}y{% endif %}')).toBe(true);
    expect(isTemplate('SUNNY')).toBe(false);
    expect(isTemplate('')).toBe(false);
    expect(isTemplate(undefined)).toBe(false);
    expect(isTemplate(3)).toBe(false);
  });
});

describe('TemplateController', () => {
  it('subscribes with render_template and exposes the result', async () => {
    const { connection, subs } = mockConnection();
    const el = await mount({ hass: hass({}, { connection }), template: '{{ 1 + 1 }}' });
    expect(subs.length).toBe(1);
    expect(subs[0].msg).toEqual({
      type: 'render_template',
      template: '{{ 1 + 1 }}',
      report_errors: true,
    });
    expect(el.tpl.value).toBe('');
    const spy = vi.spyOn(el, 'requestUpdate');
    subs[0].cb({ result: 2, listeners: {} });
    expect(el.tpl.value).toBe('2');
    expect(spy).toHaveBeenCalled();
  });

  it('returns plain text as is, without subscribing; no hass means no subscription', async () => {
    const { connection, subs } = mockConnection();
    const plain = await mount({ hass: hass({}, { connection }), template: 'SUNNY' });
    expect(plain.tpl.value).toBe('SUNNY');
    const none = await mount({ template: '{{ 1 }}' });
    expect(none.tpl.value).toBe('');
    const noConn = await mount({ hass: hass({}), template: '{{ 1 }}' });
    expect(noConn.tpl.value).toBe('');
    expect(subs.length).toBe(0);
  });

  it('an error result empties the value and warns once', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { connection, subs } = mockConnection();
    const el = await mount({ hass: hass({}, { connection }), template: '{{ x }}' });
    subs[0].cb({ result: 'old' });
    subs[0].cb({ error: 'UndefinedError', level: 'ERROR' });
    expect(el.tpl.value).toBe('');
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('a WARNING keeps the last value and warns once per distinct message', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { connection, subs } = mockConnection();
    const el = await mount({ hass: hass({}, { connection }), template: '{{ x }}' });
    subs[0].cb({ result: 'SUNNY' });
    subs[0].cb({ error: "'x' is undefined", level: 'WARNING' });
    subs[0].cb({ error: "'x' is undefined", level: 'WARNING' });
    expect(el.tpl.value).toBe('SUNNY');
    expect(warn).toHaveBeenCalledTimes(1);
    subs[0].cb({ error: "'y' is undefined", level: 'WARNING' });
    expect(warn).toHaveBeenCalledTimes(2);
    subs[0].cb({ error: 'boom' });
    expect(el.tpl.value).toBe('');
    expect(warn).toHaveBeenCalledTimes(3);
  });

  it('a rejected subscription empties the value and warns once', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const connection: HassConnection = {
      subscribeMessage: () => Promise.reject(new Error('bad template')),
    };
    const el = await mount({ hass: hass({}, { connection }), template: '{{ x' });
    expect(el.tpl.value).toBe('');
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('unsubscribes on disconnect, ignores late results, re-subscribes on reconnect', async () => {
    const { connection, subs } = mockConnection();
    const el = await mount({ hass: hass({}, { connection }), template: '{{ 1 }}' });
    el.remove();
    expect(subs[0].unsub).toHaveBeenCalledTimes(1);
    subs[0].cb({ result: 'late' });
    expect(el.tpl.value).toBe('');
    document.body.appendChild(el);
    await flush();
    expect(subs.length).toBe(2);
  });

  it('keeps the last value across a reconnect until the new result arrives', async () => {
    const { connection, subs } = mockConnection();
    const el = await mount({ hass: hass({}, { connection }), template: '{{ 1 }}' });
    subs[0].cb({ result: 'ONE' });
    el.remove();
    document.body.appendChild(el);
    await flush();
    expect(subs.length).toBe(2);
    expect(el.tpl.value).toBe('ONE');
    subs[1].cb({ result: 'UNO' });
    expect(el.tpl.value).toBe('UNO');
  });

  it('unsubscribes at once when the subscription resolves after disconnect', async () => {
    const unsub = vi.fn(() => Promise.resolve());
    let resolve!: (u: typeof unsub) => void;
    const connection: HassConnection = {
      subscribeMessage: (() =>
        new Promise((r) => {
          resolve = r;
        })) as unknown as HassConnection['subscribeMessage'],
    };
    const el = await mount({ hass: hass({}, { connection }), template: '{{ 1 }}' });
    el.remove();
    resolve(unsub);
    await flush();
    expect(unsub).toHaveBeenCalledTimes(1);
  });

  it('a template change unsubscribes the old one and subscribes the new one', async () => {
    const { connection, subs } = mockConnection();
    const h = hass({}, { connection });
    const el = await mount({ hass: h, template: '{{ "A" }}' });
    subs[0].cb({ result: 'A' });
    el.source = { hass: h, template: '{{ "B" }}' };
    el.requestUpdate();
    await el.updateComplete;
    await flush();
    expect(subs[0].unsub).toHaveBeenCalledTimes(1);
    expect(subs.length).toBe(2);
    expect(subs[1].msg.template).toBe('{{ "B" }}');
    expect(el.tpl.value).toBe('');
    subs[0].cb({ result: 'A again' });
    expect(el.tpl.value).toBe('');
  });

  it('hass updates do not re-subscribe', async () => {
    const { connection, subs } = mockConnection();
    const el = await mount({ hass: hass({}, { connection }), template: '{{ 1 }}' });
    for (let i = 0; i < 10; i++) {
      el.source = { hass: hass({}, { connection }), template: '{{ 1 }}' };
      el.requestUpdate();
      await el.updateComplete;
    }
    expect(subs.length).toBe(1);
    expect(subs[0].unsub).not.toHaveBeenCalled();
  });
});
