import type { ReactiveController, ReactiveControllerHost } from 'lit';

import type { HassConnection, HassUnsubscribe, HomeAssistant } from './types';

const hasMarkup = (text: string): boolean => text.includes('{{') || text.includes('{%');

/** True when `value` is a string with Jinja markup (`{{` or `{%`). */
export function isTemplate(value: unknown): value is string {
  return typeof value === 'string' && hasMarkup(value);
}

/** A result as text: strings as is, other JSON values (numbers, lists) serialised. */
function resultText(result: unknown): string {
  if (result === undefined || result === null) return '';
  return typeof result === 'string' ? result : JSON.stringify(result);
}

/** What the controller renders: the current `hass` and the option's text. */
export interface TemplateSource {
  hass?: HomeAssistant;
  template?: string | null;
}

/** An event of a `render_template` subscription. */
interface RenderTemplateEvent {
  result?: unknown;
  error?: string;
  level?: string;
}

/**
 * Renders a Home Assistant Jinja template through the websocket
 * `render_template` subscription, like the markdown card.
 *
 * `getSource()` returns the current `hass` and the option's text; it is
 * re-read on connect and before every host update. The controller subscribes
 * while the host is connected, `hass.connection` exists and the text is a
 * template ({@link isTemplate}). It re-subscribes only when the template
 * string or the connection object changes (a replaced connection is picked up
 * on the next host update), never on a plain `hass` update, and unsubscribes
 * on disconnect.
 *
 * `value` is the latest result: `''` until the first one and after an
 * `ERROR` event (or an event without a level, or a rejected subscription);
 * a `WARNING` event keeps the last value, because Home Assistant does not
 * re-send an unchanged result after it. Each distinct error message is logged
 * once with `console.warn`. A reconnect with the same template keeps the last
 * value until the new result arrives. Plain text is returned as is.
 *
 * Each result calls `host.requestUpdate()` with no property name; on a
 * `BoberBaseCard` that always renders, even batched with an unrelated `hass`
 * update.
 */
export class TemplateController implements ReactiveController {
  private connected = false;
  private rendered = '';
  /** The template that produced `rendered`. */
  private renderedFor: string | null = null;
  /** Error messages already logged for `renderedFor`. */
  private warned = new Set<string>();
  /** The subscribed template and connection, or null when idle. */
  private active: { template: string; connection: HassConnection } | null = null;
  private stop: (() => void) | null = null;

  private readonly host: ReactiveControllerHost;
  private readonly getSource: () => TemplateSource;

  constructor(host: ReactiveControllerHost, getSource: () => TemplateSource) {
    this.host = host;
    this.getSource = getSource;
    host.addController(this);
  }

  /** The rendered text, or the option itself when it is plain text. */
  get value(): string {
    const text = this.getSource().template ?? '';
    if (!hasMarkup(text)) return text;
    return this.renderedFor === text ? this.rendered : '';
  }

  hostConnected(): void {
    this.connected = true;
    this.sync();
  }

  hostUpdate(): void {
    this.sync();
  }

  hostDisconnected(): void {
    this.connected = false;
    this.sync();
  }

  private sync(): void {
    const { hass, template } = this.connected ? this.getSource() : {};
    const connection = hass?.connection;
    const want = connection && isTemplate(template) ? { template, connection } : null;
    const same =
      want?.template === this.active?.template && want?.connection === this.active?.connection;
    if (same) return;
    this.stop?.();
    this.stop = null;
    this.active = want;
    if (!want) return;
    if (want.template !== this.renderedFor) {
      this.rendered = '';
      this.renderedFor = want.template;
      this.warned = new Set();
    }
    this.stop = this.subscribe(want.connection, want.template);
  }

  /** Logs `error` once per distinct message of the current template. */
  private warn(template: string, error: unknown): void {
    const key = error instanceof Error ? error.message : JSON.stringify(error);
    if (this.warned.has(key)) return;
    this.warned.add(key);
    // eslint-disable-next-line no-console -- a broken template has no UI of its own; the console is where Home Assistant users look for it.
    console.warn('bober: template failed', template, error);
  }

  /** Clears the value (an error) and re-renders the host. */
  private fail(template: string, error: unknown): void {
    this.warn(template, error);
    this.rendered = '';
    this.host.requestUpdate();
  }

  /** Starts one subscription and returns the function that ends it. */
  private subscribe(connection: HassConnection, template: string): () => void {
    let open = true;
    let unsubscribe: HassUnsubscribe | null = null;
    const close = (u: HassUnsubscribe): void => {
      // The connection may already be gone; nothing is left to clean up then.
      try {
        Promise.resolve(u()).catch(() => undefined);
      } catch {
        // Same: a synchronous throw from a closed connection.
      }
    };
    const onEvent = (message: unknown): void => {
      if (!open) return;
      const event = message as RenderTemplateEvent;
      if (event.error !== undefined) {
        // A WARNING (e.g. an undefined variable) still rendered; keep the value.
        if (event.level === 'WARNING') this.warn(template, event.error);
        else this.fail(template, event.error);
        return;
      }
      this.rendered = resultText(event.result);
      this.host.requestUpdate();
    };
    connection
      .subscribeMessage(onEvent, {
        type: 'render_template',
        template,
        report_errors: true,
      })
      .then(
        (u) => {
          if (open) unsubscribe = u;
          else close(u);
        },
        (err: unknown) => {
          if (open) this.fail(template, err);
        },
      );
    return () => {
      open = false;
      if (unsubscribe) close(unsubscribe);
      unsubscribe = null;
    };
  }
}
