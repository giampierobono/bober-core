import { describe, expect, it } from 'vitest';

import type { Group, Kind, StrategyEntity } from '../src/strategy/collect';
import { homeView, literal, type StrategyOptions, viewForGroup } from '../src/strategy/view';

const PREFIX = 'bober-terminal';
const opts: StrategyOptions = { prompt: 'bober@home:~$' };
const e = (kind: Kind, id: string, name = id, device_class?: string): StrategyEntity => ({
  entity_id: id,
  name,
  kind,
  ...(device_class ? { device_class } : {}),
});
const grp = (entities: StrategyEntity[], id = 'kitchen', name = 'Kitchen'): Group => ({
  id,
  name,
  entities,
});
const other = (entities: StrategyEntity[] = []): Group => ({
  id: 'other',
  name: 'Other',
  other: true,
  entities,
});
const cardsOf = (g: Group) => viewForGroup(g, opts, PREFIX).sections.slice(1);
const find = (g: Group, type: string) =>
  cardsOf(g)
    .flatMap((s) => s.cards)
    .filter((c) => c.type === type);

describe('viewForGroup', () => {
  it('builds the header section', () => {
    const v = viewForGroup(grp([]), opts, PREFIX);
    expect(v).toMatchObject({
      path: 'area-kitchen',
      title: 'Kitchen',
      type: 'sections',
      max_columns: 4,
    });
    expect(v.sections).toEqual([
      {
        type: 'grid',
        column_span: 4,
        cards: [
          {
            type: 'custom:bober-terminal-header',
            prompt: opts.prompt,
            command: 'ls kitchen',
            sweep: true,
          },
        ],
      },
    ]);
  });

  it('keeps other as other and carries the icon', () => {
    expect(viewForGroup(other(), opts, PREFIX).path).toBe('other');
    expect(viewForGroup({ ...grp([]), icon: 'mdi:sofa' }, opts, PREFIX).icon).toBe('mdi:sofa');
  });

  it('maps kinds in family order, each section with a title card', () => {
    const g = grp([
      e('image', 'image.i', 'I'),
      e('camera', 'camera.c'),
      e('text', 'sensor.t', 'T'),
      e('cover', 'cover.a', 'A'),
      e('cover', 'cover.b', 'B'),
      e('vacuum', 'vacuum.v'),
      e('fan', 'fan.f'),
      e('climate', 'climate.h', 'Hall'),
      e('control', 'light.l'),
      e('select', 'select.s'),
      e('number', 'number.n'),
    ]);
    const secs = cardsOf(g);
    expect(secs.map((s) => s.cards[0])).toEqual(
      ['CONTROLS', 'CLIMATE', 'FANS / VACUUMS', 'COVERS', 'SENSORS', 'CAMERAS'].map((t) => ({
        type: 'custom:bober-terminal-panel',
        title: t,
      })),
    );
    expect(secs[0]?.cards.slice(1).map((c) => c.type)).toEqual([
      'custom:bober-terminal-control',
      'custom:bober-terminal-select',
      'custom:bober-terminal-number',
    ]);
    expect(secs[1]?.cards[1]).toEqual({
      type: 'custom:bober-terminal-setpoint',
      entity: 'climate.h',
      target_entity: 'climate.h',
      attribute: 'current_temperature',
      target_attribute: 'temperature',
      title: 'HALL',
    });
    expect(
      viewForGroup(grp([e('climate', 'climate.h', 'Hall')]), { ...opts, unit: '°C' }, PREFIX)
        .sections[1]?.cards[1],
    ).toMatchObject({ unit: '°C' });
    expect(secs[2]?.cards.slice(1).map((c) => c.type)).toEqual([
      'custom:bober-terminal-fan',
      'custom:bober-terminal-vacuum',
    ]);
    expect(secs[3]?.cards[1]).toEqual({
      type: 'custom:bober-terminal-covers',
      rows: [
        { label: 'A', entity: 'cover.a' },
        { label: 'B', entity: 'cover.b' },
      ],
    });
    expect(secs[5]?.cards.slice(1)).toEqual([
      { type: 'custom:bober-terminal-camera', entity: 'camera.c' },
      { type: 'custom:bober-terminal-gallery', images: [{ entity: 'image.i', label: 'I' }] },
    ]);
  });

  it('omits families with no entities', () => {
    expect(cardsOf(grp([e('fan', 'fan.f')]))).toHaveLength(1);
  });

  it('maps sensors', () => {
    const g = grp([
      e('measure', 'sensor.w', 'W'),
      e('binary', 'binary_sensor.d', 'Door', 'door'),
      e('binary', 'binary_sensor.s', 'Smoke', 'smoke'),
      e('text', 'sensor.a', 'A'),
      e('text', 'sensor.ts', 'TS', 'timestamp'),
    ]);
    expect(cardsOf(g)[0]?.cards.slice(1)).toEqual([
      { type: 'custom:bober-terminal-tile', entity: 'sensor.w', label: 'W' },
      { type: 'custom:bober-terminal-tile', entity: 'binary_sensor.d', label: 'Door' },
      {
        type: 'custom:bober-terminal-tile',
        entity: 'binary_sensor.s',
        label: 'Smoke',
        good_states: ['off'],
        bad_states: ['on'],
      },
      {
        type: 'custom:bober-terminal-kv',
        rows: [
          { entity: 'sensor.a', label: 'A' },
          { entity: 'sensor.ts', label: 'TS', format: 'ago' },
        ],
      },
    ]);
  });

  it.each([
    'battery',
    'carbon_monoxide',
    'gas',
    'moisture',
    'problem',
    'safety',
    'smoke',
    'tamper',
  ])('marks binary class %s as a problem sensor', (dc) => {
    const [tile] = find(
      grp([e('binary', 'binary_sensor.x', 'X', dc)]),
      'custom:bober-terminal-tile',
    );
    expect(tile).toMatchObject({ good_states: ['off'], bad_states: ['on'] });
  });
});

describe('climate scale', () => {
  const climate = (min?: number, max?: number): Group =>
    grp([{ ...e('climate', 'climate.h', 'Hall'), ...(min === undefined ? {} : { min, max }) }]);
  const setpoint = (g: Group, o = opts) => viewForGroup(g, o, PREFIX).sections[1]?.cards[1];

  it('passes the unit and the entity scale', () => {
    expect(setpoint(climate(7, 35), { ...opts, unit: '°F' })).toMatchObject({
      unit: '°F',
      min: 7,
      max: 35,
    });
  });

  it('leaves unit, min and max out when unknown', () => {
    const card = setpoint(climate());
    expect(card).not.toHaveProperty('unit');
    expect(card).not.toHaveProperty('min');
    expect(card).not.toHaveProperty('max');
  });
});

describe('an area called other', () => {
  const area = { id: 'other', name: 'Other', entities: [e('fan', 'fan.a')] };

  it('gets its own path and the on-count body next to the real Other group', () => {
    const real = other([e('fan', 'fan.o')]);
    expect(viewForGroup(area, opts, PREFIX).path).toBe('area-other');
    expect(viewForGroup(real, opts, PREFIX).path).toBe('other');
    const panels = homeView([area], real, opts, PREFIX).sections[1]?.cards;
    expect(panels[0]?.body).toContain("area_entities('other')");
    expect(panels[0]?.tap_action).toEqual({ action: 'navigate', navigation_path: 'area-other' });
    expect(panels[1]?.body).toBe('1 entity');
  });
});

describe('homeView', () => {
  it('has a panel per area and per non-empty other', () => {
    const v = homeView(
      [grp([e('fan', 'fan.a'), e('control', 'light.a')])],
      other([e('fan', 'fan.o')]),
      opts,
      PREFIX,
    );
    expect(v).toMatchObject({ path: 'home', title: 'Home' });
    expect(v.sections[0]?.cards[0]).toMatchObject({ command: 'status', prompt: opts.prompt });
    const panels = v.sections[1]?.cards ?? [];
    expect(panels).toEqual([
      {
        type: 'custom:bober-terminal-panel',
        title: 'Kitchen',
        body: "{{ area_entities('kitchen') | select('match', '(light|switch|fan)\\\\.') | select('is_state', 'on') | list | count }} on · 2 entities",
        tap_action: { action: 'navigate', navigation_path: 'area-kitchen' },
      },
      {
        type: 'custom:bober-terminal-panel',
        title: 'Other',
        body: '1 entity',
        tap_action: { action: 'navigate', navigation_path: 'other' },
      },
    ]);
  });

  it('counts entities in plural', () => {
    const v = homeView([grp([])], other([e('fan', 'fan.a'), e('fan', 'fan.b')]), opts, PREFIX);
    expect((v.sections[1]?.cards[1] as { body: string }).body).toBe('2 entities');
  });

  it('skips an empty other', () => {
    const v = homeView([grp([])], other(), opts, PREFIX);
    expect(v.sections[1]?.cards).toHaveLength(1);
  });

  it('explains an empty instance', () => {
    const v = homeView([], other(), opts, PREFIX);
    expect(v.sections).toHaveLength(2);
    expect(v.sections[1]?.cards).toEqual([
      {
        type: 'custom:bober-terminal-panel',
        title: 'NO.DEVICES',
        body: 'add devices or areas in Home Assistant, then reload this dashboard',
      },
    ]);
  });
});

describe('literal', () => {
  it('leaves normal text unchanged', () => {
    for (const t of ['Kitchen', 'Living room', "it's { fine } 100%", '<b>x</b>', '']) {
      expect(literal(t)).toBe(t);
    }
  });

  it.each(['{{ states("lock.front") }}', '{% if 1 %}x{% endif %}', '{# c #}', 'a {{ b'])(
    'wraps %j as a Jinja string literal',
    (t) => {
      const out = literal(t);
      expect(out).toBe(`{{ ${JSON.stringify(t)} }}`);
      expect(JSON.parse(out.slice(3, -3))).toBe(t);
    },
  );

  it('escapes quotes and backslashes', () => {
    expect(literal('{{ "q" }} \\ \'')).toBe('{{ "{{ \\"q\\" }} \\\\ \'" }}');
  });
});

describe('unsafe text', () => {
  const evil = '<b>{{ 7*7 }}</b>';
  const nasty = '{{ states("lock.front") }}';
  const BODY =
    "{{ area_entities('ok') | select('match', '(light|switch|fan)\\\\.') | select('is_state', 'on') | list | count }} on · 5 entities";
  const hostile = [evil, nasty, '{% if 1 %}x{% endif %}', '{# c #}'];
  const isLiteral = (x: string): boolean => {
    if (!/^\{\{ ".*" \}\}$/.test(x)) return false;
    return hostile.includes(JSON.parse(x.slice(3, -3)) as string);
  };

  it.each(hostile)('renders %j literally in templated fields', (name) => {
    const bad = grp(
      [
        e('measure', 'sensor.m', name),
        e('binary', 'binary_sensor.b', name),
        e('fan', 'fan.f', name),
        e('cover', 'cover.c', name),
        e('text', 'sensor.t', name),
      ],
      'ok',
      name,
    );
    const views = [viewForGroup(bad, opts, PREFIX), homeView([bad], other(), opts, PREFIX)];
    // Cards whose title/label/body are templates: any markup there must be a literal.
    const templated = new Set(['custom:bober-terminal-tile', 'custom:bober-terminal-panel']);
    let literals = 0;
    const walk = (x: unknown, key: string, type: string): void => {
      if (typeof x === 'string') {
        if (!/\{\{|\{%|\{#/.test(x)) return;
        if (key === 'body') {
          expect(x).toBe(BODY);
          return;
        }
        if (templated.has(type)) {
          expect(isLiteral(x), x).toBe(true);
          literals++;
        }
      } else if (Array.isArray(x)) x.forEach((i) => walk(i, key, type));
      else if (x && typeof x === 'object') {
        const t = (x as { type?: unknown }).type;
        Object.entries(x).forEach(([k, val]) => walk(val, k, typeof t === 'string' ? t : type));
      }
    };
    views.forEach((v) => walk(v, '', ''));
    expect(literals).toBe(3); // two tiles and the home panel title
  });

  it('keeps plain names in non-templated fields as they are', () => {
    const v = viewForGroup(
      grp([e('cover', 'cover.c', evil), e('text', 'sensor.t', evil)]),
      opts,
      PREFIX,
    );
    expect(JSON.stringify(v)).toContain(evil);
  });

  it.each(["a'b", 'Kitchen', 'a-b', "x') }}{{ 1", ''])('plain body for id %j', (id) => {
    const v = homeView([grp([e('fan', 'fan.f')], id, evil)], other(), opts, PREFIX);
    const panel = v.sections[1]?.cards[0];
    expect(panel.body).toBe('1 entity');
    expect(JSON.stringify(panel)).not.toContain('area_entities');
  });
});

describe('card prefix', () => {
  it('uses the given card prefix for every card', () => {
    const all = grp([
      e('control', 'light.l'),
      e('select', 'select.s'),
      e('number', 'number.n'),
      e('climate', 'climate.h', 'Hall'),
      e('fan', 'fan.f'),
      e('vacuum', 'vacuum.v'),
      e('cover', 'cover.c'),
      e('measure', 'sensor.m'),
      e('binary', 'binary_sensor.b'),
      e('text', 'sensor.t'),
      e('camera', 'camera.c'),
      e('image', 'image.i'),
    ]);
    const views = [
      viewForGroup(all, opts, 'boberopia'),
      homeView([all], other([e('fan', 'fan.o')]), opts, 'boberopia'),
      homeView([], other(), opts, 'boberopia'),
    ];
    const types: string[] = [];
    const walk = (x: unknown): void => {
      if (Array.isArray(x)) x.forEach(walk);
      else if (x && typeof x === 'object') {
        const t = (x as { type?: unknown }).type;
        if (typeof t === 'string' && t.startsWith('custom:')) types.push(t);
        Object.values(x).forEach(walk);
      }
    };
    walk(views);
    expect(types.length).toBeGreaterThan(10);
    for (const t of types) expect(t.startsWith('custom:boberopia-')).toBe(true);
    expect(JSON.stringify(views)).not.toContain('bober-terminal');
  });
});
