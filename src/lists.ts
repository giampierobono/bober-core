import type { HomeAssistant } from './types';

/** A plain object of unknown values. */
export type Item = Record<string, unknown>;

/** True for a non-null, non-array object. */
export function isItem(x: unknown): x is Item {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

/** The array items that are objects with a non-empty string `name`; anything else is dropped. */
export function namedItems(list: unknown): Item[] {
  if (!Array.isArray(list)) return [];
  return (list as unknown[]).filter(
    (x): x is Item => isItem(x) && typeof x.name === 'string' && x.name !== '',
  );
}

/** The attribute `attr` of entity `id` (undefined when the entity, its attributes or `id` is missing). */
export function attributeOf(
  hass: HomeAssistant | undefined,
  id: string | undefined,
  attr: string,
): unknown {
  const attrs = id
    ? (hass?.states[id] as { attributes?: unknown } | undefined)?.attributes
    : undefined;
  return isItem(attrs) ? attrs[attr] : undefined;
}
