import { isItem } from '../lists';
import type { HassEntity, HomeAssistant } from '../types';

/** Entity kinds, in display order. */
export type Kind =
  | 'control'
  | 'fan'
  | 'cover'
  | 'vacuum'
  | 'climate'
  | 'select'
  | 'number'
  | 'camera'
  | 'image'
  | 'measure'
  | 'binary'
  | 'text';

export interface StrategyEntity {
  entity_id: string;
  name: string;
  kind: Kind;
  /** The state's `device_class` attribute at generation time, when it is a string. */
  device_class?: string;
  /** A climate entity's `min_temp`/`max_temp` at generation time, when both are numbers. */
  min?: number;
  max?: number;
}

export interface Group {
  id: string;
  /** True only for the group of entities without an area (never for a real area). */
  other?: boolean;
  name: string;
  icon?: string;
  entities: StrategyEntity[];
}

const KIND_ORDER: Kind[] = [
  'control',
  'fan',
  'cover',
  'vacuum',
  'climate',
  'select',
  'number',
  'camera',
  'image',
  'measure',
  'binary',
  'text',
];

const DOMAIN_KIND = new Map<string, Kind>(
  Object.entries({
    light: 'control',
    switch: 'control',
    input_boolean: 'control',
    fan: 'fan',
    cover: 'cover',
    vacuum: 'vacuum',
    climate: 'climate',
    select: 'select',
    input_select: 'select',
    number: 'number',
    input_number: 'number',
    camera: 'camera',
    image: 'image',
    binary_sensor: 'binary',
  } as Record<string, Kind>),
);

/** The card kind for an entity, from its domain and attributes (never its state value). */
export function kindOf(entityId: string, state: HassEntity | undefined): Kind | undefined {
  const domain = entityId.split('.')[0] ?? '';
  if (domain === 'sensor') {
    const attrs = state?.attributes;
    const measured =
      isItem(attrs) && (attrs.unit_of_measurement != null || attrs.state_class != null);
    return measured ? 'measure' : 'text';
  }
  return DOMAIN_KIND.get(domain);
}

const str = (x: unknown): string | undefined => (typeof x === 'string' && x !== '' ? x : undefined);

/** The records of a registry slice; anything but a plain object yields none. */
function registry(x: unknown): Record<string, unknown> {
  return isItem(x) ? x : {};
}

function nameOf(entityId: string, state: HassEntity): string {
  const friendly = isItem(state.attributes) ? str(state.attributes.friendly_name) : undefined;
  return friendly ?? entityId.slice(entityId.indexOf('.') + 1);
}

/** Groups the supported entities by area; entities without an area go to `other`. */
export function collectGroups(
  hass: HomeAssistant,
  otherName: string,
): { areas: Group[]; other: Group } {
  const entities = registry(hass.entities);
  const devices = registry(hass.devices);
  const areaRegistry = registry(hass.areas);
  const states = registry(hass.states) as Record<string, HassEntity>;

  const buckets = new Map<string, StrategyEntity[]>();
  const other: StrategyEntity[] = [];

  for (const [entityId, state] of Object.entries(states)) {
    if (!isItem(state)) continue;
    const kind = kindOf(entityId, state);
    if (!kind) continue;
    const reg = entities[entityId];
    let areaId: string | undefined;
    if (isItem(reg)) {
      if (reg.hidden === true) continue;
      if (reg.entity_category === 'config' || reg.entity_category === 'diagnostic') continue;
      areaId = str(reg.area_id);
      if (!areaId) {
        const deviceId = str(reg.device_id);
        const device = deviceId ? devices[deviceId] : undefined;
        areaId = isItem(device) ? str(device.area_id) : undefined;
      }
    }
    const entry: StrategyEntity = { entity_id: entityId, name: nameOf(entityId, state), kind };
    const deviceClass = isItem(state.attributes) ? str(state.attributes.device_class) : undefined;
    if (deviceClass) entry.device_class = deviceClass;
    if (kind === 'climate' && isItem(state.attributes)) {
      const { min_temp: min, max_temp: max } = state.attributes;
      if (typeof min === 'number' && typeof max === 'number') Object.assign(entry, { min, max });
    }
    const area = areaId ? areaRegistry[areaId] : undefined;
    if (areaId && isItem(area)) {
      const list = buckets.get(areaId);
      if (list) list.push(entry);
      else buckets.set(areaId, [entry]);
    } else {
      other.push(entry);
    }
  }

  const sortEntities = (list: StrategyEntity[]): StrategyEntity[] =>
    list.sort(
      (a, b) =>
        KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.name.localeCompare(b.name),
    );

  const areas: Group[] = [];
  for (const [areaId, list] of buckets) {
    const area = areaRegistry[areaId] as Record<string, unknown>;
    const group: Group = {
      id: areaId,
      name: str(area.name) ?? areaId,
      entities: sortEntities(list),
    };
    const icon = str(area.icon);
    if (icon) group.icon = icon;
    areas.push(group);
  }
  areas.sort((a, b) => a.name.localeCompare(b.name));
  return {
    areas,
    other: { id: 'other', name: otherName, other: true, entities: sortEntities(other) },
  };
}
