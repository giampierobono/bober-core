import './globals';

export interface CardInfo {
  type: string;
  name: string;
  description: string;
}

/**
 * Defines the element once and lists it in the card picker. `docsUrl` is the
 * repository URL of the card set; the docs live at `<docsUrl>/blob/main/docs/cards/<type>.md`.
 *
 * Throws when `info.type` is empty, or when the class has a `static cardType`
 * that is empty or names another element: the card's stub config is built from
 * `cardType`, so the picker would add a card of the wrong type.
 */
export function registerCard(
  info: CardInfo,
  ctor: CustomElementConstructor,
  docsUrl: string,
): void {
  if (!info.type) throw new Error('registerCard: the card type is empty');
  const own: unknown = (ctor as { cardType?: unknown }).cardType;
  if (own !== undefined && own !== info.type) {
    throw new Error(
      own === ''
        ? `registerCard: ${info.type} has an empty static cardType; set it in the card set's subclass`
        : `registerCard: ${info.type} has static cardType ${JSON.stringify(own)}`,
    );
  }
  if (!customElements.get(info.type)) {
    customElements.define(info.type, ctor);
  }
  const cards = (window.customCards ??= []);
  if (cards.some((c) => c.type === info.type)) return;
  cards.push({
    type: info.type,
    name: info.name,
    description: info.description,
    preview: true,
    documentationURL: `${docsUrl}/blob/main/docs/cards/${info.type}.md`,
  });
}
