import type { HomeAssistant } from '../types';
import { collectGroups } from './collect';
import { homeView, type LovelaceView, type StrategyCopy, viewForGroup } from './view';

export interface StrategyConfig {
  type: string;
  prompt?: unknown;
}

export interface DashboardStrategyOptions {
  /** The strategy type, `custom:<type>` in a dashboard config. */
  type: string;
  /** Prefix of the set's card types: cards are emitted as `custom:<cardPrefix>-<card>`. */
  cardPrefix: string;
  /** Documentation page; the picker entry links to `<docsUrl>#strategy`. */
  docsUrl: string;
  /** Name shown in the dashboard picker and used as the dashboard title. */
  name: string;
  /** Description shown in the dashboard picker. */
  description: string;
  /** Every word of the generated views, including the default prompt. */
  copy: StrategyCopy;
  /**
   * Extra options of every header card the strategy emits, after `type`, `prompt` and
   * `command`, e.g. `{ sweep: true }`. Omitted: the header cards carry only those three.
   */
  headerExtras?: Readonly<Record<string, unknown>>;
}

/**
 * Defines `ll-strategy-dashboard-<type>` and its picker entry: a dashboard of one Home view plus
 * one view per area (and Other). Calling it again for the same type changes nothing.
 */
export function defineDashboardStrategy(options: DashboardStrategyOptions): void {
  const { type, cardPrefix, docsUrl, name, description, copy, headerExtras } = options;
  const tag = `ll-strategy-dashboard-${type}`;

  if (!customElements.get(tag)) {
    customElements.define(
      tag,
      class extends HTMLElement {
        static async generate(
          config: StrategyConfig,
          hass: HomeAssistant,
        ): Promise<{ title: string; views: LovelaceView[] }> {
          const prompt =
            typeof config.prompt === 'string' && config.prompt !== '' ? config.prompt : copy.prompt;
          const unit = hass.config?.unit_system?.temperature;
          const opts = {
            prompt,
            ...(typeof unit === 'string' && unit !== '' ? { unit } : {}),
            ...(headerExtras ? { headerExtras } : {}),
          };
          const { areas, other } = collectGroups(hass, copy.otherName);
          const views = [
            homeView(areas, other, opts, cardPrefix, copy),
            ...areas.map((g) => viewForGroup(g, opts, cardPrefix, copy)),
          ];
          if (other.entities.length > 0) views.push(viewForGroup(other, opts, cardPrefix, copy));
          return Promise.resolve({ title: name, views });
        }
      },
    );
  }

  const strategies = (window.customStrategies ??= []);
  if (!strategies.some((s) => s.type === type)) {
    strategies.push({
      type,
      strategyType: 'dashboard',
      name,
      description,
      documentationURL: `${docsUrl}#strategy`,
    });
  }
}
