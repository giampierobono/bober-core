import { describe, expect, it } from 'vitest';

import type { Group, Kind, StrategyEntity } from '../src/strategy/collect';
import {
  homeView,
  literal,
  type StrategyCopy,
  type StrategyOptions,
  viewForGroup,
} from '../src/strategy/view';

const PREFIX = 'x-set';
const COPY: StrategyCopy = {
  prompt: 'set>',
  homeTitle: 'Home',
  otherName: 'Other',
  homeCommand: 'home',
  groupCommand: (id) => `area ${id}`,
  sections: {
    controls: 'CONTROLS',
    climate: 'CLIMATE',
    fansVacuums: 'FANS / VACUUMS',
    covers: 'COVERS',
    sensors: 'SENSORS',
    cameras: 'CAMERAS',
  },
  climateTitle: (name) => `${name} climate`,
  entityCount: (n) => `${n} ${n === 1 ? 'entity' : 'entities'}`,
  areaSummary: (active, count) => `${active} on · ${count}`,
  noDevices: {
    title: 'No devices',
    body: 'Add devices or areas, then reload.',
  },
};
const opts: StrategyOptions = { prompt: 'set>' };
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
const cardsOf = (g: Group) => viewForGroup(g, opts, PREFIX, COPY).sections.slice(1);
const find = (g: Group, type: string) =>
  cardsOf(g)
    .flatMap((s) => s.cards)
    .filter((c) => c.type === type);

describe('viewForGroup', () => {
  it('builds the header section', () => {
    const v = viewForGroup(grp([]), opts, PREFIX, COPY);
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
            type: 'custom:x-set-header',
            prompt: opts.prompt,
            command: 'area kitchen',
          },
        ],
      },
    ]);
  });

  it('adds the header extras after type, prompt and command, never replacing them', () => {
    const extras = { sweep: true, type: 'x', prompt: 'y', command: 'z', more: 1 };
    const withExtras = { ...opts, headerExtras: extras };
    for (const v of [
      viewForGroup(grp([]), withExtras, PREFIX, COPY),
      homeView([], other(), withExtras, PREFIX, COPY),
    ]) {
      expect(JSON.stringify(v.sections[0]?.cards[0])).toBe(
        JSON.stringify({
          type: 'custom:x-set-header',
          prompt: opts.prompt,
          command: v.path === 'home' ? 'home' : 'area kitchen',
          sweep: true,
          more: 1,
        }),
      );
    }
    expect(extras).toEqual({ sweep: true, type: 'x', prompt: 'y', command: 'z', more: 1 });
  });

  it('keeps other as other and carries the icon', () => {
    expect(viewForGroup(other(), opts, PREFIX, COPY).path).toBe('other');
    expect(viewForGroup({ ...grp([]), icon: 'mdi:sofa' }, opts, PREFIX, COPY).icon).toBe(
      'mdi:sofa',
    );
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
        type: 'custom:x-set-panel',
        title: t,
      })),
    );
    expect(secs[0]?.cards.slice(1).map((c) => c.type)).toEqual([
      'custom:x-set-control',
      'custom:x-set-select',
      'custom:x-set-number',
    ]);
    expect(secs[1]?.cards[1]).toEqual({
      type: 'custom:x-set-setpoint',
      entity: 'climate.h',
      target_entity: 'climate.h',
      attribute: 'current_temperature',
      target_attribute: 'temperature',
      title: 'Hall climate',
    });
    expect(
      viewForGroup(grp([e('climate', 'climate.h', 'Hall')]), { ...opts, unit: '°C' }, PREFIX, COPY)
        .sections[1]?.cards[1],
    ).toMatchObject({ unit: '°C' });
    expect(secs[2]?.cards.slice(1).map((c) => c.type)).toEqual([
      'custom:x-set-fan',
      'custom:x-set-vacuum',
    ]);
    expect(secs[3]?.cards[1]).toEqual({
      type: 'custom:x-set-covers',
      rows: [
        { label: 'A', entity: 'cover.a' },
        { label: 'B', entity: 'cover.b' },
      ],
    });
    expect(secs[5]?.cards.slice(1)).toEqual([
      { type: 'custom:x-set-camera', entity: 'camera.c' },
      { type: 'custom:x-set-gallery', images: [{ entity: 'image.i', label: 'I' }] },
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
      { type: 'custom:x-set-tile', entity: 'sensor.w', label: 'W' },
      { type: 'custom:x-set-tile', entity: 'binary_sensor.d', label: 'Door' },
      {
        type: 'custom:x-set-tile',
        entity: 'binary_sensor.s',
        label: 'Smoke',
        good_states: ['off'],
        bad_states: ['on'],
      },
      {
        type: 'custom:x-set-kv',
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
    const [tile] = find(grp([e('binary', 'binary_sensor.x', 'X', dc)]), 'custom:x-set-tile');
    expect(tile).toMatchObject({ good_states: ['off'], bad_states: ['on'] });
  });
});

describe('climate scale', () => {
  const climate = (min?: number, max?: number): Group =>
    grp([{ ...e('climate', 'climate.h', 'Hall'), ...(min === undefined ? {} : { min, max }) }]);
  const setpoint = (g: Group, o = opts) => viewForGroup(g, o, PREFIX, COPY).sections[1]?.cards[1];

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
    expect(viewForGroup(area, opts, PREFIX, COPY).path).toBe('area-other');
    expect(viewForGroup(real, opts, PREFIX, COPY).path).toBe('other');
    const panels = homeView([area], real, opts, PREFIX, COPY).sections[1]?.cards;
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
      COPY,
    );
    expect(v).toMatchObject({ path: 'home', title: 'Home' });
    expect(v.sections[0]?.cards[0]).toMatchObject({ command: 'home', prompt: opts.prompt });
    const panels = v.sections[1]?.cards ?? [];
    expect(panels).toEqual([
      {
        type: 'custom:x-set-panel',
        title: 'Kitchen',
        body: "{{ area_entities('kitchen') | select('match', '(light|switch|fan)\\\\.') | select('is_state', 'on') | list | count }} on · 2 entities",
        tap_action: { action: 'navigate', navigation_path: 'area-kitchen' },
      },
      {
        type: 'custom:x-set-panel',
        title: 'Other',
        body: '1 entity',
        tap_action: { action: 'navigate', navigation_path: 'other' },
      },
    ]);
  });

  it('counts entities in plural', () => {
    const v = homeView(
      [grp([])],
      other([e('fan', 'fan.a'), e('fan', 'fan.b')]),
      opts,
      PREFIX,
      COPY,
    );
    expect((v.sections[1]?.cards[1] as { body: string }).body).toBe('2 entities');
  });

  it('skips an empty other', () => {
    const v = homeView([grp([])], other(), opts, PREFIX, COPY);
    expect(v.sections[1]?.cards).toHaveLength(1);
  });

  it('explains an empty instance', () => {
    const v = homeView([], other(), opts, PREFIX, COPY);
    expect(v.sections).toHaveLength(2);
    expect(v.sections[1]?.cards).toEqual([
      {
        type: 'custom:x-set-panel',
        title: 'No devices',
        body: 'Add devices or areas, then reload.',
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
    const views = [
      viewForGroup(bad, opts, PREFIX, COPY),
      homeView([bad], other(), opts, PREFIX, COPY),
    ];
    // Cards whose title/label/body are templates: any markup there must be a literal.
    const templated = new Set(['custom:x-set-tile', 'custom:x-set-panel']);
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
      COPY,
    );
    expect(JSON.stringify(v)).toContain(evil);
  });

  it.each(["a'b", 'Kitchen', 'a-b', "x') }}{{ 1", ''])('plain body for id %j', (id) => {
    const v = homeView([grp([e('fan', 'fan.f')], id, evil)], other(), opts, PREFIX, COPY);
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
      viewForGroup(all, opts, 'y-set', COPY),
      homeView([all], other([e('fan', 'fan.o')]), opts, 'y-set', COPY),
      homeView([], other(), opts, 'y-set', COPY),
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
    for (const t of types) expect(t.startsWith('custom:y-set-')).toBe(true);
    expect(JSON.stringify(views)).not.toContain('x-set');
  });
});

describe('copy', () => {
  const OTHER_COPY: StrategyCopy = {
    prompt: 'p>',
    homeTitle: 'Casa',
    otherName: 'Altro',
    homeCommand: 'home-cmd',
    groupCommand: (id) => `cmd:${id}`,
    sections: {
      controls: 'c1',
      climate: 'c2',
      fansVacuums: 'c3',
      covers: 'c4',
      sensors: 'c5',
      cameras: 'c6',
    },
    climateTitle: (name) => `<${name}>`,
    entityCount: (n) => `n=${n}`,
    areaSummary: (active, count) => `${count}|${active}`,
    noDevices: { title: 'none', body: 'nothing here' },
  };
  const all = grp([
    e('control', 'light.l'),
    e('climate', 'climate.h', 'Hall'),
    e('fan', 'fan.f'),
    e('cover', 'cover.c'),
    e('measure', 'sensor.m'),
    e('camera', 'camera.c'),
  ]);

  it('takes every word of an area view from the given copy', () => {
    const v = viewForGroup(all, opts, PREFIX, OTHER_COPY);
    expect(v.sections[0]?.cards[0]).toMatchObject({ command: 'cmd:kitchen' });
    expect(v.sections.slice(1).map((s) => (s.cards[0] as { title: string }).title)).toEqual([
      'c1',
      'c2',
      'c3',
      'c4',
      'c5',
      'c6',
    ]);
    expect(v.sections[2]?.cards[1]).toMatchObject({ title: '<Hall>' });
  });

  it('takes every word of the home view from the given copy', () => {
    const v = homeView([all], other([e('fan', 'fan.o')]), opts, PREFIX, OTHER_COPY);
    expect(v.title).toBe('Casa');
    expect(v.sections[0]?.cards[0]).toMatchObject({ command: 'home-cmd' });
    const body = (v.sections[1]?.cards[0] as { body: string }).body;
    expect(body.startsWith('n=6|{{ area_entities(')).toBe(true);
    expect((v.sections[1]?.cards[1] as { body: string }).body).toBe('n=1');
    expect(v.sections[1]?.cards.length).toBe(2);
    const empty = homeView([], other(), opts, PREFIX, OTHER_COPY);
    expect(empty.sections[1]?.cards).toEqual([
      { type: 'custom:x-set-panel', title: 'none', body: 'nothing here' },
    ]);
    expect(JSON.stringify(v) + JSON.stringify(empty)).not.toMatch(/Home|status|NO\.DEVICES/);
  });
});
