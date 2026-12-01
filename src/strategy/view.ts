import type { Group, Kind, StrategyEntity } from './collect';

export interface StrategyOptions {
  prompt: string;
  /** The temperature unit of the instance, passed to climate cards. */
  unit?: string;
  /**
   * Extra options of every header card, added after `type`, `prompt` and `command`
   * (e.g. a view-wide effect of the set's header). They never replace those three keys.
   */
  headerExtras?: Readonly<Record<string, unknown>>;
}

export interface LovelaceSection {
  type: 'grid';
  column_span?: number;
  cards: Record<string, unknown>[];
}

export interface LovelaceView {
  title: string;
  path: string;
  icon?: string;
  type: 'sections';
  max_columns?: number;
  sections: LovelaceSection[];
}

type Card = Record<string, unknown>;

/** Every word the generated dashboard shows; the set supplies it, the core only places it. */
export interface StrategyCopy {
  /** Prompt of the header cards when the dashboard config sets none. */
  prompt: string;
  /** Title of the landing view. */
  homeTitle: string;
  /** Name of the view for entities without an area. */
  otherName: string;
  /** Header command of the landing view. */
  homeCommand: string;
  /** Header command of an area view. */
  groupCommand: (id: string) => string;
  /** Section headings. */
  sections: {
    controls: string;
    climate: string;
    fansVacuums: string;
    covers: string;
    sensors: string;
    cameras: string;
  };
  /** Title of a climate card, from the entity name. */
  climateTitle: (name: string) => string;
  /** Entity count of an area panel, e.g. `2 entities`. */
  entityCount: (n: number) => string;
  /** Body of an area panel: `activeTemplate` is a Jinja expression that renders the active count. */
  areaSummary: (activeTemplate: string, count: string) => string;
  /** The panel shown when there is nothing to list. */
  noDevices: { title: string; body: string };
}

/** Binary-sensor device classes where `on` means something is wrong. */
const PROBLEM_CLASSES = new Set([
  'battery',
  'carbon_monoxide',
  'gas',
  'moisture',
  'problem',
  'safety',
  'smoke',
  'tamper',
]);

/** Only ids of this shape are ever embedded in a Jinja template. */
const SAFE_ID = /^[a-z0-9_]+$/;

const MAX_COLUMNS = 4;

/**
 * Text for a field the card treats as a template (the set's tile `label`, the set's panel `title`).
 * Text with Jinja markup becomes a Jinja string literal, so Home Assistant renders it verbatim.
 */
export function literal(text: string): string {
  return /\{\{|\{%|\{#/.test(text) ? `{{ ${JSON.stringify(text)} }}` : text;
}

const title = (text: string, cardPrefix: string): Card => ({
  type: `custom:${cardPrefix}-panel`,
  title: text,
});

function header(opts: StrategyOptions, command: string, cardPrefix: string): LovelaceSection {
  const core = { type: `custom:${cardPrefix}-header`, prompt: opts.prompt, command };
  // The extras follow the three core keys and never replace them.
  const card: Card = { ...core, ...opts.headerExtras, ...core };
  return { type: 'grid', column_span: MAX_COLUMNS, cards: [card] };
}

const section = (heading: string, cards: Card[], cardPrefix: string): LovelaceSection => ({
  type: 'grid',
  cards: [title(heading, cardPrefix), ...cards],
});

function binaryTile(e: StrategyEntity, cardPrefix: string): Card {
  const card: Card = {
    type: `custom:${cardPrefix}-tile`,
    entity: e.entity_id,
    label: literal(e.name),
  };
  if (e.device_class && PROBLEM_CLASSES.has(e.device_class)) {
    card.good_states = ['off'];
    card.bad_states = ['on'];
  }
  return card;
}

function textRow(e: StrategyEntity): Card {
  const row: Card = { entity: e.entity_id, label: e.name };
  if (e.device_class === 'timestamp') row.format = 'ago';
  return row;
}

/** One entity of `kind` per card, keyed by the card type. */
const simple = (type: string) => (e: StrategyEntity) => ({ type, entity: e.entity_id });

function sectionsFor(
  entities: StrategyEntity[],
  opts: StrategyOptions,
  cardPrefix: string,
  copy: StrategyCopy,
): LovelaceSection[] {
  const of = (...kinds: Kind[]): StrategyEntity[] => entities.filter((e) => kinds.includes(e.kind));
  const out: LovelaceSection[] = [];
  const add = (heading: string, cards: Card[]): void => {
    if (cards.length > 0) out.push(section(heading, cards, cardPrefix));
  };

  add(
    copy.sections.controls,
    of('control', 'select', 'number').map((e) => simple(`custom:${cardPrefix}-${e.kind}`)(e)),
  );
  add(
    copy.sections.climate,
    of('climate').map((e) => ({
      type: `custom:${cardPrefix}-setpoint`,
      entity: e.entity_id,
      target_entity: e.entity_id,
      attribute: 'current_temperature',
      target_attribute: 'temperature',
      title: copy.climateTitle(e.name),
      ...(opts.unit ? { unit: opts.unit } : {}),
      ...(e.min !== undefined && e.max !== undefined ? { min: e.min, max: e.max } : {}),
    })),
  );
  add(copy.sections.fansVacuums, [
    ...of('fan').map(simple(`custom:${cardPrefix}-fan`)),
    ...of('vacuum').map(simple(`custom:${cardPrefix}-vacuum`)),
  ]);
  const covers = of('cover');
  add(
    copy.sections.covers,
    covers.length > 0
      ? [
          {
            type: `custom:${cardPrefix}-covers`,
            rows: covers.map((e) => ({ label: e.name, entity: e.entity_id })),
          },
        ]
      : [],
  );
  const texts = of('text');
  add(copy.sections.sensors, [
    ...of('measure').map((e) => ({
      type: `custom:${cardPrefix}-tile`,
      entity: e.entity_id,
      label: literal(e.name),
    })),
    ...of('binary').map((e) => binaryTile(e, cardPrefix)),
    ...(texts.length > 0 ? [{ type: `custom:${cardPrefix}-kv`, rows: texts.map(textRow) }] : []),
  ]);
  const images = of('image');
  add(copy.sections.cameras, [
    ...of('camera').map(simple(`custom:${cardPrefix}-camera`)),
    ...(images.length > 0
      ? [
          {
            type: `custom:${cardPrefix}-gallery`,
            images: images.map((e) => ({ entity: e.entity_id, label: e.name })),
          },
        ]
      : []),
  ]);
  return out;
}

const pathOf = (group: Group): string => (group.other ? 'other' : `area-${group.id}`);

/** The view of one area (or of the entities without an area). */
export function viewForGroup(
  group: Group,
  opts: StrategyOptions,
  cardPrefix: string,
  copy: StrategyCopy,
): LovelaceView {
  const view: LovelaceView = {
    title: group.name,
    path: pathOf(group),
    type: 'sections',
    max_columns: MAX_COLUMNS,
    sections: [
      header(opts, copy.groupCommand(group.id), cardPrefix),
      ...sectionsFor(group.entities, opts, cardPrefix, copy),
    ],
  };
  if (group.icon) view.icon = group.icon;
  return view;
}

function groupPanel(group: Group, cardPrefix: string, copy: StrategyCopy): Card {
  const n = group.entities.length;
  const count = copy.entityCount(n);
  const path = pathOf(group);
  // Names and friendly names stay out of templates; only a safe area id is embedded.
  const body =
    !group.other && SAFE_ID.test(group.id)
      ? copy.areaSummary(
          `{{ area_entities('${group.id}') | select('match', '(light|switch|fan)\\\\.') | select('is_state', 'on') | list | count }}`,
          count,
        )
      : count;
  return {
    type: `custom:${cardPrefix}-panel`,
    title: literal(group.name),
    body,
    tap_action: { action: 'navigate', navigation_path: path },
  };
}

/** The landing view: one panel per area that opens its view. */
export function homeView(
  areas: Group[],
  other: Group,
  opts: StrategyOptions,
  cardPrefix: string,
  copy: StrategyCopy,
): LovelaceView {
  const groups = other.entities.length > 0 ? [...areas, other] : areas;
  const cards: Card[] =
    groups.length > 0
      ? groups.map((g) => groupPanel(g, cardPrefix, copy))
      : [
          {
            type: `custom:${cardPrefix}-panel`,
            title: copy.noDevices.title,
            body: copy.noDevices.body,
          },
        ];
  return {
    title: copy.homeTitle,
    path: 'home',
    type: 'sections',
    max_columns: MAX_COLUMNS,
    sections: [header(opts, copy.homeCommand, cardPrefix), { type: 'grid', cards }],
  };
}
