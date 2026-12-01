import type { HomeAssistant } from './types';

/** Minimal slice of Home Assistant's ha-form schema item. */
export interface HaFormSchema {
  name: string;
  selector: Record<string, unknown>;
  required?: boolean;
}

export interface HaConfigForm {
  schema: HaFormSchema[];
  computeLabel?: (s: { name: string }) => string;
  computeHelper?: (s: { name: string }) => string | undefined;
}

export const entityField = (name = 'entity'): HaFormSchema => ({
  name,
  selector: { entity: {} },
});
/** A text field; `multiline` gives a textarea (templates, markup). */
export const textField = (name: string, { multiline = false } = {}): HaFormSchema => ({
  name,
  selector: { text: multiline ? { multiline: true } : {} },
});
export const iconField = (name = 'icon'): HaFormSchema => ({ name, selector: { icon: {} } });
export const numberField = (
  name: string,
  bounds: { min?: number; max?: number; step?: number } = {},
): HaFormSchema => ({
  name,
  selector: { number: { mode: 'box', ...bounds } },
});
export const boolField = (name: string): HaFormSchema => ({ name, selector: { boolean: {} } });
export const selectField = (name: string, options: string[]): HaFormSchema => ({
  name,
  selector: { select: { mode: 'dropdown', options } },
});
export const actionField = (name: string): HaFormSchema => ({
  name,
  selector: { ui_action: {} },
});

const LABELS: Record<string, string> = {
  warn: 'Warn threshold',
  bad: 'Bad threshold',
  invert: 'Invert thresholds',
  icon_anim: 'Icon animation',
  tap_action: 'Tap action',
  hold_action: 'Hold action',
};

/** Human-readable English label for a schema field name. */
export function computeLabel(s: { name: string }): string {
  if (LABELS[s.name]) return LABELS[s.name];
  const t = s.name.replace(/_/g, ' ');
  // Editor label text (ruled core), not card look.
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * First entity id in `hass.states` whose domain is in `domains`, else any
 * entity. For cards that show any entity (tile, kv, action).
 */
export function firstEntity(
  hass: HomeAssistant | undefined,
  domains?: string[],
): string | undefined {
  const ids = Object.keys(hass?.states ?? {});
  if (domains) {
    const hit = ids.find((id) => domains.includes(id.split('.')[0]));
    if (hit) return hit;
  }
  return ids[0];
}

/**
 * First entity id in `hass.states` whose domain is in `domains`, else
 * `undefined`. For cards that only work with those domains: the stub then
 * falls back to an example id.
 */
export function firstEntityOf(
  hass: HomeAssistant | undefined,
  domains: string[],
): string | undefined {
  return Object.keys(hass?.states ?? {}).find((id) => domains.includes(id.split('.')[0]));
}

/**
 * First entity id of `domain` whose attributes include `attr`, else
 * `undefined`. For attribute-shape cards (docker table, peers, event log):
 * the stub then falls back to an example id instead of an arbitrary sensor.
 */
export function firstEntityWithAttribute(
  hass: HomeAssistant | undefined,
  domain: string,
  attr: string,
): string | undefined {
  return Object.entries(hass?.states ?? {}).find(([id, state]) => {
    const attrs = (state as { attributes?: unknown } | undefined)?.attributes;
    return (
      id.startsWith(`${domain}.`) &&
      typeof attrs === 'object' &&
      attrs !== null &&
      (attrs as Record<string, unknown>)[attr] != null
    );
  })?.[0];
}
