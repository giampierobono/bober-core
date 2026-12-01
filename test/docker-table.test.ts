import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  dockerRows,
  dockerSummary,
  DockerTableCardLogic,
  dockerTableModel,
} from '../src/cards/docker-table';
import { ent, hass, mountCard } from './helpers';

class T extends DockerTableCardLogic {
  static override cardType = 'x-docker-table';
  protected renderBody() {
    return html``;
  }
  table() {
    return this.tableModel();
  }
}
customElements.define('x-docker-table', T);

afterEach(() => {
  document.body.replaceChildren();
});

const C = 'sensor.docker_containers';
const S = 'sensor.docker_container_stats';
const states = (containers: unknown, stats?: unknown) =>
  hass({
    [C]: ent('ok', { containers }, C),
    [S]: ent('ok', stats === undefined ? {} : { containers: stats }, S),
  });
const mount = (cfg: Record<string, unknown>, h = states([])) =>
  mountCard<T>('x-docker-table', cfg, h);

describe('dockerRows', () => {
  it('flags restarting, unhealthy health and unhealthy status as bad', () => {
    const rows = dockerRows(
      [
        { name: 'a', state: 'restarting' },
        { name: 'b', state: 'running', health: 'unhealthy' },
        { name: 'c', state: 'running', status: 'Up 2h (unhealthy)' },
        { name: 'd', state: 'running', health: 'healthy', status: 'Up' },
      ],
      [],
    );
    expect(Object.fromEntries(rows.map((r) => [r.name, r.bad]))).toEqual({
      a: true,
      b: true,
      c: true,
      d: false,
    });
  });

  it('sorts bad first, then running, then by cpu descending', () => {
    const rows = dockerRows(
      [
        { name: 'exited', state: 'exited' },
        { name: 'slow', state: 'running' },
        { name: 'fast', state: 'running' },
        { name: 'sick', state: 'restarting' },
      ],
      [
        { name: 'slow', cpu_percent: 1 },
        { name: 'fast', cpu_percent: 9 },
      ],
    );
    expect(rows.map((r) => r.name)).toEqual(['sick', 'fast', 'slow', 'exited']);
  });

  it('joins stats by name; a missing entry gives 0 cpu and mem', () => {
    const rows = dockerRows(
      [
        { name: 'a', state: 'running' },
        { name: 'b', state: 'running' },
      ],
      [{ name: 'a', cpu_percent: 3.5, memory_usage_mib: 120 }],
    );
    expect(rows.find((r) => r.name === 'a')).toMatchObject({ cpu: 3.5, mem: 120 });
    expect(rows.find((r) => r.name === 'b')).toMatchObject({ cpu: 0, mem: 0 });
  });

  it('lower-cases state and health, keeps status', () => {
    expect(
      dockerRows([{ name: 'a', state: 'RUNNING', health: 'Healthy', status: 'Up' }], []),
    ).toEqual([
      { name: 'a', state: 'running', health: 'healthy', status: 'Up', bad: false, cpu: 0, mem: 0 },
    ]);
  });
});

describe('dockerSummary', () => {
  it('counts and sums', () => {
    const rows = dockerRows(
      [
        { name: 'a', state: 'running' },
        { name: 'b', state: 'restarting' },
        { name: 'c', state: 'exited' },
      ],
      [
        { name: 'a', cpu_percent: 2, memory_usage_mib: 512 },
        { name: 'b', cpu_percent: 1, memory_usage_mib: 512 },
      ],
    );
    expect(dockerSummary(rows)).toEqual({
      total: 3,
      running: 1,
      faults: 1,
      cpuSum: 3,
      memSumMiB: 1024,
    });
  });
});

describe('config and watching', () => {
  it('requires containers_entity with a readable error', () => {
    const card = document.createElement('x-docker-table') as unknown as {
      setConfig(c: unknown): void;
    };
    expect(() => {
      card.setConfig({ type: 'x-docker-table' });
    }).toThrow('containers_entity');
  });

  it('re-renders only for its two sensors', async () => {
    const containers = ent('ok', { containers: [] }, C);
    const stats = ent('ok', {}, S);
    const card = await mount(
      { containers_entity: C, stats_entity: S },
      hass({ [C]: containers, [S]: stats }),
    );
    const spy = vi.spyOn(card as unknown as { renderBody(): unknown }, 'renderBody');
    card.hass = hass({
      [C]: containers,
      [S]: stats,
      'sensor.other': ent('1', {}, 'sensor.other'),
    });
    await card.updateComplete;
    expect(spy).not.toHaveBeenCalled();
    card.hass = hass({ [C]: containers, [S]: ent('ok', { containers: [{ name: 'a' }] }, S) });
    await card.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('watches both sensors, and only the first without stats_entity', async () => {
    const both = await mount({ containers_entity: C, stats_entity: S });
    expect((both as unknown as { watchedEntities(): string[] }).watchedEntities()).toEqual([C, S]);
    const one = await mount({ containers_entity: C });
    expect((one as unknown as { watchedEntities(): string[] }).watchedEntities()).toEqual([C]);
  });
});

describe('editor', () => {
  it('schema and stub', () => {
    const f = T.getConfigForm();
    expect(f.schema.map((s) => s.name)).toEqual(['title', 'containers_entity', 'stats_entity']);
    expect(f.schema[1].selector).toEqual({ entity: {} });
    expect(f.computeHelper?.({ name: 'containers_entity' })).toMatch(/containers/);
    expect(T.getStubConfig(hass({}))).toEqual({
      type: 'custom:x-docker-table',
      containers_entity: 'sensor.docker_containers',
      stats_entity: 'sensor.docker_container_stats',
    });
    const plain = hass({ 'sensor.t': ent('1', {}, 'sensor.t') });
    expect(T.getStubConfig(plain).containers_entity).toBe('sensor.docker_containers');
    const withAttr = hass({
      'sensor.t': ent('1', {}, 'sensor.t'),
      'sensor.u': ent('1', { containers: [] }, 'sensor.u'),
    });
    expect(T.getStubConfig(withAttr).containers_entity).toBe('sensor.u');
  });
});

describe('dockerTableModel', () => {
  const containers = [
    { name: 'web', state: 'running', health: 'healthy', status: 'Up 2h' },
    { name: 'db', state: 'restarting', health: 'none', status: 'Restarting' },
    { name: 'sick', state: 'running', health: 'unhealthy' },
    { name: 'old', state: 'exited' },
  ];
  const stats = [{ name: 'web', cpu_percent: 12.5, memory_usage_mib: 1536.6 }];

  it('gives each row a kind, running, the health and its numbers', () => {
    const m = dockerTableModel(containers, stats);
    expect(
      m.rows.map((r) => [r.name, r.kind, r.running, r.healthText, r.cpuText, r.memText]),
    ).toEqual([
      ['sick', 'fault', true, 'unhealthy', '0.0', '0'],
      ['db', 'fault', false, null, '0.0', '0'],
      ['web', 'running', true, 'healthy', '12.5', '1537'],
      ['old', 'other', false, null, '0.0', '0'],
    ]);
    expect(m.rows[2]).toMatchObject({ state: 'running', status: 'Up 2h', bad: false, cpu: 12.5 });
  });

  it('gives the summary and its totals as texts', () => {
    const m = dockerTableModel(containers, stats);
    expect(m.summary).toEqual({ total: 4, running: 2, faults: 2, cpuSum: 12.5, memSumMiB: 1536.6 });
    expect([m.cpuSumText, m.memSumGiBText]).toEqual(['12.5', '1.50']);
  });

  it('formats the numbers in the profile, memory without grouping', () => {
    const it_ = hass({}, { locale: { language: 'it' } });
    const m = dockerTableModel(
      [{ name: 'a', state: 'running' }],
      [{ name: 'a', cpu_percent: 3.44, memory_usage_mib: 1234.4 }],
      it_,
    );
    expect([m.rows[0].cpuText, m.rows[0].memText, m.cpuSumText, m.memSumGiBText]).toEqual([
      '3,4',
      '1234',
      '3,4',
      '1,21',
    ]);
  });

  it('gives no rows and zero totals for malformed input', () => {
    const m = dockerTableModel('oops', null);
    expect(m.rows).toEqual([]);
    expect(m.summary.total).toBe(0);
    expect([m.cpuSumText, m.memSumGiBText]).toEqual(['0.0', '0.00']);
  });
});

describe('tableModel', () => {
  const containers = [{ name: 'a', state: 'running' }];
  const stats = [{ name: 'a', cpu_percent: 2 }];

  it('reads both sensors', async () => {
    const card = await mount({ containers_entity: C, stats_entity: S }, states(containers, stats));
    expect(card.table().rows[0].cpu).toBe(2);
  });

  it('has no stats without stats_entity, even if the stats sensor exists', async () => {
    const card = await mount({ containers_entity: C }, states(containers, stats));
    expect(card.table().rows[0].cpu).toBe(0);
  });

  it('is empty without hass', async () => {
    const card = await mountCard<T>('x-docker-table', { containers_entity: C });
    expect(card.table().rows).toEqual([]);
  });
});

describe('card size', () => {
  it('is 4 rows tall and 12 columns wide', async () => {
    const card = await mount({ containers_entity: C });
    expect(card.getCardSize()).toBe(4);
    expect(card.getGridOptions()).toEqual({ columns: 12, rows: 'auto' });
  });
});
