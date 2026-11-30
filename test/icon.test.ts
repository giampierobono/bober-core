import { render } from 'lit';
import { describe, expect, it } from 'vitest';

import { renderIcon } from '../src/icon';

function mount(t: ReturnType<typeof renderIcon>): HTMLElement {
  const el = document.createElement('div');
  render(t, el);
  return el;
}

describe('renderIcon', () => {
  it('renders an ha-icon sized through --bober-icon-size', () => {
    const icon = mount(
      renderIcon('mdi:fan', 16, { cls: 'spin', style: { color: 'red' } }),
    ).querySelector<HTMLElement>('ha-icon')!;
    expect((icon as unknown as { icon: string }).icon).toBe('mdi:fan');
    expect(icon.getAttribute('class')).toBe('spin');
    expect(icon.style.getPropertyValue('--bober-icon-size')).toBe('16px');
    expect(icon.style.color).toBe('red');
  });

  it('renders nothing or an empty grid placeholder without an icon', () => {
    expect(mount(renderIcon(undefined, 16)).innerHTML.replace(/<!--.*?-->/g, '')).toBe('');
    expect(
      mount(renderIcon('', 16, { placeholder: true })).innerHTML.replace(/<!--.*?-->/g, ''),
    ).toBe('<span></span>');
  });
});
