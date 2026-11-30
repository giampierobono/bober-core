import './globals';

export interface CardInfo {
  type: string;
  name: string;
  description: string;
}

/**
 * Defines the element once and lists it in the card picker. `docsUrl` is the
 * repository URL of the card set; the docs live at `<docsUrl>/blob/main/docs/cards/<type>.md`.
 */
export function registerCard(
  info: CardInfo,
  ctor: CustomElementConstructor,
  docsUrl: string,
): void {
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
